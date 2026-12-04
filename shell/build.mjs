// Bundles the TypeScript into files GJS can run: dist/neon-shell.js, dist/neon-settings.js
import { build } from 'esbuild';
await build({
  entryPoints: { 'neon-shell': 'src/main.ts', 'neon-settings': 'src/settings/main.ts' },
  bundle: true, format: 'esm', target: 'firefox115', outdir: 'dist', external: ['gi://*', 'system'], logLevel: 'info',
});
