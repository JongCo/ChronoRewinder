# 구현 참고 노트 (CR-00~CR-10 보고서 누적 정리)

개발에 필요한 지식만 분류하여 누적 기록한다. 보고서 전체는 컨텍스트에 유지하지 않으며, 구체적 근거가 필요할 때만 해당 보고서를 다시 참조한다.

- **확인된 사실**: 보고서·원시 자료에서 직접 확인된 것
- **반영할 사항**: 제품 기본값/구현 결정에 반영할 것
- **미검증 가설**: 추론 단계이며 검증 전까지 기본값 근거로 쓰지 말 것

원문: `docs/research/CR-XX-report.md`, 원시 결과: `docs/results/CR-XX/`

---

## CR-00 · 사전 점검 (원문: docs/research/CR-00-report.md)

### 확인된 사실
- 환경: oMLX 0.8.6rc2, Node 26.15.0, OpenCode 격리 CLI, XHigh, temperature 0, 출력 상한 32,768. 서버 `max_model_len` = 96,000.
- 모델 파일 리비전·양자화 설정, KV 전용 메모리, 서버 캐시 정책 세부 설정은 확인 불가.
- Baseline/Directed smoke 모두 정답, 총 10개 요청에서 재계측 입력과 서버 입력 일치. 단위 테스트 28개 통과.
- Rewind 투영 후 요청 입력이 3,767→1,858 토큰으로 감소(짧은 기능 점검).
- 과거 장문 실행에서 HTTP 404·출력 한도 도달 사례 → 시행별 종료 상태/부분 결과 보존 필요.

### 반영할 사항
- Diagnostics는 서버 보고 캐시 적중(`prompt_tokens_details.cached_tokens`)과 prefill/generation 시간(`prompt_eval_duration`, `generation_duration`)을 그대로 기록하고, KV 전용 메모리는 "미측정"으로 명시.
- 실패한 장문 시행도 부분 결과·종료 상태를 보존하는 기록 구조 유지.

### 미검증 가설
- (없음 — 점검 단계)

---

## CR-01 · 컨텍스트 축소와 Rewind (원문: docs/research/CR-01-report.md)

### 확인된 사실
- 4개 시행 모두 COMPLETED 6/6. B96 534.73초 < B64 574.23초(+7%) < B48 686.74초(+28%) < R96(receipt, directed) 741.64초(+39%).
- 48K에서는 파일 재조회(read 11회)와 요약 요청 표시(5회)가 늘었다. R96은 6회 rewind 시도, 3회는 checkpoint 이후 read 이전 호출(단, requireRead 꺼짐 상태라 거부 여부 미판정).
- 누적 캐시 적중률: B96 65.0%, B64 52.5%, B48 52.3%, R96 68.4%.
- 원문을 보존하지 않은 시행이라 도구 정의 변화·템플릿 prefix 사후 대조 불가.

### 반영할 사항
- 기본 context는 96K(가장 빠른 Baseline) 유지. 좁은 컨텍스트는 재조회·요약 비용 증가 → Rewind 이득 주장 시 컨텍스트 한도를 함께 기록.
- "조회 전 rewind 시도" 분류는 read 호출 존재만으로 판단 — 관련성/진실성 별도 판정 필요라는 한계 유지.

### 미검증 가설
- 단일 순차 시행, 캐시 공유 → 시간 우열의 인과 분리 불가. R96의 느린 시간도 receipt 전달·directed 지침의 영향 분리 못 함.

---

## CR-02 · 도구 가시성과 KV 캐시 (원문: docs/research/CR-02-report.md)

### 확인된 사실
- 고정 입력 캐시 재생(12건): 도구를 숨긴 HIDE는 prefix 232토큰·적중 0(32K에서 Prefill 54.38초), 유지한 KEEP은 prefix 32,018·적중 30,720(3.19초). 60K에서도 KEEP 3.55초 vs HIDE 99.5초. RESTORE(숨김 후 복원)는 적중 1,445에 그침 — 도구 제거 후 재추가도 prefix를 살리지 못함.
- 장문: B-DYNAMIC 5/6·704.18초, B-STATIC 6/6·809.71초. Static은 시도 1회·승인 0회, Dynamic은 시도 6회·승인 3회·차단 3회. Static이 더 오래 걸림 → 전체 비용 절감 미입증.
- 정적 정책의 상태 전이는 Mock 회귀에서 통과(`docs/results/CR-00/preflight/static-mock-corrected.log`). 도구 고정은 실행 검사(거부 조건)를 완화하지 않음.
- 캐시 적중이 prefix보다 큰 사례 존재 → 서버 캐시 집계와 토큰화 경로를 동일시 불가.

### 반영할 사항
- **도구 정의는 정적으로 노출**(기본값). 예산/스트릭/차단 초과 시 `e.tools`에서 동적 삭제하지 말고, 실행 시점(`execute` 내부)에서 상태 검사를 해 거부 응답을 반환 — prefix 보존 + 무결성 검사 유지. CR-10 Rfinal이 이 구성(static + note + requireRead + guardRepeat)으로 6/6·715.67초 확인.
- 정적 노출 시 모델이 거부 조건까지 시도할 수 있으므로, 거부 응답 문구는 "왜 거부인지 + 대체 행동"을 즉시 알려줄 것(기존 cancel 문구 유지).
- Dynamic 대비 Static의 행동 차이(시도 1회 vs 6회)는 가시성 단일 변수로 확정 불가 — 정적화가 행동을 바꾼다고 주장하지 말 것.

### 미검증 가설
- "정적 정의가 장문 전체 시간을 줄인다" — 미입증(B-STATIC이 더 오래 걸림). KV 이득은 캐시 재생 실험으로만 뒷받침.

---

## CR-03 · 미래 메시지 전달과 출처 (원문: docs/research/CR-03-report.md)

### 확인된 사실
- 장문 6개 모두 6/6: C-N(note) 434.71초 < C-E 429.53초 < C-F 405.28초 < C-R(receipt) 664.34초. ※ 표기 순은 시간 오름차순 아님; 핵심는 C-R이 느리고 note 계열이 빠르다는 것.
- C-F/C-E는 차단 6회·rewind 시도 12회(승인 6)로 거부 요청과 재조회가 늘었다.
- 고정 이력 재생: seed 23 메모는 47×51=2407로 오계산 → 불일치 메모 재생은 지식 전달 검증에 부적합. seed 24 후보 메모(4096 일치)는 기존+신규 과제 전 조건 정답.
- Receipt와 Note는 역할·안내 문구가 함께 달라 time 차이를 전달 방식 단독 효과로 귀인 불가.

### 반영할 사항
- **기본 전달은 note 유지**(장문에서 더 빠름, 조기 rewind 감소). receipt는 비교용으로 옵션 보존.
- future 메시지는 "실제로 완료된 조사"를 반영해야 함 — settle이 경계·read 결과를 검증한 뒤에만 cut 기록(현 구현 유지). 고정 재생의 오답 메모 전승은 "메모 진위 판정은 별도" 한계와 동일.

### 미검증 가설
- note가 receipt보다 일반적 우위 — 단일 원본 메모 파생, 순차 시행. 판단 유보.
- 출처 문구(forensics) 효과 — B-F/B-E는 기본 안내문까지 교체되어 분리 불가.

---

## CR-04 · 과거 행동 이력의 영향 (원문: docs/research/CR-04-report.md)

### 확인된 사실
- 9개 모두 COMPLETED. 장문: E-N(note) 6/6·485초, E-C(commit) 6/6·591초, E-R(receipt) 3/6·248초, B-Permuted 6/6·783초, B-Causal 2/6·157초, B-Fresh 6/6·491초.
- B-Causal은 2·3·5·6단계에서 실제 read 없이 rewind+commit 진행(requireRead 꺼짐 상태) → 2/6. 짧은 시간은 정답 유지 절감이 아님 → **requireRead 필수**.
- 고정 이력 재생(seed 29·30, 핵심값 일치): A-R/A-C는 각 6/6, A-N 4/6, A-F 6/6, A-0 4/6. "조회 전 Rewind 증가" 모방 현상은 핵심 A-R/A-C 비교에서 관측되지 않음.
- 거부 메모 재생(C-Raw/C-Mark/C-Redact)은 엄격 JSON 채점에서 모두 실패; 사후 코드 블록 내용만 채점하면 오답/정답/정답. 한 실패 기록의 세 재생 → 오염 인과 확정 불가.
- B-Fresh는 단계별 공통 보정값 재제공·신규 세션 — 순서 효과 분리 불가.

### 반영할 사항
- requireRead 기본값 유지. "조회 없이 rewind"를 금지하는 실행 검사(settle 경계 검증)가 정확도를 지킨다는 근거(2/6 vs 6/6) 확보.
- 조회 전 rewind 분류는 read 존재만으로 판단하는 기존 실험 방식의 한계(관련성 미판정) 유지 — diagnostics에서 read-rewind 시간 순서를 자동 검증할 것.

### 미검증 가설
- 인과 기록(behavior history) 노출이 특정 조건에서 행동 변화 — 과제·위치 교란 미분리.
- C 조건(거부 기록) 오염 효과 — 표본 1건.

---

## CR-05 · 자율 판단과 판단 지침 (원문: docs/research/CR-05-report.md)

### 확인된 사실
- 29개 중 24 COMPLETED. 장문 N/A0/A1/G1 모두 6/6: 711.6/705.8/651.7/1,158.0초.
- **자율 조건(A0/A1)은 Checkpoint를 호출하지 않음**(전부 0회). 강제 지침(G1)만 7회 Checkpoint·6회 Rewind 시도·차단 2회·Commit 1회. A1의 시간 차이는 "지침이 유효한 Rewind 선택을 개선했다"의 증거가 되지 않음.
- 짧은 extract/long/feature 자율 조건에서도 Checkpoint 호출 없음. 수정 후(feature 쓰기 경계 실험기 오류 수정) 4조건 모두 정답, G1은 Commit 선택.
- 실험기 오류: 필수 path 잘못 제거(B-feature-A0/A1/G1 FAILED, B-source-G1 AbortError×2). Mock 재현·수정 후 corrected-feature 재실행 — 초기/수정 시행 구분 보존.
- 단일 순차 시행의 캐시 차이가 크므로 시간 비교 신뢰 낮음.

### 반영할 사항
- **자율 사용은 자연스럽게 지원만 제공**(checklist 강요 금지). CR-05는 자율 조건에서 rewind 미사용이 기본임을 확인 — "자율 사용률 자체를 끌어올리는 것"을 목표로 하지 않음과 일치.
- 판단 지침(guidance)은 간결한 원칙만(필수 필드 강요·길이 최적화 금지). G1(강제·장문)이 1,158초로 가장 느림 → 지침 과적이 비용 증가 가능 — 기본 지침은 짧게 유지할 근거.
- 실행기 수정 사례처럼 "실험 기반 수정은 Mock 재현 후 시행" 절차 유지(기존 lab 구조 그대로).

### 미검증 가설
- 판단 지침의 과제별 효과 — 반복 표본 부족. source G1은 재시도도 AbortError → 해당 조건 결론 불가.

---

## CR-06 · 통제 장치의 비용과 안전성 (원문: docs/research/CR-06-report.md)

### 확인된 사실
- 결정적 상태 재생(fixture): 같은 근거 반복은 guardRepeat 켜짐(C0_same)에서 승인 1회, 중복 검사 제거(C1_same) 시 예산 도달까지 6회 승인. 매번 다른 근거·목적(C0_new_evidence)은 예산 6에서 6회, 예산 12에서 8회 승인 — **반복 근거 차단과 신규 근거 허용은 분리 동작 확인(fixture 수준)**.
- 상태 기계 검사: fixture-corrected 20/20 통과, fixture-initial 19/20 — 초기 구현에서 1건 결함 존재(수정 완료).
- 실제 실행: D-source-0에서 차단 2회 관찰. A1·D-source-1은 AbortError로 FAILED. B1/B2는 JSON 외 문구 출력으로 엄격 채점 실패(코드 블록 내용은 정답 812 포함). B2는 preflight Send 1회 추가(비용 증가).
- requireRead는 read 호출 존재만 검사 — 관련성·사실성 보장 아님(보고서 명시).

### 반영할 사항
- **guardRepeat 기본값은 켜짐(true)**: fixture에서 동일 근거 반복 승인(6회)을 1회로 억제, 신규 근거는 정상 통과. 단 "모델이 동일 근거로 반복 시도하는 자연 발생률"은 미검증 → 효과 주장은 fixture 한정으로 기록.
- 예산은 "고정 성공 횟수 제한"이 아니라 최종 안전장치로 유지(신규 근거 시 6회 승인 관찰 → 예산 6이 정상 사용을 막지 않음). progressless 반복은 guardRepeat+fingerprint(settle의 evidence+purpose)로 차단.
- requireRead는 사실성 검사가 아님을 문서에 명시(과장 금지).

### 미검증 가설
- Preflight Send의 비용 대비 이익 — 단일 시행, 정확도 실패 사례와 혼재. 판단 유보(기본값 false 유지).
- guardRepeat의 실제 실행 효과 — fixture만 결정적, 모델 행동 미관측.

---

## CR-07 · 지식 밀도와 추론 비용 (원문: docs/research/CR-07-report.md)

### 확인된 사실
- 장문: C0 기본(rewind 미사용) 6/6·600.8초, C1 기본 메모 6/6·422.6초(승인 6회), C2 간결 메모 지침 3/6·245.0초(4~6단계 오답), C3 구조화 메모 지침 6/6·1,092.2초(reasoning 39,305 tokens로 급증).
- C2(간결 지침)는 메모가 얇아져 정확도 붕괴 → "시간 절감"으로 계산 불가. C3는 정확하나 reasoning 폭발.
- 고정 메모 재생(seed 24): A0 전체 6/7 보존, A1 결론 1/7, A2 근거 4/7, A3 구조화 4/7, A4 확장 7/7 — 재조회 허용 과제에선 전부 정답. 결론-only 메모는 보존율 1/7로 위험.
- B(추론 필드 제거) 4조건 중 B10만 오답 — 표본 1회, 인과 판단 불가.

### 반영할 사항
- **메모 지침(notes guidance)은 원칙 기반 간결형 유지**: 필수 필드 강요 금지하되 "검증된 사실·근거 위치·불확실성·다음 행동"을 명시적으로 요구하는 현 수준이 적절(C1이 6/6·422.6초). A1(결론만) 보존율 데이터로 "결론만 보존" 금지 근거 확보 — knowledge header/message에 verified fact+location+uncertainty+next action 최소 요소 유지.
- reviewQuestions(판단 점검)는 옵션(review=false 기본) 유지 — CR-07은 메모 지침 변형만 테스트, reviewQuestions 효과와 혼동 금지.

### 미검증 가설
- 추론 필드 제거의 비용 효과 — 표본 1.
- 지침 길이가 reasoning explosion의 원인 — 캐시·생성 메시지 차이 미분리.

---

## CR-09 · 작업 유형별 실용성 (원문: docs/research/CR-09-report.md)

### 확인된 사실
- 12개 전부 COMPLETED. analysis-B96만 0/1(오답), 나머지 정답. Rauto 조건(자율)은 4개 과제 모두 Checkpoint 0회 — **짧은/중간 과제에서 자율 non-use 확인**.
- 짧은 과제에서 예산 한도(budget/perTurn)가 작동하지 않으면 B96과 차이가 거의 없음 → 한도는 장문·반복 상황에서만 의미.
- 수정·기능·원문 과제는 solution.js 수정 + 공개 Node 테스트 PASS. source-Rauto는 조회 18회(원문 재조회 정상 동작).
- 합성 소형 저장소·제한 문법 → 실제 대규모 저장소 일반화 불가.

### 반영할 사항
- "원문 재조회는 정상 동작" 원칙: rewrite 후 같은 파일을 다시 읽는 것을 차단하지 말 것(guardReads는 cut 창 내부 한정 유지 — CR-08 compaction 재조사도 정상).
- 짧은 작업에서는 플러그인 개입이 거의 무해(rewind 미사용) → 자율 사용 강제 불필요와 양립.

### 미검증 가설
- analysis-B96의 단일 오답 원인(모델 variability vs plugin) 미확정.

---

## CR-10 · 통합 검증 (원문: docs/research/CR-10-report.md)

### 확인된 사실
- Rfinal 후보 설정: **static tools, delivery=note, systemGuidance=true, guardRepeat=true, requireRead=true, preflight=false, budget=6, perTurn=3**.
- R-final 장문 6/6·716.5초, B96 대비 +34% 오래 걸림. R-final은 장문·V1~V5 전과제에서 Checkpoint/Rewind 비사용(자율 후보 전부 non-use).
- R-original(이전 정책): TIMEOUT(1,800초), 5/6 저장, 마지막 요청 출력 한도 도달. R-final과의 차이는 정책+실행 경로 동시 변경 → 분해 불가.
- V5 양쪽 엄격 채점 0/12, 내용 검사 시 양쪽 12/12 (채점 형식 문제, plugin 무관). V3·V4 공개 테스트 양쪽 PASS.
- H4(장기 안정성) 부분 확인: 열린 Checkpoint의 Compaction은 실 OpenCode 훅+Mock으로 확인. 실모델 경로는 미확인.
- 최종 판정: **이득 미입증**. 세 설계 원칙(Knowledge Density / Preserve Knowledge / Erase History)의 일반적 순이익도 미입증.
- 단위 테스트 28개 + Mock 통합 통과. 배치 재실행은 고정 이름 결과 덮어씀 → 복제본에서 실행 필요(원시 보존).

### 반영할 사항
- 제품 기본값은 Rfinal 후보를 템플릿으로 하되 "이득 입증" 주장 금지 — 문서에 이득 미입증 전제를 명시.
- systemGuidance=true가 CR-10 Rfinal의 구성요소 → 기본 guidance에 판단 원칙 포함(systemGuidance 옵션으로 제공, reviewQuestions와 혼동 금지).
- V5 교훈:严格执行 검사(JSON 엄격)가 플러그인 외부 채점 관행의 문제 → diagnostics는 구조화 기록(원문 텍스트 포함)으로 사후 재분석 가능하게.

### 미검증 가설
- static/requireRead/guardRepeat 조합의 개별 효과 — Rfinal 통합 비교만 존재.
- "long read-only explorations에서 Directed 이득 재확인" — CR-10에서 미검증(자율 non-use).

---

## SUMMARY 종합 (원문: docs/research/SUMMARY.md)

### 확인된 사실
- 최종 판정: 이득 미입증. 기본 OpenCode 96K 우선 권장. 수정·검증 중 원문 필요 시 기존 타임라인 유지.
- 자율 후보(CR-10 Rfinal)는 전 평가 과제에서 Rewind 비사용.
- 한계: 단일·순차 시행, 공유 캐시, KV 전용 메모리 미측정, 합성 과제, 실모델 열린-Checkpoint Compaction 미재현.
- 회귀: `npm test`(28개), `npm run test:integration`(Mock). 서버 실험은 CHRONO_ORIGIN/CHRONO_MODEL 지정, `python3 lab/research-batch.py CR-XX`.

### 반영할 사항
- 제품 문서에 "연구 결론: 이득 미입증, 기본 OpenCode 96K 우선"을 정직하게 반영 — 플러그인은 opt-in 도구로 위치.
- 실험 재현 절차(복제본 실행) 문서화 유지.

## CR-08 · 장기 세션과 정정 (원문: docs/research/CR-08-report.md)

### 확인된 사실
- 시행 14개 중 실행 완료 11개. baseline/note/stable-baseline은 FAILED(완료 턴 0).
- `forced-C4` 원시 요청(`docs/results/CR-08/forced-C4/requests.jsonl`, 28개)에서 "Archived entry 1000 closed." 원문 표식이 나타난 요청은 10, 11, 24, 25 네 건. 직접 분석 결과:
  - **요청 10·24 (일반 재조회)**: Compaction 이후 모델이 `current.txt` lines 855–1278을 다시 read한 정상 tool result. 두 요청의 result 내용은 동일(길이 53,648). 요약본에 원문 범위가 없어 모델이 원재를 다시 찾은 정상 행동이며 투영 실패가 아님.
  - **요청 11·25 (요약 생성 요청)**: Compaction 요약 생성 요청 자체가 OpenCode의 verbatim recent-tail 직렬화를 포함(요청 11 input 29,633). 표식은 요약 생성 입력에만 존재하고 이후 모델 컨텍스트에는 요약으로 대체됨. OpenCode 재구성 행동.
  - **투영/복원 버그 관찰 없음**: 체크포인트 요약 메시지 안 `<recent-context>` 뒤 `</conversation-checkpoint>` 이후에 knowledge #1이 정상 위치(체크포인트 메시지 말미)에 하나씩 추가됨. noteHeaders는 cut 수와 단조 증가(1→2→3), 중복 삽입 없음.
- `restoreSummary`는 체크포인트 메시지의 `<recent-context>` 안 chrono 마커 구간만 재작성하며, 구간 밖의 일반 read 원문(예: lines 1–428, 429–854)은 OpenCode verbatim 꼬리로 그대로 남는다 — 설계상 허용 범위(체크포인트→rewind 창 밖의 최근 대화).
- Mock 훅 검증(`docs/results/CR-08/real-hook-mock/`): 열린 체크포인트에서 Compaction 발생 시 활성 지점 해제·승인 0회, rewind 응답 직후 Compaction 발생 시 승인 1회. 실제 훅 경로 통과.
- `boundary-observations.json`: 요약 요청 대리 지표(도구 정의 없는 요청)는 forced-C4 4회, boundary-C4 1회, 나머지 0. Compaction 내구성은 forced 계열에서만 관찰.
- 모델 행동 관찰: 체크포인트 도구를 "프롬프트 인젝션형 주장"으로 취급하고 사용자 명시 지시를 따르며 chrono_rewind를 거부한 사례가 요약본에 기록됨(요청 11 요약 내용). 자율 사용률 해석 시 주의.

### 반영할 사항
- CR-08의 "원문 identifier 재등장"은 (a) 정상 재조회, (b) OpenCode 요약 요청의 recent-tail, (c) 투영 버그 — 셋으로 구분 가능함을 원시 자료로 확인. (c)에 대한 수정 불필요. (b)는 플러그인이 요약 생성 요청을 수정하지 않는 한 제거 불가하며 제거도 불필요.
- Diagnostics에 compaction 시점·이벤트(요청 번호, summary 여부, noteHeaders 수)를 기록해 사후 구분을 자동화할 것.
- Compaction 이후 동일 범위 재조회(요청 10 vs 24) 반복 패턴: `guardReads`는 cut 창 내부 히시만 비교하므로 compaction 후에는 동작하지 않음. compaction 경계에서 동일 evidence 반복 감지는 미검증 가설로 남기고, 구현은 "repeat-reasoning 분석" 목적의 diagnostics로 우선 지원.

### 미검증 가설
- "Compaction 내구성이 note/receipt 어느 전달 방식에서 강한가" — 표본 11~14, 단일 시행. 판단 유보.
- 강제 Rewind 조건(boundary/forced)의 정확도 저하(0/2~0/4)는 강제 지침이 자율 선택을 왜곡한 결과일 수 있으나 인과 미확정.

---
