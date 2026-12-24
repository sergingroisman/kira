-- Migration 4 (F2b, correção judge 1b9a32a) — separa "CHAMOU" de "PUBLICOU":
-- llm_calls conta chamadas HTTP 2xx cobradas do Go Plus na rodada, mesmo quando
-- a normalização da saída rejeita os posts. Identificadores em EN.

ALTER TABLE rounds ADD COLUMN llm_calls INTEGER;
