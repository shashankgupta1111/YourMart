import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AccountSelectorStackParamList } from './types';
import { AccountSelectorScreen } from '../features/account-selector/AccountSelectorScreen';
import { AuthNavigator } from './AuthNavigator';

const Stack = createNativeStackNavigator<AccountSelectorStackParamList>();

function AuthNavigatorRoute() {
  return <AuthNavigator />;
}

export function AccountSelectorNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AccountSelector" component={AccountSelectorScreen} />
      <Stack.Screen name="Auth" component={AuthNavigatorRoute} />
    </Stack.Navigator>
  );
}
