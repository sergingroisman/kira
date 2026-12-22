//! Gate M1 (AGENTS §Lei 2): mesma entrada → mesmo report byte a byte.
//! E2E com binário real (persona §3): roda o kira compilado como subprocess,
//! contra o fixture — sem rede, sem relógio de parede, SEM keyring (hermético).

use std::process::Command;

// TODO(OWNER): o teste
//
// #[test]
// fn report_e_byte_a_byte_deterministico() {
//     1. cargo bin path: env!("CARGO_BIN_EXE_kira")  ← o cargo entrega o binário compilado
//     2. roda: kira triage --request tests/fixtures/request-900101.json --report <tmp>
//     3. roda DE NOJO para <tmp2>
//     4. compara os dois reports byte a byte (fs::read + assert_eq)
//        — e/ou compare contra fixtures/expected-report-900101.json quando você
//          decidir o shape final do report
// }
//
// TODO(OWNER): segundo teste — o caminho de erro
//   request malformado => exit 2 + report.json com status:"error" + remediation Some
//   (o report SEMPRE existe — contrato do Muse)
