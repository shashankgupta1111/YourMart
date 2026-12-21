import React, { ReactNode } from 'react';

interface MockComponentProps {
  children?: ReactNode;
  [key: string]: unknown;
}

function createMockComponent(name: string) {
  return function MockComponent(props: MockComponentProps) {
    return React.createElement(name, props, props.children);
  };
}

class MockAnimatedValue {
  private val: number;
  constructor(initial: number) {
    this.val = initial;
  }
  setValue(next: number): void {
    this.val = next;
  }
  interpolate(): number {
    return this.val;
  }
}

export const Platform = {
  OS: 'ios',
  select<T>(options: { ios?: T; android?: T; default?: T }): T | undefined {
    return options.ios ?? options.default;
  },
};

export const StyleSheet = {
  absoluteFillObject: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  create<T extends Record<string, object>>(styles: T): T {
    return styles;
  },
};

export const Easing = {
  bezier: () => () => 0,
  inOut: () => () => 0,
  out: () => () => 0,
  quad: () => 0,
  ease: () => 0,
};

export const Animated = {
  Value: MockAnimatedValue,
  View: createMockComponent('Animated.View'),
  timing: () => ({ start: (cb?: () => void) => cb?.(), stop: () => undefined }),
  spring: () => ({ start: (cb?: () => void) => cb?.(), stop: () => undefined }),
  parallel: () => ({ start: (cb?: () => void) => cb?.(), stop: () => undefined }),
  sequence: () => ({ start: (cb?: () => void) => cb?.(), stop: () => undefined }),
  loop: () => ({ start: () => undefined, stop: () => undefined }),
  multiply: () => 1,
};

export const View = createMockComponent('View');
export const Text = createMockComponent('Text');
export const TextInput = createMockComponent('TextInput');
export const TouchableOpacity = createMockComponent('TouchableOpacity');
export const Pressable = createMockComponent('Pressable');
export const ScrollView = createMockComponent('ScrollView');
export const KeyboardAvoidingView = createMockComponent('KeyboardAvoidingView');
export const ActivityIndicator = createMockComponent('ActivityIndicator');
export const StatusBar = createMockComponent('StatusBar');
export const Image = createMockComponent('Image');
export const Modal = createMockComponent('Modal');

export const PanResponder = {
  create: () => ({ panHandlers: {} }),
};

export const PermissionsAndroid = {
  PERMISSIONS: {
    ACCESS_FINE_LOCATION: 'android.permission.ACCESS_FINE_LOCATION',
    ACCESS_COARSE_LOCATION: 'android.permission.ACCESS_COARSE_LOCATION',
  },
  RESULTS: {
    GRANTED: 'granted',
  },
  request: jest.fn(async () => 'granted'),
  requestMultiple: jest.fn(async () => ({
    'android.permission.ACCESS_FINE_LOCATION': 'granted',
    'android.permission.ACCESS_COARSE_LOCATION': 'granted',
  })),
};

export const AppState = {
  currentState: 'active',
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
};

export const Linking = {
  canOpenURL: jest.fn(async () => true),
  openURL: jest.fn(async () => undefined),
};

export const AppRegistry = {
  registerComponent: jest.fn(),
};

export const Vibration = {
  vibrate: jest.fn(),
  cancel: jest.fn(),
};

export const NativeModules: Record<string, unknown> = {};
