begin;
create schema if not exists task_private;
revoke all on schema task_private from public, anon, authenticated;
create table task_private.links (
 owner uuid primary key references auth.users(id) on delete cascade,
 email text unique not null
);
create table task_private.items (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references auth.users(id),
 title text not null check(length(trim(title)) between 1 and 200),
 note text not null default '' check(length(note)<=2000),
 status text not null default 'new' check(status in ('new','open','waiting','blocked','done','cancelled')),
 due date, urgent boolean not null default false, delegated boolean not null,
 updated timestamptz not null default now(), history jsonb not null default '[]'
);
create index on task_private.items(owner,updated desc);
alter table task_private.items enable row level security;
alter table task_private.links enable row level security;

create function public.personal_board(action text, item jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 person uuid;
 viewer boolean:=false;
 result jsonb;
begin
 person:=auth.uid();
 if person is null then raise exception 'access denied' using errcode='42501'; end if;
 if not exists(select from public.sco_members where user_id=person and active and not coalesce(must_change_password,false)) then
  viewer:=true;
  select l.owner into person from task_private.links l
   join auth.users u on lower(u.email)=l.email
   where u.id=auth.uid() and u.email_confirmed_at is not null;
 end if;
 if not exists(select from public.sco_members where user_id=person and active and not coalesce(must_change_password,false))
 or (viewer and action not in ('list','add')) then
  raise exception 'access denied' using errcode='42501';
 end if;
 case action
 when 'share' then
  if not public.sco_is_manager() or coalesce(item->>'email','') !~ '^[^@ ]+@[^@ ]+[.][^@ ]+$' then raise exception 'invalid'; end if;
  insert into task_private.links values(person,lower(trim(item->>'email')))
  on conflict(owner) do update set email=excluded.email;
 when 'revoke' then
  delete from task_private.links where owner=person;
 when 'add' then
  if viewer then
   perform pg_advisory_xact_lock(hashtext(person::text));
   if (select count(*) from task_private.items where owner=person and delegated and updated>now()-interval '1 minute')>=10 then
    raise exception 'rate limit';
   end if;
  end if;
  insert into task_private.items(owner,title,due,urgent,delegated)
  values(person,trim(item->>'title'),(item->>'due')::date,coalesce((item->>'urgent')::boolean,false),viewer);
 when 'edit' then
  if length(trim(coalesce(item->>'note','')))=0 then raise exception 'note required'; end if;
  update task_private.items set status=item->>'status',note=trim(item->>'note'),updated=clock_timestamp(),
   history=case when note='' then history else jsonb_build_array(jsonb_build_object('status',status,'note',note,'updated',updated))||history end
   where owner=person and id=(item->>'id')::uuid and updated=(item->>'updated')::timestamptz;
  if not found then raise exception 'stale'; end if;
 when 'list' then
  select coalesce(jsonb_agg(to_jsonb(i)-'owner' order by updated desc),'[]') into result
  from task_private.items i where owner=person;
  select result || coalesce(jsonb_agg(jsonb_build_object(
   'id',id,'title',title,'status',status,'updated',updated_at,'due',due_date,
   'urgent',priority='urgent','hotel',true,'note',coalesce(last_result,''),'history','[]'::jsonb
  )), '[]') into result from public.sco_tasks where assignee=person;
  return jsonb_build_object('items',result,'name',(select full_name from public.sco_members where user_id=person),
   'viewer',viewer,'manager',public.sco_is_manager(),'email',(select email from task_private.links where owner=person and not viewer));
 else raise exception 'invalid action';
 end case;
 return 'true';
end $$;
revoke all on function public.personal_board(text,jsonb) from public,anon;
grant execute on function public.personal_board(text,jsonb) to authenticated;
commit;
