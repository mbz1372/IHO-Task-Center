"use client";
import { useEffect, useState, useRef } from "react";
import { supabase as db } from "@/lib/supabase";
import {
  ListChecks,
  Plus,
  Search,
  LogOut,
  Users,
  ChevronLeft,
  X,
  RefreshCw,
  CalendarDays,
  CheckCircle2,
} from "lucide-react";
import "./tasks.css";

const labels = {
  new: "جدید",
  open: "در حال انجام",
  waiting: "منتظر پاسخ",
  blocked: "متوقف",
  done: "انجام‌شده",
  cancelled: "لغوشده",
};
type Status = keyof typeof labels;
type Entry = { updated: string; status: Status; note: string };
type Task = Entry & {
  id: string;
  title: string;
  due: string;
  urgent: boolean;
  delegated: boolean;
  hotel?: boolean;
  history: Entry[];
};
type Board = {
  items: Task[];
  name: string;
  manager: boolean;
  viewer: boolean;
  email: string;
};
const statuses = Object.keys(labels) as Status[];
const date = (v: string) =>
  new Date(v.length === 10 ? v + "T12:00:00+03:30" : v).toLocaleDateString(
    "fa-IR",
    { day: "numeric", month: "long", timeZone: "Asia/Tehran" },
  );
const fa = (n: number) => n.toLocaleString("fa-IR");
const closed = (t: Task) => ["done", "cancelled"].includes(t.status);
function Login() {
  const [msg, message] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <section className="tb-login">
      <ListChecks size={38} />
      <h1>ورود به کارهای ایران‌هتل</h1>
      <p>با ایمیلی وارد شوید که برای شما دسترسی دارد.</p>
      <button
        type="button"
        className="primary"
        onClick={async () => {
          const { error } = await db!.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: location.origin + "/tasks" },
          });
          if (error) message("ورود گوگل انجام نشد. از ایمیل استفاده کنید.");
        }}
      >
        ورود با گوگل
      </button>
      <details>
        <summary>ورود با ایمیل</summary>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const f = new FormData(e.currentTarget),
              email = String(f.get("email")).trim(),
              password = String(f.get("password"));
            const { error } = password
              ? await db!.auth.signInWithPassword({ email, password })
              : await db!.auth.signInWithOtp({
                  email,
                  options: { emailRedirectTo: location.origin + "/tasks" },
                });
            message(
              error
                ? "ورود انجام نشد. ایمیل و رمز را بررسی کنید و دوباره تلاش کنید."
                : "لینک ورود را در ایمیل خود باز کنید و به صفحهٔ کارها برگردید.",
            );
            setBusy(false);
          }}
        >
          <label>
            ایمیل
            <input
              type="email"
              name="email"
              autoComplete="email"
              dir="ltr"
              required
            />
          </label>
          <label>
            رمز عبور (برای دریافت لینک، خالی بگذارید)
            <input
              type="password"
              autoComplete="current-password"
              dir="ltr"
              name="password"
            />
          </label>
          <button className="primary" disabled={busy}>
            ورود یا دریافت لینک
          </button>
        </form>
      </details>{" "}
      <p role="status">{msg}</p>
    </section>
  );
}
function SimpleList({
  tasks,
  busy,
  error,
  add,
}: {
  tasks: Task[];
  busy: boolean;
  error: string;
  add: (title: string) => Promise<boolean>;
}) {
  const [title, write] = useState("");
  const [notice, announce] = useState("");
  return (
    <section className="todo">
      <h1>وضعیت کارها</h1>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim() || busy) return;
          announce("");
          if (await add(title.trim())) {
            write("");
            announce("کار ثبت شد.");
          }
        }}
      >
        <input
          aria-label="کار جدید"
          placeholder="چه کاری انجام شود؟"
          maxLength={200}
          required
          disabled={busy}
          value={title}
          onChange={(e) => {
            write(e.target.value);
            announce("");
          }}
        />
        <button className="primary" disabled={!title.trim() || busy}>
          {busy ? "…" : "ثبت"}
        </button>
      </form>
      {error ? <p role="alert">{error}</p> : <div role="status">{notice}</div>}
      {!tasks.length && !error && <p>هنوز کاری ثبت نشده است.</p>}
      <ul>
        {tasks.map((t) => (
          <li key={t.id}>
            <div>
              <strong>{t.title}</strong>
              <b data-state={t.status}>{labels[t.status]}</b>
            </div>
            <p>{t.note || "هنوز گزارشی ثبت نشده است."}</p>
            <small>
              {t.urgent && "فوری · "}
              {t.due && "مهلت " + date(t.due) + " · "}
              <time dateTime={t.updated}>
                {date(t.updated)}، ساعت{" "}
                {new Date(t.updated).toLocaleTimeString("fa-IR", {
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: "Asia/Tehran",
                })}
              </time>
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}
export default function Page() {
  const [uid, user] = useState<string | null>(),
    [board, set] = useState<Board>(),
    [error, fail] = useState(""),
    [busy, saving] = useState(false);
  const [filter, choose] = useState(""),
    [query, search] = useState(""),
    [mode, show] = useState<"add" | "access" | Task>("add");
  const dialog = useRef<HTMLDialogElement>(null),
    seq = useRef(0);
  useEffect(() => {
    document.title = "کارها | ایران‌هتل";
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_, s) =>
      user(s?.user.id || null),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  async function refresh() {
    const i = ++seq.current;
    const { data, error } = await db!.rpc("personal_board", { action: "list" });
    if (i !== seq.current) return;
    if (error) {
      if (error.code === "42501") {
        set(undefined);
        fail("این حساب دسترسی ندارد. ایمیل را با مسئول کارها بررسی کنید.");
      } else fail("اطلاعات به‌روز نشد. دوباره تلاش کنید.");
      return;
    }
    set(data);
    fail("");
  }
  useEffect(() => {
    set(undefined);
    fail("");
    if (!uid) return;
    void refresh();
    const onVisible = () => {
      if (!document.hidden && !dialog.current?.open) void refresh();
    };
    const timer = setInterval(onVisible, 30000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      seq.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [uid]);
  function open(m: typeof mode) {
    show(m);
    fail("");
    dialog.current?.showModal();
  }
  async function save(action: string, item: Record<string, unknown>) {
    saving(true);
    fail("");
    const { error } =
      action === "edit" && typeof mode === "object" && mode.hotel
        ? await db!.rpc("sco_record_task_result", {
            p_task: mode.id,
            p_status: item.status,
            p_note: item.note,
            p_outcome: labels[item.status as Status],
          })
        : await db!.rpc("personal_board", { action, item });
    saving(false);
    if (error) {
      fail(
        error.message === "stale"
          ? "گزارش تازه‌ای ثبت شده. فرم را ببندید و فهرست را تازه کنید."
          : "ذخیره نشد. ورودی‌ها و اتصال را بررسی کنید و دوباره تلاش کنید.",
      );
      return false;
    }
    dialog.current?.close();
    choose("");
    search("");
    await refresh();
    return true;
  }
  const all = board?.items || [],
    done = all.filter((t) => t.status === "done").length;
  const tasks = all
    .filter(
      (t) =>
        (!filter || t.status === filter) &&
        (t.title + " " + t.note).includes(query.trim()),
    )
    .sort(
      (a, b) =>
        Number(closed(a)) - Number(closed(b)) ||
        Number(b.urgent) - Number(a.urgent) ||
        b.updated.localeCompare(a.updated),
    );
  const editing = typeof mode === "object" ? mode : null;
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Tehran",
  });
  return (
    <main className="tb">
      <div className="tb-wrap">
        <header>
          <strong>
            <ListChecks /> ایران‌هتل
          </strong>
          {uid && (
            <div>
              {board?.manager && (
                <button onClick={() => open("access")}>
                  <Users size={17} />
                  دسترسی
                </button>
              )}
              <button aria-label="خروج" onClick={() => db!.auth.signOut()}>
                <LogOut size={18} />
              </button>
            </div>
          )}
        </header>
        {!db ? (
          <p>اتصال به سامانه تنظیم نشده است.</p>
        ) : uid === null ? (
          <Login />
        ) : !board ? (
          <p>
            {error || "در حال دریافت کارها…"}
            {error && <button onClick={refresh}>تلاش دوباره</button>}
          </p>
        ) : board.viewer ? (
          <SimpleList
            tasks={tasks}
            busy={busy}
            error={error}
            add={(title) => save("add", { title })}
          />
        ) : (
          <>
            <section className="tb-summary">
              <div>
                <small>
                  {board.viewer ? board.name : "گزارش شخصی"} · {date(today)}
                </small>
                <h1>{board.viewer ? "وضعیت کارها" : "کارهای من"}</h1>
              </div>
              <button className="primary" onClick={() => open("add")}>
                <Plus size={19} />
                کار جدید
              </button>
              <div className="tb-progress">
                <span>
                  <CheckCircle2 size={17} />
                  {fa(done)} از {fa(all.length)} کار انجام شده
                </span>
                <span>{fa(all.filter((t) => !closed(t)).length)} کار باز</span>
              </div>
              <progress value={done} max={all.length || 1} />
            </section>
            <div className="tb-search">
              <Search size={20} />
              <input
                aria-label="جست‌وجو"
                placeholder="جست‌وجو در عنوان و آخرین گزارش"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <button aria-label="تازه‌سازی" onClick={refresh}>
                <RefreshCw size={17} />
              </button>
            </div>
            <nav>
              {["", ...statuses].map((k) => (
                <button
                  key={k}
                  aria-pressed={filter === k}
                  onClick={() => choose(k)}
                >
                  {labels[k as Status] || "همه"}{" "}
                  {fa(
                    k ? all.filter((t) => t.status === k).length : all.length,
                  )}
                </button>
              ))}
            </nav>
            {error && <p role="alert">{error}</p>}
            {!tasks.length && (
              <section className="tb-empty">
                <ListChecks size={34} />
                <h2>
                  {all.length
                    ? "کاری با این مشخصات پیدا نشد"
                    : "هنوز کاری ثبت نشده"}
                </h2>
                {all.length ? (
                  <button
                    onClick={() => {
                      choose("");
                      search("");
                    }}
                  >
                    نمایش همه
                  </button>
                ) : (
                  <button onClick={() => open("add")}>
                    اولین کار را ثبت کنید
                  </button>
                )}
              </section>
            )}
            {tasks.map((t) => (
              <button className="tb-card" key={t.id} onClick={() => open(t)}>
                <span>
                  <b data-state={t.status}>{labels[t.status]}</b>
                  {t.urgent && <em>فوری</em>}
                  {t.delegated
                    ? "از طرف مدیرعامل"
                    : t.hotel
                      ? "پیگیری هتل"
                      : ""}
                  <ChevronLeft size={18} />
                </span>
                <strong>{t.title}</strong>
                <span className="tb-note">
                  {t.note || "هنوز گزارشی ثبت نشده"}
                </span>
                <span>
                  {t.due && (
                    <span className={!closed(t) && t.due < today ? "late" : ""}>
                      <CalendarDays size={15} />
                      مهلت {date(t.due)}
                    </span>
                  )}
                  آخرین تغییر {date(t.updated)}
                </span>
              </button>
            ))}
            <dialog
              ref={dialog}
              onCancel={(e) => {
                if (busy) e.preventDefault();
              }}
            >
              <form
                key={editing?.id || String(mode)}
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  if (mode === "access")
                    void save("share", { email: f.get("email") });
                  else if (editing)
                    void save("edit", {
                      id: editing.id,
                      updated: editing.updated,
                      status: f.get("status"),
                      note: String(f.get("note")).trim(),
                    });
                  else
                    void save("add", {
                      title: String(f.get("title")).trim(),
                      due: f.get("due") || null,
                      urgent: f.has("urgent"),
                    });
                }}
              >
                <header>
                  <h2>
                    {editing?.title ||
                      (mode === "access" ? "دسترسی مدیرعامل" : "کار جدید")}
                  </h2>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label="بستن"
                    onClick={() => dialog.current?.close()}
                  >
                    <X />
                  </button>
                </header>
                {mode === "access" ? (
                  <>
                    <p>
                      این حساب همهٔ کارها و گزارش‌های شما را می‌بیند و می‌تواند
                      کار ثبت کند. تغییر ایمیل، دسترسی قبلی را می‌بندد.
                    </p>
                    <label>
                      ایمیل مدیرعامل
                      <input
                        type="email"
                        name="email"
                        dir="ltr"
                        required
                        defaultValue={board.email || ""}
                      />
                    </label>
                    {board.email && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (
                            confirm(
                              "دسترسی این حساب بسته شود؟ برای بازگرداندن، ایمیل را دوباره ثبت کنید.",
                            )
                          )
                            void save("revoke", {});
                        }}
                      >
                        قطع دسترسی
                      </button>
                    )}
                  </>
                ) : editing ? (
                  <>
                    <b data-state={editing.status}>{labels[editing.status]}</b>
                    <p>{editing.note || "هنوز گزارشی ثبت نشده"}</p>
                    {!board.viewer && (
                      <>
                        <label>
                          وضعیت
                          <select name="status" defaultValue={editing.status}>
                            {statuses
                              .filter(
                                (k) =>
                                  !editing.hotel ||
                                  !["new", "cancelled"].includes(k),
                              )
                              .map((k) => (
                                <option key={k} value={k}>
                                  {labels[k]}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label>
                          گزارش تازه
                          <textarea
                            required
                            minLength={editing.hotel ? 8 : 1}
                            maxLength={2000}
                            name="note"
                            placeholder="چه کاری انجام شد؟ قدم بعدی چیست؟"
                          />
                        </label>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <label>
                      عنوان کار
                      <input
                        required
                        pattern=".*\S.*"
                        maxLength={200}
                        name="title"
                        placeholder="مثلاً بررسی گزارش فروش هفته"
                      />
                    </label>
                    <label>
                      مهلت (اختیاری)
                      <input type="date" name="due" />
                    </label>
                    <label>
                      <input type="checkbox" name="urgent" /> فوری است
                    </label>
                  </>
                )}
                {error && <p role="alert">{error}</p>}
                {!(editing && board.viewer) && (
                  <button disabled={busy} className="primary">
                    {busy
                      ? "در حال ثبت…"
                      : editing
                        ? "ثبت گزارش"
                        : mode === "access"
                          ? "ذخیره دسترسی"
                          : "ثبت کار"}
                  </button>
                )}
                {editing?.history.map((h) => (
                  <section key={h.updated}>
                    <small>
                      {date(h.updated)} · {labels[h.status]}
                    </small>
                    <p>{h.note}</p>
                  </section>
                ))}
              </form>
            </dialog>
          </>
        )}
      </div>
    </main>
  );
}
