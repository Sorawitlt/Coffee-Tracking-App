/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// BASE_PATH: GitHub Actions ส่งมาตอน deploy GitHub Pages (เช่น '/Coffee-Tracking-App/') — ดู .github/workflows/deploy.yml
const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'robots.txt'],
      manifest: {
        name: 'Brew Log',
        short_name: 'Brew Log',
        description: 'บันทึกและช่วยชงกาแฟ — Coffee brewing log & assistant',
        lang: 'th',
        theme_color: '#6f4e37',
        background_color: '#fbf7f2',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
    }),
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    css: false,
    // เทสต์ไม่ขึ้นกับค่าใน .env — ส่วน Google Drive เปิดเองในเทสต์ที่ต้องใช้ (vi.stubEnv)
    env: { VITE_GOOGLE_CLIENT_ID: '' },
  },
})
