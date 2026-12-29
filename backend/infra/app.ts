import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { App } from 'aws-cdk-lib';
import { BudaBellezaStack } from './stack.ts';

const app = new App();

function required(name: string): string {
  const value: unknown = app.node.tryGetContext(name);
  if (value === undefined || value === '') throw new Error(`Falta -c ${name}=…`);
  return String(value);
}

const budgetUsd = Number(required('budgetUsd'));
if (!(budgetUsd > 0)) throw new Error('budgetUsd debe ser un número mayor que cero');

const siteDirectory = join(import.meta.dirname, '../../dist-aws');
if (!existsSync(siteDirectory)) throw new Error('Falta el sitio: ejecuta npm run build:aws');

const allowedOrigins: unknown = app.node.tryGetContext('allowedOrigins');

new BudaBellezaStack(app, 'BudaBellezaSite', {
  // Existing installation; CloudFront's certificate also has to live in this region.
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'us-east-1' },
  siteDirectory,
  budgetUsd,
  alertEmail: required('alertEmail'),
  allowedOrigins: allowedOrigins ? String(allowedOrigins).split(',') : undefined,
});
