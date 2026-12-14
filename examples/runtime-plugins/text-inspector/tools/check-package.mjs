/*
 * [INPUT]: A prebuilt plugin directory and the installed SDK manifest schema.
 * [OUTPUT]: Offline ACP declaration and file integrity checks.
 * [POS]: Portable preflight shared by the example and BOAI development tooling.
 * [PROTOCOL]: Keep directory limits aligned with RuntimePlugins; update example README on changes.
 */
import { createHash } from 'node:crypto'
import { lstat, readdir, readFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function checkPackage(directory, options = {}) {
  const root = resolve(directory)
  const entries = []
  let nodes = 0, bytes = 0
  async function visit(path) {
    if (++nodes > 256 || relative(root, path).split(/[\\/]/).length > 8) throw new Error('插件包目录超出限制')
    const stat = await lstat(path)
    if (stat.isSymbolicLink()) throw new Error('插件包不能包含符号链接')
    if (stat.isDirectory()) { for (const name of (await readdir(path)).sort()) await visit(join(path, name)); return }
    if (!stat.isFile() || entries.length >= 128 || stat.size > 16 * 1024 * 1024) throw new Error('插件包超出文件限制')
    const content = await readFile(path)
    bytes += content.length
    if (bytes > 32 * 1024 * 1024) throw new Error('插件包超过32MiB')
    entries.push({ name: relative(root, path).split('\\').join('/'), content })
  }
  await visit(root)
  const source = entries.find(entry => entry.name === 'manifest.json')
  if (!source || source.content.length > 32768) throw new Error('插件包缺少有效manifest.json')
  const schema = options.runtimeManifestSchema ?? (await import('@boai/runtime-plugin-sdk/manifest')).runtimeManifestSchema
  const manifest = schema.parse(JSON.parse(source.content.toString()))
  if (!entries.some(entry => /^LICENSE(?:\.txt|\.md)?$/i.test(entry.name))) throw new Error('插件包需要LICENSE文件')
  const contribution = manifest.contributions[0]
  if (contribution.driver.kind !== 'builtin') throw new Error('第三方员工插件须声明内置 ACP 驱动')
  if (contribution.modelSource || contribution.nativeSourceIdentity) throw new Error('外部声明不能申请内置员工的模型凭据')
  const digest = createHash('sha256')
  for (const entry of entries) digest.update(entry.name).update('\0').update(createHash('sha256').update(entry.content).digest('hex')).update('\0')
  return { id: manifest.id, version: manifest.version, runtimeApiVersion: contribution.runtimeApiVersion, files: entries.length, bytes, packageHash: digest.digest('hex'), runtimeLoaded: false }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [directory = 'package', ...extra] = process.argv.slice(2)
  if (extra.length) throw new Error('Usage: node tools/check-package.mjs [package-directory]')
  process.stdout.write(JSON.stringify(await checkPackage(directory), null, 2) + '\n')
}
