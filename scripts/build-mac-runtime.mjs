/*
 * [INPUT]: electron-builder staging context and the locked DuckDB macOS binding.
 * [OUTPUT]: Restore byte-identical Electron framework copies to their distribution links before signing.
 * [OUTPUT]: Stages the matching DuckDB dylib beside its binding before signing.
 * [POS]: macOS arm64 electron-builder afterPack hook shared by ordinary and release builds.
 * [PROTOCOL]: Update scripts/.folder.md and the macOS packaging notes when this changes.
 */
import { execFile } from 'node:child_process'
import { access, copyFile, lstat, readlink, rm, symlink } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { Arch, Platform } from 'electron-builder'

const run = promisify(execFile)
const bindingPackage = '@duckdb/node-bindings-darwin-arm64'

// Some pnpm side-effect caches expand every macOS framework link. Limit
// repairs to Electron's versioned libraries in the *staged* app. Sparkle and
// nonidentical files are never replaced. Canonical release ZIPs skip the diff.
export async function restoreFrameworkLinks(frameworks) {
  for (const name of ['Electron Framework', 'Mantle', 'ReactiveObjC', 'Squirrel']) {
    const root = join(frameworks, name + '.framework')
    const version = join(root, 'Versions/A')
    if (!await lstat(version).then(stat => stat.isDirectory(), error => {
      if (error.code !== 'ENOENT') throw error
      return false
    })) continue
    const repairs = []
    const entries = [name, 'Resources', ...(name === 'Electron Framework' ? ['Helpers', 'Libraries'] : [])]
    for (const item of ['Versions/Current', ...entries]) {
      const path = join(root, item)
      const stat = await lstat(path)
      const current = item === 'Versions/Current'
      if (stat.isSymbolicLink()) {
        if (current && await readlink(path) !== 'A') throw new Error('Unexpected framework version at ' + path)
        continue
      }
      const original = current ? version : join(version, item)
      if (stat.mode !== (await lstat(original)).mode) throw new Error('Unexpected framework permissions at ' + path)
      await run('/usr/bin/diff', ['-qr', path, original])
      repairs.push({ path, target: current ? 'A' : 'Versions/Current/' + item, directory: stat.isDirectory() })
    }
    // Validate the whole framework before replacing any expanded link.
    for (const { path, target, directory } of repairs) {
      await rm(path, { recursive: directory })
      await symlink(target, path)
    }
  }
}

export default async function afterPack({ appOutDir, arch, electronPlatformName, packager }) {
  if (electronPlatformName !== 'darwin' || arch !== Arch.arm64) return

  const resources = packager.getResourcesDir(appOutDir)
  await restoreFrameworkLinks(join(dirname(resources), 'Frameworks'))
  const destination = join(resources, 'app.asar.unpacked/node_modules', bindingPackage)
  await access(join(destination, 'duckdb.node'))
  const store = createRequire(import.meta.resolve('@mastra/duckdb'))
  const api = createRequire(store.resolve('@duckdb/node-api'))
  const bindings = createRequire(api.resolve('@duckdb/node-bindings'))
  const source = join(dirname(bindings.resolve(`${bindingPackage}/package.json`)), 'libduckdb.dylib')
  const target = join(destination, 'libduckdb.dylib')

  // dyld loads the dylib via @rpath from duckdb.node. Keeping it outside the
  // ASAR file list avoids recording the original size and hash for the slice.
  const universal = packager.packagerOptions.targets?.get(Platform.MAC)?.has(Arch.universal)
  const { stdout } = await run('/usr/bin/lipo', ['-archs', source])
  if (universal || stdout.trim() === 'arm64') await copyFile(source, target)
  else await run('/usr/bin/lipo', [source, '-thin', 'arm64', '-output', target])
}
