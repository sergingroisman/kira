//! Gate M1 (AGENTS §Lei 2): mesma entrada → mesmo report byte a byte.
//! E2E com binário real (persona §3): roda o kira compilado como subprocess,
//! contra o fixture — sem rede, sem relógio de parede, SEM keyring (hermético).

use std::process::Command;

// TODO(OWNER): o teste
//
// #[test]
// fn report_e_byte_a_byte_deterministico() {
//     1. cargo bin path: env!("CARGO_BIN_EXE_kira")  ← o cargo entrega o binário compilado
//     2. MATERIALIZA o request num tmp com repo_root = bin/tests/fixtures/repo/
//        (o fixture estático é template — repo_root é caminho de máquina, o teste
//        preenche; assim o expected estático fica estável)
//     3. roda: kira triage --request <tmp>/request.json --report <tmp>/report.json
//     4. roda DE NOVO para <tmp2>
//     5. compara os dois reports byte a byte (determinismo)
//        E compara contra fixtures/expected-report-900101.json (contrato congelado —
//        exists:true porque o repo-fake TEM os 3 arquivos)
// }
//
// #[test]
// fn evidencia_fantasma_vira_not_found() {
//     fixture bogus (ver tests/fixtures/repo/LEIA-ME.md): âncora que não existe
//     no repo-fake => exists:false · summary found:0 · not_found:1
//     (a evidência fantasma não engana nem o LLM nem o dev)
// }
//
// TODO(OWNER): segundo teste — o caminho de erro
//   request malformado => exit 2 + report.json com status:"error" + remediation Some
//   (o report SEMPRE existe — contrato do Muse)
