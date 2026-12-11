#!/usr/bin/env node
/*
 * [INPUT]: Two aligned character images and the pinned Jaciezyt source checkout.
 * [OUTPUT]: Original Maker pack, layer files, a pose/layer screenshot and provenance report.
 * [POS]: Offline headless wrapper around upstream AvatarMaker.build; no custom image processing.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { parseArgs } from 'node:util'
import { readFile, mkdir, writeFile, access } from 'node:fs/promises'
import { resolve, join, extname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chromium } from '@playwright/test'

const revision = 'f92570f78072b287c0157dd61ea15fdd5e745e50'
const { values } = parseArgs({ options: {
  upstream: { type: 'string', default: '.local/upstream-bot-avatar' },
  front: { type: 'string' }, nofront: { type: 'string' }, recolor: { type: 'string' },
  name: { type: 'string' }, out: { type: 'string' }, skin: { type: 'string' },
  help: { type: 'boolean' },
} })
if (values.help) {
  console.log('Usage: node build-pack.mjs --front front.png --nofront nofront.png --name Name --out NEW_DIRECTORY\nOptional: --upstream SOURCE_CHECKOUT --recolor recolor.png --skin R,G,B\nRequires repository Playwright dependency and Chrome (or AVATAR_CHROME executable).')
  process.exit(0)
}
for (const key of ['front', 'nofront', 'name', 'out']) {
  if (!values[key]) throw new Error(`Missing --${key}. Run --help for usage.`)
}
const upstream = resolve(values.upstream)
const actualRevision = execFileSync('git', ['-C', upstream, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
if (actualRevision !== revision) throw new Error(`Expected upstream ${revision}; found ${actualRevision}.`)
const scripts = ['packages/maker/src/avatar-prompts.js', 'packages/maker/src/avatar-maker.js', 'packages/core/src/bot-avatar.js']
const dirty = execFileSync('git', ['-C', upstream, 'status', '--porcelain', '--', ...scripts], { encoding: 'utf8' }).trim()
if (dirty) throw new Error('The upstream scripts have local changes. Use an unchanged pinned checkout.')
let skin
if (values.skin) {
  skin = values.skin.split(',').map(Number)
  if (skin.length !== 3 || skin.some(v => !Number.isInteger(v) || v < 0 || v > 255)) throw new Error('--skin must be three RGB integers from 0 to 255.')
}
const out = resolve(values.out)
try { await access(out); throw new Error(`Output already exists: ${out}. Choose a new directory.`) }
catch (error) { if (error.code !== 'ENOENT') throw error }
const sources = {}
const urls = {}
for (const key of ['front', 'nofront', 'recolor']) {
  if (!values[key]) continue
  const path = resolve(values[key])
  const bytes = await readFile(path)
  const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }[extname(path).toLowerCase()]
  if (!mime) throw new Error(`Unsupported image type: ${path}`)
  sources[key] = { path, sha256: createHash('sha256').update(bytes).digest('hex') }
  urls[key] = `data:${mime};base64,${bytes.toString('base64')}`
}
await mkdir(out, { recursive: false })
const browser = await chromium.launch({ headless: true,
  ...(process.env.AVATAR_CHROME ? { executablePath: process.env.AVATAR_CHROME } : { channel: 'chrome' }),
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
})
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 1100 } })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.setContent('<!doctype html><meta charset="utf-8"><style>body{margin:24px;background:#f3f3f5;color:#272637;font:14px system-ui}h1{font-size:24px}#poses{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}figure{margin:0;text-align:center;background:white;border-radius:12px;padding:12px}bot-avatar{display:block;width:200px;height:200px;margin:auto}figcaption{margin-top:8px}#layers{display:flex;flex-wrap:wrap;gap:12px;margin-top:24px}#layers img{width:170px;height:170px;object-fit:contain;background:repeating-conic-gradient(#ddd 0% 25%,#fff 0% 50%) 0 0 / 16px 16px}</style><h1 id="name"></h1><div id="poses"></div><div id="layers"></div>')
  // Data URLs and local script injection need no server, account or network request.
  await page.route('**/*', route => route.abort())
  for (const file of scripts) await page.addScriptTag({ path: join(upstream, file) })
  const pack = await page.evaluate(async ({ urls, name, skin }) => {
    return window.AvatarMaker.build(urls.front, urls.nofront, { name, ...(skin ? { skin } : {}), ...(urls.recolor ? { recolor: urls.recolor } : {}) })
  }, { urls, name: values.name, skin })
  if (pack.format !== 'bot-avatar-pack' || pack.version !== 1 || !pack.rig || !pack.layers?.face) throw new Error('Maker returned an invalid pack.')
  await writeFile(join(out, 'avatar.json'), JSON.stringify(pack))
  for (const [layer, url] of Object.entries(pack.layers)) {
    if (!url) continue
    const match = /^data:image\/(webp|png|jpeg);base64,(.+)$/s.exec(url)
    if (!match) throw new Error(`Layer ${layer} is not an embedded image.`)
    await writeFile(join(out, `${layer}.${match[1] === 'jpeg' ? 'jpg' : match[1]}`), Buffer.from(match[2], 'base64'))
  }
  await page.evaluate(async pack => {
    document.querySelector('#name').textContent = pack.name
    window.BotAvatar.define('review', pack)
    const loads = []
    const ys = pack.rig.headYaw ?? [-18, 18]
    const ps = pack.rig.headPitch ?? [-12, 8]
    for (const pitch of [ps[0], 0, ps[1]]) for (const yaw of [ys[0], 0, ys[1]]) {
      const figure = document.createElement('figure')
      const avatar = document.createElement('bot-avatar')
      avatar.setAttribute('rig', 'review')
      // Diagnostic only: production must use track="page" without pose overrides.
      avatar.setAttribute('pose', `${yaw} ${pitch}`)
      loads.push(new Promise((accept, reject) => {
        const timer = setTimeout(() => reject(new Error('Avatar render load timed out')), 20000)
        avatar.addEventListener('load', () => { clearTimeout(timer); accept() }, { once: true })
      }))
      const caption = document.createElement('figcaption')
      caption.textContent = `yaw ${yaw} / pitch ${pitch}`
      figure.append(avatar, caption)
      document.querySelector('#poses').append(figure)
    }
    for (const [name, src] of Object.entries(pack.layers)) {
      if (!src) continue
      const figure = document.createElement('figure')
      const img = new Image()
      img.src = src
      loads.push(img.decode())
      const caption = document.createElement('figcaption')
      caption.textContent = name
      figure.append(img, caption)
      document.querySelector('#layers').append(figure)
    }
    await Promise.all(loads)
    await new Promise(accept => requestAnimationFrame(() => requestAnimationFrame(accept)))
  }, pack)
  await page.screenshot({ path: join(out, 'review.png'), fullPage: true })
  const report = { upstream: { url: 'https://github.com/Jaciezyt/bot-avatar', revision }, sources, skin: skin ?? null, meta: pack.meta ?? null, browserErrors: errors }
  await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify({ out, notes: pack.meta?.notes ?? [], browserErrors: errors }, null, 2))
  if (errors.length) throw new Error('Browser reported errors; inspect report.json before using this pack.')
} finally {
  await browser.close()
}
