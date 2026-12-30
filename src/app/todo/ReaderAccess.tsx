import { useState, useRef } from "react";
import { Users, X } from "lucide-react";
import { supabase as db } from "@/lib/supabase";
type Access = { email: string; active: boolean; password: string | null };
export default function ReaderAccess({
  privateMode,
}: {
  privateMode: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [info, set] = useState<Access>(),
    [busy, lock] = useState(false),
    [message, tell] = useState("");
  async function run(operation: string) {
    if (
      operation === "reset" &&
      !confirm("رمز قبلی و ورودهای فعلی با آن بسته می‌شوند. رمز تازه بسازید؟")
    )
      return;
    if (
      operation === "disable" &&
      !confirm(
        "ورود با این رمز بسته می‌شود. بعداً می‌توانید رمز تازه بسازید. ادامه می‌دهید؟",
      )
    )
      return;
    lock(true);
    tell("");
    const { data, error } = await db!.rpc("todo_reader_access", {
      operation,
      ticket: privateMode ? sessionStorage.getItem("todo-ticket") : null,
    });
    lock(false);
    if (error) {
      tell("درخواست انجام نشد. پنجره را ببندید و دوباره تلاش کنید.");
      return;
    }
    set(data);
  }
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      tell(label + " کپی شد.");
    } catch {
      window.prompt(label, value);
    }
  }
  return (
    <>
      <button
        onClick={() => {
          ref.current?.showModal();
          void run("status");
        }}
      >
        <Users size={17} />
        دسترسی مهندس
      </button>
      <dialog
        ref={ref}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          set(undefined);
          tell("");
        }}
      >
        <div className="row">
          <h2>دسترسی مهندس امیری</h2>
          <button
            aria-label="بستن"
            disabled={busy}
            onClick={() => ref.current?.close()}
          >
            <X size={19} />
          </button>
        </div>
        {info && (
          <>
            <p>فقط مشاهدهٔ کارها و آخرین گزارش‌ها</p>
            <strong dir="ltr">{info.email}</strong>
            {!info.active ? (
              <button
                className="blue"
                disabled={busy}
                onClick={() => run("create")}
              >
                ساخت حساب مشاهده
              </button>
            ) : (
              <>
                {info.password && (
                  <>
                    <p>
                      رمز فقط همین بار نمایش داده می‌شود. آن را جداگانه برای
                      مهندس بفرستید.
                    </p>
                    <code dir="ltr">{info.password}</code>
                    <button
                      disabled={busy}
                      onClick={() => copy(info.password!, "رمز")}
                    >
                      کپی رمز
                    </button>
                  </>
                )}
                <button
                  className="blue"
                  disabled={busy}
                  onClick={() =>
                    copy(location.origin + "/todo?view=report", "لینک")
                  }
                >
                  کپی لینک مشاهده
                </button>
                <details>
                  <summary>مدیریت رمز</summary>
                  <p>
                    این تغییر فقط روی ورود با رمز مشاهده اثر دارد. ورود با حساب
                    گوگل همچنان فعال است.
                  </p>
                  <button disabled={busy} onClick={() => run("reset")}>
                    ساخت رمز تازه
                  </button>
                  <button disabled={busy} onClick={() => run("disable")}>
                    غیرفعال کردن رمز
                  </button>
                </details>
              </>
            )}
          </>
        )}
        <p role="status">{busy ? "در حال بررسی…" : message}</p>
      </dialog>
    </>
  );
}
