/*
 * [INPUT]: BOAI's trusted runtime plugin bundle directory.
 * [OUTPUT]: Its application-owned Paseo worker path, shared by install-time checks and launch.
 * [POS]: Internal host resource locator, including the Electron ASAR layout.
 * [PROTOCOL]: Keep the runtime-plugins package map in sync when moving this resource.
 */
import { resolve } from 'node:path'

export function paseoHostWorkerPath(pluginBundle: string): string {
  return resolve(pluginBundle, '../paseo-host/worker.mjs').replace(/app\.asar\.unpacked(?=[/\\])/, 'app.asar')
}
