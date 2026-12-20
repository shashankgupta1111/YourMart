import React, { useMemo } from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryProvider } from './app/providers/QueryProvider';
import { RealtimeProvider } from './app/providers/RealtimeProvider';
import { RootNavigator } from './navigation/RootNavigator';
import { AppUpdateGate } from './components/AppUpdateGate';
import { createLinkingConfig, UnifiedRootParamList } from './navigation/linking';
import { useSessionRegistryStore } from './stores/sessionRegistryStore';

export default function App() {
  const activeAccountType = useSessionRegistryStore((state) => state.activeAccountType);
  const linking = useMemo(
    () => createLinkingConfig(activeAccountType),
    [activeAccountType],
  );

  return (
    <SafeAreaProvider>
      <QueryProvider>
        <RealtimeProvider>
          <NavigationContainer<UnifiedRootParamList>
            key={activeAccountType ?? 'SELECTOR'}
            linking={linking}
          >
            <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
            <RootNavigator />
            <AppUpdateGate />
          </NavigationContainer>
        </RealtimeProvider>
      </QueryProvider>
    </SafeAreaProvider>
  );
}
