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
    '@yourmart/api-client'
  ],
  output: 'standalone',
};

module.exports = nextConfig;
