-- ─────────────────────────────────────────────────────────────
-- 하루담 1.6.0 · Supabase 스키마
-- Supabase 대시보드 → SQL Editor → New query 에 전체를 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다(이미 있는 것은 건너뜀/갱신).
-- ─────────────────────────────────────────────────────────────

-- 1) 기기 간 동기화 기록 (일기·가계부·일정·메모·알바·월 예산)
create table if not exists public.harudam_records (
  user_id          uuid        not null references auth.users(id) on delete cascade,
  record_id        text        not null,
  version          integer     not null check (version >= 1),
  purged           boolean     not null default false,
  payload          jsonb,
  last_mutation_id text        not null default '',
  updated_at       timestamptz not null default now(),
  primary key (user_id, record_id),
  constraint harudam_record_id_format check (record_id ~ '^(e:.{1,100}|b:[0-9]{4}-[0-9]{2})$'),
  constraint harudam_payload_size check (octet_length(coalesce(payload::text, '')) <= 12000000)
);

alter table public.harudam_records enable row level security;

drop policy if exists "harudam: read own records" on public.harudam_records;
create policy "harudam: read own records" on public.harudam_records
  for select to authenticated using (user_id = (select auth.uid()));

-- 직접 쓰기는 막고, 아래 함수(버전 비교 포함)로만 저장합니다.
revoke all on public.harudam_records from anon, authenticated;
grant select on public.harudam_records to authenticated;

create or replace function public.harudam_put_record(
  p_record_id text, p_base_version integer, p_payload jsonb, p_purged boolean, p_mutation_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  cur public.harudam_records;
  res public.harudam_records;
begin
  if uid is null then raise exception 'login required' using errcode = '28000'; end if;
  if p_record_id is null or p_record_id !~ '^(e:.{1,100}|b:[0-9]{4}-[0-9]{2})$' then
    raise exception 'invalid record id' using errcode = '22023'; end if;
  if p_mutation_id is null or p_mutation_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'invalid mutation id' using errcode = '22023'; end if;
  if p_base_version is null or p_base_version < 0 or p_purged is null then
    raise exception 'invalid version' using errcode = '22023'; end if;
  if not p_purged and (p_payload is null or jsonb_typeof(p_payload) <> 'object') then
    raise exception 'payload required' using errcode = '22023'; end if;
  if octet_length(coalesce(p_payload::text, '')) > 12000000 then
    raise exception 'record too large' using errcode = '22023'; end if;

  select * into cur from public.harudam_records
   where user_id = uid and record_id = p_record_id for update;

  if found then
    -- 같은 요청이 다시 온 경우(응답 유실 후 재전송): 이미 저장된 결과를 돌려줌
    if cur.last_mutation_id = p_mutation_id then
      return jsonb_build_object('ok', true, 'record', to_jsonb(cur)); end if;
    -- 다른 기기가 먼저 바꿈 → 충돌로 알려 사용자/앱이 선택하게 함
    if cur.version <> p_base_version then
      return jsonb_build_object('ok', false, 'record', to_jsonb(cur)); end if;
    update public.harudam_records
       set version = cur.version + 1, purged = p_purged,
           payload = case when p_purged then null else p_payload end,
           last_mutation_id = p_mutation_id, updated_at = now()
     where user_id = uid and record_id = p_record_id
     returning * into res;
  else
    if p_base_version <> 0 then
      return jsonb_build_object('ok', false, 'record', null); end if;
    insert into public.harudam_records (user_id, record_id, version, purged, payload, last_mutation_id)
    values (uid, p_record_id, 1, p_purged, case when p_purged then null else p_payload end, p_mutation_id)
    on conflict (user_id, record_id) do nothing
    returning * into res;
    if res.user_id is null then -- 동시에 다른 기기가 먼저 만듦
      select * into cur from public.harudam_records where user_id = uid and record_id = p_record_id;
      return jsonb_build_object('ok', false, 'record', to_jsonb(cur)); end if;
  end if;
  return jsonb_build_object('ok', true, 'record', to_jsonb(res));
end;
$$;

revoke all on function public.harudam_put_record(text, integer, jsonb, boolean, text) from public, anon;
grant execute on function public.harudam_put_record(text, integer, jsonb, boolean, text) to authenticated;

-- 2) 구글 캘린더 연결 정보 (갱신 토큰은 서버 함수가 암호화해서 저장, 브라우저에서는 읽을 수 없음)
create table if not exists public.harudam_google_tokens (
  user_id         uuid primary key references auth.users(id) on delete cascade,
  refresh_token   text not null,
  google_email    text not null default '',
  scope           text not null default '',
  calendar_id     text not null default 'primary',
  calendar_name   text not null default '',
  updated_at      timestamptz not null default now()
);
alter table public.harudam_google_tokens enable row level security;
-- 정책 없음 = 브라우저(anon/authenticated)에서는 접근 불가, 서버 함수(secret 키)만 접근
revoke all on public.harudam_google_tokens from anon, authenticated;
-- 새 프로젝트는 표를 자동 공개하지 않으므로 서버 함수(service_role) 권한을 명시적으로 부여
grant usage on schema public to service_role;
grant select, insert, update, delete on public.harudam_google_tokens to service_role;
