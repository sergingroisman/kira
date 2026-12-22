//! KIRA — Knowledge-Informed Remediation Agent.
//!
//! Library behind the `kira` binary: read-only access to Azure DevOps work
//! items. All use of the generated `azure_devops_rust_api` crate is isolated
//! in [`ado`].

pub mod ado;
pub mod approvals;
pub mod audit;
pub mod binresolve;
pub mod board;
pub mod capabilities;
pub mod config;
pub mod context;
pub mod credentials;
pub mod daemon;
pub mod doctor;

pub mod embeddings;
pub mod endpoint;
pub mod error;
pub mod eval;
pub mod forecast;
pub mod format;
pub mod guard;
pub mod html;
pub mod hwprofile;
pub mod ingest;
pub mod knowledge;
pub mod llm;
pub mod r#loop;
pub mod model;
pub mod post;
pub mod prdraft;
pub mod provider_health;
pub mod publish;
pub mod rea;
pub mod redact;
pub mod scan;
pub mod scheduler;
pub mod setup;
pub mod shellline;
pub mod skills;
pub mod stack;
pub mod store;
pub mod term;
pub mod triage;
pub mod trust;
pub mod tui;
pub mod wiki;
pub mod work_item;
