import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const directory = process.argv[2] ?? 'docs/results/window'
const files = (await readdir(directory)).filter((file) => file.endsWith('.json') && file !== 'order.json')
for (const file of files) {
  const result = JSON.parse(await readFile(join(directory, file), 'utf8'))
  const steps = result.steps
  const sum = (select) => steps.reduce((total, step) => total + (select(step) ?? 0), 0)
  const reads = steps.flatMap((step) => step.actions).filter((action) => action.name === 'read')
  const filesRead = reads.map((action) => action.path)
  const summaries = steps.filter((step) => step.summaryRequest)
  const saves = result.scores.at(-1)?.saves ?? []
  const lastValid = saves.filter((save) => save.correct).at(-1)
  console.log(JSON.stringify({
    trial: result.experiment,
    context: result.context,
    buffer: result.buffer,
    complete: result.complete,
    correct: result.correct,
    stages: result.scores.map(({ stage, correct }) => ({ stage, correct })),
    seconds: result.elapsed / 1000,
    lastValidSaveSeconds: lastValid ? lastValid.timeMs / 1000 : null,
    requests: steps.length,
    input: sum((step) => step.input),
    output: sum((step) => step.output),
    reasoning: sum((step) => step.reasoning),
    cacheHit: sum((step) => step.cached),
    cacheMiss: sum((step) => step.input - step.cached),
    prefillSeconds: +sum((step) => step.timing.prompt_eval_duration).toFixed(2),
    generationSeconds: +sum((step) => step.timing.generation_duration).toFixed(2),
    compactions: summaries.length,
    compactionSeconds: +(summaries.reduce((n, step) => n + step.elapsed, 0) / 1000).toFixed(2),
    reads: reads.length,
    repeatedFiles: filesRead.length - new Set(filesRead).size,
    repeatedArguments: reads.length - new Set(reads.map((read) => JSON.stringify(read))).size,
    inputLengths: steps.map((step) => step.input),
    outputLimits: [...new Set(steps.map((step) => step.maxTokens))].sort((a, b) => a - b),
    lengthStops: steps.filter((step) => step.finish === 'length').length,
    templateMismatches: steps.filter((step) => step.templateTokens !== step.input).length,
    serverBefore: result.before,
    serverAfter: result.after,
  }))
}
