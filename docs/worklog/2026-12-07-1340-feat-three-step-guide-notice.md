## 2026-12-07 · 영업 3단계 첫 안내(꼭 한 번 보기)

- 브랜치 feat/three-step-guide-notice. 요청: belie 「3스텝 변화를 시인성 좋게, 들어가면 바로 뜨는 공지로 처음 한 번은 무조건 보게 + 이미지·목업 설명 자료」. [plan](../plans/active/three-step-guide-notice.md)
- 담당 파일: `components/announcements/{ThreeStepGuide.tsx(신규),AnnouncementsGate.tsx,NoticePopup.tsx}`, `public/guide/three-step/*.webp`, `tests/components/{three-step-guide,announcements-call-focus}.test.ts`, `docs/design/components.md`.
- 자율결정: ① 안내는 새소식보다 먼저, ✕·배경·Esc 로 안 닫힘(끝까지 넘겨야 기록). ② 2026-12-31 까지만 자동 — 새 수강생에게 옛 4단계 비교는 혼란. ③ 기수 구분 없이 모두에게(옛 1·2·3·5기 수료생은 3장 문구가 안 맞음 — plan 한계).
- 시험: 기존 통화 미루기 시험은 「안내를 이미 본 사람」 전제를 더했다(검사 내용 그대로).
- 위험·복구: 화면만 — squash revert 1번. 서버·데이터 변경 없음.
