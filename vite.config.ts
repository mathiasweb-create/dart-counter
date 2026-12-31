import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

/** Erzeugt sw.js mit der Dateiliste des Builds; der Hash sorgt für Updates bei jeder Änderung. */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const walk = (dir: string, base = ''): string[] =>
        readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(join(dir, f.name), `${base}${f.name}/`) : [base + f.name]));
      const pub = walk('public').filter((f) => !f.startsWith('.'));
      const built = Object.keys(bundle).filter((f) => f !== 'index.html');
      const hash = createHash('sha256');
      for (const f of pub) hash.update(f).update(readFileSync(join('public', f)));
      for (const [f, o] of Object.entries(bundle)) hash.update(f).update(o.type === 'chunk' ? o.code : o.source);
      const source = readFileSync('src/sw.js', 'utf8')
        .replace('__FILES__;', `${JSON.stringify(['./', ...built.concat(pub).map((f) => `./${f}`)])};`)
        .replace("-__REV__'", `-${hash.digest('hex').slice(0, 12)}'`);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(version) },
  build: { target: ['es2022', 'safari16'] },
  plugins: [serviceWorker()],
});
