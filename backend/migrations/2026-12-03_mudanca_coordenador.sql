-- Migração: adiciona os campos de mudança de coordenador
-- Executar no SQL Editor do Neon.

ALTER TABLE formularios
    ADD COLUMN IF NOT EXISTS mudanca_coordenador VARCHAR(10) DEFAULT '',
    ADD COLUMN IF NOT EXISTS antigo_coordenador TEXT DEFAULT '';
