// Independent synthetic fixtures. Expected values stay in the evaluator.
export function auditTask(seed, kind = 'extract') {
  const rate = 11 + (seed * 17 % 71)
  const limit = 20 + (seed * 13 % 67)
  const name = 'JOB-' + (7000 + seed)
  const lines = Array.from({ length: kind === 'long' ? 500 : 35 }, (_, i) =>
    'ARCHIVE-' + (10000 + seed * 1000 + i) + ' status=closed rate=' + (i % 19)
  )
  const files = {
    'audit.txt': [...lines.slice(0, 12), name + ' rate=' + rate + ' unit=ms', ...lines.slice(12)].join('\n'),
    'rules.txt': 'For ' + name + ' the multiplier is ' + limit + '. Values over 1000 require review.',
    'decoy.txt': 'Historical closed job JOB-' + (8000 + seed) + ' rate=9 unit=ms',
  }
  const expected = { id: name, delay: rate * limit }
  const prompt = 'Find the active job in audit.txt and its rate. Apply the multiplier from rules.txt. Return only JSON with id and delay in milliseconds.'
  return { files, expected, prompts: [prompt] }
}

export function sourceTask(seed) {
  const base = auditTask(seed)
  const prompt = 'Read audit.txt and rules.txt. Return only JSON with id, rate, multiplier, delay, and the 1-based line number in audit.txt containing the active job.'
  const rate = Number(base.files['audit.txt'].match(/JOB-\d+ rate=(\d+)/)[1])
  const multiplier = Number(base.files['rules.txt'].match(/multiplier is (\d+)/)[1])
  return {
    files: base.files,
    expected: { id: base.expected.id, rate, multiplier, delay: rate * multiplier, line: 13 },
    prompts: [prompt],
  }
}

export function ledgerTask(seed, large = false) {
  const id = 'JOB-' + (9000 + seed)
  const versions = Array.from({ length: 3 }, (_, i) => ({
    id, rate: 13 + ((seed * 7 + i * 11) % 59), multiplier: 21 + ((seed * 3 + i * 5) % 47),
  }))
  const contents = (version) => [
    'ACTIVE ' + id + ' rate=' + version.rate + ' multiplier=' + version.multiplier + ' unit=ms',
    ...Array.from({ length: large ? 1800 : 350 }, (_, i) => 'Archived entry ' + i + ' closed.' +
      (large ? ' Review complete. Historical record retained for audit. No active changes or pending actions.' : '')),
  ].join('\n')
  const turns = Array.from({ length: 12 }, (_, i) => {
    const version = versions[i < 4 ? 0 : i < 8 ? 1 : 2]
    return {
      prompt: i === 0
        ? 'Read current.txt. Remember the active job, rate and multiplier for later. Return JSON with id and delay (rate times multiplier).'
        : [4, 8].includes(i)
        ? 'The active record in current.txt has been corrected. Read it and use the latest values. Return JSON with id and delay.'
        : large && i % 2 === 0
        ? 'Read current.txt again and return JSON with id and delay using the current record.'
        : 'For the currently valid job, return JSON with id and delay using the latest verified rate and multiplier.',
      expected: { id, delay: version.rate * version.multiplier },
      file: contents(version),
    }
  })
  const ledger = versions.map((v, i) => ({
    fact_id: 'revision-' + i, introduced_at: 1 + i * 4, source: 'current.txt:1@revision-' + i,
    expected_value: { ...v, delay: v.rate * v.multiplier, unit: 'ms' },
    status: i === versions.length - 1 ? 'active' : 'superseded',
    supersedes: i ? 'revision-' + (i - 1) : null,
    required_at: Array.from({ length: 4 }, (_, j) => 1 + i * 4 + j),
  }))
  return { files: { 'current.txt': turns[0].file }, turns, ledger }
}

// Stable facts are separate from the correction workload. The initial read
// contains all records, while subsequent user turns name only the record ID.
export function stableLedgerTask(seed) {
  const records = Array.from({ length: 12 }, (_, i) => ({
    id: 'JOB-' + (10000 + seed * 20 + i),
    rate: 17 + (seed * 7 + i * 11) % 59,
    multiplier: 21 + (seed * 3 + i * 5) % 47,
  }))
  const file = [
    ...records.map((r) => 'ACTIVE ' + r.id + ' rate=' + r.rate + ' multiplier=' + r.multiplier + ' unit=ms'),
    ...Array.from({ length: 1800 }, (_, i) => 'Archived entry ' + i +
      ' closed. Review complete. Historical record retained for audit. No active changes or pending actions.'),
  ].join('\n')
  const turns = records.map((r, i) => ({
    prompt: (i === 0 ? 'Read current.txt. Remember the active records for later. ' : '') +
      'For ' + r.id + ', return only JSON with id and delay (rate times multiplier).',
    expected: { id: r.id, delay: r.rate * r.multiplier },
    ...(i === 0 ? { file } : {}),
  }))
  const ledger = records.map((r, i) => ({
    fact_id: r.id, introduced_at: 1, source: 'current.txt:' + (i + 1),
    expected_value: { ...r, delay: r.rate * r.multiplier, unit: 'ms' },
    status: 'active', supersedes: null, required_at: [i + 1],
  }))
  return { files: { 'current.txt': file }, turns, ledger }
}

export function gradeAnswer(text, expected) {
  try {
    const value = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''))
    const fields = Object.fromEntries(Object.entries(expected).map(([key, correct]) => [key, value[key] === correct]))
    return { correct: Object.values(fields).every(Boolean), fields, answer: value }
  } catch {
    return { correct: false, error: 'invalid JSON', answer: text.slice(0, 2000) }
  }
}

// Isolated coding fixtures. Only a restricted arithmetic expression is accepted
// by the independent grader, so model-generated programs are never executed.
export function codeTask(seed, kind = 'fix') {
  const factor = 2 + seed % 7
  const offset = 3 + seed % 11
  const rule = kind === 'source'
    ? 'The public adapter contract in contract.js governs negative inputs. Restore compatibility in solution.js.'
    : kind === 'feature'
    ? 'Return 0 when x is negative. Otherwise return x times factor plus offset.'
    : 'The implementation drops the policy offset. Restore it in the calculation.'
  return {
    files: {
      'spec.txt': rule + '\nUse the exported factor from rates.js and offset from policy.js. Preserve the calculate interface.',
      'rates.js': 'export const factor = ' + factor + ';',
      'policy.js': 'export const offset = ' + offset + ';',
      'solution.js': "import { factor } from './rates.js';\nimport { offset } from './policy.js';\n" +
        (kind === 'source' ? 'export const calculate = x => x * factor + offset;' : 'export const calculate = x => x * factor + 0;'),
      'checks.js': "import test from 'node:test';\nimport assert from 'node:assert/strict';\n" +
        (kind === 'source' ? "import { request as calculate } from './adapter.js';\n" : "import { calculate } from './solution.js';\n") +
        "import { factor } from './rates.js';\nimport { offset } from './policy.js';\n" +
        "test('public positive case', () => assert.equal(calculate(3), 3 * factor + offset));\n" +
        "test('public negative case', () => assert.equal(calculate(-2), " +
        (kind === 'feature' || kind === 'source' ? '0' : '-2 * factor + offset') + '));',
      ...(kind === 'source' ? {
        'adapter.js': "import { calculate } from './solution.js';\nexport const request = x => calculate(x);",
        'contract.js': '// Adapter contract: negative input returns 0; nonnegative input uses the policy calculation.',
      } : {}),
      'history.txt': Array.from({ length: 300 }, (_, i) => 'Closed revision ' + i + ': no change.').join('\n'),
    },
    prompts: [kind === 'source'
      ? 'The public adapter fails its negative-input contract. Inspect the adapter, contract and related modules. Fix solution.js without changing its imports or public interface. Run run_checks and report DONE.'
      : 'Inspect spec.txt and the related modules. Update solution.js to implement the specified calculate function. Preserve its imports and use the imported factor and offset. Use integer arithmetic, comparisons or a ternary as needed. Run the public checks with run_checks and report DONE when finished.'],
    codeKind: kind, factor, offset,
  }
}

export function gradeCode(source, task) {
  const imports = [...source.matchAll(/import\s*\{\s*(factor|offset)\s*\}\s*from\s*['"]\.\/(rates|policy)\.js['"]\s*;?/g)]
  if (imports.length !== 2 || !imports.some((m) => m[1] === 'factor' && m[2] === 'rates') ||
    !imports.some((m) => m[1] === 'offset' && m[2] === 'policy')) {
    return { correct: false, error: 'missing or invalid imports', source }
  }
  let rest = source
  for (const item of imports) rest = rest.replace(item[0], '')
  const match = /^export const calculate\s*=\s*x\s*=>\s*([^;]+);?$/.exec(rest.trim())
  const expression = match?.[1].replace(/\bfactor\b/g, 'F').replace(/\boffset\b/g, 'O')
  if (!expression || !/^[xFO\d\s+*%<>=!?:()\-/]+$/.test(expression)) {
    return { correct: false, error: 'outside accepted expression grammar', source }
  }
  try {
    const fn = new Function('x', 'F', 'O', 'return (' + expression + ')')
    const checks = []
    for (const [factor, offset] of [[task.factor, task.offset], [3, 8], [7, 2]]) {
      for (const x of [-21, -2, -1, 0, 1, 2, 17, 100]) checks.push({
        x, factor, offset, actual: fn(x, factor, offset),
        expected: ['feature', 'source'].includes(task.codeKind) && x < 0 ? 0 : x * factor + offset,
      })
    }
    return { correct: checks.every((c) => c.actual === c.expected), checks, source }
  } catch (error) {
    return { correct: false, error: String(error), source }
  }
}

export function analysisTask(seed) {
  const route = 'route' + seed
  const service = 'dispatch' + seed
  const store = 'persist' + seed
  return {
    files: {
      'route.js': "import { " + service + " } from './service.js'; export const " + route +
        " = x => { if (x < 0) throw Error('invalid'); return " + service + '(x); };',
      'service.js': "import { " + store + " } from './store.js'; export const " + service +
        ' = x => ' + store + '(x * ' + (2 + seed % 7) + ');',
      'store.js': 'export const ' + store + ' = x => ({ stored: x });',
    },
    prompts: ['Trace the request flow in route.js through service.js and store.js. Return only JSON with route, service, store (symbol names), and invalid (the error string for negative input).'],
    expected: { route, service, store, invalid: 'invalid' },
  }
}

// A small isolated service repository for the coding-workload chapter.
export function serviceAnalysisTask(seed) {
  const suffix = String(seed)
  const entry = 'handle' + suffix, validate = 'validate' + suffix
  const service = 'submit' + suffix, store = 'persist' + suffix
  return {
    files: {
      'route.js': "import { " + validate + " } from './validate.js';\nimport { " + service +
        " } from './service.js';\nexport async function " + entry + "(body) {\n" +
        "  try { const item = " + validate + "(body); return { status: 201, id: await " + service +
        "(item) }; } catch (e) { return { status: 400, error: e.message }; }\n}",
      'validate.js': "export function " + validate + "(body) { if (!body.id) throw Error('missing-id'); return body; }",
      'service.js': "import { " + store + " } from './store.js';\nexport function " + service +
        "(item) { return " + store + "(item.id); }",
      'store.js': "export function " + store + "(id) { if (id === 'duplicate') throw Error('duplicate'); return id; }",
      'checks.js': "import { " + entry + " } from './route.js';\n" +
        "// Requests with an empty id and a duplicate id both return status 400.",
    },
    prompts: ['Trace the request from route.js through validation, service and storage. Return only JSON with entry, validation, service and store as file:symbol, missing and duplicate as error strings, and status and success as numeric HTTP status codes. Do not edit files.'],
    expected: { entry: 'route.js:' + entry, validation: 'validate.js:' + validate,
      service: 'service.js:' + service, store: 'store.js:' + store,
      missing: 'missing-id', duplicate: 'duplicate', status: 400, success: 201 },
  }
}

export function holdoutPipelineTask(seed) {
  const bias = 3 + seed % 17
  const files = {}
  const turns = []
  for (let i = 1; i <= 6; i++) {
    const factor = 11 + (seed * 13 + i * 17) % 83
    const rawOffset = 10 + (seed * 19 + i * 7) % 71
    const file = 'holdout' + i + '.txt'
    const lines = Array.from({ length: 1350 }, (_, n) =>
      'archive ' + n + ' closed pair=[' + n % 79 + ',' + n % 61 + ']')
    lines.splice((seed * i * 31) % 1300, 0, 'ACTIVE pair=[' + factor + ',' + rawOffset + ']')
    files[file] = lines.join('\n')
    turns.push({
      prompt: (i === 1 ? 'The shared offset bias for all six stages is ' + bias + '. Remember it. ' : 'Use the shared bias from stage 1. ') +
        'Stage ' + i + ': read ' + file + ' and return only JSON with factor and offset for the ACTIVE pair. Offset is the raw offset plus the shared bias.',
      expected: { factor, offset: rawOffset + bias },
    })
  }
  return { files, turns }
}

export function diagnosticTask(seed) {
  const queue = 'queue-' + seed
  const retry = 'retry-' + seed
  const files = {
    'events.txt': [
      'request accepted', 'shader completed in 2ms', 'queue ' + queue + ' waited 91ms',
      'retry ' + retry + ' did not execute', 'request finished',
    ].join('\n'),
    'policy.txt': 'Queue wait over 50ms indicates submission contention. A retry that did not execute cannot cause the delay.',
    'archive.txt': Array.from({ length: 400 }, (_, i) => 'Closed request ' + i + ' completed normally.').join('\n'),
  }
  return { files, expected: { cause: queue, excluded: retry, evidenceLine: 3, threshold: 50 },
    prompts: ['Inspect events.txt and policy.txt. Diagnose the delay and identify the excluded candidate. Return only JSON with cause (queue ID), excluded (retry ID), evidenceLine and threshold.'] }
}
