const path = require('path');

function resolveSharedReactPackage(pkgName) {
  try {
    const nextDir = path.dirname(require.resolve('next/package.json', { paths: [__dirname] }));
    return path.dirname(
      require.resolve(`${pkgName}/package.json`, { paths: [nextDir, __dirname] }),
    );
  } catch {
    return path.dirname(require.resolve(`${pkgName}/package.json`, { paths: [__dirname] }));
  }
}

const resolvedReactPath = resolveSharedReactPackage('react');
const resolvedReactDomPath = resolveSharedReactPackage('react-dom');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  transpilePackages: [
    '@yourmart/shared-types',
    '@yourmart/shared-constants',
    '@yourmart/shared-utils',
    '@yourmart/validation',
    '@yourmart/ui-tokens',
    '@yourmart/api-client',
  ],
  output: 'standalone',
  webpack: (config, { isServer }) => {
    // Only align Pages Router server externals (no issuerLayer) with Next.js's own React/ReactDOM
    // so /_error (/404, /500) does not load a duplicate React copy alongside hoisted react-dom-server,
    // while leaving App Router RSC layers untouched (they use Next's bundled react-server runtime).
    if (isServer && Array.isArray(config.externals)) {
      const reactExternalsMap = {
        react: `commonjs ${resolvedReactPath}`,
        'react-dom': `commonjs ${resolvedReactDomPath}`,
        'react/jsx-runtime': `commonjs ${path.join(resolvedReactPath, 'jsx-runtime')}`,
        'react/jsx-dev-runtime': `commonjs ${path.join(resolvedReactPath, 'jsx-dev-runtime')}`,
      };
      config.externals = [
        (ctx, callback) => {
          const issuerLayer = ctx.contextInfo && ctx.contextInfo.issuerLayer;
          if (
            !issuerLayer &&
            ctx.request &&
            Object.prototype.hasOwnProperty.call(reactExternalsMap, ctx.request)
          ) {
            return callback(null, reactExternalsMap[ctx.request]);
          }
          return callback();
        },
        ...config.externals,
      ];
    }

    return config;
  },
};

module.exports = nextConfig;
