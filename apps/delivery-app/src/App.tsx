import React, { useState } from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DriverNavigator } from './navigation/DriverNavigator';
import { SplashScreen } from './components/SplashScreen';

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
        <DriverNavigator />
        {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
