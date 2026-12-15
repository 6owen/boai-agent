/*
 * [INPUT]: Built BOAI background service, optional sample count and macOS process tools.
 * [OUTPUT]: JSON lines reporting idle memory, CPU, open descriptors and direct children.
 * [POS]: Local measurement with an empty temporary profile. No UI or employee work.
 * [PROTOCOL]: Update Header and scripts/.folder.md on change.
 */
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const samples = Number(process.argv[2] ?? 12)
if (process.platform !== 'darwin' || !Number.isSafeInteger(samples) || samples <= 0) {
  throw new Error('Usage on macOS after pnpm build: node scripts/benchmark-runtime-idle.mjs [positive sample count]')
}
const root = await realpath(await mkdtemp(join(tmpdir(), 'boai-idle-')))
const entry = pathToFileURL(resolve('dist/runtime/serve.mjs')).href
const child = spawn(process.execPath, ['--input-type=module', '-e',
  'const {serve} = await import(process.argv[1]); await serve({dataPath: process.argv[2]})', entry, join(root, 'data')], {
  cwd: root, stdio: ['ignore', 'pipe', 'inherit'],
  env: { HOME: root, TMPDIR: root, PATH: process.env.PATH, BOAI_SERVER_TOKEN: randomBytes(32).toString('hex') },
})
const closed = new Promise(resolve => child.once('close', resolve))
child.once('error', error => console.error(error.message))
let ready = false, stopped = false
const stop = () => child.kill('SIGTERM')
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
const timeout = setTimeout(stop, 30_000)
const lines = createInterface({ input: child.stdout })
lines.on('line', line => {
  if (line.includes('"type":"ready"')) ready = true
  if (line.includes('"type":"stopped"')) stopped = true
})
function read(command, args, empty = false) {
  const { status, stdout, error } = spawnSync(command, args, { encoding: 'utf8', timeout: 5000 })
  if (error || status !== 0 && !(empty && status === 1)) throw error ?? new Error(command + ' exited ' + status)
  return stdout.trim()
}
try {
  while (!ready && child.exitCode === null && child.signalCode === null && !child.killed) await delay(50)
  clearTimeout(timeout)
  if (!ready) throw new Error('Service failed to start')
  const pid = String(child.pid), start = performance.now()
  for (let n = 0; n < samples; n++) {
    await delay(5000)
    if (child.exitCode !== null || child.signalCode !== null || child.killed) throw new Error('Idle measurement interrupted')
    const [rss, cpu, cpuTime] = read('/bin/ps', ['-p', pid, '-o', 'rss=,%cpu=,time=']).split(/\s+/)
    const files = read('/usr/sbin/lsof', ['-nP', '-p', pid, '-Fn']).split('\n')
    const children = read('/usr/bin/pgrep', ['-P', pid], true)
    console.log(JSON.stringify({ seconds: Math.round((performance.now() - start) / 1000), rssKiB: Number(rss),
      cpuPercent: Number(cpu), cpuTime, descriptors: files.filter(line => /^f\d+$/.test(line)).length,
      sqliteFiles: files.filter(line => line.startsWith('n' + root + '/') && /\.sqlite(?:-|$)/.test(line)).length,
      children: children ? children.split('\n').length : 0 }))
  }
} finally {
  clearTimeout(timeout)
  stop()
  const force = setTimeout(() => child.kill('SIGKILL'), 10_000)
  const code = await closed
  clearTimeout(force)
  await rm(root, { recursive: true, force: true })
  if (code !== 0 || !stopped) throw new Error('Service did not confirm a clean stop')
}
