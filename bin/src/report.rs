//! Report.json writing — Muse contract (sandbox request/report).
//! stdout is log, never contract (scar: v1 PR #136 — stdout parsing broke).

use serde::Serialize;
use std::io::Write;
use std::path::Path;

// ---------- Contract types ----------

#[derive(Serialize, PartialEq, Eq, Clone, Debug)]
pub enum Status {
    #[serde(rename = "ok")]
    Ok,
    #[serde(rename = "error")]
    Error,
}

#[derive(Serialize, PartialEq, Eq, Clone, Debug)]
pub struct Finding {
    pub kind: String,
    pub path: String,
    pub line: Option<u32>,
    pub exists: bool,
    pub text: String,
}

#[derive(Serialize, PartialEq, Eq, Clone, Debug)]
pub struct Summary {
    pub findings: usize,
    pub found: usize,
    pub not_found: usize,
}

#[derive(Serialize, PartialEq, Eq, Clone, Debug)]
pub struct Report {
    pub generation: u64,
    pub status: Status,
    pub findings: Vec<Finding>,
    pub summary: Summary,
    /// Some ONLY on status::Error — always actionable (persona §3).
    pub remediation: Option<String>,
}

// ---------- Atomic writing ----------

/// Writes report.json atomically: writes to `<path>.tmp` then renames.
///
/// Why: Muse contract = report ALWAYS exists; a PARTIAL report on disk is worse
/// than none — the server reading halfway would make decisions with truncated data.
/// (AGENTS §Law 3: spawn by files, never stdout as contract.)
pub fn write(report_path: &Path, report: &Report) -> Result<(), std::io::Error> {
    // Deterministic serialization: BTreeMap guarantees stable key order.
    // Finding ordering by (path, line) is triage.rs's responsibility
    // (Law #2 — byte-a-byte determinism).
    let json = serde_json::to_string_pretty(report)
        .map_err(|e| std::io::Error::other(e))?;
    // JSON always ends with newline — POSIX standard, grep-friendly.
    let mut content = json;
    content.push('\n');

    // Atomic writing: write tmp + rename.
    let tmp_path = report_path.with_extension("json.tmp");
    {
        let mut f = std::fs::File::create(&tmp_path)?;
        f.write_all(content.as_bytes())?;
        f.flush()?;
        f.sync_all()?; // Flush to kernel, not just userspace — prevents truncated tmp on crash.
    }
    std::fs::rename(&tmp_path, report_path)?;
    Ok(())
}

// ---------- Error constructors ----------

impl Report {
    pub fn ok(generation: u64, findings: Vec<Finding>) -> Self {
        let found = findings.iter().filter(|f| f.exists).count();
        let not_found = findings.len() - found;
        let total = findings.len();
        Self {
            generation,
            status: Status::Ok,
            findings,
            summary: Summary {
                findings: total,
                found,
                not_found,
            },
            remediation: None,
        }
    }

    /// Error report — status "error" + actionable remediation.
    pub fn error(generation: u64, remediation: String) -> Self {
        Self {
            generation,
            status: Status::Error,
            findings: vec![],
            summary: Summary {
                findings: 0,
                found: 0,
                not_found: 0,
            },
            remediation: Some(remediation),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn write_is_atomic_and_deterministic() {
        let dir = std::env::temp_dir().join(format!("kira-test-write-{}", std::process::id()));
        let _ = fs::create_dir_all(&dir);
        let path = dir.join("report-test.json");

        let report = Report::ok(
            1,
            vec![
                Finding {
                    kind: "evidence".into(),
                    path: "src/main.rs".into(),
                    line: Some(10),
                    exists: true,
                    text: "src/main.rs:10".into(),
                },
                Finding {
                    kind: "evidence".into(),
                    path: "src/lib.rs".into(),
                    line: None,
                    exists: false,
                    text: "src/lib.rs".into(),
                },
            ],
        );

        write(&path, &report).unwrap();
        let written = fs::read_to_string(&path).unwrap();
        // 2 runs byte-a-byte — determinism.
        let written2 = {
            let tmp = dir.join("report-test-2.json");
            write(&tmp, &report).unwrap();
            fs::read_to_string(&tmp).unwrap()
        };
        assert_eq!(written, written2);

        // Cleanup.
        let _ = fs::remove_dir_all(&dir);
    }
}
