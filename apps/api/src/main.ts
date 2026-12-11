import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { TransformInterceptor } from './core/interceptors/transform.interceptor';
import { AllExceptionsFilter } from './core/filters/all-exceptions.filter';
import { AppLogger } from './core/logger/app-logger.service';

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
  return nonWildcard.length > 0 ? nonWildcard : DEFAULT_DEV_CORS_ORIGINS;
}

async function bootstrap() {
  const allowedOrigins = parseCorsOrigins();

  const app = await NestFactory.create(AppModule, {
    logger: new AppLogger(),
  });

  // Security headers
  app.use(helmet());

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

  // Swagger OpenAPI Documentation
  const config = new DocumentBuilder()
    .setTitle('YourMart Hyperlocal Marketplace API')
    .setDescription('Official REST API documentation for YourMart customer, vendor, delivery, and admin services.')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 4000;
  await app.listen(port);
  console.log(`YourMart API running at http://localhost:${port}/api/v1`);
  console.log(`Swagger Docs available at http://localhost:${port}/api/docs`);
}
bootstrap().catch((err: unknown) => {
  console.error('Failed to bootstrap YourMart API:', err);
  process.exit(1);
});
