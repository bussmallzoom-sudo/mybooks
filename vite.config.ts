import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite 建置設定：同時支援 Electron 與手機 PWA（GitHub Pages 相對路徑）
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
