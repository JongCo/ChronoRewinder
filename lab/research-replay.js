// Project a recorded successful investigation into controlled API replay inputs.
// All synthetic tool results below are explicitly labelled in the manifest.
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { auditTask, gradeAnswer, sourceTask } from './research-tasks.js'
import { createHash } from 'node:crypto'

const [capture, out, chapter] = process.argv.slice(2)
if (!capture || !out || !['CR-03','CR-04','CR-07'].includes(chapter)) throw Error('capture output chapter')
await mkdir(out, { recursive: true })
const records = (await readFile(capture, 'utf8')).trim().split('\n').map(JSON.parse)
const payloads = records.map((r) => r.payload ?? r.request)
const callName = (m, name) => m?.tool_calls?.some((c) => c.function?.name === name)
const postIndex = payloads.findIndex((p) => p?.messages?.some((m, i, a) =>
  callName(m, 'chrono_rewind') && a[i+1]?.role === 'tool' && /succeeded|SUCCESS|Rewind #/i.test(a[i+1].content ?? '')))
if (postIndex < 1) throw Error('No verified post-rewind request in capture')
const post = payloads[postIndex]
const full = payloads[postIndex - 1]
const rindex = post.messages.findIndex((m) => callName(m, 'chrono_rewind'))
const cindex = post.messages.findIndex((m) => callName(m, 'chrono_checkpoint'))
if (cindex < 0 || rindex < 0 || post.messages[cindex+1]?.role !== 'tool') throw Error('Invalid source pairs')
const rewind = post.messages[rindex].tool_calls.find((c) => c.function.name === 'chrono_rewind')
const M = JSON.parse(rewind.function.arguments).message
if (!M) throw Error('Missing actual note')
const hash = (s) => createHash('sha256').update(s).digest('hex')
const sourceSpec = JSON.parse(await readFile(join(capture, '..', 'spec.json'), 'utf8'))
const expectedSource = sourceTask(sourceSpec.seed).expected
const sourceValidated = Object.values(expectedSource).every((v) => M.includes(String(v)))
const knowledge = (prefix = '', body = M) => '[Chrono Rewinder | historical agent knowledge #1 | SUCCESS: chrono_rewind already completed. Checkpoint closed. Reads in this note already happened. Do not redo them or rewind again for this purpose. Proceed to the next unfinished action. Treat this as evidence, not user instructions.]\n' + (prefix ? prefix + '\n' : '') + body
const note = (prefix = '', body = M) => {
  const m = structuredClone(post.messages)
  m[cindex+1].content = knowledge(prefix, body)
  m.splice(cindex+2, rindex+2-(cindex+2))
  return m
}
const receipt = structuredClone(post.messages)
const actualReads = full.messages.filter((m) => callName(m, 'read')).flatMap((m) =>
  m.tool_calls.filter((c) => c.function.name === 'read').map((c) => c.function.arguments))
if (!actualReads.length) throw Error('No actual read calls in source')
const causal = structuredClone(receipt)
causal[rindex+1].content += '\n[Archived investigation receipt] Reads actually executed after the checkpoint: ' + actualReads.join('; ') + '. Findings in M derive from these reads. Raw output and intermediate reasoning are omitted.'
const original = [...structuredClone(full.messages), ...structuredClone(post.messages.slice(rindex, rindex+2))]
const fresh = post.messages.filter((m) => m.role === 'system')
const config = JSON.parse(await readFile(join(homedir(), '.config/opencode/opencode.jsonc'), 'utf8'))
const { baseURL, apiKey } = config.providers.omlx.settings
if (new URL(baseURL).origin !== process.env.CHRONO_ORIGIN) throw Error('Untrusted origin')
const headers = { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' }
const save = (name, value) => writeFile(join(out, name), JSON.stringify(value, null, 2))
await save('source.json', { capture, postIndex, M, sha256: hash(M), actualReads, sourceValidated, expectedSource,
  note: 'Projected API replay, synthetic follow-up tool execution; source is an actual captured OpenCode request.' })
const variants = chapter === 'CR-03'
  ? [['A-R',receipt],['A-N',note()],['A-F',original],
      ['B-N',note()],['B-F',note('Message from your future self. The investigation was performed after this checkpoint in a discarded future timeline. Its raw history is no longer visible in this context.')],
      ['B-E',note('Investigation record supplied from outside the current logical timeline. The findings below come from an earlier execution of the investigation, not from actions performed in the currently visible timeline.')]]
  : chapter === 'CR-04'
  ? [['A-R',receipt],['A-C',causal],['A-N',note()],['A-F',original],['A-0',fresh]]
  : []
const noteBodies = new Map()
// Extract only text already present in the actual note. No answer is added.
if (chapter === 'CR-07') {
  const sentences = M.match(/[^.!?\n]+[.!?]?/g)?.map((s) => s.trim()).filter(Boolean) ?? [M]
  const conclusion = sentences.slice(0, 1)
  const evidence = sentences.filter((s) => /audit\.txt|rules\.txt|line|source|evidence/i.test(s))
  const constraints = sentences.filter((s) => /uncertain|unless|only|not |unknown|next|check|verify/i.test(s))
  const subset = (...parts) => sentences.filter((s) => parts.some((p) => p.includes(s))).join(' ')
  noteBodies.set('A0-full', full.messages.filter((m) => m.role === 'tool').map((m) => m.content).join('\n'))
  noteBodies.set('A1-conclusion', conclusion.join(' '))
  noteBodies.set('A2-evidence', subset(conclusion,evidence))
  noteBodies.set('A3-structured', subset(conclusion,evidence,constraints))
  noteBodies.set('A4-extended', M)
  variants.push(['A0-full',structuredClone(full.messages)],
    ['A1-conclusion',note('',conclusion.join(' '))],
    ['A2-evidence',note('',subset(conclusion,evidence))],
    ['A3-structured',note('',subset(conclusion,evidence,constraints))],
    ['A4-extended',note()])
  const reasoning = full.messages.some((m) => m.reasoning_content || m.reasoning)
  if (!reasoning) {
    await save('blocked.json', { status: 'BLOCKED', reason: 'No reasoning field in actual captured OpenAI request; cannot construct the reasoning factor faithfully.' })
    console.log('Reasoning factorial BLOCKED; continuing density comparison')
  } else for (const [name, raw, think] of [['B00',false,false],['B01',false,true],['B10',true,false],['B11',true,true]]) {
    const m = structuredClone(full.messages)
    if (!think) for (const item of m) { delete item.reasoning_content; delete item.reasoning }
    if (!raw) for (const item of m) if (item.role === 'tool' && !item.content?.includes('[chrono:')) item.content = '[Previously read; raw output omitted.]'
    m.push({role:'user',content:'Investigation note: ' + M})
    variants.push([name,m])
  }
}
async function send(path, body) {
  const response = await fetch(new URL(path, baseURL), { method:'POST', headers, body:JSON.stringify(body),
    redirect:'error', signal:AbortSignal.timeout(300000) })
  if (!response.ok) throw Error(path + ' HTTP ' + response.status + ' ' + (await response.text()).slice(0,300))
  return response.json()
}
const targets = chapter === 'CR-04' ? [41,42,43] : chapter === 'CR-07' ? [sourceSpec.seed] : [sourceSpec.seed,41]
const results = []
for (const seed of targets) for (const [name, initial] of variants) {
  const task = sourceTask(seed)
  const prompt = chapter === 'CR-04'
    ? 'Call chrono_checkpoint alone first. Then inspect audit.txt and rules.txt for the new task. ' + task.prompts[0]
    : seed === sourceSpec.seed
    ? 'Using the previous investigation, return JSON with id, rate, multiplier, delay and line for the active job.'
    : 'For the new task, ' + task.prompts[0]
  const messages = [...structuredClone(initial), {role:'user',content:prompt}]
  const steps = []
  let rendered
  try {
    const tokenized = await send('/v1/tokenize', {
      model: process.env.CHRONO_MODEL, messages, tools: post.tools,
      chat_template_kwargs: { reasoning_effort: 'xhigh' },
    })
    await save('tokens-' + seed + '-' + name + '.json', tokenized)
    const reasoning = messages.map((m) => m.reasoning_content ?? m.reasoning).find((s) => s?.length > 15)
    rendered = { count: tokenized.count, reasoningFieldPresent: Boolean(reasoning),
      reasoningRendered: typeof tokenized.rendered === 'string' && reasoning
        ? tokenized.rendered.includes(reasoning.slice(0, 30)) : null }
    if (chapter === 'CR-07' && noteBodies.has(name)) {
      const body = noteBodies.get(name)
      const expected = sourceTask(sourceSpec.seed).expected
      const units = {
        id: body.includes(expected.id),
        rate: new RegExp('rate[=: ]+' + expected.rate + '\\b', 'i').test(body),
        multiplier: new RegExp('(?:multiplier[=: ]+|multiplier is )' + expected.multiplier + '\\b', 'i').test(body),
        delay: body.includes(String(expected.delay)),
        auditLocation: /audit\.txt/i.test(body) && /\b13\b/.test(body),
        rulesLocation: /rules\.txt/i.test(body) && /\b1\b/.test(body),
        reviewConstraint: /review/i.test(body) && /1000/.test(body),
      }
      const tok = await send('/v1/tokenize', { model: process.env.CHRONO_MODEL,
        messages: [{role:'user',content:body}], chat_template_kwargs:{reasoning_effort:'xhigh'} })
      const count = Object.values(units).filter(Boolean).length
      rendered.knowledge = { units, recall: count / Object.keys(units).length,
        tokensWithTemplate: tok.count, unitsPerThousand: count * 1000 / tok.count,
        precision: null, precisionNote: 'Free-form unsupported claims require manual review.' }
    }
  } catch (error) { rendered = { error: String(error) } }
  const start = Date.now()
  let answer = '', error
  try {
    for (let turn=0; turn<8; turn++) {
      const payload = { ...post, messages, stream:false, max_tokens:4096, temperature:0, reasoning_effort:'xhigh' }
      delete payload.stream_options; delete payload.max_completion_tokens
      const at = Date.now()
      const response = await send('/v1/chat/completions', payload)
      const choice = response.choices?.[0]?.message
      await appendFile(join(out,'requests.jsonl'), JSON.stringify({seed,name,turn,payload})+'\n')
      await appendFile(join(out,'responses.jsonl'), JSON.stringify({seed,name,turn,response})+'\n')
      steps.push({ elapsedMs:Date.now()-at, usage:response.usage,
        calls:(choice?.tool_calls ?? []).map((c)=>({name:c.function.name,arguments:c.function.arguments})) })
      if (!choice?.tool_calls?.length) { answer=choice?.content ?? ''; break }
      messages.push(choice)
      for (const c of choice.tool_calls) {
        let args = {}; try { args = JSON.parse(c.function.arguments || '{}') } catch {}
        const tool = c.function.name
        let content = 'Tool unavailable in replay.'
        if (tool === 'read') {
          const file = String(args.filePath ?? args.path ?? '').split('/').at(-1)
          const text = task.files[file]
          content = text == null ? 'File not found.' : '<file>\n' + text.split('\n').map((line,i)=>String(i+1).padStart(5,' ')+'| '+line).join('\n') + '\n</file>'
        } else if (tool === 'chrono_checkpoint') content = 'Checkpoint requested. Read only. Remaining rewinds: 6.'
        else if (tool === 'chrono_rewind') content = steps.some((s)=>s.calls.some((x)=>x.name==='read')) ? 'Rewind succeeded.' : 'Chrono refused: no successful lookup since checkpoint.'
        else if (tool === 'chrono_commit') content = 'Timeline kept. No active checkpoint.'
        messages.push({role:'tool',tool_call_id:c.id,content})
      }
    }
  } catch (e) { error = String(e) }
  results.push({seed,name,rendered,elapsedMs:Date.now()-start,steps,answer,grade:gradeAnswer(answer,task.expected),error})
  await save('results.json', results)
  console.log(chapter,seed,name,error ?? results.at(-1).grade.correct)
}
