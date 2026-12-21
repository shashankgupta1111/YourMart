import * as fs from 'fs';
import * as path from 'path';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { TransformInterceptor } from './core/interceptors/transform.interceptor';
import { AllExceptionsFilter } from './core/filters/all-exceptions.filter';
import { AppLogger } from './core/logger/app-logger.service';

/**
 * Load .env files (local app .env then monorepo root .env) without overriding
 * environment variables already provided by the shell or container runtime.
 */
function loadEnvFiles(): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../.env'),
  ];

  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      let value = line.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  }
}

loadEnvFiles();

const DEFAULT_DEV_CORS_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:4000',
  'http://127.0.0.1:4000',
];

export function parseCorsOrigins(
  rawOrigins = process.env.CORS_ORIGINS,
  nodeEnv = process.env.NODE_ENV,
): string[] {
  const parsed = (rawOrigins ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (nodeEnv === 'production') {
    if (parsed.length === 0 || parsed.includes('*')) {
      throw new Error(
        'FATAL: CORS_ORIGINS must be explicitly configured without wildcards (*) in production.',
      );
    }
    return parsed;
  }

  const nonWildcard = parsed.filter((origin) => origin !== '*');
  return Array.from(new Set([...DEFAULT_DEV_CORS_ORIGINS, ...nonWildcard]));
}

async function createApp(): Promise<NestExpressApplication> {
  const allowedOrigins = parseCorsOrigins();

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
    logger: new AppLogger(),
  });

  // Security headers (allow cross-origin image/icon loads for mobile & admin clients)
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  // Serve downloaded icons & test media assets from /assets
  const publicAssetsCandidates = [
    path.resolve(process.cwd(), 'public/assets'),
    path.resolve(__dirname, '../public/assets'),
    path.resolve(__dirname, '../../public/assets'),
  ];
  const publicAssetsDir = publicAssetsCandidates.find((dir) => fs.existsSync(dir));
  if (publicAssetsDir) {
    app.useStaticAssets(publicAssetsDir, { prefix: '/assets/' });
  }

  // Enable CORS with explicit allowlist (native mobile requests without Origin header are permitted)
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} is not allowed by CORS policy`), false);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Global uniform interceptor and error filter
  app.useGlobalInterceptors(new TransformInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());

  // API prefix & versioning
  app.setGlobalPrefix('api/v1');

  // Swagger OpenAPI Documentation (disabled in production to avoid exposing internal routes)
  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('YourMart Hyperlocal Marketplace API')
      .setDescription('Official REST API documentation for YourMart customer, vendor, delivery, and admin services.')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  return app;
}

type ExpressHandler = (req: Request, res: Response) => void;

let cachedHandler: ExpressHandler | null = null;
let initPromise: Promise<ExpressHandler> | null = null;

async function getServerlessHandler(): Promise<ExpressHandler> {
  if (cachedHandler) {
    return cachedHandler;
  }
  if (!initPromise) {
    initPromise = (async () => {
      const app = await createApp();
      await app.init();
      const instance = app.getHttpAdapter().getInstance() as ExpressHandler;
      cachedHandler = instance;
      return instance;
    })().catch((err: unknown) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export default async function handler(req: Request, res: Response): Promise<void> {
  const expressApp = await getServerlessHandler();
  expressApp(req, res);
}

async function bootstrap() {
  const app = await createApp();
  const port = process.env.PORT || 4000;
  await app.listen(port);
  console.log(`YourMart API running at http://localhost:${port}/api/v1`);
  if (process.env.NODE_ENV !== 'production') {
    console.log(`Swagger Docs available at http://localhost:${port}/api/docs`);
  }
}

if (!process.env.VERCEL) {
  bootstrap().catch((err: unknown) => {
    console.error('Failed to bootstrap YourMart API:', err);
    process.exit(1);
  });
}
