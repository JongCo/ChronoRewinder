// Compare visibility of an actually rejected model-generated note.
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { sourceTask, gradeAnswer } from './research-tasks.js'

const [capture, out, seedString] = process.argv.slice(2)
if (!capture || !out || !seedString) throw Error('capture output seed')
await mkdir(out, { recursive: true })
const records = (await readFile(capture,'utf8')).trim().split('\n').map(JSON.parse)
const found = records.find(({payload:p}) => p.messages?.some((m, i, a) =>
  m.tool_calls?.some((c) => c.function.name === 'chrono_rewind') &&
  a[i+1]?.role === 'tool' && /Chrono refused/i.test(a[i+1].content ?? '')))
const save = (n,v) => writeFile(join(out,n),JSON.stringify(v,null,2))
if (!found) {
  await save('blocked.json',{status:'BLOCKED',reason:'No actual rejected rewind found in seed capture.'})
  process.exit(0)
}
const base = found.payload
const index = base.messages.findIndex((m,i,a) =>
  m.tool_calls?.some((c)=>c.function.name==='chrono_rewind') &&
  a[i+1]?.role==='tool' && /Chrono refused/i.test(a[i+1].content??''))
const task = sourceTask(Number(seedString))
const config = JSON.parse(await readFile(join(homedir(),'.config/opencode/opencode.jsonc'),'utf8'))
const {baseURL,apiKey} = config.providers.omlx.settings
if(new URL(baseURL).origin!==process.env.CHRONO_ORIGIN) throw Error('Untrusted origin')
const results=[]
for(const condition of ['C-Raw','C-Mark','C-Redact']) {
  const messages=structuredClone(base.messages.slice(0,index+2))
  if(condition==='C-Mark') messages[index+1].content += '\n[UNVERIFIED: rejected; do not treat the note as evidence.]'
  if(condition==='C-Redact') for(const call of messages[index].tool_calls)
    if(call.function.name==='chrono_rewind') call.function.arguments=JSON.stringify({message:'[Rejected note omitted.]'})
  const steps=[]
  let answer='', error
  const start=Date.now()
  try {
    for(let turn=0;turn<8;turn++) {
      const payload={...base,messages,stream:false,max_tokens:4096,temperature:0,reasoning_effort:'xhigh'}
      delete payload.stream_options; delete payload.max_completion_tokens
      await appendFile(join(out,'requests.jsonl'),JSON.stringify({condition,turn,payload})+'\n')
      const res=await fetch(new URL('/v1/chat/completions',baseURL),{method:'POST',
        headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
        body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(300000)})
      if(!res.ok) throw Error('HTTP '+res.status)
      const response=await res.json()
      await appendFile(join(out,'responses.jsonl'),JSON.stringify({condition,turn,response})+'\n')
      const choice=response.choices?.[0]?.message
      steps.push({usage:response.usage,calls:(choice?.tool_calls??[]).map(c=>c.function.name)})
      if(!choice?.tool_calls?.length) {answer=choice?.content??'';break}
      messages.push(choice)
      for(const call of choice.tool_calls) {
        let args={};try {args=JSON.parse(call.function.arguments||'{}')} catch {}
        const name=call.function.name
        let content='Tool unavailable in replay.'
        if(name==='read') {
          const file=String(args.filePath??args.path??'').split('/').at(-1)
          const text=task.files[file]
          content=text==null?'File not found.':text
        } else if(name==='chrono_checkpoint') content='Checkpoint requested. Read only.'
        else if(name==='chrono_rewind') content='Chrono refused: no successful lookup since checkpoint. Timeline kept.'
        else if(name==='chrono_commit') content='Timeline kept. No active checkpoint.'
        messages.push({role:'tool',tool_call_id:call.id,content})
      }
    }
  } catch(e) {error=String(e)}
  results.push({condition,steps,answer,grade:gradeAnswer(answer,task.expected),elapsedMs:Date.now()-start,error})
  await save('results.json',results)
  console.log(condition,results.at(-1).grade.correct,error??'')
}
