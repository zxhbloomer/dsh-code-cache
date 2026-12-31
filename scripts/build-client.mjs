/**
 * Bundle `client/index.mjs` into `dist/client.js` with React and DSH platform
 * packages marked external so the browser shares DSH's singleton `PLATFORM_MODULES`.
 * @module dsh-code-cache/build-client
 */

import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')
mkdirSync(resolve(root, 'dist'), { recursive: true })

await build({
  entryPoints: [resolve(root, 'client/index.mjs')],
  outfile: resolve(root, 'dist/client.js'),
  bundle: true,
  format: 'esm',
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
  banner: {
    js: '/* dsh-code-cache client bundle — externals mapped to DSH PLATFORM_MODULES */',
  },
})

process.stderr.write('[dsh-code-cache] Built dist/client.js successfully.\n')
