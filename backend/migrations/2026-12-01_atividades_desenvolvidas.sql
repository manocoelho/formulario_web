-- Migração: divide "Atividades desenvolvidas" em pares (atividade + documentos provenientes)
-- Executar no SQL Editor do Neon.

-- 1) Nova coluna com a lista de atividades no formato:
--    [{"atividade": "...", "documentos": "..."}, ...]
ALTER TABLE formularios
    ADD COLUMN IF NOT EXISTS atividades_desenvolvidas JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2) Copia os dados antigos (texto livre da coluna "atividades") para a nova estrutura,
--    para que os formulários já enviados não percam a informação.
UPDATE formularios
SET atividades_desenvolvidas = jsonb_build_array(
        jsonb_build_object('atividade', atividades, 'documentos', '')
    )
WHERE atividades IS NOT NULL
  AND btrim(atividades) <> ''
  AND atividades_desenvolvidas = '[]'::jsonb;

-- 3) (Opcional) Depois de conferir que os dados foram migrados corretamente,
--    a coluna antiga pode ser removida:
-- ALTER TABLE formularios DROP COLUMN atividades;
