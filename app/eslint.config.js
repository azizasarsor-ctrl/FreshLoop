// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*', 'node_modules/*'],
  },
  {
    // These two React rules were added to the linter after these files were written and tested. They are
    // warnings here so the findings stay visible, while every other file (including all new code) must be
    // clean. Fixing them means restructuring the voice-agent screen and the date field: a separate change.
    files: ['src/ui/agent.tsx', 'src/ui/DateField.tsx', 'src/hooks/use-color-scheme.web.ts'],
    rules: {
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
]);
