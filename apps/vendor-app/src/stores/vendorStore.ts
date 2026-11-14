import { create } from 'zustand';

interface ShopInfo {
  id: string;
  name: string;
  isOpen: boolean;
  minOrderAmount: number;
}

interface VendorState {
  vendorId: string;
  businessName: string;
  activeShop: ShopInfo;
  subscriptionTier: string;
  toggleShopOpen: () => void;
}

export const useVendorStore = create<VendorState>((set, get) => ({
  vendorId: 'vendor-1',
  businessName: 'Royal Fruits & Veggies LLP',
  activeShop: {
    id: 'shp-1',
    name: 'Fresh Greens Superstore',
    isOpen: true,
    minOrderAmount: 150,
  },
  subscriptionTier: 'GROWTH',
  toggleShopOpen: () => {
    const current = get().activeShop;
    set({
      activeShop: {
        ...current,
        isOpen: !current.isOpen,
      },
    });
  },
}));
