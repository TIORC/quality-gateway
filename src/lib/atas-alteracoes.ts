/**
 * Comparação entre duas versões enviadas de uma ata (a assinada e a nova).
 * Os pontos alterados são guardados e destacados para os convocados. Pauta marcada
 * como Gestão de Pessoas não mostra o conteúdo: só o item e o aviso.
 */
import {
  ehGestaoPessoas,
  type DocumentoAta,
  type ParticipanteDocumento,
  type PautaDocumento,
  type PlanoDocumento,
} from "@/lib/atas";

export const SECAO_DADOS = "Dados";
export const SECAO_PAUTA = "Pauta";
export const SECAO_PLANO = "Plano de ação";
export const SECAO_PARTICIPANTES = "Participantes";

/** Alteração de uma versão, pronta para guardar (sem id nem versão). */
export interface ItemAlteracao {
  secao: string;
  /** Número do item (1 a n) dentro da seção; `null` para dados gerais. */
  item: number | null;
  rotulo: string;
  antes: string;
  depois: string;
}

/** Alteração já guardada no banco. */
export interface AlteracaoAta extends ItemAlteracao {
  id: string;
  versao: number;
}

/** Conteúdo de uma versão enviada. */
export interface VersaoAta {
  versao: number;
  titulo: string;
  dataReuniao: string;
  texto: string;
  documento: DocumentoAta;
}

const RESTRITO = "Gestão de Pessoas";

function trecho(valor: string | undefined): string {
  return (valor ?? "").replace(/\s+/g, " ").trim();
}

function resumoPauta(p: PautaDocumento | undefined): string {
  if (!p) return "";
  return [p.area, p.pauta, p.descricao].map(trecho).filter(Boolean).join(" · ");
}

function resumoPlano(p: PlanoDocumento | undefined): string {
  if (!p) return "";
  return [p.oQue, p.como, p.quem, p.quando, p.status].map(trecho).filter(Boolean).join(" · ");
}

function resumoParticipante(p: ParticipanteDocumento | undefined): string {
  if (!p) return "";
  return [p.nome, p.cargo, p.situacao ?? ""].map(trecho).filter(Boolean).join(" · ");
}

/** Compara listas item a item (pela posição). Itens de Gestão de Pessoas não expõem o conteúdo. */
function compararLista<T>(
  secao: string,
  antes: T[],
  depois: T[],
  resumo: (x: T | undefined) => string,
  restrito: (x: T | undefined) => boolean,
  nome: (x: T | undefined, posicao: number) => string,
): ItemAlteracao[] {
  const saida: ItemAlteracao[] = [];
  const total = Math.max(antes.length, depois.length);
  for (let i = 0; i < total; i++) {
    const a = antes[i];
    const b = depois[i];
    if (a !== undefined && b !== undefined && trecho(resumo(a)) === trecho(resumo(b))) continue;
    const oculto = restrito(a) || restrito(b);
    const situacao = a === undefined ? "adicionado" : b === undefined ? "removido" : "alterado";
    const base = nome(b ?? a, i + 1);
    saida.push({
      secao,
      item: i + 1,
      rotulo: oculto ? `${base} · ${RESTRITO} (${situacao})` : `${base} (${situacao})`,
      antes: oculto ? "" : resumo(a),
      depois: oculto ? "" : resumo(b),
    });
  }
  return saida;
}

const CAMPOS_DADOS: [string, (v: VersaoAta) => string][] = [
  ["Título", (v) => v.titulo],
  ["Data da reunião", (v) => v.dataReuniao],
  ["Áreas", (v) => v.documento.areas],
  ["Horário", (v) => v.documento.horario],
  ["Elaborado por", (v) => v.documento.elaboradoPor],
  ["Observações", (v) => v.texto],
];

/** Pontos alterados de `depois` em relação a `antes`. */
export function compararVersoes(antes: VersaoAta, depois: VersaoAta): ItemAlteracao[] {
  const saida: ItemAlteracao[] = [];
  for (const [rotulo, valor] of CAMPOS_DADOS) {
    const a = valor(antes);
    const b = valor(depois);
    if (trecho(a) !== trecho(b)) {
      saida.push({ secao: SECAO_DADOS, item: null, rotulo, antes: trecho(a), depois: trecho(b) });
    }
  }
  saida.push(
    ...compararLista<PautaDocumento>(
      SECAO_PAUTA,
      antes.documento.pauta,
      depois.documento.pauta,
      resumoPauta,
      (x) => ehGestaoPessoas(x),
      (x, n) => (x?.numero?.trim() ? `Item ${x.numero.trim()}` : `Item ${n}`),
    ),
    ...compararLista<PlanoDocumento>(
      SECAO_PLANO,
      antes.documento.plano,
      depois.documento.plano,
      resumoPlano,
      () => false,
      (x, n) => `Ação ${x?.numero?.trim() || n}`,
    ),
    ...compararLista<ParticipanteDocumento>(
      SECAO_PARTICIPANTES,
      antes.documento.participantes,
      depois.documento.participantes,
      resumoParticipante,
      () => false,
      (x, n) => `Participante ${n}${x?.nome ? ` (${trecho(x.nome)})` : ""}`,
    ),
  );
  return saida;
}

/** Posições (base 0) da pauta, do plano ou dos participantes alterados, para destacar. */
export function posicoesAlteradas(
  alteracoes: { secao: string; item: number | null }[],
  secao: string,
): Set<number> {
  const conjunto = new Set<number>();
  for (const a of alteracoes) {
    if (a.secao === secao && a.item !== null) conjunto.add(a.item - 1);
  }
  return conjunto;
}
