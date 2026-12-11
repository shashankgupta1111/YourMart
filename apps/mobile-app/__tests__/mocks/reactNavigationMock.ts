import React, { ReactNode } from 'react';

export function NavigationContainer({ children }: { children?: ReactNode }) {
  return React.createElement('NavigationContainer', null, children);
}

export function createNativeStackNavigator() {
  return {
    Navigator: ({ children }: { children?: ReactNode }) =>
      React.createElement('StackNavigator', null, children),
    Screen: ({ children }: { children?: ReactNode }) =>
      React.createElement('StackScreen', null, children),
  };
}

export function createBottomTabNavigator() {
  return {
    Navigator: ({ children }: { children?: ReactNode }) =>
      React.createElement('TabNavigator', null, children),
    Screen: ({ children }: { children?: ReactNode }) =>
      React.createElement('TabScreen', null, children),
  };
}
