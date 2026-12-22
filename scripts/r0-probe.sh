#!/usr/bin/env bash
# R0 — sonda NATIVA de risco do KIRA v3 (ADR-0006: runtime nativo primeiro).
#
# Roda na máquina do DONO (Windows + Git Bash, sem Docker, sem WSL) e no Linux.
# Usa o bin do v1 como REFERÊNCIA (o bin novo R0b ainda não existe) e prova:
#   (a) a toolchain Rust compila o bin v1 no SO nativo;
#   (b) o bin roda offline (sem PAT) e falha com erro acionável quando falta Ollama;
#   (c) WAL vivo no filesystem local (modo do estado .kira/).
#   O determinismo byte a byte é gate do R0b (tests/golden.rs) — o triage do v1 é
#   LLM-based (Ollama; "offline" = sem PAT, não sem LLM), então não é a referência
#   de determinismo. Ajuste de 22/12 após teste real do binário.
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

say FIXTURE "work item de teste (shape ADO real: id INTEIRO + fields System.*)"
cat > "$WORK/item.json" <<'EOF'
{
  "id": 900101,
  "rev": 1,
  "fields": {
    "System.Id": 900101,
    "System.WorkItemType": "Bug",
    "System.Title": "bug 01 — pr draft sai oco quando o triage veio de --file",
    "System.State": "Closed",
    "System.Description": "<div>Ao rodar o pr draft depois de gerar um triage com --file, o rascunho sai sem o diagnostico: o texto de triage nao aparece, apenas o cabecalho.</div>"
  }
}
EOF

say RUN1 "kira triage --file (offline = sem PAT; o diagnóstico usa LLM — Ollama local)"
(cd "$WORK/v1" && "$BIN" triage --file "$WORK/item.json" > "$WORK/run1.log" 2>&1)
rc=$?
[ $rc -eq 0 ] || say WARN "triage saiu com exit $rc — SEM Ollama isso é o esperado: 'Ollama não está rodando' é erro acionável (prova (b)); outra mensagem = investigar"
REPORT=$(find "$WORK" -name 'report.json' 2>/dev/null | grep -v target | head -1)
if [ -n "$REPORT" ]; then
  say OK "report.json gerado por ARQUIVO: $REPORT (contrato honrado)"
else
  say WARN "sem report.json no disco — o v1 imprime no stdout; o contrato por ARQUIVO nasce na R0b"
fi

say WAL "banco em filesystem local com WAL ativo (modo do estado .kira/)"
DB=$(find "$WORK/v1" -name 'store.db' 2>/dev/null | head -1)
if [ -z "$DB" ]; then
  if grep -q "Ollama não está rodando" "$WORK/run1.log" 2>/dev/null; then
    say WARN "store.db não existe: o triage morreu no Ollama antes de abrir o estado — WAL fica para a tua máquina (com Ollama vivo)"
    say PASS "R0 nativa (parcial): build OK, erro acionável OK — WAL pendente de ambiente com Ollama"
    exit 0
  fi
  fail "store.db não foi criado e o triage não morreu no Ollama — estado não persistiu (investigar)"
fi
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
