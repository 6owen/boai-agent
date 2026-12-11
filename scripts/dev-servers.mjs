/*
 * [INPUT]: Current worktree Vite configs and optional renderer server overrides.
 * [OUTPUT]: Design/renderer development servers with the actual catalog URL and shared cleanup.
 * [POS]: Shared lifecycle for pnpm dev and dev:design; no Electron launch or build side effects.
 * [PROTOCOL]: Update scripts/.folder.md when changing this lifecycle.
 */
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'

export async function startDesignServer() {
  const server = await createServer({ configFile: fileURLToPath(new URL('../apps/design-docs/vite.config.ts', import.meta.url)) })
  try {
    await server.listen()
    return server
  } catch (error) {
    await server.close()
    throw error
  }
}

export async function startDevelopmentServers(rendererOptions = {}) {
  const design = await startDesignServer()
  let renderer
  let closing
  const close = () => closing ??= (async () => {
    const results = await Promise.allSettled([design.close(), renderer?.close()])
    const errors = results.filter(result => result.status === 'rejected').map(result => result.reason)
    if (errors.length) throw new AggregateError(errors, 'Failed to close development servers')
  })()
  try {
    const designUrl = design.resolvedUrls.local[0]
    if (!designUrl) throw new Error('Design development server has no local URL')
    renderer = await createServer({
      ...rendererOptions,
      define: { ...rendererOptions.define, 'import.meta.env.VITE_BOAI_DESIGN_URL': JSON.stringify(designUrl) },
    })
    await renderer.listen()
    return { renderer, designUrl, close }
  } catch (error) {
    await close()
    throw error
  }
}
