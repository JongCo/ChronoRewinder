// Deterministic state-machine checks using synthetic OpenCode hook messages.
import { mkdir, writeFile } from 'node:fs/promises'
import { command, initial, project } from '../src/timeline.js'

const output = process.argv[2]
if (!output) throw Error('Pass output directory')
await mkdir(output, { recursive: true })
const results = []

function timeline(options = {}) {
  const state = initial()
  const messages = [{ id: 'user', role: 'user', content: [{ type: 'text', text: 'Task' }] }]
  const config = { budget: 6, perTurn: 3, ...options }
  let number = 0
  function step(name, input = {}, text = 'result') {
    const messageID = 'm' + ++number
    const id = 'c' + number
    if (name.startsWith('chrono_')) {
      text = command(state, name.slice(7), input, { messageID, id }, config)
    }
    messages.push({ id: messageID, role: 'assistant', content: [{ type: 'tool-call', name, id, input }] })
    messages.push({ role: 'tool', content: [{ type: 'tool-result', name, id, result: { type: 'text', value: text } }] })
    return text
  }
  const view = (kind = 'context') => project(state, messages, kind, 'receipt', true)
  const checkpoint = (purpose = 'investigate') => { step('chrono_checkpoint', { purpose }); view() }
  const rewind = (message = 'Verified finding') => { step('chrono_rewind', { message }); return view() }
  return { state, messages, step, view, checkpoint, rewind }
}
function check(name, expected, fn) {
  try {
    const observed = fn()
    results.push({ name, expected, observed, pass: JSON.stringify(observed) === JSON.stringify(expected) })
  } catch (error) {
    results.push({ name, expected, pass: false, error: String(error) })
  }
}
check('no checkpoint', 0, () => { const t = timeline(); t.rewind(); return t.state.cuts.length })
for (const requireRead of [false, true]) {
  for (const kind of ['none', 'related', 'unrelated', 'empty', 'error-text', 'reasoning']) {
    check('read policy ' + requireRead + ' ' + kind, requireRead && ['none', 'empty', 'reasoning'].includes(kind) ? 0 : 1, () => {
      const t = timeline({ requireRead })
      t.checkpoint()
      if (['related', 'unrelated', 'empty', 'error-text'].includes(kind)) {
        t.step('read', { path: kind }, kind === 'empty' ? ' ' : kind === 'error-text' ? 'File not found' : kind)
        t.view()
      }
      if (kind === 'reasoning') {
        t.messages.push({ id: 'reason', role: 'assistant', content: [{ type: 'text', text: 'Calculated from earlier data' }] })
        t.view()
      }
      t.rewind()
      return t.state.cuts.length
    })
  }
}
check('write barrier', 0, () => {
  const t = timeline(); t.checkpoint(); t.step('write'); t.view(); t.rewind(); return t.state.cuts.length
})
check('same message rejected', 1, () => {
  const t = timeline(); t.checkpoint(); t.step('read'); t.view(); t.rewind()
  t.checkpoint(); t.step('read'); t.view(); t.rewind(); return t.state.cuts.length
})
check('same evidence same purpose', 1, () => {
  const t = timeline(); t.checkpoint(); t.step('read'); t.view(); t.rewind('first')
  t.checkpoint(); t.step('read'); t.view(); t.rewind('second'); return t.state.cuts.length
})
check('new purpose same evidence', 2, () => {
  const t = timeline(); t.checkpoint(); t.step('read'); t.view(); t.rewind('first')
  t.checkpoint('different'); t.step('read'); t.view(); t.rewind('second'); return t.state.cuts.length
})
check('budget exhausted', 2, () => {
  const t = timeline({ budget: 2, perTurn: 10 })
  for (let i = 0; i < 4; i++) { t.checkpoint('purpose' + i); t.step('read', { path: 'f' + i }); t.view(); t.rewind('note' + i) }
  return t.state.cuts.length
})
check('preflight invalidated by intervening write', 0, () => {
  const t = timeline({ preflight: true, requireRead: true })
  t.checkpoint(); t.step('read'); t.view(); t.step('chrono_rewind'); t.view()
  t.step('write'); t.view(); t.step('chrono_send', { message: 'fact' }); t.view()
  return t.state.cuts.length
})
check('projection idempotent after 3 cuts', true, () => {
  const t = timeline({ perTurn: 6 })
  for (let i = 0; i < 3; i++) { t.checkpoint('p' + i); t.step('read', { path: 'f' + i }); t.view(); t.rewind('n' + i) }
  const a = t.view(); const b = project(structuredClone(t.state), t.messages, 'context', 'receipt', true)
  return JSON.stringify(a) === JSON.stringify(b) && t.state.cuts.length === 3
})
await writeFile(output + '/integrity.json', JSON.stringify(results, null, 2))
console.log(JSON.stringify({ passed: results.filter((r) => r.pass).length, total: results.length }))
