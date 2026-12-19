create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;

create table if not exists app_private.email_verifications (
  email text primary key,
  full_name text not null,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  proof_hash text unique
);

create table if not exists app_private.rate_limits (
  bucket text primary key,
  hits integer not null,
  expires_at timestamptz not null
);
