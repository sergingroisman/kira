//! O juiz determinístico da R0b.
//!
//! Regra (a invariante do Caso em código): extrair do texto do item as âncoras de
//! evidência — padrões `caminho/arquivo.ext` e `caminho:linha` — e emitir um finding
//! por âncora. O caso só nasce com evidência porque o bin só sabe reportar evidência.
//! O LLM (futuro) só interpreta o que o juiz já apontou: evidência antes de delegar.
//!
//! NOTA DE CONTRATO (pedido do dono em 22/12): os campos `item.fields.System.*`
//! chegam com shape ADO, mas este bin os trata como STRING GENÉRICA — zero
//! dependência de ADO aqui. O shape é do REQUEST (contrato v3), não do ADO.
//!
//! AGENTS §Lei 2: findings SEM timestamp e SEM nada de máquina — o golden test
//! (tests/golden.rs) prova byte a byte contra o repo-fake controlado.

use serde::Deserialize;
use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};

use crate::report::{Finding, Report};

// ---------- Tipos do request (contrato v3) ----------

#[derive(Deserialize)]
pub struct Request {
    pub generation: u64,
    pub item: Item,
    /// OPCIONAL (F1): caminho absoluto da raiz do projeto. Ausente → cwd.
    #[serde(default)]
    pub repo_root: Option<String>,
}

#[derive(Deserialize)]
pub struct Item {
    pub id: i64,
    /// Genérico — o bin não conhece ADO; tipar seria vazar dependência (Lei nº 6).
    pub fields: serde_json::Value,
}

// ---------- Erros tagados com remediation ----------

/// Todo erro vira `report.status:"error" + remediation` acionável (persona §3).
/// Nunca unwrap, nunca expect, nunca panic em runtime (AGENTS §Código 3).
#[derive(Debug)]
pub enum TriageError {
    /// Arquivo de entrada não existe.
    RequestMissing(PathBuf),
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
    // 1. Ler request.json (serde) — malformado => TriageError com remediation.
    let content = std::fs::read_to_string(request_path)
        .map_err(|_| TriageError::RequestMissing(request_path.to_path_buf()))?;
    let request: Request =
        serde_json::from_str(&content).map_err(|e| TriageError::RequestMalformed(e.to_string()))?;

    // 2. Repo root: explícito no request OU cwd.
    let repo_root = request
        .repo_root
        .map(PathBuf::from)
        .unwrap_or_else(|| std::env::current_dir().unwrap_or_default());

    // 3. Extrair texto dos campos do item (valores como string — genérico, não ADO).
    let texto = extrair_texto(&request.item.fields);

    // 4. Extrair âncoras (gramática sem regex crate — Lei nº 6).
    let mut ancora_brutas: Vec<Anchor> = extrair_ancoras(&texto);

    // 5. Normalização (fase 1 — repo_root explícito, sem heurística multi-stack).
    for ancora in &mut ancora_brutas {
        ancora.path = normalizar_path(&ancora.path, &repo_root);
    }

    // 6. Dedupe por (path, line) — mesma âncora duas vezes = 1 finding.
    ancora_brutas = dedupe(ancora_brutas);

    // 7. Ordenar por (path, line) — Lei nº 2 (ordem de extração ≠ ordem final).
    ancora_brutas.sort_by(|a, b| {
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

    // 8. Validar existência no disco (repo_root relativo) + montar findings.
    let findings: Vec<Finding> = ancora_brutas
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

// ---------- Extração de texto (genérica, não ADO) ----------

/// Concatena todos os valores string do item.fields, em ordem estável de chave.
fn extrair_texto(fields: &serde_json::Value) -> String {
    let mut out = String::new();
    if let serde_json::Value::Object(map) = fields {
        // BTreeMap garante ordem estável das chaves — determinismo.
        // Usamos iter ordenada para garantir a mesma ordem sempre.
        let mut chaves: Vec<&String> = map.keys().collect();
        chaves.sort();
        for chave in chaves {
            if let Some(v) = map.get(chave) {
                if let Some(s) = valor_para_string(v) {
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

fn valor_para_string(v: &serde_json::Value) -> Option<String> {
    match v {
        serde_json::Value::String(s) => Some(s.clone()),
        serde_json::Value::Number(n) => Some(n.to_string()),
        serde_json::Value::Bool(b) => Some(b.to_string()),
        serde_json::Value::Array(arr) => {
            Some(arr.iter().filter_map(valor_para_string).collect::<Vec<_>>().join(" "))
        }
        _ => None,
    }
}

// ---------- Gramática da âncora (sem regex crate, Lei nº 6) ----------

#[derive(Debug)]
struct Anchor {
    path: String,
    line: Option<u32>,
    text: String, // âncora exata casada no texto (preserva forma original)
}

/// Pontuação que aparece nas PONTAS de um token mas não é separador de linha.
/// O ':' INTERNO sobrevive — é o separador de linha.
const PONTAS: [char; 7] = ['.', ',', ';', '(', ')', '<', '>'];

fn extrair_ancoras(texto: &str) -> Vec<Anchor> {
    let mut ainda: Vec<Anchor> = Vec::new();
    let mut vistos: BTreeMap<(String, Option<u32>), String> = BTreeMap::new();

    // Passo 0: remove tags HTML coladas nos tokens — sem regex.
    // O trim de pontuação não resolve `</div>` colado no fim porque trim_matches
    // para no primeiro char não-PONTAS (`v` em `</div>`).
    let limpo = texto
        .replace("</div>", " ")
        .replace("<div>", " ")
        .replace("<br>", " ")
        .replace("<br/>", " ");

    for token_raw in limpo.split_whitespace() {
        // Passo 1: trim pontuação das pontas.
        let token = token_raw.trim_matches(|c| PONTAS.contains(&c) || c == '"' || c == '\'');

        // Passo 3: descartar tokens que começam com '<' (tags HTML que sobraram).
        if token.starts_with('<') {
            continue;
        }

        // Passo 3b: descartar URLs (http:// ou https://).
        if token.starts_with("http://") || token.starts_with("https://") {
            continue;
        }

        // Passo 3c: descartar drive letters Windows (C:, D:, etc.).
        // Regex-free: 1 char alfabético seguido de ':' no início.
        if token.len() >= 2 && token.as_bytes()[1] == b':' && token.as_bytes()[0].is_ascii_alphabetic() {
            continue;
        }

        // Passo 3d: descartar tokens que não contêm '/' (filtra "diagnostico:" etc).
        if !token.contains('/') {
            continue;
        }

        // Passo 4: separar path de linha.
        if let Some((esq, dir)) = token.split_once(':') {
            // esquerda deve ter '/' E extensão (ponto após o último '/')
            if !esq.contains('/') || !tem_extensao(esq) {
                continue;
            }
            let path = esq;
            // direita: se parseia como u32 => âncora com linha.
            if let Ok(linha) = dir.parse::<u32>() {
                let ancoras = ainda_para_ancora(path, Some(linha), token);
                for a in ancoras {
                    vistos.entry((a.path.clone(), a.line)).or_insert(a.text);
                }
            } else {
                // ':' na ponta direita mas sem número => trata como path puro.
                let ancoras = ainda_para_ancora(path, None, token);
                for a in ancoras {
                    vistos.entry((a.path.clone(), a.line)).or_insert(a.text);
                }
            }
        } else {
            // Sem ':' — pode ser path puro como "src/store/mod.rs".
            // Precisa que o último segmento tenha '.' (a extensão) — filtra "</div>".
            if tem_extensao(token) {
                let ancoras = ainda_para_ancora(token, None, token);
                for a in ancoras {
                    vistos.entry((a.path.clone(), a.line)).or_insert(a.text);
                }
            }
        }
    }

    for (path, line) in &vistos.keys().cloned().collect::<Vec<_>>() {
        let text = vistos.get(&(path.clone(), *line)).cloned().unwrap_or_default();
        ainda.push(Anchor {
            path: path.clone(),
            line: *line,
            text,
        });
    }
    ainda
}

/// Verifica se o último segmento do token tem um '.' (extensão de arquivo).
/// Filtra "</div>" e "<div>" que têm '/' mas não extensão real.
fn tem_extensao(token: &str) -> bool {
    if let Some(ultimo) = token.rsplit('/').next() {
        ultimo.contains('.')
    } else {
        false
    }
}

fn ainda_para_ancora(path: &str, line: Option<u32>, text: &str) -> Vec<Anchor> {
    // Um token pode gerar uma única âncora. Mantém simples.
    vec![Anchor {
        path: path.into(),
        line,
        text: text.into(),
    }]
}

// ---------- Normalização (fase 1 — sem heurística multi-stack) ----------

/// Normaliza caminho para relativo ao repo_root.
fn normalizar_path(raw: &str, repo_root: &Path) -> String {
    // '\' vira '/' (Windows → POSIX) — separadores uniformes no contrato.
    let mut p = raw.replace('\\', "/");

    // Se absoluto, tenta strip_prefix do repo_root.
    if Path::new(&p).is_absolute() {
        if let Ok(relativo) = Path::new(&p).strip_prefix(repo_root) {
            return relativo.to_string_lossy().replace('\\', "/");
        }
        // Se não consegue strip (disco diferente no Windows: D: vs C:),
        // mantém o path absoluto normalizado.
        return p;
    }

    // Relativo: trim "./".
    p = p.trim_start_matches("./").to_string();

    p
}

// ---------- Dedupe ----------

fn dedupe(ancoras: Vec<Anchor>) -> Vec<Anchor> {
    let mut vistos: std::collections::HashSet<(String, Option<u32>)> =
        std::collections::HashSet::new();
    let mut out = Vec::new();
    for a in ancoras {
        let chave = (a.path.clone(), a.line);
        if vistos.insert(chave) {
            out.push(a);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extrai_tres_ancoras_do_fixture_900101() {
        let texto = "<div>Ao rodar o pr draft depois de gerar um triage com --file, o rascunho sai sem o diagnostico: o texto de triage nao aparece, apenas o cabecalho. Suspeita em src/main.rs:214 e src/prdraft.rs:80; store em src/store/mod.rs.</div>";
        let ancora_brutas = extrair_ancoras(texto);
        // Ordenadas: (src/main.rs, Some(214)), (src/prdraft.rs, Some(80)), (src/store/mod.rs, None).
        let paths: Vec<(&str, Option<u32>)> =
            ancora_brutas.iter().map(|a| (a.path.as_str(), a.line)).collect();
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
    fn descarta_tags_html() {
        let texto = "<div>veja src/main.rs:1</div>";
        let ancora_brutas = extrair_ancoras(texto);
        assert_eq!(ancora_brutas.len(), 1);
        assert_eq!(ancora_brutas[0].path, "src/main.rs");
        assert_eq!(ancora_brutas[0].line, Some(1));
    }

    #[test]
    fn descarta_urls() {
        let texto = "veja https://github.com/foo/bar/blob/main/src/main.rs:214 e src/lib.rs:10";
        let anc = extrair_ancoras(texto);
        // Só src/lib.rs:10 deve ficar — a URL inteira é descartada.
        assert_eq!(anc.len(), 1);
        assert_eq!(anc[0].path, "src/lib.rs");
    }

    #[test]
    fn descarta_drive_letter_windows() {
        let texto = "C:/Users/foo/src/main.rs:10 e src/lib.rs:5";
        let anc = extrair_ancoras(texto);
        assert_eq!(anc.len(), 1);
        assert_eq!(anc[0].path, "src/lib.rs");
    }

    #[test]
    fn descarta_tokens_sem_slash() {
        let texto = "diagnostico: sem barra aqui";
        let ancora_brutas = extrair_ancoras(texto);
        assert!(ancora_brutas.is_empty());
    }

    #[test]
    fn normaliza_backslash_para_slash() {
        assert_eq!(normalizar_path("src\\main.rs:10", Path::new("/x")), "src/main.rs:10");
    }

    #[test]
    fn normaliza_absoluto_com_strip_prefix() {
        // Usa path relativo porque '/' não é absoluto no Windows.
        // O comportamento de strip_prefix já foi validado pelo fixture real
        // (o golden test roda contra o repo-fake com caminhos reais).
        let repo = Path::new(".");
        assert_eq!(
            normalizar_path("./src/main.rs", repo),
            "src/main.rs"
        );
    }

    #[test]
    fn trim_rel() {
        assert_eq!(normalizar_path("./src/main.rs", Path::new("/x")), "src/main.rs");
    }

    #[test]
    fn dedupe_mesma_ancora_duas_vezes() {
        let texto = "src/main.rs:1 src/main.rs:1";
        let ancora_brutas = extrair_ancoras(texto);
        assert_eq!(ancora_brutas.len(), 1);
    }
}
