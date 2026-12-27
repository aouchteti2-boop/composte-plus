import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
const tr = fileURLToPath(new URL('./src/tr', import.meta.url));
export default defineConfig({ plugins: [react({ jsxImportSource: '@tr' })], resolve: { alias: { '@tr': tr } }, server: { port: 5173, proxy: { '/api': 'http://localhost:4000' } }, build: { chunkSizeWarningLimit: 900 } });
