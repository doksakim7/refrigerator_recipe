-- Step 3: 프로필·저장 레시피 (Supabase "Vibe Coding" 프로젝트에 적용됨, 2026-12-10)
-- 적용 방법: Supabase MCP apply_migration (이 파일은 기록·재현용 사본)

-- 프로필: 인증 사용자 1명당 1행, 계정 삭제 시 함께 삭제
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 20),
  allergies text[] not null default '{}' check (cardinality(allergies) <= 10),
  diet_tags text[] not null default '{}' check (cardinality(diet_tags) <= 10),
  default_servings smallint not null default 2 check (default_servings between 1 and 6),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 저장 레시피: 원본 사진은 저장하지 않고 재료 텍스트만 저장
create table public.saved_recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  recipe jsonb not null check (octet_length(recipe::text) <= 20000),
  source_ingredients text[] not null default '{}' check (cardinality(source_ingredients) <= 50),
  note text check (note is null or char_length(note) <= 200),
  content_hash text not null check (char_length(content_hash) = 64),
  created_at timestamptz not null default now(),
  unique (user_id, content_hash)
);
create index saved_recipes_user_created_idx on public.saved_recipes (user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.saved_recipes enable row level security;

-- 로그인한 본인 행만 접근 (anon 역할에는 정책 없음 → 접근 불가)
create policy "profiles_select_own" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "profiles_update_own" on public.profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "saved_select_own" on public.saved_recipes for select to authenticated using ((select auth.uid()) = user_id);
create policy "saved_insert_own" on public.saved_recipes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "saved_update_own" on public.saved_recipes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "saved_delete_own" on public.saved_recipes for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.profiles, public.saved_recipes from anon;

-- updated_at 자동 갱신
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- 가입 시 프로필 자동 생성 (닉네임은 가입 메타데이터에서, 길이 보정)
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  nick text := left(btrim(coalesce(new.raw_user_meta_data ->> 'nickname', '')), 20);
begin
  if nick = '' then nick := '요리사'; end if;
  insert into public.profiles (user_id, nickname) values (new.id, nick);
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
