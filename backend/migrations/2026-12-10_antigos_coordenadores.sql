-- Migração: lista de antigos coordenadores por núcleo (preenchida pelo script importExcel.js)
-- Executar no SQL Editor do Neon.

ALTER TABLE nucleos
    ADD COLUMN IF NOT EXISTS antigos_coordenadores JSONB DEFAULT '[]'::jsonb;
