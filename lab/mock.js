import assert from 'node:assert/strict'
import { fixture, note, plan, task } from './host.js'

function respond(res, step, index, high) {
  const delta = step
    ? {
      tool_calls: [{
        index: 0,
        id: 'call_' + index,
        type: 'function',
        function: { name: step[0], arguments: JSON.stringify(step[1]) },
      }],
    }
    : { content: high ? '## Objective\nContinue audit.' : 'JOB-739 51ms' }
  res.writeHead(200, { 'content-type': 'text/event-stream' })
  const send = (changes, reason, usage) =>
    res.write(
      'data: ' + JSON.stringify({
        id: 'response_' + index,
        model: 'probe',
        created: 10000,
        object: 'chat.completion.chunk',
        choices: [{ index: 0, delta: changes, finish_reason: reason }],
        usage,
      }) + '\n\n',
    )
  send({ role: 'assistant', reasoning_content: 'TRACE_' + index }, null)
  if (step) send({ content: 'STEP_' + index }, null)
  send(delta, null)
  send({}, step ? 'tool_calls' : 'stop', {
    prompt_tokens: high && step ? 83000 : 2200,
    completion_tokens: 30,
  })
  res.end('data: [DONE]\n\n')
}

function intact(body) {
  const calls = new Set()
  for (const m of body.messages) {
    if (m.role !== 'tool') assert.equal(calls.size, 0)
    for (const c of m.tool_calls ?? []) calls.add(c.id)
    if (m.role === 'tool') assert.ok(calls.delete(m.tool_call_id))
  }
  assert.equal(calls.size, 0)
}

async function check(compact) {
  const lab = await fixture(
    (_body, res, i) => respond(res, compact && i >= 4 ? null : plan[i], i, compact && (i === 3 || i === 4)),
    { restricted: true, compaction: { keep: { tokens: 0 }, background: false } },
  )
  try {
    const { session, requests, rows } = await lab.run(task)
    console.log(rows.map((r) => [r.kind, r.active, r.rewinds, r.blocked, r.before.total, r.after.total]))
    assert.deepEqual(requests[0].tools.map((t) => t.function.name).sort(), [
      'chrono_checkpoint',
      'chrono_commit',
      'chrono_rewind',
      'read',
    ])
    assert.equal(requests.length, 6)
    assert.match(JSON.stringify(requests[3]), /RAW_alpha/)
    assert.match(JSON.stringify(requests[3]), /TRACE_2/)
    for (const r of requests) intact(r)
    for (const r of requests.slice(4)) {
      assert.doesNotMatch(JSON.stringify(r.messages), /RAW_|TRACE_[123]|STEP_[123]|call_[123]/)
      assert.ok(JSON.stringify(r.messages).includes(note))
    }
    assert.deepEqual(requests[4].messages.slice(0, 3), requests[1].messages.slice(0, 3))
    if (compact) assert.equal(rows[4].kind, 'compaction')
    else {
      assert.match(JSON.stringify(requests[5]), /multiplier=3/)
      const resumed = await lab.run('Continue the audit', session)
      assert.equal(resumed.session, session)
      assert.ok(JSON.stringify(requests.at(-1)).includes(note))
      assert.doesNotMatch(JSON.stringify(requests.at(-1)), /RAW_alpha/)
    }
    console.log(compact ? 'compaction passed' : 'rewind and restart passed')
  } finally {
    await lab.close()
  }
}
await check(false)
await check(true)

async function multiple() {
  const actions = [
    ...plan.slice(0, 4),
    ['chrono_checkpoint', { purpose: 'confirm multiplier' }],
    plan[4],
    ['chrono_rewind', { message: 'NEW_EVIDENCE: multiply 17 by 3.' }],
    ['chrono_checkpoint', { purpose: 'retain original' }],
    plan[4],
    ['chrono_commit', {}],
  ]
  const lab = await fixture((_body, res, i) => respond(res, actions[i], i, false))
  try {
    const { requests, rows, events } = await lab.run(task)
    assert.equal(requests.length, 11)
    for (const r of requests) intact(r)
    const last = JSON.stringify(requests.at(-1).messages)
    assert.ok(last.includes(note))
    assert.match(last, /NEW_EVIDENCE/)
    assert.doesNotMatch(last, /RAW_|TRACE_5/)
    assert.match(last, /TRACE_8/)
    assert.match(last, /multiplier=3/)
    assert.equal(rows.at(-1).rewinds, 2)
    assert.equal(rows.at(-1).active, false)
    assert.ok(events.some((e) => e.part?.state?.output?.includes('RAW_alpha')))
    assert.ok(rows.at(-1).before.bytes.result > rows.at(-1).after.bytes.result)
    console.log('two rewinds, commit and unmodified tool history passed')
  } finally {
    await lab.close()
  }
}
await multiple()

async function retainedTail() {
  // An older turn makes OpenCode serialize the most recent exchange verbatim.
  const lab = await fixture(
    (_body, res, i) => respond(res, i >= 1 && i <= 4 ? plan[i - 1] : null, i, i === 4 || i === 5),
    { delivery: 'receipt', compaction: { background: false, keep: { tokens: 15000 } } },
  )
  try {
    const { session } = await lab.run('Earlier work')
    const { requests, rows } = await lab.run(task, session)
    assert.equal(rows[5].kind, 'compaction')
    for (const r of requests) intact(r)
    assert.ok(
      requests[5].messages.some((m) => m.tool_calls?.some((c) => c.function.name === 'chrono_rewind')),
    )
    for (const r of requests.slice(5)) {
      assert.doesNotMatch(JSON.stringify(r.messages), /RAW_|TRACE_[234]|STEP_[234]/)
      assert.ok(JSON.stringify(r.messages).includes(note))
    }
    assert.match(JSON.stringify(requests[6].messages), /recent-context/)
    console.log('receipt and native recent text passed')
  } finally {
    await lab.close()
  }
}
await retainedTail()

async function duplicateGuard() {
  const actions = [...plan.slice(0, 4), plan[1], plan[1], plan[4]]
  // No explicit guardRepeat: exercise the production default (on).
  const lab = await fixture((_body, res, i) => respond(res, actions[i], i, false), {
    delivery: 'receipt',
  })
  try {
    const { requests } = await lab.run(task)
    for (const r of requests) intact(r)
    assert.match(requests[5].messages.at(-1).content, /Chrono duplicate/)
    assert.doesNotMatch(JSON.stringify(requests[5].messages), /RAW_alpha/)
    assert.match(requests[6].messages.at(-1).content, /RAW_alpha/)
    console.log('repeated read notice and explicit raw retry passed')
  } finally {
    await lab.close()
  }
}
await duplicateGuard()

// Check the new benchmark against the same CLI without invoking a live model.
async function migration() {
  const { grade, prompt, legacy } = await import('./workload.js')
  const { writeFile } = await import('node:fs/promises')
  const { join } = await import('node:path')
  const actions = [
    ['chrono_checkpoint', { purpose: 'migrate the table' }],
    ['read', { path: 'legacy1.js' }],
    ['chrono_rewind', {
      message: 'Verified ACTIVE [54,77]. Add seven. Save stage one with constants 54 and 84.',
    }],
    ['save_stage', { source: 'export const stage1 = x => x * 54 + 84;' }],
  ]
  assert.equal(legacy(1).offset, 84)
  const lab = await fixture((_body, res, i) => respond(res, actions[i], i, false), {
    pipeline: true,
    restricted: true,
    effort: 'xhigh',
    delivery: 'receipt',
    guardRepeat: true,
    requireRead: true,
    review: true,
    compaction: { background: false },
  })
  try {
    await writeFile(join(lab.cwd, 'current'), '1')
    const { requests, rows } = await lab.run(prompt(1, true))
    assert.equal(requests.length, 5)
    assert.deepEqual(requests[0].tools.map((t) => t.function.name).sort(), [
      'chrono_checkpoint',
      'chrono_commit',
      'chrono_rewind',
      'read',
      'save_stage',
    ])
    assert.match(JSON.stringify(requests[2].messages), /p2349/)
    // Static definitions (CR-02): rewind stays visible in every request; the
    // requireRead refusal happens at execute time, not by removal.
    for (const r of requests) {
      assert.ok(r.tools.some((t) => t.function.name === 'chrono_rewind'))
    }
    const rewind = requests[2].tools.find((t) => t.function.name === 'chrono_rewind')
    assert.match(rewind.function.description, /Evidence:.*Knowledge:.*Benefit:/)
    assert.doesNotMatch(JSON.stringify(requests[3].messages), /p2349/)
    assert.equal(rows.at(-1).rewinds, 1)
    assert.deepEqual(await grade(lab.cwd, 1), { saved: true, correct: true })
    console.log('isolated migration and grading passed')
  } finally {
    await lab.close()
  }
}
await migration()

async function preflight(eligible) {
  const actions = [
    plan[0],
    ...(eligible ? [plan[1]] : []),
    ['chrono_rewind', {}],
    ...(eligible ? [['chrono_send', { message: note }], plan[4]] : []),
  ]
  const lab = await fixture((_body, res, i) => respond(res, actions[i], i, false), {
    preflight: true,
    requireRead: true,
    review: true,
    restricted: true,
    delivery: 'receipt',
  })
  try {
    const { requests, rows } = await lab.run(task)
    const schema = (i, name) =>
      requests.at(i).tools.find((t) => t.function.name === name)?.function.parameters
    for (const [i, r] of requests.entries()) {
      intact(r)
      // Static definitions: both control forms stay visible in every request.
      assert.ok(schema(i, 'chrono_send'))
      assert.ok(schema(i, 'chrono_rewind'))
    }
    assert.deepEqual(schema(0, 'chrono_rewind').properties, {})
    assert.deepEqual(schema(0, 'chrono_send').required, ['message'])
    assert.equal(rows.at(-1).rewinds, eligible ? 1 : 0)
    if (eligible) {
      assert.match(JSON.stringify(requests[3].messages), /Preflight passed/)
      assert.deepEqual(schema(3, 'chrono_send').required, ['message'])
      assert.ok(JSON.stringify(requests[4].messages).includes(note))
      assert.doesNotMatch(JSON.stringify(requests[4].messages), /chrono_send|RAW_alpha/)
    } else {
      assert.match(JSON.stringify(requests.at(-1).messages), /no successful lookup/)
      assert.equal(rows.at(-1).blocked, 1)
    }
    console.log(eligible ? 'preflight approval then note passed' : 'preflight rejected before note passed')
  } finally {
    await lab.close()
  }
}
await preflight(false)
await preflight(true)
