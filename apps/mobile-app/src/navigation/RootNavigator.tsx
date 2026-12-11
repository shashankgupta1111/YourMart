import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { UserRole } from '@yourmart/shared-types';
import { SplashScreen } from '../components/SplashScreen';
import { useSessionRegistryStore } from '../stores/sessionRegistryStore';
import { AccountSelectorNavigator } from './AccountSelectorNavigator';
import { CustomerNavigator } from './CustomerNavigator';
import { VendorNavigator } from './VendorNavigator';
import { DeliveryNavigator } from './DeliveryNavigator';

export function RootNavigator() {
  const hydrated = useSessionRegistryStore((state) => state.hydrated);
  const activeAccountType = useSessionRegistryStore((state) => state.activeAccountType);
  const sessions = useSessionRegistryStore((state) => state.sessions);
  const hydrate = useSessionRegistryStore((state) => state.hydrate);
  const [splashFinished, setSplashFinished] = useState(false);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const renderActiveWorkspace = () => {
    if (activeAccountType === UserRole.CUSTOMER && sessions[UserRole.CUSTOMER]) {
      return <CustomerNavigator />;
    }

    if (activeAccountType === UserRole.VENDOR && sessions[UserRole.VENDOR]) {
      return <VendorNavigator />;
    }

    if (
      activeAccountType === UserRole.DELIVERY_PARTNER &&
      sessions[UserRole.DELIVERY_PARTNER]
    ) {
      return <DeliveryNavigator />;
    }

    return <AccountSelectorNavigator />;
  };

  return (
    <View style={styles.root}>
      {hydrated ? renderActiveWorkspace() : null}
      {(!hydrated || !splashFinished) && (
        <SplashScreen onFinish={() => setSplashFinished(true)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
