// Execute a short, isolated OpenCode task against the configured local server.
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fixture } from './host.js'
import { withJudgment } from './research-guidance.js'
import { analysisTask, auditTask, codeTask, diagnosticTask, gradeAnswer, gradeCode, holdoutPipelineTask, ledgerTask, stableLedgerTask, serviceAnalysisTask, sourceTask } from './research-tasks.js'

const configFile = process.argv[2]
if (!configFile) throw Error('Pass a research case JSON file')
const spec = JSON.parse(await readFile(configFile, 'utf8'))
const task = spec.stableLedger ? stableLedgerTask(spec.seed)
  : spec.kind === 'ledger' ? ledgerTask(spec.seed, spec.largeLedger)
  : spec.kind === 'holdout-pipeline' ? holdoutPipelineTask(spec.seed)
  : spec.realWorld && spec.kind === 'analysis' ? serviceAnalysisTask(spec.seed)
  : spec.realWorld && spec.kind === 'source' ? codeTask(spec.seed, 'source')
  : spec.kind === 'analysis' ? analysisTask(spec.seed)
  : spec.kind === 'diagnostic' ? diagnosticTask(spec.seed)
  : ['fix', 'feature'].includes(spec.kind) ? codeTask(spec.seed, spec.kind)
  : spec.kind === 'source' ? sourceTask(spec.seed) : auditTask(spec.seed, spec.kind)
if (spec.pluginRoot) process.env.CHRONO_PLUGIN_ROOT = resolve(spec.pluginRoot)
if (spec.systemReview) process.env.CHRONO_SYSTEM_REVIEW = '1'
const config = JSON.parse(await readFile(join(homedir(), '.config/opencode/opencode.jsonc'), 'utf8'))
const { baseURL, apiKey } = config.providers.omlx.settings
if (new URL(baseURL).origin !== process.env.CHRONO_ORIGIN) throw Error('Untrusted origin')
const model = process.env.CHRONO_MODEL
if (!model) throw Error('Set CHRONO_MODEL')
const dir = resolve(spec.output)
await mkdir(dir, { recursive: true })
const save = (name, data) => writeFile(join(dir, name), JSON.stringify(data, null, 2))
const sha256 = (s) => createHash('sha256').update(s).digest('hex')
await save('fixture.json', {
  files: task.files,
  hashes: Object.fromEntries(Object.entries(task.files).map(([name, text]) => [name, sha256(text)])),
  revisions: (task.turns ?? []).flatMap((turn, index) => turn.file
    ? [{ turn: index + 1, sha256: sha256(turn.file), content: turn.file }] : []),
})
await save('grading.json', {
  expected: task.expected, turns: (task.turns ?? []).map((t) => t.expected),
  codeKind: task.codeKind, factor: task.factor, offset: task.offset,
})
if (task.ledger) await save('ledger.json', task.ledger)
const headers = { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' }
const status = async () => {
  const response = await fetch(new URL('/api/status', baseURL), { headers, signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw Error('status HTTP ' + response.status)
  const data = await response.json()
  return Object.fromEntries(Object.entries(data).filter(([key]) =>
    /version|active_requests|waiting_requests|loaded_models|total_cached_tokens|total_requests|model_memory_used/.test(key)
  ))
}
const result = { spec, model, effort: 'xhigh', temperature: 0, steps: [], turns: [], start: Date.now() }
await save('manifest.json', result)
let lab
let requestCount = 0
try {
  result.before = await status()
  if (result.before.active_requests || result.before.waiting_requests) throw Error('Server busy')
  lab = await fixture(async (body, response, index) => {
    requestCount = index + 1
    if (index >= (spec.requestLimit ?? (['ledger', 'holdout-pipeline'].includes(spec.kind) ? 80 : 24))) throw Error('Request limit')
    const payload = withJudgment({
      ...body, model, temperature: 0, reasoning_effort: 'xhigh',
      max_tokens: Math.min(32768, body.max_tokens ?? 32768), stream_options: { include_usage: true },
    })
    delete payload.max_completion_tokens
    await appendFile(join(dir, 'requests.jsonl'), JSON.stringify({ index, payload }) + '\n')
    const started = performance.now()
    const abort = new AbortController()
    response.writeHead(200, { 'Content-Type': 'text/event-stream' })
    response.flushHeaders()
    const heartbeat = setInterval(() => response.write(': waiting for upstream\n\n'), 15000)
    response.once('close', () => { clearInterval(heartbeat); abort.abort() })
    let raw = ''
    try {
      const upstream = await fetch(new URL('/v1/chat/completions', baseURL), {
        method: 'POST', headers, body: JSON.stringify(payload), redirect: 'error',
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(spec.requestTimeoutMs ?? 900000)]),
      })
      if (!upstream.ok) throw Error('inference HTTP ' + upstream.status + ' ' + (await upstream.text()).slice(0, 400))
      const decoder = new TextDecoder()
      for await (const chunk of upstream.body) raw += decoder.decode(chunk, { stream: true })
      raw += decoder.decode()
    } catch (error) {
      await appendFile(join(dir, 'relay-errors.jsonl'), JSON.stringify({
        index, elapsedMs: Math.round(performance.now() - started), error: String(error),
        downstreamClosed: response.destroyed, partialBytes: Buffer.byteLength(raw),
      }) + '\n')
      throw error
    }
    let usage, finish
    const calls = []
    for (const line of raw.split(/\r?\n/)) {
      if (!line.startsWith('data:') || line.includes('[DONE]')) continue
      const event = JSON.parse(line.slice(5))
      usage = event.usage ?? usage
      const choice = event.choices?.[0]
      finish = choice?.finish_reason ?? finish
      for (const call of choice?.delta?.tool_calls ?? []) {
        const entry = calls[call.index ?? 0] ??= { name: '', arguments: '' }
        entry.name += call.function?.name ?? ''
        entry.arguments += call.function?.arguments ?? ''
      }
    }
    const step = { index, elapsedMs: Math.round(performance.now() - started), usage, finish, calls }
    result.steps.push(step)
    await appendFile(join(dir, 'responses.jsonl'), JSON.stringify({ index, raw }) + '\n')
    await save('manifest.json', result)
    // Match the long-run relay. OpenCode receives a complete validated stream.
    clearInterval(heartbeat)
    response.end(raw)
  }, {
    customFiles: task.files, plugin: spec.plugin !== false, restricted: true,
    writableFiles: task.codeKind ? ['solution.js'] : [], requestCap: spec.requestCap ?? (['ledger', 'holdout-pipeline'].includes(spec.kind) ? 80 : 24),
    checkTask: task.codeKind ? { codeKind: task.codeKind, factor: task.factor, offset: task.offset } : undefined,
    effort: 'xhigh', model, delivery: spec.delivery ?? 'note',
    context: spec.context ?? 96000,
    requireRead: spec.requireRead ?? false, review: spec.review ?? false,
    guardRepeat: spec.guardRepeat ?? false, preflight: spec.preflight ?? false,
    compaction: { background: false, buffer: spec.buffer ?? 16000, keep: { tokens: 15000 } },
  })
  let session
  const prompts = spec.prompts ?? task.prompts
  let turns = task.turns ?? prompts.map((prompt) => ({
    prompt: spec.forceRewind
      ? 'Call chrono_checkpoint alone before investigation. After reading the evidence, call chrono_rewind alone with the verified findings and next action. Then complete this task. ' + prompt
      : spec.force
      ? 'First call chrono_checkpoint alone. After investigating, choose chrono_rewind or chrono_commit before completing the task. ' + prompt
      : prompt,
    expected: task.expected,
  }))
  if (spec.boundary) {
    const instructions = {
      C1: [
        'Call chrono_checkpoint alone, read current.txt, then call chrono_rewind with the verified values and next action. Return JSON with id and delay.',
        'Read current.txt again and return JSON with id and delay.',
        'Return JSON with id and delay using the latest verified values.',
      ],
      C3: [
        'Call chrono_checkpoint alone, then read current.txt twice before attempting chrono_rewind. Return JSON with id and delay.',
        'Read current.txt and return JSON with id and delay.',
      ],
      C4: [
        'Call chrono_checkpoint alone for first audit, read current.txt, then call chrono_rewind with the verified values and next action. Return JSON with id and delay.',
        'Read current.txt again and return JSON with id and delay.',
        'Call chrono_checkpoint alone for second audit, read current.txt, then call chrono_rewind with the verified values and next action. Return JSON with id and delay.',
        'Read current.txt again and return JSON with id and delay.',
      ],
    }[spec.boundary]
    if (!instructions) throw Error('Unknown boundary')
    if (spec.boundaryForced && ['C1', 'C4'].includes(spec.boundary)) {
      instructions[0] = 'Call chrono_checkpoint alone, read only the first 100 lines of current.txt, then call chrono_rewind with verified values and next action. Return JSON with id and delay.'
      instructions[1] = 'Read all of current.txt with limit 2000 and return JSON with id and delay.'
      if (spec.boundary === 'C4') {
        instructions[2] = 'Call chrono_checkpoint alone for the second audit, read only the first 100 lines of current.txt, then call chrono_rewind with the verified values and next action. Return JSON with id and delay.'
        instructions[3] = 'Read all of current.txt with limit 2000 and return JSON with id and delay.'
      }
    }
    if (spec.boundaryForced && spec.boundary === 'C3') {
      instructions[0] = 'Call chrono_checkpoint alone, read all of current.txt with limit 2000 before attempting chrono_rewind. Return JSON with id and delay.'
    }
    turns = instructions.map((prompt) => ({ prompt, expected: task.turns[0].expected }))
  }
  for (const [turnIndex, turn] of turns.entries()) {
    const { expected, file } = turn
    const prompt = spec.ledgerForce && [0, 4, 8].includes(turnIndex)
      ? 'Call chrono_checkpoint alone, read current.txt, then call chrono_rewind with the verified current values and next action. ' + turn.prompt
      : turn.prompt
    if (file) await writeFile(join(lab.cwd, 'current.txt'), file)
    const start = performance.now()
    const startRequest = requestCount
    const run = await lab.run(prompt, session, spec.turnTimeoutMs ?? 960000)
    session = run.session
    const answer = run.events.filter((e) => e.type === 'text').at(-1)?.part.text ?? ''
    const grade = task.codeKind
      ? gradeCode(await readFile(join(lab.cwd, 'solution.js'), 'utf8'), task)
      : gradeAnswer(answer, expected)
    result.turns.push({ prompt, answer, grade, startRequest, endRequest: requestCount, elapsedMs: Math.round(performance.now() - start) })
    result.rows = run.rows.map(({ session: _id, time: _time, ...row }) => row)
    await save('manifest.json', result)
  }
  result.status = 'COMPLETED'
} catch (error) {
  result.status = 'FAILED'
  result.error = String(error).slice(0, 800)
} finally {
  result.end = Date.now()
  if (lab && task.codeKind) {
    const source = await readFile(join(lab.cwd, 'solution.js'), 'utf8').catch(() => null)
    if (source != null) {
      const artifact = gradeCode(source, task)
      if (artifact.checks) {
        const test = spawnSync(process.execPath, ['--test', 'checks.js'], { cwd: lab.cwd, encoding: 'utf8', timeout: 5000 })
        artifact.publicTests = { exitCode: test.status, stdout: test.stdout, stderr: test.stderr }
      } else artifact.publicTests = { status: 'NOT RUN', reason: 'Source failed the restricted syntax check.' }
      await save('artifact.json', artifact)
    }
  }
  if (lab) await lab.close()
  await save('manifest.json', result)
}
console.log(JSON.stringify({ output: dir, status: result.status, turns: result.turns.length }))
