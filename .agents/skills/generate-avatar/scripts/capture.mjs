/*
 * [INPUT]: Official renderer checkout, capture job, and optional material images.
 * [OUTPUT]: Fluffy frames from an isolated headless Chromium, with no development server.
 * [POS]: Repository-only capture process.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { build } from 'esbuild'
import { chromium } from '@playwright/test'
import { coatPlugin } from './coat.mjs'

const [upstream, work] = process.argv.slice(2)
const job = JSON.parse(await readFile(join(work, 'job.json'), 'utf8'))
const bundle = await build({
  entryPoints: [join(import.meta.dirname, 'frame.js')], bundle: true, write: false, format: 'iife',
  alias: { '@engine': join(upstream, 'packages/core/src') }, plugins: job.print ? [coatPlugin] : [],
})
const toUrl = async path => path && 'data:image/png;base64,' + (await readFile(path)).toString('base64')
const browser = await chromium.launch({
  executablePath: process.env.AVATAR_CHROME || undefined, headless: true,
  args: ['--enable-webgl', '--enable-unsafe-swiftshader', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
})
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  await page.evaluate(options => window.prepareAvatar(options), {
    definition: job.definition, color: job.color, print: await toUrl(job.print), finish: await toUrl(job.finish),
  })
  for (const { file, ...frame } of job.frames) {
    const png = await page.evaluate(options => window.captureFrame(options), frame)
    await writeFile(join(work, file), Buffer.from(png, 'base64'))
  }
} finally {
  await browser.close()
}
