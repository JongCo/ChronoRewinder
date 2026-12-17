import assert from 'node:assert/strict'
import { fixture } from './host.js'
import { codeTask } from './research-tasks.js'

const task = codeTask(71, 'feature')
const source = "import { factor } from './rates.js';\nimport { offset } from './policy.js';\n" +
  'export const calculate = x => x < 0 ? 0 : x * factor + offset;'
const actions = [
  ['write', { path: 'solution.js', content: source }],
  ['run_checks', {}],
]
const lab = await fixture((_body, res, i) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' })
  const delta = actions[i]
    ? { role: 'assistant', tool_calls: [{ index: 0, id: 'c' + i, type: 'function',
      function: { name: actions[i][0], arguments: JSON.stringify(actions[i][1]) } }] }
    : { role: 'assistant', content: 'DONE' }
  res.write('data: ' + JSON.stringify({ id: 'mock', object: 'chat.completion.chunk', created: 1,
    model: 'probe', choices: [{ index: 0, delta, finish_reason: actions[i] ? 'tool_calls' : 'stop' }] }) + '\n\n')
  res.end('data: [DONE]\n\n')
}, { plugin: false, restricted: true, customFiles: task.files, writableFiles: ['solution.js'],
  checkTask: { codeKind: task.codeKind, factor: task.factor, offset: task.offset }, compaction: { background: false } })
try {
  const { requests } = await lab.run('Write solution.js, then run_checks.')
  const last = JSON.stringify(requests.at(-1).messages)
  assert.match(last, /Exit 0/)
  assert.match(last, /public negative case/)
  console.log('isolated public checks passed')
} finally { await lab.close() }
