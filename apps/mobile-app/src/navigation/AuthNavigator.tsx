import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import { AuthStackParamList } from './types';
import { PhoneEntryScreen } from '../features/authentication/PhoneEntryScreen';
import { OtpVerifyScreen } from '../features/authentication/OtpVerifyScreen';
import { colors } from '../theme';

const Stack = createNativeStackNavigator<AuthStackParamList>();

export interface AuthNavigatorProps {
  initialAccountType?: MobileAccountType;
}

export function AuthNavigator({
  initialAccountType = UserRole.CUSTOMER,
}: AuthNavigatorProps) {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#ffffff' },
        headerTintColor: colors.neutral[900],
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen
        name="PhoneEntry"
        component={PhoneEntryScreen}
        initialParams={{ accountType: initialAccountType }}
        options={{ title: 'Sign In' }}
      />
      <Stack.Screen
        name="OtpVerify"
        component={OtpVerifyScreen}
        options={{ title: 'Verify OTP' }}
      />
    </Stack.Navigator>
  );
}
