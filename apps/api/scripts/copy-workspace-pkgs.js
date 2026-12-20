const fs = require('fs');
const path = require('path');

const apiRoot = path.resolve(__dirname, '..');
const packagesDir = path.resolve(apiRoot, '../../packages');
const targetScopeDir = path.resolve(apiRoot, 'dist/node_modules/@yourmart');

const workspacePackages = [
  'shared-types',
  'shared-constants',
  'shared-utils',
  'validation',
];

fs.mkdirSync(targetScopeDir, { recursive: true });

for (const pkg of workspacePackages) {
  const srcDir = path.join(packagesDir, pkg);
  const destDir = path.join(targetScopeDir, pkg);

  fs.rmSync(destDir, { recursive: true, force: true });
  fs.mkdirSync(destDir, { recursive: true });

  fs.copyFileSync(
    path.join(srcDir, 'package.json'),
    path.join(destDir, 'package.json'),
  );
  fs.cpSync(path.join(srcDir, 'dist'), path.join(destDir, 'dist'), {
    recursive: true,
  });
}

console.log(
  `Copied ${workspacePackages.length} @yourmart workspace packages into dist/node_modules/@yourmart`,
);
