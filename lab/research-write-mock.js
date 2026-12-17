import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fixture } from './host.js'

const lab=await fixture((_body,res,index)=>{
  res.writeHead(200,{'content-type':'text/event-stream'})
  const send=(delta,finish)=>res.write('data: '+JSON.stringify({
    id:'mock',object:'chat.completion.chunk',created:1,model:'probe',
    choices:[{index:0,delta,finish_reason:finish}]
  })+'\n\n')
  if(index===0) {
    send({role:'assistant',tool_calls:[{index:0,id:'call1',type:'function',
      function:{name:'write',arguments:JSON.stringify({path:'solution.js',content:'written'})}}]},'tool_calls')
  } else send({role:'assistant',content:'DONE'},'stop')
  res.end('data: [DONE]\n\n')
},{plugin:false,restricted:true,customFiles:{'solution.js':'original'},writableFiles:['solution.js'],
   compaction:{background:false}})
try {
  await lab.run('Write solution.js')
  assert.equal(await readFile(join(lab.cwd,'solution.js'),'utf8'),'written')
  console.log('isolated write guard passed')
} finally {await lab.close()}
