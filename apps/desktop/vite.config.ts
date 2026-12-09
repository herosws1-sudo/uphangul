import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Port fixed so the Tauri shell (phase 4, next increment) can point devUrl at it. */
const DEV_PORT = 1420;

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: DEV_PORT, strictPort: true },
  build: { target: 'es2022', outDir: 'dist' },
});
