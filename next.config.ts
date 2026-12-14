import type { NextConfig } from 'next'

// The app keeps all data in the browser, so it ships as plain static files:
// that is what lets the service worker serve every page offline.
const config: NextConfig = {
  output: 'export',
  trailingSlash: true,
  reactStrictMode: true,
}

export default config
