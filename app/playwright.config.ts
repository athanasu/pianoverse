import { defineConfig, devices } from '@playwright/test'

// Ports away from 5173/5174, which `./dev.sh` uses.
const DEMO = 'http://localhost:5184'
const API = 'http://localhost:5185'
const PRODUCT = 'http://localhost:5186'
const PHONE = { width: 390, height: 844 }

export default defineConfig({
  testDir: 'e2e',
  use: { ...devices['Desktop Chrome'], viewport: { width: 844, height: 390 } },
  projects: [
    { name: 'demo', testMatch: /smoke\.spec\.ts$/, use: { baseURL: DEMO } },
    // Portrait phone: the New song and Processing screens are designed for it.
    { name: 'api', testMatch: /new-song\.spec\.ts$/, use: { baseURL: API, viewport: PHONE } },
    { name: 'product', testMatch: /selling\.spec\.ts$/, use: { baseURL: PRODUCT, viewport: PHONE } },
  ],
  webServer: [
    // Environment variables beat .env files in Vite, so a local .env.local can't switch the demo to the API.
    { command: 'pnpm dev --port 5184 --strictPort', url: DEMO, reuseExistingServer: true, env: { VITE_API_URL: '', VITE_API_KEY: '', VITE_AUTH: '' } },
    { command: 'pnpm dev --port 5185 --strictPort', url: API, reuseExistingServer: false, env: { VITE_API_URL: 'http://api.test', VITE_API_KEY: 'e2e-key', VITE_AUTH: '' } },
    { command: 'pnpm dev --port 5186 --strictPort', url: PRODUCT, reuseExistingServer: false, env: { VITE_API_URL: 'http://api.test', VITE_API_KEY: '', VITE_AUTH: 'dev' } },
  ],
})
