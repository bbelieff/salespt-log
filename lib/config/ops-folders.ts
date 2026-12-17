/**
 * Layer: config — 경영일지 운영폴더(ADR-0043) 이름·표식.
 *
 * 앱이 만드는 드라이브 파일은 관리자 OAuth 계정(ADR-0015)의 「내 드라이브」 안
 * `경영일지 운영폴더 › 조직 폴더 › 기수 폴더 › 이름 폴더` 아래에 쌓인다.
 * 운영폴더는 이름이 아니라 앱 전용 표식(appProperties)으로 찾는다 — 이름을 바꾸거나
 * 같은 이름 폴더가 있어도 헷갈리지 않고, 설정값·DB 칸을 따로 둘 필요가 없다.
 */

/** 처음 만들 때 붙이는 운영폴더 이름(나중에 드라이브에서 바꿔도 표식으로 찾는다). */
export const OPS_ROOT_FOLDER_NAME = "경영일지 운영폴더";

/** 운영폴더 표식 — 같은 OAuth 앱만 읽고 쓰는 appProperties 한 쌍. */
export const OPS_ROOT_MARKER = { key: "gyeongyeongOps", value: "root" } as const;

/** 이름 폴더 안에 만드는 업체 폴더 — 업체 폴더 자동 연결이 「01」로 시작하는 폴더를 찾는다. */
export const FEEDBACK_SUBFOLDER_NAME = "01 피드백업체";

/**
 * 기수 만들기 창의 조직 폴더 기본값. 조직 설정이 생기면(2단계) 조직 이름으로 바뀐다.
 * 관리자가 창에서 고칠 수 있다.
 */
export const DEFAULT_OPS_ORG_FOLDER = "세일즈PT";

/** 조직 폴더 이름 상한 — 드라이브 폴더 이름으로 쓰기 무리 없는 길이. */
export const OPS_ORG_FOLDER_MAX = 40;
