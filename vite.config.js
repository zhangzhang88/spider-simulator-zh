import {statSync, existsSync} from 'node:fs'
import {defineConfig} from 'vite'
import {LOOKS, PARTS, files as needs, more} from './src/phone.js'
import {cutUp} from './tools/pieces.mjs'
const files = [...new Set(Object.values(LOOKS).flatMap(l => [...needs(l), ...more(l)]))]
export default defineConfig({
  plugins: [cutUp(files.filter(f => PARTS.test(f)))],
  define: {__SIZES__: Object.fromEntries(files.map(f => ['public/data/' + f, f]).map(([path, f]) => [f, existsSync(path) ? statSync(path).size : 0]))},
  build: {target: 'es2022', chunkSizeWarningLimit: 1200}
})
