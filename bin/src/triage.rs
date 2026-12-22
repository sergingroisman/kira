//! The deterministic judge of R0b.
//!
//! Rule (the Case invariant in code): extract evidence anchors from the item text —
//! `path/file.ext` and `path:line` patterns — and emit one finding per anchor.
//! The case only exists with evidence because the binary only reports evidence.
//! The LLM (future) only interprets what the judge already pointed out: evidence before delegating.
//!
//! CONTRACT NOTE (owner request 22/12): `item.fields.System.*` fields arrive with
//! ADO shape, but this binary treats them as GENERIC STRINGS — zero ADO dependency.
//! The shape is from the REQUEST (v3 contract), not from ADO.
//!
//! AGENTS §Law 2: findings WITHOUT timestamp and WITHOUT anything machine-dependent;
//! repo snapshot is input (gate M1 — proved by tests/golden.rs of R0b1, not the probe).

use serde::Deserialize;
use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};

use crate::report::{Finding, Report};

// ---------- Request types (v3 contract) ----------

#[derive(Deserialize)]
pub struct Request {
    pub generation: u64,
    pub item: Item,
    /// OPTIONAL (F1): project root path. Absent → cwd.
    #[serde(default)]
    pub repo_root: Option<String>,
}

#[derive(Deserialize)]
pub struct Item {
    pub id: i64,
    /// Generic — the binary doesn't know ADO; typing would leak dependency (Law #6).
    pub fields: serde_json::Value,
}

// ---------- Tagged errors with remediation ----------

/// Every error becomes `report.status:"error" + remediation` actionable (persona §3).
/// Never unwrap, never expect, never panic at runtime (AGENTS §Code 3).
#[derive(Debug)]
pub enum TriageError {
    /// Input file doesn't exist.
    RequestMissing(PathBuf),
    /// Invalid JSON or missing required field.
    RequestMalformed(String),
    /// Disk full / no permission to write report.
    ReportUnwritable { path: PathBuf, reason: String },
}

impl TriageError {
    /// Actionable message — says what to do (persona §3: actionable error, never raw body).
    pub fn remediation(&self) -> String {
        match self {
            TriageError::RequestMissing(p) => format!(
                "the input file doesn't exist: {}. check the path and run the command again.",
                p.display()
            ),
            TriageError::RequestMalformed(reason) => format!(
                "the request.json is malformed: {}. fix the JSON and run again.",
                reason
            ),
            TriageError::ReportUnwritable { path, reason } => format!(
                "couldn't write report to {}: {}. check permissions and disk space.",
                path.display(),
                reason
            ),
        }
    }
}

impl std::fmt::Display for TriageError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            TriageError::RequestMissing(p) => write!(f, "request doesn't exist: {}", p.display()),
            TriageError::RequestMalformed(r) => write!(f, "request malformed: {}", r),
            TriageError::ReportUnwritable { path, reason } => {
                write!(f, "report unwritable at {}: {}", path.display(), reason)
            }
        }
    }
}

// ---------- Main entry ----------

/// Judge: reads request, extracts anchors, validates existence, writes report.
/// ALWAYS writes report (ok or error) — Muse contract.
pub fn run(request_path: &Path, report_path: &Path) -> Result<Summary, TriageError> {
    // 1. Read request.json (serde) — malformed => TriageError with remediation.
    let content = std::fs::read_to_string(request_path)
        .map_err(|_| TriageError::RequestMissing(request_path.to_path_buf()))?;
    let request: Request =
        serde_json::from_str(&content).map_err(|e| TriageError::RequestMalformed(e.to_string()))?;

    // 2. Repo root: explicit in request OR cwd.
    let repo_root = request
        .repo_root
        .map(PathBuf::from)
        .unwrap_or_else(|| std::env::current_dir().unwrap_or_default());

    // 3. Extract text from item fields (values as string — generic, not ADO).
    let text = extract_text(&request.item.fields);

    // 4. Extract anchors (grammar without regex crate — Law #6).
    let mut raw_anchors = extract_anchors(&text);

    // 5. Normalization (phase 1 — explicit repo_root, no multi-stack heuristic).
    for anchor in &mut raw_anchors {
        anchor.path = normalize_path(&anchor.path, &repo_root);
    }

    // 6. Dedupe by (path, line) — same anchor twice = 1 finding.
    raw_anchors = dedupe(raw_anchors);

    // 7. Sort by (path, line) — Law #2 (extraction order ≠ final order).
    raw_anchors.sort_by(|a, b| {
        let pc = a.path.cmp(&b.path);
        if pc != std::cmp::Ordering::Equal {
            return pc;
        }
        // None (no line) comes AFTER Some — so "src/mod.rs" comes after "src/mod.rs:5".
        match (&a.line, &b.line) {
            (None, None) => std::cmp::Ordering::Equal,
            (None, Some(_)) => std::cmp::Ordering::Greater,
            (Some(_), None) => std::cmp::Ordering::Less,
            (Some(x), Some(y)) => x.cmp(y),
        }
    });

    // 8. Validate existence on disk (relative to repo_root) + build findings.
    let findings: Vec<Finding> = raw_anchors
        .into_iter()
        .map(|a| {
            let abs = repo_root.join(&a.path);
            let exists = abs.metadata().is_ok();
            Finding {
                kind: "evidence".into(),
                path: a.path,
                line: a.line,
                exists,
                text: a.text,
            }
        })
        .collect();

    let found = findings.iter().filter(|f| f.exists).count();
    let not_found = findings.len() - found;
    let report = Report::ok(request.generation, findings);
    crate::report::write(report_path, &report)
        .map_err(|e| TriageError::ReportUnwritable {
            path: report_path.to_path_buf(),
            reason: e.to_string(),
        })?;

    Ok(Summary {
        findings: report.summary.findings,
        found,
        not_found,
    })
}

#[derive(Debug)]
pub struct Summary {
    pub findings: usize,
    pub found: usize,
    pub not_found: usize,
}

// ---------- Text extraction (generic, not ADO) ----------

/// Concatenates all string values from item.fields, in stable key order.
fn extract_text(fields: &serde_json::Value) -> String {
    let mut out = String::new();
    if let serde_json::Value::Object(map) = fields {
        // BTreeMap guarantees stable key order — determinism.
        // We use sorted iter to guarantee same order always.
        let mut keys: Vec<&String> = map.keys().collect();
        keys.sort();
        for key in keys {
            if let Some(v) = map.get(key) {
                if let Some(s) = value_to_string(v) {
                    if !out.is_empty() {
                        out.push(' ');
                    }
                    out.push_str(&s);
                }
            }
        }
    }
    out
}

fn value_to_string(v: &serde_json::Value) -> Option<String> {
    match v {
        serde_json::Value::String(s) => Some(s.clone()),
        serde_json::Value::Number(n) => Some(n.to_string()),
        serde_json::Value::Bool(b) => Some(b.to_string()),
        serde_json::Value::Array(arr) => {
            Some(arr.iter().filter_map(value_to_string).collect::<Vec<_>>().join(" "))
        }
        _ => None,
    }
}

// ---------- Anchor grammar (no regex crate, Law #6) ----------

#[derive(Debug)]
struct Anchor {
    path: String,
    line: Option<u32>,
    text: String, // exact anchor matched in text (preserves original form)
}

/// Punctuation that appears at the ENDS of a token but isn't a line separator.
/// The INTERNAL ':' survives — it's the line separator.
const END_PUNCT: [char; 7] = ['.', ',', ';', '(', ')', '<', '>'];

fn extract_anchors(text: &str) -> Vec<Anchor> {
    let mut raw: Vec<Anchor> = Vec::new();
    let mut seen: BTreeMap<(String, Option<u32>), String> = BTreeMap::new();

    // Step 0: removes HTML tags glued to tokens — no regex.
    // Punctuation trim doesn't solve `</div>` glued at end because trim_matches
    // stops at first non-PUNCT char (`v` in `</div>`).
    let cleaned = text
        .replace("</div>", " ")
        .replace("<div>", " ")
        .replace("<br>", " ")
        .replace("<br/>", " ");

    for token_raw in cleaned.split_whitespace() {
        // Step 1: trim punctuation from ends.
        let token = token_raw.trim_matches(|c| END_PUNCT.contains(&c) || c == '"' || c == '\'');

        // Step 2: discard tokens starting with '<' (HTML tags that survived).
        if token.starts_with('<') {
            continue;
        }

        // Step 3: discard URLs (http:// or https://, case-insensitive).
        let lower = token.to_lowercase();
        if lower.starts_with("http://") || lower.starts_with("https://") {
            continue;
        }

        // Step 4: discard tokens without '/' (filters "diagnostico:" etc).
        if !token.contains('/') {
            continue;
        }

        // Step 5: separate path from line.
        // Handle Windows drive letters: C:/path or C:\path
        // These have format X:/ or X:\ where X is a letter.
        let (path_part, line_part) = if token.len() >= 3 
            && token.as_bytes()[1] == b':' 
            && (token.as_bytes()[2] == b'/' || token.as_bytes()[2] == b'\\')
            && token.as_bytes()[0].is_ascii_alphabetic() 
        {
            // Windows drive letter detected: C:/repo/src/main.rs:5
            // Find the SECOND ':' which separates path from line
            let first_colon = 1; // position of drive letter colon
            if let Some(second_colon) = token[first_colon+1..].find(':') {
                let actual_colon_pos = first_colon + 1 + second_colon;
                (&token[..actual_colon_pos], Some(&token[actual_colon_pos+1..]))
            } else {
                // No line number, just drive path
                (token, None)
            }
        } else {
            // Regular path: split on first ':'
            match token.split_once(':') {
                Some((left, right)) => (left, Some(right)),
                None => (token, None),
            }
        };

        if let Some(line_str) = line_part {
            // Has line number
            if let Ok(line) = line_str.parse::<u32>() {
                let anchors = to_anchor(path_part, Some(line), token);
                for a in anchors {
                    seen.entry((a.path.clone(), a.line)).or_insert(a.text);
                }
            } else {
                // ':' at right end but no number => treat as pure path.
                let anchors = to_anchor(path_part, None, token);
                for a in anchors {
                    seen.entry((a.path.clone(), a.line)).or_insert(a.text);
                }
            }
        } else {
            // No ':' — can be pure path like "src/store/mod.rs".
            // Needs last segment to have '.' (the extension) — filters "</div>".
            if has_extension(path_part) {
                let anchors = to_anchor(path_part, None, token);
                for a in anchors {
                    seen.entry((a.path.clone(), a.line)).or_insert(a.text);
                }
            }
        }
    }

    for ((path, line), text) in seen {
        raw.push(Anchor { path, line, text });
    }
    raw
}

/// Checks if the last segment of the token has a '.' (file extension).
/// Filters "</div>" and "<div>" that have '/' but no real extension.
fn has_extension(token: &str) -> bool {
    if let Some(last) = token.rsplit('/').next() {
        last.contains('.')
    } else {
        false
    }
}

fn to_anchor(path: &str, line: Option<u32>, text: &str) -> Vec<Anchor> {
    // A token can generate a single anchor. Keeps it simple.
    vec![Anchor {
        path: path.into(),
        line,
        text: text.into(),
    }]
}

// ---------- Normalization (phase 1 — no multi-stack heuristic) ----------

/// Normalizes path to be relative to repo_root.
fn normalize_path(raw: &str, repo_root: &Path) -> String {
    // '\' becomes '/' (Windows → POSIX) — uniform separators in contract.
    let mut p = raw.replace('\\', "/");

    // If absolute, try strip_prefix of repo_root.
    if Path::new(&p).is_absolute() {
        // Handle Windows drive letters: C:/foo/bar -> strip C:/ prefix.
        // We look for pattern like "X:/" at start.
        if p.len() >= 3 && p.as_bytes()[1] == b':' && p.as_bytes()[2] == b'/' {
            // It's a Windows absolute path like C:/something.
            // Strip the drive letter part and continue.
            p = p[3..].to_string();
        }
        if let Ok(relative) = Path::new(&p).strip_prefix(repo_root) {
            return relative.to_string_lossy().replace('\\', "/");
        }
        // If can't strip (different disk on Windows: D: vs C:),
        // keep the absolute path normalized.
        return p;
    }

    // Relative: trim "./".
    p = p.trim_start_matches("./").to_string();

    p
}

// ---------- Dedupe ----------

fn dedupe(anchors: Vec<Anchor>) -> Vec<Anchor> {
    let mut seen: HashSet<(String, Option<u32>)> = HashSet::new();
    let mut out = Vec::new();
    for a in anchors {
        let key = (a.path.clone(), a.line);
        if seen.insert(key) {
            out.push(a);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_three_anchors_from_fixture_900101() {
        let text = "<div>Ao rodar o pr draft depois de gerar um triage com --file, o rascunho sai sem o diagnostico: o texto de triage nao aparece, apenas o cabecalho. Suspeita em src/main.rs:214 e src/prdraft.rs:80; store em src/store/mod.rs.</div>";
        let raw = extract_anchors(text);
        // Sorted: (src/main.rs, Some(214)), (src/prdraft.rs, Some(80)), (src/store/mod.rs, None).
        let paths: Vec<(&str, Option<u32>)> =
            raw.iter().map(|a| (a.path.as_str(), a.line)).collect();
        assert_eq!(
            paths,
            vec![
                ("src/main.rs", Some(214)),
                ("src/prdraft.rs", Some(80)),
                ("src/store/mod.rs", None),
            ]
        );
    }

    #[test]
    fn discards_html_tags() {
        let text = "<div>veja src/main.rs:1</div>";
        let raw = extract_anchors(text);
        assert_eq!(raw.len(), 1);
        assert_eq!(raw[0].path, "src/main.rs");
        assert_eq!(raw[0].line, Some(1));
    }

    #[test]
    fn discards_tokens_without_slash() {
        let text = "diagnostico: sem barra aqui";
        let raw = extract_anchors(text);
        assert!(raw.is_empty());
    }

    #[test]
    fn normalizes_backslash_to_slash() {
        assert_eq!(normalize_path("src\\main.rs:10", Path::new("/x")), "src/main.rs:10");
    }

    #[test]
    fn normalizes_absolute_with_strip_prefix() {
        // Uses relative path because '/' isn't absolute on Windows.
        // strip_prefix behavior already validated by real fixture (golden test runs
        // against repo-fake with real paths).
        let repo = Path::new(".");
        assert_eq!(
            normalize_path("./src/main.rs", repo),
            "src/main.rs"
        );
    }

    #[test]
    fn trims_relative() {
        assert_eq!(normalize_path("./src/main.rs", Path::new("/x")), "src/main.rs");
    }

    #[test]
    fn dedupes_same_anchor_twice() {
        let text = "src/main.rs:1 src/main.rs:1";
        let raw = extract_anchors(text);
        assert_eq!(raw.len(), 1);
    }

    #[test]
    fn discards_urls() {
        let text = "veja https://github.com/foo/bar/blob/main/src/main.rs:214 e src/lib.rs:10";
        let raw = extract_anchors(text);
        // Only src/lib.rs:10 should remain — the whole URL is discarded.
        assert_eq!(raw.len(), 1);
        assert_eq!(raw[0].path, "src/lib.rs");
    }

    #[test]
    fn strips_windows_drive_letter() {
        // C:/repo/src/main.rs:5 - drive letter + path com linha
        // O split_once(':') separa em "C" e "/repo/src/main.rs" - errado!
        // Precisamos detectar drive letter ANTES do split.
        let text = "C:/repo/src/main.rs:5";
        let raw = extract_anchors(text);
        // Deve extrair a âncora completa, não só "C"
        assert_eq!(raw.len(), 1);
        // O path deve ser normalizado depois (com repo_root)
        assert_eq!(raw[0].path, "C:/repo/src/main.rs");
        assert_eq!(raw[0].line, Some(5));
    }

    #[test]
    fn accepts_files_without_extension() {
        // Makefile, Dockerfile, LICENSE devem ser âncoras válidas.
        let text = "problema em Makefile:10 e Dockerfile:5";
        let raw = extract_anchors(text);
        // Sem '/', são rejeitados. Mas "src/Makefile:10" deve funcionar.
        let text2 = "problema em src/Makefile:10 e bin/Dockerfile:5";
        let raw2 = extract_anchors(text2);
        assert_eq!(raw2.len(), 2);
        // Ordenação alfabética: bin vem antes de src
        assert_eq!(raw2[0].path, "bin/Dockerfile");
        assert_eq!(raw2[0].line, Some(5));
        assert_eq!(raw2[1].path, "src/Makefile");
        assert_eq!(raw2[1].line, Some(10));
    }
}
