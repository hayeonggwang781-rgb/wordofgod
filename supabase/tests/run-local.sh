#!/usr/bin/env bash
# 로컬 Postgres 16에 마이그레이션을 올리고 SQL 테스트를 돌린다.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
PGBIN=/usr/lib/postgresql/16/bin
DATA="${PGDATA_DIR:-/var/tmp/amsong-pg}"
PORT="${PGPORT:-54329}"
export PGHOST=/tmp PGPORT="$PORT" PGUSER=postgres

if [ ! -d "$DATA" ]; then
  mkdir -p "$DATA" && chown postgres "$DATA" 2>/dev/null || true
  su postgres -c "$PGBIN/initdb -D $DATA -U postgres -A trust" >/dev/null
fi
su postgres -c "$PGBIN/pg_ctl -D $DATA -o '-p $PORT -k /tmp' -l $DATA/log status" >/dev/null 2>&1 \
  || su postgres -c "$PGBIN/pg_ctl -D $DATA -o '-p $PORT -k /tmp' -l $DATA/log -w start" >/dev/null

psql -q -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists amsong_test" -c "create database amsong_test"
psql -q -v ON_ERROR_STOP=1 -d amsong_test -f "$HERE/supabase_stub.sql"
for f in "$ROOT"/migrations/*.sql; do
  echo "== migration: $(basename "$f")"
  psql -q -v ON_ERROR_STOP=1 -d amsong_test -f "$f"
done
for t in "$HERE"/test_*.sql; do
  echo "== test: $(basename "$t")"
  psql -q -v ON_ERROR_STOP=1 -d amsong_test -f "$t"
done
echo "ALL SQL TESTS PASSED"
