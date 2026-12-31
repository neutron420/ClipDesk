// Run with Node 22.20+ after building the native helper. No agent accounts or live configs.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { test } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'clipdesk-agents-'))
const handlers = new Map()
const settings = { askAgents: false }
process.env.CODEX_HOME = path.join(root, '.codex')
process.env.CLAUDE_CONFIG_DIR = path.join(root, '.claude')
globalThis.agentTest = { root, handlers, settings }
const mocks = {
  electron: 'export const app={getPath:()=>globalThis.agentTest.root,getAppPath:()=>process.cwd()}, BrowserWindow={getAllWindows:()=>[]}, ipcMain={handle:(key,fn)=>globalThis.agentTest.handlers.set(key,fn)}, dialog={showMessageBox:async()=>({response:1})}, clipboard={writeText:()=>{}}',
  os: 'export default {homedir:()=>globalThis.agentTest.root}',
  '../store': 'export const readStore=()=>globalThis.agentTest',
  './media': 'export const USER32=""',
}
const hook = registerHooks({ resolve(id, ctx, next) {
  if (Object.hasOwn(mocks, id)) return { shortCircuit:true, url:'data:text/javascript,' + encodeURIComponent(mocks[id]) }
  return next(id.startsWith('../agent') ? id + '.ts' : id, ctx)
} })
const app = await import('../main/ipc/agentActivity.ts')
const bridge = await import('../main/agentBridge.ts')
hook.deregister()
const call = (key, ...args) => handlers.get('agent:' + key)(null, ...args)
const get = id => call('get').sessions.find(s => s.id === id)
async function until(fn) {
  for (let i = 0; i < 140; i++) {
    const value = fn()
    if (value) return value
    await sleep(50)
  }
  throw Error('No result: ' + fn)
}
const write = (file, ...rows) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.appendFileSync(file, rows.map(row => JSON.stringify(row)).join('\n') + '\n')
}
const codex = randomUUID()
const claude = randomUUID()
const ag = randomUUID()
const grok = randomUUID()
const devin = randomUUID()
const codexFile = path.join(root,'.codex','sessions','2026','01','01','rollout-2026-' + codex + '.jsonl')
const claudeFile = path.join(root,'.claude','projects','example',claude + '.jsonl')
const agFile = path.join(root,'.gemini','antigravity-cli','brain',ag,'.system_generated','logs','transcript.jsonl')
const grokFile = path.join(root,'.grok','sessions','repo',grok,'updates.jsonl')
const devinFile = path.join(root,'.devin','cli','sessions',devin,'log.jsonl')
const c = 'codex:' + codex
const a = 'antigravity:' + ag
const cl = 'claude:' + claude
const g = 'grok:' + grok
const d = 'devin:' + devin

test('Simultaneous sessions, incremental transcripts and local hook round trips', async t => {
  t.after(() => {
    app.stopAgentActivityIpc()
    fs.rmSync(root, { recursive:true, force:true })
  })
  write(codexFile,
    {type:'event_msg',payload:{type:'task_started',turn_id:'T'}},
    {type:'event_msg',payload:{type:'item_completed',item:{type:'UserMessage',content:[{type:'text',text:'# Files mentioned by the user:\nfile.ts\n## My request:\nEdit file'}]}}},
    {type:'response_item',payload:{type:'function_call',name:'update_plan',arguments:'{"plan":[{"status":"completed"},{"status":"in_progress"}]}'}},
    {type:'event_msg',payload:{type:'token_count',info:{model_context_window:50000,last_token_usage:{total_tokens:1245}}}},
    {type:'event_msg',payload:{type:'item_completed',item:{type:'FileChange',status:'completed',changes:{'file.ts':{unified_diff:'@@\n-old\n+new\n+next'}}}}})
  write(claudeFile,{type:'user',message:{content:'Update widget'}},
    {type:'assistant',message:{content:[{type:'tool_use',name:'Bash',input:{command:'npm test'}}]}},
    {type:'user',toolUseResult:{structuredPatch:[{lines:['+a','-b']}]}})
  write(agFile,{type:'USER_INPUT',content:'Check files'}, {type:'PLANNER_RESPONSE',tool_calls:[{name:'view_file',args:{AbsolutePath:'file.ts'}}]})
  write(grokFile,{type:'user_message',prompt:'Check auth'},{update:{sessionUpdate:'tool_call',tool_name:'edit',rawInput:{path:'auth.ts'}}})
  write(devinFile,{role:'user',content:'Fix lint'},{tool_call_state:{tool_name:'bash',tool_input:{command:'npm run lint'}}})
  app.registerAgentActivityIpc()
  await until(() => call('get').sessions.length === 5)
  assert.equal(get(c).plan,'2/2')
  assert.equal(get(c).prompt,'Edit file')
  assert.equal(get(c).tokens,1245)
  assert.equal(get(c).added,2)
  assert.equal(get(c).removed,1)
  assert.equal(get(cl).actions[0].target,'npm test')
  assert.equal(get(cl).added,1)
  assert.equal(get(a).actions[0].target,'file.ts')
  assert.equal(get(g).actions[0].target,'auth.ts')
  assert.equal(get(d).actions[0].target,'npm run lint')
  if (process.platform === 'win32') {
    const config = path.join(root,'.claude','settings.json')
    write(config,{theme:'dark',hooks:{Stop:[{hooks:[{command:'other'}]}]}})
    for (const kind of bridge.agents) {
      call('configure',kind,true)
      call('configure',kind,true)
      assert.equal(bridge.installed(kind),true)
    }
    assert.equal(JSON.parse(fs.readFileSync(config)).hooks.Stop.length,2)
    const cli = (kind, sid, event, data={}) => new Promise((resolve,reject) => {
      const pipe = 'clipdesk-agents-' + fs.readFileSync(path.join(root,'agent-channel'),'utf8')
      const p = execFile(path.join(root,'ClipdeskAgentHook.exe'),[pipe,kind],{windowsHide:true,timeout:12000},(err,out) => {
        if(err) reject(err)
        else resolve(out.trim() ? JSON.parse(out) : null)
      })
      p.stdin.end(JSON.stringify({cwd:root,...(kind === 'antigravity'?{hookEventName:event,conversationId:sid}:{hook_event_name:event,session_id:sid}),...data}))
    })
    const request = { tool_name:'Bash',tool_input:{command:'npm test'} }
    assert.equal(await cli('codex',codex,'PermissionRequest',request),null)
    settings.askAgents = true
    for (const choice of ['allow','deny','defer']) {
      const result = cli('codex',codex,'PermissionRequest',request)
      const q = await until(()=>get(c).question)
      assert.equal(q.rule,undefined)
      await call('decide',q.id,choice)
      const value = await result
      if (choice === 'defer') assert.equal(value,null)
      else assert.equal(value.hookSpecificOutput.decision.behavior,choice)
      await assert.rejects(call('decide',q.id,'allow'))
    }
    const rule = {type:'addRules',destination:'localSettings',behavior:'allow',rules:[{toolName:'Bash',ruleContent:'npm test'}]}
    const decision = cli('claude',claude,'PermissionRequest',{...request,permission_suggestions:[rule]})
    const q = await until(()=>get(cl).question)
    await call('decide',q.id,'always')
    assert.deepEqual((await decision).hookSpecificOutput.decision.updatedPermissions,[rule])
    assert.equal(await cli('claude',claude,'PermissionRequest',{tool_name:'AskUserQuestion'}),null)
    const timeout = cli('codex',codex,'PermissionRequest',request)
    const waiting = await until(()=>get(c).question)
    bridge.questions.get(waiting.id).question.expires = Date.now() - 1
    await assert.rejects(call('decide',waiting.id,'allow'))
    settings.askAgents=false
    assert.equal(await timeout,null)
    settings.askAgents=true
    await cli('antigravity',ag,'SessionStart')
    await cli('grok',grok,'SessionStart')
    call('action',a,'send','Do not deliver',get(a).startedAt)
    call('action',a,'cancel')
    assert.equal(await cli('antigravity',ag,'Stop'),null)
    for (const id of [c,cl,a,g]) call('action',id,'send','Continue ' + id,get(id).startedAt)
    assert.deepEqual(await cli('codex',codex,'Stop',{turn_id:'T'}),{decision:'block',reason:'Continue ' + c})
    assert.equal((await cli('claude',claude,'PostToolUse')).hookSpecificOutput.additionalContext,'Continue ' + cl)
    assert.deepEqual(await cli('antigravity',ag,'Stop'),{decision:'continue',reason:'Continue ' + a})
    assert.equal((await cli('grok',grok,'PostToolUse')).hookSpecificOutput.additionalContext,'Continue ' + g)
    const grokPerm = cli('grok',grok,'PreToolUse',{tool_name:'Bash',tool_input:{command:'npm test'}})
    const gq = await until(()=>get(g).question)
    await call('decide',gq.id,'allow')
    assert.equal((await grokPerm).hookSpecificOutput.permissionDecision,'allow')
    assert.equal(await cli('antigravity',ag,'Stop'),null)
    for (const kind of bridge.agents) call('configure',kind,false)
    assert.deepEqual(JSON.parse(fs.readFileSync(config)),{theme:'dark',hooks:{Stop:[{hooks:[{command:'other'}]}]}})
  }
  fs.appendFileSync(codexFile,'{partial\n')
  write(codexFile,{type:'event_msg',payload:{type:'task_complete',last_agent_message:'Finished'}})
  write(claudeFile,{type:'assistant',message:{content:[{type:'text',text:'Updated'}],stop_reason:'end_turn'}})
  write(agFile,{type:'PLANNER_RESPONSE',status:'DONE',source:'MODEL',content:'Checked'})
  write(grokFile,{update:{sessionUpdate:'agent_message',text:'Grok done'},status:'completed'})
  write(devinFile,{role:'assistant',content:'Devin done',final:true})
  await until(()=>call('get').sessions.every(s=>s.status==='completed'))
  assert.equal(get(c).answer,'Finished')
  assert.equal(get(cl).answer,'Updated')
  assert.equal(get(a).answer,'Checked')
  assert.equal(get(g).answer,'Grok done')
  assert.equal(get(d).answer,'Devin done')
  settings.showAgentActivity=false
  await until(()=>!call('get').sessions.length)
})
