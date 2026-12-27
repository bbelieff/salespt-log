import React from 'react';

/** 저장하지 못한 업체와 이유(업체마다 하나). retry = 그대로 다시 보내면 될 수 있다. reload = 다른 화면에서 바뀌어 새로고침해야 한다. 둘 다 아니면 값을 고쳐야 한다. */
export type SaveFailure = { id: string; message: string; retry: boolean; reload: boolean };
/**
 * 저장하지 못한 업체 안내(2026-12-26) — 멈춘 것은 이 업체뿐이고 적은 내용은 화면에 남아 있다. 목록 위에는 전부, DB정보 창 안에는 그 업체 것만(name 없이).
 * 다시 보내면 될 수 있는 것은 「다시 저장」, 다른 화면에서 바뀐 것은 「새로고침」, 값이 틀린 것은 단추 없이 이유만(고치면 저절로 저장된다). busy = 보내는 중 — 창 안에는 저장 상태 글이 없어 단추가 대신 알린다.
 */
export function SaveFailNotice({ failed, name, busy = false, onRetry }: { failed: SaveFailure[]; name?: (id: string) => string; busy?: boolean; onRetry: () => void }) {
  if (!failed.length) return null;
  const reasons = new Map<string, string[]>();
  for (const { id, message } of failed) reasons.set(message, [...(reasons.get(message) ?? []), name?.(id) ?? '']);
  const button = 'hit-44-y min-h-9 shrink-0 font-bold underline underline-offset-2 hover:text-red-900';
  return <div role="alert" className={`${name ? 'mb-2' : 'mx-4 my-2 pc:mx-6'} flex flex-wrap items-center gap-x-4 rounded border border-red-300 bg-red-50 px-3 py-1.5 text-sm text-red-700`}>
    <div className="min-w-0 flex-1 basis-60 break-keep py-1">{[...reasons].map(([reason, names]) => <p key={reason} className="[overflow-wrap:anywhere]">{name && <><b>{names[0] || '이름 없는 업체'}{names.length > 1 && ` 외 ${names.length - 1}곳`}</b> </>}저장이 안 됐어요. {reason}</p>)}</div>
    {failed.some((f) => f.retry) && <button type="button" className={button} disabled={busy} onClick={onRetry}>{busy ? '저장중..' : '다시 저장'}</button>}
    {failed.some((f) => f.reload) && <button type="button" className={button} onClick={() => window.location.reload()}>새로고침</button>}
  </div>;
}
