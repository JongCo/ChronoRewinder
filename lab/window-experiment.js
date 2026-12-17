// Run each condition in its own OpenCode home. The server and its cache are shared.
import { spawn } from 'node:child_process'
import { copyFile, mkdir, open, writeFile } from 'node:fs/promises'

const conditions = [
  { name: 'A96', context: 96000, mode: 'baseline' },
  { name: 'B64', context: 64000, mode: 'baseline' },
  { name: 'C48', context: 48000, mode: 'baseline' },
  { name: 'Chrono96', context: 96000, mode: 'directed' },
]

await mkdir('.lab/window', { recursive: true })
await mkdir('docs/results/window', { recursive: true })
const journal = []
for (const [index, condition] of conditions.entries()) {
  const { name, context, mode } = condition
  const entry = { ...condition, order: index + 1, start: new Date().toISOString(), buffer: 16000 }
  journal.push(entry)
  await writeFile('.lab/window/order.json', JSON.stringify(journal, null, 2))
  console.log('START', name)
  const log = await open('.lab/window/' + name + '.log', 'w')
  const args = ['lab/live.js', '--pipeline', '--xhigh', '--receipt', '--guard', mode]
  const code = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      env: { ...process.env, CHRONO_TRIAL: name, CHRONO_CONTEXT: String(context), CHRONO_BUFFER: '16000' },
      stdio: ['ignore', log.fd, log.fd],
    })
    child.once('error', reject)
    child.once('close', resolve)
  })
  await log.close()
  entry.end = new Date().toISOString()
  entry.exitCode = code
  await writeFile('.lab/window/order.json', JSON.stringify(journal, null, 2))
  if (code !== 0) throw Error(name + ' failed; see .lab/window/' + name + '.log')
  const result = name + '-xhigh-pipeline-' + mode + '.json'
  await copyFile('.lab/results/' + result, 'docs/results/window/' + result)
  console.log('DONE', name)
}
await copyFile('.lab/window/order.json', 'docs/results/window/order.json')
