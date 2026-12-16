import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { validarCampos } from "@/components/ocorrencias/campo-renderer";
import {
  CHAVE_SETORES_ENVOLVIDOS,
  LIMITE_TEXTO_OCORRENCIA,
  ehTipoNaoConformidade,
  ehTipoPesquisaSatisfacao,
  prefixoNumeroTipo,
  tipoEhReclamacao,
  setoresDoFormulario,
  tituloDaOcorrencia,
  TIPO_CAMPO_LABELS,
  type CampoFormulario,
  type Ocorrencia,
  type Respostas,
  type TipoOcorrencia,
} from "@/lib/ocorrencias";
import { listarOcorrencias } from "@/lib/ocorrencias-base";
import {
  abrirOcorrencia,
  aplicarSituacaoPlanilha,
  atualizarRespostasImportadas,
  carregarUltimasVersoes,
  type AbrirOcorrenciaInput,
  type VersoesPublicadas,
} from "@/lib/ocorrencias-crud";
import { LIMITE_TEXTO_NC } from "@/components/ocorrencias/formulario-nao-conformidade";
import { ehUsuarioDaQualidade } from "@/lib/permissoes";
import { carregarColaboradores, traduzErro } from "@/lib/organizacao";
import { getSession } from "@/lib/auth";
import { usePanelSession } from "@/components/panel-shell";

type Sessao = Parameters<typeof abrirOcorrencia>[1];

/** Campos que cabem numa célula de planilha. Upload, assinatura e responsável ficam de fora. */
const TIPOS_IMPORTAVEIS: CampoFormulario["tipo"][] = [
  "texto",
  "textarea",
  "numero",
  "moeda",
  "escala",
  "data",
  "mes",
  "select",
  "lista",
  "multi",
  "checkbox",
  "setores",
];

const DICA_FORMATO: Partial<Record<CampoFormulario["tipo"], string>> = {
  data: "AAAA-MM-DD ou DD/MM/AAAA",
  mes: "AAAA-MM ou MM/AAAA",
  multi: "Separe as opções com ponto e vírgula (;)",
  setores: "Separe os setores com ponto e vírgula (;)",
  checkbox: "sim ou não",
  numero: "Somente números",
  moeda: "Valor em reais, ex.: 1250,00",
  escala: "Número de 1 a 5",
};

interface LinhaImportada {
  linha: number;
  titulo: string;
  respostas: Respostas;
  /** Coluna "Resolvido" da planilha (Resolvida, Arquivada, Em Aberto...). */
  situacao?: string;
  /** Motivo de a linha não ser importada (vazio = pronta). */
  erro?: string;
}

interface ResultadoLinha {
  linha: number;
  titulo: string;
  status: "criada" | "atualizada" | "erro";
  detalhe: string;
  numero?: string;
}

function normalizar(texto: unknown): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function ehSim(valor: unknown): boolean {
  return ["sim", "s", "x", "1", "true", "yes", "y"].includes(normalizar(valor));
}

function paraNumero(bruto: unknown): number | null {
  if (typeof bruto === "number") return Number.isFinite(bruto) ? bruto : null;
  const texto = String(bruto ?? "").trim();
  if (!texto) return null;
  const numero = Number(texto.includes(",") ? texto.replace(/\./g, "").replace(",", ".") : texto);
  return Number.isFinite(numero) ? numero : null;
}

const duasCasas = (n: number) => String(n).padStart(2, "0");

function paraDataIso(bruto: unknown): string | null {
  if (bruto instanceof Date) {
    if (Number.isNaN(bruto.getTime())) return null;
    return `${bruto.getFullYear()}-${duasCasas(bruto.getMonth() + 1)}-${duasCasas(bruto.getDate())}`;
  }
  const texto = String(bruto ?? "").trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(texto);
  if (iso) return `${iso[1]}-${duasCasas(Number(iso[2]))}-${duasCasas(Number(iso[3]))}`;
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto);
  if (br) return `${br[3]}-${duasCasas(Number(br[2]))}-${duasCasas(Number(br[1]))}`;
  return null;
}

function paraMesIso(bruto: unknown): string | null {
  if (bruto instanceof Date) {
    if (Number.isNaN(bruto.getTime())) return null;
    return `${bruto.getFullYear()}-${duasCasas(bruto.getMonth() + 1)}`;
  }
  const texto = String(bruto ?? "").trim();
  const iso = /^(\d{4})-(\d{1,2})$/.exec(texto);
  if (iso) return `${iso[1]}-${duasCasas(Number(iso[2]))}`;
  const br = /^(\d{1,2})\/(\d{4})$/.exec(texto);
  if (br) return `${br[2]}-${duasCasas(Number(br[1]))}`;
  return null;
}

/** Converte o texto da célula no valor que o formulário guarda. */
function converterValor(
  campo: CampoFormulario,
  bruto: unknown,
): { valor?: unknown; erro?: string } {
  if (bruto === "" || bruto === null || bruto === undefined) return {};
  const opcoes = campo.opcoes ?? [];
  // Opção digitada com outra caixa ou espaços ainda casa com a opção cadastrada.
  const opcaoDe = (texto: string) =>
    opcoes.find((op) => normalizar(op) === normalizar(texto));

  switch (campo.tipo) {
    case "numero":
    case "moeda": {
      const n = paraNumero(bruto);
      return n === null ? { erro: "valor não é numérico" } : { valor: n };
    }
    case "escala": {
      const n = paraNumero(bruto);
      return n === null || n < 1 || n > 5 ? { erro: "use um número de 1 a 5" } : { valor: n };
    }
    case "data": {
      const d = paraDataIso(bruto);
      return d ? { valor: d } : { erro: "data inválida (use AAAA-MM-DD ou DD/MM/AAAA)" };
    }
    case "mes": {
      const m = paraMesIso(bruto);
      return m ? { valor: m } : { erro: "mês inválido (use AAAA-MM)" };
    }
    case "checkbox":
      return { valor: ehSim(bruto) };
    case "select":
    case "lista": {
      const texto = String(bruto).trim();
      if (opcoes.length === 0) return { valor: texto };
      const op = opcaoDe(texto);
      return op ? { valor: op } : { erro: `"${texto}" não é uma das opções` };
    }
    case "multi": {
      const itens = String(bruto)
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean);
      const escolhidas: string[] = [];
      const invalidas: string[] = [];
      for (const item of itens) {
        const op = opcaoDe(item);
        if (op) escolhidas.push(op);
        else invalidas.push(item);
      }
      return invalidas.length > 0
        ? { erro: `opção(ões) inválida(s): ${invalidas.join(", ")}` }
        : { valor: escolhidas };
    }
    case "setores":
      return {
        valor: String(bruto)
          .split(";")
          .map((s) => s.trim())
          .filter(Boolean),
      };
    default:
      return { valor: String(bruto).trim() };
  }
}

/* -------------------------------------------------------------------------- */
/* Planilha de multas (exportação do Google Forms "Multas")                    */
/* -------------------------------------------------------------------------- */

/** Quem figura como "aberta por" nas multas importadas. */
const AUTOR_IMPORTACAO_MULTAS = "Kaylane Oliveira";

/** Cabeçalho do modelo de multas: o mesmo da planilha do formulário, na mesma ordem. */
const COLUNAS_MODELO_MULTAS = [
  "Carimbo de data/hora",
  "N°da multa",
  "Julgamento",
  "Responsável pelo processo",
  "Área envolvida",
  "QUAL O NOME DA EMPRESA?",
  "Declaração geradora da Multa",
  "Competência da Multa",
  "Valor da multa",
  "Descrição do processo ocorrido",
  "MULTA",
];

/** Cabeçalho normalizado de cada coluna usada. Autorização, relatório e pagamento não entram. */
const CABECALHO_MULTAS = {
  numero: "n da multa",
  julgamento: "julgamento",
  responsavel: "responsavel pelo processo",
  area: "area envolvida",
  empresa: "qual o nome da empresa",
  declaracao: "declaracao geradora da multa",
  competencia: "competencia da multa",
  valor: "valor da multa",
  descricao: "descricao do processo ocorrido",
  links: "multa",
} as const;

type ChaveMulta = keyof typeof CABECALHO_MULTAS;

const ROTULO_MULTA: Record<ChaveMulta, string> = {
  numero: "N°da multa",
  julgamento: "Julgamento",
  responsavel: "Responsável pelo processo",
  area: "Área envolvida",
  empresa: "QUAL O NOME DA EMPRESA?",
  declaracao: "Declaração geradora da Multa",
  competencia: "Competência da Multa",
  valor: "Valor da multa",
  descricao: "Descrição do processo ocorrido",
  links: "MULTA",
};

const OBRIGATORIAS_MULTAS: ChaveMulta[] = [
  "responsavel",
  "area",
  "empresa",
  "declaracao",
  "competencia",
  "valor",
  "descricao",
];

function texto(valor: unknown): string {
  return String(valor ?? "").trim();
}

/** "FISCAL" / "fiscal " → "Fiscal"; siglas curtas (RH) continuam em maiúsculas. */
function areaCanonica(bruta: string): string {
  const limpa = bruta.trim().replace(/\s+/g, " ");
  if (limpa.length <= 3 && limpa === limpa.toUpperCase()) return limpa;
  return limpa.charAt(0).toUpperCase() + limpa.slice(1).toLowerCase();
}

/** Valor como o formulário de multas guarda: texto. Número da planilha vira "R$ 1.234,56". */
function valorDaPlanilha(bruto: unknown): string {
  if (typeof bruto === "number") {
    return `R$ ${bruto.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return texto(bruto);
}

/** Lê a planilha de multas. Linhas com problema ficam marcadas com o motivo; as demais viram ocorrências. */
/** Como reconhecer, pelo nome do campo no formulário publicado, cada dado da planilha. */
const PISTAS_MULTA = {
  empresa: [/empresa/],
  competencia: [/competencia/],
  responsavel: [/responsavel/],
  // "Valor da Multa gerada" tem prioridade sobre qualquer outro campo com "valor".
  valor: [/valor.*gerad/, /valor/],
  declaracao: [/declaracao/],
  area: [/area envolvida/, /setor/],
  descricao: [/descricao/, /processo ocorrido/],
} as const;

type DadoMulta = keyof typeof PISTAS_MULTA;

// Empresa, declaração e descrição são gravadas sempre (chaves próprias); entram no campo do formulário se ele existir.
const DADOS_OBRIGATORIOS_MULTA: DadoMulta[] = ["competencia", "responsavel", "valor", "area"];

const ROTULO_DADO_MULTA: Record<DadoMulta, string> = {
  empresa: "Nome da empresa",
  competencia: "Competência da multa",
  responsavel: "Responsável pelo processo",
  valor: "Valor da multa",
  declaracao: "Declaração geradora da multa",
  area: "Área envolvida",
  descricao: "Descrição do processo",
};

/** Campo do formulário de Multas para cada dado da planilha (pelo nome do campo). */
function mapearCamposMultas(campos: CampoFormulario[]): {
  mapa: Partial<Record<DadoMulta, CampoFormulario>>;
  semCampo: string[];
} {
  const mapa: Partial<Record<DadoMulta, CampoFormulario>> = {};
  for (const dado of Object.keys(PISTAS_MULTA) as DadoMulta[]) {
    // Pistas na ordem de preferência: a primeira que achar um campo vence.
    for (const pista of PISTAS_MULTA[dado]) {
      const campo = campos.find((c) => pista.test(normalizar(c.label)));
      if (campo) {
        mapa[dado] = campo;
        break;
      }
    }
  }
  const semCampo = DADOS_OBRIGATORIOS_MULTA.filter((d) => !mapa[d]).map(
    (d) => ROTULO_DADO_MULTA[d],
  );
  return { mapa, semCampo };
}

function lerPlanilhaMultas(
  matriz: unknown[][],
  campos: CampoFormulario[],
): { linhas?: LinhaImportada[]; erro?: string } {
  const cabecalho = matriz[0] ?? [];
  const coluna: Partial<Record<ChaveMulta, number>> = {};
  for (const chave of Object.keys(CABECALHO_MULTAS) as ChaveMulta[]) {
    const indice = cabecalho.findIndex((c) => normalizar(c) === CABECALHO_MULTAS[chave]);
    if (indice >= 0) coluna[chave] = indice;
  }
  const faltando = OBRIGATORIAS_MULTAS.filter((c) => coluna[c] === undefined).map(
    (c) => ROTULO_MULTA[c],
  );
  if (faltando.length > 0) {
    return {
      erro: `Colunas não encontradas: ${faltando.join(", ")}. Baixe o modelo para conferir o cabeçalho.`,
    };
  }

  const { mapa, semCampo } = mapearCamposMultas(campos);
  if (semCampo.length > 0) {
    return {
      erro: `O formulário de Multas não tem campo para: ${semCampo.join(", ")}. Confira os nomes dos campos do formulário.`,
    };
  }

  const linhas = matriz.slice(1).map((linha, i): LinhaImportada => {
    const campo = (chave: ChaveMulta): unknown =>
      coluna[chave] === undefined ? "" : linha[coluna[chave]];
    const empresa = texto(campo("empresa"));
    const competencia = texto(campo("competencia"));
    const descricao = texto(campo("descricao"));
    const erros: string[] = [];

    if (normalizar(campo("julgamento")).startsWith("desconsiderad")) {
      erros.push('Julgamento "Desconsiderada" na planilha: não importada.');
    }
    const areas = texto(campo("area"))
      .split(/,| e /i)
      .map(areaCanonica)
      .filter((a) => a && a !== "-");
    if (areas.length === 0) erros.push("Área envolvida não informada.");
    for (const chave of OBRIGATORIAS_MULTAS) {
      if (chave !== "area" && !texto(campo(chave))) erros.push(`${ROTULO_MULTA[chave]} vazio.`);
    }
    if (descricao.length > LIMITE_TEXTO_OCORRENCIA) {
      erros.push(`Descrição com mais de ${LIMITE_TEXTO_OCORRENCIA} caracteres.`);
    }

    // Chaves antigas (usadas pelo PDF e pela abertura automática) + id do campo do formulário.
    const respostas: Respostas = {
      area_envolvida: areas.join(", "),
      [CHAVE_SETORES_ENVOLVIDOS]: areas,
      // A multa já existe e tem valor: conta como "gerou multa: sim".
      gerou_multa: true,
      responsavel_processo: texto(campo("responsavel")),
      nome_empresa: empresa,
      declaracao_multa: texto(campo("declaracao")),
      competencia_multa: competencia,
      valor_multa: valorDaPlanilha(campo("valor")),
      descricao_processo: descricao,
      numero_multa_planilha: texto(campo("numero")),
    };
    const porDado: Record<DadoMulta, unknown> = {
      empresa,
      competencia,
      responsavel: texto(campo("responsavel")),
      valor: valorDaPlanilha(campo("valor")),
      declaracao: texto(campo("declaracao")),
      area: mapa.area?.tipo === "setores" ? areas : areas.join(", "),
      descricao,
    };
    for (const dado of Object.keys(porDado) as DadoMulta[]) {
      const alvo = mapa[dado];
      if (alvo) respostas[alvo.id] = porDado[dado];
    }
    // Os PDFs ficam no Drive: guarda os links para não perder a referência.
    const links = texto(campo("links"))
      .split(/[,\s]+/)
      .filter((l) => /^https?:\/\//.test(l));
    if (links.length > 0) respostas.links_multa_drive = links;

    return {
      linha: i + 2,
      titulo: `Multa — ${empresa || "sem empresa"}${competencia ? ` (${competencia})` : ""}`,
      respostas,
      erro: erros.length > 0 ? erros.join(" ") : undefined,
    };
  });
  return { linhas };
}

/* -------------------------------------------------------------------------- */
/* Planilha de Não Conformidade e Reclamação do Cliente                        */
/* -------------------------------------------------------------------------- */

type TipoPlanilha = "multas" | "nc" | "reclamacao" | null;

function tipoDaPlanilha(tipo: TipoOcorrencia): TipoPlanilha {
  if (prefixoNumeroTipo(tipo) === "MT") return "multas";
  if (ehTipoNaoConformidade(tipo)) return "nc";
  if (tipoEhReclamacao(tipo)) return "reclamacao";
  return null;
}

/** Cabeçalho do modelo: as colunas da planilha de NC/Reclamação usadas na abertura. */
const COLUNAS_MODELO_OCORRENCIAS = [
  "Carimbo de data/hora",
  "N°",
  "Origem",
  "Empresa",
  "Nome do reclamante",
  "Responsável da área",
  "Área envolvida",
  "Descrição da Não Conformidade",
  "Consequência",
  "Sugestão para a Solução",
  "Status",
];

/** Cabeçalho normalizado de cada coluna usada (Procedente, Resolvido e andamento ficam de fora). */
const CABECALHO_OCORRENCIAS = {
  numero: "n",
  origem: "origem",
  empresa: "empresa",
  reclamante: "nome do reclamante",
  responsavel: "responsavel da area",
  area: "area envolvida",
  descricao: "descricao da nao conformidade",
  consequencia: "consequencia",
  sugestao: "sugestao para a solucao",
} as const;

type DadoOcorrencia = keyof typeof CABECALHO_OCORRENCIAS;

const ROTULO_DADO_OCORRENCIA: Record<DadoOcorrencia, string> = {
  numero: "N°",
  origem: "Origem",
  empresa: "Empresa",
  reclamante: "Nome do reclamante",
  responsavel: "Responsável da área",
  area: "Área envolvida",
  descricao: "Descrição da Não Conformidade",
  consequencia: "Consequência",
  sugestao: "Sugestão para a Solução",
};

const OBRIGATORIAS_OCORRENCIA: DadoOcorrencia[] = [
  "numero",
  "origem",
  "area",
  "descricao",
];

/** Como reconhecer, pelo nome do campo do formulário de Reclamação, cada dado da planilha. */
const PISTAS_RECLAMACAO: Record<DadoOcorrencia, RegExp[]> = {
  numero: [/numero/],
  origem: [/origem/],
  empresa: [/empresa/],
  reclamante: [/reclamante/],
  responsavel: [/responsavel/],
  area: [/area envolvida/, /setor/, /area/],
  descricao: [/descricao/, /nao conformidade/],
  consequencia: [/consequencia/],
  sugestao: [/sugestao/],
};

function mapearCamposReclamacao(campos: CampoFormulario[]): Partial<Record<DadoOcorrencia, CampoFormulario>> {
  const mapa: Partial<Record<DadoOcorrencia, CampoFormulario>> = {};
  for (const dado of Object.keys(PISTAS_RECLAMACAO) as DadoOcorrencia[]) {
    for (const pista of PISTAS_RECLAMACAO[dado]) {
      const campo = campos.find((c) => pista.test(normalizar(c.label)));
      if (campo) {
        mapa[dado] = campo;
        break;
      }
    }
  }
  return mapa;
}

/**
 * Lê a planilha de NC ou Reclamação. Cada linha só entra no tipo da sua Origem; as demais
 * ficam marcadas. Não Conformidade usa os campos fixos da abertura; Reclamação usa o formulário.
 */
function lerPlanilhaOcorrencias(
  matriz: unknown[][],
  tipo: "nc" | "reclamacao",
  campos: CampoFormulario[],
): { linhas?: LinhaImportada[]; erro?: string } {
  const cabecalho = matriz[0] ?? [];
  const coluna: Partial<Record<DadoOcorrencia, number>> = {};
  for (const dado of Object.keys(CABECALHO_OCORRENCIAS) as DadoOcorrencia[]) {
    const indice = cabecalho.findIndex((c) => normalizar(c) === CABECALHO_OCORRENCIAS[dado]);
    if (indice >= 0) coluna[dado] = indice;
  }
  const indiceSituacao = cabecalho.findIndex((c) => normalizar(c) === "resolvido");
  // Status opcional: Finalizada (encerra) ou Aberta (reabre). Vazio, vale a coluna Resolvido.
  const indiceStatus = cabecalho.findIndex((c) => normalizar(c) === "status");
  const indiceProcedencia = cabecalho.findIndex((c) => normalizar(c) === "procedente improcedente");
  const faltando = OBRIGATORIAS_OCORRENCIA.filter((d) => coluna[d] === undefined).map(
    (d) => ROTULO_DADO_OCORRENCIA[d],
  );
  if (faltando.length > 0) {
    return {
      erro: `Colunas não encontradas: ${faltando.join(", ")}. Baixe o modelo para conferir o cabeçalho.`,
    };
  }

  // Com formulário publicado (sempre na Reclamação; na NC quando houver), os dados vão para os campos dele.
  const usaFormulario = tipo === "reclamacao" || campos.length > 0;
  const mapa = usaFormulario ? mapearCamposReclamacao(campos) : {};
  // Campos do formulário que faltarem (ex.: descrição e consequência da Reclamação) não bloqueiam:
  // o dado também é gravado na abertura, nas mesmas chaves usadas pela Não Conformidade.
  if (usaFormulario) {
  }

  const esperadoNaOrigem = tipo === "nc" ? "nao conformidade" : "reclamacao";
  const linhas = matriz.slice(1).map((linha, i): LinhaImportada => {
    const valor = (dado: DadoOcorrencia): string => {
      const indice = coluna[dado];
      return indice === undefined ? "" : texto(linha[indice]);
    };
    const origem = valor("origem");
    const area = valor("area");
    const descricao = valor("descricao");
    const consequencia = valor("consequencia");
    const sugestao = valor("sugestao");
    const erros: string[] = [];

    if (!normalizar(origem).startsWith(esperadoNaOrigem)) {
      erros.push(
        origem
          ? `Origem "${origem}": esta linha é de outro tipo de ocorrência.`
          : "Origem vazia.",
      );
    }
    if (!area) erros.push("Área envolvida vazia.");
    if (!descricao) erros.push("Descrição vazia.");
    else if (descricao.length > LIMITE_TEXTO_NC) erros.push(`Descrição com mais de ${LIMITE_TEXTO_NC} caracteres.`);
    // Consequência é opcional; quando preenchida, segue o mesmo limite de tamanho.
    if (consequencia.length > LIMITE_TEXTO_NC) erros.push(`Consequência com mais de ${LIMITE_TEXTO_NC} caracteres.`);

    // Planilha de origem: guardada para a reimportação encontrar a mesma ocorrência.
    const planilha: Respostas = {
      numero_planilha: valor("numero"),
      origem_planilha: origem,
      empresa_planilha: valor("empresa"),
      nome_reclamante_planilha: valor("reclamante"),
      responsavel_area_planilha: valor("responsavel"),
    };
    let respostas: Respostas;
    if (tipo === "nc" && !usaFormulario) {
      respostas = {
        ...planilha,
        area_envolvida: area,
        descricao_nc: descricao,
        consequencia,
        sugestao_solucao: sugestao,
        gerou_multa: false,
        // Área envolvida = setores envolvidos (quem acompanha a ocorrência pelo setor).
        [CHAVE_SETORES_ENVOLVIDOS]: area.split(/,| e /i).map((a) => a.trim()).filter((a) => a && a !== "-"),
      };
    } else {
      respostas = { ...planilha };
      const porDado: Partial<Record<DadoOcorrencia, string>> = {
        area,
        descricao,
        consequencia,
        sugestao,
        empresa: valor("empresa"),
        reclamante: valor("reclamante"),
        responsavel: valor("responsavel"),
        origem,
      };
      for (const dado of Object.keys(porDado) as DadoOcorrencia[]) {
        const alvo = mapa[dado];
        const v = porDado[dado];
        if (alvo && v) respostas[alvo.id] = v;
      }
      // Área envolvida = setores envolvidos: o campo de setores recebe a lista, e a ocorrência registra os setores.
      const areas = area.split(/,| e /i).map((a) => a.trim()).filter((a) => a && a !== "-");
      if (mapa.area?.tipo === "setores") respostas[mapa.area.id] = areas;
      respostas[CHAVE_SETORES_ENVOLVIDOS] = areas;
      // Chaves da abertura: a ocorrência mostra esses dados mesmo sem campo correspondente no formulário.
      respostas.area_envolvida = area;
      respostas.descricao_nc = descricao;
      respostas.consequencia = consequencia;
      respostas.sugestao_solucao = sugestao;
    }

    // Procedente / Improcedente da planilha (fica na abertura, como a situação).
    const procedencia = indiceProcedencia >= 0 ? texto(linha[indiceProcedencia]) : "";
    if (procedencia) respostas.procedencia_planilha = procedencia;

    // Mesmo título da abertura manual de NC: o início da descrição.
    const titulo = descricao.length > 80 ? `${descricao.slice(0, 80)}…` : descricao;
    return {
      linha: i + 2,
      titulo,
      respostas,
      situacao:
        (indiceStatus >= 0 ? texto(linha[indiceStatus]) : "") ||
        (indiceSituacao >= 0 ? texto(linha[indiceSituacao]) : undefined),
      erro: erros.length > 0 ? erros.join(" ") : undefined,
    };
  });
  return { linhas };
}

interface ImportarOcorrenciasDialogProps {
  aberto: boolean;
  tipos: TipoOcorrencia[];
  onFechar: () => void;
  /** Chamado com quantas ocorrências foram criadas (para recarregar a lista). */
  onImportado: (criadas: number) => void;
}

export function ImportarOcorrenciasDialog({
  aberto,
  tipos,
  onFechar,
  onImportado,
}: ImportarOcorrenciasDialogProps) {
  const sessaoCtx = usePanelSession();
  const sessao: Sessao = getSession() ?? sessaoCtx;
  const inputRef = useRef<HTMLInputElement>(null);
  // Evita que a resposta de um tipo escolhido antes sobrescreva a escolha atual.
  const pedidoAtual = useRef(0);

  const [tipoId, setTipoId] = useState("");
  const [versoes, setVersoes] = useState<VersoesPublicadas | null>(null);
  const [carregandoForm, setCarregandoForm] = useState(false);
  const [arquivo, setArquivo] = useState("");
  const [linhas, setLinhas] = useState<LinhaImportada[]>([]);
  const [erroArquivo, setErroArquivo] = useState("");
  const [arrastando, setArrastando] = useState(false);
  const [importando, setImportando] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const [resultado, setResultado] = useState<ResultadoLinha[] | null>(null);

  // Mesma regra da abertura: a pesquisa de satisfação é só da Qualidade.
  const tiposDisponiveis = tipos.filter(
    (t) => t.ativo && (!ehTipoPesquisaSatisfacao(t) || ehUsuarioDaQualidade(sessao)),
  );
  const tipoSelecionado = tiposDisponiveis.find((t) => t.id === tipoId) ?? null;
  const campos = versoes?.campos ?? [];
  const importaveis = campos.filter((c) => TIPOS_IMPORTAVEIS.includes(c.tipo));
  // Multas usam o layout da planilha do formulário de multas (ver lerPlanilhaMultas).
  const ehMultas = tipoSelecionado ? prefixoNumeroTipo(tipoSelecionado) === "MT" : false;
  // Multas, NC e Reclamação têm layout de planilha próprio (ver lerPlanilhaMultas / lerPlanilhaOcorrencias).
  const tipoPlanilha: TipoPlanilha = tipoSelecionado ? tipoDaPlanilha(tipoSelecionado) : null;
  const planilhaEspecial = tipoPlanilha !== null;
  // Reimportação: cada tipo guarda o número da planilha em uma chave própria.
  const chaveNumeroPlanilha = ehMultas ? "numero_multa_planilha" : "numero_planilha";
  const naoImportaveisObrigatorios = campos.filter(
    (c) => c.obrigatorio && !TIPOS_IMPORTAVEIS.includes(c.tipo),
  );
  const bloqueioTipo =
    !planilhaEspecial && naoImportaveisObrigatorios.length > 0
      ? `Este tipo tem campos obrigatórios que não entram na planilha (${naoImportaveisObrigatorios
          .map((c) => c.label)
          .join(", ")}). Preencha-os pelo formulário.`
      : "";
  const validas = linhas.filter((l) => !l.erro).length;
  const invalidas = linhas.length - validas;

  function reiniciarArquivo() {
    setArquivo("");
    setLinhas([]);
    setErroArquivo("");
    setResultado(null);
    setProgresso(0);
  }

  function fechar() {
    if (importando) return;
    pedidoAtual.current += 1;
    reiniciarArquivo();
    setTipoId("");
    setVersoes(null);
    onFechar();
  }

  async function escolherTipo(id: string) {
    const pedido = ++pedidoAtual.current;
    setTipoId(id);
    reiniciarArquivo();
    setVersoes(null);
    setCarregandoForm(true);
    try {
      const v = await carregarUltimasVersoes(id);
      if (pedido === pedidoAtual.current) setVersoes(v);
    } catch {
      if (pedido === pedidoAtual.current) toast.error("Não foi possível carregar o formulário do tipo.");
    } finally {
      if (pedido === pedidoAtual.current) setCarregandoForm(false);
    }
  }

  async function baixarModelo() {
    if (!tipoSelecionado) return;
    const XLSX = await import("xlsx");
    if (ehMultas) {
      const ws = XLSX.utils.aoa_to_sheet([COLUNAS_MODELO_MULTAS]);
      ws["!cols"] = COLUNAS_MODELO_MULTAS.map(() => ({ wch: 28 }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Respostas ao formulário 1");
      XLSX.writeFile(wb, "modelo-importacao-multas.xlsx");
      return;
    }
    if (tipoPlanilha) {
      const ws = XLSX.utils.aoa_to_sheet([COLUNAS_MODELO_OCORRENCIAS]);
      ws["!cols"] = COLUNAS_MODELO_OCORRENCIAS.map(() => ({ wch: 28 }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Respostas ao formulário 1");
      XLSX.writeFile(wb, `modelo-importacao-${tipoPlanilha}.xlsx`);
      return;
    }
    const cabecalho = ["TÍTULO (opcional)", ...importaveis.map((c) => c.label)];
    const ws = XLSX.utils.aoa_to_sheet([cabecalho]);
    ws["!cols"] = cabecalho.map(() => ({ wch: 26 }));

    const instrucoes = XLSX.utils.aoa_to_sheet([
      ["CAMPO", "TIPO", "FORMATO / OPÇÕES"],
      ...importaveis.map((c) => [
        c.label,
        TIPO_CAMPO_LABELS[c.tipo],
        [DICA_FORMATO[c.tipo], c.opcoes?.length ? `Opções: ${c.opcoes.join(" | ")}` : ""]
          .filter(Boolean)
          .join(" · "),
      ]),
    ]);
    instrucoes["!cols"] = [{ wch: 40 }, { wch: 24 }, { wch: 70 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Ocorrências");
    XLSX.utils.book_append_sheet(wb, instrucoes, "Instruções");
    const nome = normalizar(tipoSelecionado.nome).replace(/ /g, "-");
    XLSX.writeFile(wb, `modelo-importacao-ocorrencias-${nome}.xlsx`);
  }

  async function lerArquivo(file: File) {
    reiniciarArquivo();
    setArquivo(file.name);
    if (!versoes || !tipoSelecionado) {
      setErroArquivo("Escolha o tipo de ocorrência antes de enviar a planilha.");
      return;
    }
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setErroArquivo("Formato não suportado. Envie um arquivo Excel (.xlsx ou .xls).");
      return;
    }
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
      const planilha = wb.Sheets[wb.SheetNames[0] ?? ""];
      if (!planilha) {
        setErroArquivo("A planilha está vazia.");
        return;
      }
      const matriz = XLSX.utils.sheet_to_json<unknown[]>(planilha, {
        header: 1,
        defval: "",
        blankrows: false,
      });
      if (matriz.length < 2) {
        setErroArquivo("A planilha está vazia ou só tem o cabeçalho.");
        return;
      }

      if (ehMultas) {
        const lida = lerPlanilhaMultas(matriz, campos);
        if (lida.erro) setErroArquivo(lida.erro);
        else setLinhas(lida.linhas ?? []);
        return;
      }

      if (tipoPlanilha === "nc" || tipoPlanilha === "reclamacao") {
        const lida = lerPlanilhaOcorrencias(matriz, tipoPlanilha, campos);
        if (lida.erro) setErroArquivo(lida.erro);
        else setLinhas(lida.linhas ?? []);
        return;
      }

      // Coluna de cada campo do formulário, pelo nome do campo (ignora maiúsculas e acentos).
      const cabecalho = matriz[0] ?? [];
      const colunaDoCampo = new Map<string, number>();
      cabecalho.forEach((cab, indice) => {
        const t = normalizar(cab);
        const campo = importaveis.find(
          (c) => normalizar(c.label) === t && !colunaDoCampo.has(c.id),
        );
        if (campo) colunaDoCampo.set(campo.id, indice);
      });
      const colunaTitulo = cabecalho.findIndex((cab) => normalizar(cab).startsWith("titulo"));
      if (colunaDoCampo.size === 0) {
        setErroArquivo(
          "Nenhuma coluna corresponde aos campos deste tipo. Baixe o modelo para conferir o cabeçalho.",
        );
        return;
      }

      const lidas: LinhaImportada[] = matriz.slice(1).map((linha, i) => {
        const respostas: Respostas = {};
        const erros: string[] = [];
        for (const campo of importaveis) {
          const indice = colunaDoCampo.get(campo.id);
          if (indice === undefined) continue;
          const { valor, erro } = converterValor(campo, linha[indice]);
          if (erro) erros.push(`${campo.label}: ${erro}`);
          else if (valor !== undefined) respostas[campo.id] = valor;
        }
        // Campos obrigatórios e condições de exibição, com as mesmas regras da abertura manual.
        const pendencias = validarCampos(campos, respostas);
        for (const [campoId, msg] of Object.entries(pendencias)) {
          const label = campos.find((c) => c.id === campoId)?.label ?? campoId;
          erros.push(`${label}: ${msg}`);
        }
        const titulo = colunaTitulo >= 0 ? String(linha[colunaTitulo] ?? "").trim() : "";
        return {
          linha: i + 2,
          titulo,
          respostas,
          erro: erros.length > 0 ? erros.join("; ") : undefined,
        };
      });
      setLinhas(lidas);
    } catch {
      setErroArquivo("Não foi possível ler o arquivo. Verifique se é um Excel válido.");
    }
  }

  async function importar() {
    if (!tipoSelecionado || !versoes || bloqueioTipo) return;
    const prontas = linhas.filter((l) => !l.erro);
    const resultados: ResultadoLinha[] = linhas
      .filter((l) => l.erro)
      .map((l) => ({
        linha: l.linha,
        titulo: l.titulo || "—",
        status: "erro",
        detalhe: l.erro ?? "",
      }));

    // Planilhas especiais: quem abre é a pessoa definida em AUTOR_IMPORTACAO_MULTAS, lida do cadastro.
    let autorImportacao: AbrirOcorrenciaInput["autor"];
    if (planilhaEspecial) {
      const colaboradores = await carregarColaboradores().catch(() => []);
      const alvo = colaboradores.find(
        (c) => normalizar(c.nome) === normalizar(AUTOR_IMPORTACAO_MULTAS),
      );
      if (!alvo) {
        toast.error(`"${AUTOR_IMPORTACAO_MULTAS}" não está no cadastro de colaboradores.`);
        return;
      }
      autorImportacao = {
        id: alvo.id,
        nome: alvo.nome,
        email: alvo.email ?? "",
        setor: alvo.setor ?? "",
      };
    }

    // Ocorrências já importadas, pelo número da planilha (atualiza em vez de duplicar).
    const existentes = new Map<string, Ocorrencia>();
    if (planilhaEspecial) {
      const todas = await listarOcorrencias().catch(() => []);
      for (const o of todas) {
        const numero = o.respostas[chaveNumeroPlanilha];
        if (o.tipoId === tipoSelecionado.id && typeof numero === "string" && numero) {
          existentes.set(numero, o);
        }
      }
    }

    setImportando(true);
    setProgresso(0);
    let criadas = 0;
    let atualizadas = 0;
    // Uma por vez: cada abertura gera o número da ocorrência a partir das já cadastradas.
    for (const [i, l] of prontas.entries()) {
      const titulo = l.titulo || tituloDaOcorrencia(campos, l.respostas, tipoSelecionado.nome);
      const jaImportada = planilhaEspecial
        ? existentes.get(String(l.respostas[chaveNumeroPlanilha]))
        : undefined;
      if (jaImportada) {
        try {
          await atualizarRespostasImportadas(jaImportada, l.respostas, autorImportacao);
          if (l.situacao) {
            // Situação da planilha (Resolvida/Arquivada encerra; Em Aberto reabre).
            await aplicarSituacaoPlanilha(
              { ...jaImportada, respostas: { ...jaImportada.respostas, ...l.respostas } },
              l.situacao,
              autorImportacao,
            );
          }
          atualizadas += 1;
          resultados.push({
            linha: l.linha,
            titulo,
            status: "atualizada",
            detalhe: "Dados atualizados.",
            numero: jaImportada.numero,
          });
        } catch (erro) {
          resultados.push({
            linha: l.linha,
            titulo,
            status: "erro",
            detalhe: traduzErro(erro).message || "Não foi possível atualizar.",
          });
        }
        setProgresso(i + 1);
        continue;
      }
      try {
        const criada = await abrirOcorrencia(
          {
            tipo: tipoSelecionado,
            formularioVersao: versoes.formularioVersao,
            fluxoVersao: versoes.fluxoVersao,
            titulo,
            // Multas já trazem os setores envolvidos da planilha; os demais tipos os tiram do formulário.
            respostas: planilhaEspecial
              ? l.respostas
              : {
                  ...l.respostas,
                  // Une os setores do formulário com os já montados da planilha (área envolvida), sem perder nenhum.
                  [CHAVE_SETORES_ENVOLVIDOS]: [
                    ...new Set([
                      ...setoresDoFormulario(campos, l.respostas),
                      ...(Array.isArray(l.respostas[CHAVE_SETORES_ENVOLVIDOS])
                        ? (l.respostas[CHAVE_SETORES_ENVOLVIDOS] as string[])
                        : []),
                    ]),
                  ],
                },
            autor: autorImportacao,
          },
          sessao,
        );
        if (l.situacao) {
          // Linha já resolvida/arquivada na planilha entra encerrada.
          await aplicarSituacaoPlanilha(criada, l.situacao, autorImportacao);
        }
        criadas += 1;
        resultados.push({
          linha: l.linha,
          titulo,
          status: "criada",
          detalhe: "Ocorrência criada.",
          numero: criada.numero,
        });
      } catch (erro) {
        resultados.push({
          linha: l.linha,
          titulo,
          status: "erro",
          detalhe: traduzErro(erro).message || "Não foi possível criar.",
        });
      }
      setProgresso(i + 1);
    }
    resultados.sort((a, b) => a.linha - b.linha);
    setImportando(false);
    setResultado(resultados);
    if (criadas + atualizadas > 0) onImportado(criadas + atualizadas);
    toast.success(`${criadas} criada(s) e ${atualizadas} atualizada(s).`);
  }

  async function baixarResultado() {
    if (!resultado) return;
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.aoa_to_sheet([
      ["LINHA", "TÍTULO", "STATUS", "NÚMERO", "DETALHE"],
      ...resultado.map((r) => [
        r.linha,
        r.titulo,
        r.status,
        r.numero ?? "",
        r.detalhe,
      ]),
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Resultado");
    XLSX.writeFile(wb, "resultado-importacao-ocorrencias.xlsx");
  }

  const criadasNoResultado = resultado?.filter((r) => r.status === "criada").length ?? 0;
  const atualizadasNoResultado = resultado?.filter((r) => r.status === "atualizada").length ?? 0;
  const errosNoResultado = resultado?.filter((r) => r.status === "erro").length ?? 0;

  return (
    <Dialog open={aberto} onOpenChange={(abre) => (!abre ? fechar() : undefined)}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importar ocorrências</DialogTitle>
          <DialogDescription>
            Cadastre várias ocorrências de uma vez. Escolha o tipo, baixe a planilha modelo com as
            colunas do formulário, preencha uma linha por ocorrência e envie o arquivo.
          </DialogDescription>
        </DialogHeader>

        {resultado ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border border-[#E9EEF5] p-3">
                <p className="text-xl font-semibold text-[#1F2937]">{criadasNoResultado}</p>
                <p className="text-[12px] text-[#64748B]">Criadas</p>
              </div>
              <div className="rounded-xl border border-[#E9EEF5] p-3">
                <p className="text-xl font-semibold text-[#1F2937]">{atualizadasNoResultado}</p>
                <p className="text-[12px] text-[#64748B]">Atualizadas</p>
              </div>
              <div className="rounded-xl border border-[#E9EEF5] p-3">
                <p className="text-xl font-semibold text-[#1F2937]">{errosNoResultado}</p>
                <p className="text-[12px] text-[#64748B]">Com erro</p>
              </div>
            </div>
            <div className="max-h-[260px] overflow-y-auto rounded-xl border border-[#E9EEF5]">
              {resultado.map((r) => (
                <div
                  key={`${r.linha}-${r.titulo}`}
                  className="flex items-start justify-between gap-3 border-b border-[#E9EEF5] px-3 py-2 text-[13px] last:border-0"
                >
                  <span className="font-medium text-[#1F2937]">
                    Linha {r.linha} · {r.titulo}
                  </span>
                  <span className={r.status === "erro" ? "text-[#E11D48]" : "text-[#059669]"}>
                    {r.status === "criada"
                      ? `${r.numero} criada`
                      : r.status === "atualizada"
                        ? `${r.numero} atualizada`
                        : r.detalhe}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-[#1F2937]">Tipo de ocorrência</label>
              <Select value={tipoId} onValueChange={(v) => void escolherTipo(v)} disabled={importando}>
                <SelectTrigger>
                  <SelectValue placeholder="Escolha o tipo" />
                </SelectTrigger>
                <SelectContent>
                  {tiposDisponiveis.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {carregandoForm ? (
              <p className="text-[13px] text-[#64748B]">Carregando formulário…</p>
            ) : null}

            {versoes && !planilhaEspecial && importaveis.length === 0 ? (
              <p className="rounded-lg bg-[#FEF3C7] p-3 text-[13px] text-[#92400E]">
                Este tipo não tem campos que possam ser importados por planilha.
              </p>
            ) : null}

            {versoes && (planilhaEspecial || importaveis.length > 0) ? (
              <>
                <button
                  type="button"
                  onClick={() => void baixarModelo()}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1E3A8A] hover:text-[#1E40AF]"
                >
                  <Download className="h-4 w-4" />
                  Baixar planilha modelo
                </button>

                {ehMultas ? (
                  <p className="text-[12px] text-[#64748B]">
                    Planilha de multas: use as colunas do formulário de multas (ver modelo). Os
                    julgamentos &ldquo;Desconsiderada&rdquo; não são importados. Aberta por{" "}
                    {AUTOR_IMPORTACAO_MULTAS}.
                  </p>
                ) : null}

                {ehMultas ? (
                  <div className="rounded-lg border border-[#E9EEF5] p-3 text-[12px] text-[#334155]">
                    <p className="mb-1 font-medium text-[#1F2937]">
                      Onde cada dado da planilha será gravado:
                    </p>
                    {(Object.keys(ROTULO_DADO_MULTA) as DadoMulta[]).map((dado) => (
                      <p key={dado}>
                        {ROTULO_DADO_MULTA[dado]} →{" "}
                        <strong>
                          {mapearCamposMultas(campos).mapa[dado]?.label ?? "campo não encontrado"}
                        </strong>
                      </p>
                    ))}
                  </div>
                ) : null}

                {tipoPlanilha === "reclamacao" || (tipoPlanilha === "nc" && campos.length > 0) ? (
                  <div className="rounded-lg border border-[#E9EEF5] p-3 text-[12px] text-[#334155]">
                    <p className="mb-1 font-medium text-[#1F2937]">
                      Onde cada dado da planilha será gravado:
                    </p>
                    {(
                      ["area", "descricao", "consequencia", "sugestao", "empresa", "reclamante", "responsavel"] as const
                    ).map((dado) => (
                      <p key={dado}>
                        {ROTULO_DADO_OCORRENCIA[dado]} →{" "}
                        <strong>
                          {mapearCamposReclamacao(campos)[dado]?.label ?? "sem campo no formulário (gravado na abertura)"}
                        </strong>
                      </p>
                    ))}
                  </div>
                ) : tipoPlanilha === "nc" ? (
                  <p className="text-[12px] text-[#64748B]">
                    Não Conformidade: a planilha entra pelos campos da abertura de NC. Linhas com
                    Origem &ldquo;Reclamação do Cliente&rdquo; são ignoradas aqui.
                  </p>
                ) : null}

                {bloqueioTipo ? (
                  <p className="rounded-lg bg-[#FEF3C7] p-3 text-[13px] text-[#92400E]">
                    {bloqueioTipo}
                  </p>
                ) : null}

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setArrastando(true);
                  }}
                  onDragLeave={() => setArrastando(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setArrastando(false);
                    const file = e.dataTransfer.files[0];
                    if (file) void lerArquivo(file);
                  }}
                  onClick={() => inputRef.current?.click()}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${
                    arrastando ? "border-[#4F46E5] bg-[#EEF2FF]" : "border-[#D9E0EA] hover:bg-[#F8FAFC]"
                  }`}
                >
                  {arquivo ? (
                    <FileSpreadsheet className="h-8 w-8 text-[#059669]" />
                  ) : (
                    <Upload className="h-8 w-8 text-[#94A3B8]" />
                  )}
                  <p className="mt-2 text-sm font-medium text-[#1F2937]">
                    {arquivo || "Arraste a planilha preenchida aqui ou clique para selecionar"}
                  </p>
                  <p className="text-[12px] text-[#64748B]">.xlsx ou .xls</p>
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void lerArquivo(file);
                      e.target.value = "";
                    }}
                  />
                </div>

                {erroArquivo ? <p className="text-[13px] text-[#E11D48]">{erroArquivo}</p> : null}

                {linhas.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[13px] text-[#1F2937]">
                      <strong>{validas}</strong> linha(s) prontas para importar
                      {invalidas > 0 ? (
                        <>
                          , <strong className="text-[#E11D48]">{invalidas}</strong> com problema
                        </>
                      ) : null}
                      .
                    </p>
                    <div className="max-h-[220px] overflow-y-auto rounded-xl border border-[#E9EEF5]">
                      {linhas.map((l) => (
                        <div
                          key={l.linha}
                          className="flex items-start justify-between gap-3 border-b border-[#E9EEF5] px-3 py-2 text-[13px] last:border-0"
                        >
                          <span className="text-[#1F2937]">
                            Linha {l.linha} · {l.titulo || "(título automático)"}
                          </span>
                          <span className={l.erro ? "text-[#E11D48]" : "text-[#059669]"}>
                            {l.erro ?? "OK"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        )}

        <DialogFooter>
          {resultado ? (
            <>
              <Button variant="outline" onClick={() => void baixarResultado()}>
                <Download className="h-4 w-4" />
                Baixar resultado
              </Button>
              <Button onClick={fechar}>Concluir</Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={fechar} disabled={importando}>
                Cancelar
              </Button>
              <Button
                onClick={() => void importar()}
                disabled={validas === 0 || importando || Boolean(bloqueioTipo)}
              >
                {importando
                  ? `Importando… ${progresso}/${validas}`
                  : `Importar ${validas || ""}`}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
