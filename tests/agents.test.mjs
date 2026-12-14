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
  } finally {
    h.cleanup()
  }
})
