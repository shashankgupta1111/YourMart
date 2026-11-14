import { create } from 'zustand';

interface DriverState {
  driverId: string;
  name: string;
  vehicleType: string;
  isOnline: boolean;
  isVerified: boolean;
  toggleOnline: () => void;
}

export const useDriverStore = create<DriverState>((set, get) => ({
  driverId: 'dp-1',
  name: 'Karthik Raja',
  vehicleType: 'BIKE',
  isOnline: true,
  isVerified: true,
  toggleOnline: () => set({ isOnline: !get().isOnline }),
}));
