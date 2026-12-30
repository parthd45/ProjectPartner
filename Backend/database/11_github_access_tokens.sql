alter table app_private.github_accounts
  add column if not exists access_token_enc text,
  add column if not exists token_scope text;
