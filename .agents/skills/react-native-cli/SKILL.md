---
name: react-native-cli
description: Mobile application development using React Native CLI for Customer, Vendor, and Delivery partner apps in YourMart. Use when implementing mobile features, configuring native modules, setting up React Navigation, managing offline caching, or building for iOS and Android.
---

# React Native CLI Development for YourMart

YourMart provides three independent mobile applications built with **React Native CLI** (not Expo) to enable full native customization for background geolocation, Bluetooth receipt printing, and high-performance camera document scanning.

## 1. Mobile Apps Matrix

| Application | Target User | Key Requirements |
|---|---|---|
| `customer-app` | Consumers | Fast browse, smooth animations, cart per shop, live order tracking, location picker |
| `vendor-app` | Store Owners | Fast order alerts, instant accept/reject, catalog & inventory management, receipt print |
| `delivery-app` | Delivery Fleet | High-accuracy background GPS tracking, battery optimization, turn-by-turn navigation |

## 2. Standard Client Stack

- **Framework**: React Native CLI (Latest stable, TypeScript template)
- **Navigation**: `@react-navigation/native` + `@react-navigation/native-stack` + `@react-navigation/bottom-tabs`
- **Server State**: `@tanstack/react-query` (Automatic caching, refetch on reconnect, optimistic updates)
- **Client State**: `zustand` (Lightweight persistent auth session and active cart state)
- **Forms & Validation**: `react-hook-form` with `@hookform/resolvers/zod`
- **Persistent Storage**: `react-native-mmkv` for ultra-fast local storage; `react-native-keychain` for JWT access and refresh tokens
- **Maps**: `react-native-maps` for Google Maps integration
- **Push Notifications**: `@react-native-firebase/messaging`

## 3. Directory Layout Pattern for Mobile Apps

```text
apps/<app-name>/
├── android/
├── ios/
├── src/
│   ├── assets/          # Icons, vectors, images
│   ├── components/      # Atomic UI components (Button, Input, Card, Modal)
│   ├── navigation/      # RootNavigator, AuthStack, MainTabs, NavigationTypes
│   ├── screens/         # Feature screens organized by flow
│   ├── hooks/           # Custom React hooks (useLocation, useOrderUpdates)
│   ├── services/        # HTTP API client instances, socket listeners
│   ├── stores/          # Zustand store definitions (authStore, cartStore)
│   ├── types/           # App-specific UI interfaces
│   └── utils/           # Formatters (currency, distance, date)
├── index.js
└── package.json
```

## 4. State Management Standards

### Persistent Auth Store Pattern (Zustand + Keychain)
```typescript
import { create } from 'zustand';
import * as Keychain from 'react-native-keychain';

interface AuthState {
  isAuthenticated: boolean;
  user: UserProfile | null;
  setSession: (tokens: { accessToken: string; refreshToken: string }, user: UserProfile) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  isAuthenticated: false,
  user: null,
  setSession: async ({ accessToken, refreshToken }, user) => {
    await Keychain.setGenericPassword('auth_tokens', JSON.stringify({ accessToken, refreshToken }));
    set({ isAuthenticated: true, user });
  },
  logout: async () => {
    await Keychain.resetGenericPassword();
    set({ isAuthenticated: false, user: null });
  },
}));
```

## 5. Mobile Best Practices
1. **Never Store Secrets in Client Code**: No Razorpay key secrets or admin tokens in mobile apps.
2. **Handle Offline & Poor Connectivity**: Gracefully notify user when offline; cache catalogue queries via TanStack Query.
3. **Safe Area & Hardware Back Button**: Always wrap views in `SafeAreaView` from `react-native-safe-area-context` and handle Android hardware back press cleanly.
4. **List Performance**: Use `@shopify/flash-list` instead of standard `FlatList` for long product listings to maintain 60 FPS.
