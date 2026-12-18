-- 조직 관리 화면(새 조직 도입 3단계, ADR-0046, docs/plans/active/standing-org.md). Additive only.
-- · users.org_manage_only — 영업은 안 하고 관리만 하는 조직 관리자(captain_of = 조직 라벨일 때만 뜻이 있다).
-- · org_member_changes — 조직 관리 화면의 「최근 변경」(누가·언제·무엇을). 이름 외 개인정보는 넣지 않는다. id 는 앱이 만든 uuid.
-- · org_invites — 사람마다 한 번 쓰는 연결 링크. 링크 원문은 저장하지 않고 SHA-256 hex 만.
--   member_key = 조직원 행의 spreadsheet_id(`local:` 번호) — 계정을 바꿔도 그대로인 사람 번호.
alter table public.users add column if not exists org_manage_only boolean not null default false;

create table if not exists public.org_member_changes (
  id uuid primary key,
  org_label text not null check (length(org_label) between 1 and 60),
  actor text not null check (length(actor) between 1 and 60),
  text text not null check (length(text) between 1 and 200),
  at timestamptz not null default now()
);
create index if not exists org_member_changes_org_at on public.org_member_changes (org_label, at desc);

create table if not exists public.org_invites (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  org_label text not null check (length(org_label) between 1 and 60),
  member_key text not null check (length(member_key) between 1 and 200),
  created_by text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz,
  used_by text
);
create index if not exists org_invites_member on public.org_invites (org_label, member_key);

-- 브라우저 역할(anon·authenticated) 권한 회수 + RLS — 서버(서비스 연결)만 읽고 쓴다(0021·0023 과 같은 방식).
do $$
declare t text;
begin
  foreach t in array array['org_member_changes','org_invites'] loop
    execute format('revoke all on public.%I from public', t);
    if exists(select 1 from pg_roles where rolname='anon') then execute format('revoke all on public.%I from anon', t); end if;
    if exists(select 1 from pg_roles where rolname='authenticated') then execute format('revoke all on public.%I from authenticated', t); end if;
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
