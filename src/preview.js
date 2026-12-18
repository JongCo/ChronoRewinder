// Pure preview state machine shared by the TUI entry and the tests: no
// solid-js, no JSX, no I/O. Every update returns a fresh object so the caller
// can swap it into a reactive store without mutating anything in place.
// The TUI renders `apply(event, state)` results; rewind behavior never reads
// this module, so preview logic cannot influence projection.
export const FIELD = {
  chrono_rewind: 'message',
  chrono_send: 'message',
  chrono_checkpoint: 'purpose',
}

export const LIMITS = {
  history: 8, // tool calls kept per TUI lifetime
  preview: 3, // recent entries rendered per session
  noteHeight: 12, // tallest live note scrollbox
  wrapWidth: 100, // conservative wrap width for the note body
}

export const STATUS = {
  drafting: 'Drafting',
  ready: 'Ready',
  confirmed: 'Rewind Confirmed',
}

export const initial = () => ({
  calls: {}, // tool-call id -> { sessionID, name, field, status, raw, text, outcome }
  order: [], // tool-call ids in arrival order, capped at LIMITS.history
  purposes: {}, // sessionID -> latest checkpoint purpose
  numbers: {}, // tool-call id -> confirmed cut number
})

function track(order, id) {
  return [...order.filter((x) => x !== id), id].slice(-LIMITS.history)
}

function decodeEscape(next) {
  switch (next) {
    case 'n': return '\n'
    case 't': return '\t'
    case 'r': return '\r'
    case 'b': return '\b'
    case 'f': return '\f'
    case '"': return '"'
    case '\\': return '\\'
    case '/': return '/'
    default: return next // unknown escape: keep the character verbatim
  }
}

// Lenient extraction of one string field from a partially streamed JSON
// input: finds the key, scans the string value with escape handling and
// stops as soon as the closing quote has not arrived yet. Never throws;
// returns null when the key or the opening quote is missing.
export function extract(raw, field) {
  const key = '"' + field + '"'
  const at = String(raw ?? '').indexOf(key)
  if (at < 0) return null
  let i = at + key.length
  while (i < raw.length && /[\s:]/.test(raw[i])) i++
  if (raw[i] !== '"') return null
  i++
  let out = ''
  while (i < raw.length) {
    const ch = raw[i]
    if (ch === '\\') {
      const next = raw[i + 1]
      if (next === undefined) return out
      out += decodeEscape(next)
      i += 2
      continue
    }
    if (ch === '"') return out
    out += ch
    i++
  }
  return out
}

// Greedy word wrap with hard splits for over-long words.
export function wrap(text, width) {
  const lines = []
  for (const paragraph of String(text ?? '').split('\n')) {
    if (!paragraph.length) {
      lines.push('')
      continue
    }
    let line = ''
    for (const word of paragraph.split(' ')) {
      let rest = word
      while (rest.length > width) {
        if (line) {
          lines.push(line)
          line = ''
        }
        lines.push(rest.slice(0, width))
        rest = rest.slice(width)
      }
      if (!line.length) line = rest
      else if (line.length + 1 + rest.length <= width) line += ' ' + rest
      else {
        lines.push(line)
        line = rest
      }
    }
    lines.push(line)
  }
  return lines
}

// Refusal detection mirrors the server's refuse() string, so the preview
// flags a refusal as a non-success without inventing its own signal.
export function outcomeOf(content) {
  const text = Array.isArray(content)
    ? content.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('')
    : typeof content === 'string' ? content : ''
  return text.startsWith('Chrono refused:') ? 'refused' : 'done'
}

function patch(state, id, fields) {
  return { ...state.calls, [id]: { ...state.calls[id], ...fields } }
}

// One native event -> a new state object. Unknown or irrelevant events are
// returned unchanged; every branch is defensive against missing fields.
export function apply(event, state) {
  const type = event?.type
  const data = event?.data ?? {}
  if (type === 'session.tool.input.started') {
    const field = FIELD[data.name]
    if (!field || !data.id) return state
    return {
      ...state,
      calls: {
        ...state.calls,
        [data.id]: {
          sessionID: data.sessionID,
          name: data.name,
          field,
          status: STATUS.drafting,
          raw: '',
          text: '',
          outcome: '',
        },
      },
      order: track(state.order, data.id),
    }
  }
  if (type === 'session.tool.input.delta') {
    const entry = state.calls[data.id]
    if (!entry || typeof data.delta !== 'string') return state
    const raw = entry.raw + data.delta
    return { ...state, calls: patch(state, data.id, { raw, text: extract(raw, entry.field) ?? entry.text }) }
  }
  if (type === 'session.tool.input.ended') {
    const entry = state.calls[data.id]
    if (!entry) return state
    let value = null
    try {
      value = JSON.parse(data.text)?.[entry.field]
    } catch {
      value = extract(data.text, entry.field)
    }
    const done = typeof value === 'string' ? value : entry.text ?? ''
    const purposes =
      entry.name === 'chrono_checkpoint'
        ? { ...state.purposes, [entry.sessionID]: done }
        : state.purposes
    return { ...state, purposes, calls: patch(state, data.id, { text: done, status: STATUS.ready }) }
  }
  if (type === 'session.tool.success') {
    const entry = state.calls[data.id]
    if (!entry) return state
    return { ...state, calls: patch(state, data.id, { outcome: outcomeOf(data.content) }) }
  }
  if (type === 'session.tool.failed') {
    const entry = state.calls[data.id]
    if (!entry || !data.id) return state
    return { ...state, calls: patch(state, data.id, { outcome: 'failed' }) }
  }
  if (type === 'rpc.chrono-rewinder.confirmed') {
    const { toolCallID, number } = data
    if (!toolCallID || typeof number !== 'number') return state
    const numbers = { ...state.numbers, [toolCallID]: number }
    // Only calls the preview actually observed become Rewind Confirmed; an
    // announcement for an unknown id is recorded as a number alone.
    if (!state.calls[toolCallID]) return { ...state, numbers }
    return { ...state, numbers, calls: patch(state, toolCallID, { status: STATUS.confirmed }) }
  }
  return state
}