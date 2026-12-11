import { create } from 'zustand';
import { UserRole } from '@yourmart/shared-types';
import {
  CartShopConflictInfo,
  CartShopSummary,
  ServerCartItem,
  ServerCartResponse,
} from '../../features/customer/api/customerApi';
import { registerAccountCleanupHook } from '../sessionRegistryStore';

export interface CustomerCartState {
  cartId: string | null;
  shop: CartShopSummary | null;
  items: ServerCartItem[];
  itemCount: number;
  subtotal: number;
  pendingConflict: CartShopConflictInfo | null;
  lastSyncedAt: string | null;
  syncFromServer: (cart: ServerCartResponse) => void;
  setPendingConflict: (conflict: CartShopConflictInfo | null) => void;
  clearPendingConflict: () => void;
  getItemQuantity: (shopProductId: string) => number;
  getCartItemByProductId: (shopProductId: string) => ServerCartItem | undefined;
  reset: () => void;
}

const INITIAL_CART_STATE = {
  cartId: null,
  shop: null,
  items: [] as ServerCartItem[],
  itemCount: 0,
  subtotal: 0,
  pendingConflict: null as CartShopConflictInfo | null,
  lastSyncedAt: null as string | null,
};

export const useCustomerCartStore = create<CustomerCartState>((set, get) => ({
  ...INITIAL_CART_STATE,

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
  },

  setPendingConflict: (conflict: CartShopConflictInfo | null) => {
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
  },
}));

// Guarantee customer cart state is wiped when the CUSTOMER session logs out
registerAccountCleanupHook((accountType) => {
  if (accountType === UserRole.CUSTOMER) {
    useCustomerCartStore.getState().reset();
  }
});
