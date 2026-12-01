/*
 * [INPUT]: An actual ACP stdio fixture and the generic runtime plugin factory.
 * [OUTPUT]: Checks that negotiated permissions and capabilities stay authoritative before Paseo can submit.
 * [POS]: Regression coverage for existing declaration-only ACP plugins and OpenCode.
 * [PROTOCOL]: Update this header and tests/.folder.md when the plugin compatibility contract changes.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import type { RuntimeServices } from '@boai/runtime-plugin-sdk'
import { createRuntime } from '../packages/runtime-plugins/src/acp'

const driver = vi.hoisted(() => ({
  openSession: vi.fn(async ({ ephemeral }: { ephemeral: boolean }) => ({ sessionId: 'paseo-id', ...(ephemeral ? {} : { resumeRef: 'paseo-reference' }) })),
  submit: vi.fn(), interrupt: vi.fn(), closeSession: vi.fn(), inspect: vi.fn(),
}))
vi.mock('../packages/runtime-plugins/src/paseo', () => ({ createPaseoSessionDriver: () => driver }))

test('a saved ACP provider without HTTP MCP, image or load support cannot acquire them from Paseo', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'boai-paseo-acp-probe-'))
  try {
    const executable = join(cwd, 'agent.mjs')
    await writeFile(executable, `
      process.stdin.once('data', bytes => {
        const frame = JSON.parse(bytes.toString())
        const { fs, terminal } = frame.params.clientCapabilities
        if (frame.method !== 'initialize' || fs.readTextFile || fs.writeTextFile || terminal) process.exit(1)
        const result = { protocolVersion: 1, agentInfo: { name: 'Plain ACP', version: '1.0.0' }, agentCapabilities: {} }
        process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: frame.id, result }) + '\\n')
      })
    `)
    const services: RuntimeServices = {
      launch: { executable, runtime: 'node', args: [], cwd, privateHome: cwd, config: {} },
      signal: new AbortController().signal, tool: vi.fn(), emit: vi.fn(), action: vi.fn(),
    }
    const runtime = createRuntime(services)
    const input = { instructions: 'employee role', tools: [] }
    await expect(runtime.probe()).resolves.toMatchObject({
      name: 'Plain ACP', version: '1.0.0',
      capabilities: { resume: 'unsupported', images: 'unsupported', tools: 'unsupported' },
    })
    await expect(runtime.openSession({ ...input, tools: [{ name: 'tool', description: 'tool', inputSchema: {} }] })).rejects.toThrow('HTTP MCP')
    await expect(runtime.openSession({ ...input, resumeRef: 'old-native-id' })).rejects.toThrow('续用')
    expect(driver.openSession).not.toHaveBeenCalled()
    await expect(runtime.openSession(input)).resolves.toEqual({ sessionId: 'paseo-id', resumeRef: undefined })
    expect(driver.openSession).toHaveBeenCalledExactlyOnceWith({ ...input, ephemeral: true })
    await expect(runtime.submit({ requestId: 'one', text: '', images: ['data:image/png;base64,QQ=='] })).rejects.toThrow('图片')
    expect(driver.submit).not.toHaveBeenCalled()
  } finally { await rm(cwd, { recursive: true, force: true }) }
})
