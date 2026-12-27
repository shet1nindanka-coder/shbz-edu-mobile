// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'node_modules/*', '.expo/*', 'src/lib/i18n/**', 'src/lib/legal/**/*', '!src/lib/legal/facts.ts', 'src/components/math/generated/**', 'src/services/files/generated/**'],
  },
]);
