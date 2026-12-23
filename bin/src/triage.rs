//! O juiz determinístico da R0b1.
//!
//! Regra (a invariante do Caso em código): extrair do texto do item as âncoras de
//! evidência — padrões `caminho/arquivo.ext` e `caminho:linha` — e emitir um finding
//! por âncora. O caso só nasce com evidência porque o binário só sabe reportar
//! evidência. O LLM (futuro) só interpreta o que o juiz já apontou: evidência antes
//! de delegar.
//!
//! NOTA DE CONTRATO (pedido do dono em 22/12): os campos `item.fields.System.*`
//! chegam com shape ADO, mas este binário os trata como STRING GENÉRICA — zero
//! dependência de ADO aqui. O shape é do REQUEST (contrato v3), não do ADO.
//!
//! AGENTS §Lei 2: findings sem timestamp, sem relógio, sem aleatoriedade; repo
//! snapshot é entrada (gate M1 — provado pelo tests/golden.rs da R0b1, contra o
//! repo-fake controlado).

use serde::Deserialize;
use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};

use crate::report::{Finding, Report};

// ---------- Tipos do request (contrato v3) ----------

#[derive(Deserialize)]
pub struct Request {
    pub generation: u64,
    pub item: Item,
    /// OPCIONAL (F1): caminho da raiz do projeto. Ausente → cwd.
    #[serde(default)]
    pub repo_root: Option<String>,
}

#[derive(Deserialize)]
pub struct Item {
    /// Campo do contrato (o server referencia o work item pelo id); o juiz não o
    /// lê na R0b1 — os findings nascem do TEXTO. allow(dead_code) consciente:
    /// o campo EXISTE porque o contrato v3 o exige (F1 passa a lê-lo).
    #[allow(dead_code)]
    pub id: i64,
    /// Genérico — o binário não conhece ADO; tipar seria vazar dependência (Lei nº 6).
    pub fields: serde_json::Value,
}

// ---------- Erros tagados com remediation ----------

/// Todo erro vira `report.status:"error" + remediation` acionável (persona §3).
/// Nunca unwrap, nunca expect, nunca panic em runtime (AGENTS §Código 3).
#[derive(Debug)]
pub enum TriageError {
    /// Arquivo de entrada não existe (io::ErrorKind::NotFound).
    RequestMissing(PathBuf),
    /// Arquivo existe mas não pôde ser LIDO (permissão, lock, encoding).
    RequestUnreadable { path: PathBuf, reason: String },
    /// JSON inválido ou campo obrigatório ausente.
    RequestMalformed(String),
    /// Disco cheio / sem permissão para gravar o report.
    ReportUnwritable { path: PathBuf, reason: String },
}

impl TriageError {
    /// Mensagem acionável — diz o que fazer (persona §3: erro acionável, nunca body cru).
    pub fn remediation(&self) -> String {
        match self {
            TriageError::RequestMissing(p) => format!(
                "o arquivo de entrada não existe: {}. verifique o caminho e rode o comando de novo.",
                p.display()
            ),
            TriageError::RequestUnreadable { path, reason } => format!(
                "não foi possível ler o arquivo de entrada: {} ({}). verifique permissões e se o arquivo não está aberto/travado.",
                path.display(),
                reason
            ),
            TriageError::RequestMalformed(motivo) => format!(
                "o request.json está malformado: {}. corrija o JSON e rode de novo.",
                motivo
            ),
            TriageError::ReportUnwritable { path, reason } => format!(
                "não foi possível gravar o report em {}: {}. verifique permissões e espaço em disco.",
                path.display(),
                reason
            ),
        }
    }
}

impl std::fmt::Display for TriageError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            TriageError::RequestMissing(p) => write!(f, "request não existe: {}", p.display()),
            TriageError::RequestUnreadable { path, reason } => {
                write!(f, "request ilegível: {} ({})", path.display(), reason)
            }
            TriageError::RequestMalformed(m) => write!(f, "request malformado: {}", m),
            TriageError::ReportUnwritable { path, reason } => {
                write!(f, "report não gravável em {}: {}", path.display(), reason)
            }
        }
    }
}

// ---------- Entrada principal ----------

/// Juiz: lê o request, extrai âncoras, valida existência, escreve o report.
/// SEMPRE grava o report (ok ou error) — contrato do Muse.
pub fn run(request_path: &Path, report_path: &Path) -> Result<Summary, TriageError> {
    // 1. Ler request.json (serde). NotFound => RequestMissing; OUTRO motivo de IO
    //    (permissão, lock) => RequestUnreadable — remediation diferente para cada um
    //    (fechamento da auditoria do judge: "arquivo não existe" não pode mentir
    //    sobre "permissão negada").
    let content = std::fs::read_to_string(request_path).map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            TriageError::RequestMissing(request_path.to_path_buf())
        } else {
            TriageError::RequestUnreadable {
                path: request_path.to_path_buf(),
                reason: e.to_string(),
            }
        }
    })?;
    let request: Request =
        serde_json::from_str(&content).map_err(|e| TriageError::RequestMalformed(e.to_string()))?;

    // 2. Repo root: explícito no request OU cwd.
    let repo_root = request
        .repo_root
        .map(PathBuf::from)
        .unwrap_or_else(|| std::env::current_dir().unwrap_or_default());

    // 3. Extrair texto dos campos do item (valores como string — genérico, não ADO).
    let text = extract_text(&request.item.fields);

    // 4. Extrair âncoras (gramática sem regex crate — Lei nº 6).
    let mut raw_anchors = extract_anchors(&text);

    // 5. Normalização (fase 1 — explicit repo_root, sem heurística multi-stack).
    for anchor in &mut raw_anchors {
        anchor.path = normalize_path(&anchor.path, &repo_root);
    }

    // 6. Dedupe por (path, line) — mesma âncora duas vezes = 1 finding.
    raw_anchors = dedupe(raw_anchors);

    // 7. Ordenar por (path, line) — Lei nº 2 (ordem de extração ≠ ordem final).
    raw_anchors.sort_by(|a, b| {
        let pc = a.path.cmp(&b.path);
        if pc != std::cmp::Ordering::Equal {
            return pc;
        }
        // None (sem linha) vem DEPOIS de Some — assim "src/mod.rs" fica após "src/mod.rs:5".
        match (&a.line, &b.line) {
            (None, None) => std::cmp::Ordering::Equal,
            (None, Some(_)) => std::cmp::Ordering::Greater,
            (Some(_), None) => std::cmp::Ordering::Less,
            (Some(x), Some(y)) => x.cmp(y),
        }
    });

    // 8. Validar existência no disco (relativo a repo_root) + montar findings.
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
    crate::report::write(report_path, &report).map_err(|e| TriageError::ReportUnwritable {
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

// ---------- Extração de texto (genérica, não ADO) ----------

/// Concatena todos os valores string do item.fields, em ordem estável de chave.
/// Limitação registrada: objetos ANINHADOS em fields são ignorados (só string,
/// number, bool e array no topo). Se um dia o request aninhar, isto vira
/// recursão consciente — com ADR, não em silêncio.
fn extract_text(fields: &serde_json::Value) -> String {
    let mut out = String::new();
    if let serde_json::Value::Object(map) = fields {
        // Chaves ordenadas garantem a mesma ordem sempre — determinismo (Lei nº 2).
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
        serde_json::Value::Array(arr) => Some(
            arr.iter()
                .filter_map(value_to_string)
                .collect::<Vec<_>>()
                .join(" "),
        ),
        _ => None,
    }
}

// ---------- Gramática da âncora (sem regex crate, Lei nº 6) ----------

#[derive(Debug)]
struct Anchor {
    path: String,
    line: Option<u32>,
    text: String, // âncora exata casada no texto (preserva a forma original)
}

/// Pontuação que aparece nas PONTAS de um token mas não é separador de linha.
/// O ':' INTERNO sobrevive — é o separador de linha.
const END_PUNCT: [char; 7] = ['.', ',', ';', '(', ')', '<', '>'];

fn extract_anchors(text: &str) -> Vec<Anchor> {
    let mut raw: Vec<Anchor> = Vec::new();
    let mut seen: BTreeMap<(String, Option<u32>), String> = BTreeMap::new();

    // Passo 0: remove tags HTML coladas nos tokens — sem regex.
    // O trim de pontuação não resolve `</div>` colado no fim porque trim_matches
    // para no primeiro char que não está em END_PUNCT (o `v` de `</div>`) — por
    // isso a substituição explícita, e não um trim mais agressivo.
    let cleaned = text
        .replace("</div>", " ")
        .replace("<div>", " ")
        .replace("<br>", " ")
        .replace("<br/>", " ");

    for token_raw in cleaned.split_whitespace() {
        // Passo 1: aparar pontuação das pontas.
        let token = token_raw.trim_matches(|c| END_PUNCT.contains(&c) || c == '"' || c == '\'');

        // Passo 2: descartar tokens que começam com '<' (tags que sobreviveram ao passo 0).
        if token.starts_with('<') {
            continue;
        }

        // Passo 3: descartar URLs — case-insensitive DE PROPÓSITO (HTTPS:// existe;
        // o comportamento não pode depender do acaso de uma segunda barreira).
        let lower = token.to_lowercase();
        if lower.starts_with("http://") || lower.starts_with("https://") {
            continue;
        }

        // Passo 4: descartar tokens sem '/' (filtra "diagnostico:", "C:" solto, etc).
        if !token.contains('/') {
            continue;
        }

        // Passo 5: separar path de linha.
        // Drive letter Windows (C:/repo/src/main.rs:5): o ':' do drive NÃO é o
        // separador de linha — procuramos o SEGUNDO ':' para o caso com linha.
        let (path_part, line_part) = if token.len() >= 3
            && token.as_bytes()[1] == b':'
            && (token.as_bytes()[2] == b'/' || token.as_bytes()[2] == b'\\')
            && token.as_bytes()[0].is_ascii_alphabetic()
        {
            if let Some(second_colon) = token[2..].find(':') {
                let pos = 2 + second_colon;
                (&token[..pos], Some(&token[pos + 1..]))
            } else {
                // Drive path sem linha: a âncora inteira é o path.
                (token, None)
            }
        } else {
            // Path regular: split no primeiro ':'.
            match token.split_once(':') {
                Some((left, right)) => (left, Some(right)),
                None => (token, None),
            }
        };

        // Guard da esquerda: o path precisa de '/' — filtra labels tipo
        // "e:src/main.rs:3", cuja esquerda ("e") viraria finding lixo.
        // SEM check de extensão aqui: Makefile/Dockerfile são âncoras reais;
        // evidência fantasma já é guardada pelo exists:false no disco.
        if !path_part.contains('/') {
            continue;
        }

        if let Some(line_str) = line_part {
            if let Ok(line) = line_str.parse::<u32>() {
                let anchor = to_anchor(path_part, Some(line), token);
                seen.entry((anchor.path.clone(), anchor.line))
                    .or_insert(anchor.text);
            } else {
                // ':' na ponta direita sem número => trata como path puro.
                let anchor = to_anchor(path_part, None, token);
                seen.entry((anchor.path.clone(), anchor.line))
                    .or_insert(anchor.text);
            }
        } else {
            // Sem ':' — pode ser path puro como "src/store/mod.rs".
            // Exige nome de arquivo no último segmento (filtra "src/" e restos de tag).
            // SEM exigência de ponto: Makefile/Dockerfile/LICENSE são âncoras reais.
            if has_file_name(path_part) {
                let anchor = to_anchor(path_part, None, token);
                seen.entry((anchor.path.clone(), anchor.line))
                    .or_insert(anchor.text);
            }
        }
    }

    for ((path, line), text) in seen {
        raw.push(Anchor { path, line, text });
    }
    raw
}

/// O último segmento do token é um nome de arquivo: não vazio e não tag HTML.
/// (Substitui has_extension: Makefile/Dockerfile sem ponto são âncoras reais —
/// decisão da auditoria do judge; o filtro de fantasma é o exists:false.)
fn has_file_name(token: &str) -> bool {
    match token.rsplit('/').next() {
        Some(last) => !last.is_empty() && !last.starts_with('<'),
        None => false,
    }
}

fn to_anchor(path: &str, line: Option<u32>, text: &str) -> Anchor {
    // Um token gera UMA âncora. Simples de propósito.
    Anchor {
        path: path.into(),
        line,
        text: text.into(),
    }
}

// ---------- Normalização (fase 1 — sem heurística multi-stack) ----------

/// Normaliza o caminho para relativo ao repo_root.
///
/// ORDEM que o judge exigiu (a anterior era bug duplo):
///   1. strip_prefix(repo_root) SEMPRE — é LEXICAL, não depende de is_absolute()
///      (no Linux "C:/..." nunca é absoluto; no Windows a ordem antiga invertia);
///   2. drive strip (C:/foo → foo) só no que sobreviveu;
///   3. trim "./" do relativo puro.
fn normalize_path(raw: &str, repo_root: &Path) -> String {
    // '\' vira '/' (Windows → POSIX) — separadores uniformes no contrato.
    let mut p = raw.replace('\\', "/");

    // 1. strip_prefix SEMPRE (lexical) — resolve "C:/repo/x" com repo_root="C:/repo"
    //    e "/home/user/x" com repo_root="/home/user" nos dois SOs.
    if let Ok(relative) = Path::new(&p).strip_prefix(repo_root) {
        return relative.to_string_lossy().replace('\\', "/");
    }

    // 2. Drive strip: o que sobrou de absoluto Windows sem match no repo_root.
    //    NOTA: perde a distinção C: vs D: — a evidência vira candidata repo-relativa
    //    e o exists:false marca fantasma se não existir (decisão da auditoria).
    if p.len() >= 3 && p.as_bytes()[1] == b':' && p.as_bytes()[2] == b'/' {
        p = p[3..].to_string();
    }

    // 3. Relativo: trim "./".
    p.trim_start_matches("./").to_string()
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
        // Ordenadas: (src/main.rs, Some(214)), (src/prdraft.rs, Some(80)), (src/store/mod.rs, None).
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
    fn discards_label_without_slash() {
        // Regressão da auditoria: "e:src/main.rs:3" NÃO pode virar finding lixo
        // path:"e" — a esquerda sem '/' morre.
        let text = "erro e:src/main.rs:3 aqui";
        let raw = extract_anchors(text);
        assert!(raw.is_empty());
    }

    #[test]
    fn discards_urls() {
        let text = "veja https://github.com/foo/bar/blob/main/src/main.rs:214 e src/lib.rs:10";
        let raw = extract_anchors(text);
        // Só src/lib.rs:10 sobrevive — a URL inteira é descartada.
        assert_eq!(raw.len(), 1);
        assert_eq!(raw[0].path, "src/lib.rs");
    }

    #[test]
    fn discards_urls_case_insensitive() {
        // HTTPS:// maiúsculo não pode escapar por acaso de uma segunda barreira —
        // o filtro de URL é case-insensitive de propósito.
        let text = "veja HTTPS://GitHub.com/foo/src/main.rs:1 e src/lib.rs:2";
        let raw = extract_anchors(text);
        assert_eq!(raw.len(), 1);
        assert_eq!(raw[0].path, "src/lib.rs");
    }

    #[test]
    fn discards_bare_drive_letter() {
        // "C:" solto não tem '/' — morre no passo 4.
        let text = "rodei em C: e depois quebrei src/main.rs:1";
        let raw = extract_anchors(text);
        assert_eq!(raw.len(), 1);
        assert_eq!(raw[0].path, "src/main.rs");
    }

    #[test]
    fn normalizes_backslash_to_slash() {
        assert_eq!(
            normalize_path("src\\main.rs:10", Path::new("/x")),
            "src/main.rs:10"
        );
    }

    #[test]
    fn normalizes_windows_drive_with_repo_root() {
        // strip_prefix é LEXICAL: funciona nos dois SOs, é a ordem 1 da normalização.
        assert_eq!(
            normalize_path("C:/repo/src/main.rs", Path::new("C:/repo")),
            "src/main.rs"
        );
    }

    #[test]
    fn normalizes_linux_absolute() {
        assert_eq!(
            normalize_path("/home/user/src/main.rs", Path::new("/home/user")),
            "src/main.rs"
        );
    }

    #[test]
    fn normalizes_relative() {
        assert_eq!(
            normalize_path("./src/main.rs", Path::new("/x")),
            "src/main.rs"
        );
    }

    #[test]
    fn strips_windows_drive_letter() {
        // A extração PRESERVA o drive (C:/repo/src/main.rs); quem normaliza depois
        // é normalize_path (com repo_root). Aqui só prova que o ':' do drive não
        // enganou o split.
        let text = "C:/repo/src/main.rs:5";
        let raw = extract_anchors(text);
        assert_eq!(raw.len(), 1);
        assert_eq!(raw[0].path, "C:/repo/src/main.rs");
        assert_eq!(raw[0].line, Some(5));
    }

    #[test]
    fn accepts_files_without_extension_with_line() {
        // Makefile/Dockerfile com '/' e linha: âncoras reais (guard é exists:false).
        let text = "problema em src/Makefile:10 e bin/Dockerfile:5";
        let raw = extract_anchors(text);
        assert_eq!(raw.len(), 2);
        // Ordenação alfabética: bin vem antes de src.
        assert_eq!(raw[0].path, "bin/Dockerfile");
        assert_eq!(raw[0].line, Some(5));
        assert_eq!(raw[1].path, "src/Makefile");
        assert_eq!(raw[1].line, Some(10));
    }

    #[test]
    fn accepts_extensionless_without_line() {
        // Metade que faltava na auditoria: SEM linha também é âncora.
        let text = "conserta src/Makefile e revisa bin/Dockerfile";
        let raw = extract_anchors(text);
        assert_eq!(raw.len(), 2);
        assert_eq!(raw[0].path, "bin/Dockerfile");
        assert_eq!(raw[1].path, "src/Makefile");
    }

    #[test]
    fn rejects_trailing_slash_directory() {
        // "src/" não é arquivo: último segmento vazio morre no has_file_name.
        let text = "olha a pasta src/ do projeto";
        let raw = extract_anchors(text);
        assert!(raw.is_empty());
    }

    #[test]
    fn dedupes_same_anchor_twice() {
        let text = "src/main.rs:1 src/main.rs:1";
        let raw = extract_anchors(text);
        assert_eq!(raw.len(), 1);
    }
}
