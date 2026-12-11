const path = require('path');
const { getDefaultConfig, mergeConfig } = require('metro-config');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

module.exports = (async () => {
  const defaultConfig = await getDefaultConfig(projectRoot);

  return mergeConfig(defaultConfig, {
    projectRoot,
    watchFolders: [monorepoRoot],
    serializer: {
      getPolyfills: () => require('react-native/rn-get-polyfills')(),
    },
    resolver: {
      nodeModulesPaths: [
        path.resolve(projectRoot, 'node_modules'),
        path.resolve(monorepoRoot, 'node_modules'),
      ],
      extraNodeModules: new Proxy(
        {
          '@react-native-masked-view/masked-view': path.resolve(
            projectRoot,
            'shims/masked-view.js',
          ),
        },
        {
          get: (target, name) => {
            if (target[name]) {
              return target[name];
            }
            if (name === 'react-native') {
              return path.resolve(monorepoRoot, 'node_modules/react-native');
            }
            if (name === 'react') {
              return path.resolve(monorepoRoot, 'node_modules/react');
            }
            return path.resolve(monorepoRoot, 'node_modules', name);
          },
        },
      ),
    },
    transformer: {
      babelTransformerPath: require.resolve('@react-native/metro-babel-transformer'),
      assetRegistryPath: 'react-native/Libraries/Image/AssetRegistry',
      getTransformOptions: async () => ({
        transform: {
          experimentalImportSupport: false,
          inlineRequires: true,
        },
      }),
    },
  });
})();
