import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import { noArbitrarySize } from './eslint/noArbitrarySize.js'
import { noInlineQueryKey } from './eslint/noInlineQueryKey.js'

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2023, globals: globals.browser },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      servera: { rules: { 'no-inline-query-key': noInlineQueryKey, 'no-arbitrary-size': noArbitrarySize } },
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'servera/no-inline-query-key': 'error',
      'servera/no-arbitrary-size': 'error',
    },
  },
  {
    // Files whose query keys have not moved to `keys` yet (#66). Each area's pull request takes its
    // files off this list; the rule then holds for them, and for every new file.
    files: [
      'src/features/auth/CliLoginPage.tsx',
      'src/features/auth/InvitePage.tsx',
      'src/features/compose/ComposeImportPage.tsx',
      'src/features/logs/LogsPage.tsx',
      'src/features/observability/ObservabilityPage.tsx',
      'src/features/observability/blocks.tsx',
      'src/features/settings/AccountSection.tsx',
      'src/features/settings/ControlPlaneBackupsCard.tsx',
      'src/features/settings/MembersSection.tsx',
      'src/features/settings/NotificationsSection.tsx',
      'src/features/settings/RecoveryKeyCard.tsx',
      'src/features/settings/UpgradePanel.tsx',
      'src/features/volume/VolumePanel.tsx',
      'src/lib/workspace.ts',
    ],
    rules: { 'servera/no-inline-query-key': 'off' },
  },
)
