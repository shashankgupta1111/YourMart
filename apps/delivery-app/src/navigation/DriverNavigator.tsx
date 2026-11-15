import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Icon } from '../components/Icon';

import { JobsFeedScreen } from '../screens/JobsFeedScreen';
import { ActiveTripScreen } from '../screens/ActiveTripScreen';
import { EarningsScreen } from '../screens/EarningsScreen';
import { DriverProfileScreen } from '../screens/DriverProfileScreen';

const Tab = createBottomTabNavigator();

export function DriverNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#ffffff' },
        headerTintColor: '#111827',
        headerTitleStyle: { fontWeight: 'bold' },
        tabBarActiveTintColor: '#059669',
        tabBarInactiveTintColor: '#64748b',
        tabBarStyle: {
          borderTopColor: '#e2e8f0',
          backgroundColor: '#ffffff',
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
        name="JobsTab"
        component={JobsFeedScreen}
        options={{
          title: 'Available Deliveries',
          tabBarLabel: 'Deliveries',
          tabBarIcon: ({ color }) => <Icon name="package" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="ActiveTab"
        component={ActiveTripScreen}
        options={{
          title: 'Active Delivery',
          tabBarLabel: 'Active Trip',
          tabBarIcon: ({ color }) => <Icon name="navigation" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="EarningsTab"
        component={EarningsScreen}
        options={{
          title: 'Partner Earnings',
          tabBarLabel: 'Earnings',
          tabBarIcon: ({ color }) => <Icon name="wallet" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={DriverProfileScreen}
        options={{
          title: 'Partner Profile',
          tabBarLabel: 'Profile',
          tabBarIcon: ({ color }) => <Icon name="user" size={20} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}
