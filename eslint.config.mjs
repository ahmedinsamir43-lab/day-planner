import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const config = [
  ...nextVitals,
  ...nextTs,
  { rules: { '@typescript-eslint/no-unused-vars': ['warn', { varsIgnorePattern: '^_', argsIgnorePattern: '^_' }] } },
  { ignores: ['.next/**', 'out/**', 'next-env.d.ts', 'public/sw.js', 'public/ocr/**', 'test-results/**'] },
]

export default config
