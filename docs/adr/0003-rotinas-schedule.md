# ADR-0003 · Rotinas (schedule) como gatilho do Feed

## Contexto

F2 = rodada do Feed (pesquisa → reflexão → posts). Decisão do dono (22/12/2026): "a
ideia é o usuário criar as suas agendas" — o gatilho da rodada é agenda CRIADA PELO
USUÁRIO, não cron escondido. O design congelado (ux.md §7.1) batiza o domínio: tela
"Rotinas" ↔ tabela `schedule`. "Rodar agora" manual continua existindo (CLI-first não
morre). Padrão de execução sem overlap: exec daemon do Grok (lease, generation,
inflight).

## Alternativas

a) Tabela `agendas` (rascunho do Hermes): perde para `schedule` — quem batiza é o
   design (§7.1), pela regra do AGENTS.
b) Cron fixo hard-coded (estilo v1: kira-autobuild — confirmado no BUILD-PROGRAM.md da
   main): tira o controle do usuário — contra a decisão do dono.
c) Scheduler externo (cron do OS ou serviço no compose) ou lib de agendamento
   (node-cron etc.): 4º serviço sem necessidade ou dependência que economiza <100
   linhas — contra ADR-5 e persona §2.

## Decisão

1. Tabela `schedule` nasce no schema desde F2:
   id · name · schedule (expressão humanável, ex. "todo dia 07:00") · scope
   (prompt/escopo da rodada) · enabled · created_at · **timezone** (rodada sem tz é
   bug silencioso) · **dedup_key** (evita rodada duplicada ao EDITAR a rotina).
2. Dedup em DOIS níveis (decisão do dono, 22/12): a coluna `dedup_key` da `schedule`
   cobre edição; o at-least-once da RETOMADA vive no nível rodada — tabela `rounds`
   com `UNIQUE (schedule_id, dia-da-rodada)`, posts regeneráveis por rodada.
3. Scheduler interno MINIMAL no server: timer nativo + lock no SQLite — uma rodada por
   rotina, sem overlap (claim com lease, estilo postage_until do v1 como referência de
   conceito, reescrito do zero).
4. "Rodar agora" via botão/post: mesmo caminho de código do agendamento (uma rodada =
   uma execução; o gatilho muda, o motor não).
5. Criar/editar é API-first: `POST /schedule`. UI Rotinas = tela 7 do design (a fazer).

## Consequências

- O schema de F2 já nasce com estado completo: schedule + rounds + lease/inflight ao
  lado de awaiting_approval + generation — sem migração depois.
- Expressão humanável precisa de parser próprio mínimo (sintaxe limitada: frequência +
  horário); cron completo é lista de depois.
- Sem overlap garantido por lock no SQLite: se o server cai no meio da rodada, o lease
  expira e a rodada pode retomar (at-least-once assumido, bloco 5 do trilho).
