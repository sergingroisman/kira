//! O juiz determinístico da R0b.
//!
//! Regra (a invariante do Caso em código): extrair do texto do item as âncoras de
//! evidência — padrões `caminho/arquivo.ext` e `caminho:linha` — e emitir um finding
//! por âncora. O caso só nasce com evidência porque o bin só sabe reportar evidência.
//! O LLM (futuro) só interpreta o que o juiz já apontou: evidência antes de delegar.
//!
//! NOTA DE CONTRATO (pedido do dono em 22/12): os campos `item.fields.System.*` chegam
//! com shape ADO, mas este bin os trata como STRING GENÉRICA — zero dependência de ADO
//! aqui. O shape é do REQUEST (contrato v3), não do ADO; quem conhece ADO é o server.
//! Próximo dev: não "melhore" esses campos para tipos ADO — quebraria a fronteira.
//!
//! AGENTS §Lei 2: findings SEM timestamp e SEM nada de máquina — o golden test
//! (tests/golden.rs) prova byte a byte.

// TODO(OWNER): tipos do contrato (serde) — decisões do dono, 22/12 (2ª rodada):
//
// pub struct Request { generation: u64, item: Item }
// pub struct Item { id: i32, fields: serde_json::Value }   ← DECIDIDO: genérico.
//   O bin não conhece ADO; tipar os fields seria vazar dependência (Lei nº 6,
//   escada mais simples). O shape ADO é problema do server, não do bin.
//
// TODO(OWNER): erros tagados — todo erro com remediation acionável (persona §3)
//
// pub enum TriageError { ... }
//   sugestão de variantes (ajuste ao seu gosto, é seu DNA):
//   RequestMissing(path)     — arquivo de entrada não existe
//   RequestMalformed(campo, motivo) — JSON inválido ou campo obrigatório ausente
//   ReportUnwritable(path, motivo)  — disco/permissão
//   cada variante => fn remediation(&self) -> String  (o campo remediation do report)
//
// TODO(OWNER): a regra do juiz — decisões do dono aplicadas:
//
// GRAMÁTICA DA ÂNCORA (contrato do golden; Description do fixture request-900101):
//   âncora = caminho_com_barras [ ":" digitos ]
//   Algoritmo stdlib (sem regex crate — decisão do dono):
//     1. split do texto em whitespace (campos de texto do item)
//     2. aparar pontuação das PONTAS do token: `.,;()<>"'` — o `:` INTERNO
//        sobrevive (é o separador de linha); `:` na ponta direita = sem linha
//     3. descartar token que não contém '/' (filtra "diagnostico:" e HTML)
//        e token que começa com '<' (tags sobrevivem ao trim de pontas — filtrar antes)
//     4. split_once(':'):
//        - esquerda tem '/' E direita parseia como u32  → âncora COM linha
//        - sem ':' OU direita não é dígito              → âncora SEM linha,
//          desde que o ÚLTIMO segmento da esquerda contenha '.' (a extensão
//          — filtra "</div>", que tem '/' mas não '.')
//     5. dedupe: mesma (path, line) = 1 finding (decida: recomendo dedupe; registre)
//     6. ordenar por (path, line) — Lei nº 2 (a ordem de extração NÃO é a ordem final)
//   Limitação registrada (comente no código): âncora exige '/' — "Cargo.toml" solto
//   na raiz não ancora na R0b1; âncora relativa ao repo é futuro.
//
// DECISÃO DO DONO (22/12, 3ª rodada — brainstorm REA incorporado):
//
//   7. NORMALIZAÇÃO mínima (fase 1, sem heurística): request.json ganha campo
//      OPCIONAL `repo_root` (o server preenche a partir da F1); ausente =>
//      fallback cwd. Normalizar: absoluto => strip_prefix(repo_root);
//      relativo => trim "./" + separador '\' vira '/'. Heurística multi-stack
//      (.git/Cargo.toml/package.json/...) é R0b1.1 — NUNCA LLM (filesystem, Lei nº 5).
//   8. VALIDAÇÃO DE EXISTÊNCIA: cada âncora vira fs::metadata(relativo a
//      repo_root) => finding.exists (bool). Evidência fantasma não engana
//      o LLM nem o dev. summary ganha found/not_found.
//   — Nota de determinismo: `exists` depende do ESTADO DO REPO, que é parte
//     da entrada avaliada (não é relógio nem aleatoriedade). Por isso o
//     golden roda contra o repo-fake controlado em tests/fixtures/repo/ —
//     duas rodadas contra o MESMO estado => byte a byte. Proposta de ajuste
//     de palavra na Lei nº 2 do AGENTS (com o dono).
//
// pub fn run(request_path: &Path, report_path: &Path) -> Result<Summary, TriageError>
//   1. ler request.json (serde) — malformado => TriageError com remediation
//   2. extrair âncoras de evidência SEM regex crate (DECIDIDO: stdlib primeiro —
//      split_once(":") para path:linha; se aparecer regex real, migra com ADR)
//   3. emitir findings — SEM timestamp, ordenados por (path, line) (DECIDIDO —
//      determinismo byte a byte, Lei nº 2)
//   4. escrever report.json SEMPRE (ok ou error) via report.rs
//   5. stdout: log humano PT-BR (nunca contrato — cicatriz PR #136)
