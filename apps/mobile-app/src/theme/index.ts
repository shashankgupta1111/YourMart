import { colors, radii, spacing, typography } from '@yourmart/ui-tokens';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';

export { colors, radii, spacing, typography };

export interface WorkspaceVisualMeta {
  accountType: MobileAccountType;
  title: string;
  subtitle: string;
  badgeLabel: string;
  accentColor: string;
  accentBg: string;
  accentBorder: string;
  iconName: 'cart' | 'store' | 'bike';
}

export const WORKSPACE_META: Record<MobileAccountType, WorkspaceVisualMeta> = {
  [UserRole.CUSTOMER]: {
    accountType: UserRole.CUSTOMER,
    title: 'Customer',
    subtitle: 'Order fresh groceries & essentials from neighbourhood shops in 15 mins',
    badgeLabel: 'Shopper',
    accentColor: colors.brand[600],
    accentBg: colors.brand[50],
    accentBorder: colors.brand[200],
    iconName: 'cart',
  },
  [UserRole.VENDOR]: {
    accountType: UserRole.VENDOR,
    title: 'Vendor Partner',
    subtitle: 'Manage your storefront, live orders, inventory & payouts',
    badgeLabel: 'Merchant',
    accentColor: colors.accent.indigo,
    accentBg: '#eef2ff',
    accentBorder: '#c7d2fe',
    iconName: 'store',
  },
  [UserRole.DELIVERY_PARTNER]: {
    accountType: UserRole.DELIVERY_PARTNER,
    title: 'Delivery Partner',
    subtitle: 'Claim hyperlocal delivery jobs, navigate trips & track earnings',
    badgeLabel: 'Rider',
    accentColor: colors.accent.amberDark,
    accentBg: '#fffbeb',
    accentBorder: '#fde68a',
    iconName: 'bike',
  },
};

export const theme = {
  colors,
  spacing,
  radii,
  typography,
  surface: {
    background: colors.neutral[50],
    card: '#ffffff',
    elevated: '#ffffff',
    border: colors.neutral[200],
    divider: colors.neutral[100],
    splash: colors.brand[900],
  },
  text: {
    primary: colors.neutral[900],
    secondary: colors.neutral[600],
    muted: colors.neutral[500],
    inverse: '#ffffff',
    brand: colors.brand[600],
    danger: colors.status.error,
  },
  shadow: {
    card: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
      elevation: 2,
    },
    elevated: {
      shadowColor: colors.brand[900],
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 16,
      elevation: 6,
    },
  },
} as const;

export type AppTheme = typeof theme;
