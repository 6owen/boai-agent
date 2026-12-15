/*
 * [OUTPUT]: 桌面与独立服务共用 UTF-8 运行时代码，按需加载可选适配器，保留原入口相对路径。
 * [OUTPUT]: skills CLI 的包内路径由实际构建回传给 Main，测试核对两端使用同一归档。
 * [OUTPUT]: Electron 分发带本地清点优化的上游 skills CLI，供系统 npx 运行。
 * [OUTPUT]: Build the narrow hidden-canvas preload and preserve tldraw license/notice in distribution.
 * [OUTPUT]: Copy the avatar and logo Dock/tray assets listed in the shared icon manifest.
 * [OUTPUT]: Agent Desktop插件技能按运行时相对位置分发至dist/skills，源码Node/BDD加载保持兼容。
 * [OUTPUT]: 2026-10-29 主进程外置electron-sparkle-updater，保留原生模块按包内位置加载。
 * [OUTPUT]: 2026-10-29 包边界纳入file-explorer-plugin；build分发固定来源和MIT许可。
 * [OUTPUT]: 2026-10-28 本地语音helper及引擎适配器共同分发，模型权重仍按需下载。
 * [OUTPUT]: 2026-10-27 语音包分发、工作区依赖或静音诊断候选；不代表产品验收。
 * [INPUT]: Electron/CLI应用目标、当前worktree源码、默认技能及来源许可。
 * [OUTPUT]: 独立client/CLI/Electron闭包；仅完整Electron登记全量dist身份，保留buildHost开发兼容入口。
 * [POS]: 应用构建编排；默认全量Electron，固定原dist布局，无导入副作用。
 * [PROTOCOL]: 修改同步scripts/.folder.md及第26组03。
 */
import { buildRuntimePlugins } from './build-runtime-plugins.mjs'
import buildDesktopActivity from './build-desktop-activity.mjs'
import buildProcessGuard from './build-process-guard.mjs'
import buildAppIcon from './build-app-icon.mjs'
import { copyFile, cp, readFile, readdir, rm, mkdir } from 'node:fs/promises'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildWorkspace as build, workspaceRoot } from './workspace-packages.mjs'
import { buildInputHash, invalidateBuildIdentity, recordBuildIdentity } from './build-identity.mjs'

const targets = ['electron', 'cli', 'cli-client']
export function parseBuildArguments(args) {
  if (args.length === 0) return 'electron'
  if (args.length === 2 && args[0] === '--app' && targets.includes(args[1])) return args[1]
  throw new Error('Usage: node scripts/build.mjs [--app electron|cli|cli-client]')
}

async function context(inputHash) {
  // Native helpers, Vite and runtime discovery share the distribution root.
  process.chdir(workspaceRoot)
  await invalidateBuildIdentity(workspaceRoot)
  const inputs = inputHash ?? await buildInputHash(workspaceRoot)
  const { version } = JSON.parse(await readFile('package.json', 'utf8'))
  const define = { __BOAI_APPLICATION_BUILD__: JSON.stringify({ version, inputHash: inputs }) }
  return { inputs, compile: options => build({ charset: 'utf8', ...options, define: { ...options.define, ...define } }) }
}
async function assertUnchanged(inputs) {
  if (await buildInputHash(workspaceRoot) !== inputs) throw new Error('应用构建期间源码或资源变化，请重新构建后启动')
}

async function buildClient(compile) {
  const options = { bundle: true, platform: 'node', format: 'esm', target: 'node22', external: ['bufferutil', 'utf-8-validate'], sourcemap: true }
  await Promise.all([
    compile({ ...options, entryPoints: ['apps/cli/src/employee-tools.ts'], outfile: 'dist/cli/employee-tools.mjs', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } }),
    compile({ ...options, entryPoints: ['apps/cli/src/index.ts'], outfile: 'dist/cli/index.mjs', banner: { js: "#!/usr/bin/env node\nimport { createRequire as cliCreateRequire } from 'node:module'; const require = cliCreateRequire(import.meta.url);" } }),
  ])
  for (const name of ['LICENSE.txt', 'NOTICE.txt', 'source-manifest.json']) await copyFile(`packages/shared/src/cli/${name}`, `dist/cli/${name}`)
}

async function buildRuntime(compile, desktop = false) {
  await buildProcessGuard()
  const entryPoints = { serve: 'packages/runtime/src/serve.ts' }
  if (desktop) entryPoints.worker = 'apps/electron/src/worker/index.ts'
  // Shared chunks must stay beside both entries for import.meta.url resource lookups.
  const outdir = 'dist/runtime'
  const previous = desktop ? await readdir(outdir).catch(error => {
    if (error.code === 'ENOENT') return []
    throw error
  }) : []
  const [, result] = await Promise.all([
    buildRuntimePlugins(),
    compile({ entryPoints, outdir, outExtension: { '.js': '.mjs' }, chunkNames: 'shared-[hash]', splitting: true, metafile: true,
      bundle: true, platform: 'node', format: 'esm', target: 'node22', packages: 'external', sourcemap: true }),
  ])
  // A CLI-only build must not remove the desktop worker's lazy dependencies.
  for (const file of previous) {
    const path = `${outdir}/${file}`
    if (/^shared-[A-Z0-9]{8}\.mjs(?:\.map)?$/.test(file) && !result.metafile.outputs[path]) await rm(path, { force: true })
  }
  await cp('packages/runtime/src/modules/presentations/alma', 'dist/runtime/alma', { recursive: true, filter: path => basename(path) !== '.folder.md' })
  const skillManifest = JSON.parse(await readFile('resources/agent-skills/manifest.json', 'utf8'))
  await Promise.all(skillManifest.skills.map(name => readFile(`resources/agent-skills/${name}/SKILL.md`, 'utf8')))
  await rm('dist/agent-skills', { recursive: true, force: true })
  await mkdir('dist/agent-skills', { recursive: true })
  for (const name of skillManifest.skills) await cp(`resources/agent-skills/${name}`, `dist/agent-skills/${name}`, { recursive: true, filter: path => basename(path) !== '.folder.md' })
  await copyFile('resources/agent-skills/manifest.json', 'dist/agent-skills/manifest.json')
  await mkdir('dist/skills/boai-agent-desktop', { recursive: true })
  await copyFile('packages/desktop-plugin/skills/boai-agent-desktop/SKILL.md', 'dist/skills/boai-agent-desktop/SKILL.md')
  await cp('resources/capabilities/voice', 'dist/capabilities/voice', { recursive: true, filter: path => !['.folder.md', '__pycache__'].includes(basename(path)) })
  for (const [source, prefix] of [['packages/runtime/src/adapters/channels/rovai', 'rovai-channels'], ['packages/runtime/src/modules/workspaces/hermes', 'hermes-file-tools']]) {
    for (const name of ['LICENSE.txt', 'source-manifest.json']) await copyFile(`${source}/${name}`, `dist/runtime/${prefix}-${name}`)
  }
}

export async function buildSkillsCli() {
  const { create } = await import('tar')
  const source = dirname(fileURLToPath(import.meta.resolve('skills/package.json')))
  const { files, version } = JSON.parse(await readFile(resolve(source, 'package.json'), 'utf8'))
  const archive = `skills-cli/skills-${version}-boai.1.tgz`
  await mkdir('dist/skills-cli', { recursive: true })
  await create({
    cwd: source, prefix: 'package', file: `dist/${archive}`,
    gzip: true, portable: true, noMtime: true,
  }, ['package.json', 'LICENSE', ...files])
  return archive
}

async function buildElectronHost(compile) {
  await buildDesktopActivity()
  await buildAppIcon()
  const skillsArchive = await buildSkillsCli()
  await Promise.all([
    compile({ entryPoints: ['apps/electron/src/main/main.ts'], outfile: 'dist/main/main.cjs', define: { __BOAI_SKILLS_ARCHIVE__: JSON.stringify(skillsArchive) }, bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron', '@libsql/client', 'electron-sparkle-updater'], sourcemap: true }),
    compile({ entryPoints: ['apps/electron/src/preload/canvas-renderer.ts'], outfile: 'dist/main/canvas-renderer-preload.cjs', bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'] }),
    compile({ entryPoints: ['apps/electron/src/preload/browser-toolbar.ts'], outfile: 'dist/main/browser-toolbar-preload.cjs', bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'] }),
    compile({ entryPoints: ['apps/electron/src/preload/index.ts'], outfile: 'dist/main/preload.cjs', bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'] }),
  ])
  await mkdir('dist/file-explorer', { recursive: true })
  for (const name of ['LICENSE.txt', 'source-manifest.json']) await copyFile(`packages/file-explorer-plugin/${name}`, `dist/file-explorer/${name}`)
  await mkdir('dist/canvas', { recursive: true })
  for (const name of ['TLDRAW-LICENSE.md', 'NOTICE.md']) await copyFile(`packages/canvas-plugin/${name}`, `dist/canvas/${name}`)
  await mkdir('dist/voice-input', { recursive: true })
  for (const name of ['local-helper.cjs', 'local-recognizers.cjs', 'local-audio.cjs']) await copyFile(`packages/voice-input-plugin/src/${name}`, `dist/voice-input/${name}`)
  await mkdir('dist/main/app-icons/tray', { recursive: true })
  const appIconManifest = JSON.parse(await readFile('packages/shared/src/appearance/app-icon-manifest.json', 'utf8'))
  for (const icon of appIconManifest.icons) {
    await copyFile(`resources/app-icons/${icon.id}.png`, `dist/main/app-icons/${icon.id}.png`)
    for (const file of [icon.tray.oneX, icon.tray.twoX]) {
      if (!/^tray\/(?:avatar|logo)-[a-z-]+Template(?:@2x)?\.png$/.test(file)) throw new Error(`Invalid tray asset: ${icon.id}`)
      await copyFile(`resources/app-icons/${file}`, `dist/main/app-icons/${file}`)
    }
  }
  for (const name of ['LICENSE.txt', 'NOTICE.txt']) await copyFile(`apps/electron/src/main/local-configs/${name}`, `dist/main/local-configs-${name}`)
  for (const name of ['LICENSE.txt', 'NOTICE.txt', 'source-manifest.json']) await copyFile(`apps/electron/src/main/browser/${name}`, `dist/main/browser-${name}`)
}

export async function buildCli({ inputHash, clientOnly = false } = {}) {
  const { inputs, compile } = await context(inputHash)
  await buildClient(compile)
  if (!clientOnly) await buildRuntime(compile)
  await assertUnchanged(inputs)
}

export async function buildHost({ inputHash } = {}) {
  const { inputs, compile } = await context(inputHash)
  const { buildDesign } = await import('./design-packages.mjs')
  await buildDesign()
  await buildClient(compile)
  await buildRuntime(compile, true)
  await buildElectronHost(compile)
  await assertUnchanged(inputs)
}

export async function buildApplication(target = 'electron') {
  if (!targets.includes(target)) throw new Error(`Unknown application build target: ${target}`)
  if (target !== 'electron') return buildCli({ clientOnly: target === 'cli-client' })
  const inputs = await buildInputHash(workspaceRoot)
  await buildHost({ inputHash: inputs })
  const { build: buildRenderer } = await import('vite')
  await buildRenderer({ configFile: resolve(workspaceRoot, 'vite.config.ts') })
  for (const name of ['LICENSE.txt', 'NOTICE.txt', 'source-manifest.json']) await copyFile(`apps/electron/src/renderer/styles/craft-scenic/${name}`, `dist/renderer/craft-scenic-${name}`)
  await copyFile('packages/shared/src/appearance/BASE46-LICENSE.txt', 'dist/renderer/BASE46-LICENSE.txt')
  await copyFile('apps/electron/src/renderer/assets/Geist-OFL.txt', 'dist/renderer/Geist-OFL.txt')
  await copyFile('apps/electron/src/renderer/assets/LobeIcons-LICENSE.txt', 'dist/renderer/LobeIcons-LICENSE.txt')
  await recordBuildIdentity(inputs, workspaceRoot)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildApplication(parseBuildArguments(process.argv.slice(2)))
}
