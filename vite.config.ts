import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  build: {
    chunkSizeWarningLimit: 2000,
    // demo.html is the HD-2D style showcase (src/demo/). It shares no code path with the game's startup.
    rollupOptions: { input: { main: 'index.html', demo: 'demo.html' } },
  },
});
