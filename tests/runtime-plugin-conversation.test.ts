/*
 * [OUTPUT]: Pi 回执及 Unicode 分隔符必须完整到达原轮次。
 * [OUTPUT]: Pi/OpenCode 停止后同一会话的新输入、旧版 Pi 未知投递记录恢复。
 * [OUTPUT]: 实际原生子进程在明确业务cwd执行，不同cwd不续用旧会话。
 * [INPUT]: Production AppService, isolated Pi/ACP processes and real product tool bridge.
 * [OUTPUT]: Continuous employee chat, automatic CLI leases, files, approvals, unknown/restart and disable/stop integration.
 * [POS]: Offline native protocol tests; do not certify live provider/model quality.
 * [PROTOCOL]: Update tests/.folder.md and fixture map with changes.
 */
import { afterEach, describe, expect, test } from 'vitest'
import { mkdtemp, realpath, copyFile, chmod, rm, readFile, mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'
import { AppService } from '../packages/runtime/src/service'
import type { ExecutionEvidencePage } from '../packages/shared/src/domain/execution'
import type { Conversation, ConversationDetail, DigitalAgent, LaunchProfile, Message } from '../packages/shared/src/domain'
import { bundledRuntimePlugins, type RuntimePluginCatalog } from '../packages/shared/src/plugins/runtime-catalog'
import { verifyCliEnvironment, verifyWorkingDirectory } from './fixtures/cli-environment'
const cleanup: (()=>Promise<void>)[]=[]
afterEach(async()=>{for(const close of cleanup.splice(0).reverse())await close()})
async function setup(provider: 'pi'|'opencode', external?: 'module' | 'acp') {
 const root=await realpath(await mkdtemp(join(tmpdir(),'boai-plugin-chat-'))), options={dataPath:root,engine:{run:async()=>{throw new Error('ACP must not call the API employee engine')},test:async()=>''},secrets:{get:async()=>undefined,set:async()=>{},delete:async()=>{}},emit:()=>{}}
 let service=new AppService(options);cleanup.push(async()=>{await service.close();await rm(root,{recursive:true,force:true})});await service.init()
 const pluginId=external?'example.runtime.fixture':`boai.runtime.${provider}`
 if (external) {
  const pack = join(root, 'independent-package')
  await mkdir(pack)
  const manifest = structuredClone(bundledRuntimePlugins[provider === 'pi' ? 0 : 1])
  manifest.id = pluginId
  delete manifest.contributions[0].nativeSourceIdentity
  delete manifest.contributions[0].modelSource
  if (external === 'module') manifest.contributions[0].driver = { kind: 'module', entry: 'pi.mjs' }
  await writeFile(join(pack, 'manifest.json'), JSON.stringify(manifest))
  await writeFile(join(pack, 'pi.mjs'), 'throw Error("untrusted module executed")')
  await writeFile(join(pack, 'LICENSE'), 'Fixture')
  await service.installRuntimePlugin(pack, 0)
 }
 const catalog=await service.handle('listRuntimePlugins',undefined) as RuntimePluginCatalog, item=catalog.plugins.find(item=>item.manifest.id===pluginId)!
 expect(item).toBeDefined()
 const executable=join(root,provider+'.mjs');await copyFile(resolve('tests/fixtures/plugin-native.mjs'),executable);await chmod(executable,0o700);await copyFile(resolve('tests/fixtures/native-business.mjs'),join(root,'native-business.mjs'))
 const draft={name:provider,executable,args:[],protocol:'runtime-plugin',runtimePlugin:{pluginId:item.manifest.id,providerId:provider,packageHash:item.packageHash},useExistingLogin:true,hostAccessAcknowledged:true}
 await service.handle('testLaunchProfileDraft',draft);const profile=await service.handle('saveLaunchProfile',draft) as LaunchProfile
 const agent=await service.handle('saveAgent',{name:'插件员工',role:'测试',instructions:'按消息办理',color:'#00AABB',connectionId:'',modelId:'',executionBackend:{kind:'runtime-plugin',profileId:profile.id,pluginId:item.manifest.id,providerId:provider},skillIds:[],knowledgeIds:[],allowCommands:true,active:true}) as DigitalAgent
 const chat=await service.handle('createConversation',{kind:'direct',title:'插件会话',agentIds:[agent.id]}) as Conversation
 const detail=()=>service.handle('getConversation',{id:chat.id}) as Promise<ConversationDetail>
 const send=(content:string)=>service.handle('sendMessage',{conversationId:chat.id,content,mentionIds:[],requestId:crypto.randomUUID()}) as Promise<Message>
 const wait=async(message:Message)=>{let d:ConversationDetail|undefined;await expect.poll(async()=>{d=await detail();return d.runs.some(run=>run.triggerMessageId===message.id&&['completed','failed','cancelled','interrupted'].includes(run.status))},{timeout:20000}).toBe(true);return d!}
 const work=join(root,'agents',agent.id,'workspace','sessions',chat.id,'work')
 return {root,profile,agent,chat,detail,send,wait,work,get service(){return service},restart:async()=>{await service.close();service=new AppService(options);await service.init()}}
}
test('retains the selected ACP approval policy and BOAI directory grants when a Pi employee is reopened', async () => {
  const f = await setup('pi')
  const directoryGrants = [{ path: f.root, access: 'read-only' as const }]
  const { configVersion, workspaceRef, memoryNamespace, policyVersion, ...definition } = f.agent
  await f.service.handle('saveAgent', { ...definition, expectedConfigVersion: configVersion, directoryGrants, executionPermission: 'read-only' })
  await f.restart()
  const snapshot = await f.service.handle('snapshot', undefined) as import('../packages/shared/src/domain').Snapshot
  expect(snapshot.agents.find(agent => agent.id === f.agent.id)).toMatchObject({ executionPermission: 'read-only', directoryGrants })
})

test('Pi reports model-specific levels and receives the saved chat effort on its next launch', async () => {
  const f = await setup('pi')
  const catalog = await f.service.handle('getLaunchProfileModelCatalog', { id: f.profile.id })
  expect(catalog).toContainEqual({ value: 'test/fixture', displayName: 'Fixture', isDefault: true, supportedEffortLevels: ['off', 'low', 'high', 'max'] })
  await f.service.handle('setAgentChatModel', { id: f.agent.id, expectedConfigVersion: f.agent.configVersion,
    selection: { executionBackend: f.agent.executionBackend!, connectionId: '', modelId: '', effort: 'high' } })
  const message = await f.send('你好')
  const detail = await f.wait(message)
  expect(detail.runs.find(run => run.triggerMessageId === message.id)?.status).toBe('completed')
  expect(await readFile(join(f.work, 'pi-thinking.txt'), 'utf8')).toBe('high')
})

test('restarts an existing bundled Pi binding after a package update and applies model visibility to both pickers', async () => {
  const f = await setup('pi')
  await f.service.close()
  const db = new ProductStore(join(f.root, 'boai.sqlite'))
  await db.init()
  try {
    await db.write([{ collection: 'launchProfiles', id: f.profile.id, value: { ...f.profile,
      runtimePlugin: { ...f.profile.runtimePlugin!, packageHash: '0'.repeat(64) } } }])
  } finally { await db.close() }
  await f.restart()
  await f.service.handle('restartLocalAgent', { id: f.profile.id, expectedRevision: f.profile.revision })
  const { profile } = await f.service.handle('getLaunchProfileStatus', { id: f.profile.id }) as { profile: LaunchProfile }
  expect(profile.runtimePlugin?.packageHash).toBe(f.profile.runtimePlugin?.packageHash)
  expect(profile.verified?.name).toBe('Pi')
  const models = await f.service.handle('listLaunchProfileModels', { id: profile.id }) as string[]
  expect(models.length).toBeGreaterThan(0)
  await f.service.handle('changeLocalAgentPreferences', { key: 'pi', change: { kind: 'models', models, visible: false } })
  expect(await f.service.handle('listLaunchProfileModels', { id: profile.id })).toEqual([])
  expect(await f.service.handle('getLaunchProfileModelCatalog', { id: profile.id })).toEqual([])
  expect(await f.service.handle('getLaunchProfileModelCatalog', { id: profile.id, includeHidden: true })).toHaveLength(models.length)
}, 60000)

test('an existing Pi conversation with an accepted but unknown legacy receipt can send again after restart', async () => {
  const f = await setup('pi')
  const original = await f.send('PLUGIN_WAIT')
  await expect.poll(async () => (await f.detail()).runs.at(-1)?.backend?.inputAccepted, { timeout: 20000 }).toBe(true)
  const run = (await f.detail()).runs.at(-1)!
  await f.service.handle('stopNativeExecution', { conversationId: f.chat.id, runId: run.id })
  expect((await f.wait(original)).runs.at(-1)?.status).toBe('cancelled')
  await f.service.close()
  const db = new ProductStore(join(f.root, 'boai.sqlite'))
  await db.init()
  try {
    const [session] = await db.load<{ id: string; runId: string }>('pluginSessions')
    expect(session.runId).toBe(run.id)
    await db.write([{ collection: 'pluginSessions', id: session.id, value: { ...session, threadId: undefined, state: 'pending', deliveryState: 'unknown' } }])
  } finally { await db.close() }
  await f.restart()
  const followup = await f.send('继续')
  const result = (await f.wait(followup)).runs.at(-1)!
  expect(result.status, result.error).toBe('completed')
  const frames = (await readFile(join(f.work, 'plugin-submissions.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line))
  expect(frames).toHaveLength(2)
  expect(frames[1].input.messages.map((m: Message) => m.id)).toEqual([followup.id])
  expect(frames[1].input.conversationHistory.messages.map((m: Message) => m.id)).toContain(original.id)
}, 60000)

test('requires external provider packages to declare an ACP executable', async () => {
  await expect(setup('pi', 'module')).rejects.toThrow('内置 ACP 驱动')
})
test('runs an installed ACP declaration without importing files from the package', async () => {
  const f = await setup('opencode', 'acp')
  const run = (await f.wait(await f.send('external program'))).runs.at(-1)!
  expect(run.status, run.error).toBe('completed')
  expect(run.backend).toMatchObject({ pluginId: 'example.runtime.fixture', inputAccepted: true })
  const frames = (await readFile(join(f.work, 'plugin-submissions.jsonl'), 'utf8')).trim().split('\n')
  expect(frames).toHaveLength(1)
})
describe.each(['pi','opencode'] as const)('%s runtime plugin',provider=>{
 test('stops and then completes a new message in the same conversation', async () => {
   const f = await setup(provider)
   const first = await f.send('PLUGIN_WAIT')
   await expect.poll(async () => (await f.detail()).runs.at(-1)?.backend?.inputAccepted, { timeout: 20000 }).toBe(true)
   const stopped = (await f.detail()).runs.at(-1)!
   if (provider === 'pi') await expect.poll(async () => {
     const page = await f.service.handle('listExecutionEvidence', { conversationId: f.chat.id, runId: stopped.id }) as ExecutionEvidencePage
     return page.items.some(event => event.eventType === 'agent.text.block' && (event.payload as { text?: string }).text === '正在处理\u2028完整行\u2029下一段')
   }, { timeout: 4000 }).toBe(true)
   await f.service.handle('stopNativeExecution', { conversationId: f.chat.id, runId: stopped.id })
   expect((await f.wait(first)).runs.at(-1)?.status).toBe('cancelled')
   const followup = await f.send('继续')
   const result = (await f.wait(followup)).runs.at(-1)!
   expect(result.status, result.error).toBe('completed')
   const frames = (await readFile(join(f.work, 'plugin-submissions.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line))
   expect(frames).toHaveLength(2)
   expect(frames[1].input.messages.map((m: Message) => m.id)).toEqual([followup.id])
   if (frames[1].input.contextMode === 'initial') {
     expect(frames[1].input.conversationHistory.messages.map((m: Message) => m.id)).toContain(first.id)
   }
 }, 60000)
 test('uses the explicit working directory and renews its session when it changes',async()=>{
  await verifyWorkingDirectory(await setup(provider),cleanup)
 },60000)
 test('automatically passes its run CLI lease through the plugin runner and revokes it after exit',async()=>{
  await verifyCliEnvironment(await setup(provider),cleanup)
 },60000)
 test('fresh ACP sessions receive the authorized history after restart and publish through the product bridge',async()=>{
  const f=await setup(provider),first=await f.wait(await f.send('第一轮'))
  expect(first.runs.at(-1)?.status,first.runs.at(-1)?.error).toBe('completed')
  expect(first.runs.at(-1)?.backend?.inputAccepted).toBe(true)
  await f.restart();const second=await f.wait(await f.send('第二轮'))
  expect(second.runs.at(-1)?.status,second.runs.at(-1)?.error).toBe('completed')
  const rows=(await readFile(join(f.work,'plugin-submissions.jsonl'),'utf8')).trim().split('\n').map(line=>JSON.parse(line))
  expect(rows).toHaveLength(2);expect(rows[1].input.contextMode).toBe('initial');expect(JSON.stringify(rows[1].input.messages)).toContain('第一轮')
  const file=await f.wait(await f.send('PLUGIN_PUBLISH'));expect(file.runs.at(-1)?.status,file.runs.at(-1)?.error).toBe('completed');expect(file.artifacts.some(item=>item.name==='plugin.md')).toBe(true)
  expect(file.runs.every(run=>run.usage===undefined)).toBe(true)
 },60000)
 test('native permission denial is honored and does not execute the requested operation',async()=>{
  const f=await setup(provider),message=await f.send('PLUGIN_ACTION');let runId='',action:import('../packages/shared/src/domain/execution').NativeAction|undefined
  await expect.poll(async()=>{runId=(await f.detail()).runs.at(-1)?.id??'';if(!runId)return;action=(await f.service.handle('listNativeActions',{conversationId:f.chat.id,runId}) as import('../packages/shared/src/domain/execution').NativeAction[])[0];return action?.status},{timeout:20000}).toBe('pending')
  await f.service.handle('respondNativeAction',{conversationId:f.chat.id,runId,actionId:action!.id,response:{option:'no'}})
  const detail=await f.wait(message);expect(detail.runs.at(-1)?.status,detail.runs.at(-1)?.error).toBe('completed');await expect(readFile(join(f.work,'plugin-approved.txt'))).rejects.toThrow()
 },60000)
 test('product automation is persisted through the plugin tool bridge and readable after restart',async()=>{
  const f=await setup(provider),first=await f.wait(await f.send('NATIVE_AUTOMATION_SAVE'))
  expect(first.runs.at(-1)?.status,first.runs.at(-1)?.error).toBe('completed');expect(first.workItems).toHaveLength(0)
  await f.restart();const second=await f.wait(await f.send('NATIVE_AUTOMATION_LIST'));expect(second.runs.at(-1)?.status,second.runs.at(-1)?.error).toBe('completed')
 },60000)
 test('two employees delegate using independent native sessions and the original product work',async()=>{
  const f=await setup(provider),{id,configVersion,workspaceRef,memoryNamespace,policyVersion,...input}=f.agent
  const child=await f.service.handle('saveAgent',{...input,name:'插件同事'}) as DigitalAgent
  const chat=await f.service.handle('createConversation',{kind:'group',title:'插件委派',agentIds:[f.agent.id,child.id]}) as Conversation
  await f.service.handle('sendMessage',{conversationId:chat.id,content:'NATIVE_DELEGATE',mentionIds:[f.agent.id],requestId:crypto.randomUUID()})
  let detail:ConversationDetail|undefined
  await expect.poll(async()=>{detail=await f.service.handle('getConversation',{id:chat.id}) as ConversationDetail;return detail.workItems?.filter(work=>work.status==='delivered').length},{timeout:25000}).toBe(2)
  expect(detail!.runs.filter(run=>run.status==='failed').map(run=>run.error)).toEqual([]);expect(detail!.artifacts).toHaveLength(1)
  expect(new Set(detail!.runs.filter(run=>run.backend?.sessionId).map(run=>run.backend!.sessionId)).size).toBeGreaterThanOrEqual(2)
 },60000)
 test('unknown after a side effect is retained over restart with zero replay',async()=>{
  const f=await setup(provider),first=await f.wait(await f.send('PLUGIN_UNKNOWN'));expect(first.runs.at(-1)?.status).toBe('failed')
  await f.restart();await f.restart();expect(await readFile(join(f.work,'plugin-effects.txt'),'utf8')).toBe('once\n');expect((await f.detail()).runs).toHaveLength(1)
  const fresh=await f.send('fresh followup'),followup=await f.wait(fresh)
  const frames=(await readFile(join(f.work,'plugin-submissions.jsonl'),'utf8')).trim().split('\n').map(line=>JSON.parse(line))
  expect(frames).toHaveLength(2)
  expect(frames[1].input.messages.map((message: Message)=>message.id)).toEqual([fresh.id])
  expect(followup.runs.at(-1)?.status, followup.runs.at(-1)?.error).toBe('completed')
  expect(await readFile(join(f.work,'plugin-effects.txt'),'utf8')).toBe('once\n')
 },60000)
 test('disable drains the current execution; new calls are blocked and stop waits for process release',async()=>{
  const f=await setup(provider),message=await f.send('PLUGIN_WAIT')
  await expect.poll(async()=> (await f.detail()).runs.at(-1)?.backend?.inputAccepted,{timeout:20000}).toBe(true)
  const catalog=await f.service.handle('listRuntimePlugins',undefined) as RuntimePluginCatalog
  await f.service.handle('setRuntimePluginEnabled',{id:`boai.runtime.${provider}`,enabled:false,expectedRevision:catalog.revision})
  expect((await f.detail()).runs.at(-1)?.status).toBe('running')
  await f.service.handle('stopNativeExecution',{conversationId:f.chat.id,runId:(await f.detail()).runs.at(-1)!.id});await f.wait(message)
  await expect.poll(async()=> (await f.service.handle('listRuntimePlugins',undefined) as RuntimePluginCatalog).plugins.find(p=>p.manifest.id===`boai.runtime.${provider}`)?.inUse).toBe(0)
  const failed=await f.wait(await f.send('插件停用后的新消息'));expect(failed.runs.at(-1)?.status).toBe('failed');expect(failed.runs.at(-1)?.error).toContain('停用')
 },60000)
})
