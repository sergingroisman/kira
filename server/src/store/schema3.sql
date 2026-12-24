-- Migration 3 (F2b) — motor + gatilhos (Feed v0, fatia 2).
-- rounds ganha vínculo com o dossiê (case_id), gatilho real, contagem de posts e
-- de resultados de pesquisa. SQLite exige ALTERs separados (um por coluna);
-- idempotência fica no padrão de migrate.ts (if version < 3). Identificadores
-- em EN (AGENTS §Código 1).

ALTER TABLE rounds ADD COLUMN case_id INTEGER REFERENCES cases(id);
ALTER TABLE rounds ADD COLUMN trigger TEXT NOT NULL DEFAULT 'scheduled';
ALTER TABLE rounds ADD COLUMN posts_count INTEGER;
ALTER TABLE rounds ADD COLUMN research_count INTEGER;
