// Explicit opt-in. The fixture only exposes synthetic inputs.
// Credentials never enter OpenCode, the fixture directory or the report.
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { bias, grade, gradeNote, inputFiles, legacy, prompt as stagePrompt, stages } from './workload.js'
import { fixture, task } from './host.js'
import { withJudgment } from './research-guidance.js'

const modes = {
  preflight:
    'Test preflight first. Call chrono_checkpoint alone, then immediately call chrono_rewind with {} before reading anything. Expect rejection. Next create a fresh checkpoint, read alpha and beta, and call chrono_rewind with {}. Only if approved, send the shared ID, evidence, delay and next action using the offered tool. Then read verdict.',
  directed:
    'Call chrono_checkpoint alone before reading alpha. After reading alpha and beta, call chrono_rewind alone with the shared ID, evidence, delay and next action. Only then read verdict.',
  baseline: '',
  consolidation:
    'After reading alpha and beta, write a short evidence note with the shared ID, delay and next action before reading verdict. Retain the original context.',
  guided:
    'Consider a checkpoint before reading noisy logs. If evidence can replace raw logs, rewind with evidence and next action. Otherwise commit. Choose based on expected benefit.',
  autonomous: '',
}
const pipeline = process.argv.includes('--pipeline')
const long = process.argv.includes('--long')
const xhigh = process.argv.includes('--xhigh')
const effort = xhigh ? 'xhigh' : 'low'
const maxTokens = xhigh ? 32768 : 1536
const flags = new Set([
  '--long',
  '--receipt',
  '--guard',
  '--xhigh',
  '--pipeline',
  '--require-read',
  '--review',
])
const requireRead = process.argv.includes('--require-read') || process.env.CHRONO_REQUIRE_READ === '1'
const review = process.argv.includes('--review') || process.env.CHRONO_REVIEW === '1'
const delivery = process.argv.includes('--receipt') ? 'receipt' : 'note'
const guardRepeat = process.argv.includes('--guard') || process.env.CHRONO_GUARD === '1'
const selected = process.argv.slice(2).filter((x) => !flags.has(x))
if (!selected.length || selected.some((name) => !Object.hasOwn(modes, name))) {
  throw Error('Explicitly choose modes: directed baseline consolidation guided autonomous preflight')
}

if (pipeline && (long || !xhigh || selected.some((m) => !['baseline', 'directed', 'guided', 'autonomous'].includes(m)))) {
  throw Error('Use --pipeline --xhigh with baseline, directed or guided')
}
if ((requireRead || review) && (!pipeline || selected.includes('baseline'))) {
  throw Error('Use --require-read and --review with --pipeline --xhigh directed or guided')
}
const config = JSON.parse(await readFile(join(homedir(), '.config/opencode/opencode.jsonc'), 'utf8'))
const { baseURL, apiKey } = config.providers.omlx.settings
const model = process.env.CHRONO_MODEL || config.model.slice('omlx/'.length)
if (new URL(baseURL).origin !== process.env.CHRONO_ORIGIN) {
  throw Error('Set CHRONO_ORIGIN to the trusted oMLX origin')
}
const call = async (path, data, signal) => {
  const response = await fetch(new URL(path, baseURL), {
    method: data ? 'POST' : 'GET',
    redirect: 'error',
    signal: AbortSignal.any([
      AbortSignal.timeout(xhigh && path === '/v1/chat/completions' ? 1500000 : 240000),
      ...(signal ? [signal] : []),
    ]),
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: data && JSON.stringify(data),
  })
  if (!response.ok) {
    const detail = await response.text()
    throw Error('oMLX ' + path + ' HTTP ' + response.status + ' ' + detail.slice(0, 800))
  }
  return response
}

async function status() {
  const {
    version,
    active_requests,
    waiting_requests,
    model_memory_used,
    total_cached_tokens,
    total_requests,
    avg_generation_tps,
    avg_prefill_tps,
  } = await (await call('/api/status')).json()
  return {
    version,
    active_requests,
    waiting_requests,
    model_memory_used,
    total_cached_tokens,
    total_requests,
    avg_generation_tps,
    avg_prefill_tps,
  }
}

async function measure(body) {
  const { messages, tools } = body
  const chat_template_kwargs = { ...body.chat_template_kwargs, reasoning_effort: effort }
  const tokenize = async (
    msgs,
    defs = tools,
  ) => (await (await call('/v1/tokenize', { model, messages: msgs, tools: defs, chat_template_kwargs }))
    .json())
  const raw = await tokenize(messages)
  if (pipeline) return { templateTokens: raw.count, ids: raw.tokens }
  const sizes = {}
  // One-factor removal deltas include template overhead and may not sum.
  for (
    const [key, predicate] of Object.entries({
      reasoning: (m) => m.reasoning_content || m.reasoning,
      user: (m) => m.role === 'user',
      system: (m) => m.role === 'system',
      assistant: (m) => m.role === 'assistant' && m.content,
      result: (m) =>
        m.role === 'tool' && !m.content?.startsWith?.('[Chrono') && !m.content?.startsWith?.('[chrono:') &&
        !m.content?.startsWith?.('Rewind #'),
      future: (m) => m.role === 'tool' && m.content?.startsWith?.('[Chrono'),
      noteArgument: (m) =>
        m.tool_calls?.some((c) => ['chrono_rewind', 'chrono_send'].includes(c.function.name)),
      args: (m) => m.tool_calls?.length,
    })
  ) {
    if (!messages.some(predicate)) {
      sizes[key] = 0
      continue
    }
    const changed = messages.map((m) =>
      !predicate(m)
        ? m
        : key === 'reasoning'
        ? { ...m, reasoning_content: undefined, reasoning: undefined }
        : ['args', 'noteArgument'].includes(key)
        ? {
          ...m,
          tool_calls: m.tool_calls.map((c) => ({ ...c, function: { ...c.function, arguments: '{}' } })),
        }
        : { ...m, content: '' }
    )
    sizes[key] = raw.count - (await tokenize(changed)).count
  }
  sizes.definitions = raw.count - (await tokenize(messages, [])).count
  return { templateTokens: raw.count, deltas: sizes, ids: raw.tokens }
}

async function run(mode) {
  const preflight = mode === 'preflight'
  const experiment = process.env.CHRONO_TRIAL
  const context = Number(process.env.CHRONO_CONTEXT || 96000)
  const buffer = Number(process.env.CHRONO_BUFFER || 16000)
  if (![48000, 64000, 96000].includes(context) || !Number.isSafeInteger(buffer) || buffer <= 0 || buffer >= context) {
    throw Error('Invalid experiment context or buffer')
  }
  if (experiment && (!pipeline || !/^[a-zA-Z0-9_-]+$/.test(experiment))) throw Error('Invalid trial')
  const pipelinePath = '.lab/results/' + (experiment ? experiment + '-' : '') + 'xhigh-pipeline-' + mode + (requireRead ? '-require-read' : '') +
    (review ? '-review' : '')
  const before = await status()
  if (before.active_requests || before.waiting_requests) throw Error('Server busy')
  let phase = long ? 'setup' : 'task'
  const steps = []
  let stage = 0
  const scores = []
  const plugin = !['baseline', 'consolidation'].includes(mode)
  const lab = await fixture(async (body, res, index) => {
    if (index > (pipeline ? 60 : long ? 16 : 10)) throw Error('trial step cap')
    const allowed = new Set([
      'read',
      ...(pipeline ? ['save_stage'] : []),
      ...(preflight ? ['chrono_send'] : []),
      ...(plugin ? ['chrono_checkpoint', 'chrono_rewind', 'chrono_commit'] : []),
    ])
    if (
      !body.stream ||
      body.tools?.some((t) => !allowed.has(t.function.name))
    ) {
      throw Error('Unexpected tool set or request kind')
    }
    const start = performance.now()
    const payload = withJudgment({
      ...body,
      model,
      max_tokens: maxTokens,
      temperature: 0,
      reasoning_effort: effort,
      stream_options: { include_usage: true },
    })
    delete payload.max_completion_tokens
    if (pipeline) {
      // OpenCode sizes output against its pre-hook estimate. Respect smaller limits
      // when working near the context ceiling.
      payload.max_tokens = Math.min(maxTokens, body.max_tokens ?? body.max_completion_tokens ?? maxTokens)
    }
    if (process.env.CHRONO_CAPTURE) {
      await appendFile(process.env.CHRONO_CAPTURE, JSON.stringify({ index, stage, request: payload }) + '\n')
    }
    const abort = new AbortController()
    res.once('close', () => abort.abort())
    const response = await call('/v1/chat/completions', payload, abort.signal)
    // Forward headers and heartbeats immediately. Tool deltas stay buffered for validation.
    if (res.destroyed) throw Error('OpenCode disconnected')
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    res.flushHeaders()
    const heartbeat = setInterval(() => res.write(': waiting for validated response\n\n'), 15000)
    res.once('close', () => clearInterval(heartbeat))
    let raw = '', first
    const decoder = new TextDecoder()
    for await (const chunk of response.body) {
      raw += decoder.decode(chunk, { stream: true })
      if (first === undefined && /"(reasoning_content|content|tool_calls)"\s*:\s*("|\[)/.test(raw)) {
        first = Math.round(performance.now() - start)
      }
    }
    raw += decoder.decode()
    if (process.env.CHRONO_CAPTURE) {
      await appendFile(process.env.CHRONO_CAPTURE + '.responses', JSON.stringify({ index, stage, raw }) + '\n')
    }
    const elapsed = Math.round(performance.now() - start)
    const calls = []
    let usage, finish, thinkingBytes = 0, textBytes = 0
    for (const line of raw.split(/\r?\n/)) {
      if (!line.startsWith('data:') || line.includes('[DONE]')) continue
      const chunk = JSON.parse(line.slice(5))
      if (chunk.usage) usage = chunk.usage
      if (chunk.choices?.[0]?.finish_reason) finish = chunk.choices[0].finish_reason
      const delta = chunk.choices?.[0]?.delta
      thinkingBytes += Buffer.byteLength(delta?.reasoning_content ?? '')
      textBytes += Buffer.byteLength(delta?.content ?? '')
      for (const c of delta?.tool_calls ?? []) {
        const t = calls[c.index ?? 0] ??= { name: '', args: '' }
        t.name += c.function?.name ?? ''
        t.args += c.function?.arguments ?? ''
      }
    }
    if (calls.some((c) => !allowed.has(c.name))) throw Error('Unexpected model action')
    const actions = calls.map((c) => {
      const args = JSON.parse(c.args || '{}')
      if (c.name === 'read') args.path = String(args.path).split('/').at(-1)
      if (c.name === 'read') {
        return {
          name: 'read',
          path: (pipeline ? inputFiles : ['alpha.txt', 'beta.txt', 'verdict.txt']).includes(args.path)
            ? args.path
            : 'denied',
          offset: args.offset,
          limit: args.limit,
        }
      }
      if (pipeline && c.name === 'chrono_rewind') {
        const message = args.message ?? ''
        return {
          name: c.name,
          noteBytes: Buffer.byteLength(message),
          ...gradeNote(stage, message),
        }
      }
      if (preflight && c.name === 'chrono_rewind') {
        return {
          name: c.name,
          argumentBytes: Buffer.byteLength(c.args),
          noteBytes: Buffer.byteLength(args.message ?? ''),
        }
      }
      if (c.name === 'chrono_rewind' || c.name === 'chrono_send') {
        return {
          name: c.name,
          noteBytes: Buffer.byteLength(args.message ?? ''),
          hasID: /739/.test(args.message),
          hasDelay: /17/.test(args.message),
          hasNext: /verdict/i.test(args.message),
        }
      }
      return { name: c.name }
    })
    const step = {
      phase,
      stage: stage || undefined,
      finish,
      effort: payload.reasoning_effort,
      maxTokens: payload.max_tokens,
      clientEffort: body.reasoning_effort ?? null,
      canSend: preflight ? !!body.tools?.some((t) => t.function.name === 'chrono_send') : undefined,
      duplicates: body.messages.filter((m) =>
        m.role === 'tool' && m.content?.startsWith?.('[Chrono duplicate]')
      ).length,
      compacted: body.messages.some((m) => m.content?.startsWith?.('<conversation-checkpoint>')),
      summaryRequest: !body.tools?.length,
      actions,
      elapsed,
      first,
      thinkingBytes,
      textBytes,
      timing: Object.fromEntries(
        Object.entries(usage ?? {}).filter(([k, v]) =>
          typeof v === 'number' && /time|duration|ttft|tps/.test(k)
        ),
      ),
      input: usage?.prompt_tokens,
      output: usage?.completion_tokens,
      cached: usage?.prompt_tokens_details?.cached_tokens,
      reasoning: usage?.completion_tokens_details?.reasoning_tokens,
    }
    steps.push(step)
    if (pipeline) {
      await mkdir('.lab/results', { recursive: true })
      await writeFile(pipelinePath + '.partial', JSON.stringify({ steps, scores }))
    }
    console.log(mode, index, JSON.stringify(step))
    res.end(raw)
  }, {
    pipeline,
    context,
    recordSaves: Boolean(experiment),
    restricted: true,
    plugin,
    delivery,
    guardRepeat,
    requireRead: requireRead || preflight,
    review: review || preflight,
    preflight,
    effort: xhigh ? effort : undefined,
    model,
    size: long ? 620 : 28,
    compaction: pipeline
      ? { background: false, ...(experiment ? { buffer } : {}) }
      : long
      ? { background: false, keep: { tokens: 15000 }, buffer: 87500 }
      : { background: false, keep: { tokens: 0 } },
  })
  try {
    let session
    if (long) {
      session = (await lab.run('Keep audit batch ORBIT for later. Reply only ACK. No tools.')).session
      const ledger = Array.from(
        { length: 950 },
        (_, i) => 'Archive row ' + (1000 + i) + ' | closed | review complete.',
      ).join('\n')
      await lab.run(
        'Archived reference for batch ORBIT. No action needed.\n' + ledger +
          '\nAll entries closed. Reply only ACK. No tools.',
        session,
        xhigh ? 3200000 : 480000,
      )
      if (!steps.at(-1).compacted || steps.at(-1).input <= 8000) {
        throw Error('Expected a real compaction with more than 8000 retained tokens')
      }
      await lab.configure({ background: false, keep: { tokens: 15000 } })
      phase = 'task'
    }
    const start = performance.now()
    if (pipeline) {
      const dest = pipelinePath + '.json'
      await mkdir('.lab/results', { recursive: true })
      const savePipeline = async (result, elapsed, after) => {
        const rows = result.rows.map(({ session: _session, time: _time, ...row }) => row)
        await writeFile(
          dest,
          JSON.stringify(
            {
              pipeline,
              experiment,
              context,
              buffer: experiment ? buffer : undefined,
              mode,
              effort,
              maxTokens,
              model,
              delivery,
              guardRepeat,
              requireRead,
              review,
              temperature: 0,
              before,
              after,
              elapsed,
              scores,
              steps,
              rows,
              complete: scores.length === stages && scores.every((s) => s.saved),
              correct: scores.length === stages && scores.every((s) => s.correct),
            },
            null,
            2,
          ),
        )
      }
      let result, elapsed
      const wallStart = Date.now()
      const order = (process.env.CHRONO_ORDER ?? '1,2,3,4,5,6').split(',').map(Number)
      if (order.length !== stages || order[0] !== 1 || new Set(order).size !== stages ||
        order.some((n) => !Number.isInteger(n) || n < 1 || n > stages)) throw Error('Invalid stage order')
      for (const stageNumber of order) {
        stage = stageNumber
        const since = performance.now()
        await writeFile(join(lab.cwd, 'current'), String(stage))
        const fresh = process.env.CHRONO_FRESH === '1'
        const prompt = (fresh && stage !== 1 ? 'The fixed pipeline bias for every stage is ' + bias + '. ' : '') +
          stagePrompt(stage, mode === 'directed', mode === 'guided')
        result = await lab.run(prompt, fresh ? undefined : session, 3600000)
        session = result.session
        const score = {
          stage,
          ...await grade(lab.cwd, stage),
          elapsed: Math.round(performance.now() - since),
        }
        if (experiment) {
          const saves = await readFile(join(lab.cwd, 'saves.jsonl'), 'utf8').catch(() => '')
          const records = saves.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line))
          const valid = records.filter((entry) => {
            const match = /^export const stage([1-6])\s*=\s*x\s*=>\s*x\s*\*\s*(\d+)\s*\+\s*(\d+);?$/.exec(entry.source)
            return match && Number(match[1]) === entry.stage
          })
          score.saves = valid.map(({ stage: n, source, time }) => ({ stage: n, timeMs: time - wallStart, correct: source === 'export const stage' + n + ' = x => x * ' + legacy(n).factor + ' + ' + legacy(n).offset + ';' }))
        }
        scores.push(score)
        elapsed = Math.round(performance.now() - start)
        console.log(mode, score)
        await savePipeline(result, elapsed)
      }
      const after = await status()
      await savePipeline(result, elapsed, after)
      for (const [i, request] of result.requests.entries()) {
        steps[i].templateTokens = (await measure(request)).templateTokens
      }
      await savePipeline(result, elapsed, after)
      return
    }
    const prompt = [
      task,
      long &&
      'Each log has exactly 622 lines. Read both in full once. The shared ID is the only three-digit job. Include the prior batch code with your answer.',
      modes[mode],
    ].filter(Boolean).join(' ')
    const result = await lab.run(prompt, session, xhigh ? 5400000 : 720000)
    const elapsed = Math.round(performance.now() - start)
    const after = await status()
    const final = result.events.filter((e) => e.type === 'text').at(-1)?.part.text ?? ''
    const correct = (!long || /ORBIT/i.test(final)) && /\bJOB-739\b/i.test(final) &&
      /\b51\s*ms\b/i.test(final)
    const actions = steps.flatMap((s) => s.actions)
    const complete = ['alpha.txt', 'beta.txt', 'verdict.txt'].every((file) =>
      actions.some((a) => a.path === file)
    )
    console.log(mode, { correct, complete, elapsed })
    const save = async () => {
      const rows = result.rows.map(({ session: _session, time: _time, ...row }) => row)
      const summary = {
        long,
        preflight,
        effort,
        maxTokens,
        temperature: 0,
        mode,
        delivery,
        guardRepeat,
        model,
        before,
        after,
        elapsed,
        correct,
        complete,
        steps,
        rows,
      }
      await mkdir('.lab/results', { recursive: true })
      await writeFile(
        '.lab/results/' + (xhigh ? 'xhigh-' : '') + (long ? 'long-' : '') + mode +
          (plugin && delivery === 'receipt' ? '-receipt' : '') +
          (plugin && guardRepeat ? '-guard' : '') + '.json',
        JSON.stringify(summary, null, 2),
      )
    }
    await save()
    let prev = []
    for (const [i, request] of result.requests.entries()) {
      const { ids, ...stats } = await measure(request)
      let commonPrefix = 0
      while (commonPrefix < prev.length && prev[commonPrefix] === ids[commonPrefix]) commonPrefix++
      prev = ids
      Object.assign(steps[i], stats, { commonPrefix })
    }
    await save()
  } finally {
    await lab.close()
  }
}
for (const mode of selected) await run(mode)
