import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: { rollupOptions: { input: { melhorou: 'index.html', painel: 'painel/index.html' } } },
})
