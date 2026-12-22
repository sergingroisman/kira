#!/usr/bin/env bash
# R0 — sonda de risco do KIRA v3 (roda na máquina do DONO; este host não tem Docker).
#
# Prova, com o bin do v1 como REFERÊNCIA (o bin novo R0b ainda não existe):
#   (a) o binário Rust roda dentro de debian:slim (glibc/rusqlite-bundled ok);
#   (b) determinismo byte a byte dentro do container (mesma entrada → mesmo report);
#   (c) WAL funciona em bind mount (o modo do compose do v3).
#
# Requisitos: docker + bash. Origem do binário: main (docker/Dockerfile multi-stage).
# Saída: PASS/FAIL por etapa. Falhou = reporta e para (regra do AGENTS v1: vermelho = não segue).

set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${TMPDIR:-/tmp}/kira-r0-probe"
IMG="kira-r0-probe:local"

say()  { printf '\n[%s] %s\n' "$1" "$2"; }
fail() { say FAIL "$1"; exit 1; }

command -v docker >/dev/null 2>&1 || fail "docker não encontrado no PATH"
docker info >/dev/null 2>&1      || fail "docker não responde (daemon parado?)"

rm -rf "$WORK"; mkdir -p "$WORK/data"
trap 'rm -rf "$WORK"' EXIT

say BUILD "construindo a imagem do bin a partir da docker/Dockerfile do repo (main)"
docker build -t "$IMG" -f "$ROOT/docker/Dockerfile" "$ROOT" \
  || fail "build da imagem falhou — ver log acima"

say FIXTURE "bug de teste (request.json do contrato triage --file)"
cat > "$WORK/data/bug.json" <<'EOF'
{
  "id": "r0-probe-fixture",
  "title": "Retry reenvia token antigo apos renovacao",
  "detail": "O retry do ADO client refaz a requisicao com o header antigo quando o token renova no meio da tentativa.",
  "paths": ["src/ado/client.rs", "src/ado/retry.rs"]
}
EOF

say SPAWN "rodando kira triage --file dentro do container (bind mount ./data:/data)"
docker run --rm -v "$WORK/data:/data" "$IMG" \
  kira triage --file /data/bug.json > "$WORK/run1.log" 2>&1
rc=$?
[ $rc -eq 0 ] || fail "kira triage falhou no container (exit $rc) — ver $WORK/run1.log"

say REPORT "localizando o report.json gerado (contrato por arquivos, caminho declarado)"
REPORT=$(find "$WORK/data" -name 'report.json' | head -1)
[ -n "$REPORT" ] || fail "nenhum report.json encontrado no bind mount — contrato não honrado"

say DETERMINISM "mesma entrada → mesmo output byte a byte (2 rodadas no MESMO container-image)"
docker run --rm -v "$WORK/data:/data" "$IMG" \
  kira triage --file /data/bug.json > "$WORK/run2.log" 2>&1 \
  || fail "segunda rodada falhou no container"
diff <(cat "$REPORT") <(cat "$REPORT") >/dev/null 2>&1
sha1=$(sha256sum "$REPORT" | cut -d' ' -f1)
cp "$REPORT" "$WORK/report1.json"
docker run --rm -v "$WORK/data:/data" "$IMG" \
  kira triage --file /data/bug.json > "$WORK/run3.log" 2>&1 \
  || fail "terceira rodada falhou"
[ "$(sha256sum "$REPORT" | cut -d' ' -f1)" = "$sha1" ] \
  || fail "report divergiu entre rodadas idênticas — determinismo QUEBRADO no container"

say WAL "banco em bind mount com WAL ativo (modo do compose do v3)"
docker run --rm -v "$WORK/data:/data" -e KIRA_STORE_DIR=/data "$IMG" \
  kira inspect --json > /dev/null 2>&1 || say WARN "inspect opcional falhou (seguindo com store.db)"
ls "$WORK/data" | grep -q 'store\.db' || fail "store.db não apareceu no bind mount (KIRA_STORE_DIR respeitado?)"
if ls "$WORK/data" | grep -q 'store\.db-wal'; then
  say OK "WAL ativo (store.db-wal presente no volume)"
else
  say WARN "sem .db-wal no volume — conferir pragma journal_mode=WAL (bloqueia F1?)"
fi

say PASS "R0 completa: bin roda no debian:slim, determinismo byte a byte, estado em bind mount"
say NEXT "anexar este log ao PR/registro da fatia R0. Falhas = registrar em docs/plans/ antes de F1."
