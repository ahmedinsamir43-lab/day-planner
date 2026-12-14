import type { NextConfig } from 'next'

// The app keeps all data in the browser, so it ships as plain static files:
// that is what lets the service worker serve every page offline.
// Set NEXT_PUBLIC_BASE_PATH (for example "/dayplanner") to host the app in a folder of a site
// instead of at its root. Links, files, the service worker and the manifest all follow it.
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '')
if (basePath && !basePath.startsWith('/')) throw new Error('NEXT_PUBLIC_BASE_PATH must start with "/"')

const config: NextConfig = {
  output: 'export',
  basePath: basePath || undefined,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  trailingSlash: true,
  reactStrictMode: true,
}

export default config
