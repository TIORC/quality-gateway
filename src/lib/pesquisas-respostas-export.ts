/**
 * Respostas de uma pesquisa de satisfação exportadas em Excel (.xlsx) ou PDF.
 *
 * Visual: azul, amarelo e branco, com a logo da Orcoma e o nome do sistema.
 * O PDF usa a caixa de impressão do navegador ("Salvar como PDF"). O Excel é gerado
 * com ExcelJS e tem duas abas: "Respostas" (tabela com filtros e indicadores no topo)
 * e "Resumo" (totais, médias, NPS e distribuição de cada pergunta).
 */

import type { Workbook, Worksheet } from "exceljs";
import { apurarNps } from "@/lib/nps";
import {
  TIPOS_COM_OPCOES,
  type ModeloPesquisa,
  type PerguntaModelo,
  type RespostaModelo,
} from "@/lib/pesquisas-modelos";
import { esc } from "@/lib/projetos-pdf";

const NOME_SISTEMA = "Gestão da Qualidade";
const LOGO_PATH = "/logo-orcoma-branca.png";

// Paleta do sistema: azul, amarelo e branco.
const AZUL_ESCURO = "FF1E3A8A";
const AZUL = "FF2563EB";
const AZUL_CLARO = "FFEFF6FF";
const AZUL_BORDA = "FFBFDBFE";
const AMARELO = "FFFACC15";
const AMARELO_CLARO = "FFFEF9C3";
const BRANCO = "FFFFFFFF";
const TEXTO = "FF0F172A";
const CINZA = "FF475569";

type Celula = string | number;
type ValorResposta = number | string | string[] | undefined;

function formatarValor(valor: number | string | string[] | undefined): string {
  const texto = Array.isArray(valor) ? valor.join(", ") : valor === undefined ? "" : String(valor);
  return texto || "—";
}

/** Cabeçalhos: carimbo e cada pergunta numerada, como na tela. */
function cabecalhos(modelo: ModeloPesquisa): string[] {
  return [
    "Carimbo de data/hora",
    ...modelo.perguntas.map((pergunta, indice) => `${indice + 1} - ${pergunta.texto}`),
  ];
}

/** Linhas da planilha. Notas numéricas ficam como número, para o Excel calcular. */
function linhas(modelo: ModeloPesquisa, respostas: RespostaModelo[]): Celula[][] {
  return respostas.map((resposta) => [
    new Date(resposta.criadoEm).toLocaleString("pt-BR"),
    ...modelo.perguntas.map((pergunta): Celula => {
      const valor = resposta.respostas[pergunta.id];
      return typeof valor === "number" ? valor : formatarValor(valor);
    }),
  ]);
}

function nomeDoArquivo(modelo: ModeloPesquisa, extensao: string): string {
  const base = modelo.titulo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  const data = new Date().toISOString().slice(0, 10);
  return `respostas-${base || "pesquisa"}-${data}.${extensao}`;
}

function geradoEm(): string {
  return new Date().toLocaleString("pt-BR");
}

/* ----------------------------------------------------------------------------- */
/* PDF                                                                            */
/* ----------------------------------------------------------------------------- */

const CSS_PDF = `
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0F172A; margin: 0; font-size: 9px; }
  .topo { background: #1E3A8A; color: #FFFFFF; padding: 12px 16px 0; }
  .topo img { height: 44px; display: block; }
  .sistema { color: #FACC15; font-weight: 700; font-size: 15px; letter-spacing: .08em; text-transform: uppercase; padding: 8px 0 12px; }
  .faixa { height: 6px; background: #FACC15; }
  .titulo { color: #1E3A8A; font-size: 16px; font-weight: 700; margin: 12px 0 2px; }
  .meta { color: #475569; font-size: 10px; margin-bottom: 10px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  th { background: #2563EB; color: #FFFFFF; text-align: left; padding: 6px 5px; font-size: 9px; border-bottom: 3px solid #FACC15; vertical-align: bottom; }
  td { padding: 5px; border-bottom: 1px solid #BFDBFE; vertical-align: top; white-space: pre-wrap; }
  tbody tr:nth-child(even) td { background: #EFF6FF; }
  tr { page-break-inside: avoid; }
  .rodape { margin-top: 10px; font-size: 9px; color: #1E3A8A; border-top: 2px solid #FACC15; padding-top: 5px; }
`;

/** Escreve a planilha em PDF na janela já aberta e dispara a impressão. */
export function exportarRespostasPdf(
  janela: Window,
  modelo: ModeloPesquisa,
  respostas: RespostaModelo[],
): void {
  const logo = `${window.location.origin}${LOGO_PATH}`;
  const cabecalho = cabecalhos(modelo)
    .map((texto) => `<th>${esc(texto)}</th>`)
    .join("");
  const corpo = linhas(modelo, respostas)
    .map((linha) => `<tr>${linha.map((c) => `<td>${esc(String(c))}</td>`).join("")}</tr>`)
    .join("");

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
    <title>${esc(modelo.titulo)}</title><style>${CSS_PDF}</style></head><body>
    <div class="topo">
      <img src="${esc(logo)}" alt="Orcoma" />
      <div class="sistema">${esc(NOME_SISTEMA)}</div>
    </div>
    <div class="faixa"></div>
    <h1 class="titulo">${esc(modelo.titulo)}</h1>
    <p class="meta">Respostas: ${respostas.length} · Gerado em ${esc(geradoEm())}</p>
    <table><thead><tr>${cabecalho}</tr></thead><tbody>${corpo}</tbody></table>
    <div class="rodape">${esc(NOME_SISTEMA)} · Orcoma</div>
    <script>window.onload = () => window.print();</script>
    </body></html>`;

  janela.document.open();
  janela.document.write(html);
  janela.document.close();
}

/* ----------------------------------------------------------------------------- */
/* Excel                                                                          */
/* ----------------------------------------------------------------------------- */

function baixar(blob: Blob, nome: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function solido(cor: string) {
  return { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: cor } };
}

function preencherFaixa(ws: Worksheet, linha: number, colunas: number, cor: string): void {
  for (let coluna = 1; coluna <= colunas; coluna++) {
    ws.getCell(linha, coluna).fill = solido(cor);
  }
}

function configuracaoDeImpressao() {
  return {
    orientation: "landscape" as const,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 },
  };
}

/**
 * Faixa superior (azul com a logo e o nome do sistema, linha amarela), título e
 * subtítulo. Devolve a primeira linha livre abaixo do topo.
 */
async function desenharTopo(
  wb: Workbook,
  ws: Worksheet,
  colunas: number,
  titulo: string,
  subtitulo: string,
): Promise<number> {
  const fim = Math.max(colunas, 2);

  ws.getRow(1).height = 58;
  preencherFaixa(ws, 1, fim, AZUL_ESCURO);
  ws.mergeCells(1, 1, 1, fim);
  const nome = ws.getCell(1, 1);
  nome.value = NOME_SISTEMA.toUpperCase();
  nome.font = { bold: true, size: 16, color: { argb: AMARELO } };
  nome.alignment = { vertical: "middle", horizontal: "left", indent: 14 };

  ws.getRow(2).height = 4;
  preencherFaixa(ws, 2, fim, AMARELO);
  ws.getRow(3).height = 12;

  ws.getRow(4).height = 34;
  ws.mergeCells(4, 1, 4, fim);
  const tituloCelula = ws.getCell(4, 1);
  tituloCelula.value = titulo;
  tituloCelula.font = { bold: true, size: 18, color: { argb: AZUL_ESCURO } };
  tituloCelula.alignment = { vertical: "middle", indent: 1 };

  ws.getRow(5).height = 20;
  ws.mergeCells(5, 1, 5, fim);
  const subCelula = ws.getCell(5, 1);
  subCelula.value = subtitulo;
  subCelula.font = { italic: true, size: 10, color: { argb: CINZA } };
  subCelula.alignment = { vertical: "middle", indent: 1 };

  ws.getRow(6).height = 14;

  try {
    const resposta = await fetch(LOGO_PATH);
    const bytes = await resposta.arrayBuffer();
    const imagem = wb.addImage({ buffer: new Uint8Array(bytes) as never, extension: "png" });
    ws.addImage(imagem, { tl: { col: 0.12, row: 0.2 }, ext: { width: 140, height: 42 } });
  } catch {
    // Sem a logo, a planilha segue com o nome do sistema.
  }

  return 7;
}

/** Largura de cada coluna pelo conteúdo, dentro de um limite confortável. */
function larguraDasColunas(cabecalho: string[], dados: Celula[][]): number[] {
  return cabecalho.map((titulo, indice) => {
    const maior = dados.reduce((m, linha) => Math.max(m, String(linha[indice] ?? "").length), 0);
    const base = Math.max(Math.min(titulo.length, 22), Math.min(maior, 50));
    return Math.min(Math.max(base + 4, 16), 52);
  });
}

/** Altura da linha pelo texto que quebra dentro das colunas. */
function alturaLinha(linha: Celula[], larguras: number[]): number {
  const quebras = linha.reduce<number>((maior, celula, indice) => {
    const porLinha = Math.max(1, Math.floor((larguras[indice] ?? 16) * 1.1));
    const linhas = String(celula)
      .split("\n")
      .reduce((n, parte) => n + Math.max(1, Math.ceil(parte.length / porLinha)), 0);
    return Math.max(maior, linhas);
  }, 1);
  return Math.max(24, quebras * 15 + 8);
}

/** Cartões de indicadores (rótulo em cima, valor embaixo) no topo da aba Respostas. */
function desenharCartoes(
  ws: Worksheet,
  linha: number,
  colunas: number,
  cartoes: { rotulo: string; valor: string }[],
): void {
  ws.getRow(linha).height = 22;
  ws.getRow(linha + 1).height = 32;
  cartoes.slice(0, colunas).forEach((cartao, indice) => {
    const coluna = indice + 1;
    const rotulo = ws.getCell(linha, coluna);
    rotulo.value = cartao.rotulo.toUpperCase();
    rotulo.font = { bold: true, size: 9, color: { argb: AZUL } };
    rotulo.alignment = { vertical: "bottom", indent: 1 };
    rotulo.fill = solido(AZUL_CLARO);

    const valor = ws.getCell(linha + 1, coluna);
    valor.value = cartao.valor;
    valor.font = { bold: true, size: 16, color: { argb: AZUL_ESCURO } };
    valor.alignment = { vertical: "middle", indent: 1 };
    valor.fill = solido(AZUL_CLARO);
    valor.border = { bottom: { style: "medium", color: { argb: AMARELO } } };
  });
}

function formatarScore(score: number): string {
  const arredondado = Math.round(score);
  return `${arredondado > 0 ? "+" : ""}${arredondado}`;
}

/* ----- Aba "Resumo" ----- */

interface ItemResumo {
  rotulo: string;
  valor: number | string;
  percentual: number | null;
  formato: string;
  destaque?: boolean;
}

/** Valores preenchidos de uma pergunta (vazios ficam de fora). */
function valoresDaPergunta(pergunta: PerguntaModelo, respostas: RespostaModelo[]): ValorResposta[] {
  return respostas
    .map((resposta) => resposta.respostas[pergunta.id] as ValorResposta)
    .filter((valor) => !(valor === undefined || valor === "" || (Array.isArray(valor) && valor.length === 0)));
}

function itensDoResumo(
  pergunta: PerguntaModelo,
  valores: ValorResposta[],
  totalRespostas: number,
): ItemResumo[] {
  const numeros = valores.filter((v): v is number => typeof v === "number");

  if (pergunta.tipo === "nps") {
    const apuracao = apurarNps(numeros);
    const base = numeros.length;
    const parte = (quantidade: number) => (base ? quantidade / base : 0);
    return [
      { rotulo: "Detratores (0 a 6)", valor: apuracao.detratores, percentual: parte(apuracao.detratores), formato: "0" },
      { rotulo: "Neutros (7 a 8)", valor: apuracao.neutros, percentual: parte(apuracao.neutros), formato: "0" },
      { rotulo: "Promotores (9 a 10)", valor: apuracao.promotores, percentual: parte(apuracao.promotores), formato: "0" },
      {
        rotulo: "NPS (de −100 a 100)",
        valor: apuracao.score === null ? "—" : formatarScore(apuracao.score),
        percentual: null,
        formato: "@",
        destaque: true,
      },
    ];
  }

  if (pergunta.tipo === "escala") {
    const media = numeros.length ? numeros.reduce((soma, n) => soma + n, 0) / numeros.length : null;
    return [
      {
        rotulo: "Média",
        valor: media === null ? "—" : Number(media.toFixed(2)),
        percentual: null,
        formato: "0.00",
        destaque: true,
      },
      {
        rotulo: "Menor nota",
        valor: numeros.length ? Math.min(...numeros) : "—",
        percentual: null,
        formato: "0",
      },
      {
        rotulo: "Maior nota",
        valor: numeros.length ? Math.max(...numeros) : "—",
        percentual: null,
        formato: "0",
      },
      { rotulo: "Respostas", valor: numeros.length, percentual: null, formato: "0" },
    ];
  }

  if (TIPOS_COM_OPCOES.includes(pergunta.tipo) || pergunta.tipo === "sim_nao") {
    const opcoes = pergunta.tipo === "sim_nao" ? ["Sim", "Não"] : pergunta.opcoes;
    const base = valores.length;
    const itens: ItemResumo[] = opcoes.map((opcao) => {
      const quantidade = valores.filter((v) =>
        Array.isArray(v) ? v.includes(opcao) : v === opcao,
      ).length;
      return {
        rotulo: opcao,
        valor: quantidade,
        percentual: base ? quantidade / base : 0,
        formato: "0",
      };
    });
    if (pergunta.permiteOutro && pergunta.tipo !== "sim_nao") {
      const quantidade = valores.filter((v) =>
        (Array.isArray(v) ? v : [v]).some((item) => !opcoes.includes(String(item))),
      ).length;
      itens.push({
        rotulo: "Outro",
        valor: quantidade,
        percentual: base ? quantidade / base : 0,
        formato: "0",
      });
    }
    return itens;
  }

  // Textos: quantas pessoas responderam.
  return [
    {
      rotulo: "Respostas preenchidas",
      valor: valores.length,
      percentual: totalRespostas ? valores.length / totalRespostas : 0,
      formato: "0",
    },
  ];
}

function escreverResumo(
  ws: Worksheet,
  perguntas: PerguntaModelo[],
  respostas: RespostaModelo[],
  inicio: number,
): void {
  let linha = inicio;

  perguntas.forEach((pergunta, indice) => {
    // Título da pergunta, em faixa azul.
    ws.mergeCells(linha, 1, linha, 3);
    const titulo = ws.getCell(linha, 1);
    titulo.value = `${indice + 1}. ${pergunta.texto}`;
    titulo.font = { bold: true, size: 11, color: { argb: BRANCO } };
    titulo.fill = solido(AZUL);
    titulo.alignment = { vertical: "middle", indent: 1, wrapText: true };
    ws.getRow(linha).height = 28;
    linha++;

    // Cabeçalho das colunas da pergunta.
    const cabecalhoItens = ws.getRow(linha);
    cabecalhoItens.values = ["Indicador", "Quantidade", "Percentual"];
    cabecalhoItens.height = 20;
    cabecalhoItens.eachCell((celula, coluna) => {
      celula.font = { bold: true, size: 9, color: { argb: AZUL_ESCURO } };
      celula.fill = solido(AZUL_CLARO);
      celula.alignment = { vertical: "middle", horizontal: coluna === 1 ? "left" : "center", indent: coluna === 1 ? 1 : 0 };
      celula.border = { bottom: { style: "medium", color: { argb: AMARELO } } };
    });
    linha++;

    const itens = itensDoResumo(pergunta, valoresDaPergunta(pergunta, respostas), respostas.length);
    itens.forEach((item, posicao) => {
      const fundo = item.destaque ? AMARELO_CLARO : posicao % 2 === 1 ? AZUL_CLARO : BRANCO;
      const linhaItem = ws.getRow(linha);
      linhaItem.values = [item.rotulo, item.valor, item.percentual];
      linhaItem.height = 22;
      linhaItem.eachCell({ includeEmpty: true }, (celula, coluna) => {
        celula.font = { size: 10, bold: Boolean(item.destaque), color: { argb: TEXTO } };
        celula.alignment = {
          vertical: "middle",
          horizontal: coluna === 1 ? "left" : "center",
          indent: coluna === 1 ? 1 : 0,
        };
        celula.border = { bottom: { style: "thin", color: { argb: AZUL_BORDA } } };
        celula.fill = solido(fundo);
      });
      linhaItem.getCell(2).numFmt = item.formato;
      linhaItem.getCell(3).numFmt = "0.0%";
      linha++;
    });

    linha++; // espaço entre as perguntas
  });
}

/** Gera e baixa a planilha .xlsx das respostas, com cores, logo e indicadores. */
export async function exportarRespostasExcel(
  modelo: ModeloPesquisa,
  respostas: RespostaModelo[],
): Promise<void> {
  const ExcelJS = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = NOME_SISTEMA;
  wb.created = new Date();

  const subtitulo = `${modelo.descricao ? `${modelo.descricao} · ` : ""}Gerado em ${geradoEm()}`;

  // Aba 1: respostas, uma linha por envio, com filtros.
  const cabecalho = cabecalhos(modelo);
  const dados = linhas(modelo, respostas);
  const total = cabecalho.length;
  const larguras = larguraDasColunas(cabecalho, dados);

  const wsRespostas = wb.addWorksheet("Respostas", {
    properties: { tabColor: { argb: AMARELO } },
    pageSetup: configuracaoDeImpressao(),
  });
  wsRespostas.columns = larguras.map((width) => ({ width }));

  let linha = await desenharTopo(wb, wsRespostas, total, modelo.titulo, subtitulo);

  const notas = modelo.perguntas
    .filter((pergunta) => pergunta.tipo === "nps")
    .flatMap((pergunta) =>
      respostas
        .map((resposta) => resposta.respostas[pergunta.id])
        .filter((valor): valor is number => typeof valor === "number"),
    );
  const datas = respostas.map((resposta) => new Date(resposta.criadoEm).getTime()).filter(Number.isFinite);
  const cartoes = [
    { rotulo: "Respostas", valor: String(respostas.length) },
    {
      rotulo: "Primeira resposta",
      valor: datas.length ? new Date(Math.min(...datas)).toLocaleDateString("pt-BR") : "—",
    },
    {
      rotulo: "Última resposta",
      valor: datas.length ? new Date(Math.max(...datas)).toLocaleDateString("pt-BR") : "—",
    },
    ...(notas.length
      ? [{ rotulo: "NPS geral", valor: formatarScore(apurarNps(notas).score ?? 0) }]
      : []),
  ];
  desenharCartoes(wsRespostas, linha, total, cartoes);
  linha += 2;
  wsRespostas.getRow(linha).height = 14;
  linha++;

  const linhaCabecalho = linha;
  const linhaHead = wsRespostas.getRow(linhaCabecalho);
  linhaHead.values = cabecalho;
  linhaHead.height = 40;
  linhaHead.eachCell((celula) => {
    celula.fill = solido(AZUL);
    celula.font = { bold: true, size: 10, color: { argb: BRANCO } };
    celula.alignment = { vertical: "middle", horizontal: "left", wrapText: true, indent: 1 };
    celula.border = { bottom: { style: "medium", color: { argb: AMARELO } } };
  });

  dados.forEach((valores, indice) => {
    const linhaExcel = wsRespostas.getRow(linhaCabecalho + 1 + indice);
    linhaExcel.values = valores;
    linhaExcel.height = alturaLinha(valores, larguras);
    linhaExcel.eachCell({ includeEmpty: true }, (celula, coluna) => {
      const ehNumero = typeof valores[coluna - 1] === "number";
      celula.font = { size: 10, bold: ehNumero, color: { argb: ehNumero ? AZUL_ESCURO : TEXTO } };
      celula.alignment = {
        vertical: "middle",
        horizontal: ehNumero ? "center" : "left",
        wrapText: true,
        indent: ehNumero ? 0 : 1,
      };
      celula.border = { bottom: { style: "thin", color: { argb: AZUL_BORDA } } };
      celula.fill = solido(indice % 2 === 1 ? AZUL_CLARO : BRANCO);
    });
  });

  // Rodapé com a marca, separado da tabela por uma linha amarela.
  const linhaRodape = linhaCabecalho + dados.length + 2;
  wsRespostas.getRow(linhaRodape).height = 24;
  wsRespostas.mergeCells(linhaRodape, 1, linhaRodape, Math.max(total, 2));
  const rodape = wsRespostas.getCell(linhaRodape, 1);
  rodape.value = `${NOME_SISTEMA} · Orcoma · ${respostas.length} resposta(s)`;
  rodape.font = { bold: true, size: 10, color: { argb: AZUL_ESCURO } };
  rodape.alignment = { vertical: "middle", indent: 1 };
  for (let coluna = 1; coluna <= Math.max(total, 2); coluna++) {
    wsRespostas.getCell(linhaRodape, coluna).border = { top: { style: "medium", color: { argb: AMARELO } } };
  }

  wsRespostas.autoFilter = {
    from: { row: linhaCabecalho, column: 1 },
    to: { row: linhaCabecalho, column: total },
  };
  wsRespostas.pageSetup.printTitlesRow = `${linhaCabecalho}:${linhaCabecalho}`;
  wsRespostas.views = [{ state: "normal", showGridLines: false }];
  wsRespostas.headerFooter = { oddFooter: `&L&8${NOME_SISTEMA} · Orcoma&R&8Página &P de &N` };

  // Aba 2: resumo por pergunta.
  const wsResumo = wb.addWorksheet("Resumo", {
    properties: { tabColor: { argb: AZUL } },
    pageSetup: configuracaoDeImpressao(),
  });
  wsResumo.columns = [{ width: 52 }, { width: 18 }, { width: 18 }];
  const inicioResumo = await desenharTopo(
    wb,
    wsResumo,
    3,
    `Resumo · ${modelo.titulo}`,
    `${respostas.length} resposta(s) · Gerado em ${geradoEm()}`,
  );
  escreverResumo(wsResumo, modelo.perguntas, respostas, inicioResumo);
  wsResumo.views = [{ state: "normal", showGridLines: false }];
  wsResumo.headerFooter = { oddFooter: `&L&8${NOME_SISTEMA} · Orcoma&R&8Página &P de &N` };

  const buffer = await wb.xlsx.writeBuffer();
  baixar(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    nomeDoArquivo(modelo, "xlsx"),
  );
}
