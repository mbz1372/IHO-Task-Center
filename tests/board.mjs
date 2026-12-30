import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamp);
insert into auth.users values(gen_random_uuid(),'owner@test.com',now()),(gen_random_uuid(),'guest@test.com',now());
create function auth.uid() returns uuid language sql as $$select id from auth.users where email=current_setting('app.email')$$;
create table sco_members as select id user_id,true active,false must_change_password,'test' full_name from auth.users where email='owner@test.com';
create function sco_is_manager() returns boolean language sql as $$select exists(select from public.sco_members where user_id=auth.uid())$$;
create table sco_tasks(id uuid,title text,assignee uuid,status text,updated_at timestamp,due_date date,priority text,last_result text);
set app.email='owner@test.com'`);
await db.exec(fs.readFileSync("database/TASK-BOARD.sql", "utf8"));
async function call(action, item = {}) {
  return (
    await db.query("select personal_board($1,$2) b", [
      action,
      JSON.stringify(item),
    ])
  ).rows[0].b;
}
const guest = () => db.exec("set app.email='guest@test.com'"),
  owner = () => db.exec("set app.email='owner@test.com'");
await call("share", { email: "guest@test.com" });
await db.exec(fs.readFileSync("database/TASK-BOARD-V2.sql", "utf8"));
await db.exec(
  "insert into auth.users values(gen_random_uuid(),'second@test.com',now())",
);
await call("share", { email: "second@test.com" });
assert.equal((await call("list")).emails.length, 2);
await db.exec("set app.email='second@test.com'");
assert((await call("list")).viewer);
assert.deepEqual((await call("list")).emails, []);
await assert.rejects(
  call("revoke", { email: "guest@test.com" }),
  /access denied/,
);

await call("add", { title: "کاری" });
let task = (await call("list")).items[0];
assert(task.delegated);
await assert.rejects(call("edit", { ...task, note: "bad" }), /access denied/);
await owner();
await call("edit", { ...task, status: "done", note: "ok" });
await assert.rejects(call("edit", { ...task, note: "bad" }), /stale/);
await guest();
assert.equal((await call("list")).items[0].status, "done");
await owner();
await call("revoke", { email: "second@test.com" });
await db.exec("set app.email='second@test.com'");
await assert.rejects(call("list"), /access denied/);
await guest();
assert.equal((await call("list")).items[0].note, "ok");
await owner();
await call("revoke", { email: "guest@test.com" });
await guest();
await assert.rejects(call("list"), /access denied/);
console.log("PASS");
