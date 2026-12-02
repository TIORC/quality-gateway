/**
 * Pesquisas de satisfação: respostas de clientes (empresa, pessoa, unidade e as
 * notas de 1 a 10 de cada pergunta).
 *
 * Fonte: `public.pesquisas_satisfacao` (ver a migration de mesmo nome). A primeira
 * pergunta é obrigatória; as demais podem ficar vazias (ver a migration
 * `20261019060000_pesquisas_satisfacao_so_atendimento`).
 */

import { exigirCloud } from "@/integrations/supabase/client";
import {
  chaveEmpresaDo,
  chaveNomeDo,
  listarModelosPesquisa,
  type RespostaPesquisa,
} from "@/lib/pesquisas-modelos";

/** Chaves das cinco perguntas com nota de 1 a 10, na ordem do formulário. */
export const PERGUNTAS_NOTA = [
  {
    chave: "notaAtendimento",
    rotulo: "Avaliação do nosso atendimento",
    pergunta: "Como você avalia o nosso atendimento?",
  },
  {
    chave: "notaQualidade",
    rotulo: "Qualidade dos serviços prestados",
    pergunta: "Como você avalia a qualidade dos serviços prestados?",
  },
  {
    chave: "notaOrientacoes",
    rotulo: "Orientações técnicas do time Orcoma",
    pergunta: "Como você avalia as orientações técnicas do time Orcoma?",
  },
  {
    chave: "notaPrazos",
    rotulo: "Cumprimento dos prazos",
    pergunta: "Como você avalia o cumprimento dos prazos?",
  },
  {
    chave: "notaRecomendacao",
    rotulo: "Probabilidade de recomendar",
    pergunta: "Qual a probabilidade de você nos recomendar?",
  },
] as const;

export type ChavePergunta = (typeof PERGUNTAS_NOTA)[number]["chave"];

export interface PesquisaSatisfacao {
  id: string;
  criadoEm: string;
  empresa: string;
  nomePessoa: string;
  unidade: string;
  notaAtendimento: number | null;
  notaQualidade: number | null;
  notaOrientacoes: number | null;
  notaPrazos: number | null;
  notaRecomendacao: number | null;
  sugestao: string;
}

/** Lista todas as respostas, da mais recente para a mais antiga. */
export async function listarPesquisas(): Promise<PesquisaSatisfacao[]> {
  const { data, error } = await exigirCloud()
    .from("pesquisas_satisfacao")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    criadoEm: row.created_at,
    empresa: row.empresa,
    nomePessoa: row.nome_pessoa,
    unidade: row.unidade,
    notaAtendimento: row.nota_atendimento,
    notaQualidade: row.nota_qualidade,
    notaOrientacoes: row.nota_orientacoes,
    notaPrazos: row.nota_prazos,
    notaRecomendacao: row.nota_recomendacao,
    sugestao: row.sugestao,
  }));
}

/** Nota mínima aceitável: respostas com média abaixo dela viram reclamação. */
export const MEDIA_MINIMA_SATISFACAO = 8;

export interface ReclamacaoPesquisa {
  id: string;
  criadoEm: string;
  empresa: string;
  /** Média (uma casa decimal) das notas respondidas. */
  nota: number;
  descricao: string;
}

/** Média das notas respondidas de uma resposta (ignora as em branco); `null` se não houver nota. */
export function mediaDaPesquisa(p: PesquisaSatisfacao): number | null {
  const notas = PERGUNTAS_NOTA.map((q) => p[q.chave]).filter(
    (n): n is number => typeof n === "number",
  );
  if (!notas.length) return null;
  return notas.reduce((t, n) => t + n, 0) / notas.length;
}

/**
 * Todas as respostas com média abaixo de 8, da mais recente para a mais antiga:
 * as do formulário fixo (`pesquisas_satisfacao`) e as das pesquisas criadas no
 * construtor (`pesquisas_respostas`, média das perguntas de escala e NPS).
 */
export async function listarReclamacoesPesquisas(): Promise<ReclamacaoPesquisa[]> {
  const [pesquisas, modelos, respostasModelos] = await Promise.all([
    listarPesquisas(),
    listarModelosPesquisa(),
    listarTodasRespostasModelos(),
  ]);
  const reclamacoes: ReclamacaoPesquisa[] = [];

  for (const p of pesquisas) {
    const media = mediaDaPesquisa(p);
    if (media === null || media >= MEDIA_MINIMA_SATISFACAO) continue;
    reclamacoes.push({
      id: p.id,
      criadoEm: p.criadoEm,
      empresa: p.empresa,
      nota: Math.round(media * 10) / 10,
      descricao: p.sugestao,
    });
  }

  for (const r of respostasModelos) {
    const modelo = modelos.find((m) => m.id === r.modeloId);
    if (!modelo) continue;
    const notas = modelo.perguntas
      .filter((q) => q.tipo === "escala" || q.tipo === "nps")
      .map((q) => r.respostas[q.id])
      .filter((v): v is number => typeof v === "number");
    if (!notas.length) continue;
    const media = notas.reduce((t, n) => t + n, 0) / notas.length;
    if (media >= MEDIA_MINIMA_SATISFACAO) continue;

    const chaveEmpresa = chaveEmpresaDo(modelo.perguntas);
    const chaveNome = chaveNomeDo(modelo.perguntas);
    const descricao = modelo.perguntas
      .filter((q) => q.tipo === "texto_longo" || q.tipo === "texto_curto")
      .filter((q) => q.id !== chaveEmpresa && q.id !== chaveNome)
      .map((q) => r.respostas[q.id])
      .filter((v): v is string => typeof v === "string" && v.trim() !== "")
      .join("\n");
    const empresa = chaveEmpresa ? r.respostas[chaveEmpresa] : "";
    reclamacoes.push({
      id: r.id,
      criadoEm: r.criadoEm,
      empresa: typeof empresa === "string" ? empresa.trim() : "",
      nota: Math.round(media * 10) / 10,
      descricao,
    });
  }

  return reclamacoes.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}

async function listarTodasRespostasModelos(): Promise<
  { id: string; modeloId: string; criadoEm: string; respostas: RespostaPesquisa }[]
> {
  const { data, error } = await exigirCloud()
    .from("pesquisas_respostas")
    .select("id, modelo_id, created_at, respostas");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    modeloId: row.modelo_id,
    criadoEm: row.created_at,
    respostas: row.respostas as unknown as RespostaPesquisa,
  }));
}

export interface RespostaPesquisaCliente {
  empresa: string;
  email: string;
  nomePessoa: string;
  unidade: string;
  notaAtendimento: number;
  notaQualidade: number;
  notaOrientacoes: number;
  notaPrazos: number;
  notaRecomendacao: number;
  sugestao: string;
}

/** Grava a resposta do formulário público. */
export async function registrarRespostaPesquisa(resposta: RespostaPesquisaCliente): Promise<void> {
  const { error } = await exigirCloud()
    .from("pesquisas_satisfacao")
    .insert({
      empresa: resposta.empresa,
      email: resposta.email,
      nome_pessoa: resposta.nomePessoa,
      unidade: resposta.unidade,
      nota_atendimento: resposta.notaAtendimento,
      nota_qualidade: resposta.notaQualidade,
      nota_orientacoes: resposta.notaOrientacoes,
      nota_prazos: resposta.notaPrazos,
      nota_recomendacao: resposta.notaRecomendacao,
      sugestao: resposta.sugestao,
    });
  if (error) throw new Error(error.message);
}

/** Média (uma casa decimal) de cada pergunta, ignorando respostas em branco. */
export function mediaPorPergunta(pesquisas: PesquisaSatisfacao[]) {
  return PERGUNTAS_NOTA.map((pergunta) => {
    const notas = pesquisas
      .map((p) => p[pergunta.chave])
      .filter((nota): nota is number => typeof nota === "number");
    const soma = notas.reduce((total, nota) => total + nota, 0);
    const media = notas.length ? Math.round((soma / notas.length) * 10) / 10 : 0;
    return { chave: pergunta.chave, rotulo: pergunta.rotulo, media };
  });
}

/** Média Geral: média das médias de todas as perguntas. */
export function mediaGeral(pesquisas: PesquisaSatisfacao[]): number {
  const medias = mediaPorPergunta(pesquisas).map((item) => item.media);
  if (!pesquisas.length) return 0;
  return Math.round((medias.reduce((t, m) => t + m, 0) / medias.length) * 10) / 10;
}
