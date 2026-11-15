import React, { useState } from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { VendorNavigator } from './navigation/VendorNavigator';
import { SplashScreen } from './components/SplashScreen';

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
        <VendorNavigator />
        {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
