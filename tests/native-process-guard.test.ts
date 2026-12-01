/*
 * [INPUT]: Production native supervisor, directly migrated Rovai ownership ledger and isolated real OS children.
 * [OUTPUT]: Uses the production Paseo launcher and kills an actual parent to verify the orphan barrier.
 * [OUTPUT]: Detached-child cancellation, parent loss, stale-owner recovery and unrelated-process isolation.
 * [POS]: Actual subprocess regression; no Agent fixture or model response substitutes for process exit.
 * [PROTOCOL]: Update Header and tests/.folder.md when changed.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { join, resolve } from 'node:path'
import { nativeProcessGuard, recoverNativeProcesses } from '../packages/runtime/src/adapters/native-process-guard'
import { launchGuardedPaseoProcess } from '@boai/runtime-plugins/paseo-process'
const cleanups: (()=>Promise<void>)[]=[]
afterEach(async()=>{for(const cleanup of cleanups.splice(0).reverse())await cleanup()})
const alive=(pid:number)=>{try{process.kill(pid,0);return true}catch{return false}}
describe.skipIf(process.platform!=='darwin')('Rovai native process ownership',()=>{
 async function setup(supervisor=false){
  const root=await mkdtemp(join(tmpdir(),'boai-native-owner-')),session=join(root,'agents','employee','workspace','sessions','chat'),ledger=join(session,'.codex-private','owned-processes'),pidFile=join(root,'child.pid')
  let guard:ChildProcess,stderr='',pid=0
  cleanups.push(async()=>{if(guard.exitCode===null&&guard.signalCode===null)guard.kill('SIGTERM');await recoverNativeProcesses(root,'codex');if(pid&&alive(pid))try{process.kill(pid,'SIGKILL')}catch{};await rm(root,{recursive:true,force:true})})
  const program=`const {spawn}=require('node:child_process');const child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{detached:true,stdio:'ignore'});require('node:fs').writeFileSync(${JSON.stringify(pidFile)},String(child.pid));setInterval(()=>{},1000)`
  const input = { command: process.execPath, args: ['-e', program], node: true, env: { PATH: process.env.PATH }, cwd: root, guard: nativeProcessGuard(), ledger }
  if (supervisor) {
    const ownerPath = join(root, 'owner.mjs')
    const module = pathToFileURL(resolve('packages/runtime-plugins/src/paseo-process.ts')).href
    await writeFile(ownerPath, `import { launchGuardedPaseoProcess } from ${JSON.stringify(module)}
      process.once('message', input => { launchGuardedPaseoProcess(input) })`)
    guard = spawn(process.execPath, [ownerPath], { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] })
    guard.send!(input)
  } else {
    guard = launchGuardedPaseoProcess(input).child
  }
  guard.stderr?.on('data',chunk=>{stderr+=chunk.toString()})
  // A deliberately SIGKILLed guard leaves children holding stdout; recovery must
  // wait for the owner PID, not for all inherited pipes to close before cleanup.
  const exited=new Promise<void>(resolve=>guard.once('exit',()=>resolve()))
  await expect.poll(async()=>{try{pid=Number(await readFile(pidFile,'utf8'));const files=(await readdir(ledger)).filter(file=>file.endsWith('.json'));return (await Promise.all(files.map(file=>readFile(join(ledger,file),'utf8')))).some(text=>Object.values(JSON.parse(text).processes).some((row:any)=>row.pid===pid))}catch{return false}},{timeout:10000,message:stderr}).toBe(true)
  return {root,ledger,pid,guard,exited,get stderr(){return stderr}}
 }
 it('does not finish cancellation until a detached native descendant has exited',async()=>{
  const f=await setup();expect(alive(f.pid)).toBe(true);f.guard.kill('SIGTERM');await f.exited
  await expect.poll(()=>alive(f.pid),{timeout:3000,message:f.stderr}).toBe(false)
  expect((await readdir(f.ledger)).filter(file=>file.endsWith('.json'))).toEqual([])
 })
 it('cleans the native tree when the actual Paseo launcher parent dies',async()=>{
  const f=await setup(true);f.guard.kill('SIGKILL');await f.exited
  await expect.poll(()=>alive(f.pid),{timeout:3000,message:f.stderr}).toBe(false)
 })
 it('recovers a killed owner without killing a separate active execution or replaying work',async()=>{
  const abandoned=await setup(),active=await setup();abandoned.guard.kill('SIGKILL');await abandoned.exited
  expect(alive(abandoned.pid)).toBe(true)
  await recoverNativeProcesses(active.root,'codex');expect(alive(active.pid)).toBe(true)
  await recoverNativeProcesses(abandoned.root,'codex');await expect.poll(()=>alive(abandoned.pid),{timeout:3000}).toBe(false)
  expect(alive(active.pid)).toBe(true);expect((await readdir(abandoned.ledger)).filter(file=>file.endsWith('.json'))).toEqual([])
  await recoverNativeProcesses(abandoned.root,'codex');active.guard.kill('SIGTERM');await active.exited
 })
})
