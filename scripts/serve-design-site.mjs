/*
 * [OUTPUT]: Static preview uses five-digit port 45194, separate from live development.
 * [INPUT]: Built static design site and optional port/directory arguments.
 * [OUTPUT]: Loopback HTTP preview with explicit UTF-8 for all public text resources.
 * [POS]: Static preview only; no SPA fallback for missing documents.
 * [PROTOCOL]: Update scripts/.folder.md when changing serving behavior.
 */
import { createServer } from 'node:http'
import { readFile, realpath, stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.md': 'text/plain', '.txt': 'text/plain', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp' }
export async function serveDesignSite(directory, port = 45194) {
  const root = await realpath(directory)
  const inside = file => file === root || file.startsWith(root + sep)
  const server = createServer(async (request, response) => {
    try {
      if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405, { Allow: 'GET, HEAD' }); response.end(); return }
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
      let file = resolve(root, '.' + path)
      if (!inside(file)) { response.writeHead(403); response.end(); return }
      file = await realpath(file)
      if (!inside(file)) { response.writeHead(403); response.end(); return }
      if ((await stat(file)).isDirectory()) file = await realpath(resolve(file, 'index.html'))
      if (!inside(file)) { response.writeHead(403); response.end(); return }
      const type = types[extname(file)] ?? 'application/octet-stream'
      response.setHeader('Content-Type', type.startsWith('text/') || ['application/json', 'image/svg+xml'].includes(type) ? `${type}; charset=utf-8` : type)
      response.setHeader('X-Content-Type-Options', 'nosniff')
      response.setHeader('Cache-Control', 'no-cache')
      const body = await readFile(file)
      response.setHeader('Content-Length', body.length)
      response.end(request.method === 'HEAD' ? undefined : body)
    } catch {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('Not found')
    }
  })
  await new Promise((accept, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', accept) })
  return server
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const directory = process.argv[2] ?? fileURLToPath(new URL('../apps/design-docs/dist', import.meta.url))
  const server = await serveDesignSite(directory, Number(process.argv[3] ?? 45194))
  console.log(`Design preview: http://127.0.0.1:${server.address().port}`)
}
