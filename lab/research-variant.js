import { judgmentGuidance as protocol } from './research-guidance.js'
// Generate isolated experimental copies. Product defaults remain untouched.
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const name = process.argv[2] ?? 'static'
if (!['static', 'judgment', 'note', 'future', 'external', 'causal', 'compact', 'structured'].includes(name)) {
  throw Error('Unknown research variant')
}
const directory = resolve('.lab/variants', name)
await mkdir(directory, { recursive: true })
await cp('src', directory + '/src', { recursive: true })
await cp('package.json', directory + '/package.json')
let index = await readFile('index.js', 'utf8')
const begin = index.indexOf('        if (\n          !projected ||')
const end = index.indexOf('        const { messages, ...counts } = projected', begin)
if (begin < 0 || end < 0) throw Error('Visibility hook changed')
index = index.slice(0, begin) + '        if (!projected) return\n' + index.slice(end)

const start = index.indexOf('const reviewQuestions =')
const stop = index.indexOf('const tools =', start)
if (name === 'judgment') {
  index = index.slice(0, start) + 'const reviewQuestions = ' + JSON.stringify(protocol) + '\n\n' + index.slice(stop)
}
if (['compact', 'structured'].includes(name)) {
  const guidance = name === 'compact'
    ? 'Keep the essential verified conclusion, evidence location and next action concisely.'
    : 'Preserve relevant verified facts, evidence locations, constraints, rejected alternatives, uncertainty and next actions when applicable.'
  index = index.replace('const tools = {', 'const noteGuidance = ' + JSON.stringify(guidance) + '\nconst tools = {')
  index = index.replace('description: review && action', "description: action === 'rewind' ? description + ' ' + noteGuidance : review && action")
}
await writeFile(directory + '/index.js', index)
if (['future', 'external', 'causal'].includes(name)) {
  const path = directory + '/src/timeline.js'
  let timeline = await readFile(path, 'utf8')
  const from = timeline.indexOf('const knowledge =')
  const to = timeline.indexOf('function cancel(', from)
  const framing = {
    future: 'Message from your future self. The investigation was performed after this checkpoint in a discarded future timeline. Its raw history is no longer visible in this context.',
    external: 'Investigation record supplied from outside the current logical timeline. The findings below come from an earlier execution of the investigation, not from actions performed in the currently visible timeline.',
    causal: 'The discarded investigation performed the recorded reads after this checkpoint. The findings below were derived from those reads. Raw tool output is omitted.',
  }[name]
  timeline = timeline.slice(0, from) + 'const knowledge = (cut) => ' + JSON.stringify(framing + '\n') + ' + cut.message\n\n' + timeline.slice(to)
  if (name === 'causal') {
    timeline = timeline.replace(
      '      result[end.index + 1] = {',
      "      const recordedReads = messages.slice(start.next, end.index).flatMap((m) => m.content.filter((p) => p.type === 'tool-call' && reads.has(p.name)).map((p) => p.name + '(' + JSON.stringify(p.input) + ')'))\n      result[end.index + 1] = {",
    ).replace(
      "'Continue with the next unfinished action. Do not repeat this exploration.',",
      "'Continue with the next unfinished action. Do not repeat this exploration.\\n[Archived investigation receipt] Executed reads: ' + recordedReads.join('; ') + '. Raw output omitted.',",
    )
  }
  await writeFile(path, timeline)
}
console.log(directory)
