# Chrono Rewinder

> Let the agent travel backward in time, while its knowledge moves forward.

OpenCode 2에서 에이전트가 읽기 전용 조사를 끝낸 뒤, 근거와 결론을 조사 시작 지점으로 가져오는 실험용 플러그인이다. **Knowledge Density over Compression**을 설계 기준으로 삼았다. 1만 토큰을 써서 알아낸 사실을 계속 활용하는 데 3천 토큰이 필요하다면 그만큼 남긴다. 재확인, 근거 손실, 전체 완료 시간까지 함께 평가한다.

```text
실제 기록   사용자 요청 → Checkpoint → 파일 조회·응답·검증 → Rewind → 후속 작업
모델 입력   사용자 요청 → Checkpoint → 근거를 담은 미래 메시지      → 후속 작업
```

OpenCode의 세션 기록은 그대로 두고 매 모델 요청에서만 메시지를 재구성한다. 파일, Git, 실행 중인 프로세스나 서버 상태에는 롤백이 없다.

## 설치와 제거

OpenCode **2.5.1**에서 확인했다. 런타임 의존성이 없는 ESM 플러그인이므로 별도 빌드나 npm 설치가 필요 없다. OpenCode v1 플러그인 API는 지원하지 않는다. Linux에서 검증했고 macOS 실행은 미검증이다.

사용할 프로젝트의 `opencode.jsonc`에 아래 항목을 병합한다. `package`는 이 프로젝트를 내려받은 **디렉터리**의 절대 경로 또는 설정 파일 기준 상대 경로다.

```json
{
  "plugins": [
    {
      "package": "./ChronoRewinder",
      "options": { "delivery": "note" }
    }
  ],
  "compaction": { "background": false }
}
```

- 새 `opencode run --standalone` 또는 해당 프로젝트를 새로 연 OpenCode에서 사용한다. 전역 설정과 기존 세션을 자동으로 바꾸지 않는다.
- 배포본은 `npm pack`으로 만들 수 있다. 압축을 푼 뒤 `package.json`이 있는 폴더를 지정한다.
- 제거하려면 해당 플러그인 항목을 지우고 직접 변경한 compaction 설정을 복원한 다음 OpenCode를 다시 연다. 세션 DB의 원본과 플러그인 저장 데이터는 삭제하지 않는다. OpenCode가 이미 만든 요약은 유지된다. 직접 지정한 진단 로그도 별도로 남는다.

| 옵션 | 기본값 | 동작 |
|---|---|---|
| budget | 무제한 | 세션 전체의 성공한 Rewind 상한. 양수 정수를 지정하면 실행 시점에 검사하고, `null`/`"unlimited"`이면 제한 없음 |
| perTurn | 무제한 | 새 prompt가 올 때까지의 성공 상한. budget과 같은 규칙 |
| delivery | note | Checkpoint 결과에 지식을 넣는다. receipt는 Rewind 도구 호출과 성공 결과도 남긴다 |
| guardRepeat | true | Rewind 직후 첫 단계의 동일한 read 결과에만 중복 안내를 표시한다. 새 증거가 있는 재조회는 다음 단계에서 가능하다 |
| requireRead | true | Checkpoint 뒤 비어 있지 않은 read, grep 또는 glob 텍스트 결과가 있어야 Rewind를 허용한다. 추론만 하는 작업은 false로 끈다 |
| systemGuidance | true | 실사용 정책의 판단 지침(조사·Rewind·Commit 시점과 과거 메모 작성 기준)과 Evidence·Knowledge·Benefit 한 문장을 system 프롬프트 끝에 하나의 텍스트 파트로 덧붙인다. 고정 템플릿, 강제 가설 열거, 정량 계산은 요구하지 않는다 |
| preflight | false | 메시지 작성 전 빈 인수 검사. 승인 전에는 전송이 실행 시점 거절된다 |
| review | false | Rewind 도구 설명에 Evidence, Knowledge, Benefit 세 질문과 Commit 선택 기준을 덧붙인다 |
| diagnostics | 미사용 | 지정한 절대 경로의 JSONL에 투영·제어 호출 통계를, `*.events.jsonl` 부수 파일에 서버 이벤트를 기록한다. 상위 폴더가 있어야 한다 |

성공한 Rewind가 여러 번 나온다는 것 자체는 비정상이 아니며, 별도의 턴 단위 잠이나 안전 차단 누적으로 확대되지 않는다.

## 지식 노트 미리보기 (TUI 전용)

TUI 세션에 Knowledge Note Preview가 두 형태로 나타난다. 입력창 위에는 한 줄 상태(Checkpoint 목적 + 최신 Cut 상태)만 표시되고, 전체 미리보기는 `/chrono` 명령(명령 팔레트에도 노출)으로 여는 세션 패널에 담긴다. 패널은 호스트가 크기·포커스·전체화면을 관리하며 좁은 터미널에서는 자동 전체화면, 닫으면 화면에서 완전히 사라진다. 패널이 포커스를 가진 동안 `Esc`로 닫고 `f`로 전체화면 전환할 수 있다(패널 스코프 키맵이라 세션 키와 충돌하지 않는다). 세션 밖에서 열려고 하면 토스트로 안내한다. panel API가 없는 구버전 호스트에서는 기존처럼 입력창 위에 전체 미리보기가 유지된다. `chrono_rewind`/`chrono_send`가 실제로 생성 중인 노트를 호스트가 이미 내보내는 네이티브 도구 입력 이벤트(`session.tool.input.started/delta/ended`)에서 그대로 추출해 스트리밍한다. 재현 애니메이션, 타이머, 추가 LLM 호출이 없고, 표시된 텍스트는 모델 컨텍스트에 들어가지 않는다.

- 상태는 Drafting → Ready → Rewind Confirmed로 진행된다. Rewind Confirmed는 서버가 `settle()`이 컷을 확정한 뒤 RPC 확인 채널로 알리는 이벤트가 도착할 때만 표시되므로, Rewind가 실제로 성공한 경우에만 본다. 거절은 `refused`, 실행 실패는 ✗로 표시되며 성공으로 바뀌지 않는다.
- 연속 Rewind는 도구 호출 id별로 격리된다. 한 세션에서 최근 호출 3개를 표시하고 호출 이력은 8개로 제한된다.
- 활성화에 별도 설정이 필요 없다. `package.json`의 `./tui` export가 호스트의 `features.tui` 게이트를 열며, 플러그인 설치 후 TUI를 다시 열면 활성화된다. 패널 열기/닫기는 `/chrono` 슬래시 명령(팔레트 포함)과 패널 내 `Esc`뿐이며 전역 키바인드는 지정하지 않는다(충돌 방지).
- TUI 없이(headless `opencode run`) 동작한다. 투영과 Rewind 거절/성공 판단은 미리보기와 무관하게 동일하고, 미리보기 쪽 실패는 실행에 영향을 주지 않는다. 확인 채널은 live 전용이므로 미리보기가 열려 있던 동안 관측된 호출만 확정 상태를 받는다. 거절은 두 부류로 나뉜다. 자격 미달(조회 없음, 활성 지점 없음, 직전 구간과 동일한 근거의 재 Rewind, 선택 상한 도달)은 해당 호출만 거절하고 Checkpoint를 열어 둔다. 지시를 충족하면 바로 재시도할 수 있다. 무결성 위반(상태 저장 실패, 세션 불일치, 호출·결과 불일치, 읽기 전용 경계 침범, 승인 범위 상실)은 승인 없이 거절하고 원본 기록을 보존한 뒤 정상 진행으로 넘긴다. 반복 차단은 Evidence Fingerprint로만 판단한다. 구간마다 도구 이름·정규화된 인수·결과 해시로 만든 순서 무관 지문을 계산해 직전 성공 구간과만 비교한다. 같은 조회를 다른 순서로 반복해도 같은 근거이고, 결과가 실제로 다르면 새 근거이며, 사실 그대로 문장만 바꿔 쓴 미래 메시지는 새 근거가 아니다.

도구 정의는 요청 사이에도 항상 동일하게 공개된다(CR-02). 상한·자격 요건은 도구 호출 실행 시점에 검사하며, 어기면 거절 사유를 돌려준다. 시간축을 재구성하는 투영은 모델 입력과 도구 목록을 바꾸지 않는 기록만 추가한다.

시간이동을 막으려면 상한을 0으로 지정한다. 백그라운드 요약은 열려 있는 Checkpoint를 무효화할 수 있으므로 실험에서는 껐다. 최근 대화를 그대로 유지하는 기본값 `keep.tokens=15000`도 테스트했다. 다른 플러그인과의 충돌을 조사할 때는 `"keep": {"tokens": 0}`으로 원문 재생을 끌 수 있다. 이 설정은 요약 손실 가능성을 높인다.

## 에이전트 지침

`systemGuidance: true`(기본)일 때 플러그인이 판단 지침을 system 프롬프트 끝에 자동으로 덧붙인다. 공통 prefix 뒤쪽에 하나만 추가하므로 캐시 prefix는 그대로 유지된다. 고정 항목 템플릿, 강제 가설 열거, 사전 메모 검토 추론, 고정 토큰 수, 정량적 이득 계산은 요구하지 않는다. 아래 내용을 프로젝트의 AGENTS.md에 선택적으로 추가할 수도 있다.

> 큰 읽기 전용 조사를 시작하기 전에, 얻게 될 지식이 전체 exploration 기록을 보존하는 것보다 더 유용할 수 있을 때만 chrono_checkpoint를 단독 호출하라. 조사가 끝났고 필요한 지식을 보존할 수 있고 버리는 기록이 더 이상 필요 없을 때 chrono_rewind를 단독 호출하라. 원본 기록이 계속 유용하거나 Rewind의 이득이 작으면 chrono_commit으로 닫아라. Checkpoint가 있다는 이유만으로 Rewind하지 말고, Rewind를 정당화하려고 추가 조사를 하지 않는다. 과거의 나에게 보내는 메모는 조사 기록 전체를 그대로 옮기는 것이 아니라, 조사에서 확보한 결과만 담는다. 확인된 발견, 관련 근거, 이미 끝난 추론의 결론을 보존하라. 반복 조사나 재평의를 막을 수 있다면 배제한 가설과 그 이유를 포함하라. 확인된 사실과 가정을 구분하라. 관련 있으면 미확인 질문과 다음 행동을 보존하라. 과거의 나는 이미 끝난 일을 반복하지 않고 과제를 이어갈 수 있어야 한다. 메시지를 짧게 하려고 필요한 정보를 빼지 않는다. 긴 추론이나 원본 조사 기록을 재현하지 않는다. 과점에 맞는 자연스럽고 간결한 형식을 사용하라. 판단할 때는 근거·지식·이득을 저울질하되 정량 계산이나 별도 체크리스트는 요구하지 않는다.

`"review": true`는 같은 판단 기준을 Rewind 도구 설명에도 덧붙인다. 별도 모델 호출이나 추가 인수는 없다. 출처와 결론을 메모에 넣고 체크리스트는 반복하지 않는다.

| 질문 | 판단 기준 |
|---|---|
| Evidence | 새로 무엇을 어디서 확인했는가? 기존 자료에서 새 결론을 도출했다면 그 자료를 명시한다. 근거가 부족하면 조사를 계속한다. |
| Knowledge | 어떤 결론을 다음 단계에서 재사용할 수 있는가? 불확실성과 다음 행동을 구분한다. 남길 성과가 작다면 Commit한다. |
| Benefit | 원문 없이 다음 작업을 진행할 수 있는가? 메모 작성과 원문 재조회 비용까지 감안해 이득이 작다면 Commit한다. |

세 질문은 모델의 판단을 돕는다. 강제로 출처의 진위를 검증하지 않는다. `requireRead: true`(기본)이면 조회 없이 Rewind를 시도할 때 실행 시점에 거절된다. 순수 추론을 정리하는 용도는 `"requireRead": false`로 끈다. 도구 정의는 어느 경우에도 바뀌지 않는다.

### 메시지 작성 전 검사

장문 메모를 쓰기 전에 검사하려면 설치 예시의 options에 `"preflight": true, "review": true`를 추가한다. 이 모드는 기본적으로 조회를 요구한다. 기존 자료에서의 추론만으로도 신청할 수 있게 하려면 `"requireRead": false`를 명시한다.

```js
chrono_checkpoint({ purpose: "두 로그에 공통인 작업과 지연 확인" })
// read로 두 로그를 조회하고 대조한다.
chrono_rewind({})
// 승인 결과가 오면 바로 다음 응답에서만 호출한다.
chrono_send({ message: "alpha와 beta의 공통 ID는 JOB-739다. beta에서 17 ms를 확인했다. verdict의 배수를 확인하라." })
```

검사를 거부하면 전송이 실행 시점에 거절된다. 거절 사유를 확인하고 원문을 유지한 채 진행한다. 승인을 받더라도 도구 호출을 병렬로 섞지 않는다. 메모의 중복 여부처럼 내용이 있어야 알 수 있는 사항은 마지막에 확인한다. 사전 검사는 추가 요청 비용이 있어 짧은 메모에는 불리할 수 있다. 도구 목록은 변하지 않으므로 캐시 손실은 없다.

### 기본 방식

각 도구는 별도 응답으로 호출한다.

```js
chrono_checkpoint({ purpose: "두 배치 로그에서 공통 작업의 지연 확인" })
// read로 두 파일을 조회하고 결과를 대조한다.
chrono_rewind({
  message: "두 로그의 공통 ID는 JOB-739다. alpha의 33 ms는 이전 실행이다. 이번 계산의 기준인 beta에는 17 ms로 기록됐다. 아직 배수를 모른다. verdict.txt를 읽고 17에 곱하라."
})
// 다음 조사에서 원문 유지가 더 유리할 때만 새 Checkpoint를 열고 닫는다.
chrono_checkpoint({ purpose: "원본 대조" })
chrono_commit({})
```

`chrono_commit`은 활성 지점만 해제한다. 한 작업에서 여러 Checkpoint를 순서대로 열 수 있다. 앞선 메모는 계속 남고 새 메모가 뒤에 붙는다. 중첩, 분기, 과거 메모 자동 정정은 지원하지 않는다.

## 검증과 재현

2026-12-17 CR-00~CR-10 결과와 한계는 [연구 종합 보고서](docs/research/SUMMARY.md)에 정리했다. 프로덕션 기본값으로 바꾼 내용과 검증 결과는 [프로덕션 보고서](docs/PRODUCTION-REPORT.md)에 정리했다. 이후의 실사용 정책 개정(무제한 기본값, Evidence Fingerprint 반복 가드, 자격·무결성 거절 분리)은 같은 보고서의 개정 절에 정리했다.

개발용 Node.js 22.8 이상과 PATH의 OpenCode 2.5.1을 사용한다. 테스트 데이터는 매번 생성한다.

```sh
npm test
npm run test:integration
node lab/report.js docs/results
```

첫 명령은 단위 테스트(실사용 정책 회귀 시나리오 8개 포함), 두 번째는 실제 CLI와 로컬 HTTP Mock Provider를 사용한다. 마지막 명령은 저장한 측정값을 요약한다. Mock은 지식의 품질이나 성능을 평가하지 않는다.

실제 추론은 아래 명령으로만 실행한다. 이 실험기는 현재 환경과 같은 `~/.config/opencode/opencode.jsonc`의 JSON 구문, `providers.omlx.settings.baseURL`, `apiKey`, `model`을 읽는다. 주석, 환경 변수 치환, 비표준 인증 구조는 실험기에서 지원하지 않는다. 신뢰하는 서버의 스킴·호스트·포트만 CHRONO_ORIGIN으로 지정한다. 평문 HTTP에는 전송 암호화가 없다. 서버가 유휴 상태일 때만 실행한다.

```sh
export CHRONO_ORIGIN='http://your-omlx-host:port'
npm run bench:omlx -- baseline consolidation directed guided autonomous
npm run bench:omlx -- --long directed baseline consolidation
npm run bench:omlx -- --long --receipt directed
npm run bench:omlx -- --long --receipt --guard directed
npm run bench:omlx -- --long --xhigh --receipt --guard baseline directed
npm run bench:omlx -- --xhigh --receipt --guard preflight
npm run bench:omlx -- --pipeline --xhigh --receipt --guard directed baseline
npm run bench:omlx -- --pipeline --xhigh --receipt --guard --require-read directed
npm run bench:omlx -- --pipeline --xhigh --receipt --guard --require-read --review guided
node lab/report.js
```

기본 실측은 low와 1,536토큰 출력 상한을 쓴다. `--xhigh`는 중계기에서 추론 강도를 xhigh로 지정하고 출력 상한을 32,768토큰으로 높인다. `--pipeline`은 별도 장문 개발 과제다. 여섯 사용자 턴에 걸쳐 대형 JS 표에서 한 줄 함수를 하나씩 이식하며, 격리된 임시 파일에만 저장한다. 기본 자동 압축 기준을 사용하고 백그라운드 선요약은 끈다. 큰 입력을 수십 번 처리하므로 실행에 수십 분이 걸릴 수 있다. [xhigh 실험의 방법과 결과](docs/XHIGH.md)를 참고한다.

장문 실험은 실제 모델 요약과 수만 토큰의 입력을 사용한다. 서버 캐시와 사용량에 영향을 준다. 결과는 `.lab/results/`에 쓴다. [측정 결과와 해석](docs/EXPERIMENTS.md), [설계와 한계](docs/DESIGN.md)를 참조한다.

## xhigh 실험 결과

96,000토큰 창에서 한 세션으로 약 27,000토큰씩 여섯 모듈을 읽고 JS 함수를 한 개씩 저장했다. 조건별 1회 측정이다.

| 조건 | 정답 | 첫 압축 단계 | 압축 횟수 | 완료 시간 |
|---|---:|---:|---:|---:|
| 기본 OpenCode | 6/6 | 3 | 2 | 14분 34초 |
| 매번 Rewind 지시 | 6/6 | 6 | 1 | 15분 43초 |
| 세 질문과 조회 조건, 모델이 선택 | 5/6 | 6 | 1 | 13분 52초 |

세 번째 조건에서 조회 전 Rewind 3회가 거절됐지만 미래 메시지는 이미 생성된 상태였다. 이후 추가한 사전 검사 방식은 별도 xhigh 시험에서 거절된 호출의 메모가 0바이트였고 승인 후에만 439바이트를 전송했다. 위 표의 세 조건에는 사전 검사를 사용하지 않았다. [실험과 해석](docs/XHIGH.md)에서 메모 정확도, 캐시 손실과 추가 요청 비용을 확인할 수 있다.

## 초기 low 실험 결과

2026-12-16에 OpenCode 2.5.1과 외부 oMLX 0.8.6rc1의 Qwen4 35B A3B로 확인했다. 28개 단위 테스트와 8개 CLI 통합 시나리오가 통과했다. 초기 low 실험 10회에서 62개 요청의 서버 입력 토큰과 템플릿 재계측 토큰이 일치했다. 두 예비 실패는 실험 노트에 따로 기록했다.

- 짧은 과제에서 Baseline은 7.99초, 강제 Rewind는 40.66초였다. 자율 조건에서는 시간이동을 선택하지 않았다.
- 긴 과제에서는 실제 Compaction 후에도 14,640~14,950토큰이 남았다. `delivery: "receipt"`와 `guardRepeat: true` 조합에서 입력이 34,839에서 15,370으로 줄었고, 재조회 후에도 최종 15,943토큰으로 정답의 핵심값을 유지했다.
- 장문 Baseline 48.16초, 원문을 유지한 근거 정리 53.51초, 기본 note 115.08초, receipt 103.09초, receipt와 중복 안내 62.46초였다. 모델이 같은 파일을 재조회하는 문제와 미래 메시지 작성 비용이 남았다. 각 조건 한 번씩의 관측으로 전반적인 속도 향상이나 KV 메모리 절감은 입증되지 않았다.

일회성 조회 후 곧 답할 수 있다면 그대로 끝내는 편을 권한다. 반복 조사 과제에서는 실제 사용자의 조건에서 정답과 완료 시간을 먼저 기록하며 비교할 수 있도록 두 전달 방식과 기본값으로 켜고 끌 수 있는 중복 처리를 함께 제공한다.
