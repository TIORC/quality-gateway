import { listarPlanos } from "@/lib/planos-base";
import { planoAtrasado, type PlanoAcao } from "@/lib/planos";

/** Vínculo gravado pelo envio da ata (`efetivar_ata`). */
export const VINCULO_ATA = "Ata de Reunião";

export type SituacaoPlanoAta = "concluido" | "atrasado" | "pendente";

export function situacaoDoPlano(plano: Pick<PlanoAcao, "status" | "prazo">): SituacaoPlanoAta {
  if (plano.status === "concluida") return "concluido";
  return planoAtrasado(plano) ? "atrasado" : "pendente";
}

export interface ResumoPlanosAta {
  total: number;
  concluidos: number;
  /** Planos ainda não concluídos (pendentes + atrasados); desconsiderados não contam. */
  abertos: number;
  atrasados: number;
  percentual: number;
  planos: PlanoAcao[];
}

export function resumirPlanos(planos: PlanoAcao[]): ResumoPlanosAta {
  const validos = planos.filter((p) => p.status !== "cancelado");
  const concluidos = validos.filter((p) => p.status === "concluida").length;
  const atrasados = validos.filter((p) => situacaoDoPlano(p) === "atrasado").length;
  return {
    total: validos.length,
    concluidos,
    abertos: validos.length - concluidos,
    atrasados,
    percentual: validos.length ? Math.round((concluidos / validos.length) * 100) : 0,
    planos: validos,
  };
}

/** Planos gerados por atas, agrupados pelo id da ata. */
export async function listarPlanosPorAta(): Promise<Map<string, ResumoPlanosAta>> {
  const todos = await listarPlanos();
  const grupos = new Map<string, PlanoAcao[]>();
  for (const plano of todos) {
    if (plano.vinculoTipo !== VINCULO_ATA || !plano.vinculoId) continue;
    grupos.set(plano.vinculoId, [...(grupos.get(plano.vinculoId) ?? []), plano]);
  }
  return new Map([...grupos].map(([id, lista]) => [id, resumirPlanos(lista)]));
}
