/**
 * 음성 인식(STT) 비교 시험: 같은 녹음을 여러 서비스에 보내고, 우리 채점기로 통과/불통과를 비교한다.
 *
 * 사용법
 *   1) scripts/bakeoff-samples/ 에 녹음 파일(webm, m4a, wav, mp3)과 answers.json 을 둔다.
 *      (이 폴더는 .gitignore 되어 저장소에 올라가지 않는다)
 *      answers.json 예:
 *      {
 *        "verses": { "john316": "하나님이 세상을 이처럼 사랑하사 …(개역한글 본문 그대로)" },
 *        "samples": [
 *          { "file": "t1-correct.webm",   "verse": "john316", "expect": "pass" },
 *          { "file": "t1-skip-line.webm", "verse": "john316", "expect": "fail" }
 *        ]
 *      }
 *   2) 키를 환경 변수로 주고 실행 (키는 파일에 적지 않는다):
 *      OPENAI_API_KEY=… RTZR_CLIENT_ID=… RTZR_CLIENT_SECRET=… npm run stt:bakeoff
 *
 * 녹음은 가능하면 선생님·어른 목소리로 만든다. (아이 목소리로 하려면 부모님 동의를 받고, 외부 서비스로 전송됨을 알린다)
 * 가장 중요한 지표는 '잘못 통과'(expect=fail 인데 통과) 수다.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gradeRecitation } from "../lib/scoring/score";
import { STT_HINT_WORDS } from "../lib/scoring/variants";
import type { SttProvider } from "../lib/stt/types";
import { OpenAiSttProvider } from "../lib/stt/providers/openai";
import { RtzrSttProvider } from "../lib/stt/providers/rtzr";

type Answers = {
  verses: Record<string, string>;
  samples: { file: string; verse: string; expect: "pass" | "fail" }[];
  threshold?: number;
};

const MIME: Record<string, string> = { ".webm": "audio/webm", ".m4a": "audio/mp4", ".mp4": "audio/mp4", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".ogg": "audio/ogg" };

async function main() {
  const dir = path.resolve(process.argv[2] ?? "scripts/bakeoff-samples");
  const answers = JSON.parse(await readFile(path.join(dir, "answers.json"), "utf8")) as Answers;
  const threshold = answers.threshold ?? 0.85;

  const providers: SttProvider[] = [];
  if (process.env.OPENAI_API_KEY) providers.push(new OpenAiSttProvider(process.env.OPENAI_API_KEY));
  if (process.env.RTZR_CLIENT_ID && process.env.RTZR_CLIENT_SECRET) {
    providers.push(new RtzrSttProvider(process.env.RTZR_CLIENT_ID, process.env.RTZR_CLIENT_SECRET));
  }
  if (!providers.length) throw new Error("OPENAI_API_KEY 또는 RTZR_CLIENT_ID/RTZR_CLIENT_SECRET 을 환경 변수로 주세요.");

  const summary = new Map<string, { right: number; falsePass: number; falseFail: number; errors: number; ms: number[] }>();
  for (const p of providers) summary.set(p.name, { right: 0, falsePass: 0, falseFail: 0, errors: 0, ms: [] });

  for (const s of answers.samples) {
    const answer = answers.verses[s.verse];
    if (!answer) throw new Error(`answers.json 에 '${s.verse}' 본문이 없습니다.`);
    const audio = new Uint8Array(await readFile(path.join(dir, s.file)));
    const mimeType = MIME[path.extname(s.file).toLowerCase()] ?? "application/octet-stream";

    for (const p of providers) {
      const sum = summary.get(p.name)!;
      const t0 = Date.now();
      try {
        const { text } = await p.transcribe({ audio, mimeType, language: "ko", hints: STT_HINT_WORDS });
        const ms = Date.now() - t0;
        sum.ms.push(ms);
        const g = gradeRecitation({ answer, transcript: text, threshold });
        const ok = (g.passed ? "pass" : "fail") === s.expect;
        if (ok) sum.right++;
        else if (g.passed) sum.falsePass++;
        else sum.falseFail++;
        console.log(`${ok ? "✔" : "✘"} [${p.name}] ${s.file} 기대=${s.expect} 결과=${g.passed ? "pass" : "fail"} ${(g.score * 100).toFixed(1)}% ${ms}ms\n    인식: ${text}`);
      } catch (e) {
        sum.errors++;
        console.log(`! [${p.name}] ${s.file} 오류: ${(e as Error).message}`);
      }
    }
  }

  console.log("\n=== 요약 ===");
  for (const [name, s] of summary) {
    const sorted = [...s.ms].sort((a, b) => a - b);
    const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
    console.log(`${name}: 맞음 ${s.right}/${answers.samples.length}, 잘못 통과 ${s.falsePass}, 잘못 불통과 ${s.falseFail}, 오류 ${s.errors}, 응답 중앙값 ${median}ms`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
