---
slug: three-step-guide-notice
status: active
created: 2026-12-07
worktree: ../_wt/salespt-log/three-step-guide
---

# 영업 3단계 첫 안내 — 들어오면 한 번은 꼭 보는 안내

## Intent (왜)
4단계 → 3단계(ADR-0040, #1511)로 메뉴가 바뀌어 수강생이 당황할 수 있다. belie 2026-12-07: 「들어가면 바로 뜨는 공지에 처음 한 번은 무조건 볼 수밖에 없게」 + 이미지·목업 설명 자료.

## Acceptance Criteria (수용 기준)
- [x] 앱에 들어오면 새소식보다 먼저 3단계 안내가 뜬다(AnnouncementsGate).
- [x] ✕ 없음, 배경 탭·Esc 로 안 닫힘. 「다음」으로 4장을 넘겨 「확인했어요」를 눌러야 `guideSeen:three-step` 기록.
- [x] 안내가 떠 있는 동안 새소식은 기다렸다가 안내를 마치면 뜬다. 통화 중이면 둘 다 미룬다(call-focus).
- [x] 안내 기간(~2026-12-31) 뒤에는 자동으로 안 띄운다. 기간 안에는 새소식 팝업에 「영업 3단계 안내 다시 보기」.
- [x] 그림은 합성 데이터 화면(three-step-live 하네스)을 잘라 `public/guide/three-step/*.webp`.
- [ ] `bash scripts/check.sh` · production build 통과
- [ ] 모바일/PC 실제 화면 확인 · belie 목업 승인 → 운영 반영

## Context (참고)
- [ADR-0040](../../decisions/0040-three-step-sales-flow.md) · [announcement-popup](../completed/announcement-popup.md)
- `components/announcements/{AnnouncementsGate,NoticePopup,ThreeStepGuide}.tsx`

## Steps
1. 하네스 /db-sheet 모바일 화면에서 탭줄·머리줄, 「오늘 활동」 잘라 webp.
2. ThreeStepGuide(4장) + Gate 연결 + 다시 보기 링크.
3. 시험(tests/components/three-step-guide.test.ts), SSOT(components.md), worklog.
4. 목업·설명 자료 → 승인 → PR·CI·병합·배포 확인.

## 한계
- 1·2·3·5기(DB 목록이 없는 옛 기수)도 같은 안내를 본다 — 3장 「콜·지·기·소는 DB 목록에서」가 그 기수엔 맞지 않는다. 대상 기수는 수료생뿐이라 기수 판단을 화면에 들이지 않았다.

## Log
- 2026-12-07 구현·시험 15개 통과(Node 26 로컬은 `NODE_OPTIONS=--no-experimental-webstorage` — 기존 시험도 같은 환경 문제).
