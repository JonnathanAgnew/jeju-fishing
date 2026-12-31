import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Phaser's package entry is a debug build that needs a missing dependency under Node; the bundled file does not.
  resolve: { alias: { phaser: fileURLToPath(new URL('./node_modules/phaser/dist/phaser.js', import.meta.url)) } },
  // The economy runs and the paint canvases take seconds of real work, more on GitHub's slower machine.
  test: { testTimeout: 20_000, include: ['tests/**/*.test.ts'], environment: 'happy-dom', setupFiles: ['tests/setup.ts'] },
});
