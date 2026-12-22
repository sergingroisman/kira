# Prompt final para o Hermes — R0b1 completa

## Status: TODOS OS TESTES VERDES ✅

```
cargo test -p kira
test result: ok. 11 passed; 0 failed
  - 8 unitários (triage.rs + report.rs)
  - 3 integração/golden (golden.rs)
```

## O que foi implementado

| Arquivo | O que faz |
|---|---|
| `bin/Cargo.toml` | Workspace member com clap 4.5.23, serde 1.0.216, serde_json 1.0.133 |
| `bin/src/main.rs` | CLI com clap, subcomando `triage --request --report`, exit codes (0 ok, 2 erro), report de erro sempre gravado |
| `bin/src/triage.rs` | Juiz determinístico: extrai âncoras `path:line`, normaliza caminhos, valida existência, ordena por (path, line) |
| `bin/src/report.rs` | Tipos do contrato (Report, Finding, Summary, Status), gravação atômica (tmp + rename) |
| `bin/tests/golden.rs` | 3 testes E2E: determinismo byte-a-byte, evidência fantasma (exists:false), erro com remediation |

## Melhorias pendentes (pós-R0b1)

### 1. Nomenclatura PT/EN misturada
**Problema:** variáveis, structs e mensagens misturam português e inglês.
**Padrão do AGENTS:** identificadores EN, comentários PT-BR.

Exemplos no código atual:
- `ancora_brutas` → deveria ser `raw_anchors`
- `vistos` → `seen`
- `extrair_ancoras` → `extract_anchors`
- `normalizar_path` → `normalize_path`
- `dedupe` → já está EN ✅
- Mensagens de log em PT ✅ (correto)
- Comentários em PT ✅ (correto)

### 2. Warnings do clippy (4)
```
warning: unused import `HashSet` (triage.rs:16)
warning: field `id` is never read (triage.rs:34) — Item.id
warning: use `std::io::Error::other` (report.rs:56)
warning: unused import `Status` (triage.rs:19) — já corrigido
```

### 3. Log de stdout
Atual: `"kira: triage concluído — X findings, Y encontrados, Z não encontrados"`
Sugestão: manter em PT (é log humano, não contrato) ✅

## Próximos passos

1. **Revisar o diff** dos 5 arquivos (vou mandar em seguida)
2. **Auditoria severa** (checklist: segredo, determinismo, contrato, LLM-last, testes herméticos, nomenclatura)
3. **Commit** com mensagem atômica (≤100 palavras)
4. **R0b2** = F0 (servidor Bun/Hono + web estática + spike `bun --compile`)

## Decision log desta sessão

| Decisão | Por quê |
|---|---|
| Validação de existência (`exists: bool`) | Evidência fantasma não engana o LLM |
| `repo_root` opcional no request | Fase 1, sem heurística multi-stack |
| Normalização mínima | Absoluto → strip_prefix; relativo → trim "./" + \→/ |
| Repo-fake controlado | Determinismo: mesmo estado do disco = mesmo report |
| Gramática sem regex crate | Lei nº 6 (stdlib primeiro) |
| Dedupe por (path, line) | Mesma âncora 2x = 1 finding |
| Ordenação por (path, line) | Lei nº 2 (determinismo) |
| Gravação atômica (tmp + rename) | Contrato do Muse: report SEMPRE existe |

---

**Aguardando tua auditoria. Mando o diff quando confirmar.**
