import { report } from './metrics.js'

// Opt-in, local-only event diagnostics. Read-only subscription: recording never
// touches model input, tool definitions or session state. Server-reported
// figures are kept verbatim; KV-dedicated memory stays unmeasured (CR-00).
const types = [
  'session.step.started',
  'session.step.first-token',
  'session.step.ended',
  'session.step.failed',
  'session.reasoning.ended',
  'session.tool.input.started',
  'session.tool.called',
  'session.tool.success',
  'session.tool.failed',
  'session.compaction.started',
  'session.compaction.ended',
  'session.compaction.failed',
]

const usage = (d) => ({
  input: d.tokens?.input ?? null,
  output: d.tokens?.output ?? null,
  reasoning: d.tokens?.reasoning ?? null,
  cacheRead: d.tokens?.cache?.read ?? null,
  cacheWrite: d.tokens?.cache?.write ?? null,
})

function input(d) {
  const text = JSON.stringify(d.input ?? {})
  return text.length > 2000 ? { preview: text.slice(0, 2000), truncated: true } : d.input ?? {}
}

export async function watch(path, ctx) {
  if (!path || typeof ctx?.event?.subscribe !== 'function') return
  try {
    for await (const e of ctx.event.subscribe({ types })) {
      const d = e.data ?? {}
      const row = {
        event: e.type,
        session: d.sessionID ?? null,
        envelope: e.id ?? null,
        created: e.created ?? null,
        messageID: d.assistantMessageID ?? null,
      }
      switch (e.type) {
        case 'session.step.started':
          row.started = d.started ?? null
          row.agent = d.agent ?? null
          row.model = d.model ?? null
          break
        case 'session.step.ended':
          row.finish = d.finish ?? null
          row.tokens = usage(d)
          row.cost = d.cost ?? null
          break
        case 'session.step.failed':
          row.error = d.error ?? null
          row.tokens = usage(d)
          row.cost = d.cost ?? null
          break
        case 'session.reasoning.ended':
          row.ordinal = d.ordinal ?? null
          row.text = d.text ?? null
          break
        case 'session.tool.input.started':
          row.toolID = d.id ?? null
          row.name = d.name ?? null
          break
        case 'session.tool.called':
          row.toolID = d.id ?? null
          row.executed = d.executed ?? null
          row.input = input(d)
          break
        case 'session.tool.success':
          row.toolID = d.id ?? null
          row.executed = d.executed ?? null
          break
        case 'session.tool.failed':
          row.toolID = d.id ?? null
          row.executed = d.executed ?? null
          row.error = d.error ?? null
          break
        case 'session.compaction.started':
          row.reason = d.reason ?? null
          break
        case 'session.compaction.ended':
          row.reason = d.reason ?? null
          row.tokens = usage(d)
          row.cost = d.cost ?? null
          row.summaryBytes = Buffer.byteLength(d.text ?? '')
          break
        case 'session.compaction.failed':
          row.reason = d.reason ?? null
          row.error = d.error ?? null
          break
      }
      await report(path, row)
    }
  } catch {
    console.warn('chrono-rewinder: diagnostics event stream unavailable')
  }
}