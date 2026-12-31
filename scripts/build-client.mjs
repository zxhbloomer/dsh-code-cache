/**
 * Bundle `client/index.mjs` into `dist/client.js` with React and DSH platform
 * packages marked external so the browser shares DSH's singleton `PLATFORM_MODULES`.
 * @module dsh-code-cache/build-client
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')
mkdirSync(resolve(root, 'dist'), { recursive: true })

const result = await build({
  entryPoints: [resolve(root, 'client/index.mjs')],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: '__dshCodeCacheClient',
  platform: 'browser',
  target: ['es2022'],
  jsx: 'transform',
  jsxFactory: 'React.createElement',
  jsxFragment: 'React.Fragment',
  external: [
    'react',
    'react-dom',
    'react-dom/client',
    '@deepseek-ai/*',
  ],
})

const body = result.outputFiles[0].text
const wrapped = [
  '/* dsh-code-cache client bundle — registered with the DSH browser module loader */',
  'window.__ModuleLoader__.load({',
  "  id: 'dsh-code-cache',",
  '  factory(require) {',
  body,
  '    return __dshCodeCacheClient;',
  '  },',
  '});',
  '',
].join('\n')
writeFileSync(resolve(root, 'dist/client.js'), wrapped)

process.stderr.write('[dsh-code-cache] Built dist/client.js successfully.\n')
