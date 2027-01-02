import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'SERVITEC R&J — Gestión de Taller',
        short_name: 'SERVITEC R&J',
        description:
          'Sistema offline-first para talleres de reparación electrónica: recepción, garantías, ventas, caja y reportes.',
        lang: 'es-PE',
        start_url: './#/',
        scope: './',
        display: 'standalone',
        orientation: 'portrait-primary',
        background_color: '#f4f5fb',
        theme_color: '#4f46e5',
        categories: ['business', 'productivity', 'utilities'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Nueva recepción', short_name: 'Recepción', url: './#/recepcion', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Órdenes', short_name: 'Órdenes', url: './#/ordenes', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Ventas', short_name: 'Ventas', url: './#/ventas', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2,ttf,webmanifest}'],
        navigateFallback: 'index.html',
        // /s/CODIGO pertenece a la Netlify Function de seguimiento.
        navigateFallbackDenylist: [/^\/s\//, /^\/t\//, /^\/\.netlify\//],
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    chunkSizeWarningLimit: 1200,
  },
})
