begin;
create schema if not exists task_private;
revoke all on schema task_private from public, anon, authenticated;
create table task_private.todo_access (
 owner_id uuid primary key references auth.users(id),
 reader_email text unique not null
);
create table task_private.todo (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references task_private.todo_access,
 title text not null check(length(trim(title)) between 1 and 180),
 note text not null check(length(note)<=1200),
 done boolean not null default false,
 updated timestamptz not null default clock_timestamp()
);
alter table task_private.todo enable row level security;
alter table task_private.todo_access enable row level security;
create function public.simple_todo(change jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 person uuid;
 writer boolean;
begin
 select a.owner_id,a.owner_id=u.id into person,writer
 from auth.users u join task_private.todo_access a
 on a.owner_id=u.id or a.reader_email=lower(u.email)
 where u.id=auth.uid() and u.email_confirmed_at is not null
 order by (a.owner_id=u.id) desc limit 1;
 if person is null or (change is not null and not writer) then
   raise exception 'access denied' using errcode='42501';
 end if;
 if change is not null then
  if change ? 'id' then
   update task_private.todo set title=trim(change->>'title'),note=trim(change->>'note'),
    done=(change->>'done')::boolean, updated=clock_timestamp()
    where owner_id=person and id=(change->>'id')::uuid and updated=(change->>'updated')::timestamptz;
   if not found then raise exception 'stale'; end if;
  else
   insert into task_private.todo(owner_id,title,note,done)
   values(person,trim(change->>'title'),trim(change->>'note'),(change->>'done')::boolean);
  end if;
 end if;
 return jsonb_build_object('writer',writer,'items',coalesce(
 (select jsonb_agg(to_jsonb(t)-'owner_id' order by done,updated desc) from task_private.todo t where owner_id=person),'[]'::jsonb));
end $$;
revoke all on function public.simple_todo(jsonb) from public,anon;
grant execute on function public.simple_todo(jsonb) to authenticated;
commit;
