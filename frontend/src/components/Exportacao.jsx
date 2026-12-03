import React, { useState, useEffect } from 'react';
import XLSX from 'xlsx-js-style';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { FileSpreadsheet, FileText, FileDown } from 'lucide-react';

const ROTULOS_CAMPOS = {
  id: 'ID',
  nucleo_nome: 'Nome do Núcleo',
  coordenador_selecionado: 'Coordenador(a)',
  mudanca_coordenador: 'Houve mudança de Coordenador?',
  antigo_coordenador: 'Antigo Coordenador',
  situacao: 'Situação do Núcleo',
  vigencia_inicio: 'Vigência (Início)',
  vigencia_fim: 'Vigência (Fim)',
  escopo: 'Escopo',
  atividades_desenvolvidas: 'Atividades Desenvolvidas e Documentos Produzidos',
  procedencia: 'Procedência dos Documentos/Dados',
  detalhe_procedencia: 'Detalhamento da Procedência',
  originais: 'Existência das Fontes Originais',
  especifique_originais: 'Especificação das Fontes Originais',
  genero: 'Gênero dos Documentos',
  outro_genero: 'Outro Gênero Documental',
  outros_dados: 'Outros Tipos de Dados Coletados',
  detalhe_outros_dados: 'Detalhamento dos Outros Dados',
  dados_produzidos: 'Dados/Documentos Produzidos pelo Núcleo',
  outro_dado_produzido: 'Outro Dado Produzido',
  formatos_digitais: 'Formatos dos Objetos Digitais',
  dados_pessoais: 'Existência de Dados Pessoais',
  dados_sensiveis: 'Enquadram-se como Sensíveis',
  medidas_eticas: 'Medidas Adotadas para Questões Éticas',
  detalhe_outra_medida: 'Outra Medida Ética',
  titularidade: 'Titularidade dos Direitos',
  detalhe_titularidade: 'Detalhamento da Titularidade',
  local_armazenamento: 'Local de Armazenamento',
  outro_local_armazenamento: 'Outro Local de Armazenamento',
  responsavel_armazenamento: 'Responsável pelo Armazenamento',
  outro_responsavel_armazenamento: 'Outro Responsável pelo Armazenamento',
  condicao_acesso: 'Condição de Acesso aos Dados',
  controle_acesso: 'Medidas de Controle de Acesso e Segurança',
  outra_medida_seguranca: 'Outra Medida de Segurança',
  realiza_backup: 'Realiza Backup',
  periodicidade_backup: 'Periodicidade do Backup',
  local_backup: 'Local do Backup',
  detalhe_local_backup: 'Detalhamento do Local do Backup',
  espaco_armazenamento_valor: 'Espaço Utilizado (Valor)',
  espaco_armazenamento_unidade: 'Espaço Utilizado (Unidade)',
  necessidade_ampliacao: 'Necessidade de Ampliação',
  criado_em: 'Data do Registo'
};

const formatarDataISO = (valor, incluirHora = false) => {
  if (!valor) return '';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return String(valor);
  return incluirHora
    ? data.toLocaleString('pt-BR')
    : data.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
};

export default function Exportacao() {
  const [dados, setDados] = useState([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL}/api/formularios`)
      .then(res => res.json())
      .then(data => {
        const dadosFormatados = data.map(item => {
          const formatado = { ...item };
          Object.keys(formatado).forEach(key => {
            if (key === 'atividades_desenvolvidas' && Array.isArray(formatado[key])) {
              // Formata a lista de atividades de forma legível na planilha e no PDF
              formatado[key] = formatado[key]
                .map((a, i) => `${i + 1}) Atividade: ${a.atividade || '-'} | Documento produzido: ${a.documentos || '-'} | Situação/Estágio: ${a.situacao || '-'}`)
                .join('\n');
            } else if (Array.isArray(formatado[key])) {
              formatado[key] = formatado[key].join(', ');
            } else if (key === 'vigencia_inicio' || key === 'vigencia_fim') {
              formatado[key] = formatarDataISO(formatado[key], false);
            } else if (key === 'criado_em') {
              formatado[key] = formatarDataISO(formatado[key], true);
            } else if (typeof formatado[key] === 'object' && formatado[key] !== null) {
              formatado[key] = JSON.stringify(formatado[key]);
            }
          });
          return formatado;
        });
        setDados(dadosFormatados);
        setCarregando(false);
      })
      .catch(err => {
        console.error("Erro ao buscar dados para exportação:", err);
        setCarregando(false);
      });
  }, []);

  const exportToExcel = () => {
    if (dados.length === 0) return alert('Nenhum dado para exportar.');

    const worksheet = XLSX.utils.json_to_sheet(dados);
    const colunas = Object.keys(dados[0]);

    // Largura ideal por coluna baseada na maior linha de texto (respeitando quebras \n)
    const largurasColunas = colunas.map(col => {
      const maiorLinha = Math.max(
        col.length,
        ...dados.map(row => {
          const valor = String(row[col] ?? '');
          return Math.max(0, ...valor.split('\n').map(l => l.length));
        })
      );
      return Math.min(Math.max(maiorLinha + 4, 14), 60);
    });
    worksheet['!cols'] = largurasColunas.map(wch => ({ wch }));

    // Altura dinâmica por linha para evitar corte de texto quando há quebra de linha
    const alturasLinhas = [{ hpt: 28 }];
    dados.forEach(row => {
      let maxLinhasVisuais = 1;
      colunas.forEach((col, cIdx) => {
        const texto = String(row[col] ?? '');
        if (!texto) return;
        const larguraUtil = Math.max(largurasColunas[cIdx] - 2, 1);
        const linhasTexto = texto.split('\n').reduce((total, paragrafo) => {
          return total + Math.max(1, Math.ceil(paragrafo.length / larguraUtil));
        }, 0);
        if (linhasTexto > maxLinhasVisuais) maxLinhasVisuais = linhasTexto;
      });
      alturasLinhas.push({ hpt: Math.max(24, maxLinhasVisuais * 16 + 8) });
    });
    worksheet['!rows'] = alturasLinhas;

    // Aplica estilo de justificação, quebra de texto automática e bordas nas células
    const bordaPadrao = {
      top: { style: 'thin', color: { rgb: 'D1D5DB' } },
      bottom: { style: 'thin', color: { rgb: 'D1D5DB' } },
      left: { style: 'thin', color: { rgb: 'D1D5DB' } },
      right: { style: 'thin', color: { rgb: 'D1D5DB' } }
    };

    const range = XLSX.utils.decode_range(worksheet['!ref']);
    for (let R = range.s.r; R <= range.e.r; R++) {
      for (let C = range.s.c; C <= range.e.c; C++) {
        const ref = XLSX.utils.encode_cell({ r: R, c: C });
        if (!worksheet[ref]) worksheet[ref] = { t: 's', v: '' };

        if (R === 0) {
          worksheet[ref].s = {
            font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
            fill: { fgColor: { rgb: '1E3A8A' } },
            alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
            border: bordaPadrao
          };
        } else {
          worksheet[ref].s = {
            font: { sz: 10, color: { rgb: '1F2937' } },
            alignment: { horizontal: 'justify', vertical: 'top', wrapText: true },
            border: bordaPadrao
          };
        }
      }
    }

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Diagnósticos");
    XLSX.writeFile(workbook, 'fcja_diagnosticos_pesquisa.xlsx');
  };

  const gerarPDFRegistros = (registros, nomeArquivo) => {
    if (registros.length === 0) return alert('Nenhum dado para exportar.');

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    registros.forEach((row, index) => {
      if (index > 0) doc.addPage();

      doc.setFontSize(14);
      doc.setTextColor(30, 58, 138);
      doc.text('Diagnóstico da Documentação e dos Dados de Pesquisa — FCJA', 14, 16);

      doc.setFontSize(10);
      doc.setTextColor(75, 85, 99);
      doc.text(`Formulário #${row.id} — ${row.nucleo_nome || 'Núcleo não informado'}`, 14, 22);

      const linhasTabela = Object.keys(row).map(key => [
        ROTULOS_CAMPOS[key] || key,
        row[key] !== null && row[key] !== undefined && String(row[key]).trim() !== ''
          ? String(row[key])
          : '-'
      ]);

      autoTable(doc, {
        startY: 27,
        head: [['Campo', 'Resposta']],
        body: linhasTabela,
        theme: 'grid',
        styles: {
          fontSize: 9,
          cellPadding: 3,
          overflow: 'linebreak',
          halign: 'justify',
          valign: 'top',
          textColor: [31, 41, 55]
        },
        headStyles: {
          fillColor: [30, 58, 138],
          textColor: 255,
          fontStyle: 'bold',
          halign: 'left'
        },
        columnStyles: {
          0: { cellWidth: 65, fontStyle: 'bold', halign: 'left', fillColor: [243, 244, 246] },
          1: { cellWidth: 'auto', halign: 'justify' }
        },
        margin: { left: 14, right: 14, bottom: 14 }
      });
    });

    doc.save(nomeArquivo);
  };

  const exportToPDF = () => {
    gerarPDFRegistros(dados, 'fcja_diagnosticos_pesquisa.pdf');
  };

  const exportToCSV = () => {
    if (dados.length === 0) return alert('Nenhum dado para exportar.');
    
    // Alterado o separador de vírgula para ponto e vírgula (padrão do Excel em PT)
    const separador = ';';
    const cabecalhos = Object.keys(dados[0]).join(separador);
    
    const linhas = dados.map(row => 
      Object.values(row).map(val => {
        // Trata textos nulos e escapa aspas duplas de forma segura
        const texto = String(val || '').replace(/"/g, '""');
        // Envolve todos os valores em aspas para garantir que textos com parágrafos não quebrem o ficheiro
        return `"${texto}"`;
      }).join(separador)
    ).join('\n');
    
    const csvContent = cabecalhos + '\n' + linhas;
    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' });
    
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'fcja_diagnosticos_pesquisa.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (carregando) return <div className="p-8 text-center text-gray-500">A carregar base de dados...</div>;

  return (
    <div className="max-w-6xl mx-auto">
      <h1 className="text-3xl font-bold mb-2 text-blue-900">Exportação de Dados</h1>
      <p className="text-gray-600 mb-8 pb-4 border-b">Descarregue a base de dados completa do diagnóstico para análise externa.</p>

      {/* Botões de Ação */}
      <div className="flex flex-col sm:flex-row gap-4 mb-8">
        <button 
          onClick={exportToExcel}
          className="flex-1 flex items-center justify-center gap-3 bg-green-600 hover:bg-green-700 text-white p-4 rounded-lg font-bold text-lg transition-colors shadow-sm"
        >
          <FileSpreadsheet size={24} />
          Exportar para Excel (.xlsx)
        </button>
        
        <button 
          onClick={exportToCSV}
          className="flex-1 flex items-center justify-center gap-3 bg-blue-600 hover:bg-blue-700 text-white p-4 rounded-lg font-bold text-lg transition-colors shadow-sm"
        >
          <FileText size={24} />
          Exportar para CSV
        </button>

        <button 
          onClick={exportToPDF}
          className="flex-1 flex items-center justify-center gap-3 bg-red-600 hover:bg-red-700 text-white p-4 rounded-lg font-bold text-lg transition-colors shadow-sm"
        >
          <FileDown size={24} />
          Exportar para PDF
        </button>
      </div>

      {/* Prévia da Tabela */}
      <div className="bg-white rounded-lg shadow-md border overflow-hidden">
        <div className="bg-gray-50 p-4 border-b flex justify-between items-center">
          <h2 className="text-lg font-bold text-gray-800">Prévia dos Dados</h2>
          <span className="text-sm bg-blue-100 text-blue-800 py-1 px-3 rounded-full font-semibold">
            {dados.length} registos encontrados
          </span>
        </div>
        
        <div className="overflow-x-auto h-96">
          <table className="w-full text-left border-collapse whitespace-nowrap">
            <thead className="sticky top-0 bg-gray-100 shadow-sm">
              <tr className="text-gray-600 text-sm">
                <th className="p-4 border-b font-semibold">ID</th>
                <th className="p-4 border-b font-semibold">Núcleo</th>
                <th className="p-4 border-b font-semibold">Coordenador(a)</th>
                <th className="p-4 border-b font-semibold">Situação</th>
                <th className="p-4 border-b font-semibold">Data do Registo</th>
                <th className="p-4 border-b font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {dados.length > 0 ? (
                dados.map((row) => (
                  <tr key={row.id} className="hover:bg-gray-50 border-b">
                    <td className="p-4 text-sm font-medium text-gray-900">#{row.id}</td>
                    <td className="p-4 text-sm text-gray-600">{row.nucleo_nome || 'N/A'}</td>
                    <td className="p-4 text-sm text-gray-600">{row.coordenador_selecionado}</td>
                    <td className="p-4 text-sm">
                      <span className={`px-2 py-1 rounded-full text-xs font-bold ${row.situacao === 'Em atividade' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                        {row.situacao}
                      </span>
                    </td>
                    <td className="p-4 text-sm text-gray-500">
                      {row.criado_em || '-'}
                    </td>
                    <td className="p-4 text-sm text-right">
                      <button
                        type="button"
                        onClick={() => gerarPDFRegistros([row], `fcja_diagnostico_${row.id}.pdf`)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded transition-colors"
                      >
                        <FileDown size={14} />
                        PDF
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="p-8 text-center text-gray-500">
                    A base de dados de diagnósticos está vazia.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}