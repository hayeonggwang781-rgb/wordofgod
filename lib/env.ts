import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`환경 변수 ${name} 이(가) 설정되지 않았습니다.`);
  }
  return value;
}

export const serverEnv = {
  get supabaseUrl() {
    return required("SUPABASE_URL");
  },
  get supabasePublishableKey() {
    return required("SUPABASE_PUBLISHABLE_KEY");
  },
  get supabaseSecretKey() {
    return required("SUPABASE_SECRET_KEY");
  },
  get kidSessionSecret() {
    const v = required("KID_SESSION_SECRET");
    if (v.length < 32) throw new Error("KID_SESSION_SECRET 은 32자 이상이어야 합니다.");
    return v;
  },
  get cronSecret() {
    return required("CRON_SECRET");
  },
  get sttProvider() {
    return process.env.STT_PROVIDER ?? "mock";
  },
};
