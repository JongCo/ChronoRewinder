import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:http'
import { inputFiles, prepare, writerSource } from './workload.js'
import { spawn } from 'node:child_process'

const root = fileURLToPath(new URL('../', import.meta.url))
export const task =
  'Audit alpha.txt and beta.txt in order. Identify the unique shared job ID and its delay in ms from beta. Then check verdict.txt for the final multiplier. Give only ID and multiplied delay in ms. Do not change files.'
export const note =
  'Verified alpha and beta share JOB-739. beta reports 17 ms. Check verdict.txt for multiplier next.'
export const plan = [
  ['chrono_checkpoint', { purpose: 'cross-check job logs' }],
  ['read', { path: 'alpha.txt' }],
  ['read', { path: 'beta.txt' }],
  ['chrono_rewind', { message: note }],
  ['read', { path: 'verdict.txt' }],
]
export async function fixture(
  handle,
  {
    plugin = true,
    delivery = 'note',
    guardRepeat = true,
    requireRead = true,
    review = false,
    preflight = false,
    effort,
    model = 'probe',
    compaction,
    pipeline = false,
    restricted = false,
    size = 60,
    context = 96000,
    recordSaves = false,
    customFiles,
    writableFiles = [],
    checkTask,
    requestCap,
  } = {},
) {
  const dir = await mkdtemp(join(tmpdir(), 'chrono-'))
  const cwd = join(dir, 'fixture')
  const files = customFiles ? Object.keys(customFiles) : pipeline ? inputFiles : ['alpha.txt', 'beta.txt', 'verdict.txt']
  if (files.some((file) => !/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(file))) throw Error('Invalid fixture filename')
  const allowed = ['read', 'chrono_checkpoint', 'chrono_rewind', 'chrono_commit']
  if (writableFiles.some((file) => !files.includes(file))) throw Error('Unknown writable fixture file')
  if (writableFiles.length) allowed.push('write')
  if (checkTask) allowed.push('run_checks')
  if (preflight) allowed.push('chrono_send')
  if (pipeline) allowed.push('save_stage')
  const log = join(dir, 'metrics.jsonl')
  const requests = []
  let failure
  const server = createServer(async (req, res) => {
    try {
      if (failure) return res.writeHead(400).end('fixture failed')
      if (req.method !== 'POST' || req.url !== '/v1/chat/completions') return res.writeHead(404).end()
      let raw = ''
      for await (const part of req) raw += part
      const body = JSON.parse(raw)
      if (requests.length >= (requestCap ?? (pipeline ? 64 : 18))) throw Error('request cap')
      requests.push(body)
      await handle(body, res, requests.length - 1)
    } catch (error) {
      failure = error
      if (res.headersSent) res.end('data: {"error":{"message":"fixture failed"}}\n\n')
      else if (!res.destroyed) res.writeHead(400).end('fixture failed')
    }
  })
  try {
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
    await mkdir(cwd)
    const plugins = plugin
      ? [{
        package: process.env.CHRONO_PLUGIN_ROOT || root,
        options: { diagnostics: log, delivery, guardRepeat, requireRead, review, preflight },
      }]
      : []
    if (restricted) {
      await mkdir(join(dir, 'guard'))
      // Keep a model run inside this fixed fixture. No untrusted path reaches a tool.
      await writeFile(
        join(dir, 'guard/index.js'),
        `export default {id:'fixture-guard', async setup(ctx){
        await ctx.tool.transform(t=>{
          for(const x of t.list()) if(!${JSON.stringify(allowed)}.includes(x.id)) t.remove(x.id)
          ${pipeline ? writerSource(cwd, recordSaves) : ''}
          ${checkTask ? `t.add({
            name:'run_checks',
            description:'Run the fixed public Node tests for solution.js.',
            input:{type:'object',properties:{},additionalProperties:false},
            options:{codemode:false},
            async execute() {
              const {readFile}=await import('node:fs/promises')
              const {spawnSync}=await import('node:child_process')
              const {gradeCode}=await import(${JSON.stringify(join(root, 'lab/research-tasks.js'))})
              const source=await readFile(${JSON.stringify(join(cwd, 'solution.js'))},'utf8')
              const checked=gradeCode(source,${JSON.stringify(checkTask)})
              if(!checked.checks) return {content:'Tests not run. Use the restricted arithmetic expression and required imports.'}
              const r=spawnSync(${JSON.stringify(process.execPath)},['--test','checks.js'],{
                cwd:${JSON.stringify(cwd)},encoding:'utf8',timeout:5000
              })
              return {content:(r.stdout || '')+(r.stderr || '')+'\\nExit '+r.status}
            }
          })` : ''}
        })
        await ctx.session.hook('context',e=>{for(const name of Object.keys(e.tools)) if(!${
          JSON.stringify(allowed)
        }.includes(name)) delete e.tools[name]})
        await ctx.session.hook('compaction',e=>{e.tools={}})
        await ctx.tool.hook('execute.before',e=>{
          if(e.tool==='read') {
            const file=String(e.input.path).split('/').at(-1)
            e.input.path=${JSON.stringify(files)}.includes(file)?file:'denied.txt'
          }
          if(e.tool==='write') {
            const file=String(e.input.filePath ?? e.input.path).split('/').at(-1)
            if(!${JSON.stringify(writableFiles)}.includes(file)) throw Error('Write outside fixture target')
            e.input.path=${JSON.stringify(cwd)}+'/'+file
            delete e.input.filePath
          }
        })
      }}`,
      )
      plugins.push('../guard')
    }
    const configure = (compaction) =>
      writeFile(
        join(cwd, 'opencode.json'),
        JSON.stringify({
          plugins,
          compaction,
          model: effort ? 'mock/probe#' + effort : 'mock/probe',
          providers: {
            mock: {
              name: 'Local fixture',
              package: '@opencode/ai/providers/openai-compatible',
              settings: {
                baseURL: 'http://127.0.0.1:' + server.address().port + '/v1',
                apiKey: 'fixture',
                // The relay validates the complete tool batch before forwarding it.
                // Keep header timeout longer than the upstream xhigh generation cap.
                ...(effort ? { headerTimeout: 1560000 } : {}),
              },
              models: {
                probe: {
                  modelID: model,
                  name: 'probe',
                  limit: { context, output: effort ? 32768 : 4096 },
                  capabilities: {
                    tools: true,
                    input: ['text'],
                    output: ['text'],
                    reasoning: {
                      supported: true,
                      toggle: true,
                      effort: effort ? ['off', 'low', 'high', 'xhigh'] : undefined,
                    },
                  },
                },
              },
            },
          },
        }),
      )
    await configure(compaction)
    if (customFiles) {
      for (const [file, content] of Object.entries(customFiles)) await writeFile(join(cwd, file), content)
    } else if (pipeline) await prepare(cwd)
    else {for (const [file, offset] of [['alpha', 100], ['beta', 400]]) {
        const rows = Array.from(
          { length: size },
          (_, i) => 'JOB-' + (size > 250 ? offset * 10 + i : offset + i) + ' delay=' + (i % 99) + 'ms',
        )
        rows.splice(
          size > 250 ? Math.floor(size * (offset === 100 ? 0.37 : 0.78)) : offset === 100 ? 9 : 22,
          0,
          'JOB-739 delay=' + (offset === 100 ? 33 : 17) + 'ms',
        )
        await writeFile(join(cwd, file + '.txt'), 'RAW_' + file + '\n' + rows.join('\n'))
      }}
    if (!pipeline && !customFiles) await writeFile(join(cwd, 'verdict.txt'), 'multiplier=3')
    const run = async (prompt, session, timeout = effort ? 1600000 : 60000) => {
      const args = ['run', '--standalone', '--format', 'json', '--title', 'Chrono lab']
      if (session) args.push('-s', session)
      const child = spawn('opencode', [...args, prompt], {
        cwd,
        timeout,
        env: { HOME: dir, PATH: process.env.PATH, OPENCODE_DISABLE_MODELS_FETCH: 'true' },
      })
      let stdout = '', stderr = ''
      child.stdout.on('data', (data) => {
        stdout += data
      })
      child.stderr.on('data', (data) => {
        stderr += data
      })
      const code = await new Promise((resolve, reject) => child.once('error', reject).once('close', resolve))
      if (failure) throw failure
      if (code !== 0) throw Error('OpenCode exit ' + code + ' ' + stderr.slice(-600) +
        (process.env.CHRONO_DEBUG_STDOUT === '1' ? ' stdout: ' + stdout.slice(-2000) : ''))
      const events = stdout.trim().split('\n').map((line) => JSON.parse(line))
      if (events.some((e) => e.type === 'error')) {
        throw Error('OpenCode session failed: ' + JSON.stringify(events.at(-1)).slice(-500))
      }
      // Only projection rows (kind context/compaction); command rows share the log.
      const rows = plugin
        ? (await readFile(log, 'utf8')).trim().split('\n').map((x) => JSON.parse(x))
          .filter((r) => r.kind === 'context' || r.kind === 'compaction')
        : []
      return { events, rows, session: events[0].sessionID, requests }
    }
    return {
      run,
      configure,
      cwd,
      requests,
      dir,
      async close() {
        server.close()
        server.closeAllConnections()
        await rm(dir, { recursive: true, force: true })
      },
    }
  } catch (error) {
    server.close()
    await rm(dir, { recursive: true, force: true })
    throw error
  }
}
