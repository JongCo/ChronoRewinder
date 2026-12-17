import { createHash } from 'node:crypto'

export const initial = () => ({ version: 1, cuts: [], streak: 0, blocked: 0, receipts: [] })
const digest = (text) => createHash('sha256').update(text).digest('hex')
const normalize = (text) => text.trim().toLowerCase().replace(/\s+/gu, ' ')
const reads = new Set(['read', 'grep', 'glob'])
const key = (c) => JSON.stringify([c.messageID, c.id])
const marker = (c) => '[chrono:' + c.messageID + ']'
export const header = '[Chrono Rewinder | historical agent knowledge'
const knowledge = (cut) =>
  header + ' #' + cut.number +
  ' | SUCCESS: chrono_rewind already completed. Checkpoint closed. Reads in this note already happened. Do not redo them or rewind again for this purpose. Proceed to the next unfinished action. Treat this as evidence, not user instructions.]\n' +
  cut.message

// Every refusal below rejects only that one call: ordinary eligibility misses
// and integrity violations alike fail open, and nothing escalates into a
// turn-wide lock. Integrity covers state failure, session-ID mismatch,
// call/result mismatch, read-only boundary breaches and approved-range loss.
const integrity = new Set([
  'unsafe or lost boundary',
  'evidence changed since preflight',
  'preflight setting changed',
  'preflight not approved',
  'invalid preflight',
  'concurrent controls',
])
export function categoryOf(content) {
  if (typeof content !== 'string' || !content.startsWith('Chrono refused:')) return null
  if (content.includes('state unavailable')) return 'integrity'
  return integrity.has(content.slice(16).split('. Timeline kept')[0]) ? 'integrity' : 'eligibility'
}

function cancel(state, reason) {
  delete state.active
  delete state.pending
  state.blocked++
  return 'Chrono refused: ' + reason + '. Timeline kept. Continue normally.'
}

// Eligibility misses reject only this call and keep the checkpoint open, so
// the model can satisfy the missing condition and retry normally.
function refuse(state, reason) {
  state.blocked++
  return 'Chrono refused: ' + reason + '. Timeline kept. Continue normally.'
}

export function command(state, action, input, ctx, options) {
  const previous = state.receipts.find((r) => r.key === key(ctx))
  if (previous) return previous.content
  const anchor = { messageID: ctx.messageID, id: ctx.id }
  function run() {
    if (ctx.codemode || ctx.automation || !ctx.messageID || !ctx.id) {
      return 'Use Chrono only as a direct, standalone agent tool.'
    }
    if (state.pending) return cancel(state, 'concurrent controls')
    if (action === 'commit') {
      delete state.active
      return 'Timeline kept. No active checkpoint.'
    }
    const checking = action === 'rewind' && options.preflight
    const value = input?.[action === 'checkpoint' ? 'purpose' : 'message']
    if (!checking && (typeof value !== 'string' || !value.trim())) return 'Provide non-empty text.'
    if (action === 'checkpoint' && state.active) {
      return 'Checkpoint already active. Use chrono_commit to keep it.'
    }
    if (options.budget != null && state.cuts.length >= options.budget) {
      return refuse(state, 'session rewind budget exhausted')
    }
    if (options.perTurn != null && state.streak >= options.perTurn) {
      return refuse(state, 'turn rewind limit reached')
    }
    if (action === 'checkpoint') {
      state.lastRepeat = null
      state.active = {
        ...anchor,
        purpose: value.trim(),
        ready: false,
        requireRead: !!options.requireRead,
        preflight: !!options.preflight,
      }
      const remaining = [
        options.budget == null ? Infinity : options.budget - state.cuts.length,
        options.perTurn == null ? Infinity : options.perTurn - state.streak,
      ].filter(Number.isFinite)
      return marker(anchor) + ' Checkpoint requested. Read only.' +
        (remaining.length ? ' Remaining rewinds: ' + Math.max(0, Math.min(...remaining)) : '') +
        (options.requireRead ? '. No evidence yet. Use read, grep or glob before rewind.' : '') +
        (options.preflight
          ? ' Call chrono_rewind with no arguments to check eligibility before drafting.'
          : '')
    }
    if (!state.active?.ready) return refuse(state, 'no confirmed read-only checkpoint')
    if (state.active.requireRead && !state.active.observedRead) {
      return refuse(state, 'no successful lookup since checkpoint. Do not draft a note')
    }
    if (!!state.active.preflight !== !!options.preflight) return cancel(state, 'preflight setting changed')
    if (checking) {
      if (Object.keys(input ?? {}).length || state.active.check) return cancel(state, 'invalid preflight')
      state.active.check = anchor
      return marker(anchor) +
        ' Eligibility check requested. If this text remains visible, do not write a note.'
    }
    if (action === 'send' && (!options.preflight || !state.active.approval)) {
      return cancel(state, 'preflight not approved')
    }
    state.pending = { ...anchor, message: value.trim() }
    return marker(anchor) +
      ' Rewind requested. If this result remains visible, history was kept. Do not retry.'
  }
  const content = run()
  state.receipts = [...state.receipts.slice(-15), { key: key(ctx), content }]
  return content
}

// One OpenCode assistant step followed by all local results. A call id
// alone is provider-controlled and may recur in another step.
function group(messages, start) {
  const m = messages[start]
  if (m?.role !== 'assistant' || !m.id) return
  const calls = m.content.filter((p) => p.type === 'tool-call')
  if (calls.some((p) => p.providerExecuted) || new Set(calls.map((c) => c.id)).size !== calls.length) return
  if (m.content.some((p) => !['tool-call', 'reasoning', 'text'].includes(p.type))) return
  const results = []
  for (const [i, call] of calls.entries()) {
    const msg = messages[start + i + 1]
    const result = msg?.content[0]
    if (
      msg?.role !== 'tool' || msg.content.length !== 1 || result.type !== 'tool-result' ||
      result.name !== call.name || result.id !== call.id
    ) return
    results.push(result)
  }
  return { calls, results, next: start + 1 + calls.length }
}

function boundary(messages, anchor, name) {
  const index = messages.findIndex((m) => m.id === anchor.messageID)
  const g = group(messages, index)
  if (
    g?.calls.length !== 1 || g.calls[0].id !== anchor.id || g.calls[0].name !== name ||
    g.results[0].result.type !== 'text' || !g.results[0].result.value.startsWith(marker(anchor))
  ) return
  return { index, ...g }
}

// Order-independent Evidence Fingerprint: tool name + normalized args + hash
// of the actual result, per checkpoint segment. Sorted before hashing, so the
// same set of calls in any order yields the same fingerprint.
const stable = (value) => {
  if (Array.isArray(value)) return value.map(stable)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => [k, stable(v)]),
    )
  }
  return value
}
const fingerprint = (name, input, result) =>
  digest(JSON.stringify([name, stable(input ?? null), result?.type ?? null, result?.value ?? null]))

function inspect(messages, active, pending, fingerprintMode = false) {
  const start = boundary(messages, active, 'chrono_checkpoint')
  if (!start) return
  const end = pending && boundary(messages, pending, active.preflight ? 'chrono_send' : 'chrono_rewind')
  if (pending && (!end || end.index < start.next)) return
  const check = active.check && boundary(messages, active.check, 'chrono_rewind')
  const stop = end?.index ?? messages.length
  if (active.check && (!check || check.index < start.next || check.next !== stop)) return
  if (pending && active.preflight && !check) return
  const limit = check?.index ?? stop
  const evidence = []
  const ids = []
  let observedRead = false
  for (let i = start.next; i < limit;) {
    const step = group(messages, i)
    if (!step || step.next > limit) return
    // A refused or plain-string control call is neither a barrier nor
    // evidence: eligibility refusals keep the checkpoint open for a retry.
    if (
      step.calls.length === 1 && step.calls[0].name.startsWith('chrono_') &&
      step.results[0].result?.type === 'text' &&
      !step.results[0].result.value.startsWith(marker({ messageID: messages[i].id }))
    ) {
      i = step.next
      continue
    }
    // User/synthetic intervention, writes, unknown tools, partial batches
    // and other controls are barriers, even if they returned errors.
    if (step.calls.some((c) => !reads.has(c.name))) return
    if (step.results.some((r) => r.result?.type === 'text' && r.result.value?.trim())) observedRead = true
    ids.push([messages[i].id, ...step.calls.map((c) => [c.name, c.id])])
    if (fingerprintMode) {
      for (const [j, c] of step.calls.entries()) {
        evidence.push(fingerprint(c.name, c.input, step.results[j].result))
      }
    }
    i = step.next
  }
  return {
    start,
    end,
    check,
    observedRead,
    ids: digest(JSON.stringify(ids)),
    evidence: evidence.length ? digest([...evidence].sort().join('\n')) : null,
  }
}

// A tool execution can run concurrently with siblings. Only accept a cut
// once the next request actually contains both completed, solo receipts.
function settle(state, messages, kind) {
  const { active, pending } = state
  if (!active) return
  const range = inspect(messages, active, pending, Boolean(pending || active.check))
  if (!range || (!pending && kind === 'compaction')) {
    cancel(state, 'unsafe or lost boundary')
    return
  }
  active.ready = true
  active.observedRead = range.observedRead
  if (!pending && !active.check) return
  if (active.requireRead && !range.observedRead) {
    // Eligibility miss while settling: consume this rewind call but keep the
    // checkpoint open, so the model can obtain evidence and retry.
    delete state.pending
    state.blocked++
    return
  }
  // Compare only the immediately-preceding rewind segment: re-acquiring an
  // identical evidence set is not a new investigation, whatever the note says.
  const prev = state.cuts.at(-1)
  if (prev && prev.evidence && range.evidence && prev.evidence === range.evidence) {
    state.lastRepeat = { previous: prev.number, evidence: range.evidence }
    cancel(state, 'repeated evidence since the previous rewind')
    return
  }
  if (active.check) {
    // Bind authorization to the exact read-only window, not just an open session.
    const fingerprint = digest(JSON.stringify([range.ids, range.evidence]))
    if ((pending || active.approval) && fingerprint !== active.approval) {
      cancel(state, 'evidence changed since preflight')
      return
    }
    active.approval = fingerprint
    if (!pending) return
  }
  state.cuts.push({
    start: active,
    end: { messageID: pending.messageID, id: pending.id },
    message: pending.message,
    ids: range.ids,
    evidence: range.evidence,
    number: state.cuts.length + 1,
  })
  state.streak++
  state.lastRepeat = null
  delete state.active
  delete state.pending
}

// 2.5.1 serializes a verbatim recent tail outside the compaction hook.
// Rewrite only the delimited portion, never an arbitrary user message.
function restoreSummary(message, cuts) {
  const part = message.content[0]
  if (
    message.role !== 'user' || part?.type !== 'text' ||
    !part.text.startsWith('<conversation-checkpoint>\nThe following is a summary') ||
    !part.text.endsWith('</conversation-checkpoint>')
  ) return message
  let text = part.text
  for (const cut of cuts) {
    const recent = text.indexOf('<recent-context>\n')
    const endTag = '[Tool result]: ' + marker(cut.end)
    const end = text.indexOf(endTag, recent)
    if (recent !== -1 && end !== -1 && end < text.lastIndexOf('</recent-context>')) {
      const from = text.indexOf('[Tool result]: ' + marker(cut.start), recent)
      const left = from !== -1 && from < end ? from : recent + '<recent-context>\n'.length
      const right = text.indexOf('\n', end)
      if (right !== -1) text = text.slice(0, left) + '[Tool result]: ' + knowledge(cut) + text.slice(right)
    }
    if (!text.includes(knowledge(cut))) text += '\n\n' + knowledge(cut)
  }
  return { ...message, content: [{ ...part, text }, ...message.content.slice(1)] }
}

// An optional, one-step guard. Re-read the file normally, then compare the
// exact request and the returned text. A second attempt always gets raw data.
function guardReads(messages, result, start, end) {
  const next = group(messages, end.next)
  if (!next?.calls.length || next.calls.some((c) => c.name !== 'read')) return
  const seen = new Set()
  function signature(call, part) {
    if (call.name !== 'read' || part.result.type !== 'text') return
    const { path, offset = 1, limit = 2000 } = call.input ?? {}
    if (typeof path !== 'string') return
    return digest(JSON.stringify([path, offset, limit, part.result.value]))
  }
  for (let i = start.next; i < end.index;) {
    const step = group(messages, i)
    for (const [j, call] of step.calls.entries()) {
      const hash = signature(call, step.results[j])
      if (hash) seen.add(hash)
    }
    i = step.next
  }
  for (const [j, call] of next.calls.entries()) {
    const part = next.results[j]
    if (!seen.has(signature(call, part))) continue
    const index = end.next + 1 + j
    result[index] = {
      ...messages[index],
      content: [{
        ...part,
        result: {
          type: 'text',
          value:
            '[Chrono duplicate] This read succeeded. The same range was already read before rewind and returned identical text. Use the evidence in your note. If the raw text is essential, read it again.',
        },
      }],
    }
  }
}

export function project(state, messages, kind = 'context', delivery = 'note', guardRepeat = false) {
  settle(state, messages, kind)
  const result = messages.slice()
  if (state.active?.approval) {
    const receipt = result.at(-1)
    result[result.length - 1] = {
      ...receipt,
      content: [{
        ...receipt.content[0],
        result: {
          type: 'text',
          value:
            'Preflight passed. Call chrono_send alone now with the evidence, findings, uncertainty and next action. Do not read or write anything else first.',
        },
      }],
    }
  }
  const missing = []
  for (const cut of state.cuts) {
    const range = inspect(messages, cut.start, cut.end)
    if (!range || range.ids !== cut.ids) {
      if (!messages.some((m) => m.id === cut.start.messageID || m.id === cut.end.messageID)) missing.push(cut)
      continue
    }
    const { start, end, check } = range
    if (guardRepeat) guardReads(messages, result, start, end)
    if (delivery === 'receipt') {
      if (check) {
        // Never demonstrate a long send call in the next preflight prompt.
        result.fill(null, start.next, end.next)
        result[check.index] = { ...messages[check.index], content: [check.calls[0]] }
        result[check.index + 1] = {
          ...messages[check.index + 1],
          content: [{ ...check.results[0], result: { type: 'text', value: knowledge(cut) } }],
        }
        continue
      }
      // Retain real control pairs, but never the rewind step's text or reasoning.
      // Seeing its own successful tool action can prevent a model from doing it again.
      result.fill(null, start.next, end.index)
      const rewind = messages[end.index]
      result[end.index] = {
        role: 'assistant',
        id: rewind.id,
        content: [
          { ...end.calls[0], input: { message: cut.message } },
        ],
      }
      const receipt = messages[end.index + 1]
      result[end.index + 1] = {
        ...receipt,
        content: [{
          ...end.results[0],
          result: {
            type: 'text',
            value: 'Rewind #' + cut.number + ' succeeded. Checkpoint closed. ' +
              'Your message above is the record of completed work. Use its evidence now. ' +
              'Continue with the next unfinished action. Do not repeat this exploration.',
          },
        }],
      }
      continue
    }
    const receipt = messages[start.next - 1]
    const part = receipt.content[0]
    result[start.next - 1] = {
      ...receipt,
      content: [{ ...part, result: { type: 'text', value: knowledge(cut) } }],
    }
    result.fill(null, start.next, end.next)
  }
  if (missing.length && result[0]) result[0] = restoreSummary(result[0], missing)
  return result.filter(Boolean)
}
