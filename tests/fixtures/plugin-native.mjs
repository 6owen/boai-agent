#!/usr/bin/env node
/*
 * [OUTPUT]: Pi text contains Unicode line and paragraph separators within a single RPC frame.
 * [INPUT]: Isolated Pi RPC or ACP stdio requests; ACP separates instructions and JSON without relying on JSON key order.
 * [OUTPUT]: Optional isolated gateway redaction cases, native lifecycle and tool side effects, Pi session JSONL.
 * [POS]: Runtime plugin protocol fixture shared by module and Electron tests.
 * [PROTOCOL]: Update fixtures/.folder.md with behavior changes.
 */
import { readFile, writeFile, appendFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { business } from './native-business.mjs'
if (process.argv.includes('--version')) { process.stdout.write('0.85.1\n'); process.exit(0) }
const args = process.argv.slice(2), arg = name => args[args.indexOf(name) + 1]
const gatewayTest = args.includes('--gateway-test') ? arg('--gateway-test') : undefined
const pi = args.includes('--mode'), send = value => process.stdout.write(JSON.stringify(value) + '\n')
const freshId = randomUUID()
const sessionPath = pi ? args.includes('--session') ? arg('--session') : join(args.includes('--session-dir') ? arg('--session-dir') : process.cwd(), `${new Date().toISOString().replaceAll(':', '-')}_${freshId}.jsonl`) : join(process.cwd(), 'acp-session.json')
let session = { id: freshId, messages: [] }, running = false, bridge, handlers = new Map(), callbacks = new Map()
try {
 const saved = await readFile(sessionPath, 'utf8')
 if (pi) {
  const [header, ...entries] = saved.trim().split('\n').map(line => JSON.parse(line))
  session = { id: header.id, messages: entries.filter(row => row.message?.role === 'user').map(row => row.message.content) }
 } else session = JSON.parse(saved)
} catch {}
async function saveSession() {
 await mkdir(join(sessionPath, '..'), { recursive: true })
 const rows = [{ type: 'session', version: 3, cwd: process.cwd(), id: session.id, timestamp: new Date().toISOString() },
   ...session.messages.map((content, index) => ({ type: 'message', id: String(index + 1), parentId: index ? String(index) : null, message: { role: 'user', content } }))]
 await writeFile(sessionPath, pi ? rows.map(row => JSON.stringify(row)).join('\n') + '\n' : JSON.stringify(session))
}
if (pi && args.includes('--extension')) await (await import(pathToFileURL(arg('--extension')).href)).default({ registerProvider(_id, config) {
 if (JSON.stringify([config, args]).includes(process.env.BOAI_PI_GATEWAY_API_KEY)) throw Error('Secret leaked to launch')
}, registerTool: tool => handlers.set(tool.name, tool) })
async function tool(name, input, callId = randomUUID()) {
 if (pi) { const value = await handlers.get(name).execute(callId, input, new AbortController().signal); return JSON.parse(value.content[0].text) }
 const response = await fetch(bridge, { method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:callId,method:'tools/call',params:{name,arguments:input,callId}}) }),value = await response.json()
 if(value.error || value.result.isError)throw Error(JSON.stringify(value));return JSON.parse(value.result.content[0].text)
}
async function prompt(frame, input) {
 const textInput = pi ? input : input[0].text
 const source = textInput.slice(textInput.lastIndexOf('\n\n{') < 0 ? 0 : textInput.lastIndexOf('\n\n{') + 2)
 const data = JSON.parse(source), content = data.messages.map(message=>message.content).join('\n')
 await appendFile(join(process.cwd(),'plugin-submissions.jsonl'),JSON.stringify({sessionId:session.id,input:data})+'\n')
 session.messages.push(content);await saveSession()
 running=true
 if(content.includes('PLUGIN_UNKNOWN')){await appendFile('plugin-effects.txt','once\n');process.exit(3)}
 if(pi){send({type:'response',id:frame.id,command:'prompt',success:true});send({type:'agent_start'});send({type:'turn_start'})}
 const delta = value => pi ? send({type:'message_update',assistantMessageEvent:{type:'text_delta',contentIndex:0,delta:value}}) : send({jsonrpc:'2.0',method:'session/update',params:{sessionId:session.id,update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:value}}}})
 if(pi)send({type:'message_start',message:{role:'assistant'}})
 const progress = '正在处理\u2028完整行\u2029下一段'
 delta(progress)
 if(content.includes('PLUGIN_WAIT'))return
 if(content.includes('PLUGIN_ACTION')) {
  const id=randomUUID(), result=await new Promise(resolve=>{callbacks.set(id,resolve);if(pi)send({type:'extension_ui_request',id,method:'confirm',title:'原生权限核对',message:'允许夹具操作？'});else send({jsonrpc:'2.0',id,method:'session/request_permission',params:{sessionId:session.id,toolCall:{toolCallId:'permission',title:'原生权限核对'},options:[{optionId:'yes',kind:'allow_once',name:'允许'},{optionId:'no',kind:'reject_once',name:'拒绝'}]}})})
  if(pi?result.confirmed:result.result?.outcome.optionId==='yes')await writeFile('plugin-approved.txt','yes')
 }
 let text = gatewayTest ? process.env.BOAI_PI_GATEWAY_API_KEY ?? 'Legacy native response' : await business(data,tool) ?? `插件回复 ${session.messages.length}`
 if(content.includes('PLUGIN_PUBLISH')){await writeFile('plugin.md','# 插件成果\n');await tool('publish_artifact',{path:'plugin.md'});text='插件文件已交付'}
 if(pi){
  send({type:'message_end',message:{role:'assistant',stopReason:'stop',content:[{type:'text',text:progress}]}})
  send({type:'message_start',message:{role:'assistant'}});delta(text)
  const final = {role:'assistant',stopReason:'stop',content:[{type:'text',text}]}
  send({type:'message_end',message:final});send({type:'agent_end',willRetry:false,messages:[final]});send({type:'agent_settled'})
 }
 else {delta(text);send({jsonrpc:'2.0',id:frame.id,result:{stopReason:'end_turn'}})}
 running=false
}
async function handle(frame){
 if(callbacks.has(frame.id)){callbacks.get(frame.id)(frame);callbacks.delete(frame.id);return}
 if(pi){
  if (frame.type === 'get_state' && gatewayTest === 'native-race') await writeFile('settings.json', JSON.stringify({ revision: randomUUID() }))
  if(frame.type==='get_state')return send({type:'response',id:frame.id,command:frame.type,success:true,data:{thinkingLevel:'off',model:{provider:'test',id:gatewayTest === 'mismatch' ? 'wrong' : 'fixture'},sessionId:session.id,sessionFile:sessionPath,messageCount:session.messages.length,isStreaming:running,pendingMessageCount:0}})
  if(frame.type==='get_session_stats')return send({type:'response',id:frame.id,command:frame.type,success:true,data:{contextUsage:{tokens:110000,contextWindow:200000}}})
  if(frame.type==='compact'){
   await appendFile(join(process.cwd(),'compacted.jsonl'),JSON.stringify({id:session.id,retention:process.env.PI_CACHE_RETENTION})+'\n')
   return send({type:'response',id:frame.id,command:frame.type,success:true,data:{tokensBefore:110000,summary:'fixture'}})
  }
  if(frame.type==='get_available_thinking_levels')return send({type:'response',id:frame.id,command:frame.type,success:true,data:{levels:['off','low','medium','high']}})
  if(frame.type==='get_commands'||frame.type==='get_available_models'){
   const data=frame.type==='get_commands'?{commands:[]}:{models:[{id:'fixture',name:'Fixture',provider:'test',reasoning:true,thinkingLevelMap:{minimal:null,medium:null,max:'max'},input:['text']}]}
   return send({type:'response',id:frame.id,command:frame.type,success:true,data})
  }

  if(frame.type==='prompt'){
   if(args.includes('--thinking')) await writeFile('pi-thinking.txt', arg('--thinking'))
   return prompt(frame,frame.message)
  }
  if(frame.type==='follow_up'||frame.type==='steer'||frame.type==='clear_queue'||frame.type==='abort')
   await appendFile(join(process.cwd(),'plugin-input-controls.jsonl'),JSON.stringify({command:frame.type,message:frame.message,sessionId:session.id})+'\n')
  if(frame.type==='abort'){running=false;send({type:'agent_settled'})}
  return send({type:'response',id:frame.id,command:frame.type,success:true})
 }
 if(!frame.method)return
 const reply=result=>send({jsonrpc:'2.0',id:frame.id,result})
 if(frame.method==='initialize')return reply({protocolVersion:1,agentInfo:{name:'ACP fixture',version:'1.0.0'},agentCapabilities:{loadSession:true,promptCapabilities:{image:true},mcpCapabilities:{http:true}}})
 if (frame.method === 'session/new' && gatewayTest === 'error') return send({jsonrpc:'2.0', id:frame.id, error:{code:-32000,message:'Private error '+process.env.BOAI_OPENCODE_GATEWAY_API_KEY}})
 if(frame.method==='session/new'||frame.method==='session/load'){if(frame.method==='session/load')session.id=frame.params.sessionId;else session={id:randomUUID(),messages:[]};bridge=frame.params.mcpServers[0]?.url;return reply({sessionId:session.id})}
 if(frame.method==='session/prompt')return prompt(frame,frame.params.prompt)
 if(frame.method==='session/cancel'){running=false;return}
 return reply({})
}
let buffer=''
process.stdin.setEncoding('utf8');process.stdin.on('data',chunk=>{buffer+=chunk;let index;while((index=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,index);buffer=buffer.slice(index+1);if(line.trim())void handle(JSON.parse(line)).catch(error=>{process.stderr.write(String(error));process.exit(4)})}})
