import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatarPrazo, STATUS_ACAO_LABELS } from "@/lib/planos";
import { situacaoDoPlano, type ResumoPlanosAta, type SituacaoPlanoAta } from "@/lib/atas-planos";

const ROTULO: Record<SituacaoPlanoAta, string> = {
  concluido: "Concluído",
  pendente: "Pendente",
  atrasado: "Atrasado",
};
const COR: Record<SituacaoPlanoAta, string> = {
  concluido: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  pendente: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  atrasado: "bg-destructive/15 text-destructive",
};

export function AtaPlanosDialog({
  titulo,
  resumo,
  onFechar,
}: {
  titulo: string;
  resumo: ResumoPlanosAta | null;
  onFechar: () => void;
}) {
  return (
    <Dialog open={resumo !== null} onOpenChange={(aberto) => (!aberto ? onFechar() : undefined)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Planos de ação · {titulo}</DialogTitle>
          <DialogDescription>
            {resumo
              ? `${resumo.concluidos} de ${resumo.total} concluídos (${resumo.percentual}%)`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto">
          {resumo?.planos.map((plano) => {
            const situacao = situacaoDoPlano(plano);
            return (
              <li key={plano.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    <span className="text-muted-foreground">{plano.codigo}</span> {plano.titulo}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {plano.responsavelNome || "Sem responsável"} · prazo {formatarPrazo(plano.prazo)} ·{" "}
                    {STATUS_ACAO_LABELS[plano.status]}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${COR[situacao]}`}>
                  {ROTULO[situacao]}
                </span>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
