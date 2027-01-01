import { join } from 'node:path';
import {
  aws_apigatewayv2 as apigw,
  aws_budgets as budgets,
  aws_certificatemanager as acm,
  aws_cloudfront as cloudfront,
  aws_cloudfront_origins as origins,
  aws_cognito as cognito,
  aws_dynamodb as dynamodb,
  aws_lambda as lambda,
  aws_lambda_nodejs as nodejs,
  aws_logs as logs,
  aws_route53 as route53,
  aws_route53_targets as targets,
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
import { PUBLIC_ROUTES, STAFF_GROUP } from '../src/api.ts';
import { PAGE_QUERY } from '../src/pages.ts';

const ROOT = join(import.meta.dirname, '../..');

const DOMAIN = 'buda.beauty';
const WWW = `www.${DOMAIN}`;
/** Marks everything we pay for, so the budget leaves out the account's other projects. */
const PROJECT = 'buda-belleza';

/** One address for the store: sends www, and the app shell's own file name, to the main one. */
const VIEWER_REQUEST = `
function handler(event) {
  var request = event.request;
  var host = request.headers.host ? request.headers.host.value : '';
  var uri = request.uri === '/index.html' ? '/' : request.uri;
  if (host !== '${WWW}' && uri === request.uri) return request;

  var params = [];
  for (var key in request.querystring) {
    var entry = request.querystring[key];
    var values = entry.multiValue || [entry];
    for (var i = 0; i < values.length; i++) params.push(key + '=' + values[i].value);
  }
  var location = 'https://${DOMAIN}' + uri + (params.length ? '?' + params.join('&') : '');
  return { statusCode: 301, statusDescription: 'Moved Permanently', headers: { location: { value: location } } };
}
`;

export interface BudaBellezaStackProps extends StackProps {
  /** Built site to publish. */
  siteDirectory: string;
  /** Monthly spend, in USD, that triggers the alert emails. */
  budgetUsd: number;
  alertEmail: string;
  /** Other sites allowed to use the panel's API, e.g. the Vercel domain. */
  allowedOrigins?: string[];
}

/**
 * The store at buda.beauty and its panel. The site's resources were first installed from another
 * project: their construct ids must not change, or CloudFormation would replace the live store.
 */
export class BudaBellezaStack extends Stack {
  constructor(scope: Construct, id: string, props: BudaBellezaStackProps) {
    super(scope, id, { ...props, tags: { Project: PROJECT } });

    /** Site, photos and published catalog. Versions let us go back to an earlier publication. */
    const bucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.RETAIN,
      versioned: true,
      lifecycleRules: [{ noncurrentVersionExpiration: Duration.days(90) }],
      // Uploads are authorised by a short-lived signature, not by where they come from.
      cors: [
        { allowedMethods: [s3.HttpMethods.POST], allowedOrigins: ['*'], allowedHeaders: ['*'] },
      ],
    });
    const { apiEndpoint, pageRoutes } = this.addBackend(bucket, props);

    // ── CDN ─────────────────────────────────────────────────────────────────
    const zone = route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', {
      hostedZoneId: Fn.importValue('BudaBellezaDns:ExportsOutputRefZoneA5DE4B6864A9A0D8'),
      zoneName: DOMAIN,
    });
    const site = {
      origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      functionAssociations: [
        {
          eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
          function: new cloudfront.Function(this, 'RedirectWww', {
            runtime: cloudfront.FunctionRuntime.JS_2_0,
            comment: 'Redirect www and /index.html to buda.beauty',
            code: cloudfront.FunctionCode.fromInline(VIEWER_REQUEST),
          }),
        },
      ],
    };
    // The Vercel site can read these from here too; everything in them is public.
    const shared = {
      ...site,
      responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.CORS_ALLOW_ALL_ORIGINS,
    };
    const api = new origins.HttpOrigin(Fn.select(2, Fn.split('/', apiEndpoint)));
    const htmlCache = new cloudfront.CachePolicy(this, 'HtmlCachePolicy', {
      defaultTtl: Duration.minutes(5),
      minTtl: Duration.seconds(0),
      // How long the last good copy of a page can stand in while the backend fails.
      maxTtl: Duration.days(1),
      // At most 10, the quota of a policy. Tracking codes in shared links reuse the same copy.
      queryStringBehavior: cloudfront.CacheQueryStringBehavior.allowList(...PAGE_QUERY),
      enableAcceptEncodingBrotli: true,
      enableAcceptEncodingGzip: true,
    });
    const page = {
      ...site,
      origin: api,
      cachePolicy: htmlCache,
      responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
    };
    const distribution = new cloudfront.Distribution(this, 'SiteDistribution', {
      comment: 'Buda Belleza website',
      domainNames: [DOMAIN, WWW],
      certificate: new acm.Certificate(this, 'Certificate', {
        domainName: DOMAIN,
        subjectAlternativeNames: [WWW],
        validation: acm.CertificateValidation.fromDns(zone),
      }),
      // Includes Mexico and the US.
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      // No custom error pages: they would also replace the API's own errors.
      // The backend writes every page: its title, description and status, for WhatsApp and Google.
      defaultBehavior: page,
      additionalBehaviors: {
        '/assets/*': site,
        '/media/*': site,
        '/products/*': shared,
        '/catalog/*': shared,
        // Before the files below: product codes can have dots.
        '/producto/*': page,
        '/api/*': {
          origin: api,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
        // Page addresses have no dots; files do: robots.txt, sitemap.xml, favicon.svg…
        '*.*': {
          ...site,
          cachePolicy: htmlCache,
          responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
        },
      },
    });
    // Visitors must not reach the backend for a page before it can answer.
    distribution.node.addDependency(...pageRoutes);
    const target = route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution));
    new route53.ARecord(this, 'ApexAliasA', { zone, target });
    new route53.AaaaRecord(this, 'ApexAliasAaaa', { zone, target });
    new route53.ARecord(this, 'WwwAliasA', { zone, target, recordName: 'www' });
    new route53.AaaaRecord(this, 'WwwAliasAaaa', { zone, target, recordName: 'www' });

    // ── Site files ──────────────────────────────────────────────────────────
    const assets = new deployment.BucketDeployment(this, 'SiteAssets', {
      destinationBucket: bucket,
      sources: [deployment.Source.asset(props.siteDirectory, { exclude: ['*.html'] })],
      // Tabs still open on the previous version keep loading its files, and staff photos stay.
      prune: false,
      memoryLimit: 1024,
      cacheControl: [deployment.CacheControl.fromString('public, max-age=31536000, immutable')],
    });
    const shell = new deployment.BucketDeployment(this, 'SiteShell', {
      destinationBucket: bucket,
      sources: [deployment.Source.asset(props.siteDirectory, { exclude: ['**', '!index.html'] })],
      prune: false,
      memoryLimit: 1024,
      cacheControl: [deployment.CacheControl.fromString('no-cache')],
      distribution,
      distributionPaths: ['/*'],
    });
    shell.node.addDependency(assets);

    // The previous panel's stack (BudaBellezaAdmin) still imports these.
    this.exportValue(bucket.bucketArn);
    this.exportValue(bucket.bucketName);
    this.exportValue(distribution.distributionId);

    new CfnOutput(this, 'SiteUrl', { value: `https://${DOMAIN}` });
    new CfnOutput(this, 'DistributionDomainName', { value: distribution.distributionDomainName });
    new CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
    new CfnOutput(this, 'BucketName', { value: bucket.bucketName });
  }

  /** Installs the panel's services and returns the API's address and its public page routes. */
  private addBackend(bucket: s3.Bucket, props: BudaBellezaStackProps) {
    // ── Data ────────────────────────────────────────────────────────────────
    const table = new dynamodb.TableV2(this, 'Table', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: true,
      // Orders and counters, after 12 months.
      timeToLiveAttribute: 'expiresAt',
      removalPolicy: RemovalPolicy.RETAIN,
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
        emailSubject: 'Tu acceso al panel de Buda Beauty',
        emailBody:
          'Hola. Tu usuario es {username} y tu contraseña temporal es {####}. Vence en 7 días.',
      },
      userVerification: {
        emailSubject: 'Tu código de Buda Beauty',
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
      // It also writes the pages, and Lambda gives CPU in proportion to memory.
      memorySize: 1024,
      timeout: Duration.seconds(15),
      environment: { TABLE_NAME: table.tableName, MEDIA_BUCKET: bucket.bucketName },
      bundling: {
        minify: true,
        format: nodejs.OutputFormat.CJS,
        externalModules: [],
        // The ES modules of each package: only what is used gets in.
        mainFields: ['module', 'main'],
        // The store itself, built as in `npm run build:aws`.
        esbuildArgs: {
          '--alias': [`site=${join(ROOT, 'src/entry-server.tsx')}`],
          '--jsx': 'automatic',
        },
        define: {
          'import.meta.env.VITE_BACKEND_URL': JSON.stringify('/'),
          'process.env.NODE_ENV': JSON.stringify('production'),
        },
      },
      logGroup: new logs.LogGroup(this, 'ApiLogs', {
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
    });
    table.grantReadWriteData(api);
    bucket.grantPut(api, 'products/*');
    bucket.grantPut(api, 'catalog/catalog.json');
    bucket.grantPut(api, 'sitemap.xml');
    bucket.grantRead(api, 'index.html');
    bucket.grantRead(api, 'catalog/catalog.json');

    const httpApi = new apigw.HttpApi(this, 'HttpApi', {
      createDefaultStage: false,
      corsPreflight: props.allowedOrigins && {
        allowOrigins: props.allowedOrigins,
        allowMethods: [apigw.CorsHttpMethod.GET, apigw.CorsHttpMethod.POST],
        allowHeaders: ['authorization', 'content-type'],
        maxAge: Duration.hours(1),
      },
    });
    const stage = httpApi.addStage('Live', {
      stageName: '$default',
      autoDeploy: true,
      throttle: { rateLimit: 50, burstLimit: 100 },
    });
    const integration = new HttpLambdaIntegration('ApiIntegration', api);
    httpApi.addRoutes({
      path: '/api/{proxy+}',
      methods: [apigw.HttpMethod.GET, apigw.HttpMethod.POST],
      integration,
      authorizer: new HttpJwtAuthorizer(
        'StaffAuthorizer',
        `https://cognito-idp.${this.region}.${this.urlSuffix}/${userPool.userPoolId}`,
        { jwtAudience: [client.userPoolClientId] },
      ),
    });

    // Public: orders and counters. Their own low limits keep a flood from costing much or from
    // slowing the panel down.
    const publicRoutes = [...PUBLIC_ROUTES].flatMap((route) => {
      const [method, path] = route.split(' ');
      return httpApi.addRoutes({ path, methods: [method as apigw.HttpMethod], integration });
    });
    const liveStage = stage.node.defaultChild as apigw.CfnStage;
    liveStage.addPropertyOverride(
      'RouteSettings',
      Object.fromEntries(
        [...PUBLIC_ROUTES].map((route) => [
          route,
          { ThrottlingRateLimit: 10, ThrottlingBurstLimit: 20 },
        ]),
      ),
    );
    for (const route of publicRoutes) liveStage.node.addDependency(route);

    // Public: the store's pages, built only from published files. API Gateway picks the most
    // specific route, so /api/ keeps its own.
    const pageRoutes = ['/', '/{proxy+}'].flatMap((path) =>
      httpApi.addRoutes({
        path,
        methods: [apigw.HttpMethod.GET, apigw.HttpMethod.HEAD],
        integration,
      }),
    );

    // Public identifiers the panel needs to sign in. `prune: false` protects the catalog.
    new deployment.BucketDeployment(this, 'PanelConfig', {
      destinationBucket: bucket,
      destinationKeyPrefix: 'catalog',
      prune: false,
      memoryLimit: 1024,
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
        costFilters: { TagKeyValue: [`user:Project$${PROJECT}`] },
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
    new CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });

    return { apiEndpoint: httpApi.apiEndpoint, pageRoutes };
  }
}
