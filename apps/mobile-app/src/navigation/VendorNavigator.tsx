import React, { useState } from 'react';
import { createNativeStackNavigator, NativeStackNavigationProp } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import { VerificationStatus } from '@yourmart/shared-types';
import { ErrorState } from '../components/ErrorState';
import { Icon } from '../components/Icon';
import { LoadingState } from '../components/LoadingState';
import { colors } from '../theme';
import { VendorStackParamList, VendorTabParamList } from './types';
import {
  getApiErrorMessage,
  useVendorProfileQuery,
} from '../features/vendor/hooks/useVendorQueries';
import { CatalogueScreen } from '../features/vendor/screens/CatalogueScreen';
import { DashboardScreen } from '../features/vendor/screens/DashboardScreen';
import { InventoryScreen } from '../features/vendor/screens/InventoryScreen';
import { KycStatusScreen } from '../features/vendor/screens/KycStatusScreen';
import { LiveOrdersScreen } from '../features/vendor/screens/LiveOrdersScreen';
import { OrderDetailScreen } from '../features/vendor/screens/OrderDetailScreen';
import { ShopSettingsScreen } from '../features/vendor/screens/ShopSettingsScreen';
import { SubscriptionScreen } from '../features/vendor/screens/SubscriptionScreen';
import { VendorKycScreen } from '../features/vendor/screens/VendorKycScreen';
import {
  NotificationBellBadge,
  NotificationsScreen,
} from '../features/notifications/NotificationsScreen';

const Stack = createNativeStackNavigator<VendorStackParamList>();
const Tab = createBottomTabNavigator<VendorTabParamList>();

function VendorHeaderBell() {
  const navigation = useNavigation<NativeStackNavigationProp<VendorStackParamList>>();
  return (
    <NotificationBellBadge
      testID="vendor-header-notifications"
      onPress={() => navigation.navigate('VendorNotifications')}
    />
  );
}

function VendorTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerRight: () => <VendorHeaderBell />,
        tabBarActiveTintColor: colors.brand[600],
        tabBarInactiveTintColor: colors.neutral[500],
        tabBarStyle: {
          backgroundColor: '#ffffff',
          borderTopColor: colors.neutral[200],
          height: 84,
          paddingBottom: 26,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tab.Screen
        name="VendorDashboardTab"
        component={DashboardScreen}
        options={{
          title: 'Store Dashboard',
          tabBarLabel: 'Dashboard',
          tabBarIcon: ({ color }) => <Icon name="dashboard" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="VendorOrdersTab"
        component={LiveOrdersScreen}
        options={{
          title: 'Live Orders',
          tabBarLabel: 'Orders',
          tabBarIcon: ({ color }) => <Icon name="zap" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="VendorCatalogueTab"
        component={CatalogueScreen}
        options={{
          title: 'Catalogue',
          tabBarLabel: 'Catalogue',
          tabBarIcon: ({ color }) => <Icon name="package" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="VendorSubscriptionTab"
        component={SubscriptionScreen}
        options={{
          title: 'Billing & Plans',
          tabBarLabel: 'Billing',
          tabBarIcon: ({ color }) => <Icon name="card" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="VendorSettingsTab"
        component={ShopSettingsScreen}
        options={{
          title: 'Store Settings',
          tabBarLabel: 'Settings',
          tabBarIcon: ({ color }) => <Icon name="settings" size={20} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

function VendorKycRouteScreen() {
  const profileQuery = useVendorProfileQuery();
  return <VendorKycScreen existingProfile={profileQuery.data ?? null} />;
}

export function VendorNavigator() {
  const profileQuery = useVendorProfileQuery();
  const [editingKyc, setEditingKyc] = useState(false);

  if (profileQuery.isLoading) {
    return <LoadingState message="Loading merchant workspace..." />;
  }

  if (profileQuery.isError) {
    return (
      <ErrorState
        title="Unable to load vendor profile"
        message={getApiErrorMessage(profileQuery.error)}
        onRetry={() => {
          void profileQuery.refetch();
        }}
      />
    );
  }

  const profile = profileQuery.data ?? null;

  // Onboarding gate: require registration & APPROVED KYC before exposing merchant tabs
  if (!profile) {
    return <VendorKycScreen existingProfile={null} />;
  }

  if (profile.verificationStatus !== VerificationStatus.APPROVED) {
    if (editingKyc) {
      return (
        <VendorKycScreen
          existingProfile={profile}
          onSubmitted={() => {
            setEditingKyc(false);
          }}
        />
      );
    }

    return (
      <KycStatusScreen
        profile={profile}
        isRefreshing={profileQuery.isFetching}
        onRefresh={() => {
          void profileQuery.refetch();
        }}
        onEditKyc={() => {
          setEditingKyc(true);
        }}
      />
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#ffffff' },
        headerTintColor: colors.neutral[900],
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Stack.Screen
        name="VendorTabs"
        component={VendorTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="VendorOrderDetail"
        component={OrderDetailScreen}
        options={{ title: 'Order Details' }}
      />
      <Stack.Screen
        name="VendorInventory"
        component={InventoryScreen}
        options={{ title: 'Inventory & Stock' }}
      />
      <Stack.Screen
        name="VendorKyc"
        component={VendorKycRouteScreen}
        options={{ title: 'Vendor Verification' }}
      />
      <Stack.Screen
        name="VendorNotifications"
        component={NotificationsScreen}
        options={{ title: 'Notifications' }}
      />
    </Stack.Navigator>
  );
}
