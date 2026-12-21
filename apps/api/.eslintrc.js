const fs = require('fs');
const path = require('path');

// ── Architecture boundaries ──────────────────────────────────────────────────
// src/modules/<feature>   feature code (controllers, services, DTOs)
// src/integrations/       code that talks to external systems
// src/common, config, database, redis   shared foundations
//
// 1. A feature module uses another module only through its index.ts.
// 2. Shared layers never import feature modules.
// 3. Foundations never import integrations.
// Spec files are exempt so tests can exercise code across layers.

const modulesDir = path.join(__dirname, 'src/modules');
const featureModules = fs
  .readdirSync(modulesDir)
  .filter((d) => fs.statSync(path.join(modulesDir, d)).isDirectory());

const boundaryZones = [
  ...featureModules.flatMap((target) =>
    featureModules
      .filter((other) => other !== target)
      .map((other) => ({
        target: `./src/modules/${target}`,
        from: `./src/modules/${other}`,
        except: ['./index.ts'],
        message: `Import the '${other}' module through its index.ts (its public API), not its internal files.`,
      })),
  ),
  {
    target: ['./src/common', './src/config', './src/database', './src/redis', './src/integrations'],
    from: './src/modules',
    message: 'Shared code must not depend on a feature module. Move the shared piece into common/ or integrations/.',
  },
  {
    target: ['./src/common', './src/config', './src/database', './src/redis'],
    from: './src/integrations',
    message: 'Foundations must not depend on integrations/. Only feature modules use external systems.',
  },
];

module.exports = {
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: 'tsconfig.json',
    tsconfigRootDir: __dirname,
    sourceType: 'module',
  },
  plugins: ['@typescript-eslint/eslint-plugin', 'import'],
  extends: ['plugin:@typescript-eslint/recommended', 'prettier'],
  root: true,
  env: { node: true, jest: true },
  ignorePatterns: ['.eslintrc.js', 'dist/**', 'drizzle/**'],
  settings: {
    'import/resolver': { node: { extensions: ['.ts', '.js'] } },
  },
  rules: {
    '@typescript-eslint/no-explicit-any': 'warn',
    '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    '@typescript-eslint/interface-name-prefix': 'off',
    '@typescript-eslint/explicit-function-return-type': 'off',
    '@typescript-eslint/explicit-module-boundary-types': 'off',
  },
  overrides: [
    {
      files: ['src/**/*.ts'],
      excludedFiles: ['src/**/*.spec.ts'],
      rules: {
        'import/no-restricted-paths': ['error', { zones: boundaryZones }],
      },
    },
  ],
};
