begin;
alter table public.profiles
  add column if not exists username text,
  add column if not exists headline text,
  add column if not exists bio text,
  add column if not exists github text,
  add column if not exists linkedin text,
  add column if not exists portfolio text,
  add column if not exists repos text,
  add column if not exists avatar text,
  add column if not exists experience text,
  add column if not exists availability text,
  add column if not exists open_to_collaboration boolean not null default true,
  add column if not exists onboarded_at timestamptz;

create unique index if not exists profiles_username_unique on public.profiles(lower(username));

create table if not exists public.skills (name text primary key);
create table if not exists public.project_categories (name text primary key);
create table if not exists public.user_skills (
  user_id uuid references public.profiles(id) on delete cascade,
  skill text references public.skills(name),
  proficiency text not null check (proficiency in ('Beginner','Intermediate','Advanced','Expert')),
  primary key (user_id, skill)
);
create table if not exists public.user_interests (
  user_id uuid references public.profiles(id) on delete cascade,
  category text references public.project_categories(name),
  primary key (user_id, category)
);
alter table public.skills enable row level security;
alter table public.project_categories enable row level security;
alter table public.user_skills enable row level security;
alter table public.user_interests enable row level security;
revoke all on public.skills, public.project_categories, public.user_skills, public.user_interests
  from public, anon, authenticated;

insert into public.skills(name) select unnest(array[
  'HTML','CSS','JavaScript','React','Angular','Vue','Next.js','Node.js','Express','Django','Flask','Spring Boot',
  'Python','Java','C','C++','TypeScript','Go','Rust','MySQL','PostgreSQL','MongoDB','Supabase','Firebase',
  'Flutter','React Native','Kotlin','Swift','Machine Learning','Deep Learning','NLP','TensorFlow','PyTorch',
  'Docker','Kubernetes','AWS','Azure','Git','GitHub','Figma','UI/UX','Photoshop','Illustrator','Blockchain',
  'IoT','Cybersecurity','Game Development','Product Management','Technical Writing','Data Analysis','Testing'
]) on conflict do nothing;
insert into public.project_categories(name) select unnest(array[
  'Web Development','Mobile Development','AI/ML','Data Science','SaaS','Blockchain','Game Development',
  'IoT','Cybersecurity','Open Source','Hackathons','Research'
]) on conflict do nothing;
commit;
