import React from 'react';
import { createNativeStackNavigator, NativeStackNavigationProp } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import { ErrorState, Icon, LoadingState } from '../components';
import { colors } from '../theme';
import { DeliveryStackParamList, DeliveryTabParamList } from './types';
import { JobsFeedScreen } from '../features/delivery/screens/JobsFeedScreen';
import { ActiveTripScreen } from '../features/delivery/screens/ActiveTripScreen';
import { EarningsScreen } from '../features/delivery/screens/EarningsScreen';
import { DriverProfileScreen } from '../features/delivery/screens/DriverProfileScreen';
import { PartnerKycScreen } from '../features/delivery/screens/PartnerKycScreen';
import { KycStatusScreen } from '../features/delivery/screens/KycStatusScreen';
import { useDeliveryPartnerBootstrapQuery } from '../features/delivery/hooks/useDeliveryQueries';
import { extractDeliveryErrorMessage } from '../features/delivery/api/deliveryApi';
import {
  NotificationBellBadge,
  NotificationsScreen,
} from '../features/notifications/NotificationsScreen';

const Stack = createNativeStackNavigator<DeliveryStackParamList>();
const Tab = createBottomTabNavigator<DeliveryTabParamList>();

function DeliveryHeaderBell() {
  const navigation = useNavigation<NativeStackNavigationProp<DeliveryStackParamList>>();
  return (
    <NotificationBellBadge
      testID="delivery-header-notifications"
      onPress={() => navigation.navigate('DeliveryNotifications')}
    />
  );
}

function DeliveryTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerRight: () => <DeliveryHeaderBell />,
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
        component={JobsFeedScreen}
        options={{
          title: 'Available Deliveries',
          tabBarLabel: 'Deliveries',
          tabBarIcon: ({ color }) => <Icon name="package" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="DeliveryActiveTripTab"
        component={ActiveTripScreen}
        options={{
          title: 'Active Delivery',
          tabBarLabel: 'Active Trip',
          tabBarIcon: ({ color }) => <Icon name="navigation" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="DeliveryEarningsTab"
        component={EarningsScreen}
        options={{
          title: 'Partner Earnings',
          tabBarLabel: 'Earnings',
          tabBarIcon: ({ color }) => <Icon name="wallet" size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="DeliveryProfileTab"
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

export function DeliveryNavigator() {
  const bootstrapQuery = useDeliveryPartnerBootstrapQuery();

  if (bootstrapQuery.isLoading) {
    return <LoadingState message="Checking delivery partner verification..." />;
  }

  if (bootstrapQuery.isError) {
    return (
      <ErrorState
        title="Unable to verify partner account"
        message={extractDeliveryErrorMessage(
          bootstrapQuery.error,
          'Could not load your delivery partner status. Please check your connection and try again.',
        )}
        onRetry={() => void bootstrapQuery.refetch()}
      />
    );
  }

  const partner = bootstrapQuery.data?.partner ?? null;

  if (!partner) {
    return (
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: '#ffffff' },
          headerTintColor: colors.neutral[900],
          headerTitleStyle: { fontWeight: '700' },
        }}
      >
        <Stack.Screen name="DeliveryKyc" options={{ title: 'Partner Onboarding' }}>
          {() => <PartnerKycScreen onRegistered={() => void bootstrapQuery.refetch()} />}
        </Stack.Screen>
      </Stack.Navigator>
    );
  }

  if (!partner.isVerified) {
    return (
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: '#ffffff' },
          headerTintColor: colors.neutral[900],
          headerTitleStyle: { fontWeight: '700' },
        }}
      >
        <Stack.Screen name="DeliveryKyc" options={{ title: 'Verification Pending' }}>
          {() => (
            <KycStatusScreen
              partner={partner}
              isRefreshing={bootstrapQuery.isFetching}
              onRefreshStatus={() => void bootstrapQuery.refetch()}
            />
          )}
        </Stack.Screen>
      </Stack.Navigator>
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
        name="DeliveryTabs"
        component={DeliveryTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="DeliveryJobDetail" options={{ title: 'Delivery Trip' }}>
        {({ navigation }) => (
          <ActiveTripScreen
            onNavigateToJobs={() =>
              navigation.navigate('DeliveryTabs', { screen: 'DeliveryJobsTab' })
            }
          />
        )}
      </Stack.Screen>
      <Stack.Screen
        name="DeliveryHistory"
        component={EarningsScreen}
        options={{ title: 'Trip History & Payouts' }}
      />
      <Stack.Screen name="DeliveryKyc" options={{ title: 'Partner Verification' }}>
        {() => (
          <KycStatusScreen
            partner={partner}
            isRefreshing={bootstrapQuery.isFetching}
            onRefreshStatus={() => void bootstrapQuery.refetch()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen
        name="DeliveryNotifications"
        component={NotificationsScreen}
        options={{ title: 'Notifications' }}
      />
    </Stack.Navigator>
  );
}
