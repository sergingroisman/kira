# ADR-0006 · Runtime nativo primeiro (Windows); Docker como distribuição opcional

## Contexto

O dono decidiu (22/12): instalação VIA DOCKER, rodando local dentro da pasta do
projeto-alvo. Fato novo verificado no mesmo dia: a máquina real do dono é Windows
SEM Docker e SEM WSL — e o VPS de execução também não tem Docker. A decisão não
sobrevive ao hardware: não existe máquina onde o compose rode hoje. O v1 já roda
nativo no Windows do dono (Rust + Ollama na RTX 2060) — a viabilidade nativa é
prova, não hipótese.

## Alternativas

a) Instalar Docker Desktop (WSL2 no Windows Home / Hyper-V no Pro): mantém o plano
   original, mas instala infraestrutura pesada numa máquina que já carrega
   Ollama/GPU, e adia o início do v3 para depois da instalação.
b) Nativo primeiro (decisão): Bun + Rust nativos no Windows (Git Bash como shell);
   Docker vira alvo de DISTRIBUIÇÃO opcional, revivível quando houver servidor.
   O isolamento que o container dava já vem do desenho (bin spawnado em processo
   próprio, server separado, web estática) — a lição REA: o isolamento vem do
   processo; o container era a embalagem.

## Decisão

1. O v3 roda NATIVO na máquina do dev: `bun` (server + web) e `cargo run -p kira`
   (bin), estado em `.kira/` local. Git Bash é o shell dos scripts (sem WSL).
2. A sonda R0 é NATIVA: build do bin v1 (referência, da main), duas rodadas de
   `triage --file` byte a byte (determinismo), WAL no filesystem local (NTFS).
3. Docker sai do caminho crítico: `docker/` e compose viram item da lista de depois,
   revividos por nova ADR quando houver destino de distribuição (servidor ou dev
   sem toolchain).
4. F0 sobe sem compose: gates nativos (`bun test`, `cargo test`).

## Consequências

- A sonda original (determinismo host×container em debian:slim) fica ARQUIVADA —
  o risco de container só existe quando o container volta.
- Instalação para outros devs tem mais passos (toolchain), mas é o modelo do v1 —
  o dono é hoje o único alvo.
- `install-check`/`e2e` do CI do v1 não se aplicam à branch (v3 evolui o seu).
- Persona §8 (versões lockadas) fica mais importante sem container: o dev nativo
  tem a versão da SUA máquina — o repo locka tudo que pode.

## Adendo do dono (22/12/2026, 2ª rodada) — prova em container: ADIADA, não descartada

A sonda em debian:slim não foi arquivada em silêncio. Registro explícito:

1. **A decisão de runtime nativo foi do dono** (opção B confirmada na rodada 22/12) —
   proposta do Hermes, escolha do dono, com o fato no centro: a máquina real não tem
   Docker nem WSL.
2. **A prova do produto em container fica ADIADA até o container v3 existir** — a
   sonda original (determinismo host×container em debian:slim) volta junto com a
   via de distribuição em Docker, quando ela for reativada por nova ADR. Instalação
   v3 via Docker segue sendo decisão firmada do dono como ALVO de distribuição;
   o que mudou é a ORDEM (nativo primeiro), não o alvo.
3. **Em dev local, a R0b1 valida o bin puro** (build nativo, determinismo via
   `tests/golden.rs`, WAL no filesystem local) — e é suficiente para o fluxo
   ponta a ponta da F1.
