/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/__tests__'],
  testMatch: ['**/__tests__/**/*.test.(ts|tsx)'],
  watchman: false,
  transform: {
    '^.+\\.(ts|tsx)$': [
      'ts-jest',
      {
        tsconfig: {
          jsx: 'react-jsx',
          module: 'commonjs',
          moduleResolution: 'node',
          esModuleInterop: true,
          noUnusedLocals: false,
          noUnusedParameters: false,
        },
      },
    ],
  },
  moduleNameMapper: {
    '\\.(png|jpg|jpeg|webp)$': '<rootDir>/__tests__/mocks/assetMock.ts',
    '^react-native$': '<rootDir>/__tests__/mocks/reactNativeMock.ts',
    '^@react-native-async-storage/async-storage$':
      '<rootDir>/__tests__/mocks/asyncStorageMock.ts',
    '^react-native-safe-area-context$': '<rootDir>/__tests__/mocks/safeAreaMock.ts',
    '^@react-navigation/native$': '<rootDir>/__tests__/mocks/reactNavigationMock.ts',
    '^@react-navigation/native-stack$':
      '<rootDir>/__tests__/mocks/reactNavigationMock.ts',
    '^@react-navigation/bottom-tabs$':
      '<rootDir>/__tests__/mocks/reactNavigationMock.ts',
  },
  clearMocks: true,
};
