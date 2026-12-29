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
    admin: {
      budgetUsd: 20,
      alertEmail: 'alertas@example.com',
      allowedOrigins: ['https://example.com'],
    },
    siteDirectory,
  }),
);

test('every API route requires a staff token', () => {
  const routes = Object.values(template.findResources('AWS::ApiGatewayV2::Route'));
  assert.ok(routes.length > 0);
  for (const route of routes) {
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

test('spending alerts reach the owner', () => {
  template.hasResourceProperties('AWS::Budgets::Budget', {
    Budget: { BudgetLimit: { Amount: 20, Unit: 'USD' }, TimeUnit: 'MONTHLY' },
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

test('the site can be installed alone', () => {
  const alone = Template.fromStack(
    new BudaBellezaStack(new App(), 'Alone', {
      env: { account: '111111111111', region: 'us-east-1' },
      siteDirectory,
    }),
  );
  alone.resourceCountIs('AWS::CloudFront::Distribution', 1);
  for (const type of ['DynamoDB::GlobalTable', 'Cognito::UserPool', 'ApiGatewayV2::Api']) {
    alone.resourceCountIs(`AWS::${type}`, 0);
  }
  // Adding the panel later must update the same distribution and bucket, not replace them.
  const ids = (from: Template, type: string) => Object.keys(from.findResources(type));
  const type = 'AWS::CloudFront::Distribution';
  assert.deepEqual(ids(alone, type), ids(template, type));
  assert.ok(ids(template, 'AWS::S3::Bucket').includes(ids(alone, 'AWS::S3::Bucket')[0]));
});
