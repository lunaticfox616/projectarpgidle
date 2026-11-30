# 문서 색인

기준: 2026-10-14, `codex/stage-perf-20261013`.
[개발본 안내](../README.md)와 [작업 규칙](../AGENTS.md)을 확인한 뒤 **아래에서 해당 주제만** 읽습니다.
전체 문서나 과거 기록을 매 작업마다 읽지 않습니다. 다른 브랜치에서는 현재 코드와 차이를 확인합니다.

## 기능과 런타임을 찾을 때

| 주제 | 시작 문서 |
| --- | --- |
| 저장·전당·채팅 감사 수정(2026-11-07) | [서버 적용 묶음](../db/system-hardening-20261107.sql). 기존 서버에 별도 실행해야 반영된다. 거래 후 과거 복구, 복제 전시·소켓 내용물 복제·잘못된 수치 차단, 잠금 안의 구매·신고 한도, 삭제와 독립인 채팅 제한 및 첨부 배열 상한 검증. 클라이언트는 계정 전환 뒤 늦은 응답 폐기, 손상 저장 원본 보존, 저장 revision/전송 지문 검증, 요청 시간제한과 선택 언어팩 로딩. [채팅 갱신 계약](chat-refresh-20260914.md), [CI 설치·권한](browser-ci.md#설치와-배포-권한-2026-11-07) |
| 콘텐츠 진행·해금 | [현재 진행 구조](content-progression.md), 정의는 [해금 카탈로그](../data/content-progression.js) |
| 능력치 계산 | [플레이어 능력치 파이프라인](player-stats-pipeline.md), 계산에 입력을 더할 때는 그 문서의 작업 규칙 |
| 나무꾼 전투 잠금, 콘텐츠 시작 거절, 콘텐츠 전용 고유 | [콘텐츠 도전 계약](content-runs.md) |
| NPC 가판대, 경매장, 출품 | [현재 거래 규칙과 변경 이력](balance-and-player-stall-20260929.md), [출품](balance-and-player-stall-20260929.md#출품-2026-11-26), [경매장](balance-and-player-stall-20260929.md#경매장-2026-11-22) |
| 그루터기 함·조합창 | [현재 구조와 초기 설계 이력](stump-cube-game-design.md), [보조 콘텐츠 통합 이력](aux-consolidation-20260930.md) |
| 루프 밸런스·경험치 | [루프 난이도 곡선 재조율](loop-difficulty-20261006.md), [전투·보상 조정](loop-balance-20261004.md), [몹팩·요구 경험치](pack-balance-20261004.md). 측정치는 해당 실험 조건에 한정 |
| 저장과 방치 성능 | [방치 성능](offline-performance.md), 두 탭 보호는 [game-tab-guard-ui.js](../js/game-tab-guard-ui.js)의 머리말, 새 판의 저장을 옛 판이 받지 않는 [게임 판 표식](github-publish-20261001.md#게임-판-표식과-옛-판-보호-2026-10-28), 장비 줄의 범위와 이름을 빼고 저장하는 [item-save-slim.js](../js/item-save-slim.js)의 머리말 |
| 탐험·바닥 줍기 | [현재 보상·진행 계약](act-exploration-integration.md) |
| 옆에서 보는 무대, 방 탐색 | [무대 문서](stage-view-20261011.md), [그리기 성능](stage-render-performance-20261013.md) |
| 이야기, 대사 | [스토리 바이블](story-bible.md), 글은 [이야기 데이터](../data/story-journal.js). 새 묶음은 `node scripts/import-story-pack.cjs <폴더> --write`, 대사를 고칠 때는 `npm run story:edit` (표 파일로 내보내고 넣기, 설치 없이 브라우저로 여는 다른 컴퓨터용 묶음도 된다) |
| 적 공격, 보스 싸움 거리 | [적 공격 계약](enemy-attack-system.md) |
| 탐험 상자·파괴물 | [클릭 조작, 배치와 후반 사건](exploration-objects-20261005.md) |
| 아틀라스·특수 콘텐츠 지도 | [현재 구현(천문도)·후반 보스·루프 34 원정 보드](atlas-pinnacles-20261002.md), [초기 아틀라스 설계 이력](atlas-endgame-20260930.md) |
| 제작실·제작 시뮬레이터 | [제작 통합·다중 목표·옵션 목록·소모 없는 확률 실험](crafting-workspace-integration-20260914.md) |
| 전투·보상 피드백 | [타격·처치·개봉 표현과 검토 방법](game-feel-20261005.md) |
| 엔드게임 드랍 | [지도 기운, 보물 무리, 기억의 잎, 발견 등급, 드랍 시뮬레이터](endgame-loot-20261009.md) |
| 실타래·뜨개질 | [발견한 보관함, 루프 초기화, 보상/드롭 계약](endgame-loot-20261009.md#뜨개질-현재-계약-2026-10-22), [해금과 콘텐츠 고유](content-progression.md) |
| 생성 효과음 | [선택 효과음·해체/제작/구매/취소/낚시 연결·제작 및 재생 계약](game-audio-20261006.md) |
| 탐험 맵 그림 | [현재 그린 화풍과 제작 경로](act-maps-painted-20261002.md) |
| 캐릭터·몬스터 | [Hana 연결](hana-integration-20260929.md), [액트 몬스터](act-monsters-20261002.md), [위습](wisp-monsters-20260929.md) |
| 스킬트리(패시브) | [v23 개편: 데이터 경로, 크기, Codex 그림과 검수, 옵션 규칙, 새 주요 패시브, 편집기](passive-tree-v23-20261028.md), 이전 미감 작업은 [2026-09-30 기록](passive-tree-polish-20260930.md) |
| 전직·스킬·빌드 세팅 | [전직 개편 기록](ascendancy-18-20261002.md), [통합 빌드 세팅·공용 보조·사역룬 현재 계약과 이동·소환 변경 이력](skill-delta2-20260930.md) |
| UI·CSS | [CSS 구조와 이전 이관 기록](css-architecture-20260915.md), [도트 UI 작업 기록](pixel-ui-20260929.md) |
| 설정·글꼴·화면 배율 | [설정 구성, 갈무리 역할·여백 규칙, 저장 호환성과 화면 배율](ui-display.md) |
| 언어 바꾸기 | [기반 구조, 한국어 원문 열쇠·한국어 식별자 규칙, 언어 추가 절차, 남은 일](i18n.md), 진행은 `npm run check:i18n -- --report` |
| 브라우저 검사·CI | [현재 실행 방법](browser-ci.md) |
| Android 검사 | [빌드 경로와 과거 시험판 기록](android-testing.md) |
| PC판(윈도우 실행 파일, 스팀) | [만들기, 주소와 저장 폴더, 로그인 연결](desktop-app-20261103.md) |
| 공개·비공개 자산 | [배포 경계](github-publish-20261001.md) |
| 치트 방지·멀티 보강 | [서버 검사와 감시](../db/anti-cheat.sql)의 머리말(막는 검사, 기록만 하는 검사, 관리자 보류), [멀티 보강 묶음](../db/multiplayer-hardening-20261027.sql)의 머리말(서버가 정하는 시각 열, 채팅 금지와 신고, 고스트 수치 검사, 기록 정리), [계정 삭제 묶음](../db/account-deletion-hold-chat-20261027.sql)(자기 계정 삭제 RPC, 보류 계정의 채팅 금지), [문의와 플레이어 조회 묶음](../db/feedback-and-admin-players-20261027.sql)(문의 표와 RPC, 운영 창의 플레이어 찾기), [운영 창 머리 묶음](../db/ops-overview-20261027.sql)(할 일과 지표 RPC, 오래된 두 표의 권한 정리), [관리자 확인과 채팅 비우기 묶음](../db/admin-gate-chat-clear-20261027.sql)(is_project_admin이 NULL 대신 false, 채팅 전체 비우기 RPC), [전당 보강 묶음](../db/hall-watch-20261030.sql)의 머리말(추가 옵션 표 검사와 표를 만드는 `scripts/export-hall-affix-table.cjs`, 황금률 잔액과 전당 구매·등록 감시, 중복 접속 차단; 클라이언트는 [cloud-session-guard-ui.js](../js/cloud-session-guard-ui.js)), [장비 저장 축약 묶음](../db/item-save-slim-20261030.sql)의 머리말(범위를 빼고 저장한 장비를 추가 옵션 표와 베이스 옵션 표 `db/hall-base-table-20261030.sql`로 검사; 클라이언트는 [item-save-slim.js](../js/item-save-slim.js)), 게스트 저장 검사는 [guest-save-check.js](../js/guest-save-check.js) |
| 최근 플레이테스트 | [2026-10-06 보고서](main-playtest-20261006.json). 실행 기준·수동 확인 범위·미검증 항목 포함 |

## 현재 규칙과 이력을 구분하기

- 현재 동작은 해당 브랜치의 **코드·데이터·행동 검사**로 확인합니다. 문서가 다르면 현재 설명을 고치며,
  제안·조건부 결정·미구현 항목을 구현 완료로 올리지 않습니다.
- 날짜별 설계·검증 절은 당시 이력입니다. 검사 통과 수, 성능, 화면 평가, 체험 포트는 최신 상태의 보장이 아닙니다.
  이 표에 없는 문서도 개별 주제의 제작·조사 기록이며, 현재 규칙으로 쓰기 전에 소유 코드를 대조합니다.
- [이전 해금 순서](unlock-original-order.md), [해금 검토안](unlock-inventory.md),
  [초기 그루터기 설계](stump-cube-game-design.md)의 과거 생장판·별쐐기·플라스크 설명은 현재 독립 기능 목록이 아닙니다.
- [예전 디오라마](act-maps-20260929.md), [그루브 부품 시안](grove-ui-assets.md),
  [모바일 재설계 기록](mobile-redesign.md), [과거 품질 점검](game-quality-audit-20260914.md)은 당시 화면·채택 상태의 기록입니다.
  자산 파일이 남아 있어도 현재 화면에서 사용한다는 뜻은 아닙니다.
- `skill-assets-v338/reference/`는 납품 원본 규격입니다. 현재 게임 수치로 덮어쓰지 않습니다.
  실제 연결은 [게임 이관 기록](skill-assets-v338/production-integration-20260912.md)과 현재 `js/skill-gem-*.js`를 대조합니다.
- [스토리 전면 개편·루프 전환 연출 확정안](story-and-loop-cinematic-plan-20261119.md)과
  [첫 루프 연출 프리뷰](../artifacts/loop-cinematic/first-loop-preview.html)는 사용자 확정 시안(2026-11-19)이며
  **아직 실제 게임 런타임에 반영되지 않은 구현 대기 규격**입니다.

파일을 찾을 때는 `rg -n "기능명|심볼명" data js scripts tests index.html docs`로
생산자, 호출부, 저장 경계, 검사를 함께 찾으세요.

로컬 `artifacts/`의 과거 캡처·검사 결과 일부는 용량 정리로 제거되었습니다.
삭제한 폴더와 보존 이유는 [산출물 정리 기록](artifact-cleanup-manifest-20260923.md)에 있습니다.
