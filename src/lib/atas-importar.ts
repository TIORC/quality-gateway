/**
 * Atas de Reunião — leitura da ata colada em texto.
 *
 * Regras (ver especificação "Importação da ata por texto"):
 *  - `|` separa colunas; cada quebra de linha é uma linha da tabela;
 *  - cada bloco começa por um marcador: ATA, DATA, INICIO, FIM, #ITENS, #PLANOS, #PRESENTES;
 *  - a primeira linha de cada bloco de tabela é o cabeçalho e é ignorada;
 *  - linha com erro (colunas erradas, data inválida) é mantida e sinalizada, sem travar.
 *
 * Função pura: não acessa banco nem tela.
 */
import type { ParticipanteDocumento, PautaDocumento, PlanoDocumento } from "@/lib/atas";

export type BlocoTabela = "itens" | "planos" | "presentes";

export interface AvisoImportacao {
  /** Bloco de origem (`geral` para ATA/DATA/INICIO/FIM). */
  bloco: BlocoTabela | "geral";
  /** Número da linha no texto colado (1 = primeira linha). */
  linhaTexto: number;
  /** Índice da linha dentro da tabela (0 = primeira linha de dados); `null` em avisos gerais. */
  indice: number | null;
  mensagem: string;
}

export interface AtaImportada {
  titulo: string;
  /** `AAAA-MM-DD` ou vazio. */
  dataReuniao: string;
  /** Ex.: "08:00 às 09:30". */
  horario: string;
  pauta: PautaDocumento[];
  plano: PlanoDocumento[];
  participantes: ParticipanteDocumento[];
  avisos: AvisoImportacao[];
}

export const SITUACOES_PRESENCA = [
  "presente",
  "ausente",
  "parcialmente presente",
  "férias/folga",
  "falta justificada",
] as const;
export type SituacaoPresenca = (typeof SITUACOES_PRESENCA)[number];

/** Chave normalizada (sem acento, minúscula) → situação. Inclui "ausente férias", a grafia antiga. */
const CHAVES_SITUACAO: Record<string, SituacaoPresenca> = {
  presente: "presente",
  ausente: "ausente",
  "parcialmente presente": "parcialmente presente",
  "ferias/folga": "férias/folga",
  "ausente ferias": "férias/folga",
  "falta justificada": "falta justificada",
};

/** Minúsculas, sem acento e sem espaços nas pontas — para comparar marcadores e palavras. */
function normalizar(valor: string): string {
  return valor.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** `DD/MM/AAAA` ou `AAAA-MM-DD` → `AAAA-MM-DD`; `null` quando não for uma data real. */
export function dataParaIso(valor: string): string | null {
  const v = valor.trim();
  let d: number, m: number, a: number;
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (br) {
    d = Number(br[1]);
    m = Number(br[2]);
    a = Number(br[3]);
  } else if (iso) {
    a = Number(iso[1]);
    m = Number(iso[2]);
    d = Number(iso[3]);
  } else return null;
  const data = new Date(Date.UTC(a, m - 1, d));
  if (data.getUTCFullYear() !== a || data.getUTCMonth() !== m - 1 || data.getUTCDate() !== d)
    return null;
  return `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function isoParaBr(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** Aceita `HH:MM` (também `8:00` e `8h30`); devolve `HH:MM` ou `null`. */
function horaValida(valor: string): string | null {
  const achado = /^(\d{1,2})\s*[:hH]\s*(\d{2})?$/.exec(valor.trim());
  if (!achado) return null;
  const h = Number(achado[1]);
  const min = Number(achado[2] ?? "0");
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** `até 16/12/2026` ou só `16/12/2026` → `DD/MM/AAAA`; `null` se inválido. Vazio é válido. */
function quandoNormalizado(valor: string): string | null {
  const limpo = valor.trim().replace(/^at[eé]\s+/i, "");
  if (limpo === "") return "";
  const iso = dataParaIso(limpo);
  return iso ? isoParaBr(iso) : null;
}

/** Lê a situação: caixa marcada com x (`[x] presente`) ou a palavra direto. */
export function lerSituacao(valor: string): SituacaoPresenca | null {
  const texto = normalizar(valor).replace(/\s+/g, " ");
  const marcadas = [...texto.matchAll(/\[\s*x\s*\]\s*([a-z/ ]+?)(?=\s*\[|$)/g)].map((m) =>
    (m[1] ?? "").trim(),
  );
  const alvo = marcadas.length > 0 ? marcadas : [texto];
  if (alvo.length !== 1) return null;
  const chave = alvo[0] ?? "";
  return Object.prototype.hasOwnProperty.call(CHAVES_SITUACAO, chave) ? CHAVES_SITUACAO[chave]! : null;
}

/** Situação gravada numa ata: converte a grafia antiga; valor desconhecido permanece como está. */
export function situacaoSalva(valor: string): string {
  return lerSituacao(valor) ?? valor;
}

type Marcador = "ata" | "data" | "inicio" | "fim" | BlocoTabela;

const MARCADORES_SIMPLES: Record<string, Marcador> = {
  ata: "ata",
  data: "data",
  inicio: "inicio",
  fim: "fim",
};
const MARCADORES_TABELA: Record<string, BlocoTabela> = {
  "#itens": "itens",
  "#planos": "planos",
  "#presentes": "presentes",
};

/** Palavra que o cabeçalho de cada tabela traz na primeira coluna. */
const CABECALHO_PRIMEIRA_COLUNA: Record<BlocoTabela, string[]> = {
  itens: ["item", "n", "no", "numero"],
  planos: ["numero", "n", "no", "pa", "plano"],
  presentes: ["nome", "participante"],
};

const COLUNAS: Record<BlocoTabela, number> = { itens: 4, planos: 5, presentes: 3 };

export function lerAtaDeTexto(textoBruto: string): AtaImportada {
  const resultado: AtaImportada = {
    titulo: "",
    dataReuniao: "",
    horario: "",
    pauta: [],
    plano: [],
    participantes: [],
    avisos: [],
  };
  let inicio = "";
  let fim = "";
  let bloco: BlocoTabela | null = null;
  let vistoCabecalho = false;
  let indice = 0;

  const aviso = (
    b: AvisoImportacao["bloco"],
    linhaTexto: number,
    idx: number | null,
    mensagem: string,
  ) => resultado.avisos.push({ bloco: b, linhaTexto, indice: idx, mensagem });

  const linhas = textoBruto.replace(/\r\n?/g, "\n").split("\n");
  linhas.forEach((linhaCrua, pos) => {
    const numeroLinha = pos + 1;
    const linha = linhaCrua.trim();
    if (linha === "") return;

    // Marcador de tabela (#ITENS, #PLANOS, #PRESENTES)
    const tabela = MARCADORES_TABELA[normalizar(linha)];
    if (tabela) {
      bloco = tabela;
      vistoCabecalho = false;
      indice = 0;
      return;
    }

    // Marcador simples (ATA:, DATA:, INICIO:, FIM:)
    const simples = /^([A-Za-zÀ-ÿ]+)\s*:(.*)$/.exec(linha);
    const chave = simples ? MARCADORES_SIMPLES[normalizar(simples[1] ?? "")] : undefined;
    if (simples && chave) {
      bloco = null;
      const valor = (simples[2] ?? "").trim();
      if (chave === "ata") resultado.titulo = valor;
      else if (chave === "data") {
        const iso = dataParaIso(valor);
        if (iso) resultado.dataReuniao = iso;
        else if (valor) aviso("geral", numeroLinha, null, `Data inválida: "${valor}".`);
      } else if (chave === "inicio" || chave === "fim") {
        const hora = valor ? horaValida(valor) : "";
        if (hora === null) aviso("geral", numeroLinha, null, `Horário inválido: "${valor}".`);
        else if (chave === "inicio") inicio = hora;
        else fim = hora;
      }
      return;
    }

    if (!bloco) {
      aviso("geral", numeroLinha, null, `Linha fora de um bloco, ignorada: "${linha}".`);
      return;
    }

    const celulas = linha.split("|").map((c) => c.trim());

    // Primeira linha do bloco = cabeçalho (ignorada). Se não parecer cabeçalho, é dado.
    if (!vistoCabecalho) {
      vistoCabecalho = true;
      if (CABECALHO_PRIMEIRA_COLUNA[bloco].includes(normalizar(celulas[0] ?? ""))) return;
    }

    const esperadas = COLUNAS[bloco];
    const erros: string[] = [];
    if (celulas.length !== esperadas) {
      erros.push(`esperadas ${esperadas} colunas, encontradas ${celulas.length}`);
    }
    const c = (i: number) => celulas[i] ?? "";

    if (bloco === "itens") {
      resultado.pauta.push({ numero: c(0), area: c(1), pauta: c(2), descricao: c(3) });
    } else if (bloco === "planos") {
      const quando = quandoNormalizado(c(4));
      if (quando === null) erros.push(`data inválida em "quando": "${c(4)}"`);
      resultado.plano.push({
        numero: c(0),
        oQue: c(1),
        como: c(2),
        quem: c(3),
        quando: quando ?? c(4),
        status: "",
      });
    } else {
      const situacao = lerSituacao(c(2));
      if (situacao === null) erros.push(`situação não reconhecida: "${c(2)}"`);
      resultado.participantes.push({ nome: c(0), cargo: c(1), situacao: situacao ?? "" });
    }
    for (const motivo of erros) aviso(bloco, numeroLinha, indice, motivo);
    indice += 1;
  });

  if (inicio || fim) {
    resultado.horario = inicio && fim ? `${inicio} às ${fim}` : inicio || fim;
  }
  return resultado;
}

/** Índices (por bloco) das linhas com erro, para destacar na prévia. */
export function indicesComErro(avisos: AvisoImportacao[], bloco: BlocoTabela): Set<number> {
  const conjunto = new Set<number>();
  for (const a of avisos) if (a.bloco === bloco && a.indice !== null) conjunto.add(a.indice);
  return conjunto;
}
