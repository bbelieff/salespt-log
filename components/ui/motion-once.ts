// 이 브라우저에서 한 번만. 저장소를 쓸 수 없으면 축하 효과를 생략한다.
export function claimOnce(storage: Pick<Storage, "getItem" | "setItem">, key: string): boolean {
  try {
    if (storage.getItem(key) !== null) return false;
    storage.setItem(key, "1");
    return true;
  } catch {
    return false;
  }
}

export function phoneMotion() {
  return window.matchMedia("(max-width: 767px) and (prefers-reduced-motion: no-preference)").matches;
}

export function firstOnPhone(kind: "record" | "login") {
  try {
    return phoneMotion() && claimOnce(window.localStorage, "salespt:motion:" + kind);
  } catch {
    return false;
  }
}

const pending = "salespt:motion:sign-in";
export function markSignIn() {
  try {
    if (phoneMotion()) window.sessionStorage.setItem(pending, String(Date.now()));
    else window.sessionStorage.removeItem(pending);
  } catch { /* 인증은 그대로 진행한다. */ }
}

// 로그인 버튼을 누른 탭에서 인증된 헤더가 보일 때만 사용한다.
export function consumeSignIn() {
  try {
    const at = Number(window.sessionStorage.getItem(pending));
    window.sessionStorage.removeItem(pending);
    const elapsed = Date.now() - at;
    return at > 0 && elapsed >= 0 && elapsed < 600_000 && firstOnPhone("login");
  } catch {
    return false;
  }
}
