import AsyncStorage from '@react-native-async-storage/async-storage';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import { MOBILE_ACCOUNT_TYPES } from '@yourmart/validation';
import { AccountSession, SessionSlots } from '../types/session';

export interface SecureStorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const SESSION_STORAGE_KEYS: Record<MobileAccountType, string> = {
  [UserRole.CUSTOMER]: 'ym.session.CUSTOMER',
  [UserRole.VENDOR]: 'ym.session.VENDOR',
  [UserRole.DELIVERY_PARTNER]: 'ym.session.DELIVERY_PARTNER',
};

export const ACTIVE_ACCOUNT_STORAGE_KEY = 'ym.active_account_type';

/**
 * Default storage adapter backed by AsyncStorage behind a Keychain-ready
 * SecureStorageAdapter interface. Phase 4/5 native linking can swap this
 * adapter for react-native-keychain without changing any callers.
 */
export const asyncStorageSecureAdapter: SecureStorageAdapter = {
  async getItem(key: string): Promise<string | null> {
    return await AsyncStorage.getItem(key);
  },
  async setItem(key: string, value: string): Promise<void> {
    await AsyncStorage.setItem(key, value);
  },
  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
  },
};

export function createMemorySecureStorageAdapter(): SecureStorageAdapter {
  const store = new Map<string, string>();
  return {
    async getItem(key: string): Promise<string | null> {
      return store.get(key) ?? null;
    },
    async setItem(key: string, value: string): Promise<void> {
      store.set(key, value);
    },
    async removeItem(key: string): Promise<void> {
      store.delete(key);
    },
  };
}

export function isMobileAccountType(value: unknown): value is MobileAccountType {
  return (
    typeof value === 'string' &&
    (MOBILE_ACCOUNT_TYPES as readonly string[]).includes(value)
  );
}

const ACCOUNT_TYPE_MAP: Record<(typeof MOBILE_ACCOUNT_TYPES)[number], MobileAccountType> = {
  CUSTOMER: UserRole.CUSTOMER,
  VENDOR: UserRole.VENDOR,
  DELIVERY_PARTNER: UserRole.DELIVERY_PARTNER,
};

export function toMobileAccountType(
  value: (typeof MOBILE_ACCOUNT_TYPES)[number],
): MobileAccountType {
  return ACCOUNT_TYPE_MAP[value];
}

function isValidAccountSession(
  candidate: unknown,
  expectedAccountType: MobileAccountType,
): candidate is AccountSession {
  if (!candidate || typeof candidate !== 'object') {
    return false;
  }

  const record = candidate as Partial<AccountSession>;
  if (
    record.accountType !== expectedAccountType ||
    typeof record.accessToken !== 'string' ||
    record.accessToken.length === 0 ||
    typeof record.refreshToken !== 'string' ||
    record.refreshToken.length === 0 ||
    !record.user ||
    typeof record.user !== 'object'
  ) {
    return false;
  }

  if (record.user.role !== expectedAccountType) {
    return false;
  }

  return typeof record.user.id === 'string' && typeof record.user.phone === 'string';
}

export class SessionStorageService {
  private adapter: SecureStorageAdapter;

  constructor(adapter: SecureStorageAdapter = asyncStorageSecureAdapter) {
    this.adapter = adapter;
  }

  setAdapter(adapter: SecureStorageAdapter): void {
    this.adapter = adapter;
  }

  getSessionKey(accountType: MobileAccountType): string {
    return SESSION_STORAGE_KEYS[accountType];
  }

  async loadSession(accountType: MobileAccountType): Promise<AccountSession | null> {
    const raw = await this.adapter.getItem(this.getSessionKey(accountType));
    if (!raw) {
      return null;
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isValidAccountSession(parsed, accountType)) {
        await this.clearSession(accountType);
        return null;
      }
      return parsed;
    } catch {
      await this.clearSession(accountType);
      return null;
    }
  }

  async saveSession(session: AccountSession): Promise<void> {
    const accountType = session.accountType;
    const role = session.user?.role;
    if (!isValidAccountSession(session, accountType)) {
      throw new Error(
        `Session integrity violation: expected ${accountType} user role, received ${role ?? 'unknown'}`,
      );
    }

    await this.adapter.setItem(
      this.getSessionKey(accountType),
      JSON.stringify(session),
    );
  }

  async clearSession(accountType: MobileAccountType): Promise<void> {
    await this.adapter.removeItem(this.getSessionKey(accountType));
  }

  async loadAllSessions(): Promise<SessionSlots> {
    const [customer, vendor, delivery] = await Promise.all([
      this.loadSession(UserRole.CUSTOMER),
      this.loadSession(UserRole.VENDOR),
      this.loadSession(UserRole.DELIVERY_PARTNER),
    ]);

    return {
      [UserRole.CUSTOMER]: customer,
      [UserRole.VENDOR]: vendor,
      [UserRole.DELIVERY_PARTNER]: delivery,
    };
  }

  async getActiveAccountType(): Promise<MobileAccountType | null> {
    const raw = await this.adapter.getItem(ACTIVE_ACCOUNT_STORAGE_KEY);
    return isMobileAccountType(raw) ? raw : null;
  }

  async setActiveAccountType(accountType: MobileAccountType | null): Promise<void> {
    if (!accountType) {
      await this.adapter.removeItem(ACTIVE_ACCOUNT_STORAGE_KEY);
      return;
    }
    await this.adapter.setItem(ACTIVE_ACCOUNT_STORAGE_KEY, accountType);
  }

  async clearAll(): Promise<void> {
    await Promise.all([
      this.clearSession(UserRole.CUSTOMER),
      this.clearSession(UserRole.VENDOR),
      this.clearSession(UserRole.DELIVERY_PARTNER),
      this.setActiveAccountType(null),
    ]);
  }
}

export const sessionStorage = new SessionStorageService();
