// MediaPipe 실행 파일(wasm)을 public/ 으로 복사한다. 외부 CDN 을 쓰지 않고 우리 사이트에서 직접 제공하기 위해서.
import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const dest = join(root, "public", "mediapipe", "wasm");
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log("mediapipe wasm copied →", dest);
