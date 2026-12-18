import { isAbsolute } from 'node:path'
import { categoryOf, command, initial, project } from './src/timeline.js'
import { metrics, report } from './src/metrics.js'
import { watch } from './src/diagnostics.js'
import { confirmed } from './src/rpc.js'

// Product guidance: the judgment text of the real-usage policy (section 4)
// and the future-message text (section 3), verbatim, plus one compact
// sentence keeping the Evidence/Knowledge/Benefit considerations. No fixed
// template, hypothesis enumeration, pre-note review reasoning or token
// targets. Appended as one stable SystemPart at the end of the system
// prompt so the cached prefix never changes between requests (CR-02).
const guidance = [
  'Use a checkpoint before substantial read-only exploration when the resulting knowledge may be more useful than retaining the full exploration history.',
  '',
  'Rewind when the investigation is complete, the necessary knowledge can be preserved, and the discarded history is no longer needed.',
  '',
  'Commit when the original history remains useful or rewinding would provide little benefit.',
  '',
  'Do not rewind merely because a checkpoint exists. Do not perform additional investigation solely to justify a rewind.',
  '',
  'Write a message to your past self that preserves the useful results of the investigation, not the investigation transcript.',
  '',
  'Preserve verified findings, relevant evidence, and the conclusions of reasoning that has already been completed. Include rejected hypotheses and the reasons they were rejected when doing so prevents repeated investigation or deliberation.',
  '',
  'Distinguish established facts from assumptions. Preserve unresolved questions and the next action when relevant.',
  '',
  'Your past self should be able to continue the task without repeating work that has already been completed.',
  '',
  'Do not omit necessary information merely to make the message shorter. Do not reproduce lengthy reasoning or raw investigation history. Use a natural, concise format appropriate to the task.',
  '',
  'Weigh evidence, knowledge and benefit when deciding; no quantitative calculation or separate checklist is required.',
].join('\n')

const reviewQuestions = [
  'Before calling, check three things.',
  'Evidence: What did you verify and where? If deriving a new result from existing evidence, cite that source.',
  'Knowledge: What reusable finding, uncertainty and next action will survive?',
  'Benefit: Can you proceed without the raw data, and will saved work outweigh writing the note and re-reading?',
  'If evidence is missing, investigate first. If knowledge or benefit is too small, use chrono_commit.',
  'Include the evidence and finding in the note. Omit the checklist.',
].join(' ')

const tools = {
  checkpoint: [
    'purpose',
    'Before costly read-only exploration, save one checkpoint. Call alone. Only read, grep and glob are safe until rewind. Skip for short work. No nesting.',
  ],
  rewind: [
    'message',
    'Call alone after useful exploration. Replace exploration with a future note for yourself. Keep verified facts, evidence and locations, rejected alternatives, uncertainty and next action. No private deliberation. Never rolls back files. Continue from the note without repeating work.',
  ],
  commit: [
    null,
    'Call alone to close the checkpoint and keep history if raw context is valuable, savings are small or before side effects. No Git action.',
  ],
}

// Limits are compatibility options: null or 'unlimited' disables them and is
// the default. A positive integer stays a hard ceiling enforced at execute
// time; successful rewinds are never treated as abnormal by themselves.
function limit(value) {
  if (value === undefined || value === null || value === 'unlimited') return null
  if (!Number.isSafeInteger(value) || value < 0) throw Error('Chrono limits must be non-negative integers, null or "unlimited"')
  return value
}

export default {
  id: 'chrono-rewinder',
  async setup(ctx) {
    const {
      diagnostics,
      budget,
      perTurn,
      delivery = 'note',
      guardRepeat = true,
      preflight = false,
      requireRead = true,
      systemGuidance = true,
    } = ctx.options
    if (!['note', 'receipt'].includes(delivery)) throw Error('Unknown Chrono delivery mode')
    const options = { budget: limit(budget), perTurn: limit(perTurn), requireRead, preflight }
    if (typeof preflight !== 'boolean') throw Error('preflight must be a boolean')
    if (typeof requireRead !== 'boolean') throw Error('requireRead must be a boolean')
    const { review = false } = ctx.options
    if (typeof review !== 'boolean') throw Error('review must be a boolean')
    if (typeof guardRepeat !== 'boolean') throw Error('guardRepeat must be a boolean')
    if (typeof systemGuidance !== 'boolean') throw Error('systemGuidance must be a boolean')
    if (diagnostics !== undefined && !isAbsolute(diagnostics)) throw Error('Use an absolute diagnostics path')

    // Only one read/modify/write at a time per session in this plugin host.
    const running = new Map()
    async function transaction(id, fn) {
      const prior = running.get(id) ?? Promise.resolve()
      const job = prior.catch(() => {}).then(async () => {
        const stored = await ctx.storage.get(id)
        const state = stored ?? initial()
        if (state.version !== 1 || !Array.isArray(state.cuts)) throw Error('Unsupported Chrono state')
        const before = JSON.stringify(state)
        const value = fn(state)
        if (before !== JSON.stringify(state)) await ctx.storage.set(id, state)
        return value
      })
      running.set(id, job)
      try {
        return await job
      } finally {
        if (running.get(id) === job) running.delete(id)
      }
    }

    const controls = preflight
      ? {
        ...tools,
        rewind: [
          null,
          'Call alone after exploration to check rewind eligibility. No arguments. Do not draft a note until approved.',
        ],
        send: [
          'message',
          'After approval only, call alone with a future note. Include verified evidence and sources, findings, uncertainty and next action. Omit private deliberation.',
        ],
      }
      : tools
    // UI-only confirmation channel: announce each settled cut once per
    // projection, keyed by the rewind/send tool call that produced it. The TUI
    // matches announcements to its pending tool calls by id, so consecutive
    // rewinds never cross-contaminate. Registration and emission are guarded:
    // any failure leaves the projection and rewind behavior untouched.
    let emitConfirmed = null
    if (ctx.rpc && typeof ctx.rpc.register === 'function') {
      try {
        const registration = await ctx.rpc.register(confirmed, {})
        emitConfirmed = registration?.events?.emit ?? null
      } catch {
        // No RPC domain or a failed registration: the preview stays silent.
      }
    }
    const announced = new Map()
    async function announce(sessionID, projected) {
      if (!emitConfirmed) return
      const prior = announced.get(sessionID) ?? 0
      const fresh = (projected?.confirmedCuts ?? []).filter((c) => c.number > prior)
      if (!fresh.length) return
      announced.set(sessionID, Math.max(...fresh.map((c) => c.number)))
      for (const cut of fresh) {
        try {
          await emitConfirmed(['confirmed', {
            sessionID,
            toolCallID: cut.id,
            number: cut.number,
          }])
        } catch {
          // A failed announcement must never surface as a rewind failure.
        }
      }
    }

    await ctx.tool.transform((editor) => {
      for (const [action, [field, description]] of Object.entries(controls)) {
        editor.add({
          name: 'chrono_' + action,
          description: review && action === 'rewind' ? description + ' ' + reviewQuestions : description,
          options: { codemode: false },
          input: {
            type: 'object',
            additionalProperties: false,
            properties: field ? { [field]: { type: 'string', minLength: 1 } } : {},
            required: field ? [field] : [],
          },
          async execute(input, c) {
            let content
            try {
              content = await transaction(c.sessionID, (s) => command(s, action, input, c, options))
            } catch {
              // Static definitions stay visible; a storage failure degrades to a
              // refusal instead of an unrecorded or crashing rewind.
              content = 'Chrono refused: state unavailable. Continue normally.'
            }
            if (diagnostics) {
              await report(diagnostics, {
                action,
                session: c.sessionID,
                messageID: c.messageID ?? null,
                toolID: c.id ?? null,
                refused: content.startsWith('Chrono refused:'),
                category: categoryOf(content),
                repeatRefusal: content.includes('repeated evidence since the previous rewind'),
                receipt: content,
              })
            }
            return { content }
          },
        })
      }
    })

    await ctx.session.hook('prompt', (e) =>
      transaction(e.sessionID, (s) => {
        if (s.turn === e.messageID) return
        s.turn = e.messageID
        s.streak = 0
        if (s.active && !s.pending) {
          delete s.active
          s.blocked++
        }
      }).catch(() => {
        console.warn('chrono-rewinder: could not record prompt')
      }))

    // Opt-in extended diagnostics: read-only session event stream, JSONL sidecar,
    // local-only, 0o600. Recording never alters model input or tool definitions.
    if (diagnostics) watch(diagnostics.replace(/\.jsonl$/i, '') + '.events.jsonl', ctx)

    for (const kind of ['context', 'compaction']) {
      await ctx.session.hook(kind, async (e) => {
        const start = performance.now()
        const projected = await transaction(e.sessionID, (s) => {
          const messages = project(s, e.messages, kind, delivery, guardRepeat === true)
          return {
            messages,
            rewinds: s.cuts.length,
            streak: s.streak,
            blocked: s.blocked,
            active: Boolean(s.active),
            approved: Boolean(s.active?.approval),
            awaitingRead: Boolean(s.active?.requireRead && !s.active.observedRead),
            remaining: options.budget == null ? null : Math.max(0, options.budget - s.cuts.length),
            lastRepeat: s.lastRepeat ?? null,
            lastEvidence: s.cuts.at(-1)?.evidence ?? null,
            // Read-only capture for the confirmation announcement; each cut's
            // end names the tool call the TUI should mark confirmed.
            confirmedCuts: s.cuts.map((c) => ({ id: c.end.id, number: c.number })),
            cuts: diagnostics
              ? s.cuts.map((c) => ({
                number: c.number,
                startMessageID: c.start.messageID,
                endMessageID: c.end.messageID,
                knowledge: c.message,
                evidence: c.evidence ?? null,
              }))
              : [],
          }
        }).catch(() => {
          console.warn('chrono-rewinder: state unavailable, retaining original context')
          return null
        })
        const projectionMs = performance.now() - start
        const before = diagnostics && metrics(e, e.messages)
        if (!projected) return
        // Static tool definitions (CR-02): limits are enforced at execute time
        // by command(), so definitions and their order never change per request.
        if (systemGuidance && Array.isArray(e.system)) {
          e.system.push({ type: 'text', text: guidance })
        }
        const { messages, ...counts } = projected
        if (diagnostics) {
          const kept = new Set(messages.map((m) => m.id))
          const countBefore = e.messages.length
          const removed = e.messages
            .filter((m) => !kept.has(m.id))
            .map((m) => ({
              id: m.id ?? null,
              role: m.role,
              parts: m.content.map((p) =>
                p.type === 'tool-call'
                  ? { type: p.type, name: p.name, input: p.input ?? null }
                  : p.type === 'tool-result'
                    ? {
                      type: p.type,
                      name: p.name,
                      value: typeof p.result?.value === 'string'
                        ? p.result.value
                        : JSON.stringify(p.result ?? null),
                    }
                    : { type: p.type, text: p.text ?? null },
              ),
            }))
          const duplicates = messages.reduce(
            (n, m) =>
              n +
              m.content.filter(
                (p) =>
                  p.type === 'tool-result' &&
                  typeof p.result?.value === 'string' &&
                  p.result.value.startsWith('[Chrono duplicate]'),
              ).length,
            0,
          )
          e.messages = messages
          await report(diagnostics, {
            session: e.sessionID,
            kind,
            delivery,
            guardRepeat,
            systemGuidance,
            ...counts,
            projectionMs,
            messageCount: { before: countBefore, after: messages.length },
            removed,
            duplicates,
            before,
            after: metrics(e, messages),
          })
        } else e.messages = messages
        // Announce settled cuts after the projection is applied; announce()
        // swallows every failure so the projection above is never affected.
        await announce(e.sessionID, projected)
      })
    }
  },
}
