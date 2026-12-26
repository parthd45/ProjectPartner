create table app_private.project_repositories (
  project_id uuid primary key references app_private.projects(id) on delete cascade,
  repo_owner text not null check (repo_owner ~ '^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$'),
  repo_name text not null check (repo_name ~ '^[A-Za-z0-9._-]{1,100}$'),
  repo_id bigint not null check (repo_id > 0),
  html_url text not null,
  default_branch text not null default 'main',
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  linked_by uuid not null references public.profiles(id),
  linked_at timestamptz not null default now()
);
revoke all on app_private.project_repositories from public, anon, authenticated;
