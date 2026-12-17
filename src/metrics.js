import { appendFile } from 'node:fs/promises'
import { header } from './timeline.js'

export function metrics(request, messages) {
  const bytes = {
    system: 0,
    definitions: 0,
    user: 0,
    assistant: 0,
    reasoning: 0,
    call: 0,
    result: 0,
    future: 0,
    control: 0,
    other: 0,
  }
  const add = (key, x) => {
    bytes[key] += Buffer.byteLength(typeof x === 'string' ? x : JSON.stringify(x ?? ''))
  }
  for (const part of request.system ?? []) add('system', part.text ?? part)
  add('definitions', request.tools ?? {})
  for (const m of messages) {
    for (const p of m.content) {
      if (p.type === 'reasoning') add('reasoning', p.text)
      else if (p.type === 'text') add(Object.hasOwn(bytes, m.role) ? m.role : 'other', p.text)
      else if (p.type === 'tool-call') {
        if (['chrono_rewind', 'chrono_send'].includes(p.name) && typeof p.input?.message === 'string') {
          add('future', p.input.message)
          add('control', [p.name, { message: '' }])
        } else add(p.name.startsWith('chrono_') ? 'control' : 'call', [p.name, p.input])
      } else if (p.type === 'tool-result') {
        const v = p.result.type === 'text' ? p.result.value : p.result
        if (
          ['chrono_checkpoint', 'chrono_rewind'].includes(p.name) && typeof v === 'string' &&
          v.startsWith(header)
        ) {
          const pos = v.indexOf('\n') + 1
          add('control', v.slice(0, pos))
          add('future', v.slice(pos))
        } else add(p.name.startsWith('chrono_') ? 'control' : 'result', v)
      } else add('other', p)
    }
  }
  const total = Object.values(bytes).reduce((n, v) => n + v, 0)
  return { bytes, total, estimatedTokens: Math.ceil(total / 4) }
}

export async function report(path, row) {
  if (!path) return
  try {
    await appendFile(path, JSON.stringify({ time: Date.now(), ...row }) + '\n', { mode: 0o600 })
  } catch {
    console.warn('chrono-rewinder: could not append diagnostics')
  }
}
