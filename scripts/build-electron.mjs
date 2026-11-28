import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('dist-electron');
fs.mkdirSync(outDir, { recursive: true });
const withSourcemap = process.env.DEV_SOURCEMAP === '1';

if (!withSourcemap) {
  for (const name of fs.readdirSync(outDir)) {
    if (name.endsWith('.map')) {
      fs.unlinkSync(path.join(outDir, name));
    }
  }
}

await esbuild.build({
  entryPoints: ['src/electron/main.ts'],
  outfile: 'dist-electron/main.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  sourcemap: withSourcemap,
});

await esbuild.build({
  entryPoints: ['src/electron/preload.ts'],
  outfile: 'dist-electron/preload.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron'],
  sourcemap: withSourcemap,
});

await esbuild.build({
  entryPoints: ['src/server/standalone.ts'],
  outfile: 'dist-electron/server.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  sourcemap: withSourcemap,
});

console.log('Electron 主进程、预加载脚本与独立手机服务端编译完成 -> dist-electron/');
