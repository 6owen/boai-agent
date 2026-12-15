/*
 * [INPUT]: Actual package/candidate configuration and electron-builder's dependency file matcher.
 * [OUTPUT]: Ship Office WASM from Vite only, keep runtime dependencies and normalize duplicate frameworks.
 * [OUTPUT]: Mac ARM/Intel retain their launchers, helpers, checksums and runtime assets while excluding debug/development files and foreign binaries.
 * [OUTPUT]: Preserve runtime imports under nested test folders such as @iconify/utils/lib/emoji/test.
 * [OUTPUT]: Keep the DuckDB binding, stage its ARM dylib outside the ASAR list, and omit the paused voice engine.
 * [OUTPUT]: Keep the Claude Agent SDK JavaScript and license while omitting unused platform CLI packages.
 * [POS]: Packaging filter regression; no Electron launch, external model or personal data.
 * [PROTOCOL]: Update Header and tests/.folder.md when this file changes.
 */
import { expect, it } from 'vitest'
import { createRequire } from 'node:module'
import { lstat, mkdir, mkdtemp, readFile, readlink, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
// @ts-expect-error The builder hook has no TypeScript declaration.
import { restoreFrameworkLinks } from '../scripts/build-mac-runtime.mjs'
import { join, resolve } from 'node:path'
// @ts-expect-error Node candidate builder has no declaration file.
import { personalMacConfiguration } from '../scripts/release-build.mjs'

const require = createRequire(import.meta.url)
const builderRequire = createRequire(createRequire(require.resolve('electron-builder')).resolve('app-builder-lib'))
const { getNodeModuleFileMatcher, getMainFileMatchers } = builderRequire('./fileMatcher.js')
const { doMergeConfigs } = builderRequire('./util/config/config.js')

it.each(['arm64', 'x64'])('Mac %s package and candidate filters preserve runnable files and exclude development/foreign payloads', async arch => {
  const root = resolve('.')
  const metadata = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  const candidate = personalMacConfiguration(metadata, { output: '/fixture/output', version: metadata.version, sha: 'a'.repeat(40) })
  const fileStat = await stat(join(root, 'package.json'))
  const directoryStat = await stat(root)
  const macro = (value: string) => value.replaceAll('${arch}', arch)
  for (const original of [metadata.build, candidate]) {
    // Use the builder's real normalization: mac.files can otherwise add a second,
    // permissive matcher alongside the root fileset and admit the whole checkout.
    const config = doMergeConfigs([structuredClone(original)])
    const filter = getNodeModuleFileMatcher(root, '/fixture/output', macro, config.mac, { config, debugLogger: { isEnabled: false } }).createFilter()
    const accepts = (path: string) => filter(join(root, path), fileStat)
    for (const tool of ['agent-browser', 'agent-desktop']) {
      for (const prefix of ['node_modules/', 'node_modules/parent/node_modules/']) {
        const bin = `${prefix}${tool}/bin/`
        expect(accepts(`${bin}${tool}-darwin-${arch}`)).toBe(true)
        expect(accepts(`${bin}${tool}-darwin-${arch}.sha256`)).toBe(true)
        for (const foreign of ['linux-arm64', 'linux-x64', 'win32-x64.exe', `darwin-${arch === 'arm64' ? 'x64' : 'arm64'}`]) {
          expect(accepts(`${bin}${tool}-${foreign}`), `${bin}${tool}-${foreign}`).toBe(false)
          expect(accepts(`${bin}${tool}-${foreign}.sha256`)).toBe(false)
        }
      }
    }
    for (const name of ['agent-desktop-macos-helper-darwin-' + arch, 'agent-desktop-macos-helper-darwin-' + arch + '.sha256', 'agent-desktop', '../lib/platform.js']) {
      expect(accepts('node_modules/agent-desktop/bin/' + name)).toBe(true)
    }
    expect(accepts(`node_modules/agent-desktop/bin/agent-desktop-macos-helper-darwin-${arch === 'arm64' ? 'x64' : 'arm64'}`)).toBe(false)
    expect(accepts('node_modules/agent-desktop/bin/agent-desktop-linux-clipboard-owner-linux-arm64')).toBe(false)
    for (const path of [
      'node_modules/agent-browser/bin/agent-browser.js', 'node_modules/agent-browser/skills/agent-browser/SKILL.md',
      'node_modules/@mastra/core/dist/index.js', 'node_modules/@libsql/darwin-' + arch + '/index.node',
      'node_modules/@duckdb/node-bindings-darwin-arm64/duckdb.node', 'node_modules/@duckdb/node-bindings-darwin-x64/libduckdb.dylib',
      'node_modules/playwright-core/lib/coreBundle.js', 'node_modules/@iconify/utils/lib/emoji/test/parse.js',
      'node_modules/parent/node_modules/@iconify/utils/lib/emoji/test/name.js',
      'node_modules/@agentclientprotocol/codex-acp/dist/index.js', 'node_modules/@agentclientprotocol/claude-agent-acp/dist/index.js',
      'node_modules/pi-acp/dist/index.js', 'node_modules/@tldraw/tlschema/dist-esm/index.mjs', 'node_modules/@tldraw/validate/index.js',
      'node_modules/@mathjax/src/js/mathjax.js', 'node_modules/@xterm/headless/lib-headless/xterm-headless.js',
      'node_modules/example/LICENSE', 'node_modules/example/NOTICE.md',
    ]) expect(accepts(path), path).toBe(true)
    for (const path of [
      'node_modules/@extend-ai/react-xlsx/dist/duke_sheets_wasm_bg.wasm', 'node_modules/@dukelib/sheets-wasm/duke_sheets_wasm_bg.wasm',
      'node_modules/@extend-ai/react-docx/dist/docx_wasm_bg.wasm', 'node_modules/@extend-ai/react-pptx/dist/pptx_wasm_bg.wasm',
      'node_modules/parent/node_modules/@tiptap/core/dist/index.js', 'node_modules/@shikijs/langs/dist/python.mjs',
      'node_modules/@boai/bot-avatar/assets/example.webp', 'node_modules/tldraw/dist-esm/index.mjs',
      'node_modules/@mastra/core/dist/index.js.map', 'node_modules/example/index.d.ts', 'node_modules/example/index.d.mts', 'node_modules/example/index.d.cts',
      'node_modules/@duckdb/node-bindings-darwin-arm64/libduckdb.dylib',
      'node_modules/sherpa-onnx-node/index.js', 'node_modules/sherpa-onnx-darwin-' + arch + '/libonnxruntime.dylib',
      'node_modules/@boai/voice-input-plugin/node_modules/sherpa-onnx-node/addon.js',
      ...['test', 'tests', '__tests__', 'docs', 'examples', 'coverage'].map(name => `node_modules/parent/node_modules/example/${name}/fixture.js`),
    ]) expect(accepts(path), path).toBe(false)
    expect(filter(join(root, 'node_modules/@iconify/utils/lib/emoji/test'), directoryStat)).toBe(true)
    expect(filter(join(root, 'node_modules/@scope/example/test'), directoryStat)).toBe(false)
    expect(filter(join(root, 'node_modules/example/docs'), directoryStat)).toBe(false)
    expect(filter(join(root, 'node_modules/sherpa-onnx-node'), directoryStat)).toBe(false)
    for (const prefix of ['node_modules/']) {
      const sdk = prefix + '@anthropic-ai/claude-agent-sdk'
      expect(accepts(sdk + '/sdk.mjs')).toBe(true)
      expect(accepts(sdk + '/LICENSE.md')).toBe(true)
      for (const binary of ['darwin-arm64/claude', 'linux-x64-musl/claude', 'win32-x64/claude.exe']) {
        expect(accepts(sdk + '-' + binary)).toBe(false)
      }
    }

    const info = { config, projectDir: root, buildResourcesDir: 'resources', debugLogger: { isEnabled: false } }
    const appFilters = getMainFileMatchers(root, '/fixture/output', macro, config.mac, { info }, '/fixture/output', false).map((matcher: { createFilter: () => (path: string, info: typeof fileStat) => boolean }) => matcher.createFilter())
    const appFilter = (path: string, info: typeof fileStat) => appFilters.some((filter: (path: string, info: typeof fileStat) => boolean) => filter(path, info))
    for (const path of ['dist/main/main.cjs', 'dist/runtime/worker.mjs', 'dist/native/boai-process-guard', 'dist/renderer/assets/font.woff2', 'dist/renderer/assets/duke_sheets_wasm_bg-hash.wasm', 'dist/renderer/assets/docx_wasm_bg-hash.wasm', 'dist/renderer/assets/pptx_wasm_bg-hash.wasm', 'dist/agent-skills/example/docs/guide.md']) {
      expect(appFilter(join(root, path), fileStat), path).toBe(true)
    }
    for (const path of ['dist/runtime/worker.mjs.map', 'dist/releases/old.dmg', '.local/profile/database.sqlite', 'tests/example.test.ts', 'ai-docs/notes.md', 'apps/electron/src/main.ts', 'AGENTS.md']) {
      expect(appFilter(join(root, path), fileStat), path).toBe(false)
    }
  }
})

it.skipIf(process.platform !== 'darwin')('restores framework links only for verified duplicates and tolerates an already canonical bundle', async () => {
  const frameworks = await mkdtemp(join(tmpdir(), 'boai-frameworks-'))
  try {
    const root = join(frameworks, 'Mantle.framework')
    for (const dir of [root, join(root, 'Versions/A'), join(root, 'Versions/Current')]) {
      await mkdir(join(dir, 'Resources'), { recursive: true })
      await writeFile(join(dir, 'Mantle'), 'executable')
      await writeFile(join(dir, 'Resources/file'), 'data')
    }
    await writeFile(join(root, 'Mantle'), 'different')
    await expect(restoreFrameworkLinks(frameworks)).rejects.toThrow()
    expect(await readFile(join(root, 'Mantle'), 'utf8')).toBe('different')
    expect((await lstat(join(root, 'Versions/Current'))).isDirectory()).toBe(true)
    await writeFile(join(root, 'Mantle'), 'executable')
    await restoreFrameworkLinks(frameworks)
    await restoreFrameworkLinks(frameworks)
    expect(await readlink(join(root, 'Versions/Current'))).toBe('A')
    expect(await readlink(join(root, 'Mantle'))).toBe('Versions/Current/Mantle')
    expect(await readFile(join(root, 'Resources/file'), 'utf8')).toBe('data')
  } finally { await rm(frameworks, { recursive: true, force: true }) }
})
