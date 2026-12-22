//! KIRA v3 — binário do produto (ADR-0001: o bin carrega o nome do produto).
//! Escopo R0b: SÓ o subcomando `triage` existe. Zero LLM, zero rede, zero ADO.
//!
//! Por que binário separado (lição REA — Claude cli-spawn-host / Muse sandbox.exe):
//! código de risco roda fora do processo de UI, com contrato por arquivos.

use clap::{Parser, Subcommand};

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
        request: std::path::PathBuf,

        /// report.json de saída — OBRIGATÓRIA. Contrato do Muse: o report SEMPRE
        /// é gravado, mesmo em erro (status:"error" + remediation).
        #[arg(long)]
        report: std::path::PathBuf,
    },
}

fn main() {
    let cli = Cli::parse();
    match cli.command {
        Commands::Triage { request, report } => {
            // TODO(OWNER): wire triage::run(&request, &report) + exit codes:
            //   0 = ok · 2 = erro de contrato (sempre com report.json gravado).
            // AGENTS §Código 3: zero panic/unwrap em runtime.
            todo!("OWNER: wire triage::run + exit codes")
        }
    }
}
