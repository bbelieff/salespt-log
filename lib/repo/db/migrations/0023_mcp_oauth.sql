-- MCP 커넥터 OAuth (docs/plans/active/mcp-connector.md, ADR-0041, belie 2026-12-13). Additive only: new tables.
-- Tokens and codes are stored as SHA-256 hex only — the raw value never touches the database.
-- A grant is one person's connection to one AI app; revoking it (or deleting it) kills every token under it.
create table if not exists public.mcp_clients (
  client_id text primary key check (length(client_id) between 1 and 500),
  kind text not null check (kind in ('cimd','dcr')),
  name text not null check (length(name) between 1 and 100),
  redirect_uris text[] not null check (cardinality(redirect_uris) between 1 and 10),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.mcp_grants (
  id uuid primary key,
  email text not null,
  client_id text not null references public.mcp_clients (client_id) on delete cascade,
  scopes text[] not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists mcp_grants_email on public.mcp_grants (email) where revoked_at is null;

create table if not exists public.mcp_auth_codes (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  grant_id uuid not null references public.mcp_grants (id) on delete cascade,
  redirect_uri text not null,
  code_challenge text not null check (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  resource text not null,
  scopes text[] not null,
  expires_at timestamptz not null,
  used_at timestamptz
);

create table if not exists public.mcp_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  grant_id uuid not null references public.mcp_grants (id) on delete cascade,
  kind text not null check (kind in ('access','refresh')),
  resource text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists mcp_tokens_grant on public.mcp_tokens (grant_id);

-- Preview → confirm for meetings, contracts and payments: one-time, 10 minutes.
create table if not exists public.mcp_previews (
  id uuid primary key,
  grant_id uuid not null references public.mcp_grants (id) on delete cascade,
  tool text not null check (tool in ('book_meeting','meeting_result','add_contract','add_payment')),
  payload jsonb not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  result jsonb,
  created_at timestamptz not null default now()
);

-- One row per saved write, for the 연결된 AI 앱 card (7일 STEP 별 기록 수). No record content.
create table if not exists public.mcp_writes (
  id bigint generated always as identity primary key,
  grant_id uuid not null references public.mcp_grants (id) on delete cascade,
  tool text not null,
  step smallint not null check (step between 1 and 3),
  created_at timestamptz not null default now()
);
create index if not exists mcp_writes_grant on public.mcp_writes (grant_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['mcp_clients','mcp_grants','mcp_auth_codes','mcp_tokens','mcp_previews','mcp_writes'] loop
    execute format('revoke all on public.%I from public', t);
    if exists(select 1 from pg_roles where rolname='anon') then execute format('revoke all on public.%I from anon', t); end if;
    if exists(select 1 from pg_roles where rolname='authenticated') then execute format('revoke all on public.%I from authenticated', t); end if;
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
