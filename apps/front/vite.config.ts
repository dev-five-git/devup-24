import devupApi from '@devup-api/vite-plugin'
import { DevupUI } from '@devup-ui/vite-plugin'
import vinext from 'vinext'
import { defineConfig } from 'vite'

// The 체험판 on GitHub Pages is served under /devup-24 (demo/build.sh); an install from /.
const basePath = process.env.DEVUP24_BASE_PATH || undefined

export default defineConfig({
  // Prebundled for the dev server, resetCss() would skip devup-ui's transform and throw at run time.
  optimizeDeps: { exclude: ['@devup-ui/reset-css', '@devup-ui/react'] },
  plugins: [
    devupApi(),
    // One stylesheet for every page: with per-file CSS, a component imported by both a
    // Server and a Client Component ships its CSS only in the client chunk of the page
    // that imports it from the client (dev-five-git/devup-ui#1173).
    DevupUI({ singleCss: true }),
    vinext({
      nextConfig: { basePath, output: 'standalone' },
      react: { compiler: true },
    }),
  ],
})
