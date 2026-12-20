# ADR-0047 — 업체 드라이브 폴더: 수강생 「01 피드백업체」 안에 업체 폴더를 만들고 TXT·서류를 쓴다

> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: 업체정보 「폴더생성」으로 수강생 본인 `01 피드백업체` 안에 업체명 폴더를 만들고 `업체정보_업체명.txt` 를 최신으로 덮어쓴다. 서류 자동입력에서 「드라이브 업체 폴더에도 저장」을 켜면 고객사 서류 원본을 그 폴더에 올린다.
> - **누가 읽나요**: 개발자, 에이전트, belie
> - **어떤 기능·작업과 연결?**: `lib/service/company-drive.ts`, `lib/repo/drive-client.ts`(`findOrCreateFolder`), `lib/repo/drive-txt.ts`(`upsertTextFile`·`uploadFileToFolder`), `app/api/company-drive/**`, `components/company-info/CompanyDriveButton.tsx`, `components/company-doc/CompanyDocAutofillDialog.tsx`
> - **관련 문서**: [ADR-0007](0007-drive-link-permission.md) · [ADR-0015](0015-admin-oauth-drive-create.md) · [ADR-0016](0016-company-info-txt-export.md) · 목업 `docs/design/mockups/company-drive-folder.html` · plan `docs/plans/completed/company-drive-folder.md`

- **status**: accepted
- **date**: 2026-12-21
- **supersedes (부분)**: ADR-0007 「Scope 1 은 Drive 읽기만」 → 수강생 업체 폴더에 한해 쓰기 허용. 서류 자동입력의 「파일은 서버로 보내지 않고 저장하지 않는다」 → 체크칸을 켠 경우만 예외.

## 맥락
belie 요청(2026-12-20): 업체정보에서 폴더생성 버튼을 누르면 업체명 폴더를 만들고 업체정보 TXT 와 서류 자동입력 때 올린 고객사 파일을 자동으로 올리고 싶다. 고객 서류는 재무·신분 정보라 올릴지 매번 고를 수 있어야 한다(belie: 체크칸 방식). belie 가 「쓰기까지 해줘 결정기록 남기고」로 드라이브 쓰기를 승인.

이전에 TXT 를 드라이브에 쓰던 방식은 관리자 OAuth 토큰 만료로 전면 실패한 뒤 다운로드로 바뀌었다. 그래서 다운로드 「TXT 생성」은 그대로 두고 드라이브 저장을 별도 버튼으로 더한다.

## 결정
1. **위치**: 수강생 registry 의 `feedbackFolderId`(`01 피드백업체`, 아레나는 업체관리 폴더) 바로 아래 `업체명` 폴더. 같은 이름 폴더가 있으면 그대로 쓴다(찾기도 관리자 OAuth — 방금 만든 폴더를 서비스계정이 못 봐 중복 생성되는 것을 막는다). 연결이 없으면 `not_linked` → 실무/수납 연결 화면으로 안내.
2. **쓰기 자격**: 관리자 OAuth(`driveCreatorClient`, ADR-0015). 서비스계정은 용량이 0 이라 파일을 만들 수 없다. 403/404 는 `drive_denied` 로 묶어 안내한다.
3. **TXT**: `업체정보_업체명.txt` 1본, 누를 때마다 `files.update` 로 덮어쓴다(drive-txt.ts 허용 범위 안 — ADR-0016 의 「앱이 만든 text/plain 1본 교체」). 본문은 다운로드 TXT 와 같다.
4. **서류 원본**: 자동입력 창의 체크칸(기본 꺼짐, 이 기기에 마지막 선택 기억)을 켠 경우만 파일마다 `POST /api/company-drive/file` 로 올린다. 같은 이름이어도 덮어쓰지 않고 새 파일. 자동입력과 같은 종류·크기 한도(사진·PDF 15MB). 메모 붙여넣기 글·메모 TXT 는 올리지 않는다. 드라이브 저장이 실패해도 글자 읽기는 그대로 진행하고 줄마다 「다시」.
5. **공유 없음**: 링크 공유·권한 추가를 하지 않는다. 폴더 권한은 상위(`01 피드백업체`) 그대로.
6. **쓰기 대상 확인**: 두 API 모두 `requireStudentViewContext` + `getWritableUserEmail` 일치(업체정보 저장과 같은 규칙). 대리 보기 중 다른 사람 폴더에 쓰지 않는다.
7. **삭제·이동 없음**: 만들기·덮어쓰기(TXT)·추가만. `files.delete` 금지는 그대로.

## 결과
- 서버에 원본을 남기지 않는다(메모리에서 드라이브로 바로). 로그에 파일명·업체명을 남기지 않는다(api_timing 은 경로 상수만).
- 관리자 OAuth 토큰이 만료되면 이 기능만 실패하고 다운로드 TXT·자동입력은 영향 없다.
- 되돌리기: 버튼·체크칸 제거(이 PR revert). 이미 만든 폴더·파일은 드라이브에 남는다.
