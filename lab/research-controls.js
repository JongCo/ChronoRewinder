// Deterministic control-policy experiments; no model calls.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as baseline from '../src/timeline.js'

const out=process.argv[2]
if(!out) throw Error('output directory required')
await mkdir(out,{recursive:true})
const source=await readFile('src/timeline.js','utf8')
const needle="prev && range.evidence && prev.evidence === range.evidence &&"
if(!source.includes(needle)) throw Error('Cannot isolate evidence duplicate check')
const variantDir=resolve('.lab/variants/control-no-evidence-dedupe')
await mkdir(variantDir,{recursive:true})
await writeFile(variantDir+'/timeline.js',source.replace(needle,'false && '+needle))
const relaxed=await import(pathToFileURL(variantDir+'/timeline.js'))
await writeFile(out+'/no-evidence-dedupe.patch-source.js',source.replace(needle,'false && '+needle))
function scenario(api,{budget=6,sameEvidence=false,sameNote=false,changedPurpose=false}={}) {
  const state=api.initial(), messages=[{id:'u',role:'user',content:[{type:'text',text:'Task'}]}]
  const options={budget,perTurn:20,requireRead:true,preflight:false}
  let serial=0
  const trace=[]
  const view=()=>api.project(state,messages,'context','receipt',true)
  function step(name,input,text) {
    const n=++serial,id='c'+n,messageID='m'+n
    if(name.startsWith('chrono_')) text=api.command(state,name.slice(7),input,{id,messageID},options)
    messages.push({id:messageID,role:'assistant',content:[{type:'tool-call',name,id,input}]})
    messages.push({role:'tool',content:[{type:'tool-result',name,id,result:{type:'text',value:text}}]})
    view()
    return text
  }
  for(let i=0;i<8;i++) {
    const purpose=changedPurpose?'purpose'+i:'investigate'
    const checkpoint=step('chrono_checkpoint',{purpose})
    if(!checkpoint.includes('Checkpoint requested')) {trace.push({i,checkpoint});continue}
    step('read',{path:sameEvidence?'same.txt':'file'+i+'.txt'},sameEvidence?'same data':'data '+i)
    const message=sameNote?'same knowledge':'knowledge '+i
    const before=state.cuts.length
    const receipt=step('chrono_rewind',{message})
    trace.push({i,accepted:state.cuts.length>before,receipt,cuts:state.cuts.length,strikes:state.strikes})
  }
  return {cuts:state.cuts.length,trace}
}
const results={
  C0_same:scenario(baseline,{sameEvidence:true}),
  C1_same:scenario(relaxed,{sameEvidence:true}),
  C0_normalized:scenario(baseline,{sameEvidence:true,sameNote:true}),
  C0_new_evidence:scenario(baseline,{changedPurpose:true}),
  C0_budget6:scenario(baseline,{budget:6,changedPurpose:true}),
  C2_budget12:scenario(baseline,{budget:12,changedPurpose:true}),
}
await writeFile(out+'/control-results.json',JSON.stringify(results,null,2))
console.log(Object.fromEntries(Object.entries(results).map(([k,v])=>[k,v.cuts])))
