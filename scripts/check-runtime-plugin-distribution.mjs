/*
 * [INPUT]: Explicit standalone SDK/template integration check and current production installer and Mastra ACP source.
 * [OUTPUT]: Real external tarball consumption and temporary install/ACP lifecycle; no real model or user profile.
 * [POS]: Opt-in distribution verification, isolated from application dist and normal unit tests.
 * [PROTOCOL]: Record actual results in workspace spec 02; update spec 04 when the check changes.
 */
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { AcpAgent } from '@mastra/acp'
import { exportSdk, createPlugin, checkPlugin } from './runtime-plugin-devkit.mjs'
import { buildWorkspace } from './workspace-packages.mjs'

const run = promisify(execFile)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const extra = process.argv.slice(2)
if (extra.some(value => value !== '--offline') || extra.length > 1) throw new Error('Usage: node scripts/check-runtime-plugin-distribution.mjs [--offline]')
const temporary = await mkdtemp(join(tmpdir(), 'boai-external-runtime-'))
const environment = { ...process.env }
delete environment.NODE_PATH
delete environment.NODE_OPTIONS
try {
  const sdk = await exportSdk(join(temporary, 'artifacts'))
  const consumer = join(temporary, 'consumer')
  await createPlugin(consumer, { sdk })
  const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  await run(pnpm, ['install', '--ignore-scripts', ...extra], { cwd: consumer, env: environment, timeout: 120000, maxBuffer: 4 * 1024 * 1024 })
  await run(pnpm, ['typecheck'], { cwd: consumer, env: environment, timeout: 60000, maxBuffer: 4 * 1024 * 1024 })
  await run(pnpm, ['build'], { cwd: consumer, env: environment, timeout: 60000, maxBuffer: 4 * 1024 * 1024 })
  await run(pnpm, ['check'], { cwd: consumer, env: environment, timeout: 60000, maxBuffer: 4 * 1024 * 1024 })
  const installedSdk = join(consumer, 'node_modules/@boai/runtime-plugin-sdk')
  const sdkManifest = JSON.parse(await readFile(join(installedSdk, 'package.json'), 'utf8'))
  assert.equal(sdkManifest.name, sdk.name)
  assert.equal(sdkManifest.version, sdk.version)
  assert.equal(sdkManifest.private, true)
  assert(!JSON.stringify(sdkManifest).includes('workspace:'))
  assert(!JSON.stringify(sdkManifest).includes(root))
  assert(!(await readdir(installedSdk)).includes('src'))
  for (const value of Object.values(sdkManifest.exports)) if (typeof value === 'object') {
    assert(value.types.endsWith('.d.ts')); assert(value.default.endsWith('.mjs')); assert.equal(value.development, undefined)
    await readFile(join(installedSdk, value.types)); await readFile(join(installedSdk, value.default))
  }
  await run(process.execPath, ['--input-type=module', '-e', "const api = await import('@boai/runtime-plugin-sdk'); const schema = await import('@boai/runtime-plugin-sdk/manifest'); if (api.RUNTIME_API_VERSION !== 2 || !schema.runtimeManifestSchema) throw new Error('SDK import failed')"], { cwd: consumer, env: environment, timeout: 10000 })
  const packageDirectory = join(consumer, 'package'), checked = await checkPlugin(packageDirectory)
  const host = join(temporary, 'host')
  await buildWorkspace({ absWorkingDir: root, entryPoints: [join(root, 'packages/runtime/src/modules/backends/runtime-plugins.ts')], outdir: host, outExtension: { '.js': '.mjs' }, entryNames: '[name]', bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'silent' })
  const { RuntimePlugins } = await import(pathToFileURL(join(host, 'runtime-plugins.mjs')).href)
  const registry = join(temporary, 'registry'), emptyBundle = join(temporary, 'empty-bundle')
  const manager = new RuntimePlugins(registry, emptyBundle); await manager.init()
  const installed = await manager.install(packageDirectory, 0)
  assert.equal(installed.plugins[0].packageHash, checked.packageHash)
  await assert.rejects(manager.install(packageDirectory, 0), /插件列表已变化/)
  const restarted = new RuntimePlugins(registry, emptyBundle); await restarted.init()
  const ref = { pluginId: checked.id, providerId: 'text-inspector', packageHash: checked.packageHash }
  assert.equal(restarted.resolve(ref).hash, checked.packageHash)
  const lease = await restarted.acquire(ref)
  await assert.rejects(restarted.uninstall(ref.pluginId, 1), /仍在执行/)
  const agent = new AcpAgent({ id: 'external-example', description: 'Offline ACP declaration test',
    command: join(consumer, 'text-inspector.mjs'), args: lease.contribution.launch.args, cwd: temporary })
  try {
    await agent.getAvailableModels()
    assert(agent.connection.sessionId)
    let text = ''
    for await (const event of agent.connection.promptStream('Hello 世界\nline 2')) if (event.type === 'text') text += event.text
    assert.equal(text, 'Text Inspector（确定性示例）\n字符（Unicode码点）: 15\n词段（空白分隔）: 4\n行数: 2\n\n文本预览（最多300个码点）:\nHello 世界\nline 2')
  } finally { agent.connection.disconnect(); lease.release() }
  const incompatible = join(temporary, 'incompatible'); await mkdir(incompatible)
  const manifest = JSON.parse(await readFile(join(packageDirectory, 'manifest.json'), 'utf8')); manifest.id = 'example.incompatible'
  manifest.contributions[0].driver = { kind: 'module', entry: 'plugin.mjs' }
  await writeFile(join(incompatible, 'manifest.json'), JSON.stringify(manifest))
  await copyFile(join(packageDirectory, 'LICENSE.txt'), join(incompatible, 'LICENSE.txt'))
  await writeFile(join(incompatible, 'plugin.mjs'), 'export const runtimeApiVersion = 1; export const createRuntime = () => { throw new Error("must not instantiate") }')
  await assert.rejects(restarted.install(incompatible, 1), /内置 ACP 驱动/)
  await restarted.uninstall(ref.pluginId, 1)
  assert.equal(restarted.snapshot().plugins.length, 0)
  process.stdout.write(JSON.stringify({ sdk: `${sdk.name}@${sdk.version}`, externalInstall: true, typecheck: true, build: true, preflight: true, installedPackageHash: checked.packageHash, mastraAcp: true, moduleRejected: true, realModel: false, userProfile: false }, null, 2) + '\n')
} finally {
  await rm(temporary, { recursive: true, force: true })
}
