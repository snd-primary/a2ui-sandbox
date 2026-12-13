import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // 段階3: /api へのリクエストは server/（Gemini を呼ぶ Node サーバー）に転送する
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
})
