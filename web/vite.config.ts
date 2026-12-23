import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // F1: o web dev encaminha /api ao hono local (PORT default 3000).
    // KIRA_API sobrescreve (ex.: server em outra porta no dev).
    proxy: {
      '/api': {
        target: process.env.KIRA_API ?? 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
