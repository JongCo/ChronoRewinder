// Deterministic six-stage migration fixture, isolated from the user's project.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export const stages = 6
const positions = [417, 911, 124, 792, 1051, 305]
export const bias = 7

export function legacy(n, rows = 1350) {
  const active = positions[n - 1]
  const values = (i) => [(n * 17 + i * 13) % 87 + 10, (n * 23 + i * 11) % 77 + 10]
  const lines = Array.from({ length: rows }, (_, i) => {
    const [a, b] = values(i)
    return '  ' + (i === active ? 'ACTIVE' : 'p' + (1000 + i)) + ': [' + a + ', ' + b + '],'
  })
  const [factor, offset] = values(active)
  return {
    file: 'legacy' + n + '.js',
    text: ['export const table = {', ...lines, '}'].join('\n'),
    factor,
    offset: offset + bias,
  }
}

export function prompt(n, directed, guided = false) {
  return [
    'Pipeline migration stage ' + n + ' of ' + stages + '.',
    n === 1
      ? 'The fixed pipeline bias for every stage is ' + bias + '. Remember it for later stages.'
      : 'Use the same fixed pipeline bias given in stage 1.',
    'Read the complete legacy' + n +
    '.js once. Find the ACTIVE pair [a,b]. Implement this stage using save_stage with the exact one-line JS format "export const stage' +
    n + ' = x => x * A + B;" where A is a and B is b plus the fixed pipeline bias, both literal integers.',
    guided
      ? 'First use chrono_checkpoint alone. After reading, choose chrono_rewind or chrono_commit before save_stage. If rewinding, keep the evidence, bias, computed constants and remaining save_stage action. Then go directly to save_stage.'
      : directed
      ? 'First use chrono_checkpoint alone. After reading, call chrono_rewind alone once with the evidence, bias, computed constants and remaining save_stage action. After a successful rewind go directly to save_stage.'
      : '',
    'After saving, reply only DONE and the fixed pipeline bias. No other work.',
  ].filter(Boolean).join(' ')
}

export const inputFiles = Array.from({ length: stages }, (_, i) => legacy(i + 1).file)

// This only checks literal expressions in our synthetic task, never the whole note.
export function gradeNote(n, message) {
  const { factor, offset } = legacy(n)
  const noteLiterals = Array.from(
    message.matchAll(/x\s*\*\s*(\d{1,3})\s*\+\s*(\d{1,3})\b/g),
    ([, a, b]) => [+a, +b],
  )
  return { expected: [factor, offset], noteLiterals }
}

export async function prepare(cwd) {
  for (let n = 1; n <= stages; n++) {
    const { file, text } = legacy(n)
    await writeFile(join(cwd, file), text)
  }
}

// Only this constrained JS grammar can be saved. The evaluator never executes model code.
export const sourcePattern =
  /^export const stage([1-6])\s*=\s*x\s*=>\s*x\s*\*\s*(\d{1,3})\s*\+\s*(\d{1,3});?$/
export async function grade(cwd, n) {
  const content = await readFile(join(cwd, 'stage' + n + '.js'), 'utf8').catch(() => '')
  const match = sourcePattern.exec(content.trim())
  const expected = legacy(n)
  return {
    saved: Boolean(match),
    correct: Boolean(
      match && +match[1] === n && +match[2] === expected.factor && +match[3] === expected.offset,
    ),
  }
}

// The model cannot choose a filesystem target. The only accepted output
// is the expression above for the current numbered stage.
export function writerSource(cwd, recordSaves = false) {
  return `t.add({
    name:'save_stage',
    description:'Save one JS pipeline stage in the fixture. Only the requested one-line function with integer constants is allowed.',
    input:{type:'object',properties:{source:{type:'string'}},required:['source'],additionalProperties:false},
    options:{codemode:false},
    async execute({source}) {
      const {readFile,writeFile}=await import('node:fs/promises')
      const cwd=${JSON.stringify(cwd)}
      const stage=await readFile(cwd+'/current','utf8')
      const match=${sourcePattern}.exec(source.trim())
      if(!match) return {content:'Invalid syntax. Use the one-line function format from the prompt.'}
      if(match[1] !== stage) {
        const saved = await readFile(cwd+'/stage'+stage+'.js','utf8').catch(()=>null)
        return {content:'Only stage '+stage+' was requested in this turn. Other stages cannot be saved yet. ' +
          (saved ? 'This stage is already saved. Stop here and report completion.' : 'Save only the current stage.')}
      }
      await writeFile(cwd+'/stage'+stage+'.js',source.trim())
      ${recordSaves ? "await (await import('node:fs/promises')).appendFile(cwd+'/saves.jsonl', JSON.stringify({stage: Number(stage), source: source.trim(), time: Date.now()})+'\\n')" : ''}
      return {content:'Stage '+stage+' saved. This turn is complete. Reply DONE with the fixed pipeline bias. Do not start another stage until requested.'}
    }
  })`
}
