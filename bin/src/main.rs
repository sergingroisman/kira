//! KIRA v3 — binário do produto (ADR-0001: o binário carrega o nome do produto).
//! Escopo R0b1: SÓ o subcomando `triage` existe. Zero LLM, zero rede, zero ADO.
//!
//! Por que binário separado (lição REA — Claude cli-spawn-host / Muse sandbox.exe):
//! código de risco roda fora do processo de UI, com contrato por arquivos.

use clap::{Parser, Subcommand};
use std::path::PathBuf;
use std::process::ExitCode;

use crate::report::Report;
use crate::triage::{run, TriageError};

mod report;
mod triage;

#[derive(Parser)]
#[command(
    name = "kira",
    version,
    about = "O patinho de borracha vivo — sustentação com evidência arquivo:linha"
)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Juiz determinístico: extrai evidência do work item e escreve o report.json
    Triage {
        /// request.json de entrada (contrato v3, gerado pelo server) — OBRIGATÓRIA
        /// (alias "file": compat com o critério original da spec)
        #[arg(long, alias = "file")]
        request: PathBuf,

        /// report.json de saída — OBRIGATÓRIA. Contrato do Muse: o report SEMPRE
        /// é gravado, mesmo em erro (status:"error" + remediation).
        #[arg(long)]
        report: PathBuf,
    },
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    match cli.command {
        Commands::Triage { request, report } => match run(&request, &report) {
            Ok(s) => {
                println!(
                    "kira: triage concluído — {} findings, {} encontrados, {} não encontrados",
                    s.findings, s.found, s.not_found
                );
                ExitCode::SUCCESS
            }
            Err(e) => {
                // Contrato do Muse: o report SEMPRE existe — tenta gravar erro também.
                eprintln!("kira: {}", e);
                eprintln!("kira: {}", e.remediation());
                // Tenta extrair generation do request; se falhar, usa 0 — o report
                // de erro carrega a geração que deu problema (rastreável no server).
                let generation = std::fs::read_to_string(&request)
                    .ok()
                    .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
                    .and_then(|v| v.get("generation").and_then(|g| g.as_u64()))
                    .unwrap_or(0);
                let report_err = Report::error(generation, e.remediation());
                if let Err(e2) = crate::report::write(&report, &report_err) {
                    eprintln!("kira: falha ao gravar report de erro: {}", e2);
                }
                ExitCode::from(2)
            }
        },
    }
}
