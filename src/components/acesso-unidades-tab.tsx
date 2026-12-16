/**
 * Aba "Acesso por unidade" em Configurações: escolhe quais telas do menu cada unidade
 * libera. Sem restrição (interruptor desligado) = a unidade não limita o menu.
 * Só Qualidade e Desenvolvedor do Sistema editam (ver `podeGerenciarAcessoUnidades`).
 */
import { useState } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ROTAS_DE_GRUPO } from "@/lib/grupos-permissoes";
import { salvarAcessoUnidade, type AcessoUnidade, type Unidade } from "@/lib/organizacao";

interface AcessoUnidadesTabProps {
  podeGerenciar: boolean;
  unidades: Unidade[];
  carregando: boolean;
  onAcessoSalvo: (id: string, acesso: AcessoUnidade) => void;
}

export function AcessoUnidadesTab({ podeGerenciar, unidades, carregando, onAcessoSalvo }: AcessoUnidadesTabProps) {
  const [emEdicao, setEmEdicao] = useState<Unidade | null>(null);
  const [limitar, setLimitar] = useState(false);
  const [rotas, setRotas] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);

  function abrir(unidade: Unidade) {
    setEmEdicao(unidade);
    setLimitar(unidade.acesso.rotas.length > 0);
    setRotas(unidade.acesso.rotas);
  }

  function alternarRota(caminho: string, marcado: boolean) {
    setRotas((atual) => (marcado ? [...atual, caminho] : atual.filter((r) => r !== caminho)));
  }

  async function salvar() {
    if (!emEdicao) return;
    if (limitar && rotas.length === 0) {
      toast.error("Marque pelo menos uma tela, ou desligue a limitação.");
      return;
    }
    const acesso: AcessoUnidade = { rotas: limitar ? rotas : [] };
    setSalvando(true);
    try {
      await salvarAcessoUnidade(emEdicao.id, acesso);
      onAcessoSalvo(emEdicao.id, acesso);
      toast.success(`Acesso da unidade ${emEdicao.nome} salvo.`);
      setEmEdicao(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar o acesso da unidade.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[#E9EEF5] bg-white">
      <div className="border-b border-[#E9EEF5] px-5 py-4">
        <p className="text-[15px] font-semibold text-[#1F2937]">Acesso por unidade</p>
        <p className="text-sm text-[#64748B]">
          Define quais telas do menu cada unidade libera. Quem é da Qualidade ou Desenvolvedor do Sistema não é limitado.
        </p>
      </div>

      {carregando ? (
        <div className="px-4 py-8 text-center text-sm text-[#64748B]">Carregando unidades…</div>
      ) : unidades.length === 0 ? (
        <div className="px-4 py-8 text-center text-sm text-[#64748B]">Nenhuma unidade cadastrada.</div>
      ) : (
        unidades.map((unidade) => (
          <div key={unidade.id} className="flex items-center justify-between gap-3 border-b border-[#E9EEF5] px-5 py-3 last:border-b-0">
            <div>
              <p className="text-sm font-semibold text-[#1F2937]">{unidade.nome}</p>
              <p className="text-xs text-[#64748B]">
                {unidade.acesso.rotas.length > 0
                  ? `${unidade.acesso.rotas.length} telas liberadas`
                  : "Sem restrição de telas"}
              </p>
            </div>
            {podeGerenciar ? (
              <Button variant="outline" size="sm" onClick={() => abrir(unidade)}>
                Editar acesso
              </Button>
            ) : null}
          </div>
        ))
      )}

      <Dialog open={emEdicao !== null} onOpenChange={(aberto) => !aberto && setEmEdicao(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Acesso da unidade {emEdicao?.nome}</DialogTitle>
            <DialogDescription>Escolha as telas do menu que as pessoas desta unidade podem abrir.</DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-[#E9EEF5] p-3">
            <div>
              <Label className="text-sm font-semibold">Limitar telas desta unidade</Label>
              <p className="text-xs text-[#64748B]">Desligado: a unidade não limita o menu.</p>
            </div>
            <Switch checked={limitar} onCheckedChange={setLimitar} />
          </div>

          {limitar ? (
            <div className="grid max-h-80 gap-2 overflow-y-auto pr-1">
              {ROTAS_DE_GRUPO.map((item) => (
                <label key={item.path} className="flex items-center gap-2 text-sm text-[#1F2937]">
                  <Checkbox
                    checked={rotas.includes(item.path)}
                    onCheckedChange={(marcado) => alternarRota(item.path, marcado === true)}
                  />
                  {item.label}
                </label>
              ))}
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={() => setEmEdicao(null)} disabled={salvando}>
              Cancelar
            </Button>
            <Button onClick={() => void salvar()} disabled={salvando}>
              {salvando ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
