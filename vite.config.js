import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['barber-logo.png', 'favicon.ico', 'robots.txt', 'apple-touch-icon.png', 'manifest-client.webmanifest'],
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallbackDenylist: [/^\/api\//, /^\/\.netlify\//, /\.webmanifest$/]
      },
      manifest: {
        id: '/pro',
        start_url: '/pro',
        scope: '/',
        name: 'Mazagan Pro • Gestion Salon',
        short_name: 'Mazagan Pro',
        description: 'Espace Professionnel Patron & Coiffeurs — Mazagan Barber Shop',
        theme_color: '#08090d',
        background_color: '#08090d',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          {
            src: '/barber-logo.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/barber-logo.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ],
})
