import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { colors } from '@yourmart/ui-tokens';
import { Icon } from '../components/Icon';

import { DashboardScreen } from '../screens/DashboardScreen';
import { LiveOrdersScreen } from '../screens/LiveOrdersScreen';
import { CatalogueScreen } from '../screens/CatalogueScreen';
import { SubscriptionScreen } from '../screens/SubscriptionScreen';
import { ShopSettingsScreen } from '../screens/ShopSettingsScreen';

export type VendorTabParamList = {
  DashboardTab: undefined;
  OrdersTab: undefined;
  CatalogueTab: undefined;
  SubscriptionTab: undefined;
  SettingsTab: undefined;
};

const Tab = createBottomTabNavigator<VendorTabParamList>();

export function VendorNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: '#059669', // Emerald brand
        tabBarInactiveTintColor: '#64748b',
        tabBarStyle: {
          backgroundColor: '#ffffff',
          borderTopColor: '#e2e8f0',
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
        name="DashboardTab"
        component={DashboardScreen}
        options={{
          title: 'Store Dashboard',
          tabBarLabel: 'Dashboard',
          tabBarIcon: ({ color }) => <Icon name="dashboard" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="OrdersTab"
        component={LiveOrdersScreen}
        options={{
          title: 'Live Orders',
          tabBarLabel: 'Orders',
          tabBarIcon: ({ color }) => <Icon name="zap" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="CatalogueTab"
        component={CatalogueScreen}
        options={{
          title: 'Inventory & Stock',
          tabBarLabel: 'Catalogue',
          tabBarIcon: ({ color }) => <Icon name="package" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="SubscriptionTab"
        component={SubscriptionScreen}
        options={{
          title: 'Billing & Plans',
          tabBarLabel: 'Billing',
          tabBarIcon: ({ color }) => <Icon name="card" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="SettingsTab"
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
