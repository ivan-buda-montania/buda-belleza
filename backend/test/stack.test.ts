import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { BudaBellezaStack } from '../infra/stack.ts';
import { parseGroups } from '../src/groups.ts';

const siteDirectory = mkdtempSync(join(tmpdir(), 'site-'));
writeFileSync(join(siteDirectory, 'index.html'), '<!doctype html>');

const template = Template.fromStack(
  new BudaBellezaStack(new App(), 'Test', {
    env: { account: '111111111111', region: 'us-east-1' },
    budgetUsd: 20,
    alertEmail: 'alertas@example.com',
    siteDirectory,
  }),
);

test('every route requires a staff token, except pages, new orders and counters', () => {
  const routes = Object.values(template.findResources('AWS::ApiGatewayV2::Route'));
  assert.ok(routes.length > 0);
  for (const route of routes) {
    const key: string = route.Properties.RouteKey;
    if (/^(GET|HEAD) \/(\{proxy\+\})?$/.test(key)) continue;
    if (key === 'POST /api/orders' || key === 'POST /api/events') continue;
    assert.equal(route.Properties.AuthorizationType, 'JWT');
    assert.ok(route.Properties.AuthorizerId);
  }
});

test('nobody can register alone and passwords are not guessable by account', () => {
  template.hasResourceProperties('AWS::Cognito::UserPool', {
    AdminCreateUserConfig: { AllowAdminCreateUserOnly: true },
  });
  template.hasResourceProperties('AWS::Cognito::UserPoolClient', {
    PreventUserExistenceErrors: 'ENABLED',
  });
});

test('files are private, and data has backups and survives stack removal', () => {
  template.allResourcesProperties('AWS::S3::Bucket', {
    PublicAccessBlockConfiguration: {
      BlockPublicAcls: true,
      BlockPublicPolicy: true,
      IgnorePublicAcls: true,
      RestrictPublicBuckets: true,
    },
  });
  template.allResources('AWS::S3::Bucket', { DeletionPolicy: 'Retain' });
  template.hasResource('AWS::DynamoDB::GlobalTable', {
    DeletionPolicy: 'Retain',
    Properties: {
      BillingMode: 'PAY_PER_REQUEST',
      Replicas: [
        Match.objectLike({
          DeletionProtectionEnabled: true,
          PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
        }),
      ],
    },
  });
});

test('spending alerts reach the owner and count only this project', () => {
  template.hasResourceProperties('AWS::Budgets::Budget', {
    Budget: {
      BudgetLimit: { Amount: 20, Unit: 'USD' },
      TimeUnit: 'MONTHLY',
      CostFilters: { TagKeyValue: ['user:Project$buda-belleza'] },
    },
    NotificationsWithSubscribers: Match.arrayWith([
      Match.objectLike({
        Subscribers: [{ Address: 'alertas@example.com', SubscriptionType: 'EMAIL' }],
      }),
    ]),
  });
});

test('group claims are read as API Gateway sends them', () => {
  assert.deepEqual(parseGroups('[staff admin]'), ['staff', 'admin']);
  assert.deepEqual(parseGroups('[staff]'), ['staff']);
  assert.deepEqual(parseGroups(['staff']), ['staff']);
  assert.deepEqual(parseGroups(undefined), []);
});

test('the live store is updated, never replaced', () => {
  // Ids of the resources already serving buda.beauty.
  for (const [type, id] of [
    ['S3::Bucket', 'SiteBucket397A1860'],
    ['CloudFront::Distribution', 'SiteDistribution3FF9535D'],
    ['CertificateManager::Certificate', 'Certificate4E7ABB08'],
  ]) {
    assert.deepEqual(Object.keys(template.findResources(`AWS::${type}`)), [id]);
  }
});

test("the API's errors reach the panel", () => {
  template.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: { CustomErrorResponses: Match.absent() },
  });
});

test('the backend writes the pages and S3 keeps the files', () => {
  const [resource] = Object.values(template.findResources('AWS::CloudFront::Distribution'));
  const config = resource.Properties.DistributionConfig;
  const [s3, api] = ['S3OriginConfig', 'CustomOriginConfig'].map(
    (type) => config.Origins.find((origin: Record<string, unknown>) => origin[type]).Id,
  );
  assert.notEqual(s3, api);
  assert.equal(config.DefaultRootObject, undefined);
  assert.equal(config.DefaultCacheBehavior.TargetOriginId, api);
  const behaviors: { PathPattern: string; TargetOriginId: string }[] = config.CacheBehaviors;
  const origins = Object.fromEntries(behaviors.map((b) => [b.PathPattern, b.TargetOriginId]));
  assert.deepEqual(origins, {
    '/assets/*': s3,
    '/media/*': s3,
    '/products/*': s3,
    '/catalog/*': s3,
    '/producto/*': api,
    '/api/*': api,
    '*.*': s3,
  });
  // The first match wins, and product codes can have dots.
  assert.equal(behaviors.at(-1)?.PathPattern, '*.*');
});

test('www and the shell file go to the main address', () => {
  const [resource] = Object.values(template.findResources('AWS::CloudFront::Function'));
  const handler = new Function(`${resource.Properties.FunctionCode}; return handler;`)();
  const visit = (host: string, uri: string, querystring = {}) =>
    handler({ request: { uri, querystring, headers: { host: { value: host } } } });

  for (const uri of ['/', '/catalogo', '/producto/P-1/x', '/assets/app.js']) {
    assert.equal(visit('buda.beauty', uri).uri, uri);
  }
  const redirect = visit('www.buda.beauty', '/catalogo', { marca: { value: 'x' } });
  assert.equal(redirect.statusCode, 301);
  assert.equal(redirect.headers.location.value, 'https://buda.beauty/catalogo?marca=x');
  assert.equal(visit('buda.beauty', '/index.html').headers.location.value, 'https://buda.beauty/');
});

test('public writes have their own low limit, and what they store expires', () => {
  template.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
    RouteSettings: {
      'POST /api/orders': { ThrottlingRateLimit: 10, ThrottlingBurstLimit: 20 },
      'POST /api/events': { ThrottlingRateLimit: 10, ThrottlingBurstLimit: 20 },
    },
  });
  template.hasResourceProperties('AWS::DynamoDB::GlobalTable', {
    TimeToLiveSpecification: { AttributeName: 'expiresAt', Enabled: true },
  });
});

test('CloudFront keeps a copy of each filtered page, not of each tracking code', () => {
  const [policy] = Object.values(template.findResources('AWS::CloudFront::CachePolicy'));
  const { QueryStringsConfig } =
    policy.Properties.CachePolicyConfig.ParametersInCacheKeyAndForwardedToOrigin;
  assert.equal(QueryStringsConfig.QueryStringBehavior, 'whitelist');
  assert.deepEqual([...QueryStringsConfig.QueryStrings].sort(), [
    'cabello',
    'cat',
    'contenido',
    'marca',
    'orden',
    'p',
    'q',
    'tag',
    'tipo',
    'vol',
  ]);
});
