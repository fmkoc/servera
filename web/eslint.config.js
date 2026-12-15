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
      'src/components/stackMarks.ts',
      'src/features/auth/CliLoginPage.tsx',
      'src/features/auth/InvitePage.tsx',
      'src/features/compose/ComposeImportPage.tsx',
      'src/features/database/DatabaseSection.tsx',
      'src/features/database/HealthView.tsx',
      'src/features/database/HighAvailability.tsx',
      'src/features/database/MongoData.tsx',
      'src/features/database/MySQLVersionSetting.tsx',
      'src/features/database/PgData.tsx',
      'src/features/database/QueryView.tsx',
      'src/features/database/RedisData.tsx',
      'src/features/database/RedisVersionSetting.tsx',
      'src/features/database/VersionSetting.tsx',
      'src/features/new/NewProjectPage.tsx',
      'src/features/observability/ObservabilityPage.tsx',
      'src/features/observability/blocks.tsx',
      'src/features/project/CommandPalette.tsx',
      'src/features/project/CutoverDialog.tsx',
      'src/features/project/ProjectCanvas.tsx',
      'src/features/project/settings/PreviewsSection.tsx',
      'src/features/project/settings/WebhookSheet.tsx',
      'src/features/project/settings/WebhooksSection.tsx',
      'src/features/service/BucketTab.tsx',
      'src/features/service/DrillsCard.tsx',
      'src/features/service/LogsTab.tsx',
      'src/features/service/MonitorsSection.tsx',
      'src/features/service/OverviewTab.tsx',
      'src/features/service/SettingsTab.tsx',
      'src/features/service/settings/ImageUpdate.tsx',
      'src/features/service/settings/SourcePickers.tsx',
      'src/features/settings/AccountSection.tsx',
      'src/features/settings/GitServersSection.tsx',
      'src/features/volume/VolumePanel.tsx',
      'src/lib/workspace.ts',
    ],
    rules: { 'servera/no-inline-query-key': 'off' },
  },
)
