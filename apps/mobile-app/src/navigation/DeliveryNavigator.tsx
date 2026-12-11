import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Icon } from '../components/Icon';
import { colors } from '../theme';
import { DeliveryStackParamList, DeliveryTabParamList } from './types';
import {
  DeliveryActiveTripPlaceholderScreen,
  DeliveryEarningsPlaceholderScreen,
  DeliveryJobsFeedPlaceholderScreen,
  DeliveryProfilePlaceholderScreen,
  DeliveryStackPlaceholderScreen,
} from '../features/delivery/screens/DeliveryPlaceholders';

const Stack = createNativeStackNavigator<DeliveryStackParamList>();
const Tab = createBottomTabNavigator<DeliveryTabParamList>();

function DeliveryTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#ffffff' },
        headerTintColor: colors.neutral[900],
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: colors.brand[600],
        tabBarInactiveTintColor: colors.neutral[500],
        tabBarStyle: {
          borderTopColor: colors.neutral[200],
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
        name="DeliveryJobsTab"
        component={DeliveryJobsFeedPlaceholderScreen}
        options={{
          title: 'Available Deliveries',
          tabBarLabel: 'Deliveries',
          tabBarIcon: ({ color }) => <Icon name="package" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="DeliveryActiveTripTab"
        component={DeliveryActiveTripPlaceholderScreen}
        options={{
          title: 'Active Delivery',
          tabBarLabel: 'Active Trip',
          tabBarIcon: ({ color }) => <Icon name="navigation" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="DeliveryEarningsTab"
        component={DeliveryEarningsPlaceholderScreen}
        options={{
          title: 'Partner Earnings',
          tabBarLabel: 'Earnings',
          tabBarIcon: ({ color }) => <Icon name="wallet" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="DeliveryProfileTab"
        component={DeliveryProfilePlaceholderScreen}
        options={{
          title: 'Partner Profile',
          tabBarLabel: 'Profile',
          tabBarIcon: ({ color }) => <Icon name="user" size={20} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

function DeliveryJobDetailPlaceholder() {
  return (
    <DeliveryStackPlaceholderScreen
      title="Delivery Job Details"
      description="Inspect pickup shop details, drop zone, and claim job."
    />
  );
}

function DeliveryHistoryPlaceholder() {
  return (
    <DeliveryStackPlaceholderScreen
      title="Delivery History"
      description="Completed trips and handover logs."
    />
  );
}

function DeliveryKycPlaceholder() {
  return (
    <DeliveryStackPlaceholderScreen
      title="Partner KYC"
      description="Driver license, vehicle registration, and verification status."
    />
  );
}

export function DeliveryNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#ffffff' },
        headerTintColor: colors.neutral[900],
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Stack.Screen
        name="DeliveryTabs"
        component={DeliveryTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="DeliveryJobDetail"
        component={DeliveryJobDetailPlaceholder}
        options={{ title: 'Job Details' }}
      />
      <Stack.Screen
        name="DeliveryHistory"
        component={DeliveryHistoryPlaceholder}
        options={{ title: 'Trip History' }}
      />
      <Stack.Screen
        name="DeliveryKyc"
        component={DeliveryKycPlaceholder}
        options={{ title: 'Partner Verification' }}
      />
    </Stack.Navigator>
  );
}
