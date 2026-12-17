import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { grade, gradeNote, legacy, sourcePattern, stages } from '../lab/workload.js'

test('a note can have the right offset and still carry the wrong coefficient', () => {
  assert.deepEqual(gradeNote(3, 'Save x => x * 56 + 64;'), {
    expected: [20, 64],
    noteLiterals: [[56, 64]],
  })
  assert.deepEqual(gradeNote(3, 'No formula.').noteLiterals, [])
})

test('every pipeline stage has one ACTIVE pair and the grader checks the fixed bias', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'pipeline-test-'))
  try {
    for (let n = 1; n <= stages; n++) {
      const { text } = legacy(n)
      assert.equal(text.split('\n').length, 1352)
      const matches = [...text.matchAll(/ACTIVE: \[(\d+), (\d+)\]/g)]
      assert.equal(matches.length, 1)
      const [, a, b] = matches[0]
      const dest = join(cwd, 'stage' + n + '.js')
      assert.equal((await grade(cwd, n)).saved, false)
      await writeFile(dest, 'export const stage' + n + ' = x => x * ' + a + ' + ' + b + ';')
      assert.deepEqual(await grade(cwd, n), { saved: true, correct: false })
      await writeFile(dest, 'export const stage' + n + ' = x => x * ' + a + ' + ' + (+b + 7) + ';')
      assert.deepEqual(await grade(cwd, n), { saved: true, correct: true })
    }
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
})

test('fixture accepts only one bounded arithmetic module', () => {
  const valid = 'export const stage1 = x => x * 20 + 11;'
  assert.ok(sourcePattern.test(valid))
  for (
    const source of [
      valid + '\nextra',
      valid.replace('20', 'call()'),
      valid.replace('11', '1000'),
      valid.replace('stage1', 'stage9'),
    ]
  ) {
    assert.ok(!sourcePattern.test(source))
  }
})
