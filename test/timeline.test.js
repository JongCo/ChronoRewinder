import test from 'node:test'
import assert from 'node:assert/strict'
import plugin from '../index.js'
import { categoryOf, command, initial, project } from '../src/timeline.js'
import { metrics } from '../src/metrics.js'

const user = (text = 'goal') => ({ id: 'u', role: 'user', content: [{ type: 'text', text }] })
const options = { budget: 6, perTurn: 3 }

test('review guides the rewind decision without adding tools or requiring a second message', async () => {
  for (const review of [false, true]) {
    const tools = {}
    await plugin.setup({
      options: { review },
      tool: { transform: (fn) => fn({ add: (t) => tools[t.name] = t }) },
      session: { hook() {} },
    })
    assert.equal(Object.keys(tools).length, 3)
    const rewind = tools.chrono_rewind
    assert.equal(/Evidence:.*Knowledge:.*Benefit:.*chrono_commit/.test(rewind.description), review)
    assert.deepEqual(rewind.input.required, ['message'])
  }
})

function timeline(settings = options) {
  const state = initial(), log = [user()]
  let index = 0
  const view = (kind) => project(state, log, kind)
  function step(name, input = {}, value = 'raw', parallel = false) {
    const messageID = 'm' + ++index
    const id = 'provider-recycled'
    const ctx = { messageID, id }
    if (name.startsWith('chrono_')) value = command(state, name.slice(7), input, ctx, settings)
    const calls = [{ type: 'tool-call', name, id, input }]
    if (parallel) calls.push({ type: 'tool-call', name: 'read', id: 'second', input: {} })
    log.push({
      role: 'assistant',
      id: messageID,
      content: [
        { type: 'reasoning', text: 'trace' + index },
        { type: 'text', text: 'response' + index },
        ...calls,
      ],
    })
    for (const { id, name } of calls) {
      log.push({
        role: 'tool',
        content: [
          { type: 'tool-result', id, name, result: { type: 'text', value } },
        ],
      })
    }
    return ctx
  }
  function start(purpose = 'debug', parallel = false) {
    const ctx = step('chrono_checkpoint', { purpose }, '', parallel)
    view()
    return ctx
  }
  function rewind(message = 'evidence', parallel = false) {
    step('chrono_rewind', { message }, '', parallel)
    return view()
  }
  return { state, log, step, view, start, rewind }
}

test('requireRead refuses premature claims, empty reads and failed lookups without using budget', () => {
  for (const attempt of ['none', 'empty', 'error']) {
    const t = timeline({ ...options, requireRead: true })
    t.start()
    if (attempt !== 'none') {
      t.step('read', {}, ' ')
      if (attempt === 'error') t.log.at(-1).content[0].result = { type: 'error-text', value: 'not found' }
      t.view()
    }
    assert.deepEqual(t.rewind('x * 56 + 64'), t.log)
    assert.match(t.log.at(-1).content[0].result.value, /no successful lookup/)
    assert.equal(t.state.cuts.length, 0)
    assert.equal(t.state.blocked, 1)
  }
})

test('requireRead verifies results again when settling a pending rewind', () => {
  for (const changed of [false, true]) {
    const t = timeline({ ...options, requireRead: true })
    t.start()
    t.step('grep', {}, 'ACTIVE [20, 57]')
    t.view()
    const result = t.log.at(-1).content[0]
    t.step('chrono_rewind', { message: 'x * 20 + 64' })
    if (changed) result.result = { type: 'error-text', value: 'unavailable' }
    t.view()
    assert.equal(t.state.cuts.length, changed ? 0 : 1)
  }
})

test('retains prefix, pairs and new work, removes parallel reads, reasoning and calls without mutating history', () => {
  const t = timeline()
  t.step('read', {}, 'before')
  t.start()
  t.step('read', {}, 'raw', true)
  t.rewind()
  const original = structuredClone(t.log)
  const result = t.view()
  assert.deepEqual(result.slice(0, 4), t.log.slice(0, 4))
  assert.equal(result.length, 5)
  assert.match(JSON.stringify(result), /evidence/)
  assert.doesNotMatch(JSON.stringify(result), /raw|response3|trace3|trace4|"name":"chrono_rewind"/)
  assert.deepEqual(t.log, original)
  assert.deepEqual(project(JSON.parse(JSON.stringify(t.state)), t.log), result)
  assert.deepEqual(t.view(), result)
  t.step('write', {}, 'after')
  assert.match(JSON.stringify(t.view()), /after/)
  assert.equal(t.state.cuts.length, 1)
  assert.equal(metrics({}, result).bytes.future, 8)
})

test('repeat rewind, update prior knowledge, no duplicate note on retry', () => {
  const t = timeline()
  for (const name of ['A', 'B', 'C']) {
    t.start(name)
    t.step('grep', { name })
    t.rewind('note-' + name)
  }
  const text = JSON.stringify(t.view())
  assert.deepEqual(text.match(/note-\w/g), ['note-A', 'note-B', 'note-C'])
  assert.doesNotMatch(text, /raw/)
  t.start('D')
  assert.equal(t.state.active, undefined)
  assert.match(JSON.stringify(t.view()), /turn rewind limit/)
  t.state.streak = 0
  assert.match(
    command(t.state, 'checkpoint', { purpose: 'next' }, { messageID: 'test', id: 'x' }, {
      ...options,
      budget: 3,
    }),
    /budget/,
  )
})

test('commit retains exploration, prevents subsequent rewind', () => {
  const t = timeline()
  t.start()
  t.step('read')
  t.step('chrono_commit')
  assert.deepEqual(t.rewind(), t.log)
  assert.equal(t.state.active, undefined)
})

for (const tool of ['write', 'edit', 'shell', 'subagent', 'execute', 'unrecognized']) {
  test(tool + ' is an external state barrier', () => {
    const t = timeline()
    t.start()
    t.step(tool)
    assert.deepEqual(t.rewind(), t.log)
    assert.equal(t.state.cuts.length, 0)
  })
}

test('user intervention and missing results are never hidden', () => {
  for (const issue of ['user', 'mismatch', 'incomplete', 'parallel', 'parallel-end']) {
    const t = timeline()
    t.start('debug', issue === 'parallel')
    t.step('read')
    if (issue === 'user') t.log.push(user('stop'))
    if (issue === 'mismatch') t.log.at(-1).content[0].id = 'broken'
    if (issue === 'incomplete') t.log.pop()
    assert.deepEqual(t.rewind('evidence', issue === 'parallel-end'), t.log)
    assert.equal(t.state.cuts.length, 0)
  }
})

test('replayed call ID plus message ID is idempotent, interrupted receipt is never applied', () => {
  const t = timeline()
  const ctx = t.start()
  assert.equal(
    command(t.state, 'checkpoint', { purpose: 'debug' }, ctx, options),
    t.log.at(-1).content[0].result.value,
  )
  t.step('chrono_rewind', { message: 'abc' })
  t.log.pop()
  assert.deepEqual(t.view(), t.log)
  assert.equal(t.state.cuts.length, 0)
})

test('identical evidence with reworded notes is refused and keeps the original history', () => {
  for (const note of [' EVIDENCE ', 'reworded']) {
    const t = timeline()
    t.start()
    t.step('read')
    t.rewind()
    t.start()
    t.step('read')
    t.rewind(note)
    assert.equal(t.state.cuts.length, 1)
    assert.equal(t.state.blocked, 1)
    assert.equal(t.state.lastRepeat?.previous, 1)
    assert.match(JSON.stringify(t.view()), /raw/)
  }
})

test('compaction cancels an open checkpoint, restores knowledge and filters serialized recent tail', () => {
  const t = timeline()
  t.start()
  t.step('read')
  t.rewind()
  t.start('later')
  const summary = user(
    '<conversation-checkpoint>\nThe following is a summary\n<recent-context>\n[Tool result]: [chrono:m1] ok\nraw\n[Tool result]: [chrono:m3] ok\nnewer\n</recent-context>\n</conversation-checkpoint>',
  )
  assert.doesNotMatch(JSON.stringify(t.view('compaction')), /raw/)
  assert.equal(t.state.active, undefined)
  const text = JSON.stringify(project(t.state, [summary]))
  assert.doesNotMatch(text, /raw/)
  assert.match(text, /evidence/)
  assert.match(text, /newer/)
  assert.deepEqual(project(t.state, [user('another request')]), [user('another request')])
})

test('stale history and changed boundaries keep unexpected messages', () => {
  const t = timeline()
  t.start()
  t.step('read')
  t.rewind()
  t.log.splice(3, 0, user('stop'))
  assert.deepEqual(t.view(), t.log)
})

test('host serializes concurrent controls, isolates sessions and resumes via storage', async () => {
  const data = new Map()
  async function boot() {
    const tools = {}, hooks = {}
    await plugin.setup({
      options: {},
      storage: {
        get(id) {
          return structuredClone(data.get(id))
        },
        async set(id, v) {
          await new Promise((resolve) => setTimeout(resolve, 3))
          data.set(id, structuredClone(v))
        },
      },
      tool: { transform: (fn) => fn({ add: (t) => tools[t.name] = t }) },
      session: { hook: (name, fn) => hooks[name] = fn },
    })
    return { tools, hooks }
  }
  const { tools } = await boot()
  const cp = (sessionID, id) =>
    tools.chrono_checkpoint.execute({ purpose: 'abc' }, { sessionID, id, messageID: id })
  const [a, b, c] = await Promise.all([cp('A', '1'), cp('A', '2'), cp('B', '1')])
  assert.equal(a.content, c.content)
  assert.match(b.content, /already active/)
  const { hooks } = await boot()
  await hooks.prompt({ sessionID: 'A', messageID: 'new' })
  assert.ok(!data.get('A').active && data.get('B').active)
})

test('receipt retains only the two control pairs with a single future message', () => {
  const t = timeline()
  t.start()
  t.step('read')
  t.rewind('use result')
  const view = project(t.state, t.log, 'context', 'receipt')
  assert.deepEqual(view.map((m) => m.role), ['user', 'assistant', 'tool', 'assistant', 'tool'])
  assert.deepEqual(view.slice(0, 3), t.log.slice(0, 3))
  assert.equal(view[3].content.length, 1)
  assert.equal(view[3].content[0].input.message, 'use result')
  assert.match(view[4].content[0].result.value, /succeeded/)
  assert.doesNotMatch(JSON.stringify(view), /raw|trace[23]|response[23]/)
})

test('static definitions keep controls visible; refusals and resets happen at execute time', async () => {
  const hooks = {}, tools = {}
  let state
  await plugin.setup({
    options: {},
    storage: {
      get: () => structuredClone(state),
      set: (_, s) => {
        state = s
      },
    },
    tool: { transform: (fn) => fn({ add: (t) => tools[t.name] = t }) },
    session: { hook: (name, fn) => hooks[name] = fn },
  })
  const sessionID = 'test'
  for (const id of ['a', 'b']) {
    const refused = await tools.chrono_rewind.execute({ message: 'note' }, { sessionID, id, messageID: id })
    assert.match(refused.content, /^Chrono refused: no confirmed read-only checkpoint/)
  }
  // Static visibility: every definition stays in the request regardless of state.
  const request = { sessionID, tools: { read: {}, ...tools }, messages: [user()] }
  await hooks.context(request)
  assert.deepEqual(Object.keys(request.tools).sort(), [
    'chrono_checkpoint',
    'chrono_commit',
    'chrono_rewind',
    'read',
  ])
  // Eligibility refusals never escalate into a turn-wide lock: repeated
  // misses only reject their own call, and the next checkpoint still works.
  const blocked = await tools.chrono_rewind.execute({ message: 'note' }, { sessionID, id: 'c', messageID: 'c' })
  assert.match(blocked.content, /no confirmed read-only checkpoint/)
  await hooks.prompt({ sessionID, messageID: 'new' })
  const checkpoint = await tools.chrono_checkpoint.execute({ purpose: 'check' }, { sessionID, id: 'e', messageID: 'e' })
  assert.match(checkpoint.content, /^\[chrono:e\] Checkpoint requested/)
  // Confirm the checkpoint boundary via a projection so the plugin defaults apply.
  const confirmed = {
    sessionID,
    tools: { read: {}, ...tools },
    messages: [
      user(),
      {
        id: 'e', role: 'assistant',
        content: [{ type: 'tool-call', name: 'chrono_checkpoint', id: 'e', input: { purpose: 'check' } }],
      },
      {
        id: 'er', role: 'tool',
        content: [{ type: 'tool-result', id: 'e', name: 'chrono_checkpoint', result: { type: 'text', value: checkpoint.content } }],
      },
    ],
  }
  await hooks.context(confirmed)
  // requireRead defaults on: a rewind before any observed lookup is refused.
  const premature = await tools.chrono_rewind.execute({ message: 'note' }, { sessionID, id: 'f', messageID: 'f' })
  assert.match(premature.content, /no successful lookup/)
})

test('systemGuidance appends one text part after the stable prefix and can be disabled', async () => {
  const setup = async (options) => {
    const hooks = {}, tools = {}
    let state
    await plugin.setup({
      options,
      storage: {
        get: () => structuredClone(state),
        set: (_, s) => { state = s },
      },
      tool: { transform: (fn) => fn({ add: (t) => tools[t.name] = t }) },
      session: { hook: (name, fn) => hooks[name] = fn },
    })
    return { hooks, tools }
  }
  const prefix = [{ type: 'text', text: 'stable prefix' }]
  for (const [options, length] of [[{}, 2], [{ systemGuidance: false }, 1]]) {
    const { hooks, tools } = await setup(options)
    const request = { sessionID: 'g', tools: { read: {}, ...tools }, messages: [user()], system: [...prefix] }
    await hooks.context(request)
    assert.equal(request.system.length, length)
    assert.deepEqual(request.system[0], prefix[0])
    if (length === 2) {
      assert.equal(request.system[1].type, 'text')
      assert.match(request.system[1].text, /checkpoint before substantial read-only exploration/)
      assert.match(request.system[1].text, /Weigh evidence, knowledge and benefit/)
    }
  }
  // No system array at all: guidance is skipped, projection still applies.
  const { hooks, tools } = await setup({})
  const bare = { sessionID: 'g', tools: { read: {}, ...tools }, messages: [user()] }
  await hooks.context(bare)
  assert.equal(bare.messages.length, 1)
})

test('plugin default guardRepeat marks identical post-rewind re-reads', async () => {
  const hooks = {}, tools = {}
  let state
  await plugin.setup({
    options: {},
    storage: {
      get: () => structuredClone(state),
      set: (_, s) => { state = s },
    },
    tool: { transform: (fn) => fn({ add: (t) => tools[t.name] = t }) },
    session: { hook: (name, fn) => hooks[name] = fn },
  })
  const sessionID = 'dup'
  const input = { path: 'a', offset: 1, limit: 3 }
  await hooks.prompt({ sessionID, messageID: 'p1' })
  const cp = await tools.chrono_checkpoint.execute({ purpose: 'explore' }, { sessionID, id: 'c1', messageID: 'm2' })
  const messages = [
    user(),
    {
      id: 'm2', role: 'assistant',
      content: [{ type: 'tool-call', name: 'chrono_checkpoint', id: 'c1', input: { purpose: 'explore' } }],
    },
    {
      id: 'r2', role: 'tool',
      content: [{ type: 'tool-result', id: 'c1', name: 'chrono_checkpoint', result: { type: 'text', value: cp.content } }],
    },
    { id: 'm3', role: 'assistant', content: [{ type: 'tool-call', name: 'read', id: 'c2', input }] },
    { id: 'r3', role: 'tool', content: [{ type: 'tool-result', id: 'c2', name: 'read', result: { type: 'text', value: 'abc' } }] },
  ]
  const request = { sessionID, tools: { read: {}, ...tools }, messages, system: [] }
  await hooks.context(request)
  const rw = await tools.chrono_rewind.execute({ message: 'abc verified' }, { sessionID, id: 'c3', messageID: 'm4' })
  assert.match(rw.content, /^\[chrono:m4\] Rewind requested/)
  messages.push(
    {
      id: 'm4', role: 'assistant',
      content: [{ type: 'tool-call', name: 'chrono_rewind', id: 'c3', input: { message: 'abc verified' } }],
    },
    {
      id: 'r4', role: 'tool',
      content: [{ type: 'tool-result', id: 'c3', name: 'chrono_rewind', result: { type: 'text', value: rw.content } }],
    },
    { id: 'm5', role: 'assistant', content: [{ type: 'tool-call', name: 'read', id: 'c4', input }] },
    { id: 'r5', role: 'tool', content: [{ type: 'tool-result', id: 'c4', name: 'read', result: { type: 'text', value: 'abc' } }] },
  )
  // The hook replaced request.messages with the projected view; feed the full log again.
  request.messages = messages
  await hooks.context(request)
  // The default guard replaces the identical re-read, keeping the raw pair elsewhere raw.
  assert.match(request.messages.at(-1).content[0].result.value, /^\[Chrono duplicate\]/)
  assert.equal(state.cuts.length, 1)
})

test('optional repeat guard compares returned text and range and allows intentional retry', () => {
  const t = timeline()
  const input = { path: 'a', offset: 1, limit: 3 }
  t.start()
  t.step('read', input, 'abc')
  t.rewind()
  t.step('read', input, 'abc')
  t.step('read', input, 'abc')
  const guarded = () => project(t.state, t.log, 'context', 'receipt', true)
  assert.match(guarded().at(-3).content[0].result.value, /Chrono duplicate/)
  assert.equal(guarded().at(-1).content[0].result.value, 'abc')
  assert.equal(t.view().at(-3).content[0].result.value, 'abc')
  t.log.at(-3).content[0].result.value = 'changed'
  assert.equal(guarded().at(-3).content[0].result.value, 'changed')
  t.log.at(-3).content[0].result.value = 'abc'
  t.log.at(-4).content.at(-1).input = { ...input, offset: 4 }
  assert.equal(guarded().at(-3).content[0].result.value, 'abc')
})

test('a failed state write never substitutes an unrecorded rewind', async () => {
  const t = timeline()
  t.start()
  t.step('read')
  t.step('chrono_rewind', { message: 'evidence' })
  const hooks = {}
  await plugin.setup({
    options: {},
    storage: {
      get: () => structuredClone(t.state),
      set: () => {
        throw Error('offline')
      },
    },
    tool: { transform: () => {} },
    session: { hook: (name, fn) => hooks[name] = fn },
  })
  const request = { sessionID: 's', messages: t.log, tools: { chrono_rewind: {}, read: {} } }
  await hooks.context(request)
  assert.equal(request.messages, t.log)
  // Static visibility: definitions are never removed, even on state failure.
  assert.deepEqual(Object.keys(request.tools), ['chrono_rewind', 'read'])
  assert.equal(t.state.cuts.length, 0)
})

test('long Unicode knowledge survives without truncation', () => {
  const t = timeline()
  t.start()
  t.step('read')
  const message = '검증한 판단 근거와 미해결 전제 조건 🧭\n'.repeat(1200).trim()
  assert.ok(t.rewind(message).at(-1).content[0].result.value.endsWith(message))
  assert.equal(metrics({}, t.view()).bytes.future, Buffer.byteLength(message))
})

const twoPhase = { ...options, preflight: true, requireRead: true }
function prepare(t, source = 'verified') {
  t.start()
  t.step('read', { path: 'a' }, source)
  t.view()
  t.step('chrono_rewind', {})
  return t.view()
}

test('preflight requires a read and solo approval before accepting a note', () => {
  const early = timeline(twoPhase)
  early.start()
  early.step('chrono_rewind', {})
  assert.match(JSON.stringify(early.view()), /no successful lookup/)
  assert.equal(early.state.cuts.length, 0)
  const bypass = timeline(twoPhase)
  bypass.start()
  bypass.step('read')
  bypass.view()
  bypass.step('chrono_send', { message: 'unapproved' })
  assert.match(JSON.stringify(bypass.view()), /preflight not approved/)
  assert.equal(bypass.state.cuts.length, 0)
  for (const delivery of ['note', 'receipt']) {
    const t = timeline(twoPhase)
    assert.match(JSON.stringify(prepare(t)), /Preflight passed/)
    assert.equal(t.state.cuts.length, 0)
    t.step('chrono_send', { message: 'approved fact' })
    const projected = project(t.state, t.log, 'context', delivery)
    assert.equal(t.state.cuts.length, 1)
    assert.equal(metrics({}, projected).bytes.future, 13)
    assert.doesNotMatch(JSON.stringify(projected), /verified|chrono_send|Preflight passed/)
    assert.deepEqual(project(JSON.parse(JSON.stringify(t.state)), t.log, 'context', delivery), projected)
    assert.doesNotMatch(JSON.stringify(prepare(t)), /Preflight passed/)
    assert.equal(t.state.cuts.length, 1)
    assert.equal(t.state.blocked, 1)
  }
})

test('preflight is revoked for stale evidence, intervening tools or user, parallelism and compaction', () => {
  for (const change of ['changed', 'read', 'write', 'user', 'parallel', 'compact', 'parallel-send']) {
    const t = timeline(twoPhase)
    prepare(t)
    if (change === 'changed') t.log[4].content[0].result.value = 'different'
    if (['read', 'write'].includes(change)) t.step(change)
    if (change === 'user') t.log.push(user('pause'))
    if (change === 'parallel') {
      t.log.at(-2).content.push({ type: 'tool-call', id: 'second', name: 'read', input: {} })
    }
    if (change === 'compact') t.view('compaction')
    t.step('chrono_send', { message: 'lost' }, '', change === 'parallel-send')
    assert.deepEqual(t.view(), t.log, change)
    assert.equal(t.state.cuts.length, 0, change)
  }
})

// Regression scenarios required by the real-usage policy (section 9).

test('regression 1: twelve successful rewinds with fresh evidence run unlimited by default', () => {
  const t = timeline({ requireRead: true })
  for (let i = 0; i < 12; i++) {
    t.start('purpose-' + i)
    t.step('read', { path: 'file-' + i }, 'result-' + i)
    t.view()
    t.rewind('note-' + i)
    assert.equal(t.state.cuts.length, i + 1, 'rewind ' + (i + 1))
  }
  assert.equal(t.state.blocked, 0)
  assert.doesNotMatch(JSON.stringify(t.view()), /Remaining rewinds|limit reached|exhausted/)
})

test('regression 2: identical evidence with a reworded future message is refused, history kept', () => {
  const t = timeline({})
  t.start()
  t.step('read', { path: 'a' }, 'same')
  t.rewind('first conclusion')
  assert.equal(t.state.cuts.length, 1)
  assert.ok(t.state.cuts[0].evidence)
  t.start()
  t.step('read', { path: 'a' }, 'same')
  t.rewind('a completely different wording of the same facts')
  assert.equal(t.state.cuts.length, 1)
  assert.equal(t.state.blocked, 1)
  assert.equal(t.state.lastRepeat?.previous, 1)
  assert.match(JSON.stringify(t.view()), /same/)
})

test('regression 3: reordered identical tool calls are recognised as the same evidence', () => {
  const t = timeline({})
  t.start()
  t.step('read', { path: 'a' }, 'x')
  t.step('grep', { pattern: 'y' }, 'z')
  t.rewind('note one')
  t.start()
  t.step('grep', { pattern: 'y' }, 'z')
  t.step('read', { path: 'a' }, 'x')
  t.rewind('note two')
  assert.equal(t.state.cuts.length, 1)
  assert.equal(t.state.blocked, 1)
})

test('regression 4: a genuinely different result is new evidence and rewinds normally', () => {
  const t = timeline({})
  t.start()
  t.step('read', { path: 'a' }, 'x')
  t.rewind('note one')
  t.start()
  t.step('read', { path: 'a' }, 'y')
  t.rewind('note two')
  assert.equal(t.state.cuts.length, 2)
  assert.equal(t.state.blocked, 0)
  assert.equal(t.state.lastRepeat, null)
})

test('regression 5: grep and glob evidence counts; failed or empty lookups do not', () => {
  for (const tool of ['grep', 'glob']) {
    const t = timeline({ requireRead: true })
    t.start()
    t.step(tool, { pattern: 'src' }, 'match at line 12')
    t.view()
    t.rewind('found the anchor')
    assert.equal(t.state.cuts.length, 1, tool)
    assert.equal(t.state.blocked, 0, tool)
  }
  const empty = timeline({ requireRead: true })
  empty.start()
  empty.step('grep', { pattern: 'src' }, ' ')
  empty.rewind('nothing')
  assert.equal(empty.state.cuts.length, 0)
  assert.equal(empty.state.blocked, 1)
})

test('regression 6: a refused premature rewind stays recoverable and a later valid rewind succeeds', () => {
  const t = timeline({ requireRead: true })
  t.start()
  t.rewind('too early')
  assert.equal(t.state.cuts.length, 0)
  assert.equal(t.state.blocked, 1)
  assert.ok(t.state.active, 'checkpoint stays open after an eligibility miss')
  t.step('grep', { pattern: 'a' }, 'hit')
  t.view()
  t.rewind('note')
  assert.equal(t.state.cuts.length, 1)
  assert.equal(t.state.blocked, 1)
})

test('regression 7: integrity violations keep the original and fail open; eligibility refusals recover', () => {
  const t = timeline({})
  t.start()
  t.step('read')
  t.view()
  t.step('shell')
  assert.deepEqual(t.rewind(), t.log)
  assert.equal(t.state.cuts.length, 0)
  assert.equal(t.state.active, undefined)
  assert.equal(t.state.blocked, 1)
  // Fail open: ordinary work continues normally after a violation.
  t.step('write', {}, 'done')
  assert.match(JSON.stringify(t.view()), /done/)
  for (const reason of [
    'unsafe or lost boundary',
    'evidence changed since preflight',
    'preflight setting changed',
    'preflight not approved',
    'invalid preflight',
    'concurrent controls',
    'state unavailable',
  ]) {
    assert.equal(categoryOf('Chrono refused: ' + reason + '. Timeline kept. Continue normally.'), 'integrity', reason)
  }
  for (const reason of [
    'no confirmed read-only checkpoint',
    'no successful lookup since checkpoint. Do not draft a note',
    'repeated evidence since the previous rewind',
    'session rewind budget exhausted',
    'turn rewind limit reached',
  ]) {
    assert.equal(categoryOf('Chrono refused: ' + reason + '. Timeline kept. Continue normally.'), 'eligibility', reason)
  }
  assert.equal(categoryOf('[chrono:m1] Checkpoint requested. Read only.'), null)
})

test('regression 8: tool definitions and order stay static across every control state', async () => {
  let state
  const tools = {}
  const hooks = {}
  await plugin.setup({
    options: {},
    storage: {
      get: () => structuredClone(state),
      set: (_, s) => {
        state = s
      },
    },
    tool: { transform: (fn) => fn({ add: (t) => tools[t.name] = t }) },
    session: { hook: (name, fn) => {
      hooks[name] = fn
    } },
  })
  const sessionID = 'static'
  const snapshot = () =>
    JSON.stringify(Object.entries(tools).map(([name, t]) => [name, t.description, t.input]))
  const order = Object.keys(tools)
  const before = snapshot()
  const call = (name, input, id) =>
    tools['chrono_' + name].execute(input, { sessionID, id, messageID: id })
  await call('checkpoint', { purpose: 'x' }, 'a')
  await call('rewind', { message: 'early' }, 'b') // eligibility refusal
  await call('commit', {}, 'c')
  const request = {
    sessionID,
    tools: { read: {}, ...tools },
    messages: [user()],
    system: [{ type: 'text', text: 'prefix' }],
  }
  await hooks.context(request)
  await call('checkpoint', { purpose: 'y' }, 'd')
  await call('rewind', {}, 'e') // invalid input, plain refusal
  assert.equal(snapshot(), before)
  assert.deepEqual(order, Object.keys(tools))
  assert.equal(request.messages.length, 1)
})
