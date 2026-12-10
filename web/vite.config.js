import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The browser talks to /api, and Vite forwards it to the API on port 3000 (no CORS setup needed).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:3000' } },
});
