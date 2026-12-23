import { defineConfig } from '@lingui/cli'
import { formatter } from '@lingui/format-po'

const staff = 'src/staff'

export default defineConfig({
  sourceLocale: 'en',
  locales: ['en', 'pt'],
  // The dashboard has its own texts, so that visitors of the site do not download them.
  catalogs: [
    {
      path: '<rootDir>/src/locales/site/{locale}',
      include: ['src'],
      exclude: ['**/node_modules/**', `${staff}/**`],
    },
    { path: '<rootDir>/src/locales/staff/{locale}', include: [staff] },
  ],
  format: formatter({ lineNumbers: false }),
})
