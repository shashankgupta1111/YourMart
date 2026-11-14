---
name: firebase
description: Firebase Cloud Messaging (FCM) push notifications, device token registration, topic messaging, background notification handling, and FCM Admin SDK integration for YourMart. Use when implementing push alerts, order notification triggers, or mobile FCM listeners.
---

# Firebase Cloud Messaging (FCM) Integration for YourMart

YourMart relies on FCM to deliver critical order alerts (e.g. "New Order Received!" for vendors, "Out for Delivery!" for customers) even when the mobile apps are closed or backgrounded.

## 1. Device Token Architecture

```sql
CREATE TABLE user_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fcm_token VARCHAR(512) UNIQUE NOT NULL,
  platform VARCHAR(20) NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_devices_user ON user_devices(user_id);
```

## 2. Server-Side Notification Service (Firebase Admin SDK)

```typescript
import * as admin from 'firebase-admin';

// Initialize Firebase Admin with service account credentials
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
  });
}

export async function sendOrderPushNotification(
  tokens: string[],
  title: string,
  body: string,
  dataPayload: Record<string, string>,
) {
  if (tokens.length === 0) return;

  const message: admin.messaging.MulticastMessage = {
    tokens,
    notification: { title, body },
    data: dataPayload,
    android: {
      priority: 'high',
      notification: {
        channelId: 'yourmart_orders_channel',
        sound: 'order_ring.wav', // High priority chime for vendors
      },
    },
    apns: {
      payload: {
        aps: {
          sound: 'order_ring.caf',
          badge: 1,
        },
      },
    },
  };

  const response = await admin.messaging().sendEachForMulticast(message);
  
  // Clean up invalid or expired tokens automatically
  response.responses.forEach((resp, idx) => {
    if (!resp.success && resp.error?.code === 'messaging/registration-token-not-registered') {
      // Deactivate token in DB
    }
  });
}
```

## 3. High-Priority Notification Channels (Mobile Setup)

In React Native Android setup:
- Create Android Notification Channel with `Importance.HIGH` and custom notification sound (`order_ring.mp3` placed in `android/app/src/main/res/raw`).
- For vendor app, configure the notification to ring repeatedly until dismissed or accepted.

## 4. Best Practices
1. **Never Send Sensitive Data in Notification Bodies**: Do not include customer address or full order details in cleartext notification payloads. Send an ID (`{ orderId: "..." }`) and let the app fetch secured details over HTTPS.
2. **Handle Invalidation**: Handle `registration-token-not-registered` errors immediately by deactivating tokens in the database to prevent wasted FCM calls.
3. **Queue Notifications**: Always dispatch push notification jobs through BullMQ so slow FCM network roundtrips never block the HTTP response of an order transition.
