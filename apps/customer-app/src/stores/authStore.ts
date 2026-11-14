import { create } from 'zustand';

export interface UserProfile {
  id: string;
  phone: string;
  name: string;
  email?: string;
  role: string;
}

interface AuthState {
  token: string | null;
  user: UserProfile | null;
  isAuthenticated: boolean;
  setAuth: (token: string, user: UserProfile) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: 'mock-jwt-customer-token',
  user: {
    id: 'user-cust-1',
    phone: '+91 98765 43210',
    name: 'Priya Sharma',
    email: 'priya@gmail.com',
    role: 'CUSTOMER',
  },
  isAuthenticated: true,
  setAuth: (token, user) => set({ token, user, isAuthenticated: true }),
  logout: () => set({ token: null, user: null, isAuthenticated: false }),
}));
