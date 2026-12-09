"use client";

/** 아이 화면에서 서버 API를 부를 때 사용. 세션이 끊기면 들어오기 화면으로 보낸다. */
export async function kidFetch<T>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string; code?: string }> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", ...init });
  } catch {
    return { ok: false, status: 0, message: "인터넷 연결을 확인해 주세요." };
  }
  if (res.status === 401) {
    // 세션이 끊긴 경우 화면 상태를 모두 버리고 처음부터 (의도적인 전체 페이지 이동)
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
    return { ok: false, status: 401, message: "다시 이름을 입력해 주세요." };
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, status: res.status, message: body.message ?? "잠시 뒤에 다시 해 주세요.", code: body.error };
  return { ok: true, data: body as T };
}
