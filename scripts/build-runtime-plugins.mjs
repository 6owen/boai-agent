/*
 * [INPUT]: Shared runtime declarations and the Pi employee tool extension.
 * [OUTPUT]: Bundled catalog, Pi extension and standalone declaration schema.
 * [POS]: Mastra ACP clients are bundled with the host.
 * [PROTOCOL]: Update scripts/.folder.md and runtime developer guide on changes.
 */
import { buildWorkspace as build } from './workspace-packages.mjs'
import { mkdir, writeFile, copyFile, rm } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
export async function buildRuntimePlugins() {
 const directory='dist/runtime/plugins'
 // Incremental builds must not keep the retired executable plugin protocol.
 await Promise.all(['runner.mjs','pi.mjs','acp.mjs','opencode.mjs','runtime-api.ts'].map(name => rm(join(directory,name), { force:true })))
 await build({entryPoints:['packages/shared/src/plugins/runtime-catalog.ts'],outdir:directory,outbase:'.',entryNames:'[name]',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',target:'node22',legalComments:'eof'})
 await copyFile('packages/runtime-plugins/src/pi-employee-tools.mjs',join(directory,'pi-employee-tools.mjs'))
 const {runtimeManifestSchema}=await import(pathToFileURL(resolve(directory,'runtime-catalog.mjs')).href+`?build=${Date.now()}`)
 await copyFile('node_modules/@agentclientprotocol/sdk/LICENSE',join(directory,'ACP-SDK-LICENSE.txt'))
 await copyFile('node_modules/zod/LICENSE',join(directory,'ZOD-LICENSE.txt'))
 const sdk=resolve('dist/runtime-plugin-sdk');await mkdir(sdk,{recursive:true})
 await copyFile('packages/runtime-plugin-sdk/src/runtime-api.ts',join(sdk,'runtime-api.ts'))
 await writeFile(join(sdk,'manifest.schema.json'),JSON.stringify(z.toJSONSchema(runtimeManifestSchema),null,2))
 for (const provider of ['pi', 'opencode']) await rm(resolve('dist/runtime-plugin-packages',provider), { recursive:true, force:true })

}
export default buildRuntimePlugins
if(process.argv[1]?.endsWith('build-runtime-plugins.mjs'))await buildRuntimePlugins()
