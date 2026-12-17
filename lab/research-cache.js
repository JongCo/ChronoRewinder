// Fixed-input cache experiment. Input is an actual OpenCode request capture.
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const [capture, output] = process.argv.slice(2)
if (!capture || !output) throw Error('Pass capture JSONL and output directory')
const records = (await readFile(capture, 'utf8')).trim().split('\n').map(JSON.parse)
const record = records.find((r) => (r.request ?? r.payload)?.tools?.some((t) => t.function.name === 'chrono_rewind'))
const base = record?.request ?? record?.payload
if (!base) throw Error('Capture has no Chrono tool definitions')
const config = JSON.parse(await readFile(join(homedir(), '.config/opencode/opencode.jsonc'), 'utf8'))
const { baseURL, apiKey } = config.providers.omlx.settings
if (new URL(baseURL).origin !== process.env.CHRONO_ORIGIN) throw Error('Untrusted origin')
const model = process.env.CHRONO_MODEL
const headers = { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' }
const post = async (path, body) => {
  const response = await fetch(new URL(path, baseURL), {
    method: 'POST', headers, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(900000),
  })
  if (!response.ok) throw Error(path + ' HTTP ' + response.status + ' ' + (await response.text()).slice(0, 300))
  return response.json()
}
const status = async () => {
  const response = await fetch(new URL('/api/status', baseURL), { headers, signal: AbortSignal.timeout(15000) })
  const data = await response.json()
  return { active: data.active_requests, waiting: data.waiting_requests, cached: data.total_cached_tokens }
}
const tokenize = async (messages, tools) => post('/v1/tokenize', {
  model, messages, tools, chat_template_kwargs: { reasoning_effort: 'xhigh' },
})
await mkdir(output, { recursive: true })
const keep = base.tools
const hide = keep.filter((t) => t.function.name !== 'chrono_rewind')
if (hide.length === keep.length) throw Error('Missing rewind definition')
for (const target of [4000, 32000, 60000]) {
  for (const condition of ['KEEP', 'HIDE', 'RESTORE', 'SMALLKEEP']) {
    const before = await status()
    if (before.active || before.waiting) throw Error('Server busy')
    const marker = 'Cache research ' + target + ' ' + condition + ' ' + Date.now()
    const rows = Array.from({ length: Math.floor(target / 12) }, (_, i) => 'Archive record ' + i + ': verified historical entry.')
    const system = base.messages.filter((m) => m.role === 'system').map((m) => structuredClone(m))
    if (system.length && typeof system[0].content === 'string') system[0].content += '\n' + marker
    else system.unshift({ role: 'system', content: marker })
    let messages = [...system, { role: 'user', content: rows.join('\n') }]
    const initial = await tokenize(messages, keep)
    // Adjust approximate length using actual tokenizer counts.
    const ratio = target / initial.count
    rows.length = Math.floor(rows.length * ratio)
    for (let i = 0; i < rows.length; i++) rows[i] ??= 'Archive record ' + i + ': verified historical entry.'
    messages = [...system, { role: 'user', content: rows.join('\n') }]
    const prepTools = ['RESTORE', 'SMALLKEEP'].includes(condition) ? hide : keep
    const measuredTools = condition === 'HIDE' || condition === 'SMALLKEEP' ? hide : keep
    const next = [...messages, { role: 'user', content: 'Reply ACK.' }]
    const a = await tokenize(messages, prepTools)
    const b = await tokenize(next, measuredTools)
    let prefix = 0
    while (prefix < a.tokens.length && a.tokens[prefix] === b.tokens[prefix]) prefix++
    const request = async (msgs, tools) => post('/v1/chat/completions', {
      model, messages: msgs, tools, temperature: 0, reasoning_effort: 'xhigh', max_tokens: 8, stream: false,
    })
    const record = { target, condition, before, prefixTokens: prefix, prepTokens: a.count, measureTokens: b.count,
      prep: { messages, tools: prepTools }, measure: { messages: next, tools: measuredTools } }
    try {
      for (const [key, msgs, tools] of [['warm', messages, prepTools], ['measured', next, measuredTools]]) {
        const start = performance.now()
        const response = await request(msgs, tools)
        record[key] = { elapsedMs: Math.round(performance.now() - start), response }
      }
      record.status = 'COMPLETED'
    } catch (error) {
      record.status = 'FAILED'
      record.error = String(error)
    }
    await writeFile(join(output, target + '-' + condition + '.json'), JSON.stringify(record))
    console.log(target, condition, record.status)
  }
}
