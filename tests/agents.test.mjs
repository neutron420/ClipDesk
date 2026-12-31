import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMainHarness } from './helpers.mjs'

test('Agent session parser handles Antigravity tags, Codex/Claude transcripts, diffs, malformed rows, and action cap', async () => {
  const h = createMainHarness()
  try {
    const parser = await h.load('main/agentSessions.ts')

    // 1. Antigravity <USER_REQUEST> + <ADDITIONAL_METADATA> cleanup
    const ag = parser.newSession('antigravity', 'conv-1', 1000)
    parser.appendLines(ag, [
      JSON.stringify({
        type: 'USER_INPUT',
        step_index: 1,
        content: [
          {
            type: 'text',
            text: '<USER_REQUEST>\nFix notification bell spacing\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\n{"cwd":"C:\\\\repo"}\n</ADDITIONAL_METADATA>',
          },
        ],
      }),
      '{malformed-json-line',
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        input_tokens: 400,
        cache_read_tokens: 100,
        output_tokens: 50,
        tool_calls: [{ name: 'replace_file_content', args: { TargetFile: 'C:\\repo\\renderer\\Home.tsx', Cwd: 'C:\\clipdesk' } }],
      }),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        status: 'DONE',
        source: 'MODEL',
        content: 'Adjusted the notch bell alignment.',
      }),
    ], 2000)

    assert.equal(ag.prompt, 'Fix notification bell spacing')
    assert.equal(ag.prompt.includes('<USER_REQUEST>'), false)
    assert.equal(ag.tokens, 550)
    assert.equal(ag.project, 'clipdesk')
    assert.equal(ag.actions[0].verb, 'Edit')
    assert.equal(ag.actions[0].target, 'renderer/Home.tsx')
    assert.equal(ag.status, 'completed')
    assert.equal(ag.answer, 'Adjusted the notch bell alignment.')

    // 2. Codex transcript parsing + action cap at 80 steps
    const codex = parser.newSession('codex', 'codex-1', 1000)
    const manyToolCalls = Array.from({ length: 90 }, (_, i) =>
      JSON.stringify({
        type: 'response_item',
        payload: { type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd: `step-${i}` }) },
      }),
    )
    parser.appendLines(codex, [
      JSON.stringify({ type: 'session_meta', payload: { cwd: 'C:\\projects\\app' } }),
      JSON.stringify({ type: 'event_msg', payload: { type: 'user_message', message: 'Files...\n## My request:\nBuild tests' } }),
      ...manyToolCalls,
      JSON.stringify({ type: 'event_msg', payload: { type: 'task_complete', last_agent_message: 'All tests written.' } }),
    ], 3000)

    assert.equal(codex.prompt, 'Build tests')
    assert.equal(codex.actions.length, 80, 'Actions array should be capped at 80 entries')
    assert.equal(codex.actions[79].target, 'step-89')
    assert.equal(codex.status, 'completed')
    assert.equal(codex.answer, 'All tests written.')

    // 3. Claude transcript usage, diffs, and plan step count
    const claude = parser.newSession('claude', 'claude-1', 1000)
    parser.appendLines(claude, [
      JSON.stringify({ type: 'user', cwd: 'C:\\work\\clipdesk', message: { content: 'Add suite' } }),
      JSON.stringify({
        type: 'assistant',
        message: {
          usage: { input_tokens: 200, cache_read_input_tokens: 50, cache_creation_input_tokens: 25, output_tokens: 100 },
          content: [{ type: 'tool_use', name: 'TodoWrite', input: { todos: [{ status: 'completed' }, { status: 'completed' }, { status: 'in_progress' }] } }],
          stop_reason: 'end_turn',
        },
      }),
    ], 4000)

    assert.equal(claude.tokens, 375)
    assert.equal(claude.plan, '3/3')
    assert.equal(claude.status, 'completed')
    assert.equal(claude.project, 'clipdesk')

    // 4. Codex intermediate commentary captured without completing turn
    const codexLive = parser.newSession('codex', 'codex-2', 1000)
    parser.appendLines(codexLive, [
      JSON.stringify({ type: 'event_msg', payload: { type: 'task_started', turn_id: 'T2' } }),
      JSON.stringify({ type: 'event_msg', payload: { type: 'user_message', message: 'Check status' } }),
      JSON.stringify({ type: 'event_msg', payload: { type: 'item_completed', item: { type: 'AgentMessage', phase: 'commentary', content: [{ type: 'output_text', text: 'Inspecting hooks config first.' }] } } }),
    ], 5000)
    assert.equal(codexLive.status, 'working')
    assert.equal(codexLive.commentary, 'Inspecting hooks config first.')
    assert.equal(codexLive.turns?.length, 2)

    // 5. Grok Build transcript + signals/summary metadata
    const grok = parser.newSession('grok', 'grok-1', 1000)
    parser.appendLines(grok, [
      JSON.stringify({ _meta: 'grok-summary', cwd: 'C:\\proj\\grok-app' }),
      JSON.stringify({ type: 'user_message', prompt: 'Refactor router' }),
      JSON.stringify({ update: { sessionUpdate: 'tool_call', tool_name: 'edit', rawInput: { path: 'src/router.ts' } } }),
      JSON.stringify({ update: { sessionUpdate: 'agent_message', text: 'Router updated cleanly.' }, status: 'completed' }),
      JSON.stringify({ _meta: 'grok-signals', total_tokens: 910, lines_added: 8, lines_removed: 2 }),
    ], 6000)
    assert.equal(grok.label, 'Grok Build')
    assert.equal(grok.project, 'grok-app')
    assert.equal(grok.tokens, 910)
    assert.equal(grok.added, 8)
    assert.equal(grok.removed, 2)
    assert.equal(grok.actions[0].verb, 'Edit')
    assert.equal(grok.actions[0].target, 'src/router.ts')
    assert.equal(grok.status, 'completed')
    assert.equal(grok.answer, 'Router updated cleanly.')

    // 6. Devin CLI meta.json + log.jsonl parsing
    const devin = parser.newSession('devin', 'devin-1', 1000)
    parser.appendLines(devin, [
      JSON.stringify({ _meta: 'devin-meta', working_directory: 'C:\\work\\devin-repo' }),
      JSON.stringify({ role: 'user', content: 'Run migration' }),
      JSON.stringify({ tool_call_state: { tool_name: 'bash', tool_input: { command: 'npm run migrate' } } }),
      JSON.stringify({ role: 'assistant', content: 'Migration passed.', final: true }),
    ], 7000)
    assert.equal(devin.label, 'Devin')
    assert.equal(devin.project, 'devin-repo')
    assert.equal(devin.actions[0].verb, 'Run')
    assert.equal(devin.actions[0].target, 'npm run migrate')
    assert.equal(devin.status, 'completed')
    assert.equal(devin.answer, 'Migration passed.')

    // 7. Windows process targets include Antigravity IDE and host terminals
    const activity = await h.load('main/ipc/agentActivity.ts')
    const agTargets = activity.agentWindowTargets('antigravity')
    assert.equal(agTargets.ownProcesses.includes('Antigravity IDE'), true)
    assert.equal(agTargets.hostProcesses.includes('WindowsTerminal'), true)

    // 8. agy resume passes prompt via --print= while other CLIs keep stdin, and hook paths stay unquoted when possible
    const agyCmd = activity.resumeCliArgs('antigravity', 'conv-1', 'continue work')
    assert.deepEqual(agyCmd, { args: ['--conversation', 'conv-1', '--disable-slash-commands', '--print=continue work'] })
    const claudeCmd = activity.resumeCliArgs('claude', 'c-1', 'run tests')
    assert.deepEqual(claudeCmd, { args: ['--resume', 'c-1', '-p'], stdin: 'run tests' })
    const bridge = await h.load('main/agentBridge.ts')
    assert.equal(bridge.hookExecutableArg('C:/Clipdesk/ClipdeskAgentHook.exe'), 'C:/Clipdesk/ClipdeskAgentHook.exe')
    assert.equal(bridge.pickCliAncestor('antigravity', '100:cmd.exe,17596:agy.exe,25720:pwsh.exe'), 17596)
    assert.deepEqual(bridge.pickCliAncestors('claude', '200:cmd.exe,300:claude.exe,400:node.exe'), [300, 400])
    assert.equal(bridge.pickCliAncestor('claude', '200:cmd.exe,300:node.exe'), 300)
    assert.equal(bridge.pickCliAncestor('antigravity', '500:Antigravity IDE.exe'), undefined)
    assert.equal(activity.isInteractiveCliProcess('codex.exe', '"C:\\Codex\\codex.exe" resume --last'), 'codex')
    assert.equal(activity.isInteractiveCliProcess('codex.exe', '"\\\\?\\C:\\.codex\\codex.exe" app-server --listen unix:// --managed-daemon'), undefined)
    assert.equal(activity.isInteractiveCliProcess('codex.exe', '"\\\\?\\C:\\.codex\\codex.exe" app-server daemon pid-update-loop'), undefined)
    assert.equal(activity.isInteractiveCliProcess('agy.exe', '"C:\\bin\\agy.exe" --hub --app_data_dir=antigravity'), undefined)
  } finally {
    h.cleanup()
  }
})
