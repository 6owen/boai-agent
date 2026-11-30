/*
 * [OUTPUT]: 已登记 gitlink 的 HEAD 与未提交源码同时影响构建和发布源码身份。
 * [OUTPUT]: 应用/开发编排外改使来源身份失效；部分构建清除旧全量资格且保留产物。
 * [OUTPUT]: 子模块身份回归使用本地通用 Git 夹具。
 * [INPUT]: 独立Git工作目录、源码/技能源和实际构建文件。
 * [OUTPUT]: 应用外改拒绝；顶层安装包不影响身份，其他同名/近似目录仍校验，保留路径拒绝链接/文件。
 * [POS]: 开发/CI产物身份的真实文件负例，不启动应用。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
// @ts-expect-error Plain Node ESM build helper intentionally has no declaration file.
import { buildInputHash, recordBuildIdentity, verifyBuildIdentity, sameBuildBytes, invalidateBuildIdentity } from '../scripts/build-identity.mjs'
// @ts-expect-error Plain Node ESM CLI intentionally has no declaration file.
import { sourceIdentity } from '../scripts/ui-regression.mjs'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'boai-build-identity-'))
  execFileSync('git', ['init', '-q'], { cwd: root })
  for (const name of ['apps/cli/src', 'resources', 'dist']) await mkdir(join(root, name), { recursive: true })
  await writeFile(join(root, 'apps/cli/src/entry.ts'), 'export const value = 1')
  await writeFile(join(root, 'resources/skill.md'), '固定技能源')
  await writeFile(join(root, 'dist/main.mjs'), 'export const value = 1')
})
afterEach(async () => { vi.restoreAllMocks(); await rm(root, { recursive: true, force: true }) })
it('完整同源产物通过，源码变化后旧dist被拒绝', async () => {
  await recordBuildIdentity(await buildInputHash(root), root)
  await expect(verifyBuildIdentity(root)).resolves.toHaveProperty('version', 1)
  await writeFile(join(root, 'apps/cli/src/entry.ts'), 'export const value = 2')
  await expect(verifyBuildIdentity(root)).rejects.toThrow(/源码/)
})
it('构建后修改任一实际输出字节会失败', async () => {
  await recordBuildIdentity(await buildInputHash(root), root)
  await writeFile(join(root, 'dist/main.mjs'), 'export const wrong = true')
  await expect(verifyBuildIdentity(root)).rejects.toThrow(/字节已变化/)
})
it('安装包新增和更新不影响应用构建身份，应用文件外改仍失败', async () => {
  const original = await recordBuildIdentity(await buildInputHash(root), root)
  await mkdir(join(root, 'dist/releases/candidates/example/assets'), { recursive: true })
  const asset = join(root, 'dist/releases/candidates/example/assets/app.zip')
  await writeFile(asset, 'first installer')
  expect(await verifyBuildIdentity(root)).toEqual(original)
  await writeFile(asset, 'new installer bytes')
  expect(await verifyBuildIdentity(root)).toEqual(original)
  await writeFile(join(root, 'dist/main.mjs'), 'changed application')
  await expect(verifyBuildIdentity(root)).rejects.toThrow(/字节已变化/)
})
it.each(['renderer/releases', 'releases-other'])('非保留目录 %s 的应用文件仍须校验', async directory => {
  await mkdir(join(root, 'dist', directory), { recursive: true })
  const file = join(root, 'dist', directory, 'asset')
  await writeFile(file, 'original')
  await recordBuildIdentity(await buildInputHash(root), root)
  await writeFile(file, 'changed')
  await expect(verifyBuildIdentity(root)).rejects.toThrow(/字节已变化/)
})
it.each(['file', 'symlink'])('保留的安装包目录被替换为 %s 时拒绝校验', async kind => {
  await recordBuildIdentity(await buildInputHash(root), root)
  if (kind === 'file') await writeFile(join(root, 'dist/releases'), 'unexpected app bytes')
  else await symlink('main.mjs', join(root, 'dist/releases'))
  await expect(verifyBuildIdentity(root)).rejects.toThrow(/实际安装包目录/)
})
it('技能源在构建期间变化不能登记构建完成', async () => {
  const initial = await buildInputHash(root)
  await writeFile(join(root, 'resources/skill.md'), '构建中外改的技能源')
  await expect(recordBuildIdentity(initial, root)).rejects.toThrow(/输入变化/)
})
it('共享设计包变化使桌面构建与UI源码身份一并失效', async () => {
  await mkdir(join(root, 'packages/tokens/src'), { recursive: true })
  const file = join(root, 'packages/tokens/src/theme.ts')
  await writeFile(file, 'export const accent = "#2563eb"')
  execFileSync('git', ['add', 'packages/tokens/src/theme.ts'], { cwd: root })
  execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture'], { cwd: root })
  await recordBuildIdentity(await buildInputHash(root), root)
  const before = await sourceIdentity(root)
  await writeFile(file, 'export const accent = "#93b8ff"')
  expect((await sourceIdentity(root)).sourceHash).not.toBe(before.sourceHash)
  await expect(verifyBuildIdentity(root)).rejects.toThrow(/源码/)
})
it.each(['apps/electron/src/main/main.ts', 'apps/cli/src/index.ts', 'apps/electron/package.json'])('应用输入 %s 外改使旧构建与UI源码身份失效', async (path) => {
  await mkdir(join(root, path.slice(0, path.lastIndexOf('/'))), { recursive: true })
  const file = join(root, path)
  await writeFile(file, path.endsWith('.json') ? '{"name":"fixture"}' : 'export const value = 1')
  execFileSync('git', ['add', path], { cwd: root })
  execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture'], { cwd: root })
  await recordBuildIdentity(await buildInputHash(root), root)
  const before = await sourceIdentity(root)
  await writeFile(file, path.endsWith('.json') ? '{"name":"changed"}' : 'export const value = 2')
  expect((await sourceIdentity(root)).sourceHash).not.toBe(before.sourceHash)
  await expect(verifyBuildIdentity(root)).rejects.toThrow(/源码/)
})
it('Tailwind配置是实际构建和测试输入，外改不能复用旧产物', async () => {
  await writeFile(join(root, 'tailwind.config.ts'), 'export default { theme: {} }')
  execFileSync('git', ['add', 'tailwind.config.ts'], { cwd: root })
  execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture'], { cwd: root })
  await recordBuildIdentity(await buildInputHash(root), root)
  const before = await sourceIdentity(root)
  await writeFile(join(root, 'tailwind.config.ts'), 'export default { theme: { colors: {} } }')
  expect((await sourceIdentity(root)).sourceHash).not.toBe(before.sourceHash)
  await expect(verifyBuildIdentity(root)).rejects.toThrow(/源码/)
})
it('真实相同文件重新登记仅时间变化可比，输入/输出/Node变化仍拒绝同一构建身份', async () => {
  vi.spyOn(Date.prototype, 'toISOString').mockReturnValueOnce('2026-10-20T00:00:00.000Z').mockReturnValueOnce('2026-10-21T00:00:00.000Z')
  const first = await recordBuildIdentity(await buildInputHash(root), root), second = await recordBuildIdentity(await buildInputHash(root), root)
  expect(second.createdAt).not.toBe(first.createdAt); expect(sameBuildBytes(first, await verifyBuildIdentity(root))).toBe(true)
  await writeFile(join(root, 'dist/main.mjs'), 'actual different bytes')
  const differentOutput = await recordBuildIdentity(await buildInputHash(root), root)
  expect(sameBuildBytes(first, differentOutput)).toBe(false)
  await writeFile(join(root, 'apps/cli/src/entry.ts'), 'actual different source')
  expect(sameBuildBytes(differentOutput, await recordBuildIdentity(await buildInputHash(root), root))).toBe(false)
  expect(sameBuildBytes(first, { ...first, node: 'v1.0.0' })).toBe(false)
  expect(sameBuildBytes(first, { ...first, version: 2 })).toBe(false)
})

it('部分构建先移除全量身份，原产物仍在也不能复用旧资格', async () => {
  await recordBuildIdentity(await buildInputHash(root), root)
  await invalidateBuildIdentity(root)
  await expect(verifyBuildIdentity(root)).rejects.toThrow(/缺少构建身份/)
  await expect(invalidateBuildIdentity(root)).resolves.toBeUndefined()
  // Re-recording verifies invalidation did not remove distribution bytes.
  await expect(recordBuildIdentity(await buildInputHash(root), root)).resolves.toHaveProperty('version', 1)
})
it('CLI开发编排变化使旧构建身份失效', async () => {
  await mkdir(join(root, 'scripts'))
  await writeFile(join(root, 'scripts/dev-cli.mjs'), 'export const value = 1')
  await recordBuildIdentity(await buildInputHash(root), root)
  await writeFile(join(root, 'scripts/dev-cli.mjs'), 'export const value = 2')
  await expect(verifyBuildIdentity(root)).rejects.toThrow(/源码/)
})

it('子模块提交和未提交源码均影响构建身份，目录不会作为文件读取', async () => {
  const sub = join(root, 'packages', 'fixture-module')
  await mkdir(sub, { recursive: true })
  execFileSync('git', ['init', '-q'], { cwd: sub })
  await writeFile(join(sub, 'index.js'), 'export const value = 1')
  execFileSync('git', ['add', '--', 'index.js'], { cwd: sub })
  execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'initial'], { cwd: sub })
  execFileSync('git', ['-c', 'advice.addEmbeddedRepo=false', 'add', '--', 'packages/fixture-module'], { cwd: root })
  execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'pin submodule'], { cwd: root })
  const firstSource = await sourceIdentity(root)
  const first = await buildInputHash(root)
  await writeFile(join(sub, 'index.js'), 'export const value = 2')
  const dirty = await buildInputHash(root)
  expect(dirty).not.toBe(first)
  const dirtySource = await sourceIdentity(root)
  expect(dirtySource.sourceHash).not.toBe(firstSource.sourceHash)
  execFileSync('git', ['add', '--', 'index.js'], { cwd: sub })
  execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'updated'], { cwd: sub })
  expect(await buildInputHash(root)).not.toBe(dirty)
  expect((await sourceIdentity(root)).sourceHash).not.toBe(dirtySource.sourceHash)
})
