import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: at('./client'),
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': at('./client/src'), '@shared': at('./shared') } },
  build: { outDir: at('./dist'), emptyOutDir: true },
  server: {
    port: 5173,
    strictPort: true,
    // The API compares Origin with Host, so the proxy must pass the browser's Host through.
    proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: false } },
  },
});
