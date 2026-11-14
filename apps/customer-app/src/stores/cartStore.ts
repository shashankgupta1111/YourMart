import { create } from 'zustand';

export interface CartItem {
  shopProductId: string;
  productName: string;
  price: number;
  quantity: number;
}

interface CartState {
  shopId: string | null;
  shopName: string | null;
  items: CartItem[];
  addItem: (shopId: string, shopName: string, item: Omit<CartItem, 'quantity'>) => { conflict: boolean };
  updateQuantity: (shopProductId: string, delta: number) => void;
  removeItem: (shopProductId: string) => void;
  clearCart: () => void;
  subtotal: () => number;
  totalItemCount: () => number;
}

export const useCartStore = create<CartState>((set, get) => ({
  shopId: null,
  shopName: null,
  items: [],

  addItem: (shopId, shopName, item) => {
    const current = get();

    // Single-shop cart isolation check
    if (current.shopId && current.shopId !== shopId && current.items.length > 0) {
      return { conflict: true };
    }

    const existingIndex = current.items.findIndex(
      (i) => i.shopProductId === item.shopProductId,
    );

    if (existingIndex > -1) {
      const updated = [...current.items];
      const existing = updated[existingIndex];
      if (existing) {
        existing.quantity += 1;
      }
      set({ items: updated });
    } else {
      set({
        shopId,
        shopName,
        items: [...current.items, { ...item, quantity: 1 }],
      });
    }

    return { conflict: false };
  },

  updateQuantity: (shopProductId, delta) => {
    const current = get();
    const updated = current.items
      .map((i) => {
        if (i.shopProductId === shopProductId) {
          return { ...i, quantity: i.quantity + delta };
        }
        return i;
      })
      .filter((i) => i.quantity > 0);

    if (updated.length === 0) {
      set({ items: [], shopId: null, shopName: null });
    } else {
      set({ items: updated });
    }
  },

  removeItem: (shopProductId) => {
    const current = get();
    const updated = current.items.filter((i) => i.shopProductId !== shopProductId);
    if (updated.length === 0) {
      set({ items: [], shopId: null, shopName: null });
    } else {
      set({ items: updated });
    }
  },

  clearCart: () => set({ shopId: null, shopName: null, items: [] }),

  subtotal: () => {
    return get().items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  },

  totalItemCount: () => {
    return get().items.reduce((sum, item) => sum + item.quantity, 0);
  },
}));
