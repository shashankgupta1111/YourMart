---
name: jest-testing
description: Unit and integration testing using Jest, NestJS testing modules, mocking strategies, and test fixtures for YourMart backend and shared packages. Use when writing unit tests, mocking database queries, testing business services, or running automated test suites.
---

# Jest Unit & Integration Testing for YourMart

Every core business flow in YourMart must have automated test coverage to guarantee system stability and prevent regressions.

## 1. Test Architecture

- **Unit Tests (`*.spec.ts`)**: Fast, memory-only tests testing services, pipes, guards, and utility functions in isolation using mocks.
- **Integration Tests (`*.e2e-spec.ts`)**: Tests testing HTTP endpoints against a real or ephemeral PostgreSQL + Redis container.

## 2. NestJS Service Unit Test Pattern

Mocking PrismaService and external dependencies cleanly:

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { OrdersService } from './orders.service';
import { PrismaService } from '../../core/database/prisma.service';
import { BadRequestException } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';

describe('OrdersService', () => {
  let service: OrdersService;
  let prisma: { order: any; $transaction: any };

  beforeEach(async () => {
    prisma = {
      order: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn((callback) => callback(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  });

  it('should transition an ACCEPTED order to PREPARING', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'order-123',
      status: OrderStatus.ACCEPTED,
    });
    prisma.order.update.mockResolvedValue({
      id: 'order-123',
      status: OrderStatus.PREPARING,
    });

    const updated = await service.updateStatus('order-123', OrderStatus.PREPARING);
    expect(updated.status).toBe(OrderStatus.PREPARING);
  });

  it('should reject invalid transition from DELIVERED to CANCELLED', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'order-123',
      status: OrderStatus.DELIVERED,
    });

    await expect(
      service.updateStatus('order-123', OrderStatus.CANCELLED),
    ).rejects.toThrow(BadRequestException);
  });
});
```

## 3. Testing Rules
1. **Mock External Network Calls**: Never call real Razorpay or Firebase servers in automated tests. Mock HTTP clients.
2. **Deterministic Test Fixtures**: Seed tests with standardized UUIDs and fixtures.
3. **Assert Edge Cases**: Test zero quantity, negative prices, expired coupons, and concurrent stock checkouts.
