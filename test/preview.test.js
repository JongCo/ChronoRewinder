import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import plugin from '../index.js'
import { apply, initial, extract, wrap, outcomeOf, LIMITS, STATUS } from '../src/preview.js'

// ---------------------------------------------------------------------------
// Pure preview state machine (src/preview.js): scenarios 1-5 and the UI side
// of 6-7. These exercise the exact event shapes the TUI subscribes to.
// ---------------------------------------------------------------------------

const started = (id, name = 'chrono_rewind', sessionID = 's1') => ({
  type: 'session.tool.input.started',
  data: { sessionID, assistantMessageID: 'm', id, name },
})
const delta = (id, fragment) => ({
  type: 'session.tool.input.delta',
  data: { sessionID: 's1', assistantMessageID: 'm', id, delta: fragment },
})
const ended = (id, text) => ({
  type: 'session.tool.input.ended',
  data: { sessionID: 's1', assistantMessageID: 'm', id, text },
})
const success = (id, content) => ({
  type: 'session.tool.success',
  data: { sessionID: 's1', assistantMessageID: 'm', id, content: [{ type: 'text', text: content }] },
})
const failed = (id) => ({
  type: 'session.tool.failed',
  data: { sessionID: 's1', assistantMessageID: 'm', id, error: { type: 'x', message: 'y' } },
})
const confirmed = (toolCallID, number) => ({
  type: 'rpc.chrono-rewinder.confirmed',
  data: { sessionID: 's1', toolCallID, number },
})

test('live streaming: note text accumulates from native input deltas without animation', () => {
  let state = apply(started('c1'), initial())
  assert.equal(state.calls.c1.status, STATUS.drafting)
  assert.equal(state.calls.c1.text, '')
  // Fragments arrive mid-token; the lenient scan shows only what is complete.
  for (const fragment of ['{"mes', 'sage": "Hel', 'lo wor', 'ld", "o']) {
    state = apply(delta('c1', fragment), state)
    assert.equal(state.calls.c1.status, STATUS.drafting)
  }
  assert.equal(state.calls.c1.text, 'Hello world')
  // Escapes decode as they stream; an unfinished escape is never guessed.
  state = apply(started('c2'), initial())
  state = apply(delta('c2', '{"message": "a\\nb\\'), state)
  assert.equal(state.calls.c2.text, 'a\nb')
  // A key without its opening quote yet yields nothing, not garbage.
  assert.equal(extract('{"message', 'message'), null)
  assert.equal(extract('{"purpose": "x"}', 'purpose'), 'x')
  // Unknown events and missing fields never throw and never mutate.
  const before = JSON.stringify(state)
  assert.equal(apply({ type: 'session.idle', data: {} }, state), state)
  assert.equal(apply(delta('ghost', 'x'), state), state)
  assert.equal(JSON.stringify(state), before)
})

test('completion preserves the full note, parses authoritatively and stays Ready', () => {
  let state = apply(started('c1'), initial())
  state = apply(delta('c1', '{"message": "partial '), state)
  const note = 'line1\nline2 "quoted" ✓'
  state = apply(ended('c1', JSON.stringify({ message: note })), state)
  assert.equal(state.calls.c1.text, note)
  assert.equal(state.calls.c1.status, STATUS.ready)
  // A malformed ended payload falls back to the lenient scan, never throws.
  state = apply(started('c2'), initial())
  state = apply(ended('c2', '{"message": "broken'), state)
  assert.equal(state.calls.c2.text, 'broken')
  assert.equal(state.calls.c2.status, STATUS.ready)
  // The checkpoint purpose is recorded for the header; text survives
  // confirmation and outcome events untouched.
  state = apply(started('c3', 'chrono_checkpoint'), initial())
  state = apply(ended('c3', JSON.stringify({ purpose: 'audit logs' })), state)
  assert.equal(state.purposes.s1, 'audit logs')
  state = apply(confirmed('c3', 1), state)
  state = apply(success('c3', 'kept'), state)
  assert.equal(state.calls.c3.text, 'audit logs')
  // Wrap splits long lines and keeps empty paragraphs.
  assert.deepEqual(wrap('ab\n\ncd', 2), ['ab', '', 'cd'])
  assert.deepEqual(wrap('aaa', 2), ['aa', 'a'])
})

test('success on a confirmed rewind shows done and Rewind Confirmed with the cut number', () => {
  let state = apply(started('c1'), initial())
  state = apply(ended('c1', JSON.stringify({ message: 'note' })), state)
  state = apply(success('c1', 'Rewind requested.'), state)
  assert.equal(state.calls.c1.outcome, 'done')
  state = apply(confirmed('c1', 2), state)
  assert.equal(state.calls.c1.status, STATUS.confirmed)
  assert.equal(state.numbers.c1, 2)
})

test('refusal and failure never display success or confirmation', () => {
  let state = apply(started('c1'), initial())
  state = apply(ended('c1', JSON.stringify({ message: 'note' })), state)
  state = apply(success('c1', 'Chrono refused: repeated evidence since the previous rewind'), state)
  assert.equal(state.calls.c1.outcome, 'refused')
  assert.notEqual(state.calls.c1.status, STATUS.confirmed)
  assert.equal(outcomeOf('Chrono refused: x'), 'refused')
  assert.equal(outcomeOf([{ type: 'text', text: 'ok' }]), 'done')
  // Real event order: input ends before execution runs and fails.
  state = apply(started('c2'), state)
  state = apply(ended('c2', JSON.stringify({ message: 'note' })), state)
  state = apply(failed('c2'), state)
  assert.equal(state.calls.c2.outcome, 'failed')
  // Without an announcement the status stays Ready: no invented success.
  assert.equal(state.calls.c2.status, STATUS.ready)
  // A confirmation for an unobserved call records the number alone and never
  // fabricates an entry.
  const ghost = apply(confirmed('ghost', 9), state)
  assert.equal(ghost.numbers.ghost, 9)
  assert.equal(ghost.calls.ghost, undefined)
  assert.equal(ghost.order.length, state.order.length)
})

test('consecutive rewinds stay isolated: deltas and confirmations key by tool-call id', () => {
  let state = apply(started('a'), initial())
  state = apply(started('b'), state)
  // Interleaved streams of two different tool calls.
  state = apply(delta('a', '{"message": "first '), state)
  state = apply(delta('b', '{"message": "second '), state)
  state = apply(delta('a', 'note"}'), state)
  state = apply(delta('b', 'note"}'), state)
  state = apply(ended('a', JSON.stringify({ message: 'first note' })), state)
  assert.equal(state.calls.a.text, 'first note')
  assert.equal(state.calls.b.text, 'second note')
  // Only b is confirmed; a keeps its own lifecycle.
  state = apply(confirmed('b', 2), state)
  assert.equal(state.calls.b.status, STATUS.confirmed)
  assert.equal(state.numbers.b, 2)
  assert.equal(state.calls.a.status, STATUS.ready)
  assert.equal(state.numbers.a, undefined)
  // History is capped so a long session cannot grow the preview unboundedly.
  for (let i = 0; i < LIMITS.history + 4; i++) state = apply(started('x' + i), state)
  assert.equal(state.order.length, LIMITS.history)
  assert.equal(state.order.includes('a'), false)
})

// ---------------------------------------------------------------------------
// Server-side confirmation channel: scenario 6 (UI/context separation), the
// server side of 3-5, and scenario 7 (works without a TUI). The harness drives
// the real plugin through mocked storage, hooks, tools and RPC registration.
// ---------------------------------------------------------------------------

async function harness({ rpc = true, emitThrows = false, options = {} } = {}) {
  const store = new Map()
  const hooks = {}
  const tools = {}
  const emitted = []
  const ctx = {
    options: { requireRead: false, guardRepeat: false, ...options },
    storage: {
      get: async (id) => store.get(id),
      set: async (id, state) => store.set(id, structuredClone(state)),
    },
    tool: { transform: (fn) => fn({ add: (t) => { tools[t.name] = t } }) },
    session: { hook: (kind, fn) => { hooks[kind] = fn } },
  }
  if (rpc) {
    ctx.rpc = {
      register: async () => ({
        events: {
          emit: async (args) => {
            if (emitThrows) throw Error('emit failed')
            emitted.push(args)
          },
        },
      }),
    }
  }
  await plugin.setup(ctx)
  let index = 0
  const log = [{ role: 'user', id: 'u0', content: [{ type: 'text', text: 'goal' }] }]
  async function step(name, input = {}) {
    const messageID = 'm' + (++index)
    const id = 'call-' + index
    let value = 'raw'
    if (name.startsWith('chrono_')) value = (await tools[name].execute(input, { sessionID: 's1', messageID, id })).content
    log.push({ role: 'assistant', id: messageID, content: [{ type: 'tool-call', name, id, input }] })
    log.push({ role: 'tool', content: [{ type: 'tool-result', id, name, result: { type: 'text', value } }] })
    return id
  }
  async function view() {
    const e = { sessionID: 's1', messages: structuredClone(log) }
    await hooks.context(e)
    return e.messages
  }
  return { emitted, step, view, log, store }
}

async function settleOneCut(h) {
  await h.step('chrono_checkpoint', { purpose: 'audit' })
  await h.view()
  const rewindID = await h.step('chrono_rewind', { message: 'carry the evidence' })
  const messages = await h.view()
  return { rewindID, messages }
}

test('confirmation follows settled cuts; a failing announce never touches projection or state', async () => {
  const good = await harness()
  const bad = await harness({ emitThrows: true })
  const a = await settleOneCut(good)
  const b = await settleOneCut(bad)
  // Identical projected context with and without a working confirmation channel.
  assert.deepEqual(a.messages, b.messages)
  assert.equal(good.emitted.length, 1)
  assert.deepEqual(good.emitted[0], ['confirmed', {
    sessionID: 's1',
    toolCallID: a.rewindID,
    number: 1,
  }])
  // The announced tool call is the rewind's own id: the TUI can match it.
  // (The projected context replaces the cut's calls with the note, so the id
  // is checked against the pre-projection log the harness recorded.)
  assert.ok(good.log.some((m) => m.role === 'assistant' && m.content.some((p) => p.type === 'tool-call' && p.id === a.rewindID)))
  // Persisted state is identical too: emission is read-only.
  assert.deepEqual(good.store.get('s1'), bad.store.get('s1'))
  // Re-projecting the same log must not re-announce the same cut.
  await good.view()
  assert.equal(good.emitted.length, 1)
})

test('consecutive settled cuts announce once each, in order, with their own ids', async () => {
  const h = await harness()
  const first = await settleOneCut(h)
  await h.step('chrono_checkpoint', { purpose: 'audit again' })
  await h.view()
  const second = await h.step('chrono_rewind', { message: 'carry more evidence' })
  await h.view()
  assert.equal(h.emitted.length, 2)
  assert.deepEqual(h.emitted.map(([, data]) => data.toolCallID), [first.rewindID, second])
  assert.deepEqual(h.emitted.map(([, data]) => data.number), [1, 2])
})

test('a refused rewind produces no confirmation and the refusal reaches the context', async () => {
  const h = await harness()
  const refusalID = await h.step('chrono_rewind', { message: 'no checkpoint yet' })
  const messages = await h.view()
  assert.equal(h.emitted.length, 0)
  assert.ok(messages.some((m) => m.role === 'tool' && m.content.some((p) => p.result?.value?.startsWith('Chrono refused:'))))
  assert.ok(refusalID)
})

test('the plugin works without the UI surface: no rpc domain, no tui import in server code', async () => {
  const withoutRpc = await harness({ rpc: false })
  const { messages } = await settleOneCut(withoutRpc)
  const withRpc = await harness()
  const reference = await settleOneCut(withRpc)
  // Projection is byte-identical with and without the confirmation channel.
  assert.deepEqual(messages, reference.messages)
  // Static separation: server entry never pulls the TUI file, and the shared
  // preview/rpc modules carry no TUI-runtime imports.
  const root = new URL('../', import.meta.url)
  const entry = readFileSync(new URL('index.js', root), 'utf8')
  assert.doesNotMatch(entry, /tui\.tsx|["']\.\/tui["']/)
  for (const file of ['src/preview.js', 'src/rpc.js']) {
    const source = readFileSync(new URL(file, root), 'utf8')
    // No import of TUI-runtime packages: the check targets statements, not prose.
    assert.doesNotMatch(source, /^\s*import\b[^\n]*(solid-js|@opentui|@opencode\/plugin)/m)
  }
  // The TUI export exists so the host reports features.tui.
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
  assert.equal(pkg.exports['./tui'], './tui.tsx')
})