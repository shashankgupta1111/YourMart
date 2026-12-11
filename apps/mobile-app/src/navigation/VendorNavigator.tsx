import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Icon } from '../components/Icon';
import { colors } from '../theme';
import { VendorStackParamList, VendorTabParamList } from './types';
import {
  VendorCataloguePlaceholderScreen,
  VendorDashboardPlaceholderScreen,
  VendorLiveOrdersPlaceholderScreen,
  VendorSettingsPlaceholderScreen,
  VendorStackPlaceholderScreen,
  VendorSubscriptionPlaceholderScreen,
} from '../features/vendor/screens/VendorPlaceholders';

const Stack = createNativeStackNavigator<VendorStackParamList>();
const Tab = createBottomTabNavigator<VendorTabParamList>();

function VendorTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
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
        component={VendorDashboardPlaceholderScreen}
        options={{
          title: 'Store Dashboard',
          tabBarLabel: 'Dashboard',
          tabBarIcon: ({ color }) => <Icon name="dashboard" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="VendorOrdersTab"
        component={VendorLiveOrdersPlaceholderScreen}
        options={{
          title: 'Live Orders',
          tabBarLabel: 'Orders',
          tabBarIcon: ({ color }) => <Icon name="zap" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="VendorCatalogueTab"
        component={VendorCataloguePlaceholderScreen}
        options={{
          title: 'Inventory & Stock',
          tabBarLabel: 'Catalogue',
          tabBarIcon: ({ color }) => <Icon name="package" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="VendorSubscriptionTab"
        component={VendorSubscriptionPlaceholderScreen}
        options={{
          title: 'Billing & Plans',
          tabBarLabel: 'Billing',
          tabBarIcon: ({ color }) => <Icon name="card" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="VendorSettingsTab"
        component={VendorSettingsPlaceholderScreen}
        options={{
          title: 'Store Settings',
          tabBarLabel: 'Settings',
          tabBarIcon: ({ color }) => <Icon name="settings" size={20} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

function VendorOrderDetailPlaceholder() {
  return (
    <VendorStackPlaceholderScreen
      title="Order Fulfillment"
      description="Accept, pack, or assign delivery for an individual order."
    />
  );
}

function VendorInventoryPlaceholder() {
  return (
    <VendorStackPlaceholderScreen
      title="Stock Management"
      description="Update available units and low-stock thresholds."
    />
  );
}

function VendorKycPlaceholder() {
  return (
    <VendorStackPlaceholderScreen
      title="Vendor Onboarding & KYC"
      description="Submit business registration and FSSAI/GST documents."
    />
  );
}

export function VendorNavigator() {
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
        component={VendorOrderDetailPlaceholder}
        options={{ title: 'Order Details' }}
      />
      <Stack.Screen
        name="VendorInventory"
        component={VendorInventoryPlaceholder}
        options={{ title: 'Inventory' }}
      />
      <Stack.Screen
        name="VendorKyc"
        component={VendorKycPlaceholder}
        options={{ title: 'Vendor Verification' }}
      />
    </Stack.Navigator>
  );
}
