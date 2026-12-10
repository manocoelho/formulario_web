const xlsx = require('xlsx');
const path = require('path');
const db = require('../config/db');

// Sincroniza a tabela "nucleos" com a planilha SEM apagar dados.
//  - Núcleo já existente (comparado pelo nome): atualiza coordenador e antigos coordenadores.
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

// Remove anotações entre parênteses, ex.: "(2024-2025)" ou "(atual)"
const semParenteses = (texto) => limpar(String(texto).replace(/\([^)]*\)/g, ''));

// Quando a planilha lista o histórico de coordenadores (separados por ";" ou "/"),
// o marcado como "(atual)" é o coordenador vigente e os demais são os antigos.
// Os antigos aparecem como sugestões no campo "Houve mudança de Coordenador?".
const separarCoordenadores = (texto) => {
    const valor = limpar(texto);
    const partes = valor.split(/[;/]/).map(p => p.trim()).filter(Boolean);
    const atual = partes.find(p => /\(atual\)/i.test(p));
    if (!atual) return { coordenador: valor, antigos: [] };
    return {
        coordenador: semParenteses(atual),
        antigos: partes.filter(p => p !== atual).map(semParenteses).filter(Boolean)
    };
};

async function sincronizarNucleos() {
    try {
        const filePath = path.join(__dirname, '../../Núcleos do projeto (2022 a 2026).xlsx');
        console.log('Lendo o arquivo Excel...');
        const workbook = xlsx.readFile(filePath);
        const sheet = workbook.Sheets[workbook.SheetNames[0]];

        // { range: 1 } pula a primeira linha (título) e usa a segunda como cabeçalho
        const linhas = xlsx.utils.sheet_to_json(sheet, { range: 1 })
            .map(row => ({ nome: limpar(row['Núcleo']), ...separarCoordenadores(row['Coordenador(a)']) }))
            .filter(row => row.nome);

        const { rows: existentes } = await db.query('SELECT id, nome, coordenador, antigos_coordenadores FROM nucleos');
        const porNome = new Map(existentes.map(n => [limpar(n.nome), n]));

        const inserir = [];
        const atualizar = [];
        for (const linha of linhas) {
            const atual = porNome.get(linha.nome);
            if (!atual) {
                inserir.push(linha);
                continue;
            }
            porNome.delete(linha.nome);

            // Coordenador vazio na planilha não sobrescreve o valor do banco
            const novoCoordenador = linha.coordenador || atual.coordenador;
            if (!linha.coordenador) {
                console.log(`[AVISO] Coordenador vazio na planilha (mantido no banco: "${atual.coordenador}"): ${linha.nome}`);
            }
            const antigosAtuais = Array.isArray(atual.antigos_coordenadores) ? atual.antigos_coordenadores : [];
            const mudouCoordenador = novoCoordenador !== limpar(atual.coordenador);
            const mudouAntigos = JSON.stringify(linha.antigos) !== JSON.stringify(antigosAtuais);

            if (mudouCoordenador || mudouAntigos) {
                atualizar.push({
                    id: atual.id, nome: linha.nome,
                    de: atual.coordenador, para: novoCoordenador,
                    antigosDe: antigosAtuais, antigosPara: linha.antigos
                });
            }
        }

        console.log(`\nPlanilha: ${linhas.length} núcleos | Banco: ${existentes.length} núcleos\n`);
        atualizar.forEach(a => console.log(
            `[ATUALIZAR] #${a.id} ${a.nome}\n` +
            `    coordenador: ${a.de}  ->  ${a.para}\n` +
            `    antigos:     [${a.antigosDe.join(', ')}]  ->  [${a.antigosPara.join(', ')}]`
        ));
        inserir.forEach(i => console.log(
            `[NOVO] ${i.nome}\n    coordenador: ${i.coordenador || 'Não informado'}\n    antigos: [${i.antigos.join(', ')}]`
        ));
        porNome.forEach(n => console.log(`[SÓ NO BANCO - não removido] #${n.id} ${n.nome}`));
        if (!atualizar.length && !inserir.length) console.log('Nenhuma alteração necessária.');

        if (!APLICAR) {
            console.log('\nSimulação concluída. Para gravar no banco, rode novamente com --aplicar');
            return;
        }

        for (const a of atualizar) {
            await db.query(
                'UPDATE nucleos SET coordenador = $1, antigos_coordenadores = $2 WHERE id = $3',
                [a.para, JSON.stringify(a.antigosPara), a.id]
            );
        }
        for (const i of inserir) {
            await db.query(
                'INSERT INTO nucleos (nome, coordenador, antigos_coordenadores) VALUES ($1, $2, $3)',
                [i.nome, i.coordenador || 'Não informado', JSON.stringify(i.antigos)]
            );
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
