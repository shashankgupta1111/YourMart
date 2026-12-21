import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { UserRole } from '@yourmart/shared-types';
import {
  CartShopConflictInfo,
  CartShopSummary,
  ServerCartItem,
  ServerCartResponse,
} from '../../features/customer/api/customerApi';
import { registerAccountCleanupHook } from '../sessionRegistryStore';

export const CUSTOMER_CART_STORAGE_KEY = 'yourmart:customer:cart:v1';

export interface LocalCartItemInput {
  shopProductId: string;
  variantId?: string | null;
  variantName?: string | null;
  productName: string;
  brand?: string | null;
  image?: string | null;
  unitPrice: number;
  mrp?: number | null;
  availableStock: number;
}

export interface LocalCartConflict extends CartShopConflictInfo {
  pendingShop?: CartShopSummary;
  pendingItem?: LocalCartItemInput;
}

interface PersistedCartSnapshot {
  shop: CartShopSummary | null;
  items: ServerCartItem[];
}

export interface CustomerCartState {
  cartId: string | null;
  shop: CartShopSummary | null;
  items: ServerCartItem[];
  itemCount: number;
  subtotal: number;
  pendingConflict: LocalCartConflict | null;
  lastSyncedAt: string | null;
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  addLocalItem: (params: {
    shop: CartShopSummary;
    item: LocalCartItemInput;
    quantity?: number;
    replaceExisting?: boolean;
  }) => boolean;
  replaceConflictItem: () => boolean;
  updateLocalItemQuantity: (cartItemId: string, nextQuantity: number) => void;
  removeLocalItem: (cartItemId: string) => void;
  clearLocalCart: () => void;
  syncFromServer: (cart: ServerCartResponse) => void;
  setPendingConflict: (conflict: LocalCartConflict | null) => void;
  clearPendingConflict: () => void;
  getItemQuantity: (shopProductId: string) => number;
  getCartItemByProductId: (shopProductId: string) => ServerCartItem | undefined;
  reset: () => void;
}

function computeTotals(items: ServerCartItem[]): { itemCount: number; subtotal: number } {
  let itemCount = 0;
  let subtotal = 0;
  for (const item of items) {
    itemCount += item.quantity;
    subtotal += item.unitPrice * item.quantity;
  }
  return {
    itemCount,
    subtotal: Number(subtotal.toFixed(2)),
  };
}

function persistSnapshot(shop: CartShopSummary | null, items: ServerCartItem[]): void {
  const payload: PersistedCartSnapshot = { shop, items };
  if (items.length === 0) {
    AsyncStorage.removeItem(CUSTOMER_CART_STORAGE_KEY).catch(() => undefined);
    return;
  }
  AsyncStorage.setItem(CUSTOMER_CART_STORAGE_KEY, JSON.stringify(payload)).catch(
    () => undefined,
  );
}

const INITIAL_CART_STATE = {
  cartId: null as string | null,
  shop: null as CartShopSummary | null,
  items: [] as ServerCartItem[],
  itemCount: 0,
  subtotal: 0,
  pendingConflict: null as LocalCartConflict | null,
  lastSyncedAt: null as string | null,
  isHydrated: false,
};

export const useCustomerCartStore = create<CustomerCartState>((set, get) => ({
  ...INITIAL_CART_STATE,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(CUSTOMER_CART_STORAGE_KEY);
      if (!raw) {
        set({ isHydrated: true });
        return;
      }
      const parsed = JSON.parse(raw) as Partial<PersistedCartSnapshot>;
      const items = Array.isArray(parsed.items) ? parsed.items : [];
      const shop = items.length > 0 ? (parsed.shop ?? null) : null;
      const { itemCount, subtotal } = computeTotals(items);
      set({
        cartId: items.length > 0 ? 'local-cart' : null,
        shop,
        items,
        itemCount,
        subtotal,
        isHydrated: true,
      });
    } catch {
      set({ isHydrated: true });
    }
  },

  addLocalItem: ({ shop, item, quantity = 1, replaceExisting = false }) => {
    const state = get();
    const safeQty = Math.max(1, Math.floor(quantity));

    // Enforce single-shop basket locally without any server round-trip
    if (
      state.items.length > 0 &&
      state.shop &&
      state.shop.id !== shop.id &&
      !replaceExisting
    ) {
      set({
        pendingConflict: {
          code: 'CART_DIFFERENT_SHOP_CONFLICT',
          message: `Your basket currently has items from ${state.shop.name}. Replace basket with items from ${shop.name}?`,
          existingShopName: state.shop.name,
          newShopName: shop.name,
          shopProductId: item.shopProductId,
          quantity: safeQty,
          pendingShop: shop,
          pendingItem: item,
        },
      });
      return false;
    }

    const baseItems =
      state.shop && state.shop.id !== shop.id ? [] : [...state.items];

    const normalizedVariantId = item.variantId ?? null;
    const existingIdx = baseItems.findIndex(
      (existing) =>
        existing.shopProductId === item.shopProductId &&
        (existing.variantId ?? null) === normalizedVariantId,
    );

    const existing = existingIdx >= 0 ? baseItems[existingIdx] : undefined;
    if (existing) {
      const maxAllowed =
        item.availableStock > 0 ? item.availableStock : existing.quantity + safeQty;
      const nextQty = Math.min(existing.quantity + safeQty, maxAllowed);
      baseItems[existingIdx] = {
        ...existing,
        variantId: normalizedVariantId,
        variantName: item.variantName ?? existing.variantName ?? null,
        quantity: nextQty,
        unitPrice: item.unitPrice,
        totalItemPrice: Number((item.unitPrice * nextQty).toFixed(2)),
        availableStock: item.availableStock,
        inStock: item.availableStock >= nextQty,
      };
    } else {
      const localItemKey = normalizedVariantId
        ? `${item.shopProductId}:${normalizedVariantId}`
        : item.shopProductId;
      const nextItem: ServerCartItem = {
        id: localItemKey,
        shopProductId: item.shopProductId,
        variantId: normalizedVariantId,
        variantName: item.variantName ?? null,
        productName: item.productName,
        brand: item.brand ?? null,
        image: item.image ?? null,
        quantity: safeQty,
        unitPrice: item.unitPrice,
        mrp: item.mrp ?? null,
        totalItemPrice: Number((item.unitPrice * safeQty).toFixed(2)),
        availableStock: item.availableStock,
        inStock: item.availableStock >= safeQty,
      };
      baseItems.push(nextItem);
    }

    const { itemCount, subtotal } = computeTotals(baseItems);
    set({
      cartId: 'local-cart',
      shop,
      items: baseItems,
      itemCount,
      subtotal,
      pendingConflict: null,
    });
    persistSnapshot(shop, baseItems);
    return true;
  },

  replaceConflictItem: () => {
    const conflict = get().pendingConflict;
    if (!conflict?.pendingShop || !conflict.pendingItem) {
      set({ pendingConflict: null });
      return false;
    }
    return get().addLocalItem({
      shop: conflict.pendingShop,
      item: conflict.pendingItem,
      quantity: conflict.quantity,
      replaceExisting: true,
    });
  },

  updateLocalItemQuantity: (cartItemId: string, nextQuantity: number) => {
    const state = get();
    if (nextQuantity <= 0) {
      state.removeLocalItem(cartItemId);
      return;
    }

    const updatedItems = state.items.map((item) => {
      if (item.id !== cartItemId && item.shopProductId !== cartItemId) {
        return item;
      }
      return {
        ...item,
        quantity: nextQuantity,
        totalItemPrice: Number((item.unitPrice * nextQuantity).toFixed(2)),
        inStock: item.availableStock >= nextQuantity,
      };
    });

    const { itemCount, subtotal } = computeTotals(updatedItems);
    set({
      items: updatedItems,
      itemCount,
      subtotal,
    });
    persistSnapshot(state.shop, updatedItems);
  },

  removeLocalItem: (cartItemId: string) => {
    const state = get();
    const remaining = state.items.filter(
      (item) => item.id !== cartItemId && item.shopProductId !== cartItemId,
    );
    const nextShop = remaining.length > 0 ? state.shop : null;
    const { itemCount, subtotal } = computeTotals(remaining);
    set({
      cartId: remaining.length > 0 ? state.cartId : null,
      shop: nextShop,
      items: remaining,
      itemCount,
      subtotal,
    });
    persistSnapshot(nextShop, remaining);
  },

  clearLocalCart: () => {
    set({
      cartId: null,
      shop: null,
      items: [],
      itemCount: 0,
      subtotal: 0,
      pendingConflict: null,
    });
    persistSnapshot(null, []);
  },

  syncFromServer: (cart: ServerCartResponse) => {
    set({
      cartId: cart.cartId,
      shop: cart.shop,
      items: cart.items,
      itemCount: cart.itemCount,
      subtotal: cart.subtotal,
      pendingConflict: null,
      lastSyncedAt: new Date().toISOString(),
    });
    persistSnapshot(cart.shop, cart.items);
  },

  setPendingConflict: (conflict: LocalCartConflict | null) => {
    set({ pendingConflict: conflict });
  },

  clearPendingConflict: () => {
    set({ pendingConflict: null });
  },

  getItemQuantity: (shopProductId: string) => {
    const match = get().items.find((item) => item.shopProductId === shopProductId);
    return match ? match.quantity : 0;
  },

  getCartItemByProductId: (shopProductId: string) => {
    return get().items.find((item) => item.shopProductId === shopProductId);
  },

  reset: () => {
    set({
      cartId: null,
      shop: null,
      items: [],
      itemCount: 0,
      subtotal: 0,
      pendingConflict: null,
      lastSyncedAt: null,
    });
    persistSnapshot(null, []);
  },
}));

// Hydrate persisted cart from phone storage on module load
void useCustomerCartStore.getState().hydrate();

// Guarantee customer cart state is wiped when the CUSTOMER session logs out
registerAccountCleanupHook((accountType) => {
  if (accountType === UserRole.CUSTOMER) {
    useCustomerCartStore.getState().reset();
  }
});
