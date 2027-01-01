/**
 * DynamoDB and S3 implementations. One table, with a partition per kind: PRODUCT, BRAND, META,
 * ORDER, DAY, SEARCH#month, and for charges PAYMENT, PAYLINK, WEBHOOK and LIMIT.
 */
import {
  ConditionalCheckFailedException,
  DynamoDBClient,
  TransactionCanceledException,
} from '@aws-sdk/client-dynamodb';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
  BatchGetCommand,
  DeleteCommand,
  type BatchGetCommandOutput,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { ConflictError, type Files, type Store } from './api.ts';
import type { AdminProduct, Brand, Publication } from './catalog.ts';
import {
  expiresAt,
  mergeSearches,
  searchMonths,
  type DayCounts,
  type Order,
  type SearchCount,
} from './orders.ts';
import type { Payment } from './payments.ts';
import { storeDate } from '../../src/lib/folio.ts';
import { renderSitemap } from './pages.ts';

const MAX_PHOTO_BYTES = 3_000_000;
const MAX_ORDERS_SHOWN = 200;
const PUBLICATION_KEY = { pk: 'META', sk: 'PUBLICATION' };

/** Removes the table keys before data leaves the store. */
function strip<T>(item: Record<string, unknown>): T {
  const { pk: _pk, sk: _sk, expiresAt: _expiresAt, ...rest } = item;
  return rest as T;
}

export function createDynamoStore(table: string): Store {
  const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
    marshallOptions: { removeUndefinedValues: true },
  });

  async function readPartition<T>(pk: string): Promise<T[]> {
    const items: T[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const page = await db.send(
        new QueryCommand({
          TableName: table,
          KeyConditionExpression: 'pk = :pk',
          ExpressionAttributeValues: { ':pk': pk },
          ConsistentRead: true,
          ExclusiveStartKey: start,
        }),
      );
      items.push(...(page.Items ?? []).map((item) => strip<T>(item)));
      start = page.LastEvaluatedKey;
    } while (start);
    return items;
  }

  /** The latest items of a partition whose sort key is a date or starts with one. */
  async function readLatest<T>(pk: string, limit: number, now: Date): Promise<T[]> {
    const items: Record<string, unknown>[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      // A page stops at 1 MB, even before the limit.
      const page = await db.send(
        new QueryCommand({
          TableName: table,
          KeyConditionExpression: 'pk = :pk',
          ExpressionAttributeValues: { ':pk': pk },
          ScanIndexForward: false,
          Limit: limit - items.length,
          ExclusiveStartKey: start,
        }),
      );
      items.push(...(page.Items ?? []));
      start = page.LastEvaluatedKey;
    } while (start && items.length < limit);
    // DynamoDB may take a few days to remove what has expired.
    return items
      .filter((item) => Number(item.expiresAt) > now.getTime() / 1000)
      .map((item) => strip<T>(item));
  }

  const add = (pk: string, sk: string, amounts: Record<string, number>, now: Date, term = '') =>
    db.send(
      new UpdateCommand({
        TableName: table,
        Key: { pk, sk },
        UpdateExpression: `ADD ${Object.keys(amounts)
          .map((key) => `#${key} :${key}`)
          .join(', ')} SET expiresAt = :expiresAt, term = :term`,
        ExpressionAttributeNames: Object.fromEntries(
          Object.keys(amounts).map((key) => [`#${key}`, key]),
        ),
        ExpressionAttributeValues: {
          ...Object.fromEntries(Object.entries(amounts).map(([key, value]) => [`:${key}`, value])),
          ':expiresAt': expiresAt(now),
          ':term': term,
        },
      }),
    );

  const readBrands = () => readPartition<Brand>('BRAND');

  return {
    readBrands,
    async readCatalog() {
      const [products, brands, publication] = await Promise.all([
        readPartition<AdminProduct>('PRODUCT'),
        readBrands(),
        db.send(new GetCommand({ TableName: table, Key: PUBLICATION_KEY, ConsistentRead: true })),
      ]);
      const published = publication.Item ? strip<Publication>(publication.Item) : null;
      return { products, brands, published };
    },
    async readProducts(ids) {
      let pending: Record<string, unknown>[] | undefined = ids.map((sk) => ({ pk: 'PRODUCT', sk }));
      const found: AdminProduct[] = [];
      for (let attempt = 0; pending?.length; attempt += 1) {
        if (attempt === 5) throw new Error('DynamoDB kept throttling the read');
        if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 50 * 2 ** attempt));
        const result: BatchGetCommandOutput = await db.send(
          new BatchGetCommand({
            RequestItems: { [table]: { Keys: pending, ConsistentRead: true } },
          }),
        );
        found.push(...(result.Responses?.[table] ?? []).map((item) => strip<AdminProduct>(item)));
        pending = result.UnprocessedKeys?.[table]?.Keys;
      }
      return found;
    },
    async writeProducts(products) {
      try {
        await db.send(
          new TransactWriteCommand({
            TransactItems: products.map((product) => ({
              Put: {
                TableName: table,
                Item: { pk: 'PRODUCT', sk: product.id, ...product },
                ...(product.rev === 1
                  ? { ConditionExpression: 'attribute_not_exists(pk)' }
                  : {
                      ConditionExpression: 'rev = :previous',
                      ExpressionAttributeValues: { ':previous': product.rev - 1 },
                    }),
              },
            })),
          }),
        );
      } catch (error) {
        if (!(error instanceof TransactionCanceledException)) throw error;
        const lost = products.filter((_, index) =>
          ['ConditionalCheckFailed', 'TransactionConflict'].includes(
            error.CancellationReasons?.[index]?.Code ?? '',
          ),
        );
        if (lost.length === 0) throw error;
        throw new ConflictError(lost.map((product) => product.id));
      }
    },
    async addBrand(brand) {
      try {
        await db.send(
          new PutCommand({
            TableName: table,
            Item: { pk: 'BRAND', sk: brand.id, ...brand },
            ConditionExpression: 'attribute_not_exists(pk)',
          }),
        );
      } catch (error) {
        if (error instanceof ConditionalCheckFailedException) throw new ConflictError([brand.id]);
        throw error;
      }
    },
    async writePublication(publication) {
      await db.send(
        new PutCommand({ TableName: table, Item: { ...PUBLICATION_KEY, ...publication } }),
      );
    },
    async addOrder(order, now) {
      try {
        await db.send(
          new PutCommand({
            TableName: table,
            Item: { pk: 'ORDER', sk: order.folio, ...order, expiresAt: expiresAt(now) },
            ConditionExpression: 'attribute_not_exists(pk)',
          }),
        );
      } catch (error) {
        if (!(error instanceof ConditionalCheckFailedException)) throw error;
      }
    },
    async deleteOrder(folio) {
      await db.send(new DeleteCommand({ TableName: table, Key: { pk: 'ORDER', sk: folio } }));
    },
    async readOrder(folio, now) {
      const { Item } = await db.send(
        new GetCommand({ TableName: table, Key: { pk: 'ORDER', sk: folio } }),
      );
      return Item && Number(Item.expiresAt) > now.getTime() / 1000 ? strip<Order>(Item) : undefined;
    },
    async readPayment(folio) {
      const { Item } = await db.send(
        new GetCommand({
          TableName: table,
          Key: { pk: 'PAYMENT', sk: folio },
          ConsistentRead: true,
        }),
      );
      return Item && strip<Payment>(Item);
    },
    readPayments: (now) => readLatest<Payment>('PAYMENT', MAX_ORDERS_SHOWN, now),
    async writePayment(payment, now) {
      const { folio, rev } = payment;
      const token = payment.charges.at(-1)?.token;
      const expires = { expiresAt: expiresAt(now) };
      try {
        await db.send(
          new TransactWriteCommand({
            TransactItems: [
              {
                Put: {
                  TableName: table,
                  Item: { pk: 'PAYMENT', sk: folio, ...payment, ...expires },
                  ...(rev === 1
                    ? { ConditionExpression: 'attribute_not_exists(pk)' }
                    : {
                        ConditionExpression: 'rev = :previous',
                        ExpressionAttributeValues: { ':previous': rev - 1 },
                      }),
                },
              },
              ...(token
                ? [
                    {
                      Put: {
                        TableName: table,
                        Item: { pk: 'PAYLINK', sk: token, folio, ...expires },
                      },
                    },
                  ]
                : []),
            ],
          }),
        );
      } catch (error) {
        if (!(error instanceof TransactionCanceledException)) throw error;
        const lost = error.CancellationReasons?.some(({ Code }) =>
          ['ConditionalCheckFailed', 'TransactionConflict'].includes(Code ?? ''),
        );
        throw lost ? new ConflictError([folio]) : error;
      }
    },
    async findFolio(token) {
      const { Item } = await db.send(
        new GetCommand({ TableName: table, Key: { pk: 'PAYLINK', sk: token } }),
      );
      return Item?.folio;
    },
    async hit(key, windowSeconds, now) {
      const window = Math.floor(now.getTime() / 1000 / windowSeconds);
      const { Attributes } = await db.send(
        new UpdateCommand({
          TableName: table,
          Key: { pk: 'LIMIT', sk: `${key}#${windowSeconds}#${window}` },
          UpdateExpression: 'ADD hits :one SET expiresAt = :expiresAt',
          ExpressionAttributeValues: { ':one': 1, ':expiresAt': (window + 1) * windowSeconds },
          ReturnValues: 'UPDATED_NEW',
        }),
      );
      return Number(Attributes?.hits);
    },
    async sawWebhook(id) {
      const { Item } = await db.send(
        new GetCommand({
          TableName: table,
          Key: { pk: 'WEBHOOK', sk: id },
          ConsistentRead: true,
        }),
      );
      return Item !== undefined;
    },
    async rememberWebhook(id, now) {
      const in30Days = Math.floor(now.getTime() / 1000) + 30 * 86_400;
      await db.send(
        new PutCommand({
          TableName: table,
          Item: { pk: 'WEBHOOK', sk: id, expiresAt: in30Days },
        }),
      );
    },
    async count(event, now) {
      const today = storeDate(now);
      const counter = { search: 'searches', add: 'adds', whatsapp: 'whatsapp' }[event.type];
      await add('DAY', today, { [counter]: 1 }, now);
      if (event.type === 'search' && event.term) {
        const misses = event.found ? 0 : 1;
        await add(`SEARCH#${today.slice(0, 7)}`, event.term, { count: 1, misses }, now, event.term);
      }
    },
    async readActivity(now) {
      const [orders, days, searches] = await Promise.all([
        readLatest<Order>('ORDER', MAX_ORDERS_SHOWN, now),
        db.send(
          new QueryCommand({
            TableName: table,
            KeyConditionExpression: 'pk = :pk AND sk > :since',
            ExpressionAttributeValues: {
              ':pk': 'DAY',
              ':since': storeDate(new Date(now.getTime() - 30 * 86_400_000)),
            },
          }),
        ),
        Promise.all(
          searchMonths(now).map((month) => readPartition<SearchCount>(`SEARCH#${month}`)),
        ),
      ]);
      return {
        orders: orders.sort((a, b) => b.at.localeCompare(a.at)),
        days: (days.Items ?? []).map(({ sk, searches = 0, adds = 0, whatsapp = 0 }): DayCounts => ({
          date: sk,
          searches,
          adds,
          whatsapp,
        })),
        searches: mergeSearches(searches),
      };
    },
  };
}

export function createS3Files(bucket: string): Files {
  const s3 = new S3Client({});
  const readFile = createFileReader(bucket);
  return {
    readCatalog: async () => JSON.parse(await readFile('catalog/catalog.json')),
    createUpload(path) {
      const CacheControl = 'public, max-age=31536000, immutable';
      return createPresignedPost(s3, {
        Bucket: bucket,
        Key: path.slice(1),
        Expires: 300,
        Fields: { 'Content-Type': 'image/jpeg', 'Cache-Control': CacheControl },
        Conditions: [['content-length-range', 1, MAX_PHOTO_BYTES]],
      });
    },
    async writeCatalog(catalog) {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: 'catalog/catalog.json',
          Body: JSON.stringify(catalog),
          ContentType: 'application/json; charset=utf-8',
          CacheControl: 'public, max-age=60, stale-while-revalidate=600',
        }),
      );
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: 'sitemap.xml',
          Body: renderSitemap(catalog),
          ContentType: 'application/xml; charset=utf-8',
          CacheControl: 'public, max-age=3600',
        }),
      );
    },
  };
}

/** Reads public files of the site, keeping each one briefly so bursts don't repeat the trip. */
export function createFileReader(bucket: string) {
  const KEEP_MS = 30_000;
  const s3 = new S3Client({});
  const recent = new Map<string, { at: number; text: Promise<string> }>();
  return (key: string): Promise<string> => {
    const known = recent.get(key);
    if (known && Date.now() - known.at < KEEP_MS) return known.text;
    const text = s3
      .send(new GetObjectCommand({ Bucket: bucket, Key: key }))
      .then((object) => object.Body!.transformToString());
    recent.set(key, { at: Date.now(), text });
    text.catch(() => recent.delete(key));
    return text;
  };
}
