/*
 * [INPUT]: The pinned upstream Fluffy renderer and the prepared front print / smooth finish mask.
 * [OUTPUT]: Export-only texture sampling in model space for both the body and its fur.
 * [POS]: Offline material adapter for the repository skill.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { readFile } from 'node:fs/promises'

function replace(source, anchor, value) {
  if (!source.includes(anchor)) throw new Error(`Incompatible Fluffy shader. Missing ${anchor}`)
  return source.replace(anchor, value)
}

export const coatPlugin = {
  name: 'boai-avatar-print',
  setup(build) {
    build.onLoad({ filter: /[/\\]dom[/\\]fluffy[/\\](renderer|shaders)\.ts$/ }, async ({ path }) => {
      let source = await readFile(path, 'utf8')
      if (path.endsWith('renderer.ts')) {
        source = replace(source, "'brushedPile', 'dyeRamp'", "'brushedPile', 'dyeRamp', 'coatPrint', 'faceFinish'")
        source = replace(source, 'texture(1, gl.TEXTURE_2D);', `
          for (const [unit, image] of [[4, window.coatPrint], [5, window.faceFinish]]) {
            texture(unit, gl.TEXTURE_2D);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
            clampLinear();
          }
          texture(1, gl.TEXTURE_2D);`)
      } else {
        source = replace(source, 'if (normal.z < .03', 'if (eyeRegion[0].z > 0.) return FAR; if (normal.z < .03')
        source = replace(source, 'uniform sampler2D dyeRamp;', 'uniform sampler2D dyeRamp, coatPrint, faceFinish;')
        source = replace(source, 'if (pass == BODY && d < 3.7) {', `
          if (eyeRegion[0].z > 0. && P.z > 0.) {
            vec2 pixels = (P.xy - vec2(50.)) / .222 + vec2(256.5);
            vec4 dye = texture(coatPrint, pixels / 512.);
            float front = smoothstep(0., 1.7, P.z);
            vec3 detail = dye.rgb * clamp(.59 + .46 * wrap + .70 * (fiberLight + height * .07), .4, 1.23);
            float hard = texture(faceFinish, pixels / 512.).r * front;
            if (pass != BODY && hard > .4) discard;
            base = mix(base, detail, dye.a * front);
            base = mix(base, dye.rgb * (.92 + .10 * wrap), hard);
          }
          if (eyeRegion[0].z <= 0. && pass == BODY && d < 3.7) {`)
      }
      return { contents: source, loader: 'ts' }
    })
  },
}
