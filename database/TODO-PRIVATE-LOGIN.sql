begin;
create table task_private.todo_keys(
 owner_id uuid primary key references task_private.todo_access on delete cascade,
 key_hash bytea unique not null,
 password_hash text not null,
 expires timestamptz not null
);
create table task_private.todo_sessions(
 token_hash bytea primary key,
 owner_id uuid references task_private.todo_keys on delete cascade not null,
 expires timestamptz not null
);
alter table task_private.todo_keys enable row level security;
alter table task_private.todo_sessions enable row level security;
create function task_private.board_for(person uuid,writer boolean,change jsonb)
returns jsonb language plpgsql set search_path='' as $$
begin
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
revoke all on function task_private.board_for(uuid,boolean,jsonb) from public,anon,authenticated;
create or replace function public.simple_todo(change jsonb default null) returns jsonb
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
 return task_private.board_for(person,writer,change);
end $$;

create function public.todo_login(invite text, username text, passphrase text)
returns text language plpgsql security definer set search_path='' as $$
declare
 k task_private.todo_keys;
 secret text;
begin
 select a.* into k from task_private.todo_keys a join auth.users u on u.id=a.owner_id
 where a.key_hash=sha256(convert_to(invite,'UTF8')) and a.expires>now()
 and lower(u.email)=lower(trim(username)) and u.email_confirmed_at is not null
 and (u.banned_until is null or u.banned_until<now());
 if not found or passphrase is null or octet_length(passphrase)>72 then return null; end if;
 if extensions.crypt(passphrase,k.password_hash) is distinct from k.password_hash then return null; end if;
 secret:=encode(extensions.gen_random_bytes(32),'hex');
 delete from task_private.todo_sessions where expires<=now();
 insert into task_private.todo_sessions values(sha256(convert_to(secret,'UTF8')),k.owner_id,now()+interval '24 hours');
 return secret;
end $$;

create function public.todo_session(ticket text,change jsonb default null,signout boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 person uuid;
 digest bytea:=sha256(convert_to(ticket,'UTF8'));
begin
 if signout then
  delete from task_private.todo_sessions where token_hash=digest;
  return 'true';
 end if;
 select s.owner_id into person from task_private.todo_sessions s
 join task_private.todo_keys k using(owner_id)
 join auth.users u on u.id=s.owner_id
 where s.token_hash=digest and s.expires>now() and k.expires>now()
 and (u.banned_until is null or u.banned_until<now());
 return task_private.board_for(person,true,change);
end $$;
revoke all on function public.todo_login(text,text,text),public.todo_session(text,jsonb,boolean) from public;
grant execute on function public.todo_login(text,text,text),public.todo_session(text,jsonb,boolean) to anon,authenticated;
commit;
