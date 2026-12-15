#!/usr/bin/env node
/*
 * [OUTPUT]: 按 Claude 的提问、思考增量与原生图片格式输出。
 * [OUTPUT]: Claude SDK initialize over stdin consumes MCP servers and settings for live ACP turns.
 * [OUTPUT]: Models the SDK in-memory settings overlay for subsequent employee shell tools.
 * [OUTPUT]: 兼容 Claude SDK 的内联 MCP 配置、原生会话 ID、最终 assistant 消息及标准错误结果。
 * [OUTPUT]: 协议夹具支持仅第二员工提问延迟1200ms，真实提问/回答协议保持；不认证模型或生产延迟。
 * [OUTPUT]: 执行未完成时的正文/思考增量回归，最终答复与私有协议字段保持分离。
 * [OUTPUT]: 固定文件修订从宿主授权原消息取 revisionRequestId，允许独立内部会话无旧交付历史；普通同会话修订保持。
 * [OUTPUT]: 新增先错误result再非零退出协议，不代替真实供应商错误。
 * [OUTPUT]: 原生浏览器实际stdio/MCP媒体与只读到真实Work写入接线；协议夹具不冒充真实模型或Electron页面。
 * [OUTPUT]: 2026-10-13本机不展示/计入BOAI用量与预算；API独立受限，原生停止/身份/成果与未知不重放保持，实际验证归13组06 §147。
 * [OUTPUT]: 高用量及待决追问合同夹具；原件/公开模型目录与缺失保持，零模型。
 * [INPUT]: 原生Claude合同的隔离消息与本机MCP桥。
 * [OUTPUT]: 真实双向stdio/HTTP、工具文件与批准夹具；不是模型质量证据。
 * [POS]: 持续Claude生产驱动回归。
 * [PROTOCOL]: 变化同步Header和.folder.md。
 */
import { business, consumeNativeMaterials } from './native-business.mjs'
import { createInterface } from 'node:readline'
import { randomUUID } from 'node:crypto'
import { readFile, appendFile, writeFile } from 'node:fs/promises'
if(process.argv.includes('--version')) { process.stdout.write('2.1.335 (Claude Code)\n');process.exit(0) }
// Node receives both GNU --name=value options and separate --name value arguments.
const argv=process.argv.slice(2).flatMap(value=>{
 const option=/^(--[a-z-]+)=(.*)$/s.exec(value)
 return option?[option[1],option[2]]:[value]
})
const arg=name=>argv.includes(name)?argv[argv.indexOf(name)+1]:undefined
const session=arg('--resume')??arg('--session-id')??randomUUID()
const emit=value=>process.stdout.write(JSON.stringify({session_id:session,uuid:randomUUID(),...value})+'\n')
// The Claude SDK supplies inline JSON; direct CLI invocations may provide a config file.
const mcpConfig=arg('--mcp-config')
let mcp=mcpConfig?JSON.parse(mcpConfig.trimStart().startsWith('{')?mcpConfig:await readFile(mcpConfig,'utf8')).mcpServers.boai:undefined
let sessionHeader,rpc=0
async function request(method,params,notification=false){
 const response=await fetch(mcp.url,{method:'POST',headers:{...mcp.headers,'Content-Type':'application/json',Accept:'application/json, text/event-stream',...(sessionHeader?{'Mcp-Session-Id':sessionHeader,'MCP-Protocol-Version':'2025-11-25'}:{})},body:JSON.stringify({jsonrpc:'2.0',...(notification?{}:{id:++rpc}),method,...(params?{params}:{})})})
 sessionHeader=response.headers.get('mcp-session-id')??sessionHeader
 if(notification)return
 const json=await response.json();if(json.error)throw Error(JSON.stringify(json.error));return json.result
}
async function connectMcp(){
 await request('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'native fixture',version:'1'}})
 await request('notifications/initialized',undefined,true)
}
if(mcp) await connectMcp()
const callbacks=new Map()
const ask=async(name,input)=>{
 const id=randomUUID(),toolId=randomUUID()
 emit({type:'assistant',message:{id:randomUUID(),content:[{type:'tool_use',id:toolId,name,input}]}})
 emit({type:'control_request',request_id:id,request:{subtype:'can_use_tool',tool_name:name,tool_use_id:toolId,input}})
 const answer=await new Promise(resolve=>callbacks.set(id,resolve))
 emit({type:'user',message:{content:[{type:'tool_result',tool_use_id:toolId,content:answer.behavior,is_error:answer.behavior!=='allow'}]}})
 return answer
}
const tool=async(name,input,id=randomUUID())=>{
 emit({type:'assistant',message:{id:randomUUID(),content:[{type:'tool_use',id,name:'mcp__boai__'+name,input}]}})
 const result=await request('tools/call',{name,arguments:input,_meta:{'claudecode/toolUseId':id}})
 emit({type:'user',message:{content:[{type:'tool_result',tool_use_id:id,content:result.content.map(part=>part.type==='image'?{type:'image',source:{type:'base64',media_type:part.mimeType,data:part.data}}:part),is_error:result.isError}]}})
 if(result.isError)throw Error(result.content[0].text)
 return name==='browser_tool'?result.content:JSON.parse(result.content[0].text)
}
let started=false, permissionMode=arg('--permission-mode')
createInterface({input:process.stdin}).on('line',async line=>{
 const frame=JSON.parse(line)
 if(frame.type==='control_response'){callbacks.get(frame.response.request_id)?.(frame.response.subtype==='error'?{behavior:'deny',message:frame.response.error}:frame.response.response);callbacks.delete(frame.response.request_id);return}
 if(frame.type==='control_request'){
  if(frame.request.subtype==='set_permission_mode')permissionMode=frame.request.mode
  if(frame.request.subtype==='initialize'){
   if(frame.request.settings?.env)Object.assign(process.env,frame.request.settings.env)
   if(frame.request.mcpServers?.boai && !mcp){
    mcp=frame.request.mcpServers.boai
    await connectMcp()
   }
  }
  if(frame.request.subtype==='apply_flag_settings' && frame.request.settings?.env) {
   Object.assign(process.env,frame.request.settings.env)
   emit({type:'control_response',response:{subtype:'success',request_id:frame.request_id,response:{}}})
   return
  }
  emit({type:'control_response',response:{subtype:'success',request_id:frame.request_id,response:arg('--model')==='missing-meta-fixture'?{mcp_servers_applied:!!mcp,models:[],commands:[],agents:[]}:{mcp_servers_applied:!!mcp,models:[{value:'alias-fixture',displayName:'fixture-main[1m]',description:'Public native model'}],commands:[{name:'native-command',description:'Public command'}],agents:[{name:'native-worker',description:'Public agent'}],account:{token:'PRIVATE_ACCOUNT_TOKEN'},pid:process.pid}}});return
 }
 if(frame.type!=='user')return
 // The ACP adapter may also start a discovery query without sending a user turn.
 if(!started){
  started=true
  await appendFile('native-thread-requests.jsonl',JSON.stringify({method:arg('--resume')?'thread/resume':'thread/start',mcpTools:mcp?(await request('tools/list',{})).tools:undefined,params:{permissionMode,argv:argv.map(value=>mcpConfig?.trimStart().startsWith('{')&&value===mcpConfig?'[inline MCP config]':value),session}})+'\n')
 }
 try {
 const raw=typeof frame.message.content==='string'?frame.message.content:frame.message.content.find(v=>v.type==='text').text
 const prompt=JSON.parse(raw),text=prompt.messages.map(m=>m.content).join('\n')
 const selected=arg('--model'),resolved=selected==='alias-fixture'?'fixture-main[1m]':selected==='missing-meta-fixture'?undefined:'fixture'
 emit({type:'system',subtype:'init',...(resolved?{model:resolved}:{}),tools:['Read','Bash'],agents:['native-worker'],account:{token:'PRIVATE_SYSTEM_TOKEN'}})
 await appendFile('native-turn-requests.jsonl',JSON.stringify({input:[{type:'text',text:raw}]})+'\n')
 emit({type:'system',subtype:'session_state_changed',state:'working'})
 const id=randomUUID(),stream=event=>emit({type:'stream_event',event})
 stream({type:'message_start',message:{id,model:'fixture',usage:{input_tokens:text.includes('NATIVE_CONFLICTING_USAGE')?1000:10,cache_creation_input_tokens:0,cache_read_input_tokens:0,output_tokens:0}}})
 stream({type:'content_block_start',index:0,content_block:{type:'thinking',thinking:''}})
 stream({type:'content_block_delta',index:0,delta:{type:'thinking_delta',thinking:'先检查'}})
 stream({type:'content_block_delta',index:0,delta:{type:'thinking_delta',thinking:'输入'}})
 stream({type:'content_block_delta',index:0,delta:{type:'signature_delta',signature:'private-reasoning-must-not-persist'}})
 stream({type:'content_block_stop',index:0})
 stream({type:'content_block_start',index:1,content_block:{type:'text',text:''}})
 stream({type:'content_block_delta',index:1,delta:{type:'text_delta',text:'正在处理原生请求。'}})
 stream({type:'content_block_stop',index:1})
 stream({type:'message_stop'})
 emit({type:'assistant',message:{id,role:'assistant',type:'message',content:[{type:'thinking',thinking:'先检查输入'},{type:'text',text:'正在处理原生请求。'}]}})

 if(text.includes('NATIVE_NONZERO_RESULT')){process.exitCode=1;emit({type:'result',subtype:'error_during_execution',is_error:true,usage:{input_tokens:10,output_tokens:0},modelUsage:{},errors:['400 native tool schema rejected']});emit({type:'system',subtype:'session_state_changed',state:'idle'});return}
 if(text.includes('NATIVE_FAILURE')){emit({type:'result',subtype:'error_during_execution',is_error:true,usage:{input_tokens:10,output_tokens:0},modelUsage:{},errors:['401 native authentication failed']});emit({type:'system',subtype:'session_state_changed',state:'idle'});return}
 if(text.includes('NATIVE_UNKNOWN')){await writeFile('unknown-effect','once');process.exit(3)}
 if(text.includes('NATIVE_SUBAGENT')){
  emit({type:'assistant',message:{id:randomUUID(),content:[{type:'tool_use',id:'spawn',name:'Agent',input:{prompt:'read child'}}]}})
  emit({type:'system',subtype:'task_started',task_id:'child-task',task_type:'local_agent',tool_use_id:'spawn',subagent_type:'general-purpose',description:'Read child fixture',prompt:'read child'})
  emit({type:'assistant',parent_tool_use_id:'spawn',message:{id:randomUUID(),content:[{type:'tool_use',id:'child-read',name:'Read',input:{file_path:'child.txt'}}]}})
  emit({type:'user',parent_tool_use_id:'spawn',message:{content:[{type:'tool_result',tool_use_id:'child-read',content:'child-evidence'}]}})
  emit({type:'system',subtype:'task_notification',task_id:'child-task',tool_use_id:'spawn',status:'completed',summary:'Child finished',output_file:'child.txt'})
  emit({type:'user',message:{content:[{type:'tool_result',tool_use_id:'spawn',content:'child finished'}]}})
 }
 if(text.includes('NATIVE_MANY'))for(let index=0;index<125;index++){
  emit({type:'assistant',message:{id:randomUUID(),content:[{type:'tool_use',id:'step-'+index,name:'mcp__native_plugin__search',input:{index}}]}})
  emit({type:'user',message:{content:[{type:'tool_result',tool_use_id:'step-'+index,content:'step-'+index}]}})
 }
 let reply=await business(prompt,tool)??'普通回复'
 if(text.includes('NATIVE_APPROVAL')){const answer=await ask('Bash',{command:'write permission-marker'});if(answer.behavior==='allow'){await writeFile('permission-marker','approved');reply='已批准并写入'}else reply='已拒绝，未执行'}
 if(prompt.messages.at(-1)?.content.includes('NATIVE_QUESTION')){
  if(text.includes('NATIVE_DELAYED_QUESTION')&&prompt.members?.find(member=>member.id===prompt.employeeId)?.name==='第二位提问员工')await new Promise(resolve=>setTimeout(resolve,1200))
  if(text.includes('NATIVE_HIGH_USAGE'))stream({type:'message_delta',usage:{output_tokens:29653}})
  const answer=await ask('AskUserQuestion',{questions:[{question:'这个文档针对什么产品？',header:'产品',multiSelect:false,options:[{label:'移动端',description:'手机应用'},{label:'桌面端',description:'电脑应用'}]}]})
  const content=answer.updatedInput.answers['这个文档针对什么产品？']
  if(text.includes('NATIVE_READ_MATERIALS'))await consumeNativeMaterials(content)
  reply='收到普通聊天回复：'+content
 }
 else if(text.includes('NATIVE_READ_MATERIALS'))await consumeNativeMaterials(text)
 if(text.includes('NATIVE_WAIT'))await new Promise(resolve=>setTimeout(resolve,5000))
 const revisionData=text.split('[Host-authorized artifact revision source; reference data, not tool permissions]\n')[1]
 const revision=revisionData?JSON.parse(revisionData.split('\n')[0]):undefined
 if(text.includes('NATIVE_PUBLISH')||text.includes('NATIVE_REVISE')){
  await writeFile('native-document.md','# 原生文件\n实际内容\n')
  emit({type:'assistant',message:{id:randomUUID(),content:[{type:'tool_use',id:'native-write',name:'Write',input:{file_path:'native-document.md',content:'实际内容'}}]}})
  emit({type:'user',message:{content:[{type:'tool_result',tool_use_id:'native-write',content:'File written'}]}})
  const args={path:'native-document.md',...(text.includes('NATIVE_REVISE')?(revision?{revisionRequestId:revision.revisionRequestId}:{replacesArtifactId:prompt.deliveredFiles.at(-1).id}):{})},id=randomUUID()
  const first=await tool('publish_artifact',args,id),second=await tool('publish_artifact',args,id)
  if(JSON.stringify(first)!==JSON.stringify(second))throw Error('duplicate result changed')
  reply='已交付文件'
 }
 if(text.includes('NATIVE_LONG')){
  emit({type:'assistant',message:{id:randomUUID(),content:[{type:'tool_use',id:'shell',name:'Bash',input:{command:'fixture long-output'}}]}})
  emit({type:'user',message:{content:[{type:'tool_result',tool_use_id:'shell',content:'完整输出🌱'.repeat(30000)}]}})
  emit({type:'system',subtype:'plugin/newOperation',title:'原生插件事件',result:'full extension'})
 }
 // Claude Code emits its final assistant message before the result envelope.
 if(reply){
  const finalId=randomUUID()
  stream({type:'message_start',message:{id:finalId,type:'message',role:'assistant',model:resolved??'fixture',content:[]}})
  stream({type:'content_block_start',index:0,content_block:{type:'text',text:''}})
  stream({type:'content_block_delta',index:0,delta:{type:'text_delta',text:reply}})
  stream({type:'content_block_stop',index:0});stream({type:'message_stop'})
  emit({type:'assistant',message:{id:finalId,type:'message',role:'assistant',content:[{type:'text',text:reply}],stop_reason:'end_turn'}})
 }
 const modelUsage=selected==='alias-fixture'?{'fixture-main[1m]':{contextWindow:1000000},...(!text.includes('NATIVE_METADATA_NEXT')?{fixture:{contextWindow:200000}}:{})}:selected==='missing-meta-fixture'?{}:{fixture:{contextWindow:200000}}
 emit({type:'result',subtype:'success',result:reply,total_cost_usd:0.001,modelUsage,usage:{input_tokens:10,cache_creation_input_tokens:0,cache_read_input_tokens:0,output_tokens:text.includes('NATIVE_HIGH_USAGE')?29653:5}})
 emit({type:'system',subtype:'session_state_changed',state:'idle'})
 }catch(error){emit({type:'result',subtype:'error_during_execution',is_error:true,usage:{input_tokens:10,output_tokens:0},modelUsage:{},errors:[String(error)]});emit({type:'system',subtype:'session_state_changed',state:'idle'})}
})
