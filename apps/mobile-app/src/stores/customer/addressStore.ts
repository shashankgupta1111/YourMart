import { create } from 'zustand';
import { UserRole } from '@yourmart/shared-types';
import { CustomerAddress } from '../../features/customer/api/customerApi';
import { registerAccountCleanupHook } from '../sessionRegistryStore';

export interface CustomerAddressState {
  addresses: CustomerAddress[];
  selectedAddressId: string | null;
  setAddresses: (addresses: CustomerAddress[]) => void;
  selectAddress: (addressId: string | null) => void;
  getSelectedAddress: () => CustomerAddress | null;
  reset: () => void;
}

export const useCustomerAddressStore = create<CustomerAddressState>((set, get) => ({
  addresses: [],
  selectedAddressId: null,

  setAddresses: (addresses: CustomerAddress[]) => {
    const currentSelectedId = get().selectedAddressId;
    const stillExists = currentSelectedId
      ? addresses.some((addr) => addr.id === currentSelectedId)
      : false;

    const nextSelectedId = stillExists
      ? currentSelectedId
      : (addresses.find((addr) => addr.isDefault)?.id ?? addresses[0]?.id ?? null);

    set({
      addresses,
      selectedAddressId: nextSelectedId,
    });
  },

  selectAddress: (addressId: string | null) => {
    set({ selectedAddressId: addressId });
  },

  getSelectedAddress: () => {
    const { addresses, selectedAddressId } = get();
    if (selectedAddressId) {
      const selected = addresses.find((addr) => addr.id === selectedAddressId);
      if (selected) {
        return selected;
      }
    }
    return addresses.find((addr) => addr.isDefault) ?? addresses[0] ?? null;
  },

  reset: () => {
    set({
      addresses: [],
      selectedAddressId: null,
    });
  },
}));

// Guarantee customer address state is wiped when the CUSTOMER session logs out
registerAccountCleanupHook((accountType) => {
  if (accountType === UserRole.CUSTOMER) {
    useCustomerAddressStore.getState().reset();
  }
});
