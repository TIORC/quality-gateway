import { useState } from "react";
import { toast } from "sonner";

import { FormularioDinamico } from "@/components/ocorrencias/campo-renderer";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { UserSession } from "@/lib/auth";
import type { CampoFormulario, Ocorrencia, Respostas } from "@/lib/ocorrencias";
import { atualizarDadosAbertura } from "@/lib/ocorrencias-crud";
import { traduzErro } from "@/lib/organizacao";

/**
 * Campos da abertura guardados fora do formulário publicado (importações e aberturas antigas).
 * Aparecem no editor só quando o formulário não tem um campo com o mesmo assunto.
 */
const EXTRAS_ABERTURA: { chave: string; rotulo: string; pista: RegExp; longo?: boolean }[] = [
  { chave: "declaracao_multa", rotulo: "Declaração geradora da multa", pista: /declara/, longo: true },
  { chave: "nome_empresa", rotulo: "Nome da empresa", pista: /empresa/ },
  { chave: "competencia_multa", rotulo: "Competência da multa", pista: /competencia/ },
  { chave: "valor_multa", rotulo: "Valor da multa", pista: /valor/ },
  { chave: "responsavel_processo", rotulo: "Responsável pelo processo", pista: /responsav/ },
  { chave: "descricao_processo", rotulo: "Descrição do processo ocorrido", pista: /processo ocorrido/, longo: true },
  { chave: "area_envolvida", rotulo: "Área envolvida", pista: /area envolvida|setor/ },
  { chave: "descricao_nc", rotulo: "Descrição da não conformidade", pista: /nao conformidade|descricao/, longo: true },
  { chave: "consequencia", rotulo: "Consequência", pista: /consequ/, longo: true },
  { chave: "sugestao_solucao", rotulo: "Sugestão de solução", pista: /sugest/, longo: true },
  { chave: "nome_reclamante_planilha", rotulo: "Nome do reclamante", pista: /reclamante/ },
  { chave: "empresa_planilha", rotulo: "Empresa (planilha)", pista: /empresa/ },
  { chave: "responsavel_area_planilha", rotulo: "Responsável da área", pista: /responsav/ },
];

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

interface EditarAberturaDialogProps {
  aberto: boolean;
  ocorrencia: Ocorrencia;
  campos: CampoFormulario[];
  session: UserSession | null;
  onFechar: () => void;
  onSalvo: () => void;
}

export function EditarAberturaDialog({
  aberto,
  ocorrencia: o,
  campos,
  session,
  onFechar,
  onSalvo,
}: EditarAberturaDialogProps) {
  const [respostas, setRespostas] = useState<Respostas>(o.respostas);
  const [titulo, setTitulo] = useState(o.titulo);
  const [salvando, setSalvando] = useState(false);

  // Só os extras que estão guardados e que o formulário publicado não cobre.
  const extras = EXTRAS_ABERTURA.filter(
    (e) =>
      o.respostas[e.chave] !== undefined &&
      !campos.some((c) => e.pista.test(semAcento(c.label))),
  );

  function definir(chave: string, valor: unknown) {
    setRespostas((r) => ({ ...r, [chave]: valor }));
  }

  async function salvar() {
    if (!titulo.trim()) {
      toast.error("O título não pode ficar vazio.");
      return;
    }
    setSalvando(true);
    try {
      await atualizarDadosAbertura(o, respostas, session, titulo);
      toast.success("Dados da abertura atualizados.");
      onSalvo();
      onFechar();
    } catch (e) {
      toast.error(traduzErro(e).message || "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={(abre) => (!abre && !salvando ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar dados da abertura</DialogTitle>
          <DialogDescription>
            Ajuste os dados preenchidos na abertura de {o.numero}. A alteração fica registrada no
            histórico.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[13px] font-medium text-[#1F2937]">Título</label>
            <Input value={titulo} onChange={(ev) => setTitulo(ev.target.value)} disabled={salvando} />
          </div>

          {campos.length > 0 ? (
            <FormularioDinamico
              campos={campos}
              respostas={respostas}
              onChange={definir}
              desabilitado={salvando}
            />
          ) : null}

          {extras.map((e) => (
            <div key={e.chave} className="space-y-1.5">
              <label className="text-[13px] font-medium text-[#1F2937]">{e.rotulo}</label>
              {e.longo ? (
                <Textarea
                  value={String(respostas[e.chave] ?? "")}
                  onChange={(ev) => definir(e.chave, ev.target.value)}
                  disabled={salvando}
                  rows={4}
                />
              ) : (
                <Input
                  value={String(respostas[e.chave] ?? "")}
                  onChange={(ev) => definir(e.chave, ev.target.value)}
                  disabled={salvando}
                />
              )}
            </div>
          ))}

          {campos.length === 0 && extras.length === 0 ? (
            <p className="text-[13px] text-[#64748B]">Não há dados de abertura para editar.</p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button onClick={() => void salvar()} disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar alterações"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
