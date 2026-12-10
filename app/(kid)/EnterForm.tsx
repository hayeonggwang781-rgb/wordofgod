"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BigButton } from "@/components/kid/ui";

type LoginResponse =
  | { status: "ok"; name: string }
  | { status: "not_found" }
  | { status: "choose_class"; classes: { id: string; name: string }[] };

export function EnterForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [classes, setClasses] = useState<{ id: string; name: string }[] | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function login(classId?: string) {
    if (!name.trim()) {
      setMessage("이름을 적어 주세요.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/kid/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), classId }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<LoginResponse> & { status?: string; message?: string };
      if (data.status === "ok") {
        router.replace("/verses");
        return;
      }
      if (data.status === "choose_class" && "classes" in data && data.classes) {
        setClasses(data.classes);
      } else if (data.status === "not_found") {
        setMessage("아직 등록되지 않은 이름이에요. 선생님께 이름을 등록해 달라고 말해 주세요.");
      } else {
        setMessage(data.message ?? "잠시 뒤에 다시 해 주세요.");
      }
    } catch {
      setMessage("인터넷 연결을 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  if (classes) {
    return (
      <div className="space-y-3">
        <p className="text-center font-display text-2xl">{name} 친구, 어느 반이에요?</p>
        {classes.map((c) => (
          <BigButton key={c.id} variant="secondary" disabled={busy} onClick={() => login(c.id)}>
            {c.name}
          </BigButton>
        ))}
        <button type="button" className="w-full py-2 font-display text-lg text-stone-500" onClick={() => setClasses(null)}>
          이름 다시 쓰기
        </button>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        login();
      }}
    >
      <label htmlFor="kid-name" className="block text-center font-display text-2xl">
        내 이름을 적어 주세요
      </label>
      <input
        id="kid-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={20}
        autoComplete="off"
        className="w-full rounded-2xl border-2 border-honey-200 bg-honey-50 px-4 py-4 text-center text-2xl focus:border-honey-400 focus:bg-white focus:outline-none"
        placeholder="예: 김하늘"
      />
      <BigButton type="submit" disabled={busy}>{busy ? "확인 중…" : "들어가기"}</BigButton>
      {message && <p className="rounded-2xl bg-rose-50 p-3 text-center text-base text-rose-700" role="alert">{message}</p>}
    </form>
  );
}
