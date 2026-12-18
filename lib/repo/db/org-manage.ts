/**
 * Layer: repo(db) — 조직 관리 화면(새 조직 도입 3단계, ADR-0046) 저장소. 마이그레이션 0024_org_manage.sql.
 *
 * 조직원 = users 행 중 cohort = 조직 라벨(「이름(조직)」). 사람 번호(member key) = spreadsheet_id(`local:` 번호) —
 * 구글 계정을 바꿔도 그대로다. 부서 = team, 담당 관리자 = assigned_trainer(관리자의 사람 번호),
 * 관리자 = captain_of(조직 라벨), 관리만 = org_manage_only, 보관 = status 'archived'.
 * 모든 쓰기는 `cohort = 조직 라벨` 조건을 함께 건다 — 다른 조직 행은 고쳐지지 않는다.
 */
import { randomUUID } from "node:crypto";
import { dbEnabled, getDbPool } from "./client";

export interface OrgMemberRow {
  memberKey: string;
  email: string;
  name: string;
  team: string;
  status: string;
  captainOf: string;
  assignedTrainer: string;
  manageOnly: boolean;
  courseStartISO: string;
  feedbackFolderId: string;
}

function need(): void {
  if (!dbEnabled()) throw new Error("[org-manage] DATABASE_URL 미설정");
}

/**
 * 조직을 시작한 금요일 = 그 조직 행들의 가장 이른 기준일(보관한 사람 포함). 분기는 여기서부터 12주씩(ADR-0046).
 * 나중에 더한 사람은 자기 기준일이 늦다(org-create) — 그래서 분기는 늘 이 값으로 센다. 없으면 "".
 */
export async function readOrgStartISO(label: string): Promise<string> {
  if (!dbEnabled()) return "";
  const { rows } = await getDbPool().query<{ start: string | null }>(
    `select min(course_start_iso) as start from users
      where cohort = $1 and spreadsheet_id like 'local:%' and course_start_iso ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    [label],
  );
  return rows[0]?.start ?? "";
}

/** 조직 명단 — 사람 번호마다 한 행(같은 번호 행이 둘이면 이메일 있는 쪽). */
export async function listOrgMemberRows(label: string): Promise<OrgMemberRow[]> {
  need();
  const { rows } = await getDbPool().query<Record<string, unknown>>(
    `select spreadsheet_id, email, name, team, status, captain_of, assigned_trainer, org_manage_only,
            course_start_iso, feedback_folder_id
       from users where cohort = $1 and spreadsheet_id like 'local:%'
      order by spreadsheet_id, (email = '') asc, name`,
    [label],
  );
  const seen = new Set<string>();
  const out: OrgMemberRow[] = [];
  for (const r of rows) {
    const key = String(r.spreadsheet_id ?? "");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      memberKey: key,
      email: String(r.email ?? ""),
      name: String(r.name ?? ""),
      team: String(r.team ?? ""),
      status: String(r.status ?? ""),
      captainOf: String(r.captain_of ?? ""),
      assignedTrainer: String(r.assigned_trainer ?? ""),
      manageOnly: r.org_manage_only === true,
      courseStartISO: String(r.course_start_iso ?? ""),
      feedbackFolderId: String(r.feedback_folder_id ?? ""),
    });
  }
  return out;
}

export type OrgMemberPatch = Partial<{
  team: string;
  assigned_trainer: string;
  status: string;
  captain_of: string;
  org_manage_only: boolean;
  drive_parent_path: string;
}>;

/** 한 사람 고치기 — 조직 라벨 + 사람 번호가 둘 다 맞는 행만. 고친 행 수를 돌려준다. */
export async function updateOrgMember(label: string, memberKey: string, patch: OrgMemberPatch): Promise<number> {
  need();
  const cols = Object.keys(patch) as (keyof OrgMemberPatch)[];
  if (cols.length === 0) return 0;
  const set = cols.map((c, i) => `${c} = $${i + 3}`).join(", ");
  const r = await getDbPool().query(
    `update users set ${set}, updated_at = now() where cohort = $1 and spreadsheet_id = $2`,
    [label, memberKey, ...cols.map((c) => patch[c])],
  );
  return r.rowCount ?? 0;
}

/** 이 사람을 담당으로 둔 조직원의 담당을 비운다(관리자 해제·보관 때). */
export async function clearOrgAssignments(label: string, managerKey: string): Promise<void> {
  need();
  await getDbPool().query(
    `update users set assigned_trainer = '', updated_at = now() where cohort = $1 and assigned_trainer = $2`,
    [label, managerKey],
  );
}

export async function insertOrgChange(label: string, actor: string, text: string): Promise<void> {
  need();
  await getDbPool().query(
    `insert into org_member_changes (id, org_label, actor, text) values ($1, $2, $3, $4)`,
    [randomUUID(), label, actor.slice(0, 60), text.slice(0, 200)],
  );
}

export async function listOrgChanges(label: string, limit = 20): Promise<{ at: string; actor: string; text: string }[]> {
  need();
  const { rows } = await getDbPool().query<{ at: Date | string; actor: string; text: string }>(
    `select at, actor, text from org_member_changes where org_label = $1 order by at desc limit $2`,
    [label, limit],
  );
  return rows.map((r) => ({ at: new Date(r.at).toISOString(), actor: r.actor, text: r.text }));
}

/** 새 연결 링크 — 그 사람의 앞선 링크(쓴 것·안 쓴 것 모두)를 지우고 하나만 남긴다. */
export async function replaceOrgInvite(label: string, memberKey: string, tokenHash: string, createdBy: string): Promise<void> {
  need();
  const client = await getDbPool().connect();
  try {
    await client.query("begin");
    await client.query(`delete from org_invites where org_label = $1 and member_key = $2`, [label, memberKey]);
    await client.query(
      `insert into org_invites (token_hash, org_label, member_key, created_by) values ($1, $2, $3, $4)`,
      [tokenHash, label, memberKey, createdBy],
    );
    await client.query("commit");
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** 아직 안 쓴 링크 → 조직 라벨·사람 번호. 없거나 썼으면 null. */
export async function findOpenOrgInvite(tokenHash: string): Promise<{ orgLabel: string; memberKey: string } | null> {
  need();
  const { rows } = await getDbPool().query<{ org_label: string; member_key: string }>(
    `select org_label, member_key from org_invites where token_hash = $1 and used_at is null`,
    [tokenHash],
  );
  return rows[0] ? { orgLabel: rows[0].org_label, memberKey: rows[0].member_key } : null;
}

export type OrgInviteUse = "ok" | "invalid" | "archived" | "taken";

/**
 * 링크를 쓴다 — 한 트랜잭션에서: 링크가 열려 있고(행 잠금) → 그 사람이 보관이 아니고 →
 * 이 구글 계정이 다른 사람 행에 쓰이지 않으면 → 그 사람 행의 이메일을 이 계정으로 바꾸고 링크를 닫는다.
 */
export async function consumeOrgInvite(tokenHash: string, email: string): Promise<OrgInviteUse> {
  need();
  const lc = email.trim().toLowerCase();
  const client = await getDbPool().connect();
  try {
    await client.query("begin");
    const inv = await client.query<{ org_label: string; member_key: string }>(
      `select org_label, member_key from org_invites where token_hash = $1 and used_at is null for update`,
      [tokenHash],
    );
    const invite = inv.rows[0];
    if (!invite) { await client.query("rollback"); return "invalid"; }
    const member = await client.query<{ status: string }>(
      `select status from users where cohort = $1 and spreadsheet_id = $2`,
      [invite.org_label, invite.member_key],
    );
    if (member.rows.length === 0) { await client.query("rollback"); return "invalid"; }
    if (member.rows.some((r) => r.status === "archived")) { await client.query("rollback"); return "archived"; }
    const other = await client.query(
      `select 1 from users where email = $1 and not (cohort = $2 and spreadsheet_id = $3) limit 1`,
      [lc, invite.org_label, invite.member_key],
    );
    if (other.rows.length > 0) { await client.query("rollback"); return "taken"; }
    await client.query(
      `update users set email = $3, updated_at = now() where cohort = $1 and spreadsheet_id = $2`,
      [invite.org_label, invite.member_key, lc],
    );
    await client.query(`update org_invites set used_at = now(), used_by = $2 where token_hash = $1`, [tokenHash, lc]);
    await client.query("commit");
    return "ok";
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/**
 * 이 구글 계정이 조직 관리자면 그 조직 — 로그인한 본인 행만 본다(보기 전환 쿠키와 무관).
 * 조건: captain_of = 조직 라벨 = 자기 행의 cohort, 보관 아님.
 */
export async function findOrgManagerByEmail(
  email: string,
): Promise<{ label: string; memberKey: string; name: string; manageOnly: boolean } | null> {
  if (!dbEnabled() || !email.trim()) return null;
  const { rows } = await getDbPool().query<{ cohort: string; spreadsheet_id: string; name: string; org_manage_only: boolean }>(
    `select cohort, spreadsheet_id, name, org_manage_only from users
      where email = $1 and captain_of <> '' and captain_of = cohort and cohort like '%(조직)'
        and status <> 'archived' and spreadsheet_id like 'local:%'
      limit 1`,
    [email.trim().toLowerCase()],
  );
  const r = rows[0];
  return r ? { label: r.cohort, memberKey: r.spreadsheet_id, name: r.name, manageOnly: r.org_manage_only === true } : null;
}

/** 이 구글 계정이 보관(퇴사)된 조직원인가 — 접속을 막는 화면에 쓴다. */
export async function isArchivedOrgMember(email: string): Promise<boolean> {
  if (!dbEnabled() || !email.trim()) return false;
  const { rows } = await getDbPool().query(
    `select 1 from users where email = $1 and cohort like '%(조직)' and status = 'archived'
        and not exists (select 1 from users a where a.email = $1 and a.status <> 'archived') limit 1`,
    [email.trim().toLowerCase()],
  );
  return rows.length > 0;
}
