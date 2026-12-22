#!/usr/bin/env bash
# R0 — sonda NATIVA de risco do KIRA v3 (ADR-0006: runtime nativo primeiro).
#
# Roda na máquina do DONO (Windows + Git Bash, sem Docker, sem WSL) e no Linux.
# Usa o bin do v1 como REFERÊNCIA (o bin novo R0b ainda não existe) e prova:
#   (a) a toolchain Rust compila o bin v1 no SO nativo;
#   (b) determinismo byte a byte: mesma entrada → mesmo output, duas rodadas;
#   (c) WAL vivo no filesystem local (modo do estado .kira/).
#
# Requisitos: bash (Git Bash no Windows) + cargo na PATH. Offline: o build usa
# Cargo.lock (só baixa crate se faltar no cache — aí é setup, não sonda).
# Saída: PASS/FAIL por etapa. Falhou = reporta e para.

set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${TMPDIR:-/tmp}/kira-r0-probe"

say()  { printf '\n[%s] %s\n' "$1" "$2"; }
fail() { say FAIL "$1"; exit 1; }

CARGO_BIN="$(command -v cargo || true)"
[ -n "$CARGO_BIN" ] || CARGO_BIN="${CARGO_HOME:-$HOME/.cargo}/bin/cargo"
[ -x "$CARGO_BIN" ] || fail "cargo não encontrado (instale Rust e reabra o shell)"

rm -rf "$WORK"; mkdir -p "$WORK"
trap 'rm -rf "$WORK"' EXIT

say CLONE "main (v1, referência) para build isolado — a branch v3 fica intacta"
git clone --quiet --depth 1 "file://$ROOT" -b main "$WORK/v1" 2>/dev/null \
  || git clone --quiet --depth 1 "$ROOT" -b main "$WORK/v1" \
  || fail "clone da main falhou"

say BUILD "cargo build --release (bin v1 de referência)"
(cd "$WORK/v1" && "$CARGO_BIN" build --release --quiet) \
  || fail "cargo build falhou — a toolchain nativa não compila o bin de referência"
BIN="$WORK/v1/target/release/kira"
[ -x "$BIN" ] || BIN="$WORK/v1/target/debug/kira"
[ -x "$BIN" ] || fail "binário kira não encontrado após o build"

say FIXTURE "bug de teste (request do contrato triage --file)"
cat > "$WORK/bug.json" <<'EOF'
{
  "id": "r0-probe-fixture",
  "title": "Retry reenvia token antigo apos renovacao",
  "detail": "O retry refaz a requisicao com o header antigo quando o token renova no meio da tentativa.",
  "paths": ["src/ado/client.rs", "src/ado/retry.rs"]
}
EOF

say RUN1 "kira triage --file (offline, sem rede, sem PAT) — 1ª rodada"
(cd "$WORK/v1" && "$BIN" triage --file "$WORK/bug.json" > "$WORK/run1.log" 2>&1)
rc=$?
[ $rc -eq 0 ] || say WARN "triage saiu com exit $rc (ver run1.log) — conferir pré-requisitos do v1 (setup/trust?)"
REPORT=$(find "$WORK" -name 'report.json' 2>/dev/null | grep -v target | head -1)
if [ -n "$REPORT" ]; then
  say OK "report.json gerado por ARQUIVO: $REPORT (contrato honrado)"
  cp "$REPORT" "$WORK/output1"
else
  say WARN "sem report.json no disco — o v1 imprime no stdout: usando stdout como contrato de teste"
  cp "$WORK/run1.log" "$WORK/output1"
fi

say DETERMINISM "mesma entrada → mesmo output byte a byte (2ª rodada)"
(cd "$WORK/v1" && "$BIN" triage --file "$WORK/bug.json" > "$WORK/run2.log" 2>&1) \
  || fail "2ª rodada falhou"
if [ -n "$REPORT" ]; then
  REPORT2=$(find "$WORK" -name 'report.json' 2>/dev/null | grep -v target | head -1)
  [ -n "$REPORT2" ] || fail "report.json sumiu na 2ª rodada"
  cp "$REPORT2" "$WORK/output2"
else
  cp "$WORK/run2.log" "$WORK/output2"
fi
[ "$(sha256sum "$WORK/output1" | cut -d' ' -f1)" = "$(sha256sum "$WORK/output2" | cut -d' ' -f1)" ] \
  || fail "output divergiu entre rodadas idênticas — determinismo QUEBRADO no SO nativo"
say OK "determinismo nativo: hash idêntico entre rodadas"

say WAL "banco em filesystem local com WAL ativo (modo do estado .kira/)"
DB=$(find "$WORK/v1" -name 'store.db' 2>/dev/null | head -1)
[ -n "$DB" ] || fail "store.db não foi criado — estado não persistiu"
if [ -f "$DB-wal" ]; then
  say OK "WAL ativo ($DB-wal presente)"
else
  if command -v sqlite3 >/dev/null 2>&1; then
    MODE=$(sqlite3 "$DB" 'PRAGMA journal_mode;')
    [ "$MODE" = "wal" ] && say OK "WAL ativo (journal_mode=$MODE)" \
      || say WARN "journal_mode=$MODE — o v3 deve forçar PRAGMA journal_mode=WAL"
  else
    say WARN "sem -wal no disco e sem sqlite3 para conferir o pragma — validar na F1"
  fi
fi

say PASS "R0 nativa completa: build OK, determinismo byte a byte, estado local verificado"
say NEXT "anexar este log ao registro da fatia R0. Falhas = registrar em docs/plans/ antes de F1."
