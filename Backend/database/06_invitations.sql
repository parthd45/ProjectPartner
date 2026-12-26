alter table app_private.project_requests
  drop constraint project_requests_status_check,
  add constraint project_requests_status_check
    check (status in ('pending','accepted','declined','invited'));
