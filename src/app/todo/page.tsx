"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Circle, LogOut, Plus, Pencil } from "lucide-react";
import { supabase as db } from "@/lib/supabase";
import "./todo.css";
import ReaderAccess from "./ReaderAccess";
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
  const [setup, configure] = useState(false),
    [email, address] = useState(""),
    [notice, tell] = useState("");
  const [user, identify] = useState<string | null>(),
    [board, set] = useState<Board>(),
    [draft, edit] = useState<Partial<Item>>(),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [reader, readOnly] = useState(false);
  const [privateMode, privateLogin] = useState(false);
  const version = useRef(0),
    sending = useRef(false);
  useEffect(() => {
    document.title = "گزارش کارها";
    if (new URLSearchParams(location.search).get("view") === "report") {
      readOnly(true);
      identify(sessionStorage.getItem("reader-ticket") ? "reader" : null);
      return;
    }
    const invite = new URLSearchParams(location.hash.slice(1)).get("invite");
    if (invite && /^[a-f0-9]{64}$/.test(invite)) {
      sessionStorage.setItem("todo-invite", invite);
      history.replaceState(null, "", location.pathname);
    }
    if (sessionStorage.getItem("todo-invite")) {
      privateLogin(true);
      identify(sessionStorage.getItem("todo-ticket") ? "private" : null);
      return;
    }
    const pending = Number(sessionStorage.getItem("todo-login"));
    configure(Date.now() - pending < 600000 || location.hash === "#password");
    sessionStorage.removeItem("todo-login");
    if (!db) {
      fail("اتصال به سامانه برقرار نشد.");
      return;
    }
    const { data } = db.auth.onAuthStateChange((event, s) => {
      address(s?.user.email || "");
      identify(s?.user.id || null);
      if (event === "SIGNED_OUT") {
        configure(false);
        tell("");
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function sync(change?: Partial<Item>) {
    if (sending.current) return;
    const n = ++version.current;
    if (change) {
      sending.current = true;
      lock(true);
    }
    const { data, error } = reader
      ? await db!.rpc("todo_reader_session", {
          ticket: sessionStorage.getItem("reader-ticket"),
        })
      : privateMode
        ? await db!.rpc("todo_session", {
            ticket: sessionStorage.getItem("todo-ticket"),
            change: change || null,
          })
        : await db!.rpc("simple_todo", {
            change: change || null,
          });
    if (change) {
      sending.current = false;
      lock(false);
    }
    if (n !== version.current) return;
    if (error) {
      if ((reader || privateMode) && error.code === "42501") {
        sessionStorage.removeItem(reader ? "reader-ticket" : "todo-ticket");
        identify(null);
        tell("زمان ورود تمام شد. دوباره وارد شوید.");
        return;
      }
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
          {!reader && !privateMode && user && board && !draft && !setup && (
            <button
              onClick={() => {
                configure(true);
                tell("");
              }}
            >
              تنظیم رمز
            </button>
          )}
          {user && (
            <button
              disabled={busy}
              aria-label="خروج"
              onClick={async () => {
                if (reader) {
                  const ticket = sessionStorage.getItem("reader-ticket");
                  sessionStorage.removeItem("reader-ticket");
                  identify(null);
                  await db!.rpc("todo_reader_session", {
                    ticket,
                    signout: true,
                  });
                  return;
                }
                if (!privateMode) {
                  await db!.auth.signOut({ scope: "local" });
                  return;
                }
                const ticket = sessionStorage.getItem("todo-ticket");
                sessionStorage.removeItem("todo-ticket");
                identify(null);
                await db!.rpc("todo_session", { ticket, signout: true });
              }}
            >
              <LogOut size={18} />
            </button>
          )}
        </header>
        {!draft && error && <p role="alert">{error}</p>}
        {user === null ? (
          <article>
            <h1>
              {reader
                ? "مشاهدهٔ گزارش"
                : privateMode
                  ? "ورود خصوصی به کارها"
                  : "ورود به پنل"}
            </h1>
            {notice && <p>{notice}</p>}
            <form
              className="credentials"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                lock(true);
                fail("");
                configure(false);
                if (reader) {
                  const { data, error } = await db!.rpc("todo_reader_login", {
                    username: String(f.get("email")).trim(),
                    passphrase: String(f.get("password")),
                  });
                  lock(false);
                  if (error || !data) {
                    fail("ورود انجام نشد. ایمیل و رمز مشاهده را بررسی کنید.");
                    return;
                  }
                  sessionStorage.setItem("reader-ticket", data);
                  tell("");
                  identify("reader");
                  return;
                }
                if (privateMode) {
                  const { data, error } = await db!.rpc("todo_login", {
                    invite: sessionStorage.getItem("todo-invite"),
                    username: String(f.get("email")).trim(),
                    passphrase: String(f.get("password")),
                  });
                  lock(false);
                  if (error || !data) {
                    fail("لینک خصوصی، ایمیل و رمز را بررسی کنید.");
                    return;
                  }
                  sessionStorage.setItem("todo-ticket", data);
                  tell("");
                  identify("private");
                  return;
                }
                const { error } = await db!.auth.signInWithPassword({
                  email: String(f.get("email")).trim(),
                  password: String(f.get("password")),
                });
                lock(false);
                if (error)
                  fail(
                    error.status === 429
                      ? "کمی صبر کنید و دوباره وارد شوید."
                      : "ورود انجام نشد. ایمیل و رمز را بررسی کنید یا با گوگل رمز بسازید.",
                  );
              }}
            >
              <label>
                ایمیل
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                  dir="ltr"
                />
              </label>
              <label>
                رمز عبور
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  dir="ltr"
                />
              </label>
              <button className="blue" disabled={busy}>
                {busy ? "در حال ورود…" : "ورود"}
              </button>
            </form>
            {!reader && !privateMode && (
              <button
                disabled={busy}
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
                ساخت یا بازیابی رمز با گوگل
              </button>
            )}
          </article>
        ) : !board ? (
          !error && <p>در حال دریافت کارها…</p>
        ) : setup ? (
          <form
            className="credentials"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                password = String(f.get("password"));
              if (password.trim().toLowerCase() === email.toLowerCase()) {
                tell("رمز باید با ایمیل متفاوت باشد.");
                return;
              }
              if (password !== f.get("confirm")) {
                tell("دو رمز یکسان نیستند.");
                return;
              }
              lock(true);
              const { error } = await db!.auth.updateUser({ password });
              lock(false);
              if (error) {
                tell(
                  "رمز ذخیره نشد. یک رمز تازه انتخاب کنید یا دوباره با گوگل وارد شوید.",
                );
                return;
              }
              configure(false);
              tell("رمز ذخیره شد. از این پس با ایمیل و رمز وارد شوید.");
            }}
          >
            <h1>تنظیم رمز عبور</h1>
            <input
              type="email"
              readOnly
              value={email}
              dir="ltr"
              autoComplete="username"
              aria-label="ایمیل"
            />
            <label>
              رمز جدید (حداقل ۱۲ نویسه)
              <input
                name="password"
                dir="ltr"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
              />
            </label>
            <label>
              تکرار رمز
              <input
                name="confirm"
                dir="ltr"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
              />
            </label>
            {notice && <p role="alert">{notice}</p>}
            <button className="blue" disabled={busy}>
              ذخیره رمز
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                configure(false);
                tell("");
              }}
            >
              بازگشت به کارها
            </button>
          </form>
        ) : (
          <>
            {notice && <p role="status">{notice}</p>}
            {board.writer && !draft && (
              <div className="actions">
                <button className="blue" onClick={() => edit({})}>
                  <Plus size={18} />
                  کار جدید
                </button>
                <ReaderAccess privateMode={privateMode} />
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
                        {board.writer && !draft ? (
                          <button
                            className={t.done ? "tick finished" : "tick"}
                            role="checkbox"
                            aria-checked={t.done}
                            aria-label={"انجام کار " + t.title}
                            disabled={busy}
                            onClick={() => void sync({ ...t, done: !t.done })}
                          >
                            {t.done ? (
                              <CheckCircle2 size={19} />
                            ) : (
                              <Circle size={19} />
                            )}
                            {t.done ? "انجام شد" : "در حال انجام"}
                          </button>
                        ) : (
                          <strong className={t.done ? "finished" : ""}>
                            {t.done ? (
                              <CheckCircle2 size={17} />
                            ) : (
                              <Circle size={16} />
                            )}
                            {t.done ? "انجام شد" : "در حال انجام"}
                          </strong>
                        )}
                        <time dateTime={t.updated}>
                          {stamp.format(new Date(t.updated))}
                        </time>
                      </div>
                      <div className="todo-title">
                        <h2>{t.title}</h2>
                        {board.writer && !draft && (
                          <button
                            aria-label={"ویرایش " + t.title}
                            onClick={() => edit(t)}
                          >
                            <Pencil size={15} />
                          </button>
                        )}
                      </div>
                      {t.note && <p>{t.note}</p>}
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
