// CR-08: synthetic OpenCode hook boundaries, without model inference.
import { mkdir, writeFile } from 'node:fs/promises'
import { command, initial, project } from '../src/timeline.js'

const out = process.argv[2]
if (!out) throw Error('Pass output directory')
await mkdir(out, { recursive: true })
const results = []
function fixture() {
  const state = initial()
  const messages = [{ id: 'u', role: 'user', content: [{ type: 'text', text: 'Task' }] }]
  let n = 0
  const snapshots = []
  function step(name, input = {}, text = 'raw') {
    const id = 'c' + ++n, messageID = 'm' + n
    if (name.startsWith('chrono_')) {
      text = command(state, name.slice(7), input, { id, messageID }, { budget: 6, perTurn: 3, requireRead: true })
    }
    messages.push({ id: messageID, role: 'assistant', content: [{ type: 'tool-call', id, name, input }] })
    messages.push({ role: 'tool', content: [{ type: 'tool-result', id, name, result: { type: 'text', value: text } }] })
    return messageID
  }
  function view(kind = 'context', input = messages) {
    const projected = project(state, input, kind, 'receipt')
    snapshots.push({ kind, input: structuredClone(input), projected: structuredClone(projected), state: structuredClone(state) })
    return projected
  }
  function checkpoint(purpose = 'investigate') { const id = step('chrono_checkpoint', { purpose }); view(); return id }
  function read(value = 'RAW_SECRET') { step('read', { path: 'file.txt' }, value); view() }
  function rewind(message = 'FACT_ONE') { const id = step('chrono_rewind', { message }); return id }
  function summary(start, end) {
    return [{ id: 'summary', role: 'user', content: [{ type: 'text',
      text: '<conversation-checkpoint>\nThe following is a summary\n<recent-context>\n[Tool result]: [chrono:' + start +
        '] ok\nRAW_SECRET\n[Tool result]: [chrono:' + end + '] ok\nNEW_WORK\n</recent-context>\n</conversation-checkpoint>' }] }]
  }
  return { state, messages, snapshots, step, view, checkpoint, read, rewind, summary }
}
function check(name, test) {
  const t = fixture()
  try {
    const observed = test(t)
    results.push({ name, pass: Object.values(observed).every(Boolean), observed, snapshots: t.snapshots })
  } catch (error) {
    results.push({ name, pass: false, error: String(error), snapshots: t.snapshots })
  }
}
check('C1 rewind then compaction', t => {
  const a = t.checkpoint(); t.read(); const b = t.rewind(); t.view()
  const projected = t.view('compaction')
  const restored = t.view('context', t.summary(a, b))
  return { cut: t.state.cuts.length === 1, rawRemoved: !JSON.stringify(projected).includes('RAW_SECRET'),
    factRestored: JSON.stringify(restored).includes('FACT_ONE'), tailPreserved: JSON.stringify(restored).includes('NEW_WORK') }
})
check('C2 pending rewind at compaction', t => {
  const a = t.checkpoint(); t.read(); const b = t.rewind()
  const projected = t.view('compaction'), restored = t.view('context', t.summary(a, b))
  return { cut: t.state.cuts.length === 1, rawRemoved: !JSON.stringify(projected).includes('RAW_SECRET'),
    factRestored: JSON.stringify(restored).includes('FACT_ONE') }
})
check('C3 open checkpoint at compaction', t => {
  t.checkpoint(); t.read(); t.view('compaction')
  return { cancelled: !t.state.active, noCut: t.state.cuts.length === 0,
    originalReadKept: JSON.stringify(t.messages).includes('RAW_SECRET') }
})
check('C4 two cuts across summary restoration', t => {
  const a = t.checkpoint('one'); t.read(); const b = t.rewind(); t.view()
  const first = t.view('context', t.summary(a, b))
  t.checkpoint('two'); t.read('RAW_TWO'); t.rewind('FACT_TWO'); t.view()
  const restored = t.view('context', first)
  const text = JSON.stringify(restored)
  return { twoCuts: t.state.cuts.length === 2, firstPresent: text.includes('FACT_ONE'),
    secondPresent: text.includes('FACT_TWO'), noDuplicateFirst: text.split('FACT_ONE').length === 2 }
})
check('C5 recent tail filtering', t => {
  const a = t.checkpoint(); t.read(); const b = t.rewind(); t.view()
  const restored = JSON.stringify(t.view('context', t.summary(a, b)))
  return { noRaw: !restored.includes('RAW_SECRET'), fact: restored.includes('FACT_ONE'), tail: restored.includes('NEW_WORK') }
})
check('C6 rejected rewind then compaction', t => {
  t.checkpoint(); t.step('write', { path: 'file.txt' }, 'written'); t.view(); t.rewind('REJECTED_FACT'); t.view()
  const projected = JSON.stringify(t.view('compaction'))
  return { noCut: t.state.cuts.length === 0,
    noInjectedNote: !projected.includes('historical agent knowledge'),
    originalCallKept: projected.includes('REJECTED_FACT'), writeKept: projected.includes('written') }
})
await writeFile(out + '/boundaries.json', JSON.stringify(results, null, 2))
console.log(JSON.stringify(results.map(({ name, pass, observed, error }) => ({ name, pass, observed, error }))))
