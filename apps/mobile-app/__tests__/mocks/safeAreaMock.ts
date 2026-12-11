import React, { ReactNode } from 'react';

export function SafeAreaProvider({ children }: { children?: ReactNode }) {
  return React.createElement('SafeAreaProvider', null, children);
}

export function useSafeAreaInsets() {
  return { top: 0, right: 0, bottom: 0, left: 0 };
}
