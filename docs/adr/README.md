# ADRs do KIRA — índice e **registro de reserva de número**

> **Antes de escrever um ADR novo:** adicione sua linha nesta tabela **no mesmo PR** que
> cria o arquivo. Número reservado na tabela é seu; número não reservado pode ser tomado.
> Assim duas sessões paralelas nunca escolhem o mesmo `NNNN`.

## Regras

1. **Um ADR = um arquivo** `docs/adr/NNNN-titulo-em-kebab.md`, versionado no repo, commitado
   com o código. O histórico do ADR é o `git log` do arquivo, e a discussão é o PR (padrão
   Nygard). Wiki/Discussions/Notion são **espelho de leitura**, nunca a fonte.
2. **Número é imutável** depois de mergeado. Não se renumera, não se reusa, não se apaga:
   ADR que perdeu validade vira `Status: substituído por ADR-NNNN`.
3. **Ordem de numeração = ordem de impacto**, não de chegada: risco de segurança e
   decisões que travam outras (fronteira de dados, autonomia) vêm antes de conveniência.
4. **Reserva no PR**: a linha entra na tabela com `status: proposto` e o número do PR/branch.
   Sem linha na tabela, o PR não é mergeado.
5. **Status**: `proposto` → `aceito` (só humano) → `substituído`. `rejeitado` é válido e fica
   registrado com o motivo (histórico de tentativa é conhecimento).
6. **Teto prático**: até 4 ADRs abertos por onda. Mais que isso é sinal de decisão grande demais
   escondida em documento.

## Índice (ordem de impacto)

| Nº | Título | Status | Onde |
|---|---|---|---|
| 0011 | Sandbox do fix (por que o agente não monta ambiente sozinho) | aceito | `ADR-0011-sandbox-do-fix.md` |
| 0013 | Wiki local em `.kira/wiki` | aceito | `ADR-0013-wiki.md` |
| 0014 | Dashboard statui (TUI read-only) | aceito | `ADR-0014-dashboard-statui.md` |
| 0015 | Contexto: retrieval antes do modelo | aceito | `ADR-0015-contexto-retrieval-first.md` |
| 0016 | CLI-first, LLM-last (allowlist de chamadas) | aceito | `ADR-0016-cli-first-llm-last.md` |
| 0017 | Autonomia por loop + `awaiting_approval` | aceito | `ADR-0017-autonomia-awaiting-approval.md` |
| 0018 | Gate M2 medido por `kira triage --eval` | aceito | `ADR-0018-gate-m2-triage-eval.md` |
| 0019 | Copilot por spawn; Ollama como default local | aceito | `ADR-0019-copilot-spawn-ollama-default.md` |
| 0020 | Foundry BYOK: fronteira de dados e auth | aceito | `ADR-0020-foundry-byok.md` |
| 0021 | Índice de retrieval FTS5 (bm25), não embeddings | aceito | `ADR-0021-retrieval-index.md` |
| 0022 | Organização por domínio agora, camadas depois | aceito | `ADR-0022-organizacao-por-dominio.md` |
| 0023 | Gitingest: o que vale trazer (BOM/UTF-16, ignorados, orçamentos) | proposto | `ADR-0023-gitingest-reaproveitamento.md` |
| **0024** | **Guardrails v2: injeção invisível (zero-width/bidi) + bloco delimitado no prompt** | **implementado** (R1 #55, R2 #56) — aguarda aceite do dono | `ADR-0024-guardrails-invisiveis-prompt-v2.md` |
| **0025** | **`kira setup` ensina: aula do PAT, menu com pular, validação na hora** | **implementado** (#52) — aguarda aceite do dono | `ADR-0025-setup-teaches.md` |
| **0026** | **Probe suite de segurança no `cargo test`** | **implementado** (#58) — aguarda aceite do dono | `ADR-0026-probe-suite-seguranca.md` |
| **0027** | **Tech Leads Club: piso de guardas, lições e custódia de prompt** | **proposto** — aguarda aval do dono | `ADR-0027-techleads-piso-guards-licoes-custodia.md` |
| **0028** | **Cache de raciocínio e economia medida (ledger, cache-wiki, barra de qualidade)** | **proposto** — aguarda selo do dono (D1–D12 não seladas) | `ADR-0028-cache-raciocinio-e-economia-medida.md` |
| **0029** | **Vocabulário dos comandos (mix arquétipos + lore)** | **reservado** — aguarda decisão | `kira-comandos-naming.md` (fora do repo até virar ADR) |
| **0030** | **Local-first: integrações são capacidades, não pré-requisitos** | **proposto** — aguarda aceite do dono | `ADR-0030-local-first-capacidades.md` |
| **0033** | **Dashboard: leitura por padrão, execução só com confirmação explícita** | **implementado** — aguarda aceite do dono | `ADR-0033-dashboard-execucao-confirmada.md` |
| **0034** | **`kira setup` com wizard de tela cheia sobre o mesmo motor de texto** | **implementado** — aguarda aceite do dono | `ADR-0034-setup-wizard.md` |
| **0035** | **Foundry configurável pelo `kira setup` (formulário inline, chave no keyring)** | **implementado** — aguarda aceite do dono | `ADR-0035-foundry-no-setup.md` |
| **0036** | **Camada visual do TUI: nativo do ratatui primeiro, dependência depois** | **implementado** — aguarda aceite do dono | `ADR-0036-tui-visual-nativo-sem-dependencia.md` |
| **0037** | **Resumo em cartões: chip vem da trilha, spinner só com filho vivo** | **proposto** — aguarda aval do dono | `ADR-0037-resumo-em-cartoes.md` |
| **0038** | **Ingestão, digestão e emissão: do repositório ao post** (denylist multi-stack, `post`/`outbox`/`turn`/`phase`, idioma por instalação, Ollama primeiro) | **proposto** — decisões do dono 12–13/Nov, aguarda selo | `ADR-0038-ingestao-digestao-emissao.md` |
| **0039** | **Nomenclatura canônica (um nome por conceito)** — linha adicionada retroativamente; o arquivo existia desde o merge sem registro aqui | **aceito** (13/Nov/2026, decisões do dono) | `ADR-0039-nomenclatura.md` |
| **0040** | **Hugging Face é CATÁLOGO de GGUF via Ollama, nunca runtime de inferência** (sem candle/llama-cpp/hf-hub no binário; consentimento+disco no pull; gate de admissão com piso Q4_K_M) | **proposto** — aguarda aceite do dono | `ADR-0040-hugging-face-catalogo-gguf.md` |
| **0041** | **Wiki do KIRA: fonte viva local + espelho público `docs/kira-wiki/` + GitHub Wiki (1 clique do dono)** | **aceito** — decisão do dono 14/Nov | `ADR-0041-wiki-kira-fonte-local-espelho-publico.md` |
| **0047** | **WezTerm como terminal host do KIRA (`kira term` + config + mux registrado)** | **proposto** — aguarda aceite do dono | `ADR-0047-wezterm-terminal-host.md` |
| **0048** | **Arte do mascote no terminal: grade 16 × 15 aprovada em meio-bloco, 7 bits no `KIRA_GLYPHS=ascii`** | **implementado** — aguarda aceite do dono | `ADR-0048-arte-do-mascote-em-grade.md` |
| **0049** | **Feed: agrupamento por dia, pendência é filtro (não tela), laranja como forma no creme e texto no escuro** | **aceito** — decisão do dono 22/Dez (form do design) | `ADR-0049-trilha-agrupamento-e-acento.md` |

## O que **não** é ADR aqui

- Plano de onda (vai em `docs/roadmap-prs.md`), relatório de engenharia reversa
  (`docs/*-vale-trazer.md`) e proposta de produto. ADR é **decisão** com alternativa
  rejeitada e consequência declarada.

## Para sessões paralelas (OpenCode e afins)

```bash
git pull                      # traga o índice atualizado
grep -n 'reservado\|proposto' docs/adr/README.md   # veja o que já está tomado
# escolha o MENOR número livre, adicione sua linha + o arquivo no MESMO PR
```
