import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'

export default defineConfig({
  plugins: [
    react(),
    // Service worker: caches the app shell so it opens instantly and works
    // with no signal. /api and Firebase requests are never cached.
    VitePWA({
      registerType: 'autoUpdate',
      manifest: false, // public/manifest.json is the manifest
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,json,woff2}'],
        // Always fetched fresh, so a reinstall picks up the current icon.
        globIgnores: ['**/node_modules/**/*', 'manifest.json'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') }
  }
})
