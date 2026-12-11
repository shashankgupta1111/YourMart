import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Icon } from '../components/Icon';
import { colors } from '../theme';
import { CustomerTabParamList } from './types';
import { CustomerFeatureStackParamList } from '../features/customer/types';
import {
  CustomerStackPlaceholderScreen,
} from '../features/customer/screens/CustomerPlaceholders';
import { NotificationsScreen } from '../features/notifications/NotificationsScreen';
import { HomeScreen } from '../features/customer/screens/HomeScreen';
import { ShopScreen } from '../features/customer/screens/ShopScreen';
import { ProductDetailScreen } from '../features/customer/screens/ProductDetailScreen';
import { CartScreen } from '../features/customer/screens/CartScreen';
import { CheckoutScreen } from '../features/customer/screens/CheckoutScreen';
import { OrderTrackingScreen } from '../features/customer/screens/OrderTrackingScreen';
import { OrdersHistoryScreen } from '../features/customer/screens/OrdersHistoryScreen';
import { AddressBookScreen } from '../features/customer/screens/AddressBookScreen';
import { ProfileScreen } from '../features/customer/screens/ProfileScreen';

const Stack = createNativeStackNavigator<CustomerFeatureStackParamList>();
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
        component={HomeScreen}
        options={{
          tabBarLabel: 'Home',
          tabBarIcon: ({ color }) => <Icon name="home" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="CustomerOrdersTab"
        component={OrdersHistoryScreen}
        options={{
          tabBarLabel: 'Orders',
          tabBarIcon: ({ color }) => <Icon name="package" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="CustomerNotificationsTab"
        component={NotificationsScreen}
        options={{
          tabBarLabel: 'Alerts',
          tabBarIcon: ({ color }) => <Icon name="bell" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="CustomerProfileTab"
        component={ProfileScreen}
        options={{
          tabBarLabel: 'Profile',
          tabBarIcon: ({ color }) => <Icon name="user" size={20} color={color} />,
        }}
      />
    </Tab.Navigator>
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
        component={ShopScreen}
        options={{ title: 'Store Catalogue' }}
      />
      <Stack.Screen
        name="ProductDetail"
        component={ProductDetailScreen}
        options={{ title: 'Product Details' }}
      />
      <Stack.Screen
        name="Cart"
        component={CartScreen}
        options={{ title: 'My Basket' }}
      />
      <Stack.Screen
        name="Checkout"
        component={CheckoutScreen}
        options={{ title: 'Checkout & Pay' }}
      />
      <Stack.Screen
        name="OrderTracking"
        component={OrderTrackingScreen}
        options={{ title: 'Live Order Tracking' }}
      />
      <Stack.Screen
        name="AddressBook"
        component={AddressBookScreen}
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
