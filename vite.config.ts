import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  build: {
    chunkSizeWarningLimit: 1250, // kB, just above Phaser, the largest chunk
    // Scenes fetch their script by import() alone. A browser can remember that a preload failed and refuse the import without asking the
    // server again, and then "Try again" (src/ui/dom/sceneWait.ts) never works.
    modulePreload: { resolveDependencies: (file, deps) => (/\/(first|rest)-/.test(file) ? deps.filter((d) => d.endsWith('.css')) : deps) },
    // demo.html is the HD-2D style showcase (src/demo/). It shares src/render3d with the game but not its startup.
    rollupOptions: {
      input: { main: 'index.html', demo: 'demo.html' },
      // The engine changes only with its version, so on its own it stays in the browser's cache from one release to the next.
      output: {
        manualChunks: (id) => (/node_modules\/phaser\/|commonjsHelpers/.test(id) ? 'phaser' : undefined),
        // Code that several chunks share would otherwise be named after one module in it, which hides what it is and can give a secret away.
        chunkFileNames: (c) => (c.isDynamicEntry || c.name === 'phaser' ? 'assets/[name]-[hash].js' : 'assets/shared-[hash].js'),
      },
    },
  },
});
