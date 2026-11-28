import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const localFishProxy = process.env.FISH_PROXY_TARGET;

export default defineConfig({
  plugins: [react()],
  server: { host: '0.0.0.0', port: 5173, strictPort: true, allowedHosts: true, proxy: { '/api/fish': { target: localFishProxy || 'https://api.fish.audio', changeOrigin: true, rewrite: (path) => localFishProxy ? path : path.replace(/^\/api\/fish/, '/v1') } } },
  preview: { host: '0.0.0.0', port: 4173, strictPort: true, allowedHosts: true },
  build: { chunkSizeWarningLimit: 2500 },
});
