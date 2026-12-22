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
// pub fn run(request_path: &Path, report_path: &Path) -> Result<Summary, TriageError>
//   1. ler request.json (serde) — malformado => TriageError com remediation
//   2. extrair âncoras de evidência SEM regex crate (DECIDIDO: stdlib primeiro —
//      split_once(":") para path:linha; se aparecer regex real, migra com ADR)
//   3. emitir findings — SEM timestamp, ordenados por (path, line) (DECIDIDO —
//      determinismo byte a byte, Lei nº 2)
//   4. escrever report.json SEMPRE (ok ou error) via report.rs
//   5. stdout: log humano PT-BR (nunca contrato — cicatriz PR #136)
