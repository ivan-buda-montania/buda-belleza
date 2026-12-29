import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { App } from 'aws-cdk-lib';
import { BudaBellezaStack, type AdminProps } from './stack.ts';

const app = new App();

function required(name: string): string {
  const value: unknown = app.node.tryGetContext(name);
  if (value === undefined || value === '') throw new Error(`Falta -c ${name}=…`);
  return String(value);
}

/** Without `budgetUsd`, only the site is installed (`npm run deploy:site`). */
function adminProps(): AdminProps | undefined {
  if (app.node.tryGetContext('budgetUsd') === undefined) return undefined;
  const budgetUsd = Number(required('budgetUsd'));
  if (!(budgetUsd > 0)) throw new Error('budgetUsd debe ser un número mayor que cero');
  return {
    budgetUsd,
    alertEmail: required('alertEmail'),
    allowedOrigins: required('allowedOrigins').split(','),
  };
}

const siteDirectory = join(import.meta.dirname, '../../dist-aws');

new BudaBellezaStack(app, 'BudaBelleza', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION },
  siteDirectory: existsSync(siteDirectory) ? siteDirectory : undefined,
  admin: adminProps(),
});
