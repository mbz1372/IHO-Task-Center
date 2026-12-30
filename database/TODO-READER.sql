begin;
alter table task_private.todo_access add column reader_secret bytea;
create table task_private.reader_sessions(
 token_hash bytea primary key,
 owner_id uuid not null references task_private.todo_access on delete cascade,
 expires timestamptz not null
);
alter table task_private.reader_sessions enable row level security;

create function public.todo_reader_access(operation text, ticket text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 person uuid;
 account task_private.todo_access;
 secret text;
begin
 if ticket is null then
  person:=auth.uid();
 else
  select s.owner_id into person from task_private.todo_sessions s
   join task_private.todo_keys k using(owner_id)
   join auth.users u on u.id=s.owner_id
   where s.token_hash=sha256(convert_to(ticket,'UTF8')) and s.expires>now() and k.expires>now()
   and (u.banned_until is null or u.banned_until<now());
 end if;
 select * into account from task_private.todo_access where owner_id=person for update;
 if not found then raise exception 'access denied' using errcode='42501'; end if;
 if operation in ('create','reset','disable') then
  if operation='create' and account.reader_secret is not null then raise exception 'already active';end if;
  if operation<>'disable' then
   secret:=translate(encode(extensions.gen_random_bytes(15),'base64'),'+/','-_');
  end if;
  update task_private.todo_access set reader_secret=sha256(convert_to(secret,'UTF8'))
    where owner_id=person returning * into account;
  delete from task_private.reader_sessions where owner_id=person;
 end if;
 return jsonb_build_object('email',account.reader_email,'active',account.reader_secret is not null,'password',secret);
end $$;

create function public.todo_reader_login(username text,passphrase text)
returns text language plpgsql security definer set search_path='' as $$
declare
 person uuid;
 token text;
begin
 select owner_id into person from task_private.todo_access
 where reader_email=lower(trim(username)) and reader_secret=sha256(convert_to(passphrase,'UTF8')) for share;
 if not found then return null;end if;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 delete from task_private.reader_sessions where expires<=now();
 insert into task_private.reader_sessions values(sha256(convert_to(token,'UTF8')),person,now()+interval '7 days');
 return token;
end $$;

create function public.todo_reader_session(ticket text,signout boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 person uuid;
 digest bytea:=sha256(convert_to(ticket,'UTF8'));
begin
 if signout then
  delete from task_private.reader_sessions where token_hash=digest;
  return 'true';
 end if;
 select owner_id into person from task_private.reader_sessions
 where token_hash=digest and expires>now();
 return task_private.board_for(person,false,null);
end $$;
revoke all on function public.todo_reader_access(text,text),public.todo_reader_login(text,text),public.todo_reader_session(text,boolean) from public;
grant execute on function public.todo_reader_access(text,text),public.todo_reader_login(text,text),public.todo_reader_session(text,boolean) to anon,authenticated;
commit;
