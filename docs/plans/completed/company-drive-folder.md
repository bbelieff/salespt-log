# 업체정보 → 드라이브 업체 폴더 (2026-12-21)

목적: belie 「업체정보에서 폴더생성 버튼 → 업체명 폴더 생성 + TXT·자동입력 서류 자동 업로드」. 결정: [ADR-0047](../../decisions/0047-company-drive-folder.md). 목업 v1(버튼 이름 「폴더생성」 정정 반영): `docs/design/mockups/company-drive-folder.html`.

## 변경
- repo: `drive-client.findOrCreateFolder`, `drive-txt.upsertTextFile`·`uploadFileToFolder`(관리자 OAuth, 공유 없음)
- service: `lib/service/company-drive.ts` (이름 정리·연결 없음·403 묶기)
- API: `POST /api/company-drive`(TXT), `POST /api/company-drive/file`(서류, 자동입력과 같은 종류·15MB 한도), 학생 쓰기 대상 확인
- UI: `CompanyDriveButton`(폴더생성 → 폴더 열기), 자동입력 창 체크칸(기본 꺼짐·기기 기억, 줄마다 상태·다시)

## 수용 조건
- tests/service/company-drive.test.ts, tests/components/company-drive-button.test.ts, company-doc-autofill 드라이브 3건 통과, check.sh·build 통과
- 합성 화면(`tests/browser/company-drive-server.mjs`) PC·375px 확인
- 운영 배포 후 health 200. 실제 드라이브 쓰기는 belie 계정으로 1회 확인(관리자 OAuth 권한·토큰)
