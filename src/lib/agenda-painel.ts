/**
 * Itens da agenda que vêm de outros módulos e aparecem só para quem tem relação com
 * eles: prazos de ações em que a pessoa é responsável, e auditorias em que é auditora,
 * líder do setor auditado ou colaboradora envolvida.
 */
import { startOfDay } from "date-fns";
import type { UserSession } from "@/lib/auth";
import type { Auditoria } from "@/lib/auditorias";
import type { EventoAgenda } from "@/lib/atas-calendario";
import { liderDoSetor } from "@/lib/permissoes";
import type { PlanoAcao } from "@/lib/planos";
import { ehResponsavel } from "@/lib/planos-inter";

export interface ExtraAgenda {
  chave: string;
  tipo: "prazo" | "auditoria";
  /** Dia do evento (início do dia). */
  data: Date;
  titulo: string;
  detalhe: string;
  planoId?: string;
  auditoriaId?: string;
  /** Auditor: pode abrir o botão de relatório. */
  auditor?: boolean;
}

const ENCERRADOS = new Set(["concluida", "cancelado"]);

/** `AAAA-MM-DD` → início do dia (meio-dia evita erro de fuso). */
function dataDoIso(valor: string): Date | null {
  const data = new Date(`${valor.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(data.getTime())) return null;
  data.setHours(0, 0, 0, 0);
  return data;
}

export function montarExtrasPainel(
  planos: PlanoAcao[],
  auditorias: Auditoria[],
  sessao: UserSession | null,
  usuarioId: string | null,
): ExtraAgenda[] {
  const itens: ExtraAgenda[] = [];

  for (const p of planos) {
    if (ENCERRADOS.has(p.status) || !p.prazo) continue;
    if (!ehResponsavel(p, sessao)) continue;
    const data = dataDoIso(p.prazo);
    if (!data) continue;
    itens.push({
      chave: `prazo-${p.id}`,
      tipo: "prazo",
      data,
      titulo: p.titulo,
      detalhe: `Prazo da ação${p.codigo ? ` ${p.codigo}` : ""}`,
      planoId: p.id,
    });
  }

  const ids = new Set([usuarioId, (sessao?.colaboradorId ?? "").trim()].filter(Boolean) as string[]);
  for (const a of auditorias) {
    if (!a.dataPlanejada) continue;
    const auditor = a.auditores.some((pessoa) => ids.has(pessoa.id));
    const auditado = a.auditados.some((pessoa) => ids.has(pessoa.id));
    const lider = a.setoresAuditados.some((setor) => liderDoSetor(sessao, setor));
    if (!auditor && !auditado && !lider) continue;
    const data = dataDoIso(a.dataPlanejada);
    if (!data) continue;
    itens.push({
      chave: `auditoria-${a.id}`,
      tipo: "auditoria",
      data,
      titulo: a.titulo,
      detalhe: `Auditoria${a.codigo ? ` ${a.codigo}` : ""}`,
      auditoriaId: a.id,
      auditor,
    });
  }

  return itens;
}

/**
 * Prazos e auditorias no formato da agenda, entre `inicio` e `fim` (inclusive).
 * Prazo vencido antes de hoje fica "atrasada"; no dia ou depois, "prazo".
 */
export function montarEventosExtras(
  extras: ExtraAgenda[],
  inicio: Date,
  fim: Date,
  hoje: Date,
): EventoAgenda[] {
  const inicioDia = startOfDay(inicio);
  const fimDia = startOfDay(fim);
  const resultado: EventoAgenda[] = [];
  for (const extra of extras) {
    if (extra.data < inicioDia || extra.data > fimDia) continue;
    const atrasado = extra.tipo === "prazo" && extra.data < startOfDay(hoje);
    resultado.push({
      chave: extra.chave,
      titulo: extra.titulo,
      data: extra.data,
      horario: null,
      situacao: atrasado ? "atrasada" : extra.tipo,
      tipo: null,
      ata: null,
      agendado: null,
      extra,
    });
  }
  return resultado;
}
