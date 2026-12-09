// Postgres 오류를 선생님이 이해할 수 있는 말로 바꾼다.
type PgError = { code?: string; message?: string } | null | undefined;

export function friendlyDbError(error: PgError, fallback = "저장하지 못했습니다. 잠시 뒤 다시 해 주세요."): string {
  switch (error?.code) {
    case "23505":
      return "이미 같은 내용이 있습니다. (예: 같은 반에 같은 이름)";
    case "23503":
      return "다른 기록이 연결되어 있어 지울 수 없습니다.";
    case "23514":
      return "입력한 값이 허용 범위를 벗어났습니다.";
    case "42501":
      return "권한이 없습니다. 다시 로그인해 주세요.";
    default:
      return fallback;
  }
}
