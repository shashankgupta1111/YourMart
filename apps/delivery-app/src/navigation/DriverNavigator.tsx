import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';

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
        name="JobsTab"
        component={JobsFeedScreen}
        options={{
          title: 'Dispatch Jobs',
          tabBarLabel: 'Jobs Feed',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>📦</Text>,
        }}
      />
      <Tab.Screen
        name="ActiveTab"
        component={ActiveTripScreen}
        options={{
          title: 'Active Navigation',
          tabBarLabel: 'Active Trip',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>🛵</Text>,
        }}
      />
      <Tab.Screen
        name="EarningsTab"
        component={EarningsScreen}
        options={{
          title: 'Driver Earnings',
          tabBarLabel: 'Earnings',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>💵</Text>,
        }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={DriverProfileScreen}
        options={{
          title: 'Partner Profile',
          tabBarLabel: 'Profile',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>👤</Text>,
        }}
      />
    </Tab.Navigator>
  );
}
