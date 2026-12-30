import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamp);
insert into auth.users values(gen_random_uuid(),'owner@test.com',now()),(gen_random_uuid(),'guest@test.com',now());
create function auth.uid() returns uuid language sql as $$select id from auth.users where email=current_setting('app.email')$$;
set app.email='owner@test.com'`);
await db.exec(fs.readFileSync("database/SIMPLE-TODO.sql", "utf8"));
await db.exec(
  "insert into task_private.todo_access select auth.uid(),'guest@test.com'",
);
async function call(change = null) {
  return (
    await db.query("select simple_todo($1) b", [
      change && JSON.stringify(change),
    ])
  ).rows[0].b;
}
let data = await call({ title: "کار", note: "شروع", done: false });
assert(data.writer);
await call({ ...data.items[0], done: true, note: "تمام" });
await db.exec("set app.email='guest@test.com'");
data = await call();
assert(!data.writer && data.items[0].done && data.items[0].note === "تمام");
await assert.rejects(call(data.items[0]), /access denied/);
await db.exec("set app.email='unknown@test.com'");
await assert.rejects(call(), /access denied/);
console.log("PASS");
