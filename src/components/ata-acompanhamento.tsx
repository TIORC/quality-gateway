/**
 * Acompanhamento da ata para a Qualidade: quem leu e deu ciência, com a unidade e o
 * setor de cada pessoa, e filtro por "Lido e ciente" e outras situações.
 */
import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { getSession } from "@/lib/auth";
import type { Ata } from "@/lib/atas";
import { DECISAO_CIENCIA_LABELS } from "@/lib/atas";
import { acompanhamentoAta, type LinhaAcompanhamento } from "@/lib/atas-crud";
import { traduzErro } from "@/lib/organizacao";

type Sessao = ReturnType<typeof getSession>;
type Filtro = "todos" | "lido_ciente" | "lido_sem_ciencia" | "nao_lido" | "respostas";

const ROTULO_FILTRO: Record<Filtro, string> = {
  todos: "Todos os convocados",
  lido_ciente: "Lido e ciente",
  lido_sem_ciencia: "Lido, sem ciência",
  nao_lido: "Não lido",
  respostas: "Discordância ou sugestão",
};

function quando(valor: string | null): string {
  if (!valor) return "";
  try {
    return format(parseISO(valor), "dd/MM/yyyy HH:mm");
  } catch {
    return "";
  }
}

export function AtaAcompanhamento({ ata, sessao }: { ata: Ata; sessao: Sessao }) {
  const [linhas, setLinhas] = useState<LinhaAcompanhamento[]>([]);
  const [filtro, setFiltro] = useState<Filtro>("todos");

  useEffect(() => {
    let ativo = true;
    acompanhamentoAta(ata.id, sessao)
      .then((lista) => {
        if (ativo) setLinhas(lista);
      })
      .catch((e) => {
        if (ativo) toast.error(traduzErro(e).message);
      });
    return () => {
      ativo = false;
    };
    // A lista muda com a versão e o andamento da ata, não com cada render da sessão.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ata.id, ata.versao, ata.status]);

  const filtradas = useMemo(
    () =>
      linhas.filter((l) => {
        switch (filtro) {
          case "lido_ciente":
            return !!l.vistoEm && l.decisao === "ciente";
          case "lido_sem_ciencia":
            return !!l.vistoEm && l.decisao !== "ciente";
          case "nao_lido":
            return !l.vistoEm;
          case "respostas":
            return l.decisao === "discordo" || l.decisao === "sugestao";
          default:
            return true;
        }
      }),
    [linhas, filtro],
  );

  const liCiente = linhas.filter((l) => !!l.vistoEm && l.decisao === "ciente").length;

  return (
    <section className="rounded-2xl border border-[#E2E8F0] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1E3A8A]">
          Acompanhamento · versão {ata.versao}
        </h3>
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-[#475569]">
            {liCiente} de {linhas.length} lido e ciente
          </span>
          <Select value={filtro} onValueChange={(v) => setFiltro(v as Filtro)}>
            <SelectTrigger className="h-8 w-[200px] text-[12.5px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(ROTULO_FILTRO) as Filtro[]).map((f) => (
                <SelectItem key={f} value={f}>
                  {ROTULO_FILTRO[f]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {filtradas.length === 0 ? (
        <p className="text-[12.5px] text-[#94A3B8]">Nenhum convocado nesta situação.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-left text-[#64748B]">
                <th className="py-1.5 pr-3 font-semibold">Pessoa</th>
                <th className="py-1.5 pr-3 font-semibold">Unidade</th>
                <th className="py-1.5 pr-3 font-semibold">Setor</th>
                <th className="py-1.5 pr-3 font-semibold">Leitura</th>
                <th className="py-1.5 font-semibold">Resposta</th>
              </tr>
            </thead>
            <tbody>
              {filtradas.map((l) => (
                <tr key={l.usuarioId} className="border-b border-[#F1F5F9] align-top">
                  <td className="py-1.5 pr-3 font-medium text-[#1F2937]">{l.nome || "—"}</td>
                  <td className="py-1.5 pr-3 text-[#334155]">{l.unidade || "—"}</td>
                  <td className="py-1.5 pr-3 text-[#334155]">{l.setor || "—"}</td>
                  <td className="py-1.5 pr-3 text-[#334155]">
                    {l.vistoEm ? `Lido em ${quando(l.vistoEm)}` : "Não lido"}
                  </td>
                  <td className="py-1.5 text-[#334155]">
                    {l.decisao ? (
                      <>
                        {DECISAO_CIENCIA_LABELS[l.decisao]} · {quando(l.assinadoEm)}
                        {l.motivo ? <span className="block text-[#64748B]">{l.motivo}</span> : null}
                      </>
                    ) : (
                      "Sem resposta"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
