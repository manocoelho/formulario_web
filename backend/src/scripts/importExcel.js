const xlsx = require('xlsx');
const path = require('path');
const db = require('../config/db');

// Sincroniza a tabela "nucleos" com a planilha SEM apagar dados.
//  - Núcleo já existente (comparado pelo nome): atualiza o coordenador.
//  - Núcleo novo: insere.
//  - Núcleo que está no banco mas não na planilha: apenas avisa (não remove,
//    pois pode estar vinculado a formulários já enviados).
//
// Uso:
//   node src/scripts/importExcel.js            -> simulação (mostra o que mudaria)
//   node src/scripts/importExcel.js --aplicar  -> grava as alterações no Neon

const APLICAR = process.argv.includes('--aplicar');

// Remove quebras de linha e espaços duplicados/sobrando
const limpar = (texto) => String(texto ?? '').replace(/\s+/g, ' ').trim();

// Quando a planilha lista o histórico de coordenadores (separados por ";" ou "/"),
// grava apenas o marcado como "(atual)". Os antigos são informados no formulário
// pelo campo "Houve mudança de Coordenador?".
const coordenadorAtual = (texto) => {
    const valor = limpar(texto);
    const partes = valor.split(/[;/]/).map(p => p.trim()).filter(Boolean);
    const atual = partes.find(p => /\(atual\)/i.test(p));
    return atual ? limpar(atual.replace(/\(atual\)/i, '')) : valor;
};

async function sincronizarNucleos() {
    try {
        const filePath = path.join(__dirname, '../../Núcleos do projeto (2022 a 2026).xlsx');
        console.log('Lendo o arquivo Excel...');
        const workbook = xlsx.readFile(filePath);
        const sheet = workbook.Sheets[workbook.SheetNames[0]];

        // { range: 1 } pula a primeira linha (título) e usa a segunda como cabeçalho
        const linhas = xlsx.utils.sheet_to_json(sheet, { range: 1 })
            .map(row => ({ nome: limpar(row['Núcleo']), coordenador: coordenadorAtual(row['Coordenador(a)']) }))
            .filter(row => row.nome);

        const { rows: existentes } = await db.query('SELECT id, nome, coordenador FROM nucleos');
        const porNome = new Map(existentes.map(n => [limpar(n.nome), n]));

        const inserir = [];
        const atualizar = [];
        for (const linha of linhas) {
            const atual = porNome.get(linha.nome);
            if (!atual) {
                inserir.push(linha);
            } else {
                porNome.delete(linha.nome);
                // Coordenador vazio na planilha não sobrescreve o valor do banco
                if (linha.coordenador && linha.coordenador !== limpar(atual.coordenador)) {
                    atualizar.push({ id: atual.id, nome: linha.nome, de: atual.coordenador, para: linha.coordenador });
                } else if (!linha.coordenador) {
                    console.log(`[AVISO] Coordenador vazio na planilha (mantido no banco: "${atual.coordenador}"): ${linha.nome}`);
                }
            }
        }

        console.log(`\nPlanilha: ${linhas.length} núcleos | Banco: ${existentes.length} núcleos\n`);
        atualizar.forEach(a => console.log(`[ATUALIZAR] #${a.id} ${a.nome}\n    de:   ${a.de}\n    para: ${a.para}`));
        inserir.forEach(i => console.log(`[NOVO] ${i.nome}\n    coordenador: ${i.coordenador || 'Não informado'}`));
        porNome.forEach(n => console.log(`[SÓ NO BANCO - não removido] #${n.id} ${n.nome}`));
        if (!atualizar.length && !inserir.length) console.log('Nenhuma alteração necessária.');

        if (!APLICAR) {
            console.log('\nSimulação concluída. Para gravar no banco, rode novamente com --aplicar');
            return;
        }

        for (const a of atualizar) {
            await db.query('UPDATE nucleos SET coordenador = $1 WHERE id = $2', [a.para, a.id]);
        }
        for (const i of inserir) {
            await db.query('INSERT INTO nucleos (nome, coordenador) VALUES ($1, $2)', [i.nome, i.coordenador || 'Não informado']);
        }
        console.log(`\nConcluído! ${atualizar.length} atualizados, ${inserir.length} inseridos.`);
    } catch (error) {
        console.error('Erro ao sincronizar a planilha:', error);
        process.exitCode = 1;
    } finally {
        process.exit();
    }
}

sincronizarNucleos();
