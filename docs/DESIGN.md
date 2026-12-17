# OpenCode 통합 설계

## 버전과 선택 근거

현장 CLI와 같은 [v2.5.1 소스](https://github.com/anomalyco/opencode/tree/v2.5.1/packages/plugin)에서 확인한 SDK는 `@opencode/plugin` 2.5.1이다. 별도 설치된 개발용 SDK는 발견하지 못했다. [Promise API](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/plugin/src/promise/plugin.ts)의 define은 객체를 그대로 돌려준다. 이 플러그인은 기본 export로 id와 setup을 제공하고 [JSON Schema](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/schema/src/tool.ts)를 직접 등록한다. [공식 설치 문서](https://opencode.ai/docs/plugins/)의 디렉터리 로딩과 실제 CLI에서 도구 등록을 대조했다.

[DCP의 요청 직전 치환 방식](https://github.com/Tarquinen/opencode-dynamic-context-pruning#how-it-works)처럼 원본 기록을 보존한다. 폐기 범위는 모델이 고른 두 제어 호출과 그 사이의 검증된 읽기 전용 단계로 제한한다.

## 시간축과 무결성

1. `ctx.tool.transform`이 도구를 등록한다. 정의는 setup에서 한 번 등록하고 요청 사이에도 바뀌지 않는다(CR-02). 상한과 자격 요건은 도구를 숨기는 대신 실행 시점에 검사한다. 실행 시점에는 같은 응답의 다른 도구가 아직 실행 중일 수 있다. 제어 호출은 세션별 임시 상태와 영수증을 기록한다.
2. 다음 [session.context 또는 session.compaction](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/plugin/src/promise/session.ts)에서 정산한다. [원본 메시지 변환](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/core/src/session/runner/to-llm-message.ts)은 assistant ID를 유지하고 로컬 결과를 별도 tool 메시지로 만든다. 각 경계는 assistant ID, 호출 ID, 이름, 성공한 결과의 표지로 확인한다. 읽기 묶음은 호출과 결과의 순서·이름·ID를 검사한다. 이후 요청에서도 구간 안의 메시지와 도구 ID 해시를 다시 대조한다.
3. `note`는 Checkpoint 호출까지의 공통 prefix를 유지하고 결과 하나를 미래 메모로 바꾼다. `receipt`는 Checkpoint 결과도 유지하고 Rewind 호출의 메모와 성공 결과를 남긴다. 두 방식 모두 탐색 단계 전체와 Rewind 응답의 일반 텍스트·reasoning을 제외한다. 이후 작업은 그대로 따라온다. 원본 객체를 수정하지 않는다. `systemGuidance: true`이면 판단 기준을 system 프롬프트 끝에 하나의 텍스트 파트로 덧붙인다. 끝에 덧붙이므로 캐시된 prefix는 그대로 유지된다.
4. 세션 ID별로 OpenCode 플러그인 저장소를 사용한다. 저장하는 내용은 지점, 목적, 미래 메시지, 구간·증거 해시, 카운터, 최근 16개의 제어 처리 결과다. 원본 파일 조회나 reasoning을 따로 복제하지 않는다. 메모에 민감한 내용을 넣으면 OpenCode 저장소에도 남는다. 동일 프로세스 안에서 세션별 Promise 큐로 상태 갱신을 직렬화한다. 같은 세션을 여러 서버에서 동시에 쓰는 동작은 지원하지 않는다.
5. 새 사용자 입력, 누락·오류가 있는 제어 결과, 섞인 제어 호출, 인식하지 못한 파트, 쓰기 가능 도구는 폐기 경계로 사용하지 않는다. 불일치 시 원문을 유지한다. 외부 편집, 다른 프로세스, 같은 이름으로 교체된 읽기 도구의 부작용은 감지할 수 없다. Code Mode 내부 호출은 지원하지 않는다. 플러그인은 권한 통제나 작업 트리 백업 수단이 아니다.
6. budget과 perTurn은 기본 무제한이다(`null`/`'unlimited'` 허용). 성공한 Rewind가 많다는 것 자체를 비정상으로 취급하지 않으며, 상한을 지정했을 때만 실행 시점에 검사한다. 반복 차단은 Evidence Fingerprint로만 판단한다. 구간마다 도구 이름·정규화된 인수·결과 해시로 만든 순서 무관 지문을 계산해 직전 성공 구간과만 비교한다. 동일 조회의 재획득은 새 근거가 아니고, 결과가 실제로 다르면 새 근거이며, 문장만 다시 쓴 미래 메시지는 새 근거가 아니다. 반복이 정산 시 차단되면 열린 지점을 닫는다. 거절은 두 부류로 나뉜다. 자격 미달(근거 없음, 활성 지점 없음, 동일 근거 재 Rewind, 선택 상한 도달)은 해당 호출만 거절하고 지점을 열어 둔다. 무결성 위반(상태 실패, 세션 불일치, 호출·결과 불일치, 읽기 전용 경계, 승인 범위 상실)은 승인 없이 거절하고 원본을 보존한 채 fail-open한다. 턴 전체 잠금이나 안전 차단 누적으로 확대하지 않는다. 일반 read 재시도, 답변 지연이나 다른 도구의 무한 호출까지 제한하지 않는다.

## 조회 전에 만든 메모

xhigh에서 모델이 실제로 조회하기 전에 수식을 지어내는 사례가 있었다. `requireRead: true`(기본)이면 확인한 Checkpoint와 현재 위치 사이에 read, grep 또는 glob의 비어 있지 않은 text 결과가 하나 이상 있어야 한다. 그 전에는 Rewind 호출을 실행 시점에 거절하고, 정산할 때도 결과를 다시 확인한다. 이 거절은 자격 미달에 속하므로 해당 호출만 거부되고 Checkpoint는 열린 채 남는다. 조회를 마치면 바로 재시도할 수 있다. 거부한 호출 자체는 원본 타임라인에 남지만 경계나 근거로도 취급하지 않는다. 정의는 바뀌지 않으므로 캐시 prefix가 유지된다.

결과의 관련성이나 진위를 자동 판정하지 않는다. 도구가 오류를 일반 문자열로 반환하면 통과할 수 있다. 순수 추론을 정리하는 용도는 `"requireRead": false`로 끈다. 기존 활성 지점에는 생성 시의 옵션이 적용된다.

## Compaction과 요청 경로

[실행 루프](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/core/src/session/runner/llm.ts)가 먼저 [Compaction](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/core/src/session/compaction.ts) 필요성을 검사한다. 현재 모델의 마지막 사용량에 그 뒤의 tool 결과 등 미계측분 추정을 더한다. 첫 요청에는 추정치를 쓴다. [기본 규칙](https://opencode.ai/docs/compaction/)에서 96,000 입력 창이면 여유 16,000을 뺀 80,000이 자동 발동선이다. 따라서 Rewind 직후의 작은 요청이 나가기 전에 이미 요약이 시작될 수 있다. 실제 비용·토큰 집계를 소급해서 줄이지 않는다.

[요청 구성기](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/core/src/session/model-request.ts)가 일반 요청과 요약 요청의 서로 다른 훅을 호출한다. 요약 지시문은 이후에 붙는다. 미완료 지점은 요약 시 보수적으로 무효화하고, 이미 성공한 구간은 양쪽 모두에서 제외한다. 텍스트 요약의 원본 구간이 사라지면 첫 conversation-checkpoint 메시지에 빠진 미래 메모를 다시 붙인다. [최근 대화 직렬화](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/core/src/session/recent-text.ts)는 훅과 별도로 이루어져, 저장된 제어 결과 표지를 이용해 recent-context에 재등장한 구간도 치환한다.

이 복원은 2.5.1의 텍스트 형식에 의존한다. 이미 생성된 자유 형식 요약에서 섞인 문구를 완벽히 제거할 수 없다. 백그라운드 선요약, 긴급 축소 과정에서 저장본으로 재조립하는 경우, 암호화된 native window, 세션 fork·revert, 다른 메시지 편집 플러그인과 동시 사용에는 같은 보장이 없다. title과 별도 generate 호출에는 개입하지 않는다.

[OpenAI 호환 직렬화](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/ai/src/protocols/openai-chat.ts)는 관찰한 필드에 따라 reasoning을 다시 보낼 수 있다. [oMLX 템플릿 처리 예시](https://github.com/jundot/omlx/blob/main/omlx/engine/batched.py)는 토크나이저와 모델 설정에 따라 달라진다. 설치 서버의 정확한 계측은 해당 서버 OpenAPI에서 확인한 /v1/tokenize와 실제 응답 usage로 수행했다.

## 진단과 다음 검증

`diagnostics`는 opt-in이다. 지정한 절대 경로의 JSONL과 `*.events.jsonl` 부수 파일에 0o600 권한으로만 기록하고 외부로 전송하지 않는다. 모델 입력이나 도구 정의는 기록으로 인해 바뀌지 않는다. LLM 호출 기반 평가는 없다.

주 로그에는 두 종류 행이 함께 남는다. 투영 행(`kind` context/compaction)은 훅 종류, 활성 상태, 성공·차단·안전 차단 수, 남은 예산(상한을 지정하지 않았으면 null), 저장소 접근 포함 변환 시간, 전후 bytes 분류값과 estimatedTokens에 더해 절단 번호와 시작·끝 메시지 ID와 지식, 각 절단의 Evidence Fingerprint, 직전 반복 차단(`lastRepeat`)과 그 근거 지문(`lastEvidence`), 제거된 메시지의 ID·역할·파트(도구 호출 이름과 인수, 도구 결과 값 포함), 중복 안내 개수, 전후 메시지 수를 기록한다. 제어 호출 행은 action, 세션, 메시지 ID, 도구 ID, 거절 여부와 거절 부류(`category`: eligibility/integrity), 반복 거절 여부(`repeatRefusal`)와 영수증 전문을 기록한다. bytes는 훅의 UTF-8 내용 크기이며 도구는 이름과 인수 또는 결과를 기준으로 센다. estimatedTokens는 총 바이트를 4로 나눈 근사치다. JSON 전체 크기나 모델 토큰 수와 다르다. 요약에 합쳐진 메모는 사용자 텍스트로 집계된다. 비영어 텍스트, 로그 숫자, 미디어에서 오차가 클 수 있다.

부수 파일은 `ctx.event.subscribe`로 서버 이벤트 스트림을 읽기 전용 구독한다. step 시작·첫 토큰·종료·실패, reasoning 종료(전문 포함), 도구 입력 시작·호출·성공·실패, compaction 시작·종료·실패의 12종과 envelope ID, 시각, 세션 ID, assistant 메시지 ID를 남긴다. 토큰 수, 캐시 읽기·쓰기, 비용, 종료 사유, 압축 요약 bytes는 서버 보고 값을 그대로 기록하고 재계측하지 않는다. KV 전용 메모리는 미측정으로 둔다(CR-00). Rewind 이전 reasoning, 보존된 지식, Rewind 이후 reasoning은 메시지 ID로 연결할 수 있다. 인증 헤더는 기록하지 않는다. GUI나 대시보드는 없다.

다음 검증은 여러 과제의 순서를 바꿔 반복하고, 동일 조회를 줄인 경우와 필요한 재검증을 막은 경우를 따로 채점하는 것이다. 모델별 템플릿, 실행 중인 서버의 prefill 계측, KV 블록별 점유와 만료 관측, 장기 세션의 메모 정정 및 보존 정책도 필요하다.

### 실험에서 검증한 선택 옵션

`guardRepeat: true`(기본)는 Rewind 다음 첫 assistant 단계 전체가 read일 때만 동작한다. 과거 구간의 성공한 읽기와 새로 실행한 읽기의 경로, offset, limit, 반환 텍스트를 SHA-256으로 비교한다. 일치하는 결과만 그 자리에서 중복 안내로 치환한다. 실제 읽기 비용은 이미 지불한 상태다. 모델이 원문을 재요청하면 다음 단계에는 보여준다. 새 증거가 있는 정상 재조회는 다음 단계에서 허용되지만, 같은 근거를 반복하는 진행 없는 단계는 차단된다. 이 안내는 재삽입 억제일 뿐이고 정산의 Evidence Fingerprint 반복 가드(직전 성공 구간과만 비교, 지점 종료)와는 별개의 장치이다. 도구가 반환한 텍스트 밖의 변화는 판단할 수 없다. 새 증거가 필요하거나 정확한 인용이 중요한 과제에서는 끄는 편이 낫다. 이 옵션은 요약의 recent-context로 직렬화된 재조회까지 추적하지 않는다.

## 두 단계 Rewind

`preflight: true`이면 chrono_rewind의 입력 스키마는 추가 속성이 없는 빈 객체다. 첫 호출은 메시지를 받지 않는다. 별도 도구 chrono_send도 함께 등록한다. 정의는 정적으로 등록되므로 요청 사이에도 도구 목록은 그대로고, 승인되지 않은 전송은 실행 시점에 거절된다. requireRead는 이 설정과 무관하게 기본값이 true다. 조회 전에도 빈 검사 요청은 허용해 거부 사유를 전달한다.

1. 검사 시점에 현재 세션과 턴의 상한, 유효한 지점과 조회 여부를 검사한다. 다음 context 훅에서 단독 검사 호출과 완료 결과, 탐색 범위, 위험한 호출 여부, 직전 조사와 같은 목적 및 근거인지까지 다시 대조한다. 승인 전에는 예산을 차감하거나 원문을 삭제하지 않는다.
2. 승인 상태는 해당 지점과 검사 호출 ID, 순서대로 나열한 탐색 단계 ID와 조회 인수·결과의 해시에 묶인다. 승인된 요청에서만 전송 호출이 통과된다. 같은 입력의 재요청은 같은 승인을 본다. 사용자 메시지, 중간 단계, 병렬 실행 또는 승인 후 전송 전에 시작된 Compaction은 승인을 무효화한다.
3. 전송 시에는 중복 메시지와 한도를 확인한다. 다음 훅에서 검사와 전송이 바로 이어졌는지, 조회 근거가 동일한지 확인한 뒤 한 번만 적용한다. receipt 모드에서는 빈 검사 호출의 결과에 지식을 넣어 과거의 긴 전송 인수를 예시로 남기지 않는다. 실제 기록은 보존한다.

도구 스키마가 모델의 임의 출력을 완전히 제한하지는 않는다. 숨은 도구를 호출하거나 일반 응답에 미리 메모를 쓰거나 오래 추론할 수 있다. 중복 메시지, 최종 전달 중 생긴 병렬 작업은 메모를 생성한 뒤에야 판별할 수 있다. 이 모드는 사전 검사로 절약할 생성 비용과 추가 모델 요청 비용을 함께 측정하도록 선택형으로 제공한다. 정의가 바뀌지 않으므로 정의 변경으로 인한 캐시 손실은 없다.
