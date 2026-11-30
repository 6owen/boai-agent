/*
 * [INPUT]: Validated avatar definition, Fluffy, and optional baked coat / face finish.
 * [OUTPUT]: Transparent overscan for the portrait and state loops, including ribbons outside the body.
 * [POS]: Headless export page, bundled only by the repository skill.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { liveFrame } from '@engine/render.ts'
import { mountCanvas, paintCanvas } from '@engine/dom/paint.ts'
import { fluffy } from '@engine/dom/materials/fluffy.ts'
import { moodProgress } from '@engine/mood.ts'

async function texture(url) {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

window.prepareAvatar = async ({ definition, color, print, finish }) => {
  if (print) {
    window.coatPrint = await texture(print)
    window.faceFinish = finish ? await texture(finish) : document.createElement('canvas')
  }
  const surface = mountCanvas(document.createElement('div'), definition.id, definition, 6)
  const tile = document.createElement('canvas')
  const context = tile.getContext('2d')
  const coat = { ...fluffy, render(...args) {
    const stamp = fluffy.render(...args)
    if (!stamp) throw new Error('Fluffy requires WebGL2 in the export browser')
    return stamp
  } }
  window.captureFrame = ({ state, time, duration, size, still }) => {
    const entry = .32, blend = .42, exit = duration - .62
    const age = Math.max(0, time - entry)
    const pose = { state, time: age, stateAge: age, color, depth: 6, size }
    if (still) {
      if (state === 'idle') pose.gaze = { x: 0, y: 0 }
    } else if (state === 'idle') {
      pose.time = 1.4 + 1.4 * Math.sin(2 * Math.PI * time / duration)
    } else if (time < entry || time >= exit + blend) {
      Object.assign(pose, { state: 'idle', time: 0, stateAge: 0 })
    } else if (time < entry + blend) {
      pose.motionBlend = { from: { state: 'idle', age: 0 }, t: moodProgress(age * 1000) }
    } else if (time >= exit) {
      Object.assign(pose, { state: 'idle', time: 0, stateAge: 0,
        motionBlend: { from: { state, age: exit - entry }, t: moodProgress((time - exit) * 1000) } })
    }

    // The camera is applied at export. Capture beyond the model viewport for the celebration ribbons.
    const pad = Math.ceil(size / 2)
    const extent = size + 2 * pad
    paintCanvas(surface, liveFrame(definition, pose), size, color, '#201817', coat)
    if (tile.width !== extent) tile.width = tile.height = extent
    context.clearRect(0, 0, extent, extent)
    context.drawImage(surface.canvas, pad + surface.left, pad + surface.top)
    return tile.toDataURL('image/png').split(',')[1]
  }
}
