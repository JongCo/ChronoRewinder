import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const dir = process.argv[2] ?? '.lab/results'
const files = (await readdir(dir)).filter((name) => name.endsWith('.json'))
const table = []
const pipeline = []
for (const file of files) {
  const r = JSON.parse(await readFile(join(dir, file)))
  const task = r.steps.filter((s) => s.phase !== 'setup')
  const sum = (key) => task.reduce((a, b) => a + b[key], 0)
  const reads = task.flatMap((s) => s.actions).filter((a) => a.name === 'read')
  const files = reads.filter((a) => a.path && a.path !== 'denied').map((a) => a.path)
  const repeated = reads.length - new Set(reads.map((a) => JSON.stringify(a))).size
  const rewind = task.findIndex((s) =>
    s.actions.some((a) => a.name === (r.preflight ? 'chrono_send' : 'chrono_rewind'))
  )
  const after = task[rewind + 1]
  const trial = file.slice(0, -5)
  table.push({
    trial,
    matched: r.correct,
    complete: r.complete,
    seconds: r.elapsed / 1000,
    requests: task.length,
    summaries: task.filter((s) => s.summaryRequest).length,
    input: sum('input'),
    cached: sum('cached'),
    output: sum('output'),
    reasoning: sum('reasoning'),
    reads: reads.length,
    repeated,
    sameFile: files.length - new Set(files).size,
    rewinds: r.rows.at(-1)?.rewinds ?? 0,
    peak: Math.max(...task.map((s) => s.input)),
    firstTransition: rewind < 0 ? '-' : task[rewind].input + ' → ' + after?.input,
    tokenizerMatch: r.steps.every((s) => Number.isInteger(s.input) && s.input === s.templateTokens),
  })
  for (const score of r.scores ?? []) {
    const steps = task.filter((s) => s.stage === score.stage)
    const rewindIndex = steps.findIndex((s) => s.actions.some((a) => a.name === 'chrono_rewind'))
    const note = steps[rewindIndex]?.actions.find((a) => a.name === 'chrono_rewind')
    const readBefore = steps.slice(0, rewindIndex).some((s) =>
      s.actions.some((a) => a.name === 'read' && a.path === 'legacy' + score.stage + '.js')
    )
    const duration = (field) => Math.round(steps.reduce((sum, s) => sum + s.timing[field], 0) * 100) / 100
    pipeline.push({
      trial,
      stage: score.stage,
      correct: score.correct,
      seconds: score.elapsed / 1000,
      prefill: duration('prompt_eval_duration'),
      generate: duration('generation_duration'),
      reasoning: steps.reduce((sum, s) => sum + s.reasoning, 0),
      summaries: steps.filter((s) => s.summaryRequest).length,
      readBeforeRewind: note ? readBefore : '-',
      noteFormula: note?.noteLiterals?.length
        ? note.noteLiterals.every(([a, b]) => a === note.expected[0] && b === note.expected[1])
        : '-',
      inputs: steps.map((s) => (s.summaryRequest ? 'S' : '') + s.input).join(' → '),
    })
  }
}
console.table(table)
if (pipeline.length) console.table(pipeline)
