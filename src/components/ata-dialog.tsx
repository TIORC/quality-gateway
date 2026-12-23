import { useEffect, useState } from "react";
import { AlertTriangle, ClipboardCheck, ClipboardPaste, X } from "lucide-react";
import { toast } from "sonner";
import { AtaPrevia } from "@/components/ata-previa";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getSession } from "@/lib/auth";
import type {
  Ata,
  DocumentoAta,
  UsuarioRef,
  OrigemAta,
  ParticipanteDocumento,
  PautaDocumento,
  PlanoDocumento,
  TipoReuniao,
} from "@/lib/atas";
import { NOME_DOCUMENTO_PADRAO } from "@/lib/atas";

/** Título salvo na ata (agenda e listagens): sai das Áreas, sem campo próprio no formulário. */
function tituloDaAta(areas: string): string {
  return areas.trim() || "Ata de reunião estratégica";
}
import { documentoVazio, listarUsuariosDasAtas, type UsuarioAtaRow } from "@/lib/atas-base";
import { atualizarAta, criarAta, efetivarAta, notificarCopiaAta, registrarAlteracoesAta, versoesDaAta } from "@/lib/atas-crud";
import { compararVersoes } from "@/lib/atas-alteracoes";
import { Checkbox } from "@/components/ui/checkbox";
import { SigiloPainel } from "@/components/sigilo-painel";
import { conteudoSigilosoDaAta, protegerDocumento } from "@/lib/atas-sigilo";
import { useSigiloDesbloqueado } from "@/lib/sigilo";
import {
  indicesComErro,
  lerAtaDeTexto,
  SITUACOES_PRESENCA,
  type AvisoImportacao,
} from "@/lib/atas-importar";
import { traduzErro } from "@/lib/organizacao";

interface CampoProps {
  rotulo: string;
  children: React.ReactNode;
}

function Campo({ rotulo, children }: CampoProps) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label className="text-[13px] font-medium text-[#1F2937]">{rotulo}</Label>
      {children}
    </div>
  );
}

/** Campo pequeno usado dentro das linhas das tabelas. */
function Mini({ rotulo, children }: CampoProps) {
  return (
    <div className="min-w-0 space-y-1">
      <span className="text-[11px] font-medium text-[#64748B]">{rotulo}</span>
      {children}
    </div>
  );
}

/** Remove acentos e põe em minúsculas, para comparar nomes na busca. */
function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/**
 * Campo de nome do participante. Digitar "@" abre a lista de pessoas do cadastro;
 * ao escolher, o nome entra no campo e a pessoa recebe a cópia da ata.
 */
function NomeComMencao({
  valor,
  pessoas,
  onChange,
}: {
  valor: string;
  pessoas: UsuarioAtaRow[];
  onChange: (nome: string, usuarioId?: string) => void;
}) {
  const [focado, setFocado] = useState(false);
  const busca = /@([^@]*)$/.exec(valor);
  const termo = busca?.[1] !== undefined ? semAcento(busca[1].trim()) : null;
  const sugestoes =
    termo === null
      ? []
      : pessoas.filter((p) => semAcento(p.nome).includes(termo)).slice(0, 6);

  return (
    <div className="relative">
      <Input
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocado(true)}
        onBlur={() => setFocado(false)}
        placeholder="Digite @ para escolher a pessoa"
      />
      {focado && sugestoes.length > 0 ? (
        <ul className="absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-md border border-border bg-popover py-1 text-sm text-popover-foreground shadow-md">
          {sugestoes.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                // mousedown sem perder o foco do campo: o clique chega antes do blur.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChange(valor.replace(/@[^@]*$/, p.nome), p.id)}
                className="block w-full px-3 py-1.5 text-left hover:bg-accent"
              >
                {p.nome}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

interface AtaDialogProps {
  aberto: boolean;
  /** Ata em edição; `null`/ausente = novo cadastro. */
  ata: Ata | null;
  /** Tipos de reunião (usados só para atas já vinculadas a um tipo). */
  tipos: TipoReuniao[];
  /** Quem pode efetivar atas (Qualidade e quem gerencia o portal). */
  podeCriarSimples: boolean;
  /**
   * Nova ata vinculada a uma reunião de tipo (ex.: "Fazer ata da reunião" na agenda):
   * já vem com o tipo, a data e os convocados do tipo.
   */
  inicial?: { tipoReuniaoId: string; dataReuniao: string } | null;
  onFechar: () => void;
  onSalvo: () => void;
}

/** Data de hoje no formato `AAAA-MM-DD`, no fuso local (não UTC). */
function dataDeHoje(): string {
  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${agora.getFullYear()}-${mes}-${dia}`;
}

/** Números das ações do modelo, usados como ponto de partida do plano. */
const NUMEROS_PLANO_PADRAO = ["1.1", "1.2", "2.1", "3.1", "4.1", "5.1"];
const PAUTAS_PADRAO = 5;

/** Linhas do formulário carregam um `id` estável para o React. */
type LinhaPauta = PautaDocumento & { id: number };
type LinhaPlano = PlanoDocumento & { id: number };
type LinhaParticipante = ParticipanteDocumento & { id: number };

let proximoId = 0;
function novoId(): number {
  proximoId += 1;
  return proximoId;
}

function novaPauta(): LinhaPauta {
  return { id: novoId(), area: "", pauta: "", descricao: "" };
}

function novoPlano(numero = ""): LinhaPlano {
  return { id: novoId(), numero, oQue: "", como: "", quem: "", quando: "", status: "" };
}

function novoParticipante(): LinhaParticipante {
  return { id: novoId(), nome: "", cargo: "" };
}

function planoInicial(): LinhaPlano[] {
  return NUMEROS_PLANO_PADRAO.map((numero) => novoPlano(numero));
}

function pautaInicial(): LinhaPauta[] {
  return Array.from({ length: PAUTAS_PADRAO }, () => novaPauta());
}

/**
 * Ata padronizada: toda nova ata é criada como avulsa, sem tipo de reunião.
 * Atas já existentes mantêm a origem e o tipo com que foram criadas.
 */
function origemDaAta(ata: Ata | null): OrigemAta {
  if (ata && (ata.origem === "simples" || ata.origem === "sistema")) return ata.origem;
  return "simples";
}

export function AtaDialog({
  aberto,
  ata,
  tipos,
  podeCriarSimples,
  inicial = null,
  onFechar,
  onSalvo,
}: AtaDialogProps) {
  const [tipoReuniaoId, setTipoReuniaoId] = useState("");
  const [dataReuniao, setDataReuniao] = useState("");
  const [nomeDocumento, setNomeDocumento] = useState("");
  const [marcados, setMarcados] = useState<UsuarioRef[]>([]);
  const [pessoas, setPessoas] = useState<UsuarioAtaRow[]>([]);
  const [areas, setAreas] = useState("");
  const [horario, setHorario] = useState("");
  const [pauta, setPauta] = useState<LinhaPauta[]>(pautaInicial);
  const [plano, setPlano] = useState<LinhaPlano[]>(planoInicial);
  const [participantes, setParticipantes] = useState<LinhaParticipante[]>([]);
  const [texto, setTexto] = useState("");
  const [elaboradoPor, setElaboradoPor] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [confirmarEfetivacao, setConfirmarEfetivacao] = useState(false);
  const [textoColado, setTextoColado] = useState("");
  const [avisosImportacao, setAvisosImportacao] = useState<AvisoImportacao[]>([]);
  const [importou, setImportou] = useState(false);
  const [sigilosa, setSigilosa] = useState(false);
  const [sigiloCarregado, setSigiloCarregado] = useState(false);
  const sigiloAberto = useSigiloDesbloqueado();
  // Ata sigilosa já salva: só edita depois de abrir o conteúdo com a senha.
  const aguardandoSigilo = ata?.documento.sigilosa === true && !sigiloCarregado;

  const editando = ata !== null;
  const origem: OrigemAta = ata ? origemDaAta(ata) : inicial ? "sistema" : "simples";
  // Só atas já vinculadas a um tipo mostram o campo de tipo (somente leitura).
  const mostrarTipo = editando && origem === "sistema";

  // Pessoas que podem ser marcadas na ata (aparecem na agenda delas).
  useEffect(() => {
    if (!aberto) return;
    let ativo = true;
    listarUsuariosDasAtas()
      .then((lista) => {
        if (ativo) setPessoas(lista);
      })
      .catch(() => {
        if (ativo) setPessoas([]);
      });
    return () => {
      ativo = false;
    };
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    // Edição: carrega o documento salvo. Nova ata: começa do documento em branco.
    const doc = ata ? ata.documento : documentoVazio();
    setSalvando(false);
    setTextoColado("");
    setAvisosImportacao([]);
    setImportou(false);
    setNomeDocumento(doc.nomeDocumento);
    setMarcados(doc.marcados);
    setAreas(doc.areas);
    setHorario(doc.horario);
    setPauta(
      doc.pauta.length > 0 ? doc.pauta.map((l) => ({ ...l, id: novoId() })) : pautaInicial(),
    );
    setPlano(
      doc.plano.length > 0 ? doc.plano.map((l) => ({ ...l, id: novoId() })) : planoInicial(),
    );
    setParticipantes(doc.participantes.map((l) => ({ ...l, id: novoId() })));
    setElaboradoPor(doc.elaboradoPor);
    setSigilosa(ata?.documento.sigilosa === true);
    setSigiloCarregado(false);
    if (ata) {
      setTipoReuniaoId(ata.tipoReuniaoId ?? "");
      setDataReuniao(ata.dataReuniao);
      setTexto(ata.texto);
    } else {
      const tipoInicial = inicial ? tipos.find((t) => t.id === inicial.tipoReuniaoId) : undefined;
      setTipoReuniaoId(inicial?.tipoReuniaoId ?? "");
      if (tipoInicial) setMarcados(tipoInicial.participantes.map((p) => ({ id: p.id, nome: p.nome })));
      // Nova ata: começa com a data de hoje (ou a da reunião), e o campo continua editável.
      setDataReuniao(inicial?.dataReuniao ?? dataDeHoje());
      setTexto("");
    }
  }, [aberto, ata]);

  // Abre o conteúdo cifrado da ata sigilosa assim que o sigilo é desbloqueado.
  useEffect(() => {
    if (!aberto || !ata?.documento.sigilosa || !sigiloAberto || sigiloCarregado) return;
    let ativo = true;
    conteudoSigilosoDaAta(ata.documento)
      .then((c) => {
        if (!ativo) return;
        setAreas(c.areas);
        setHorario(c.horario);
        setPauta(c.pauta.length > 0 ? c.pauta.map((l) => ({ ...l, id: novoId() })) : pautaInicial());
        setPlano(c.plano.length > 0 ? c.plano.map((l) => ({ ...l, id: novoId() })) : planoInicial());
        setParticipantes(c.participantes.map((l) => ({ ...l, id: novoId() })));
        setElaboradoPor(c.elaboradoPor);
        setTexto(c.texto);
        setSigiloCarregado(true);
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : "Não foi possível abrir o conteúdo sigiloso."));
    return () => {
      ativo = false;
    };
  }, [aberto, ata, sigiloAberto, sigiloCarregado]);

  /** Documento e texto prontos para gravar; cifrados quando a ata é sigilosa. */
  async function paraGravar(): Promise<{ documento: DocumentoAta; texto: string }> {
    const documento = montarDocumento();
    return sigilosa ? protegerDocumento(documento, texto) : { documento, texto };
  }

  // Edição: mantém o tipo atual mesmo que ele tenha sido desativado depois.
  const opcoesTipos = editando
    ? ata.tipoReuniaoId && !tipos.some((t) => t.id === ata.tipoReuniaoId && t.ativo)
      ? tipos
      : tipos.filter((t) => t.ativo)
    : tipos.filter((t) => t.ativo);

  function atualizarPauta(id: number, campo: keyof PautaDocumento, valor: string) {
    setPauta((lista) => lista.map((l) => (l.id === id ? { ...l, [campo]: valor } : l)));
  }
  function atualizarPlano(id: number, campo: keyof PlanoDocumento, valor: string) {
    setPlano((lista) => lista.map((l) => (l.id === id ? { ...l, [campo]: valor } : l)));
  }
  function atualizarParticipante(id: number, campo: keyof ParticipanteDocumento, valor: string) {
    setParticipantes((lista) => lista.map((l) => (l.id === id ? { ...l, [campo]: valor } : l)));
  }

  /** Nome do participante: digitar limpa o vínculo com o cadastro; escolher com @ o define. */
  function atualizarNomeParticipante(id: number, nome: string, usuarioId?: string) {
    setParticipantes((lista) =>
      lista.map((l) => (l.id === id ? { ...l, nome, usuarioId } : l)),
    );
  }

  /** Documento completo, sem os `id` do formulário, pronto para gravar. */
  function montarDocumento(): DocumentoAta {
    return {
      nomeDocumento: nomeDocumento.trim(),
      marcados: marcados.map(({ id, nome }) => ({ id, nome })),
      areas: areas.trim(),
      horario: horario.trim(),
      pauta: pauta.map(({ numero, area, pauta: assunto, descricao, gestaoPessoas }) => ({
        numero: (numero ?? "").trim(),
        area: area.trim(),
        pauta: assunto.trim(),
        descricao: descricao.trim(),
        ...(gestaoPessoas ? { gestaoPessoas: true } : {}),
      })),
      plano: plano.map(({ numero, oQue, como, quem, quando, status }) => ({
        numero: numero.trim(),
        oQue: oQue.trim(),
        como: como.trim(),
        quem: quem.trim(),
        quando: quando.trim(),
        status: status.trim(),
      })),
      participantes: participantes
        .filter((p) => p.nome.trim() || p.cargo.trim())
        .map(({ nome, cargo, situacao, usuarioId }) => ({
          nome: nome.trim(),
          cargo: cargo.trim(),
          situacao: (situacao ?? "").trim(),
          ...(usuarioId ? { usuarioId } : {}),
        })),
      elaboradoPor: elaboradoPor.trim(),
      // Campos removidos do formulário: gravados vazios no documento.
      aprovadoPor: "",
      revisao: "1",
      dataRevisao: "",
    };
  }

  /** Lê o texto colado e preenche a ata; tudo continua editável nos campos ao lado. */
  function importarTexto() {
    if (!textoColado.trim()) {
      toast.error("Cole o texto da ata primeiro.");
      return;
    }
    const lida = lerAtaDeTexto(textoColado);
    if (lida.dataReuniao) setDataReuniao(lida.dataReuniao);
    if (lida.horario) setHorario(lida.horario);
    setPauta(lida.pauta.map((l) => ({ ...l, id: novoId() })));
    setPlano(lida.plano.map((l) => ({ ...l, id: novoId() })));
    setParticipantes(lida.participantes.map((l) => ({ ...l, id: novoId() })));
    setAvisosImportacao(lida.avisos);
    setImportou(true);
    const vazio = lida.pauta.length + lida.plano.length + lida.participantes.length === 0;
    if (vazio) {
      toast.error("Não encontrei nenhum bloco no texto (ATA, DATA, #ITENS, #PLANOS, #PRESENTES).");
    } else if (lida.avisos.length > 0) {
      toast.warning(`Ata montada com ${lida.avisos.length} linha(s) a conferir.`);
    } else {
      toast.success("Ata montada. Confira a prévia.");
    }
  }

  /**
   * Efetiva a ata: salva o documento, trava a edição (aguardando assinatura) e cria
   * um plano de ação para cada item do plano da ata, com origem "Ata de Reunião".
   */
  /** Valida e abre a confirmação; a efetivação só roda ao confirmar. */
  function pedirEfetivacao() {
    if (salvando || !ata) return;
    if (!dataReuniao.trim()) {
      toast.error("Informe a data da reunião antes de efetivar.");
      return;
    }
    const itens = plano.filter((linha) => linha.oQue.trim() !== "").length;
    if (itens === 0) {
      toast.error('Inclua ao menos um item em "Plano de ação" (O que?) para efetivar.');
      return;
    }
    setConfirmarEfetivacao(true);
  }

  async function efetivar() {
    if (salvando || !ata) return;
    if (aguardandoSigilo) {
      toast.error("Desbloqueie o sigilo para enviar esta ata.");
      return;
    }
    setConfirmarEfetivacao(false);
    setSalvando(true);
    try {
      const gravar = await paraGravar();
      await atualizarAta(
        ata.id,
        {
          origem,
          tipoReuniaoId: origem === "sistema" ? tipoReuniaoId || null : null,
          titulo: tituloDaAta(areas),
          dataReuniao: dataReuniao.trim(),
          texto: gravar.texto,
          documento: gravar.documento,
        },
        getSession(),
      );
      const criados = await efetivarAta(ata.id, getSession());
      // Ata já assinada que foi editada: destaca os pontos alterados para os convocados.
      try {
        const [atual, anterior] = await versoesDaAta(ata.id, 2);
        if (atual && anterior) {
          const itens = compararVersoes(anterior, atual);
          if (itens.length > 0) {
            const guardados = await registrarAlteracoesAta(ata.id, itens, getSession());
            if (guardados > 0) {
              toast.warning(`${guardados} ponto(s) alterado(s) em relação à versão assinada, destacados para os convocados.`);
            }
          }
        }
      } catch (e) {
        toast.warning(`Ata enviada, mas as alterações não foram destacadas: ${traduzErro(e).message}`);
      }
      toast.success(
        sigilosa
          ? "Ata sigilosa enviada aos convocados. Planos de ação não são gerados automaticamente para atas sigilosas."
          : `Ata enviada aos convocados: ${criados} plano(s) de ação criados.`,
      );
      // A ata já foi efetivada: falha na cópia não pode parecer falha da efetivação.
      try {
        const copias = await notificarCopiaAta(ata.id, getSession());
        if (copias > 0) toast.success(`Cópia enviada a ${copias} participante(s) pelo sino da plataforma.`);
      } catch (e) {
        toast.warning(`Ata efetivada, mas a cópia não foi enviada: ${traduzErro(e).message}`);
      }
      onSalvo();
    } catch (e) {
      toast.error(traduzErro(e).message);
    } finally {
      setSalvando(false);
    }
  }

  async function salvar() {
    if (salvando) return;
    if (aguardandoSigilo) {
      toast.error("Desbloqueie o sigilo para salvar esta ata.");
      return;
    }
    if (sigilosa && !sigiloAberto) {
      toast.error("Desbloqueie o sigilo com a senha para salvar uma ata sigilosa.");
      return;
    }
    if (!dataReuniao.trim()) {
      toast.error("Informe a data da reunião.");
      return;
    }
    setSalvando(true);
    try {
      const gravar = await paraGravar();
      const entrada = {
        origem,
        tipoReuniaoId: origem === "sistema" ? tipoReuniaoId || null : null,
        titulo: tituloDaAta(areas),
        dataReuniao: dataReuniao.trim(),
        texto: gravar.texto,
        documento: gravar.documento,
      };
      if (editando) {
        await atualizarAta(ata.id, entrada, getSession());
        toast.success("Ata atualizada");
      } else {
        await criarAta(entrada, getSession());
        toast.success("Ata registrada");
      }
      onSalvo();
    } catch (e) {
      toast.error(traduzErro(e).message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={(abre) => (!abre ? onFechar() : undefined)}>
      <DialogContent className="w-[calc(100vw-24px)] max-w-[calc(100vw-24px)] sm:max-w-[min(calc(100vw-24px),1600px)] max-h-[94vh] overflow-y-auto">
        <AlertDialog open={confirmarEfetivacao} onOpenChange={setConfirmarEfetivacao}>
          <AlertDialogContent className="max-w-md overflow-hidden rounded-2xl border-[#DBEAFE] p-0 shadow-2xl sm:rounded-2xl">
            <span className="block h-1.5 w-full bg-gradient-to-r from-[#1E3A8A] to-[#2563EB]" />
            <div className="p-6 pt-5">
              <AlertDialogHeader className="items-center space-y-3 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EFF6FF] text-[#1E3A8A] ring-8 ring-[#DBEAFE]">
                  <ClipboardCheck className="h-6 w-6" />
                </span>
                <AlertDialogTitle className="text-[17px] font-semibold text-[#1E3A8A]">
                  Finalizar e enviar a ata?
                </AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="text-[13.5px] leading-relaxed text-[#475569]">
                    O documento será travado e{" "}
                    <strong className="text-[#1E3A8A]">
                      {plano.filter((linha) => linha.oQue.trim() !== "").length} plano(s) de ação
                    </strong>{" "}
                    serão criados com origem <strong>“Ata de Reunião”</strong>. Todos os convocados,
                    presentes ou ausentes, receberão a ata para dar ciência.
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="mt-5 gap-2 sm:flex-row sm:justify-center">
                <AlertDialogCancel className="rounded-xl border-[#D9E0EA] px-4 py-2 text-[13px] font-medium text-[#475569] hover:bg-[#F1F5F9]">
                  Cancelar
                </AlertDialogCancel>
                <button
                  type="button"
                  onClick={() => void efetivar()}
                  disabled={salvando}
                  className="inline-flex items-center justify-center rounded-xl bg-[#1E3A8A] px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#1E40AF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#93C5FD] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Finalizar e enviar
                </button>
              </AlertDialogFooter>
            </div>
          </AlertDialogContent>
        </AlertDialog>
        <DialogHeader>
          <DialogTitle>{editando ? "Editar ata" : "Nova Ata de Reunião"}</DialogTitle>
          <DialogDescription>
            {editando
              ? "Altere os dados da reunião. A prévia ao lado mostra o documento."
              : "Preencha os dados da reunião. A prévia ao lado mostra o documento."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.6fr)]">
          <div className="min-w-0 space-y-6 lg:max-h-[calc(94vh-170px)] lg:overflow-y-auto lg:pr-1">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={sigilosa}
                disabled={ata?.documento.sigilosa === true}
                onChange={(e) => setSigilosa(e.target.checked)}
              />
              Ata sigilosa (conteúdo cifrado; só abre com a senha do sigilo)
            </label>
            {sigilosa && !sigiloAberto ? <SigiloPainel sessao={getSession()} /> : null}
            {/* Importação por texto */}
            {!editando || ata?.status === "rascunho" ? (
              <section className="space-y-2 rounded-lg border border-dashed border-primary/40 bg-muted/40 p-3">
                <h3 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-primary">
                  <ClipboardPaste className="h-3.5 w-3.5" /> Colar a ata em texto
                </h3>
                <Textarea
                  value={textoColado}
                  onChange={(e) => setTextoColado(e.target.value)}
                  placeholder={
                    "ATA: Reunião semanal de lideranças\nDATA: 16/12/2026\nINICIO: 08:00\nFIM: 09:30\n\n#ITENS\nitem|area|tema|descricao\n1|Fiscal|Teste|Descrição\n\n#PLANOS\nnumero|o que|como|quem|quando\nPA 1.1|Teste|Como fazer|Qualidade|até 16/12/2026\n\n#PRESENTES\nnome|setor|situacao\nFulano|Fiscal|[x] presente [ ] ausente [ ] férias/folga"
                  }
                  className="min-h-[110px] bg-background font-mono text-[12px] text-foreground placeholder:text-muted-foreground"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11.5px] text-muted-foreground">
                    Substitui título, data, horário, pauta, plano e presentes. Depois você corrige
                    qualquer campo.
                  </p>
                  <Button type="button" size="sm" onClick={importarTexto}>
                    Montar ata
                  </Button>
                </div>
                {avisosImportacao.length > 0 ? (
                  <ul className="space-y-1 rounded-md bg-destructive/10 p-2 text-[12px] text-destructive">
                    {avisosImportacao.map((a, i) => (
                      <li key={i} className="flex gap-1.5">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          Linha {a.linhaTexto}
                          {a.bloco !== "geral" ? ` (${a.bloco})` : ""}: {a.mensagem}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ) : null}

            {/* Dados da reunião */}
            <section className="space-y-4">
              <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#1E3A8A]">
                Dados da reunião
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Campo rotulo="Áreas">
                    <Input
                      value={areas}
                      onChange={(evento) => setAreas(evento.target.value)}
                      placeholder="Ex.: Comercial, Financeiro"
                    />
                  </Campo>
                </div>
                <Campo rotulo="Data da reunião">
                  <Input
                    type="date"
                    value={dataReuniao}
                    onChange={(evento) => setDataReuniao(evento.target.value)}
                  />
                </Campo>
                <Campo rotulo="Horário">
                  <Input
                    value={horario}
                    onChange={(evento) => setHorario(evento.target.value)}
                    placeholder="Ex.: 14:00 às 15:30"
                  />
                </Campo>
                <div className="sm:col-span-2">
                  <Campo rotulo="Nome do documento (cabeçalho)">
                    <Input
                      value={nomeDocumento}
                      onChange={(evento) => setNomeDocumento(evento.target.value)}
                      placeholder={NOME_DOCUMENTO_PADRAO}
                    />
                    <p className="text-[11.5px] text-[#94A3B8]">
                      Deixe em branco para usar o nome padrão acima do título.
                    </p>
                  </Campo>
                </div>
                <div className="sm:col-span-2">
                  <Campo rotulo="Pessoas marcadas (aparecem na agenda delas na data da reunião)">
                    <Select
                      value=""
                      onValueChange={(id) => {
                        const pessoa = pessoas.find((p) => p.id === id);
                        if (pessoa) {
                          setMarcados((lista) => [...lista, { id: pessoa.id, nome: pessoa.nome }]);
                        }
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Marcar uma pessoa…" />
                      </SelectTrigger>
                      <SelectContent>
                        {pessoas
                          .filter((p) => !marcados.some((m) => m.id === p.id))
                          .map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.nome}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    {marcados.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {marcados.map((pessoa) => (
                          <span
                            key={pessoa.id}
                            className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] py-0.5 pl-2.5 pr-1 text-[12px] font-semibold text-[#1E3A8A]"
                          >
                            @{pessoa.nome}
                            <button
                              type="button"
                              aria-label={`Remover ${pessoa.nome}`}
                              onClick={() =>
                                setMarcados((lista) => lista.filter((m) => m.id !== pessoa.id))
                              }
                              className="rounded-full p-0.5 hover:bg-[#DBEAFE]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </Campo>
                </div>
                {mostrarTipo ? (
                  <div className="sm:col-span-2">
                    <Campo rotulo="Tipo de reunião">
                      <Select value={tipoReuniaoId} onValueChange={setTipoReuniaoId} disabled>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione o tipo…" />
                        </SelectTrigger>
                        <SelectContent>
                          {opcoesTipos.map((tipo) => (
                            <SelectItem key={tipo.id} value={tipo.id}>
                              {tipo.nome}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Campo>
                  </div>
                ) : null}
              </div>
            </section>

            {/* Pauta */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#1E3A8A]">
                  Pauta da reunião ({pauta.length})
                </h3>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPauta((lista) => [...lista, novaPauta()])}
                >
                  + Linha
                </Button>
              </div>
              {pauta.map((linha, indice) => (
                <div key={linha.id} className="space-y-2 rounded-lg border border-[#E2E8F0] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#475569]">
                      Item {linha.numero?.trim() || indice + 1}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setPauta((lista) => lista.filter((l) => l.id !== linha.id))}
                      aria-label={`Remover item ${indice + 1}`}
                    >
                      Remover
                    </Button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Mini rotulo="Área">
                      <Input
                        value={linha.area}
                        onChange={(e) => atualizarPauta(linha.id, "area", e.target.value)}
                      />
                    </Mini>
                    <Mini rotulo="Pauta">
                      <Input
                        value={linha.pauta}
                        onChange={(e) => atualizarPauta(linha.id, "pauta", e.target.value)}
                      />
                    </Mini>
                  </div>
                  <Mini rotulo="Descrição">
                    <Textarea
                      value={linha.descricao}
                      onChange={(e) => atualizarPauta(linha.id, "descricao", e.target.value)}
                      className="min-h-[60px] text-[13px]"
                    />
                  </Mini>
                  <label className="flex items-start gap-2 text-[12.5px] text-[#334155]">
                    <Checkbox
                      className="mt-0.5"
                      checked={linha.gestaoPessoas === true}
                      onCheckedChange={(marcado) =>
                        setPauta((lista) =>
                          lista.map((l) => (l.id === linha.id ? { ...l, gestaoPessoas: marcado === true } : l)),
                        )
                      }
                    />
                    <span>
                      Assunto de Gestão de Pessoas. Só o RH e o Gestor da Qualidade veem o conteúdo; os
                      demais veem apenas “Gestão de Pessoas”.
                    </span>
                  </label>
                </div>
              ))}
            </section>

            {/* Plano de ação */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#1E3A8A]">
                  Plano de ação ({plano.length})
                </h3>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPlano((lista) => [...lista, novoPlano()])}
                >
                  + Ação
                </Button>
              </div>
              {plano.map((linha, indice) => (
                <div key={linha.id} className="space-y-2 rounded-lg border border-[#E2E8F0] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#475569]">
                      Ação {indice + 1}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setPlano((lista) => lista.filter((l) => l.id !== linha.id))}
                      aria-label={`Remover ação ${indice + 1}`}
                    >
                      Remover
                    </Button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[90px_1fr]">
                    <Mini rotulo="Nº">
                      <Input
                        value={linha.numero}
                        onChange={(e) => atualizarPlano(linha.id, "numero", e.target.value)}
                      />
                    </Mini>
                    <Mini rotulo="O que?">
                      <Textarea
                        value={linha.oQue}
                        onChange={(e) => atualizarPlano(linha.id, "oQue", e.target.value)}
                        className="min-h-[52px] text-[13px]"
                      />
                    </Mini>
                  </div>
                  <Mini rotulo="Como">
                    <Textarea
                      value={linha.como}
                      onChange={(e) => atualizarPlano(linha.id, "como", e.target.value)}
                      className="min-h-[52px] text-[13px]"
                    />
                  </Mini>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Mini rotulo="Quem">
                      <NomeComMencao
                        valor={linha.quem}
                        pessoas={pessoas}
                        onChange={(nome) => atualizarPlano(linha.id, "quem", nome)}
                      />
                    </Mini>
                    <Mini rotulo="Quando">
                      <Input
                        value={linha.quando}
                        onChange={(e) => atualizarPlano(linha.id, "quando", e.target.value)}
                      />
                    </Mini>
                    <Mini rotulo="Status">
                      <Input
                        value={linha.status}
                        onChange={(e) => atualizarPlano(linha.id, "status", e.target.value)}
                      />
                    </Mini>
                  </div>
                </div>
              ))}
            </section>

            {/* Participantes */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#1E3A8A]">
                  Participantes ({participantes.length})
                </h3>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setParticipantes((lista) => [...lista, novoParticipante()])}
                >
                  + Participante
                </Button>
              </div>
              {participantes.length === 0 ? (
                <p className="text-[12px] text-[#94A3B8]">Nenhum participante adicionado.</p>
              ) : null}
              {participantes.map((linha, indice) => (
                <div
                  key={linha.id}
                  className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_9rem_auto]"
                >
                  <Mini rotulo={`Nome ${indice + 1}`}>
                    <NomeComMencao
                      valor={linha.nome}
                      pessoas={pessoas}
                      onChange={(nome, usuarioId) => atualizarNomeParticipante(linha.id, nome, usuarioId)}
                    />
                  </Mini>
                  <Mini rotulo="Cargo / função">
                    <Input
                      value={linha.cargo}
                      onChange={(e) => atualizarParticipante(linha.id, "cargo", e.target.value)}
                    />
                  </Mini>
                  <Mini rotulo="Situação">
                    <Select
                      value={linha.situacao || "nenhuma"}
                      onValueChange={(v) =>
                        atualizarParticipante(linha.id, "situacao", v === "nenhuma" ? "" : v)
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="nenhuma">—</SelectItem>
                        {SITUACOES_PRESENCA.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Mini>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setParticipantes((lista) => lista.filter((l) => l.id !== linha.id))
                    }
                    aria-label={`Remover participante ${indice + 1}`}
                  >
                    Remover
                  </Button>
                </div>
              ))}
            </section>

            {/* Responsável pela ata */}
            <section className="space-y-4">
              <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#1E3A8A]">
                Responsável
              </h3>
              <Campo rotulo="Elaborado por">
                <Input
                  value={elaboradoPor}
                  onChange={(e) => setElaboradoPor(e.target.value)}
                  placeholder="Nome de quem elaborou"
                />
              </Campo>
            </section>

            <Campo rotulo="Observações (texto livre)">
              <Textarea
                value={texto}
                onChange={(evento) => setTexto(evento.target.value)}
                placeholder="Transcreva o conteúdo da reunião, se quiser…"
                className="min-h-[120px] text-[13px] leading-relaxed"
              />
            </Campo>
          </div>

          <aside className="min-w-0 overflow-x-auto rounded-xl bg-[#E2E8F0] p-3 lg:max-h-[calc(94vh-170px)] lg:overflow-y-auto">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#475569]">
              Prévia do documento
            </p>
            <AtaPrevia
              verGestaoPessoas
              nomeDocumento={nomeDocumento}
              dataReuniao={dataReuniao}
              areas={areas}
              horario={horario}
              pauta={pauta}
              plano={plano}
              participantes={participantes}
              texto={texto}
              elaboradoPor={elaboradoPor}
              destaques={
                importou
                  ? {
                      pauta: indicesComErro(avisosImportacao, "itens"),
                      plano: indicesComErro(avisosImportacao, "planos"),
                      participantes: indicesComErro(avisosImportacao, "presentes"),
                    }
                  : undefined
              }
            />
          </aside>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar} disabled={salvando}>
            Cancelar
          </Button>
          {editando && podeCriarSimples && ata?.status === "rascunho" ? (
            <Button
              type="button"
              variant="outline"
              onClick={pedirEfetivacao}
              disabled={salvando}
              className="border-[#1E3A8A] text-[#1E3A8A]"
            >
              Finalizar reunião e enviar ata
            </Button>
          ) : null}
          <Button
            type="button"
            onClick={() => void salvar()}
            disabled={salvando}
            className="bg-[#1E3A8A] text-white hover:bg-[#1E40AF]"
          >
            {salvando ? "Salvando…" : editando ? "Salvar alterações" : "Registrar ata"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
