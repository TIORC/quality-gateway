/**
 * Ciência da ata: mostra quem já respondeu e deixa o convocado marcar
 * "Ciente e concordo" (vale como assinatura), "Discordo" ou "Sugestão", com o texto.
 * A sugestão não conta como ciência.
 * Se alguém discordar, a Qualidade volta a ata para rascunho, edita e envia
 * de novo: isso abre uma nova versão e as respostas anteriores ficam no histórico.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { Check, CircleDashed, ThumbsDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { getSession } from "@/lib/auth";
import type { Ata, AtaAssinatura, TipoReuniao } from "@/lib/atas";
import { DECISAO_CIENCIA_LABELS, type DecisaoCiencia } from "@/lib/atas";
import { convocadosDaAta, listarCienciasDaAta } from "@/lib/atas-base";
import { registrarCiencia } from "@/lib/atas-crud";
import { traduzErro } from "@/lib/organizacao";

interface Props {
  ata: Ata;
  tipo: TipoReuniao | null;
  usuarioId: string | null;
  sessao: ReturnType<typeof getSession>;
  /** Chamado depois de registrar a resposta, para recarregar a lista de atas. */
  onAlterada?: () => void;
}

function quando(valor: string): string {
  try {
    return format(parseISO(valor), "dd/MM/yyyy HH:mm");
  } catch {
    return "";
  }
}

export function AtaCienciaPainel({ ata, tipo, usuarioId, sessao, onAlterada }: Props) {
  const [respostas, setRespostas] = useState<AtaAssinatura[]>([]);
  // Resposta que pede texto: discordância ou sugestão (null = escolhendo).
  const [modo, setModo] = useState<"discordo" | "sugestao" | null>(null);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);

  const convocados = useMemo(() => convocadosDaAta(ata, tipo), [ata, tipo]);

  const carregar = useCallback(async () => {
    try {
      setRespostas(await listarCienciasDaAta(ata.id));
    } catch (e) {
      toast.error(traduzErro(e).message);
    }
  }, [ata.id]);

  useEffect(() => {
    void carregar();
    setModo(null);
    setMotivo("");
  }, [carregar, ata.status, ata.versao]);

  const daVersao = respostas.filter((r) => r.versao === ata.versao);
  const respostaDe = (id: string) => daVersao.find((r) => r.usuario === id);
  const anteriores = respostas.filter((r) => r.versao < ata.versao);
  const nomes = new Map(convocados.map((c) => [c.id, c.nome]));

  const souConvocado = !!usuarioId && convocados.some((c) => c.id === usuarioId);
  const aberta = ata.status === "aguardando_assinatura";
  const minha = usuarioId ? respostaDe(usuarioId) : undefined;
  const ciosos = convocados.filter((c) => respostaDe(c.id)?.decisao === "ciente").length;

  // Nada a mostrar: ata ainda em rascunho e sem histórico.
  if (ata.status === "rascunho" && respostas.length === 0) return null;
  if (convocados.length === 0 && respostas.length === 0) return null;

  async function responder(decisao: DecisaoCiencia) {
    if (enviando) return;
    setEnviando(true);
    try {
      const status = await registrarCiencia(ata.id, decisao, motivo, sessao);
      toast.success(
        decisao === "discordo"
          ? "Discordância registrada. A Qualidade foi avisada pela ata."
          : decisao === "sugestao"
            ? "Sugestão enviada à Qualidade. Sua ciência continua pendente."
            : status === "assinada"
              ? "Ciência registrada. Todos concordaram: ata concluída."
              : "Ciência registrada.",
      );
      setModo(null);
      setMotivo("");
      await carregar();
      onAlterada?.();
    } catch (e) {
      toast.error(traduzErro(e).message);
    } finally {
      setEnviando(false);
    }
  }

  const discordancias = daVersao.filter((r) => r.decisao === "discordo");

  return (
    <section className="rounded-2xl border border-[#DBEAFE] bg-[#F8FAFF] p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1E3A8A]">
          Ciência dos convocados · versão {ata.versao}
        </h3>
        <span className="text-[12px] font-medium text-[#475569]">
          {ciosos} de {convocados.length} cientes
        </span>
      </div>

      {ata.status === "assinada" ? (
        <p className="mb-2 text-[12.5px] font-medium text-[#047857]">
          Ata concluída: todos os convocados deram ciência.
        </p>
      ) : null}
      {aberta && discordancias.length > 0 ? (
        <p className="mb-2 rounded-md bg-[#FEF3C7] px-2.5 py-1.5 text-[12.5px] text-[#92400E]">
          Há discordância. A Qualidade pode voltar a ata para rascunho, editar e enviar uma nova
          versão.
        </p>
      ) : null}

      <ul className="space-y-1.5">
        {convocados.map((c) => {
          const r = respostaDe(c.id);
          return (
            <li key={c.id} className="flex items-start gap-2 text-[13px]">
              {r?.decisao === "ciente" ? (
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
              ) : r?.decisao === "discordo" ? (
                <ThumbsDown className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
              ) : (
                <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" />
              )}
              <span className="min-w-0">
                <strong className="font-semibold text-[#1F2937]">{c.nome}</strong>{" "}
                <span className="text-[#64748B]">
                  {r
                    ? `${DECISAO_CIENCIA_LABELS[r.decisao]} · ${quando(r.assinadoEm)}`
                    : "pendente"}
                </span>
                {r?.decisao === "discordo" && r.motivo ? (
                  <span className="block text-[#991B1B]">Motivo: {r.motivo}</span>
                ) : null}
                {r?.decisao === "sugestao" && r.motivo ? (
                  <span className="block text-[#1E3A8A]">Sugestão: {r.motivo}</span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>

      {aberta && souConvocado ? (
        <div className="mt-3 space-y-2 border-t border-[#DBEAFE] pt-3">
          <p className="text-[12.5px] text-[#475569]">
            {minha
              ? `Sua resposta: ${DECISAO_CIENCIA_LABELS[minha.decisao]}. Você pode mudar enquanto a ata estiver aberta.`
              : "Leia a ata acima e registre sua resposta."}
          </p>
          {modo ? (
            <>
              <Textarea
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder={
                  modo === "discordo"
                    ? "Explique o que está errado ou do que você discorda…"
                    : "Escreva a sugestão de alteração para a Qualidade…"
                }
                className="min-h-[80px] text-[13px]"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={modo === "discordo" ? "destructive" : "default"}
                  disabled={enviando || !motivo.trim()}
                  onClick={() => void responder(modo)}
                >
                  {modo === "discordo" ? "Enviar discordância" : "Enviar sugestão"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setModo(null)}
                  disabled={enviando}
                >
                  Cancelar
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={enviando}
                onClick={() => void responder("ciente")}
              >
                Ciente e concordo
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={enviando}
                onClick={() => setModo("sugestao")}
              >
                Sugerir alteração
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={enviando}
                onClick={() => setModo("discordo")}
              >
                Discordo
              </Button>
            </div>
          )}
        </div>
      ) : null}

      {anteriores.length > 0 ? (
        <details className="mt-3 text-[12px] text-[#475569]">
          <summary className="cursor-pointer font-medium">
            Histórico de versões anteriores ({anteriores.length})
          </summary>
          <ul className="mt-1.5 space-y-1">
            {anteriores.map((r) => (
              <li key={r.id}>
                v{r.versao} · {nomes.get(r.usuario) ?? "Convocado"} ·{" "}
                {DECISAO_CIENCIA_LABELS[r.decisao]}
                {r.motivo ? ` — ${r.motivo}` : ""}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
