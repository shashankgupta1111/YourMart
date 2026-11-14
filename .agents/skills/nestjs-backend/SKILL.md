---
name: nestjs-backend
description: NestJS backend architecture, dependency injection, business modules, exception filters, DTO validation, and BullMQ background jobs for YourMart API. Use when creating or updating backend endpoints, business services, interceptors, queues, or NestJS modules.
---

# NestJS Backend Engineering for YourMart

The YourMart API (`apps/api`) is a robust NestJS modular monolith designed for high concurrency, type safety, and predictable execution.

## 1. Architectural Patterns & Layering

Each module in `apps/api/src/modules/` follows strict separation of concerns:

```text
modules/orders/
├── dto/
│   ├── create-order.dto.ts      # Class-validator request schemas
│   └── order-response.dto.ts    # Response serialization schemas
├── entities/
│   └── order.entity.ts          # Domain entity abstractions
├── events/
│   └── order-placed.event.ts    # Cross-module domain events
├── guards/
│   └── order-ownership.guard.ts # Authorization verification
├── orders.controller.ts         # HTTP Route handlers & Swagger annotations
├── orders.service.ts            # Core transactional business logic
├── orders.processor.ts          # BullMQ queue consumer for background tasks
└── orders.module.ts             # Module definition, DI providers, exports
```

## 2. Request Lifecycle & Global Pipelines

Configure global pipes, interceptors, and filters in `main.ts`:

```typescript
import { ValidationPipe, ClassSerializerInterceptor } from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { AppModule } from './app.module';
import { TransformInterceptor } from './core/interceptors/transform.interceptor';
import { AllExceptionsFilter } from './core/filters/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Uniform response formatting & exception handling
  app.useGlobalInterceptors(new TransformInterceptor());
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
  app.useGlobalFilters(new AllExceptionsFilter());

  // API Prefix & Versioning
  app.setGlobalPrefix('api/v1');

  await app.listen(process.env.PORT || 4000);
}
bootstrap();
```

## 3. Background Job Processing (BullMQ + Redis)

Offload long-running or failure-prone tasks (push notifications, webhook retries, order auto-cancellation after timeout) to BullMQ:

```typescript
// orders.service.ts
await this.ordersQueue.add(
  'auto-cancel-unaccepted',
  { orderId: order.id },
  { delay: 10 * 60 * 1000 }, // 10 minutes timeout
);

// orders.processor.ts
@Processor('orders')
export class OrdersProcessor extends WorkerHost {
  async process(job: Job<{ orderId: string }>) {
    if (job.name === 'auto-cancel-unaccepted') {
      await this.ordersService.cancelIfStillPending(job.data.orderId);
    }
  }
}
```

## 4. Backend Rules & Guardrails
1. **Never Put Business Logic in Controllers**: Controllers strictly validate DTOs, extract user context from `@CurrentUser()`, call services, and return responses.
2. **Always Inject PrismaService via DI**: Never instantiate `new PrismaClient()` manually.
3. **Use Database Transactions for Multi-Step Mutations**: Use `this.prisma.$transaction(async (tx) => { ... })` whenever updating multiple tables.
4. **Structured Logging**: Use NestJS `Logger` with structured contextual keys (`{ orderId, userId, action }`). Never use `console.log`.
