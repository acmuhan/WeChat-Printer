import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';

const root = path.dirname(fileURLToPath(import.meta.url));
const helperGlobals = new Map([
  [path.join(root, 'printable-text.js'), 'PrinterTextCompatibility'],
  [path.join(root, 'print-response.js'), 'PrinterResponse'],
  [path.join(root, 'account-type.js'), 'PrinterAccountType'],
]);

function umdDefaultExport() {
  return {
    name: 'umd-default-export',
    transform(code, id) {
      const file = id.split('?')[0];
      const globalName = helperGlobals.get(file);
      if (!globalName) return null;
      return {
        code: `${code}
const __umdDefault = (typeof module !== 'undefined' && module.exports && Object.keys(module.exports).length)
  ? module.exports
  : globalThis.${globalName};
export default __umdDefault;
`,
        map: null,
      };
    },
  };
}

function dropWoffFallback() {
  return {
    name: 'drop-woff-fallback',
    generateBundle(_, bundle) {
      for (const file of Object.keys(bundle)) {
        if (file.endsWith('.woff')) delete bundle[file];
      }
    },
  };
}

export default defineConfig({
  plugins: [umdDefaultExport(), dropWoffFallback(), tailwindcss(), react()],
  resolve: {
    alias: {
      '@': path.join(root, 'src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:4173',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
