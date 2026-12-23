// Double-click launchers and `node play.mjs` both land here: serve this folder and open the game.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const root = path.dirname(fileURLToPath(import.meta.url))
const types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8'}
const server = http.createServer((req, res) => {
  let name; try { name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname) } catch { res.writeHead(400).end(); return }
  const file = path.join(root, name.endsWith('/') ? name + 'index.html' : name)
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end('Not found'); return }
  res.writeHead(200, {'content-type': types[path.extname(file)] ?? 'application/octet-stream', 'content-length': fs.statSync(file).size}); fs.createReadStream(file).pipe(res)
})
server.on('error', e => { if (e.code === 'EADDRINUSE') server.listen(0, '127.0.0.1'); else throw e })
server.on('listening', () => {
  const url = `http://localhost:${server.address().port}/`; console.log(`Spider Simulator is running at ${url}\nPress Ctrl+C to stop.`)
  if (process.argv.includes('--no-open')) return
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]]
  spawn(cmd, args, {stdio: 'ignore', detached: true}).on('error', () => {}).unref()
})
server.listen(5188, '127.0.0.1')
