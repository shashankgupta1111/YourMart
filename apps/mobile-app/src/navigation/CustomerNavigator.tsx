import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Icon } from '../components/Icon';
import { colors } from '../theme';
import { CustomerStackParamList, CustomerTabParamList } from './types';
import {
  CustomerHomePlaceholderScreen,
  CustomerNotificationsPlaceholderScreen,
  CustomerOrdersPlaceholderScreen,
  CustomerProfilePlaceholderScreen,
  CustomerStackPlaceholderScreen,
} from '../features/customer/screens/CustomerPlaceholders';

const Stack = createNativeStackNavigator<CustomerStackParamList>();
const Tab = createBottomTabNavigator<CustomerTabParamList>();

function CustomerTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand[600],
        tabBarInactiveTintColor: colors.neutral[500],
        tabBarStyle: {
          borderTopColor: colors.neutral[200],
          backgroundColor: '#ffffff',
          height: 84,
          paddingBottom: 26,
          paddingTop: 8,
        },
      }}
    >
      <Tab.Screen
        name="CustomerHomeTab"
        component={CustomerHomePlaceholderScreen}
        options={{
          tabBarLabel: 'Home',
          tabBarIcon: ({ color }) => <Icon name="home" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="CustomerOrdersTab"
        component={CustomerOrdersPlaceholderScreen}
        options={{
          tabBarLabel: 'Orders',
          tabBarIcon: ({ color }) => <Icon name="package" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="CustomerNotificationsTab"
        component={CustomerNotificationsPlaceholderScreen}
        options={{
          tabBarLabel: 'Alerts',
          tabBarIcon: ({ color }) => <Icon name="bell" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="CustomerProfileTab"
        component={CustomerProfilePlaceholderScreen}
        options={{
          tabBarLabel: 'Profile',
          tabBarIcon: ({ color }) => <Icon name="user" size={20} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

function ShopDetailPlaceholder() {
  return (
    <CustomerStackPlaceholderScreen
      title="Store Catalogue"
      description="Browse products and add items to your shop basket."
    />
  );
}

function CartPlaceholder() {
  return (
    <CustomerStackPlaceholderScreen
      title="My Basket"
      description="Review basket quantities before checkout."
    />
  );
}

function CheckoutPlaceholder() {
  return (
    <CustomerStackPlaceholderScreen
      title="Checkout & Pay"
      description="Select delivery address and complete Razorpay or COD checkout."
    />
  );
}

function OrderTrackingPlaceholder() {
  return (
    <CustomerStackPlaceholderScreen
      title="Live Order Tracking"
      description="Track order preparation and live delivery partner updates."
    />
  );
}

function AddressBookPlaceholder() {
  return (
    <CustomerStackPlaceholderScreen
      title="Saved Addresses"
      description="Add or edit delivery pin locations."
    />
  );
}

function ReviewPlaceholder() {
  return (
    <CustomerStackPlaceholderScreen
      title="Rate & Review"
      description="Share feedback on your delivered order."
    />
  );
}

export function CustomerNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#ffffff' },
        headerTintColor: colors.neutral[900],
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Stack.Screen
        name="CustomerTabs"
        component={CustomerTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ShopDetail"
        component={ShopDetailPlaceholder}
        options={{ title: 'Store Catalogue' }}
      />
      <Stack.Screen
        name="Cart"
        component={CartPlaceholder}
        options={{ title: 'My Basket' }}
      />
      <Stack.Screen
        name="Checkout"
        component={CheckoutPlaceholder}
        options={{ title: 'Checkout & Pay' }}
      />
      <Stack.Screen
        name="OrderTracking"
        component={OrderTrackingPlaceholder}
        options={{ title: 'Live Order Tracking' }}
      />
      <Stack.Screen
        name="AddressBook"
        component={AddressBookPlaceholder}
        options={{ title: 'Saved Addresses' }}
      />
      <Stack.Screen
        name="Review"
        component={ReviewPlaceholder}
        options={{ title: 'Rate Order' }}
      />
    </Stack.Navigator>
  );
}
