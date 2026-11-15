import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';

import { DashboardScreen } from '../screens/DashboardScreen';
import { LiveOrdersScreen } from '../screens/LiveOrdersScreen';
import { CatalogueScreen } from '../screens/CatalogueScreen';
import { SubscriptionScreen } from '../screens/SubscriptionScreen';
import { ShopSettingsScreen } from '../screens/ShopSettingsScreen';

const Tab = createBottomTabNavigator();

export function VendorNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#ffffff' },
        headerTintColor: '#111827',
        headerTitleStyle: { fontWeight: 'bold' },
        tabBarActiveTintColor: '#059669',
        tabBarInactiveTintColor: '#6b7280',
        tabBarStyle: {
          borderTopColor: '#e5e7eb',
          backgroundColor: '#ffffff',
          height: 60,
          paddingBottom: 8,
          paddingTop: 8,
        },
      }}
    >
      <Tab.Screen
        name="DashboardTab"
        component={DashboardScreen}
        options={{
          title: 'Store Dashboard',
          tabBarLabel: 'Dashboard',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>📊</Text>,
        }}
      />
      <Tab.Screen
        name="OrdersTab"
        component={LiveOrdersScreen}
        options={{
          title: 'Live Orders',
          tabBarLabel: 'Orders',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⚡</Text>,
        }}
      />
      <Tab.Screen
        name="CatalogueTab"
        component={CatalogueScreen}
        options={{
          title: 'Inventory & Stock',
          tabBarLabel: 'Catalogue',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>📦</Text>,
        }}
      />
      <Tab.Screen
        name="SubscriptionTab"
        component={SubscriptionScreen}
        options={{
          title: 'Subscription',
          tabBarLabel: 'Billing',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>💎</Text>,
        }}
      />
      <Tab.Screen
        name="SettingsTab"
        component={ShopSettingsScreen}
        options={{
          title: 'Store Settings',
          tabBarLabel: 'Settings',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⚙️</Text>,
        }}
      />
    </Tab.Navigator>
  );
}
