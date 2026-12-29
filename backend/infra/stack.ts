import { join } from 'node:path';
import {
  aws_apigatewayv2 as apigw,
  aws_budgets as budgets,
  aws_cloudfront as cloudfront,
  aws_cloudfront_origins as origins,
  aws_cognito as cognito,
  aws_dynamodb as dynamodb,
  aws_lambda as lambda,
  aws_lambda_nodejs as nodejs,
  aws_logs as logs,
  aws_s3 as s3,
  aws_s3_deployment as deployment,
  CfnOutput,
  Duration,
  Fn,
  RemovalPolicy,
  Stack,
  type StackProps,
} from 'aws-cdk-lib';
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import type { Construct } from 'constructs';
import { STAFF_GROUP } from '../src/api.ts';

const ROOT = join(import.meta.dirname, '../..');

const privateBucket = {
  blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
  encryption: s3.BucketEncryption.S3_MANAGED,
  enforceSSL: true,
  removalPolicy: RemovalPolicy.RETAIN,
};

export interface AdminProps {
  /** Monthly spend, in USD, that triggers the alert emails. */
  budgetUsd: number;
  alertEmail: string;
  /** Other sites allowed to use the panel's API, e.g. the Vercel domain. */
  allowedOrigins: string[];
}

export interface BudaBellezaStackProps extends StackProps {
  /** Built site to host on CloudFront. */
  siteDirectory?: string;
  /**
   * The panel, its data and the published catalog. Without it, only the site is installed, with
   * its bundled catalog; adding it later keeps the same address.
   */
  admin?: AdminProps;
}

export class BudaBellezaStack extends Stack {
  constructor(scope: Construct, id: string, props: BudaBellezaStackProps) {
    super(scope, id, props);

    const backend = props.admin && this.addBackend(props.admin);

    const site = new s3.Bucket(this, 'Site', privateBucket);

    // ── CDN ─────────────────────────────────────────────────────────────────
    const redirect = cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS;
    const distribution = new cloudfront.Distribution(this, 'Cdn', {
      // Includes Mexico and the US.
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(site),
        viewerProtocolPolicy: redirect,
        responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
        functionAssociations: [
          {
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
            function: new cloudfront.Function(this, 'SpaRoutes', {
              runtime: cloudfront.FunctionRuntime.JS_2_0,
              // Page URLs have no extension; all of them are served by the app shell.
              code: cloudfront.FunctionCode.fromInline(
                "function handler(event) { var r = event.request; if (r.uri.indexOf('.') === -1) r.uri = '/index.html'; return r; }",
              ),
            }),
          },
        ],
      },
      additionalBehaviors: backend?.behaviors,
    });

    if (props.siteDirectory) {
      const assets = new deployment.BucketDeployment(this, 'SiteAssets', {
        destinationBucket: site,
        sources: [
          deployment.Source.asset(props.siteDirectory, {
            exclude: backend ? ['products', '*.html'] : ['*.html'],
          }),
        ],
        // Tabs still open on the previous version keep loading its files.
        prune: false,
        cacheControl: [deployment.CacheControl.fromString('public, max-age=31536000, immutable')],
      });
      const shell = new deployment.BucketDeployment(this, 'SiteShell', {
        destinationBucket: site,
        sources: [deployment.Source.asset(props.siteDirectory, { exclude: ['**', '!index.html'] })],
        prune: false,
        cacheControl: [deployment.CacheControl.fromString('no-cache')],
        distribution,
        distributionPaths: ['/index.html'],
      });
      shell.node.addDependency(assets);
    }

    new CfnOutput(this, 'Url', { value: `https://${distribution.distributionDomainName}` });
  }

  /** Returns the CloudFront paths it serves. */
  private addBackend(props: AdminProps) {
    // ── Data ────────────────────────────────────────────────────────────────
    const table = new dynamodb.TableV2(this, 'Table', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    /** Photos and the published catalog. Versions let us go back to an earlier publication. */
    const media = new s3.Bucket(this, 'Media', {
      ...privateBucket,
      versioned: true,
      lifecycleRules: [{ noncurrentVersionExpiration: Duration.days(90) }],
      // Uploads are authorised by a short-lived signature, not by where they come from.
      cors: [
        { allowedMethods: [s3.HttpMethods.POST], allowedOrigins: ['*'], allowedHeaders: ['*'] },
      ],
    });
    // ── Staff sign-in ───────────────────────────────────────────────────────
    const userPool = new cognito.UserPool(this, 'Staff', {
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      signInCaseSensitive: false,
      passwordPolicy: {
        minLength: 10,
        requireLowercase: true,
        requireDigits: true,
        requireUppercase: false,
        requireSymbols: false,
        tempPasswordValidity: Duration.days(7),
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      userInvitation: {
        emailSubject: 'Tu acceso al panel de Buda Belleza',
        emailBody:
          'Hola. Tu usuario es {username} y tu contraseña temporal es {####}. Vence en 7 días.',
      },
      userVerification: {
        emailSubject: 'Tu código de Buda Belleza',
        emailBody: 'Tu código para cambiar la contraseña es {####}.',
      },
      removalPolicy: RemovalPolicy.RETAIN,
    });
    new cognito.CfnUserPoolGroup(this, 'StaffGroup', {
      userPoolId: userPool.userPoolId,
      groupName: STAFF_GROUP,
    });
    const client = userPool.addClient('Panel', {
      authFlows: { userPassword: true },
      disableOAuth: true,
      preventUserExistenceErrors: true,
      idTokenValidity: Duration.hours(1),
      accessTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(7),
    });

    // ── Admin API ───────────────────────────────────────────────────────────
    const api = new nodejs.NodejsFunction(this, 'Api', {
      entry: join(ROOT, 'backend/src/lambda.ts'),
      projectRoot: join(ROOT, 'backend'),
      depsLockFilePath: join(ROOT, 'backend/package-lock.json'),
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      timeout: Duration.seconds(15),
      environment: { TABLE_NAME: table.tableName, MEDIA_BUCKET: media.bucketName },
      bundling: { minify: true, format: nodejs.OutputFormat.CJS, externalModules: [] },
      logGroup: new logs.LogGroup(this, 'ApiLogs', {
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
    });
    table.grantReadWriteData(api);
    media.grantPut(api, 'products/*');
    media.grantPut(api, 'catalog/catalog.json');

    const httpApi = new apigw.HttpApi(this, 'HttpApi', {
      createDefaultStage: false,
      corsPreflight: {
        allowOrigins: props.allowedOrigins,
        allowMethods: [apigw.CorsHttpMethod.GET, apigw.CorsHttpMethod.POST],
        allowHeaders: ['authorization', 'content-type'],
        maxAge: Duration.hours(1),
      },
    });
    httpApi.addStage('Live', {
      stageName: '$default',
      autoDeploy: true,
      throttle: { rateLimit: 20, burstLimit: 40 },
    });
    httpApi.addRoutes({
      path: '/api/{proxy+}',
      methods: [apigw.HttpMethod.GET, apigw.HttpMethod.POST],
      integration: new HttpLambdaIntegration('ApiIntegration', api),
      authorizer: new HttpJwtAuthorizer(
        'StaffAuthorizer',
        `https://cognito-idp.${this.region}.${this.urlSuffix}/${userPool.userPoolId}`,
        { jwtAudience: [client.userPoolClientId] },
      ),
    });

    // Public identifiers the panel needs to sign in. `prune: false` protects the photos.
    new deployment.BucketDeployment(this, 'PanelConfig', {
      destinationBucket: media,
      destinationKeyPrefix: 'catalog',
      prune: false,
      sources: [
        deployment.Source.jsonData('config.json', {
          cognitoUrl: `https://cognito-idp.${this.region}.${this.urlSuffix}/`,
          clientId: client.userPoolClientId,
        }),
      ],
      cacheControl: [deployment.CacheControl.fromString('public, max-age=300')],
    });

    // ── Spending alert ──────────────────────────────────────────────────────
    const subscribers = [{ subscriptionType: 'EMAIL', address: props.alertEmail }];
    new budgets.CfnBudget(this, 'Budget', {
      budget: {
        budgetType: 'COST',
        timeUnit: 'MONTHLY',
        budgetLimit: { amount: props.budgetUsd, unit: 'USD' },
      },
      notificationsWithSubscribers: [
        {
          notification: {
            notificationType: 'ACTUAL',
            comparisonOperator: 'GREATER_THAN',
            threshold: 80,
          },
          subscribers,
        },
        {
          notification: {
            notificationType: 'FORECASTED',
            comparisonOperator: 'GREATER_THAN',
            threshold: 100,
          },
          subscribers,
        },
      ],
    });

    new CfnOutput(this, 'TableName', { value: table.tableName });
    new CfnOutput(this, 'MediaBucket', { value: media.bucketName });
    new CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });

    const mediaBehavior: cloudfront.BehaviorOptions = {
      origin: origins.S3BucketOrigin.withOriginAccessControl(media),
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      // The Vercel site reads the catalog from here too; everything in it is public.
      responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.CORS_ALLOW_ALL_ORIGINS,
    };
    const behaviors: Record<string, cloudfront.BehaviorOptions> = {
      '/products/*': mediaBehavior,
      '/catalog/*': mediaBehavior,
      '/api/*': {
        origin: new origins.HttpOrigin(Fn.select(2, Fn.split('/', httpApi.apiEndpoint))),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
        cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
        originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
      },
    };
    return { behaviors };
  }
}
