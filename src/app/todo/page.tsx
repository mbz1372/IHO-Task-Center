"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Circle, LogOut, Plus, Pencil, Copy } from "lucide-react";
import { supabase as db } from "@/lib/supabase";
import "./todo.css";
type Item = {
  id: string;
  title: string;
  note: string;
  done: boolean;
  updated: string;
};
type Board = { writer: boolean; items: Item[] };
const stamp = new Intl.DateTimeFormat("fa-IR", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Tehran",
});
export default function Todo() {
  const [user, identify] = useState<string | null>(),
    [board, set] = useState<Board>(),
    [draft, edit] = useState<Partial<Item>>(),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [copied, copy] = useState(false);
  const version = useRef(0),
    sending = useRef(false);
  useEffect(() => {
    document.title = "گزارش کارها";
    sessionStorage.removeItem("todo-login");
    if (!db) {
      fail("اتصال به سامانه برقرار نشد.");
      return;
    }
    const { data } = db.auth.onAuthStateChange((_, s) =>
      identify(s?.user.id || null),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  async function sync(change?: Partial<Item>) {
    if (sending.current) return;
    const n = ++version.current;
    if (change) {
      sending.current = true;
      lock(true);
    }
    const { data, error } = await db!.rpc("simple_todo", {
      change: change || null,
    });
    if (change) {
      sending.current = false;
      lock(false);
    }
    if (n !== version.current) return;
    if (error) {
      if (error.code === "42501") {
        set(undefined);
        fail("این حساب دسترسی ندارد. خارج شوید و با حساب مجاز وارد شوید.");
      } else
        fail(
          error.message === "stale"
            ? "این کار تغییر کرده است. ویرایش را ببندید و دوباره باز کنید."
            : change
              ? "ذخیره نشد. دوباره تلاش کنید."
              : "فهرست به‌روز نشد. اتصال را بررسی کنید.",
        );
      return;
    }
    fail("");
    set(data);
    if (change) edit(undefined);
  }
  useEffect(() => {
    set(undefined);
    edit(undefined);
    fail("");
    if (!user) return;
    function load() {
      if (!document.hidden) void sync();
    }
    load();
    const timer = setInterval(load, 20000);
    document.addEventListener("visibilitychange", load);
    return () => {
      ++version.current;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [user]);
  function form(item: Partial<Item>) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void sync({
            ...item,
            title: String(f.get("title")).trim(),
            note: String(f.get("note")).trim(),
            done: f.has("done"),
          });
        }}
      >
        <input
          autoFocus
          name="title"
          defaultValue={item.title}
          required
          pattern=".*\S.*"
          maxLength={180}
          placeholder="عنوان کار"
          aria-label="عنوان کار"
        />
        <textarea
          name="note"
          defaultValue={item.note}
          maxLength={1200}
          rows={2}
          placeholder="آخرین خبر از این کار (اختیاری)"
          aria-label="آخرین خبر"
        />
        <label>
          <input type="checkbox" name="done" defaultChecked={item.done} />
          انجام شد
        </label>
        <div>
          <button className="blue" disabled={busy}>
            {busy ? "در حال ثبت…" : "ذخیره"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              edit(undefined);
              void sync();
            }}
          >
            انصراف
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
    );
  }
  return (
    <main className="simple-todo">
      <section>
        <header>
          <strong>
            <CheckCircle2 size={21} /> گزارش کارها
          </strong>
          {user && (
            <button
              disabled={busy}
              aria-label="خروج"
              onClick={() => db!.auth.signOut()}
            >
              <LogOut size={18} />
            </button>
          )}
        </header>
        {!draft && error && <p role="alert">{error}</p>}
        {user === null ? (
          <article>
            <h1>گزارش کارها</h1>
            <p>برای دیدن فهرست، با حساب گوگل وارد شوید.</p>
            <button
              className="blue"
              onClick={async () => {
                sessionStorage.setItem("todo-login", String(Date.now()));
                const { error } = await db!.auth.signInWithOAuth({
                  provider: "google",
                  options: {
                    redirectTo: location.origin + "/todo",
                    queryParams: { prompt: "select_account" },
                  },
                });
                if (error) fail("ورود انجام نشد. دوباره تلاش کنید.");
              }}
            >
              ورود با گوگل
            </button>
          </article>
        ) : !board ? (
          !error && <p>در حال دریافت کارها…</p>
        ) : (
          <>
            {board.writer && !draft && (
              <div className="actions">
                <button className="blue" onClick={() => edit({})}>
                  <Plus size={18} />
                  کار جدید
                </button>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        location.origin + "/todo",
                      );
                      copy(true);
                      setTimeout(() => copy(false), 2400);
                    } catch {
                      window.prompt("لینک گزارش", location.origin + "/todo");
                    }
                  }}
                >
                  <Copy size={16} />
                  {copied ? "کپی شد" : "کپی لینک"}
                </button>
              </div>
            )}
            {draft && !draft.id && form(draft)}
            {!board.items.length && !draft && (
              <article>
                <p>هنوز کاری ثبت نشده است.</p>
              </article>
            )}
            <ul>
              {board.items.map((t) => (
                <li key={t.id}>
                  {draft?.id === t.id ? (
                    form(draft)
                  ) : (
                    <>
                      <div className="row">
                        <strong className={t.done ? "finished" : ""}>
                          {t.done ? (
                            <CheckCircle2 size={17} />
                          ) : (
                            <Circle size={16} />
                          )}
                          {t.done ? "انجام شد" : "در حال انجام"}
                        </strong>
                        <time dateTime={t.updated}>
                          {stamp.format(new Date(t.updated))}
                        </time>
                      </div>
                      <h2>{t.title}</h2>
                      {t.note && <p>{t.note}</p>}
                      {board.writer && !draft && (
                        <button onClick={() => edit(t)}>
                          <Pencil size={15} />
                          ویرایش
                        </button>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}
