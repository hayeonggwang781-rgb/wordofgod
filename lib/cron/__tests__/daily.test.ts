import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const removed: string[][] = [];
let storage: Record<string, { name: string; created_at: string }[]> = {};
vi.mock("@/lib/recordings/delete", () => ({
  removeRecordingFiles: vi.fn(async (paths: string[]) => {
    removed.push(paths);
    for (const p of paths) {
      const [dir, name] = p.split("/");
      storage[dir] = (storage[dir] ?? []).filter((f) => f.name !== name);
    }
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({ RECORDINGS_BUCKET: "recordings" }));

import { runDailyMaintenance } from "../daily";

type Pass = { id: string; recording_path: string | null; recording_expires_at: string; recording_deleted_at?: string | null };

/** runDailyMaintenance 가 쓰는 만큼만 흉내 낸 가짜 Supabase 클라이언트 */
function fakeAdmin(state: { passes: Pass[]; files: Record<string, { name: string; created_at: string }[]>; attempts: { id: string; status: string; deadline_at: string }[] }) {
  const inserts: unknown[] = [];
  function query(table: string) {
    const filters: ((r: Record<string, unknown>) => boolean)[] = [];
    let op: "select" | "update" | "delete" = "select";
    let patch: Record<string, unknown> = {};
    const rows = () => (table === "passes" ? state.passes : table === "attempts" ? state.attempts : []) as Record<string, unknown>[];
    const api = {
      select: () => api,
      update: (p: Record<string, unknown>) => { op = "update"; patch = p; return api; },
      delete: () => { op = "delete"; return api; },
      insert: async (v: unknown) => { inserts.push(v); return { error: null }; },
      not: (c: string) => { filters.push((r) => r[c] != null); return api; },
      lte: (c: string, v: string) => { filters.push((r) => String(r[c]) <= v); return api; },
      lt: (c: string, v: string) => { filters.push((r) => String(r[c]) < v); return api; },
      eq: (c: string, v: unknown) => { filters.push((r) => r[c] === v); return api; },
      in: (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[c])); return api; },
      limit: () => api,
      then: (resolve: (v: unknown) => void) => {
        const hit = rows().filter((r) => filters.every((f) => f(r)));
        if (op === "update") hit.forEach((r) => Object.assign(r, patch));
        resolve({ data: hit.map((r) => ({ ...r })), error: null });
      },
    };
    return api;
  }
  return {
    inserts,
    from: query,
    storage: {
      from: () => ({
        list: async (prefix: string) => {
          if (prefix === "") return { data: Object.keys(storage).map((name) => ({ name, id: null })), error: null };
          return { data: (storage[prefix] ?? []).map((f) => ({ ...f, id: "x" })), error: null };
        },
      }),
    },
  };
}

describe("매일 정리 작업", () => {
  beforeEach(() => { removed.length = 0; });

  it("2주 지난 녹음만 지우고 경로를 비운다, 기록은 남긴다", async () => {
    const now = new Date("2026-12-23T15:10:00Z");
    const state = {
      passes: [
        { id: "old", recording_path: "kid1/a.webm", recording_expires_at: "2026-12-23T10:00:00.000Z" },
        { id: "new", recording_path: "kid1/b.webm", recording_expires_at: "2026-12-30T10:00:00.000Z" },
      ] as Pass[],
      files: { kid1: [
        { name: "a.webm", created_at: "2026-12-09T10:00:00Z" },
        { name: "b.webm", created_at: "2026-12-16T10:00:00Z" },
        { name: "orphan.webm", created_at: "2026-12-20T10:00:00Z" },
        { name: "fresh.webm", created_at: "2026-12-23T14:00:00Z" },
      ] },
      attempts: [
        { id: "t1", status: "started", deadline_at: "2026-12-23T10:00:00.000Z" },
        { id: "t2", status: "started", deadline_at: "2026-12-23T15:05:00.000Z" },
      ],
    };
    storage = state.files;
    const admin = fakeAdmin(state);
    const res = await runDailyMaintenance(admin as never, now);

    expect(res.recordingsDeleted).toBe(1);
    expect(removed[0]).toEqual(["kid1/a.webm"]);
    expect(state.passes.find((p) => p.id === "old")).toMatchObject({ recording_path: null });
    expect(state.passes.find((p) => p.id === "old")?.recording_deleted_at).toBeTruthy();
    expect(state.passes.find((p) => p.id === "new")?.recording_path).toBe("kid1/b.webm");
    expect(state.passes).toHaveLength(2); // 통과 기록은 남는다

    // 연결 안 된 파일: 하루 지난 것만 삭제, 방금 올라온 것과 연결된 파일은 남김
    expect(res.orphansDeleted).toBe(1);
    expect(removed[1]).toEqual(["kid1/orphan.webm"]);
    expect(storage.kid1.map((f) => f.name).sort()).toEqual(["b.webm", "fresh.webm"]);

    expect(res.attemptsExpired).toBe(1);
    expect(state.attempts.find((a) => a.id === "t1")?.status).toBe("expired");
    expect(state.attempts.find((a) => a.id === "t2")?.status).toBe("started");
    expect(admin.inserts).toHaveLength(1);
  });
});
