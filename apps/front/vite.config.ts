import devupApi from '@devup-api/vite-plugin'
import { DevupUI } from '@devup-ui/vite-plugin'
import vinext from 'vinext'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    devupApi(),
    // One stylesheet for every page: with per-file CSS, a component imported by both a
    // Server and a Client Component ships its CSS only in the client chunk of the page
    // that imports it from the client (dev-five-git/devup-ui#1173).
    DevupUI({ singleCss: true }),
    vinext({
      nextConfig: { output: 'standalone' },
      react: { compiler: true },
    }),
  ],
})
