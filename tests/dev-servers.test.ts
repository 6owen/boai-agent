/*
 * [INPUT]: Vite server lifecycle with controlled failures and assigned URLs.
 * [OUTPUT]: Catalog URL handoff and cleanup on startup/shutdown failures.
 * [POS]: Development orchestration regression; actual HTTP/port checks run separately.
 * [PROTOCOL]: Update tests/.folder.md when changing this contract.
 */
import { beforeEach, expect, it, vi } from 'vitest'
const { createServer } = vi.hoisted(() => ({ createServer: vi.fn() }))
vi.mock('vite', () => ({ createServer }))
// @ts-expect-error Node development helper has no declaration file.
import { startDesignServer, startDevelopmentServers } from '../scripts/dev-servers.mjs'
const server = (url: string) => ({ resolvedUrls: { local: [url] }, listen: vi.fn().mockResolvedValue(undefined), close: vi.fn().mockResolvedValue(undefined) })
beforeEach(() => createServer.mockReset())
it('hands the assigned design URL to the renderer while preserving renderer overrides', async () => {
  const design = server('http://127.0.0.1:45194/'), renderer = server('http://127.0.0.1:61234/')
  createServer.mockResolvedValueOnce(design).mockResolvedValueOnce(renderer)
  const running = await startDevelopmentServers({ server: { port: 0 }, define: { existing: 'true' } })
  expect(createServer.mock.calls[1][0]).toMatchObject({ server: { port: 0 }, define: { existing: 'true', 'import.meta.env.VITE_BOAI_DESIGN_URL': '"http://127.0.0.1:45194/"' } })
  expect(running.renderer.resolvedUrls.local[0]).toBe('http://127.0.0.1:61234/')
  expect(running.designUrl).toBe('http://127.0.0.1:45194/')
  await Promise.all([running.close(), running.close()])
  expect(design.close).toHaveBeenCalledTimes(1)
  expect(renderer.close).toHaveBeenCalledTimes(1)
})
it('releases the design server if renderer config creation fails', async () => {
  const design = server('http://127.0.0.1:45193/')
  createServer.mockResolvedValueOnce(design).mockRejectedValueOnce(new Error('bad renderer config'))
  await expect(startDevelopmentServers()).rejects.toThrow('bad renderer config')
  expect(design.close).toHaveBeenCalledOnce()
})
it('releases both servers if the renderer cannot listen', async () => {
  const design = server('http://127.0.0.1:45193/'), renderer = server('')
  renderer.listen.mockRejectedValueOnce(new Error('port busy'))
  createServer.mockResolvedValueOnce(design).mockResolvedValueOnce(renderer)
  await expect(startDevelopmentServers()).rejects.toThrow('port busy')
  expect(design.close).toHaveBeenCalledOnce()
  expect(renderer.close).toHaveBeenCalledOnce()
})
it('releases a failed design listener without creating the renderer', async () => {
  const design = server('')
  design.listen.mockRejectedValueOnce(new Error('design listen failed'))
  createServer.mockResolvedValueOnce(design)
  await expect(startDesignServer()).rejects.toThrow('design listen failed')
  expect(createServer).toHaveBeenCalledTimes(1)
  expect(design.close).toHaveBeenCalledOnce()
})
it('still closes the renderer when design cleanup rejects', async () => {
  const design = server('http://127.0.0.1:45193/'), renderer = server('http://127.0.0.1:5187/')
  createServer.mockResolvedValueOnce(design).mockResolvedValueOnce(renderer)
  const running = await startDevelopmentServers()
  design.close.mockRejectedValueOnce(new Error('close failed'))
  await expect(running.close()).rejects.toThrow('Failed to close development servers')
  expect(renderer.close).toHaveBeenCalledOnce()
})
