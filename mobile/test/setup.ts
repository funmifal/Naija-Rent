/* eslint-disable @typescript-eslint/no-explicit-any */
// Module hook to provide lightweight mocks for native dependencies in Node test runner
const Module = require('module');
const originalRequire = Module.prototype.require;

Module.prototype.require = function (id: string) {
  if (id === 'react-native') {
    return {
      Platform: {
        OS: 'ios',
        select: (obj: any) => (obj && obj.ios !== undefined ? obj.ios : obj?.default),
      },
      StyleSheet: { create: (s: any) => s },
      useColorScheme: () => 'light',
      View: 'View',
      Text: 'Text',
      TouchableOpacity: 'TouchableOpacity',
      ActivityIndicator: 'ActivityIndicator',
    };
  }
  if (id === 'expo-secure-store') {
    return {
      AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
      isAvailableAsync: async () => false,
      setItemAsync: async () => {},
      getItemAsync: async () => null,
      deleteItemAsync: async () => {},
    };
  }
  if (id === 'expo-router') {
    return {
      useRouter: () => ({ replace: () => {}, push: () => {} }),
      useSegments: () => [],
      Stack: { Screen: () => null },
    };
  }
  return originalRequire.apply(this, arguments);
};
