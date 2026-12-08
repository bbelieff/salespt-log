# 2026-12-08 11:45 — 공지 팝업: 한 번 닫으면 다시 안 뜨게

- 목표: 공지는 어떻게 닫든 다음 접속에 다시 안 띄우고, 안 본 업데이트가 있을 때만 팝업을 띄운다. [plan](../plans/completed/notice-close-once.md).
- 담당 파일: `components/announcements/{AnnouncementsGate.tsx,NoticePopup.tsx}` · `app/admin/popup/_components/NoticeManager.tsx` · `tests/components/announcements-close-once.test.ts` · 문서(components·sheet-structure·data-model).
- 자율결정: ① 배경·Esc 닫기도 공지는 닫은 것으로 기록(업데이트는 그대로 ✕·[확인]만). ② 관리자 「빈도」 칸은 효과가 없어져 뺐다 — 시트 G열·저장값은 보존. ③ 예전 하루 1회 기록도 닫은 것으로 본다.
- 검증: 화면 시험(once·daily·always 배경 닫기, [확인], 새 공지, 업데이트 다시 뜸·그침, 옛 기록). check.sh·build·CI·배포 결과는 PR 본문.
- 위험·복구: 서버·시트 쓰기 없음(브라우저 localStorage 만). 배경을 스쳐 닫은 공지도 다시 자동으로 안 뜬다 — 헤더 「새소식」으로 다시 볼 수 있다. 문제 시 squash revert 1번.
