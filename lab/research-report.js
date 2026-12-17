// Summarize recorded trials without treating missing metrics as zero.
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const chapter = process.argv[2]
if (!/^CR-\d\d$/.test(chapter ?? '')) throw Error('Pass chapter ID')
const root = 'docs/results/' + chapter
const runs = []
async function visit(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) await visit(path)
    else if (entry.name === 'manifest.json') {
      const manifest = JSON.parse(await readFile(path, 'utf8'))
      const files = await readdir(directory)
      const pipeline = files.find((f) => f.endsWith('-pipeline-baseline.json') ||
        f.endsWith('-pipeline-directed.json') || f.endsWith('-pipeline-guided.json') ||
        f.endsWith('-pipeline-autonomous.json'))
      const data = pipeline ? JSON.parse(await readFile(join(directory, pipeline), 'utf8')) : manifest
      const steps = data.steps ?? []
      const sum = (fn) => steps.length && steps.every((s) => Number.isFinite(fn(s)))
        ? steps.reduce((n, s) => n + fn(s), 0) : null
      const input = sum((s) => s.input ?? s.usage?.prompt_tokens)
      const cached = sum((s) => s.cached ?? s.usage?.prompt_tokens_details?.cached_tokens)
      const output = sum((s) => s.output ?? s.usage?.completion_tokens)
      const reasoning = sum((s) => s.reasoning ?? s.usage?.completion_tokens_details?.reasoning_tokens)
      const seconds = data.elapsed != null ? data.elapsed / 1000 :
        manifest.end && manifest.start ? (manifest.end - manifest.start) / 1000 :
        manifest.endUnix ? manifest.endUnix - manifest.startUnix : null
      const correct = data.scores ? data.scores.filter((s) => s.correct).length + '/' + data.scores.length :
        data.turns ? data.turns.filter((s) => s.grade.correct).length + '/' + data.turns.length : '미측정'
      runs.push({ path, status: manifest.status ?? (data.complete ? 'COMPLETED' : 'PARTIAL'),
        name: manifest.id ?? manifest.spec?.name ?? directory.split('/').at(-1), correct,
        seconds, requests: steps.length, input, cached, output, reasoning, data })
    }
  }
}
await visit(root)
const fmt = (v) => v == null || !Number.isFinite(v) ? '미측정' : Number(v.toFixed(2)).toLocaleString('ko-KR')
const rows = runs.map((r) => `| [${r.name}](../results/${r.path.slice('docs/results/'.length)}) | ${r.status} | ${r.correct} | ${fmt(r.seconds)} | ${r.requests} | ${fmt(r.input)} | ${fmt(r.cached)} | ${fmt(r.output)} | ${fmt(r.reasoning)} |`)
const report = `# ${chapter} 실험 보고서

## 1. Executive Summary

기록된 시행은 ${runs.length}개다. 아래 값은 각 시행에서 확보한 계측이며 부분 실행은 완료 성능으로 해석하지 않는다.

## 2. 실험 환경과 재현 방법

Swift-Qwen4-35B-A3B-oQ3e-mtp, XHigh, temperature 0을 사용했다. 각 시행의 설정과 실행 방법은 연결된 manifest 및 실행 로그에 있다. CR-00의 환경 제한이 적용된다. 서버 캐시는 공유되며 초기화하지 않았다.

## 3. 결과 비교표

| 시행 | 상태 | 정답 | 초 | 요청 | 입력 | 캐시 적중 | 출력 | reasoning |
|---|---|---:|---:|---:|---:|---:|---:|---:|
${rows.join('\n')}

## 4. 컨텍스트와 비용의 변화

아래 막대는 관측된 경과 시간이다. 부분 시행과 완료 시행의 직접 비교에는 사용할 수 없다.

${runs.map((r) => r.seconds == null ? '' : `- ${r.name} ${'▰'.repeat(Math.max(1, Math.round(30 * r.seconds / Math.max(...runs.map((x) => x.seconds ?? 0)))))} ${fmt(r.seconds)}초`).join('\n')}

요청별 입력, 캐시, 시간은 원시 파일의 steps에 있다. 출력에는 reasoning이 포함된다.

## 5. 실패 사례 분석

${runs.map((r) => `- ${r.name}의 상태는 ${r.status}이다. ${r.data.error ?? '상세 단계 및 요청은 원시 기록을 참조한다.'}`).join('\n')}

## 6. 가설 평가

아래 시행은 관측 자료다. 조건 누락과 반복 수를 고려해 연구 질문별 결론은 별도 분석에서 판단한다.

## 7. 최종 판단 및 한계

시행 간 캐시와 순서 효과가 통제되지 않은 경우 시간 차이를 단일 정책의 인과 효과로 해석할 수 없다. 실패 시행도 표에 포함했다.

## 8. 부록

- 원시 자료는 위 표의 시행별 manifest와 같은 폴더에 있다.
- [실험 실행기](../../lab/research-trial.py), [단기 과제 실행기](../../lab/research-task.js), [원자료 요약기](../../lab/research-report.js)
- 재생성 명령 \`node lab/research-report.js ${chapter}\`
`
await writeFile('docs/research/' + chapter + '-report.md', report)
