import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CompositeNavigationProp } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UserRole } from '@yourmart/shared-types';
import { ErrorState, Icon, LoadingState } from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useSessionRegistryStore } from '../../../stores/sessionRegistryStore';
import { mobileAuthService } from '../../../services/authService';
import { useCustomerMeQuery } from '../hooks/useCustomerQueries';
import { extractCustomerErrorMessage } from '../api/customerApi';
import { CustomerFeatureStackParamList, CustomerFeatureTabParamList } from '../types';

export type ProfileScreenNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<CustomerFeatureTabParamList, 'CustomerProfileTab'>,
  NativeStackNavigationProp<CustomerFeatureStackParamList>
>;

export interface ProfileScreenProps {
  navigation: ProfileScreenNavigationProp;
}

export function ProfileScreen({ navigation }: ProfileScreenProps) {
  const insets = useSafeAreaInsets();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const sessionUser = useSessionRegistryStore(
    (state) => state.sessions[UserRole.CUSTOMER]?.user ?? null,
  );
  const openAccountSelector = useSessionRegistryStore(
    (state) => state.openAccountSelector,
  );

  const meQuery = useCustomerMeQuery();
  const user = meQuery.data ?? sessionUser;

  const handleLogoutCustomer = async () => {
    setIsLoggingOut(true);
    try {
      await mobileAuthService.logoutAccount(UserRole.CUSTOMER);
    } finally {
      setIsLoggingOut(false);
    }
  };

  if (meQuery.isLoading && !user) {
    return <LoadingState message="Loading profile..." />;
  }

  if (meQuery.error && !user) {
    return (
      <ErrorState
        title="Could not load profile"
        message={extractCustomerErrorMessage(
          meQuery.error,
          'Please check your connection and try again.',
        )}
        onRetry={() => void meQuery.refetch()}
      />
    );
  }

  return (
    <ScrollView
      style={[styles.screen, { paddingTop: insets.top > 0 ? insets.top : spacing.md }]}
      contentContainerStyle={styles.content}
      testID="customer-profile-scroll"
    >
      <Text style={styles.screenTitle}>My Profile</Text>

      {/* Account Card */}
      <View style={styles.profileCard}>
        <View style={styles.avatarCircle}>
          <Icon name="user" size={28} color={colors.brand[700]} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name} testID="profile-user-name">
            {user?.name || 'YourMart Customer'}
          </Text>
          <Text style={styles.phone} testID="profile-user-phone">
            {user?.phone ? `+91 ${user.phone}` : 'Signed in'}
          </Text>
          {user?.email ? <Text style={styles.email}>{user.email}</Text> : null}
        </View>
        <View style={styles.roleBadge}>
          <Text style={styles.roleBadgeText}>CUSTOMER</Text>
        </View>
      </View>

      {/* Quick Links */}
      <View style={styles.menuCard}>
        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => navigation.navigate('AddressBook')}
          testID="profile-address-book-link"
        >
          <View style={styles.menuLeft}>
            <Icon name="pin" size={18} color={colors.brand[600]} />
            <Text style={styles.menuLabel}>Saved Delivery Addresses</Text>
          </View>
          <Icon name="arrow-right" size={16} color={colors.neutral[400]} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => navigation.navigate('CustomerOrdersTab')}
          testID="profile-orders-link"
        >
          <View style={styles.menuLeft}>
            <Icon name="package" size={18} color={colors.brand[600]} />
            <Text style={styles.menuLabel}>Order History & Tracking</Text>
          </View>
          <Icon name="arrow-right" size={16} color={colors.neutral[400]} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => navigation.navigate('Cart')}
          testID="profile-cart-link"
        >
          <View style={styles.menuLeft}>
            <Icon name="cart" size={18} color={colors.brand[600]} />
            <Text style={styles.menuLabel}>My Active Basket</Text>
          </View>
          <Icon name="arrow-right" size={16} color={colors.neutral[400]} />
        </TouchableOpacity>
      </View>

      {/* Workspace Switcher & Customer-Only Logout */}
      <View style={styles.menuCard}>
        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => void openAccountSelector()}
          testID="profile-switch-account-button"
        >
          <View style={styles.menuLeft}>
            <Icon name="refresh" size={18} color={colors.accent.indigo} />
            <Text style={styles.menuLabel}>Switch Account / Workspace</Text>
          </View>
          <Icon name="arrow-right" size={16} color={colors.neutral[400]} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => void handleLogoutCustomer()}
          disabled={isLoggingOut}
          testID="profile-logout-customer-button"
        >
          <View style={styles.menuLeft}>
            <Icon name="log-out" size={18} color={colors.status.error} />
            <Text style={styles.logoutText}>
              {isLoggingOut ? 'Signing Out...' : 'Sign Out (Customer Only)'}
            </Text>
          </View>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.surface.background,
  },
  content: {
    paddingHorizontal: spacing.md,
    paddingBottom: 40,
  },
  screenTitle: {
    fontSize: typography.fontSize.heading,
    fontWeight: '800',
    color: colors.neutral[900],
    marginBottom: spacing.md,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
    ...theme.shadow.card,
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  phone: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[600],
    marginTop: 2,
  },
  email: {
    fontSize: 12,
    color: colors.neutral[500],
    marginTop: 2,
  },
  roleBadge: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.brand[700],
  },
  menuCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  menuLabel: {
    fontSize: typography.fontSize.body,
    fontWeight: '600',
    color: colors.neutral[800],
  },
  logoutText: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.status.error,
  },
  divider: {
    height: 1,
    backgroundColor: colors.neutral[100],
  },
});
