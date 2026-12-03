import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const FRONTEND_PORT = Number.parseInt(process.env.VITE_PORT || '3020', 10);
const BACKEND_TARGET = process.env.VITE_API_TARGET || 'http://127.0.0.1:5050';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: FRONTEND_PORT,
    proxy: {
      '/api': {
        target: BACKEND_TARGET,
        changeOrigin: true,
      },
      '/static/uploads': {
        target: BACKEND_TARGET,
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: FRONTEND_PORT,
  },
});
