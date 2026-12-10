const db = require('../config/db');

// Busca a lista de núcleos no banco para preencher o <select> do frontend
exports.getNucleos = async (req, res) => {
    try {
        const result = await db.query('SELECT id, nome, coordenador, antigos_coordenadores FROM nucleos ORDER BY nome ASC');
        res.json(result.rows);
    } catch (error) {
        console.error('Erro ao buscar núcleos:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};

// Recebe os dados do formulário e salva no banco de dados
exports.submitForm = async (req, res) => {
    const data = req.body;

    // Lista de atividades: [{ atividade, documentos, situacao }], descartando linhas totalmente vazias
    const atividadesDesenvolvidas = (Array.isArray(data.atividades) ? data.atividades : [])
        .map(item => ({
            atividade: (item?.atividade || '').trim(),
            documentos: (item?.documentos || '').trim(),
            situacao: (item?.situacao || '').trim()
        }))
        .filter(item => item.atividade || item.documentos || item.situacao);

    try {
        const query = `
            INSERT INTO formularios (
                nucleo_id, coordenador_selecionado, mudanca_coordenador, antigo_coordenador, situacao, vigencia_inicio, vigencia_fim,
                escopo, atividades_desenvolvidas, procedencia, detalhe_procedencia, originais, especifique_originais,
                genero, outro_genero, outros_dados, detalhe_outros_dados, dados_produzidos, outro_dado_produzido, formatos_digitais,
                dados_pessoais, dados_sensiveis, medidas_eticas, detalhe_outra_medida, titularidade, detalhe_titularidade,
                local_armazenamento, outro_local_armazenamento, responsavel_armazenamento, outro_responsavel_armazenamento,
                condicao_acesso, controle_acesso, outra_medida_seguranca, realiza_backup, periodicidade_backup,
                local_backup, detalhe_local_backup, espaco_armazenamento_valor, espaco_armazenamento_unidade,
                necessidade_ampliacao
            ) VALUES (
                $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
                $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
                $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
                $31, $32, $33, $34, $35, $36, $37, $38, $39, $40
            ) RETURNING id;
        `;

        const espacoValor = data.espacoArmazenamentoValor !== '' && data.espacoArmazenamentoValor !== undefined
            ? data.espacoArmazenamentoValor
            : null;
        const espacoUnidade = espacoValor ? (data.espacoArmazenamentoUnidade || 'GB') : null;
        const periodicidadeBackup = data.realizaBackup === 'Não' ? '' : (data.periodicidadeBackup || '');

        const values = [
            data.nucleoId || null,
            data.coordenadorSelecionado,
            data.mudancaCoordenador || '',
            data.mudancaCoordenador === 'Sim' ? (data.antigoCoordenador || '').trim() : '',
            data.situacao,
            data.vigenciaInicio || null,
            data.vigenciaFim || null,
            data.escopo,
            JSON.stringify(atividadesDesenvolvidas),
            JSON.stringify(data.procedencia || []),
            data.detalheProcedencia,
            JSON.stringify(data.originais || []),
            data.especifiqueOriginais,
            JSON.stringify(data.genero || []),
            data.outroGenero,
            JSON.stringify(data.outrosDados || []),
            data.detalheOutrosDados,
            JSON.stringify(data.dadosProduzidos || []),
            (data.dadosProduzidos || []).includes('Outro') ? data.outroDadoProduzido : '',
            data.formatosDigitais,
            data.dadosPessoais,
            data.dadosSensiveis,
            JSON.stringify(data.medidasEticas || []),
            data.detalheOutraMedida,
            JSON.stringify(data.titularidade || []),
            data.detalheTitularidade,
            JSON.stringify(data.localArmazenamento || []),
            (data.localArmazenamento || []).includes('Outro Local') ? data.outroLocalArmazenamento : '',
            data.responsavelArmazenamento,
            data.responsavelArmazenamento === 'Outro responsável' ? data.outroResponsavelArmazenamento : '',
            data.condicaoAcesso,
            JSON.stringify(data.controleAcesso || []),
            (data.controleAcesso || []).includes('Outra medida de segurança') ? data.outraMedidaSeguranca : '',
            data.realizaBackup,
            periodicidadeBackup,
            JSON.stringify(data.localBackup || []),
            (data.localBackup || []).some(loc => ['Instituição parceira', 'Outra unidade física', 'Outro local'].includes(loc))
                ? data.detalheLocalBackup
                : '',
            espacoValor,
            espacoUnidade,
            data.necessidadeAmpliacao
        ];

        const result = await db.query(query, values);
        res.status(201).json({ message: 'Formulário salvo com sucesso!', id: result.rows[0].id });
    } catch (error) {
        console.error('Erro ao salvar formulário:', error);
        res.status(500).json({ error: 'Erro ao salvar os dados no banco' });
    }
};

// Busca todos os formulários preenchidos, cruzando com o nome do núcleo
// Lista as colunas na ordem do formulário para que a exportação siga a sequência correta
exports.getFormularios = async (req, res) => {
    try {
        const query = `
            SELECT
                f.id,
                n.nome AS nucleo_nome,
                f.coordenador_selecionado,
                f.mudanca_coordenador,
                f.antigo_coordenador,
                f.situacao,
                f.vigencia_inicio,
                f.vigencia_fim,
                f.escopo,
                f.atividades_desenvolvidas,
                f.procedencia,
                f.detalhe_procedencia,
                f.originais,
                f.especifique_originais,
                f.genero,
                f.outro_genero,
                f.outros_dados,
                f.detalhe_outros_dados,
                f.dados_produzidos,
                f.outro_dado_produzido,
                f.formatos_digitais,
                f.dados_pessoais,
                f.dados_sensiveis,
                f.medidas_eticas,
                f.detalhe_outra_medida,
                f.titularidade,
                f.detalhe_titularidade,
                f.local_armazenamento,
                f.outro_local_armazenamento,
                f.responsavel_armazenamento,
                f.outro_responsavel_armazenamento,
                f.condicao_acesso,
                f.controle_acesso,
                f.outra_medida_seguranca,
                f.realiza_backup,
                f.periodicidade_backup,
                f.local_backup,
                f.detalhe_local_backup,
                f.espaco_armazenamento_valor,
                f.espaco_armazenamento_unidade,
                f.necessidade_ampliacao,
                f.criado_em
            FROM formularios f
            LEFT JOIN nucleos n ON f.nucleo_id = n.id
            ORDER BY f.criado_em DESC
        `;
        const result = await db.query(query);
        res.json(result.rows);
    } catch (error) {
        console.error('Erro ao buscar formulários:', error);
        res.status(500).json({ error: 'Erro interno do servidor ao buscar dados' });
    }
};