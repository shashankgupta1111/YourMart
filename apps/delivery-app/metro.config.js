const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

module.exports = {
  projectRoot,
  watchFolders: [monorepoRoot],
  resolver: {
    nodeModulesPaths: [
      path.resolve(projectRoot, 'node_modules'),
      path.resolve(monorepoRoot, 'node_modules'),
    ],
    extraNodeModules: new Proxy(
      {},
      {
        get: (target, name) => {
          if (target[name]) return target[name];
          try {
            return path.dirname(
              require.resolve(`${name}/package.json`, {
                paths: [projectRoot, monorepoRoot],
              })
            );
          } catch (e) {
            return undefined;
          }
        },
      }
    ),
  },
  transformer: {
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
      },
    }),
  },
};
