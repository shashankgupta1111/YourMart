---
name: socket-io
description: Real-time event streaming, WebSocket architecture with Socket.IO, room-based broadcasting, and driver live tracking for YourMart. Use when implementing live order tracking, vendor order alerts, delivery driver location updates, or real-time admin metrics.
---

# Real-Time WebSocket Architecture (Socket.IO) for YourMart

YourMart uses Socket.IO atop NestJS to power instantaneous order status updates, vendor ringing alerts, and live delivery partner vehicle tracking on customer maps.

## 1. Gateway & Room Architecture

Sockets are organized into secure, scoped rooms:

| Room Pattern | Target Audience | Purpose |
|---|---|---|
| `order:{orderId}` | Customer & Assigned Driver | Order status transitions, delivery location pings |
| `shop:{shopId}` | Shop Owner & Staff | New incoming order notifications, item cancellations |
| `delivery-fleet:{serviceAreaId}` | Online Delivery Partners | New delivery assignment broadcast offers |
| `admin:orders` | Admin Dashboard | Real-time platform order monitoring feed |

## 2. NestJS WebSocket Gateway Implementation

```typescript
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { UseGuards } from '@nestjs/common';
import { WsJwtGuard } from '../auth/guards/ws-jwt.guard';

@WebSocketGateway({
  cors: { origin: '*' },
  namespace: '/realtime',
})
@UseGuards(WsJwtGuard)
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  handleConnection(client: Socket) {
    const user = client.data.user;
    // Automatically join role and user rooms
    client.join(`user:${user.sub}`);
    if (user.vendorId) client.join(`vendor:${user.vendorId}`);
  }

  handleDisconnect(client: Socket) {
    // Cleanup if needed
  }

  @SubscribeMessage('join:order')
  handleJoinOrder(@ConnectedSocket() client: Socket, @MessageBody() data: { orderId: string }) {
    client.join(`order:${data.orderId}`);
  }

  // Delivery partner streams live coordinates (throttled every 3-5 seconds)
  @SubscribeMessage('delivery:location_update')
  handleLocationUpdate(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { orderId: string; lat: number; lng: number; heading: number },
  ) {
    // Broadcast live location only to the customer watching this order
    this.server.to(`order:${data.orderId}`).emit('order:driver_location', {
      lat: data.lat,
      lng: data.lng,
      heading: data.heading,
      updatedAt: new Date().toISOString(),
    });
  }

  // Helper method called by backend services
  broadcastOrderStatus(orderId: string, status: string, payload: any) {
    this.server.to(`order:${orderId}`).emit('order:status_change', {
      orderId,
      status,
      payload,
      timestamp: new Date().toISOString(),
    });
  }
}
```

## 3. High Availability with Redis Adapter

When scaling the NestJS API across multiple containers or VPS instances, configure `@socket.io/redis-adapter` so events emitted on Container A reach clients connected to Container B.

```typescript
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';

const pubClient = createClient({ url: process.env.REDIS_URL });
const subClient = pubClient.duplicate();
await Promise.all([pubClient.connect(), subClient.connect()]);

ioServer.adapter(createAdapter(pubClient, subClient));
```

## 4. Best Practices
1. **Always Authenticate at Handshake**: Sockets must pass `auth: { token: 'Bearer ...' }` in connection options. Reject unauthenticated handshakes.
2. **Throttle GPS Location Emissions**: Mobile delivery app must throttle location emissions to at most once every 3 seconds to preserve device battery and network bandwidth.
3. **HTTP Fallback**: Always ensure state transitions persist to PostgreSQL first, then emit socket events second. If socket is lost, the client refetches via REST.
