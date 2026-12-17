// Real OpenCode hooks with scripted model responses. No remote inference.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fixture } from './host.js'

const out = process.argv[2]
if (!out) throw Error('Pass output directory')
await mkdir(out, { recursive: true })
for (const scenario of ['open', 'pending']) {
  let turn = 0
  const lab = await fixture((body, res) => {
    const summary = !body.tools?.length
    const plan = [
      ['chrono_checkpoint', { purpose: 'investigate' }],
      ['read', { path: 'alpha.txt' }],
      ['chrono_rewind', { message: 'Verified JOB-739 in alpha.txt. Continue with beta.txt.' }],
    ]
    let action
    let high = false
    if (!summary) {
      if (turn === 0) action = plan[0]
      else if (turn === 1) { action = plan[1]; high = scenario === 'open' }
      else if (turn === 2) { action = plan[2]; high = scenario === 'pending' }
      turn++
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    function emit(delta, finish_reason = null, usage) {
      res.write('data: ' + JSON.stringify({ id: 'mock', object: 'chat.completion.chunk',
        created: 1, model: 'probe', choices: [{ index: 0, delta, finish_reason }], usage }) + '\n\n')
    }
    if (summary) emit({ role: 'assistant', content: '## Objective\nContinue audit.' })
    else if (action) emit({ role: 'assistant', tool_calls: [{ index: 0, id: 'call' + turn,
      type: 'function', function: { name: action[0], arguments: JSON.stringify(action[1]) } }] })
    else emit({ role: 'assistant', content: 'DONE' })
    emit({}, action ? 'tool_calls' : 'stop', { prompt_tokens: high ? 83000 : 2200, completion_tokens: 30 })
    res.end('data: [DONE]\n\n')
  }, { restricted: true, requireRead: true, delivery: 'receipt',
    compaction: { keep: { tokens: 0 }, background: false } })
  try {
    const { requests, rows, events } = await lab.run('Investigate alpha, then continue.')
    const observed = { scenario, rows, requests, events }
    await writeFile(out + '/' + scenario + '.json', JSON.stringify(observed))
    assert.ok(rows.some((r) => r.kind === 'compaction'))
    if (scenario === 'open') {
      assert.equal(Math.max(...rows.map((r) => r.rewinds)), 0)
      assert.ok(rows.some((r) => r.blocked > 0))
    } else {
      assert.equal(Math.max(...rows.map((r) => r.rewinds)), 1)
    }
    console.log(scenario + ' compaction passed')
  } finally { await lab.close() }
}
