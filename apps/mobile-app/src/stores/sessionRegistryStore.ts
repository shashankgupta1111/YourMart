import { create } from 'zustand';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import {
  AccountCleanupHook,
  AccountSession,
  PendingDeepLinkRoute,
  SessionSlots,
} from '../types/session';
import { sessionStorage } from '../services/sessionStorage';

export function createEmptySessionSlots(): SessionSlots {
  return {
    [UserRole.CUSTOMER]: null,
    [UserRole.VENDOR]: null,
    [UserRole.DELIVERY_PARTNER]: null,
  };
}

const cleanupHooks = new Set<AccountCleanupHook>();

export function registerAccountCleanupHook(hook: AccountCleanupHook): () => void {
  cleanupHooks.add(hook);
  return () => {
    cleanupHooks.delete(hook);
  };
}

function runAccountCleanupHooks(accountType: MobileAccountType): void {
  cleanupHooks.forEach((hook) => {
    hook(accountType);
  });
}

export interface SessionRegistryState {
  hydrated: boolean;
  activeAccountType: MobileAccountType | null;
  workspaceEpoch: number;
  sessions: SessionSlots;
  pendingDeepLink: PendingDeepLinkRoute | null;
  hydrate: () => Promise<void>;
  setSession: (session: AccountSession) => Promise<void>;
  updateTokens: (
    accountType: MobileAccountType,
    tokens: { accessToken: string; refreshToken: string; sessionId?: string },
  ) => Promise<void>;
  switchWorkspace: (accountType: MobileAccountType) => Promise<boolean>;
  openAccountSelector: () => Promise<void>;
  logout: (accountType: MobileAccountType) => Promise<void>;
  logoutAll: () => Promise<void>;
  setPendingDeepLink: (route: PendingDeepLinkRoute | null) => void;
  resetForTests: () => void;
}

export const useSessionRegistryStore = create<SessionRegistryState>((set, get) => ({
  hydrated: false,
  activeAccountType: null,
  workspaceEpoch: 0,
  sessions: createEmptySessionSlots(),
  pendingDeepLink: null,

  hydrate: async () => {
    const [sessions, savedActiveType] = await Promise.all([
      sessionStorage.loadAllSessions(),
      sessionStorage.getActiveAccountType(),
    ]);

    const resolvedActive =
      savedActiveType && sessions[savedActiveType] ? savedActiveType : null;

    set((state) => ({
      hydrated: true,
      sessions,
      activeAccountType: resolvedActive,
      workspaceEpoch: state.workspaceEpoch + 1,
    }));
  },

  setSession: async (session: AccountSession) => {
    await sessionStorage.saveSession(session);
    await sessionStorage.setActiveAccountType(session.accountType);

    set((state) => ({
      hydrated: true,
      activeAccountType: session.accountType,
      workspaceEpoch: state.workspaceEpoch + 1,
      sessions: {
        ...state.sessions,
        [session.accountType]: session,
      },
    }));
  },

  updateTokens: async (accountType, tokens) => {
    const existing = get().sessions[accountType] ?? null;
    if (!existing) {
      return;
    }

    const updated: AccountSession = {
      ...existing,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      sessionId: tokens.sessionId ?? existing.sessionId,
      updatedAt: new Date().toISOString(),
    };

    await sessionStorage.saveSession(updated);

    set((state) => ({
      sessions: {
        ...state.sessions,
        [accountType]: updated,
      },
    }));
  },

  switchWorkspace: async (accountType: MobileAccountType) => {
    const targetSession = get().sessions[accountType] ?? null;
    if (!targetSession) {
      return false;
    }

    await sessionStorage.setActiveAccountType(accountType);

    set((state) => ({
      activeAccountType: accountType,
      workspaceEpoch: state.workspaceEpoch + 1,
    }));

    return true;
  },

  openAccountSelector: async () => {
    await sessionStorage.setActiveAccountType(null);
    set((state) => ({
      activeAccountType: null,
      workspaceEpoch: state.workspaceEpoch + 1,
    }));
  },

  logout: async (accountType: MobileAccountType) => {
    await sessionStorage.clearSession(accountType);

    const isCurrentActive = get().activeAccountType === accountType;
    if (isCurrentActive) {
      await sessionStorage.setActiveAccountType(null);
    }

    runAccountCleanupHooks(accountType);

    set((state) => ({
      activeAccountType: isCurrentActive ? null : state.activeAccountType,
      workspaceEpoch: state.workspaceEpoch + 1,
      sessions: {
        ...state.sessions,
        [accountType]: null,
      },
    }));
  },

  logoutAll: async () => {
    await sessionStorage.clearAll();
    runAccountCleanupHooks(UserRole.CUSTOMER);
    runAccountCleanupHooks(UserRole.VENDOR);
    runAccountCleanupHooks(UserRole.DELIVERY_PARTNER);

    set((state) => ({
      activeAccountType: null,
      workspaceEpoch: state.workspaceEpoch + 1,
      sessions: createEmptySessionSlots(),
      pendingDeepLink: null,
    }));
  },

  setPendingDeepLink: (route) => {
    set({ pendingDeepLink: route });
  },

  resetForTests: () => {
    set({
      hydrated: false,
      activeAccountType: null,
      workspaceEpoch: 0,
      sessions: createEmptySessionSlots(),
      pendingDeepLink: null,
    });
  },
}));
