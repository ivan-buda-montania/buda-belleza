import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda';
import { handle } from './api.ts';
import { createDynamoStore, createS3Files } from './aws.ts';
import { parseGroups } from './groups.ts';

function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

const store = createDynamoStore(env('TABLE_NAME'));
const files = createS3Files(env('MEDIA_BUCKET'));

export async function handler(
  event: APIGatewayProxyEventV2WithJWTAuthorizer,
): Promise<APIGatewayProxyStructuredResultV2> {
  // API Gateway has already verified the token's signature, issuer, audience and expiry.
  const claims = event.requestContext.authorizer?.jwt?.claims;
  const body =
    event.body && event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body;

  let response;
  try {
    response = await handle(
      {
        method: event.requestContext.http.method,
        path: event.rawPath,
        body,
        user:
          claims?.token_use === 'id'
            ? { email: String(claims.email ?? ''), groups: parseGroups(claims['cognito:groups']) }
            : null,
      },
      store,
      files,
    );
  } catch (error) {
    console.error(error);
    response = { status: 500, body: { error: 'Algo falló. Inténtalo de nuevo.' } };
  }
  return {
    statusCode: response.status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    body: JSON.stringify(response.body),
  };
}
