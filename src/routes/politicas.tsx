import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  Edit3,
  FileText,
  History,
  Lightbulb,
  Paperclip,
  Plus,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PanelShell } from "@/components/panel-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useCatalogoOrganizacional } from "@/hooks/use-catalogo";
import { supabase } from "@/integrations/supabase/client";
import { getSession, type UserSession } from "@/lib/auth";
import { carregarUnidades, organizacaoDisponivel, type Unidade } from "@/lib/organizacao";
import { normalizarSetor, politicaDoSetor } from "@/lib/niveis-acesso";
import {
  ehLiderancaDaQualidade,
  ehUsuarioDaQualidade,
  podeAprovarDocumentos,
  podeGerenciarPoliticas,
  podeVerRevisoesAnteriores,
  podeAdicionarDocumentos,
  podeExcluirDocumentos,
  podeModificarDocumentos,
} from "@/lib/permissoes";
import {
  BUCKET_ANEXOS,
  ROTULO_TIPO_ANEXO,
  TIPOS_ANEXO_ACEITOS,
  arquivoDoAnexo,
  ehDocxAnexo,
  textoDoAnexoOffice,
  urlAssinadaDoAnexo,
} from "@/lib/pops";
import { cn, mascaraDataBr } from "@/lib/utils";
import { PdfProtegido } from "@/components/pdf-protegido";
import { DocxProtegido } from "@/components/docx-protegido";
import { HistoricoAprovacao, type EtapaHistorico } from "@/components/historico-aprovacao";
import { useBloquearAtalhosDocumento } from "@/hooks/use-bloquear-documento";
import { DocumentosParaDownload } from "@/components/documentos-para-download";
import { podeGerenciarDocumentos } from "@/lib/documentos-download";
import { servicoDocumentosPolitica } from "@/lib/politicas-documentos";
import {
  atualizarPolitica,
  carregarPoliticasAcessiveis,
  carregarLeiturasPoliticaDoUsuario,
  criarPolitica,
  diasParaVencimento,
  enviarSugestaoPolitica,
  excluirPolitica,
  listarLeiturasPolitica,
  listarSugestoesPolitica,
  podeEditarUnidadesPolitica,
  rotuloUnidadesPolitica,
  arquivarRevisaoPolitica,
  politicasDisponiveis,
  politicaVencendo,
  registrarLeituraPolitica,
  marcarSugestaoConcluidaPolitica,
  type ParecerPolitica,
  type PoliticaAnexo,
  type PoliticaItem,
  type PoliticaLeitura,
  type PoliticaSugestao,
  type RevisaoPolitica,
  type SugestaoPolitica,
} from "@/lib/politicas";

/**
 * Verifica se o usuário pode ver a seção de sugestões de melhoria.
 * Perfis habilitados: apenas Administrador e Gestor da Qualidade.
 */
function podeVerSugestoes(sessao: UserSession | null): boolean {
  return ehLiderancaDaQualidade(sessao);
}

/** Verifica se o usuário pode marcar sugestões como concluídas.
 * Perfis habilitados: apenas Administrador e Gestor da Qualidade.
 */
function podeConcluirSugestoes(sessao: UserSession | null): boolean {
  return ehLiderancaDaQualidade(sessao);
}
/** Verifica se o usuário pode ver a seção de sugestões de melhoria. */

export const Route = createFileRoute("/politicas")({
  head: () => ({
    meta: [{ title: "Políticas | Gestão da Qualidade" }],
  }),
  validateSearch: (search: Record<string, unknown>): { abrir?: string } => {
    const abrir = typeof search["abrir"] === "string" ? search["abrir"] : undefined;
    return abrir ? { abrir } : {};
  },
  component: Politicas,
});

const ABAS = [
  { valor: "todas", rotulo: "Políticas divulgadas" },
  { valor: "preciso-ler", rotulo: "Pendente leitura" },
  { valor: "pendente-aprovacao", rotulo: "Pendente aprovação" },
  { valor: "vencendo", rotulo: "Pendente revisão" },
] as const;

/** Pessoa que ainda não leu a revisão vigente de uma política (pendência de leitura). */
interface PendenteLeitura {
  nome: string;
  setor: string;
}

/** Abas exclusivas da gestão (Gestor da Qualidade, Administrador, Desenvolvedor e Líder de setor). */
const ABAS_DA_GESTAO = new Set<string>(["pendente-aprovacao", "vencendo"]);

const STATUS_POLITICA = ["Em aprovação", "Aprovado", "Divulgado"] as const;

function novaId() {
  return `pol_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function proximoCodigoPolitica(itens: PoliticaItem[]): string {
  let maior = 0;
  for (const item of itens) {
    const m = /(\d+)\s*$/.exec(item.codigo.trim());
    if (m) maior = Math.max(maior, Number(m[1]));
  }
  return `POLITICA – ORC – ${String(maior + 1).padStart(3, "0")}`;
}

function rotuloRevisao(numero: number) {
  return `Revisão ${String(numero).padStart(2, "0")}`;
}

function dataHojeBr() {
  const agora = new Date();
  const dd = String(agora.getDate()).padStart(2, "0");
  const mm = String(agora.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${agora.getFullYear()}`;
}

function Politicas() {
  const router = useRouter();
  const { abrir } = Route.useSearch();
  const catalogo = useCatalogoOrganizacional();
  const [novaPolitica, setNovaPolitica] = useState(false);
  const [politicaEmEdicao, setPoliticaEmEdicao] = useState<PoliticaItem | null>(null);
  const [politicaParaExcluir, setPoliticaParaExcluir] = useState<PoliticaItem | null>(null);
  const [politicaAberta, setPoliticaAberta] = useState<PoliticaItem | null>(null);
  const [usarBanco, setUsarBanco] = useState<boolean>(() => politicasDisponiveis());
  const [itens, setItens] = useState<PoliticaItem[]>(() =>
    politicasDisponiveis() ? [] : exemplosIniciais(),
  );
  // Leituras do usuário (revisão lida) para a aba "Preciso ler" exigir releitura.
  const [leiturasUsuario, setLeiturasUsuario] = useState<Record<string, PoliticaLeitura>>({});

  const sessao = getSession();
  const podeAdicionar = podeAdicionarDocumentos(sessao);
  const podeModificar = podeModificarDocumentos(sessao);
  const podeExcluir = podeExcluirDocumentos(sessao);
  // A aba "Vencendo" é exclusiva do setor da Qualidade (e da liderança).
  const verVencendo = podeGerenciarPoliticas(sessao);
  const abasVisiveis = ABAS.filter((aba) => !ABAS_DA_GESTAO.has(aba.valor) || verVencendo);
  const { colaboradores } = useCatalogoOrganizacional();
  // Leituras de cada política divulgada, para a gestão ver quem ainda não leu (por setor).
  const [leiturasPorPolitica, setLeiturasPorPolitica] = useState<Record<string, PoliticaLeitura[]>>({});

  useEffect(() => {
    if (!verVencendo || !politicasDisponiveis()) return;
    let ativo = true;
    const divulgadas = itens.filter((i) => i.status === "Divulgado");
    Promise.all(divulgadas.map((i) => listarLeiturasPolitica(i.id).then((l) => [i.id, l] as const)))
      .then((pares) => {
        if (ativo) setLeiturasPorPolitica(Object.fromEntries(pares));
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [itens, verVencendo]);

  /** Nomes de quem ainda deve ler a revisão vigente: a gestão vê todo o quadro; o líder, o próprio setor. */
  function pendentesDaPolitica(item: PoliticaItem): PendenteLeitura[] {
    if (!verVencendo) return [];
    const lidos = new Set(
      (leiturasPorPolitica[item.id] ?? [])
        .filter((l) => l.decisao !== "discordo" && (l.revisaoLida || 0) >= item.revisao)
        .map((l) => l.usuarioEmail.trim().toLowerCase()),
    );
    const gestaoGeral = ehLiderancaDaQualidade(sessao);
    return colaboradores
      .filter((c) => !!c.email?.trim())
      .filter((c) => gestaoGeral || normalizarSetor(c.setor) === normalizarSetor(sessao?.setor))
      .filter((c) => politicaDoSetor(item.setores, c.setor ?? ""))
      .filter((c) => !lidos.has((c.email ?? "").trim().toLowerCase()))
      .map((c) => ({ nome: c.nome, setor: c.setor?.trim() || "Sem setor" }));
  }
  const [pendentesAbertos, setPendentesAbertos] = useState<PoliticaItem | null>(null);

  useBloquearAtalhosDocumento(politicaAberta !== null);

  // Carrega as políticas do banco quando o Lovable Cloud está disponível.
  useEffect(() => {
    if (!politicasDisponiveis()) return;
    let ativo = true;
    carregarPoliticasAcessiveis(sessao)
      .then((dados) => {
        if (ativo) setItens(dados);
      })
      .catch(() => {
        if (!ativo) return;
        setUsarBanco(false);
        setItens(exemplosIniciais());
        toast("Políticas em modo de demonstração — banco de dados indisponível.", {
          description: "As alterações não serão persistidas até o banco responder.",
        });
      });
    return () => {
      ativo = false;
    };
  }, []);

  // Deep link: abre uma política específica quando chega com `?abrir=<id>` (painel).
  useEffect(() => {
    // Abre também quando outra política já está aberta (ex.: clique no sino de uma nova revisão).
    if (!abrir || politicaAberta?.id === abrir) return;
    const alvo = itens.find((item) => item.id === abrir);
    if (!alvo) return;
    setPoliticaAberta(alvo);
    void router.navigate({ to: "/politicas", search: {} });
  }, [abrir, itens, politicaAberta, router]);

  // Leituras do usuário para exigir releitura a cada nova revisão.
  useEffect(() => {
    const email = sessao?.email;
    if (!email || !politicasDisponiveis()) return;
    let ativo = true;
    void carregarLeiturasPoliticaDoUsuario(email)
      .then((mapa) => {
        if (ativo) setLeiturasUsuario(mapa);
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [sessao?.email]);

  // "Lido" é sempre da pessoa logada: leitura dela, da revisão vigente (não é o
  // parecer global gravado na política, que vale para todos).
  function jaLi(item: PoliticaItem): boolean {
    const leitura = leiturasUsuario[item.id];
    if (!leitura) return !usarBanco && item.parecer?.tipo === "concordo";
    if (leitura.decisao === "discordo") return false;
    return (leitura.revisaoLida || 0) >= item.revisao;
  }

  function listaDaAba(valor: string) {
    if (valor === "todas") return itens.filter((i) => i.status === "Divulgado");
    if (valor === "preciso-ler")
      return itens.filter(
        (i) =>
          i.status === "Divulgado" &&
          (verVencendo ? pendentesDaPolitica(i).length > 0 : !jaLi(i)),
      );
    if (valor === "pendente-aprovacao") {
      if (!verVencendo) return [];
      return itens.filter((i) => i.status === "Em aprovação");
    }
    if (valor === "vencendo") {
      if (!verVencendo) return [];
      return itens
        .filter((i) => politicaVencendo(i))
        .sort(
          (a, b) =>
            (diasParaVencimento(a.dataVencimento) ?? 0) -
            (diasParaVencimento(b.dataVencimento) ?? 0),
        );
    }
    return itens;
  }

  async function salvarPolitica(
    politicaId: string | null,
    dados: Omit<PoliticaItem, "id">,
  ): Promise<boolean> {
    if (!politicaId && usarBanco) {
      // Nova política entra na lista só depois que o banco confirma o INSERT: assim
      // ela nunca fica com um ID temporário, que a leitura não consegue gravar.
      try {
        const criada = await criarPolitica({ id: "", ...dados });
        setItens((atual) => [criada, ...atual]);
        if (criada.codigo !== dados.codigo) {
          toast.warning(`O código ${dados.codigo} já estava em uso. A política foi salva como ${criada.codigo}.`);
        }
        return true;
      } catch (erro) {
        toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar a política.");
        return false;
      }
    }
    const idTemporario = politicaId ?? novaId();
    setItens((atual) => {
      if (politicaId) {
        return atual.map((item) => (item.id === politicaId ? { id: politicaId, ...dados } : item));
      }
      return [{ id: idTemporario, ...dados }, ...atual];
    });
    setPoliticaAberta((aberta) =>
      aberta && politicaId && aberta.id === politicaId ? { id: politicaId, ...dados } : aberta,
    );
    if (!usarBanco) return true;
    void atualizarPolitica({ id: idTemporario, ...dados })
      .then((atualizada) =>
        setItens((atual) => atual.map((item) => (item.id === idTemporario ? atualizada : item))),
      )
      .catch((erro) =>
        toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar a política."),
      );
    return true;
  }

  function registrarParecer(id: string, parecer: ParecerPolitica | null) {
    const alvo = itens.find((item) => item.id === id);
    setItens((atual) => atual.map((item) => (item.id === id ? { ...item, parecer } : item)));
    setPoliticaAberta((aberta) => (aberta && aberta.id === id ? { ...aberta, parecer } : aberta));
    // Atualiza o mapa de leituras para a aba "Preciso ler" sair da pendência.
    const email = sessao?.email;
    if (email && politicasDisponiveis()) {
      void carregarLeiturasPoliticaDoUsuario(email)
        .then((mapa) => setLeiturasUsuario(mapa))
        .catch(() => undefined);
    }
    if (!usarBanco || !alvo) return;
    void atualizarPolitica({ ...alvo, parecer })
      .then((atualizada) =>
        setItens((atual) => atual.map((item) => (item.id === id ? atualizada : item))),
      )
      .catch((erro) =>
        toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar o parecer."),
      );
  }

  function adicionarSugestao(id: string, texto: string) {
    const sugestao: SugestaoPolitica = {
      id: novaId(),
      texto: texto.trim(),
      data: dataHojeBr(),
    };
    const alvo = itens.find((item) => item.id === id);
    setItens((atual) =>
      atual.map((item) =>
        item.id === id ? { ...item, sugestoes: [sugestao, ...item.sugestoes] } : item,
      ),
    );
    setPoliticaAberta((aberta) =>
      aberta && aberta.id === id
        ? { ...aberta, sugestoes: [sugestao, ...aberta.sugestoes] }
        : aberta,
    );
    if (!usarBanco || !alvo) return;
    void atualizarPolitica({ ...alvo, sugestoes: [sugestao, ...alvo.sugestoes] })
      .then((atualizada) =>
        setItens((atual) => atual.map((item) => (item.id === id ? atualizada : item))),
      )
      .catch((erro) =>
        toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar a sugestão."),
      );
  }

  function removerPolitica(id: string) {
    setItens((atual) => atual.filter((item) => item.id !== id));
    if (!usarBanco) return;
    void excluirPolitica(id).catch((erro) =>
      toast.error(erro instanceof Error ? erro.message : "Não foi possível excluir a política."),
    );
  }

  const codigoSugerido = useMemo(() => proximoCodigoPolitica(itens), [itens]);

  return (
    <PanelShell wide>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#64748B]">
            Documentos normativos
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#1F2937] sm:text-[26px]">
            Políticas
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#64748B]">
            A aba Políticas será destinada ao cadastro, publicação, aprovação, divulgação e controle
            das revisões das políticas da Orcoma. Cada política terá um código próprio e sequencial,
            mantendo seu histórico sempre que houver alterações.
          </p>
        </div>

        {podeAdicionar ? (
          <Button className="shrink-0" onClick={() => setNovaPolitica(true)}>
            <Plus className="h-4 w-4" />
            Nova política
          </Button>
        ) : null}
      </div>

      {politicaAberta ? (
        <PoliticaDetalhe
          politica={itens.find((i) => i.id === politicaAberta.id) ?? politicaAberta}
          onFechar={() => setPoliticaAberta(null)}
          onParecer={registrarParecer}
          onSugestao={adicionarSugestao}
        />
      ) : (
        <Tabs defaultValue="todas">
          <TabsList>
            {abasVisiveis.map((aba) => (
              <TabsTrigger key={aba.valor} value={aba.valor} className="gap-1.5">
                {aba.rotulo}
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold leading-none text-muted-foreground">
                  {listaDaAba(aba.valor).length}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>

          <PendentesLeituraDialog
            item={pendentesAbertos}
            pendentes={pendentesAbertos ? pendentesDaPolitica(pendentesAbertos) : []}
            onFechar={() => setPendentesAbertos(null)}
          />

          {abasVisiveis.map((aba) => (
            <TabsContent key={aba.valor} value={aba.valor}>
              <ListaPoliticas
                itens={listaDaAba(aba.valor)}
                leituras={leiturasUsuario}
                jaLi={jaLi}
                mostrarVencimento={verVencendo}
                pendentesDe={verVencendo && aba.valor === "preciso-ler" ? pendentesDaPolitica : undefined}
                onVerPendentes={
                  verVencendo && aba.valor === "preciso-ler"
                    ? (item) => setPendentesAbertos(item)
                    : undefined
                }
                onNova={() => setNovaPolitica(true)}
                podeAdicionar={podeAdicionar}
                podeModificar={podeModificar}
                podeExcluir={podeExcluir}
                onAbrir={(item) => setPoliticaAberta(item)}
                onEditar={(item) => setPoliticaEmEdicao(item)}
                onExcluir={(item) => setPoliticaParaExcluir(item)}
              />
            </TabsContent>
          ))}
        </Tabs>
      )}

      <PoliticaDialog
        aberto={novaPolitica || politicaEmEdicao !== null}
        politica={politicaEmEdicao}
        codigoSugerido={codigoSugerido}
        opcoesSetores={catalogo.setores}
        carregandoSetores={catalogo.carregando}
        onFechar={() => {
          setNovaPolitica(false);
          setPoliticaEmEdicao(null);
        }}
        onSalvar={salvarPolitica}
      />

      <Dialog
        open={politicaParaExcluir !== null}
        onOpenChange={(abre) => (abre ? undefined : setPoliticaParaExcluir(null))}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir política?</DialogTitle>
            <DialogDescription>
              {politicaParaExcluir?.codigo} — {politicaParaExcluir?.titulo}. Esta ação não pode ser
              desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPoliticaParaExcluir(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              className="bg-[#B91C1C] text-white hover:bg-[#DC2626]"
              onClick={() => {
                if (politicaParaExcluir) removerPolitica(politicaParaExcluir.id);
                setPoliticaParaExcluir(null);
              }}
            >
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PanelShell>
  );
}

function statusCor(status: string) {
  if (status === "Aprovado") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "Divulgado") return "bg-blue-50 text-blue-700 border-blue-200";
  if (status === "Em aprovação") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
}

function exemplosIniciais(): PoliticaItem[] {
  return [
    {
      id: "pol_exemplo_001",
      codigo: "POLITICA – ORC – 001",
      titulo: "Política da Qualidade Orcoma",
      objetivo:
        "Estabelecer os princípios e diretrizes da qualidade para garantir a padronização dos processos e a satisfação dos clientes.",
      setores: ["Todos"],
      unidades: [],
      aplicabilidade: "Aplica-se a todos os setores e unidades da Orcoma.",
      links: ["https://orcoma.com.br/qualidade"],
      dataPostagem: dataHojeBr(),
      status: "Divulgado",
      historico: [
        {
          id: "rev_ex_001",
          numero: 1,
          data: dataHojeBr(),
          observacao: "Publicação inicial da política.",
        },
      ],
      dataRevisao: dataHojeBr(),
      revisao: 1,
      observacaoRevisao: "Publicação inicial da política.",
      anexo: null,
      parecer: null,
      sugestoes: [],
      dataVencimento: "20/09/2026",
    },
  ];
}

/* Modal "Os que não leram": pendentes de leitura da revisão vigente, agrupados por setor. */
function PendentesLeituraDialog({
  item,
  pendentes,
  onFechar,
}: {
  item: PoliticaItem | null;
  pendentes: PendenteLeitura[];
  onFechar: () => void;
}) {
  if (!item) return null;

  const porSetor = new Map<string, string[]>();
  for (const p of pendentes) {
    porSetor.set(p.setor, [...(porSetor.get(p.setor) ?? []), p.nome]);
  }
  const setores = [...porSetor.keys()].sort((a, b) => a.localeCompare(b, "pt-BR"));

  return (
    <Dialog open={true} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Os que não leram — {item.codigo} · {rotuloRevisao(item.revisao)}
          </DialogTitle>
          <DialogDescription>
            {pendentes.length === 1
              ? "1 pessoa ainda não registrou a leitura desta revisão."
              : `${pendentes.length} pessoas ainda não registraram a leitura desta revisão.`}
          </DialogDescription>
        </DialogHeader>

        {setores.length === 0 ? (
          <p className="text-[13px] text-[#64748B]">Todos já registraram a leitura.</p>
        ) : (
          <div className="space-y-4">
            {setores.map((setor) => {
              const nomes = (porSetor.get(setor) ?? []).sort((a, b) => a.localeCompare(b, "pt-BR"));
              return (
                <section key={setor}>
                  <p className="text-[12px] font-bold uppercase tracking-wide text-foreground">
                    {setor} <span className="font-semibold text-muted-foreground">({nomes.length})</span>
                  </p>
                  <ul className="mt-1.5 grid gap-x-4 gap-y-1 sm:grid-cols-2">
                    {nomes.map((nome) => (
                      <li key={`${setor}-${nome}`} className="text-[13px] text-foreground">
                        {nome}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ListaPoliticas({
  itens,
  leituras,
  jaLi,
  mostrarVencimento,
  pendentesDe,
  onVerPendentes,
  onNova,
  podeAdicionar,
  podeModificar,
  podeExcluir,
  onAbrir,
  onEditar,
  onExcluir,
}: {
  itens: PoliticaItem[];
  leituras: Record<string, PoliticaLeitura>;
  jaLi: (item: PoliticaItem) => boolean;
  mostrarVencimento: boolean;
  /** Quem ainda não leu a revisão vigente (somente para a gestão). */
  pendentesDe?: (item: PoliticaItem) => PendenteLeitura[];
  /** Abre o modal "Os que não leram" (somente para a gestão). */
  onVerPendentes?: (item: PoliticaItem) => void;
  onNova: () => void;
  podeAdicionar: boolean;
  podeModificar: boolean;
  podeExcluir: boolean;
  onAbrir: (item: PoliticaItem) => void;
  onEditar: (item: PoliticaItem) => void;
  onExcluir: (item: PoliticaItem) => void;
}) {
  if (itens.length === 0) {
    return (
      <div className="mt-4 overflow-hidden rounded-2xl border border-[#D9E0EA] bg-white shadow-sm">
        <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF2F7]">
            <FileText className="h-7 w-7 text-[#94A3B8]" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-[#1F2937]">Nenhuma política aqui</h3>
          <p className="mt-1.5 max-w-md text-sm text-[#64748B]">
            Crie a política, envie para o comitê de aprovação e acompanhe as leituras.
          </p>
          {podeAdicionar ? (
            <Button variant="outline" className="mt-5" onClick={onNova}>
              <Plus className="h-4 w-4" />
              Nova política
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <ul className="mt-4 divide-y divide-[#E9EEF5] overflow-hidden rounded-2xl border border-[#D9E0EA] bg-white shadow-sm">
      {itens.map((item) => (
        <li
          key={item.id}
          className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <button
            type="button"
            onClick={() => onAbrir(item)}
            className="flex min-w-0 flex-1 flex-col gap-1 text-left"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="shrink-0 rounded-md bg-[#EEF2F7] px-2 py-1 text-[11px] font-semibold text-[#64748B]">
                {item.codigo}
              </span>
              <p className="truncate text-[14px] font-semibold text-[#1F2937]">{item.titulo}</p>
              <Badge variant="outline" className={cn("text-[11px]", statusCor(item.status))}>
                {item.status}
              </Badge>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                {rotuloRevisao(item.revisao)}
              </span>
              {(() => {
                const leitura = leituras[item.id];
                if (
                  leitura &&
                  leitura.decisao !== "discordo" &&
                  (leitura.revisaoLida || 0) < item.revisao
                ) {
                  return (
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                      Releitura pendente
                    </span>
                  );
                }
                return null;
              })()}
            </div>
            <p className="line-clamp-1 text-xs text-[#64748B]">
              {item.objetivo || "Sem objetivo cadastrado."} ·{" "}
              {item.setores.length > 0 ? item.setores.join(", ") : "Todos os setores"}
              {item.unidades?.length ? ` · ${rotuloUnidadesPolitica(item.unidades)}` : ""} · Postada em{" "}
              {item.dataPostagem || "—"}
            </p>
          </button>

          <div className="flex shrink-0 items-center gap-2">
            <HistoricoAprovacao
              etapas={[
                {
                  rotulo: "Publicado por",
                  nome: item.criadoPorNome,
                  data: item.dataPostagem || null,
                  concluida: !!item.criadoPorNome || !!item.dataPostagem,
                },
                {
                  rotulo: "Aprovado por",
                  nome: item.aprovadoPorNome,
                  data: item.aprovadoEm ?? null,
                  concluida: item.status === "Aprovado" || item.status === "Divulgado",
                },
                {
                  rotulo: "Divulgado (vigente)",
                  nome: item.divulgadoPorNome,
                  data: item.divulgadoEm ?? null,
                  concluida: item.status === "Divulgado",
                },
              ] satisfies EtapaHistorico[]}
            />
            {item.anexo ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A8A]">
                <Paperclip className="h-3.5 w-3.5" />
                <span className="max-w-[180px] truncate">{item.anexo.nome}</span>
              </span>
            ) : null}
            {mostrarVencimento
              ? (() => {
                  const dias = diasParaVencimento(item.dataVencimento ?? "");
                  if (dias === null || dias > 30) return null;
                  return (
                    <Badge
                      variant="outline"
                      className="border-amber-200 bg-amber-50 text-[11px] text-amber-700"
                    >
                      {dias < 0
                        ? `Vencida há ${-dias} dia(s)`
                        : dias === 0
                          ? "Vence hoje"
                          : `Vence em ${dias} dia(s)`}
                    </Badge>
                  );
                })()
              : null}
            {jaLi(item) ? (
              <Badge
                variant="outline"
                className="border-emerald-200 bg-emerald-50 text-[11px] font-bold text-emerald-700"
              >
                LIDO
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-rose-200 bg-rose-50 text-[11px] font-bold text-rose-700"
              >
                NÃO LIDO
              </Badge>
            )}

            {pendentesDe && pendentesDe(item).length > 0 && onVerPendentes ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-amber-300 text-amber-800 hover:bg-amber-50"
                onClick={() => onVerPendentes(item)}
              >
                Os que não leram
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="sm" onClick={() => onAbrir(item)}>
              Abrir
            </Button>
            {podeModificar || podeExcluir ? (
              <div className="flex shrink-0 items-center gap-1">
                {podeModificar ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-[#64748B]"
                    aria-label={`Editar ${item.titulo}`}
                    onClick={() => onEditar(item)}
                  >
                    <Edit3 className="h-4 w-4" />
                  </Button>
                ) : null}
                {podeExcluir ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-[#64748B] hover:text-rose-600"
                    aria-label={`Excluir ${item.titulo}`}
                    onClick={() => onExcluir(item)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

interface CampoProps {
  rotulo: string;
  children: ReactNode;
}

function Campo({ rotulo, children }: CampoProps) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[13px] font-medium text-[#1F2937]">{rotulo}</Label>
      {children}
    </div>
  );
}

interface PoliticaDialogProps {
  aberto: boolean;
  politica: PoliticaItem | null;
  codigoSugerido: string;
  opcoesSetores: string[];
  carregandoSetores: boolean;
  onFechar: () => void;
  onSalvar: (politicaId: string | null, dados: Omit<PoliticaItem, "id">) => boolean | Promise<boolean>;
}

function PoliticaDialog({
  aberto,
  politica,
  codigoSugerido,
  opcoesSetores,
  carregandoSetores,
  onFechar,
  onSalvar,
}: PoliticaDialogProps) {
  const [codigo, setCodigo] = useState(codigoSugerido);
  const [titulo, setTitulo] = useState("");
  const [objetivo, setObjetivo] = useState("");
  const [setores, setSetores] = useState<string[]>([]);
  // Unidades aplicáveis: "Todas as unidades" ou a lista marcada (só a Qualidade altera).
  const [todasUnidades, setTodasUnidades] = useState(true);
  const [unidades, setUnidades] = useState<string[]>([]);
  const [opcoesUnidades, setOpcoesUnidades] = useState<Unidade[]>([]);
  const podeEditarUnidades = podeEditarUnidadesPolitica(getSession());
  const [aplicabilidade, setAplicabilidade] = useState("");
  const [linksTexto, setLinksTexto] = useState("");
  const [dataPostagem, setDataPostagem] = useState(dataHojeBr());
  const [dataVencimento, setDataVencimento] = useState("");
  const [status, setStatus] = useState<string>("Em aprovação");
  const [dataRevisao, setDataRevisao] = useState(dataHojeBr());
  // Número da revisão: editável por Desenvolvedor, Administrador e Gestor da Qualidade.
  const [numeroRevisao, setNumeroRevisao] = useState("1");
  const podeEditarNumeroRevisao = ehLiderancaDaQualidade(getSession());
  const [observacaoRevisao, setObservacaoRevisao] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);

  const setoresDisponiveis = useMemo(() => {
    const base = opcoesSetores.length > 0 ? opcoesSetores : ["Todos"];
    return base.includes("Todos") ? base : ["Todos", ...base];
  }, [opcoesSetores]);

  function alternarSetor(setor: string) {
    setSetores((atual) => {
      if (setor === "Todos") return atual.includes("Todos") ? [] : [...setoresDisponiveis];
      const semTodos = atual.filter((item) => item !== "Todos");
      const proximo = semTodos.includes(setor)
        ? semTodos.filter((item) => item !== setor)
        : [...semTodos, setor];
      // Se todos os setores (exceto "Todos") estiverem marcados, marca "Todos" também.
      const todosOsOutros = setoresDisponiveis.filter((s) => s !== "Todos");
      if (todosOsOutros.length > 0 && todosOsOutros.every((s) => proximo.includes(s))) {
        return ["Todos", ...proximo];
      }
      return proximo;
    });
  }

  function marcarTodos() {
    setSetores([...setoresDisponiveis]);
  }

  function alternarUnidade(nome: string) {
    setUnidades((atual) =>
      atual.includes(nome) ? atual.filter((item) => item !== nome) : [...atual, nome],
    );
  }

  useEffect(() => {
    if (!aberto) return;
    carregarUnidades()
      .then(setOpcoesUnidades)
      .catch(() => setOpcoesUnidades([]));
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    if (politica) {
      setCodigo(politica.codigo);
      setTitulo(politica.titulo ?? "");
      setObjetivo(politica.objetivo ?? "");
      setSetores(politica.setores?.length ? politica.setores : [...setoresDisponiveis]);
      setTodasUnidades((politica.unidades ?? []).length === 0);
      setUnidades(politica.unidades ?? []);
      setAplicabilidade(politica.aplicabilidade ?? "");
      setLinksTexto((politica.links ?? []).join("\n"));
      setDataPostagem(politica.dataPostagem ?? dataHojeBr());
      setDataVencimento(politica.dataVencimento ?? "");
      setStatus(politica.status ?? "Em aprovação");
      setDataRevisao(politica.dataRevisao ?? dataHojeBr());
      setNumeroRevisao(String(politica.revisao ?? 1));
      setObservacaoRevisao(politica.observacaoRevisao ?? "");
      setArquivo(null);
    } else {
      setCodigo(codigoSugerido);
      setTitulo("");
      setObjetivo("");
      // Regra: já vem com TODOS selecionados; desmarque o que não se aplica (implica no acesso).
      setSetores([...setoresDisponiveis]);
      setTodasUnidades(true);
      setUnidades([]);
      setAplicabilidade("");
      setLinksTexto("");
      setDataPostagem(dataHojeBr());
      setDataVencimento("");
      setStatus("Em aprovação");
      setDataRevisao(dataHojeBr());
      setNumeroRevisao("1");
      setObservacaoRevisao("");
      setArquivo(null);
    }
  }, [aberto, politica, codigoSugerido, setoresDisponiveis]);

  const [erroUpload, setErroUpload] = useState("");

  function enviar() {
    setErroUpload("");
    void gravar();
  }

  async function gravar() {
    if (podeEditarUnidades && !todasUnidades && unidades.length === 0) {
      toast.error('Marque ao menos uma unidade, ou "Todas as unidades".');
      return;
    }
    // Unidades aplicáveis: quem não é da Qualidade mantém as que já estavam gravadas.
    const unidadesFinais = !podeEditarUnidades
      ? (politica?.unidades ?? [])
      : todasUnidades
        ? []
        : unidades;

    let anexoFinal: PoliticaAnexo | null = politica?.anexo ?? null;

    if (arquivo) {
      const tipoValido = (TIPOS_ANEXO_ACEITOS as readonly string[]).includes(arquivo.type);
      if (!tipoValido) {
        setErroUpload("Formato não suportado. Envie um arquivo PDF ou Word (doc/docx).");
        return;
      }
      if (arquivo.size > 20 * 1024 * 1024) {
        setErroUpload("O anexo deve ter no máximo 20 MB.");
        return;
      }

      if (organizacaoDisponivel()) {
        const extensao = arquivo.name.includes(".") ? arquivo.name.split(".").pop() : "bin";
        const caminho = `politicas/${politica?.id ?? novaId()}/${Date.now()}.${(extensao ?? "bin").toLowerCase()}`;
        try {
          const { error: erroUploadStorage } = await supabase.storage
            .from(BUCKET_ANEXOS)
            .upload(caminho, arquivo, {
              contentType: arquivo.type,
              upsert: false,
              cacheControl: "3600",
            });
          if (erroUploadStorage) throw erroUploadStorage;
          anexoFinal = { path: caminho, nome: arquivo.name, tipo: arquivo.type };
        } catch (erro) {
          setErroUpload(
            "Não foi possível enviar o anexo no momento. A política foi salva sem o arquivo.",
          );
          toast.error("Não foi possível enviar o anexo.", {
            description: String((erro as Error)?.message),
          });
          anexoFinal = { path: null, nome: arquivo.name, tipo: arquivo.type };
        }
      } else {
        anexoFinal = { path: null, nome: arquivo.name, tipo: arquivo.type };
        toast("Anexo mantido em memória (preview indisponível sem conexão ao storage).", {
          description: "Conecte o Supabase para envio e visualização do documento.",
        });
      }
    }

    const links = linksTexto
      .split(/[\n,;]+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const setoresFinais = setores.length > 0 ? setores : [...setoresDisponiveis];
    const revisaoAtual = politica?.revisao ?? 1;
    const houveAlteracaoRevisao =
      (observacaoRevisao.trim() || dataRevisao.trim()) &&
      (observacaoRevisao.trim() !== (politica?.observacaoRevisao ?? "").trim() ||
        dataRevisao.trim() !== (politica?.dataRevisao ?? "").trim() ||
        !politica);
    // Número informado pelo gestor: se for diferente do atual, a nova revisão segue a partir dele.
    const numeroInformado = Number.parseInt(numeroRevisao, 10);
    if (!Number.isInteger(numeroInformado) || numeroInformado < 1) {
      toast.error("Informe um número de revisão válido (1 ou maior).");
      return;
    }
    if (politica && podeEditarNumeroRevisao && numeroInformado < revisaoAtual) {
      toast.error(`A revisão não pode ser menor que a atual (${rotuloRevisao(revisaoAtual)}).`);
      return;
    }
    const revisaoManual = podeEditarNumeroRevisao && !!politica && numeroInformado !== revisaoAtual;
    const geraRevisao = Boolean(houveAlteracaoRevisao) || revisaoManual;
    const novaRevisao = !politica
      ? podeEditarNumeroRevisao
        ? numeroInformado
        : 1
      : revisaoManual
        ? numeroInformado
        : geraRevisao
          ? revisaoAtual + 1
          : revisaoAtual;
    const historicoBase = politica?.historico ?? [];
    // Ao publicar nova revisão, a vigente é arquivada: documento, conteúdo e quem leu.
    const arquivada =
      politica && geraRevisao && organizacaoDisponivel()
        ? await arquivarRevisaoPolitica(politica)
        : {};
    const entradaAtual = historicoBase.find((h) => h.numero === revisaoAtual);
    const historicoAnterior = entradaAtual
      ? historicoBase.map((h) => (h.numero === revisaoAtual ? { ...h, ...arquivada } : h))
      : [
          {
            id: novaId(),
            numero: revisaoAtual,
            data: politica?.dataRevisao ?? "",
            observacao: politica?.observacaoRevisao || "Publicação inicial da política.",
            ...arquivada,
          },
          ...historicoBase,
        ];
    const historico =
      politica && geraRevisao
        ? [
            {
              id: novaId(),
              numero: novaRevisao,
              data: dataRevisao.trim() || dataHojeBr(),
              observacao: observacaoRevisao.trim() || "Revisão registrada.",
            },
            ...historicoAnterior,
          ]
        : historicoBase.length > 0
          ? historicoBase
          : [
              {
                id: novaId(),
                numero: 1,
                data: dataRevisao.trim() || dataHojeBr(),
                observacao: observacaoRevisao.trim() || "Publicação inicial da política.",
              },
            ];
    const salvou = await onSalvar(politica?.id ?? null, {
      codigo: codigo.trim() || codigoSugerido,
      titulo: titulo.trim(),
      objetivo: objetivo.trim(),
      setores: setoresFinais,
      unidades: unidadesFinais,
      aplicabilidade: aplicabilidade.trim(),
      links,
      dataPostagem: dataPostagem.trim() || dataHojeBr(),
      dataVencimento: dataVencimento.trim(),
      status: status.trim() || "Em aprovação",
      historico,
      dataRevisao: dataRevisao.trim() || dataHojeBr(),
      revisao: novaRevisao,
      observacaoRevisao: observacaoRevisao.trim(),
      anexo: anexoFinal,
      parecer: politica?.parecer ?? null,
      sugestoes: politica?.sugestoes ?? [],
    });
    // Se o banco recusou a criação, o diálogo continua aberto com os dados digitados.
    if (salvou) onFechar();
  }

  return (
    <Dialog open={aberto} onOpenChange={(abre) => (!abre ? onFechar() : undefined)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{politica ? "Editar política" : "Nova política"}</DialogTitle>
          <DialogDescription>
            {politica
              ? "Ajuste os dados. O código é sequencial e o histórico é mantido a cada alteração."
              : "Cadastre com código sequencial. O histórico será mantido a cada alteração."}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
          <Campo rotulo="Código">
            <Input
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="POLITICA – ORC – 001"
            />
            <p className="text-xs italic text-[#94A3B8]">
              Código próprio e sequencial: POLITICA – ORC – 001, 002 etc.
            </p>
          </Campo>

          <Campo rotulo="Título da política">
            <Input
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex.: Política de Qualidade Orcoma"
            />
          </Campo>

          <Campo rotulo="Objetivo">
            <Textarea
              value={objetivo}
              onChange={(e) => setObjetivo(e.target.value)}
              placeholder="Breve descrição do conteúdo e finalidade da política."
              className="min-h-[90px]"
            />
          </Campo>

          <Campo rotulo="Setor/Área responsável">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={marcarTodos}>
                Selecionar todos
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSetores([])}
                className="text-[#64748B]"
              >
                Limpar
              </Button>
              <span className="text-xs text-[#64748B]">
                {setores.length} de {setoresDisponiveis.length} selecionados
              </span>
            </div>
            {carregandoSetores ? (
              <p className="text-xs text-[#94A3B8]">Carregando setores…</p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {setoresDisponiveis.map((setor) => (
                  <label
                    key={setor}
                    htmlFor={`setor-politica-${setor}`}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#E9EEF5] px-3 py-2.5 text-[13px] text-[#1F2937] transition hover:border-[#D9E0EA] hover:bg-[#F8FAFC]"
                  >
                    <Checkbox
                      id={`setor-politica-${setor}`}
                      checked={setores.includes(setor)}
                      onCheckedChange={() => alternarSetor(setor)}
                    />
                    {setor}
                  </label>
                ))}
              </div>
            )}
            <p className="text-xs italic text-[#94A3B8]">
              Todos já vêm selecionados — desmarque as áreas que não se aplicam. Implica no acesso.
            </p>
          </Campo>

          <Campo rotulo="Unidades aplicáveis">
            {podeEditarUnidades ? (
              <>
                <label
                  htmlFor="unidade-politica-todas"
                  className="mb-2 flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#E9EEF5] px-3 py-2.5 text-[13px] font-semibold text-[#1F2937] transition hover:border-[#D9E0EA] hover:bg-[#F8FAFC]"
                >
                  <Checkbox
                    id="unidade-politica-todas"
                    checked={todasUnidades}
                    onCheckedChange={(valor) => {
                      const marcado = valor === true;
                      setTodasUnidades(marcado);
                      if (marcado) setUnidades([]);
                    }}
                  />
                  Todas as unidades
                </label>
                {!todasUnidades && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {opcoesUnidades.map((unidade) => (
                      <label
                        key={unidade.id}
                        htmlFor={`unidade-politica-${unidade.id}`}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#E9EEF5] px-3 py-2.5 text-[13px] text-[#1F2937] transition hover:border-[#D9E0EA] hover:bg-[#F8FAFC]"
                      >
                        <Checkbox
                          id={`unidade-politica-${unidade.id}`}
                          checked={unidades.includes(unidade.nome)}
                          onCheckedChange={() => alternarUnidade(unidade.nome)}
                        />
                        {unidade.nome}
                      </label>
                    ))}
                  </div>
                )}
                <p className="text-xs italic text-[#94A3B8]">
                  Só a Qualidade altera as unidades. A unidade só vê a política se ela estiver marcada para ela.
                </p>
              </>
            ) : (
              <p className="text-[13px] text-[#1F2937]">
                {rotuloUnidadesPolitica(politica?.unidades)}
              </p>
            )}
          </Campo>

          <Campo rotulo="Aplicabilidade">
            <Textarea
              value={aplicabilidade}
              onChange={(e) => setAplicabilidade(e.target.value)}
              placeholder="Setores ou unidades aos quais a política se aplica — uma área específica ou toda a Orcoma."
              className="min-h-[80px]"
            />
          </Campo>

          <Campo rotulo="Links vinculados">
            <Textarea
              value={linksTexto}
              onChange={(e) => setLinksTexto(e.target.value)}
              placeholder="Documentos, formulários, materiais ou referências (um por linha)."
              className="min-h-[80px]"
            />
            <p className="text-xs italic text-[#94A3B8]">Um por linha (aceita vírgula ou ;).</p>
          </Campo>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Data da postagem">
              <Input
                value={dataPostagem}
                onChange={(e) => setDataPostagem(mascaraDataBr(e.target.value))}
                placeholder="dd/mm/aaaa"
                inputMode="numeric"
              />
            </Campo>
            <Campo rotulo="Data de validade">
              <Input
                value={dataVencimento}
                onChange={(e) => setDataVencimento(mascaraDataBr(e.target.value))}
                placeholder="dd/mm/aaaa"
                inputMode="numeric"
              />
              <p className="text-xs italic text-[#94A3B8]">
                Data em que a política expira — alimenta "Próximos vencimentos" no painel.
              </p>
            </Campo>
            <Campo rotulo="Status">
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o status" />
                </SelectTrigger>
                <SelectContent>
                  {/* Aprovar/divulgar é ato de aprovador: o Auxiliar da Qualidade só mantém "Em aprovação". */}
                  {STATUS_POLITICA.filter(
                    (s) => s === "Em aprovação" || podeAprovarDocumentos(getSession()),
                  ).map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs italic text-[#94A3B8]">Em aprovação, aprovado, divulgado…</p>
            </Campo>
          </div>

          {politica && politica.historico.length > 0 ? (
            <div className="rounded-xl border border-[#E9EEF5] bg-[#F8FAFC] p-3">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1F2937]">
                <History className="h-4 w-4 text-[#64748B]" />
                Histórico de modificações
              </p>
              <ul className="mt-2 space-y-1.5">
                {politica.historico.map((h) => (
                  <li key={h.id} className="text-xs text-[#475569]">
                    <span className="font-semibold text-[#1F2937]">{rotuloRevisao(h.numero)}</span>
                    {" · "}
                    {h.data}
                    {h.observacao ? ` — ${h.observacao}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Data da revisão">
              <Input
                value={dataRevisao}
                onChange={(e) => setDataRevisao(mascaraDataBr(e.target.value))}
                placeholder="dd/mm/aaaa"
                inputMode="numeric"
              />
            </Campo>
            <Campo rotulo="Revisão">
              {podeEditarNumeroRevisao ? (
                <Input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={numeroRevisao}
                  onChange={(e) => setNumeroRevisao(e.target.value)}
                />
              ) : (
                <Input
                  value={rotuloRevisao(politica ? politica.revisao : 1)}
                  disabled
                  className="bg-[#F8FAFC] text-[#64748B]"
                />
              )}
              <p className="text-xs italic text-[#94A3B8]">
                {podeEditarNumeroRevisao
                  ? "Informe o número desta revisão. A próxima atualização segue a partir dele (ex.: 3 → 4)."
                  : "Revisão 01, 02, 03… incrementada ao salvar."}
              </p>
            </Campo>
          </div>

          <Campo rotulo="Observação da revisão">
            <Textarea
              value={observacaoRevisao}
              onChange={(e) => setObservacaoRevisao(e.target.value)}
              placeholder="Registro objetivo do que foi alterado nesta versão."
              className="min-h-[80px]"
            />
          </Campo>

          <Campo rotulo="Arquivo da política (opcional)">
            <input
              ref={inputRef}
              type="file"
              accept=".docx,.doc,.pdf"
              className="hidden"
              onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                setArquivo(e.dataTransfer.files?.[0] ?? null);
              }}
              className="flex w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#D9E0EA] bg-[#F8FAFC] px-6 py-8 text-center transition hover:border-[#94A3B8] hover:bg-[#F1F5F9]"
            >
              <UploadCloud className="h-8 w-8 text-[#94A3B8]" />
              {arquivo || politica?.anexo?.nome ? (
                <>
                  <p className="mt-3 text-[13px] font-semibold text-[#1F2937]">
                    {arquivo?.name ?? politica?.anexo?.nome}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Clique para trocar ou arraste outro arquivo.
                  </p>
                </>
              ) : (
                <p className="mt-3 text-[13px] font-medium text-[#1F2937]">
                  Arraste o arquivo .docx ou .pdf, ou clique para selecionar
                </p>
              )}
            </button>
            {erroUpload ? <p className="text-xs font-medium text-rose-600">{erroUpload}</p> : null}
          </Campo>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={enviar}
            className="bg-[#1E3A8A] text-white hover:bg-[#1E40AF]"
          >
            {politica ? "Salvar alterações" : "Criar política"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* Tela de detalhe — abre direto no documento da política + Ciência/Leituras. */
function PoliticaDetalhe({
  politica,
  onFechar,
  onParecer,
  onSugestao,
}: {
  politica: PoliticaItem;
  onFechar: () => void;
  onParecer: (id: string, parecer: ParecerPolitica | null) => void;
  onSugestao: (id: string, texto: string) => void;
}) {
  const sessao = getSession();
  const [mostrarSugestao, setMostrarSugestao] = useState(false);
  const [textoSugestao, setTextoSugestao] = useState("");
  const [leituras, setLeituras] = useState<PoliticaLeitura[]>([]);
  const [sugestoes, setSugestoes] = useState<PoliticaSugestao[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [marcandoSugestao, setMarcandoSugestao] = useState<string | null>(null);
  const [revisaoAberta, setRevisaoAberta] = useState<RevisaoPolitica | null>(null);
  const politicaId = politica.id;
  const item = politica;

  // Filtra sugestões visíveis para o usuário atual (apenas gestão: Admin/Gestor da Qualidade)
  const sugestoesVisiveis = useMemo(() => {
    if (!podeVerSugestoes(sessao)) return [];
    return sugestoes;
  }, [sugestoes, sessao]);

  // Carrega leituras e sugestões do Cloud (tabelas dedicadas)
  useEffect(() => {
    if (!politicasDisponiveis()) return;
    let ativo = true;
    Promise.all([listarLeiturasPolitica(politicaId), listarSugestoesPolitica(politicaId)])
      .then(([l, s]) => {
        if (ativo) {
          setLeituras(l);
          setSugestoes(s);
        }
      })
      .catch(() => {
        if (!ativo) return;
        setLeituras([]);
        setSugestoes([]);
      });
    return () => {
      ativo = false;
    };
  }, [politicaId, item.revisao]);

  function confirmarLeitura() {
    // Primeiro salva no banco (tabela politica_leituras), depois atualiza o estado local via onParecer
    const usuario = sessao ? { email: sessao.email, nome: sessao.nome } : { email: "", nome: "" };
    if (!usuario.email) {
      toast.error("Entre no portal para registrar sua leitura");
      return;
    }
    setEnviando(true);
    registrarLeituraPolitica(politicaId, usuario, "concordo", item.revisao)
      .then(() => {
        // Recarrega as leituras e atualiza o parecer local
        return listarLeiturasPolitica(politicaId).then((novas) => {
          setLeituras(novas);
          onParecer(politicaId, { tipo: "concordo", clausula: "", motivo: "", data: dataHojeBr() });
        });
      })
      .catch((erro) => {
        toast.error(
          erro instanceof Error ? erro.message : "Não foi possível registrar sua leitura",
        );
      })
      .finally(() => setEnviando(false));
  }

  function enviarSugestao() {
    if (!textoSugestao.trim()) return;
    const usuario = sessao ? { email: sessao.email, nome: sessao.nome } : { email: "", nome: "" };
    if (!usuario.email) {
      toast.error("Entre no portal para sugerir uma melhoria");
      return;
    }
    setEnviando(true);
    enviarSugestaoPolitica(politicaId, usuario, textoSugestao, item.revisao)
      .then(() => {
        setTextoSugestao("");
        setMostrarSugestao(false);
        onSugestao(politicaId, textoSugestao);
        return listarSugestoesPolitica(politicaId);
      })
      .then((novas) => setSugestoes(novas))
      .catch((erro) => {
        toast.error(erro instanceof Error ? erro.message : "Não foi possível enviar a sugestão");
      })
      .finally(() => setEnviando(false));
  }

  function concluirSugestao(sugestaoId: string) {
    if (!sessao) {
      toast.error("Entre no portal para concluir a sugestão");
      return;
    }
    setMarcandoSugestao(sugestaoId);
    marcarSugestaoConcluidaPolitica(sugestaoId, { email: sessao.email, nome: sessao.nome })
      .then(() => {
        toast.success("Sugestão marcada como concluída!");
        return listarSugestoesPolitica(politicaId);
      })
      .then((novas) => setSugestoes(novas))
      .catch((erro) => {
        toast.error(erro instanceof Error ? erro.message : "Não foi possível concluir a sugestão");
      })
      .finally(() => setMarcandoSugestao(null));
  }

  // Leituras da política. Fonte: tabela politica_leituras (uma linha por pessoa e revisão).
  // O parecer global gravado na política NÃO é leitura de ninguém: só o modo demonstração
  // (sem banco) usa o parecer como leitura.
  const todasLeituras = useMemo(() => {
    const cloud = politicasDisponiveis() ? leituras.filter((l) => l.decisao !== "discordo") : [];
    const demo =
      !politicasDisponiveis() && item.parecer && item.parecer.tipo !== "discordo"
        ? [
            {
              id: "demo",
              politicaId,
              usuarioEmail: sessao?.email ?? "",
              usuarioNome: sessao?.nome ?? "",
              decisao: item.parecer.tipo,
              createdAt: item.parecer.data,
              revisaoLida: item.revisao,
            },
          ]
        : [];
    return [...cloud, ...demo];
  }, [leituras, item.parecer, item.revisao, politicaId, sessao?.email, sessao?.nome]);

  const leitores = todasLeituras;
  const emailAtual = (sessao?.email ?? "").trim().toLowerCase();
  // Releitura indispensável: só vale a leitura da revisão vigente.
  const leituraPropria = leitores.some(
    (l) =>
      l.usuarioEmail.trim().toLowerCase() === emailAtual && (l.revisaoLida || 0) >= item.revisao,
  );
  // Gestão vê apenas quem leu a revisão vigente (leituras de revisões antigas não contam).
  const leitoresVigentes = leitores.filter((l) => (l.revisaoLida || 0) >= item.revisao);
  const leituraAntiga = leitores.find(
    (l) =>
      l.usuarioEmail.trim().toLowerCase() === emailAtual && (l.revisaoLida || 0) < item.revisao,
  );
  // "Leitura registrada" só quando a própria pessoa leu a revisão vigente.
  const jaLeu = leituraPropria;
  // Visão de gestão: Administrador e Gestor da Qualidade.
  const gestao = ehLiderancaDaQualidade(sessao);
  // Histórico de modificações: a revisão vigente sempre aparece, e as anteriores vêm de `historico`.
  const linhasHistorico = [
    {
      id: "vigente",
      numero: item.revisao,
      data: item.dataRevisao,
      observacao: item.observacaoRevisao,
      vigente: true,
      entrada: null as RevisaoPolitica | null,
    },
    ...item.historico
      .filter((h) => h.numero !== item.revisao)
      .map((h) => ({
        id: h.id,
        numero: h.numero,
        data: h.data,
        observacao: h.observacao,
        vigente: false,
        entrada: h as RevisaoPolitica | null,
      })),
  ].sort((a, b) => b.numero - a.numero);
  // Revisões anteriores abrem a comparação só para quem pode ver (Desenvolvedor, Admin, Líder de setor, Gestor).
  const verRevisoesAnteriores = podeVerRevisoesAnteriores(sessao);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onFechar} className="text-[#64748B]">
          <ArrowLeft className="h-4 w-4" /> Voltar para as Políticas
        </Button>
        <span className="max-w-[60%] truncate rounded-md bg-[#EEF2F7] px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-[#1E3A8A]">
          {item.codigo} - {item.titulo}
        </span>
      </div>

      <article className="rounded-2xl border border-[#D9E0EA] bg-white p-5 shadow-sm sm:p-7">
        {/* Releitura indispensável: só para quem tem leitura pendente. */}
        {!leituraPropria ? (
        <div className="mb-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3">
          <p className="text-[13px] font-bold text-[#92400E]">
            O que mudou na {rotuloRevisao(item.revisao)} — releitura indispensável
          </p>
          <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-[#78350F]">
            {item.observacaoRevisao || "Publicação inicial da política."}
          </p>
          {leituraAntiga && !leituraPropria ? (
            <p className="mt-2 text-[12.5px] font-semibold text-[#B45309]">
              Você leu a {rotuloRevisao(leituraAntiga.revisaoLida || 1)}. Leia o documento abaixo e
              confirme com o botão “LIDO” para registrar a ciência nesta revisão.
            </p>
          ) : null}
        </div>
        ) : null}
        {item.anexo ? (
          <PoliticaAnexoVisualizador anexo={item.anexo} />
        ) : (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-800">
            Esta política não possui documento anexado.
          </p>
        )}
        <DocumentosParaDownload
          entidadeId={item.id}
          podeGerenciar={podeGerenciarDocumentos(sessao)}
          servico={servicoDocumentosPolitica}
        />

        <div className="mt-6 rounded-xl border border-[#E9EEF5] bg-[#F8FAFC] p-3">
          <p className="text-[13px] font-semibold text-[#1F2937]">Ciência / Leituras</p>
          {gestao && jaLeu ? (
            <p className="mt-1 text-[13px] text-[#475569]">
              <span className="font-semibold text-emerald-700">Lido</span> {leitoresVigentes.length}{" "}
              {leitoresVigentes.length === 1 ? "leitura" : "leituras"} registradas
            </p>
          ) : jaLeu ? (
            <p className="mt-1 text-[13px] font-semibold text-emerald-700">
              <Check className="mr-1 inline h-3.5 w-3.5" />
              Leitura registrada
            </p>
          ) : (
            <p className="mt-1 text-xs text-[#64748B]">
              Registre aqui que leu a política, ou sugira uma melhoria.
            </p>
          )}
          {gestao && leitoresVigentes.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {leitoresVigentes.slice(0, 5).map((l) => (
                <span
                  key={l.id}
                  className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#047857]"
                >
                  <Check className="h-3 w-3" /> {l.usuarioNome || l.usuarioEmail}
                </span>
              ))}
              {leitoresVigentes.length > 5 && (
                <span className="text-[11px] text-[#64748B]">+{leitoresVigentes.length - 5} mais</span>
              )}
            </div>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {jaLeu ? null : (
              <Button
                type="button"
                size="sm"
                className="bg-emerald-600 text-white hover:bg-emerald-700"
                onClick={confirmarLeitura}
                disabled={enviando}
              >
                <Check className="h-4 w-4" />
                Li e concordo
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setMostrarSugestao((v) => !v)}
              disabled={enviando}
            >
              <Lightbulb className="h-4 w-4" />
              Sugerir Melhoria
            </Button>
          </div>
          {mostrarSugestao ? (
            <div className="mt-3 space-y-2 rounded-lg border border-amber-200 bg-white p-3">
              <Label className="text-[13px] font-medium">Sugestão de melhoria</Label>
              <Textarea
                value={textoSugestao}
                onChange={(e) => setTextoSugestao(e.target.value)}
                placeholder="Descreva sua sugestão (vale mesmo se você concorda)."
                className="min-h-[70px]"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setMostrarSugestao(false)}
                  disabled={enviando}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="bg-[#1E3A8A] text-white hover:bg-[#1E40AF]"
                  onClick={enviarSugestao}
                  disabled={!textoSugestao.trim() || enviando}
                >
                  {enviando ? "Enviando..." : "Enviar sugestão"}
                </Button>
              </div>
            </div>
          ) : null}
          {gestao && sugestoesVisiveis.length > 0 ? (
            <div className="mt-3 space-y-3">
              {[
                {
                  chave: "atual",
                  titulo: `Sugestões da ${rotuloRevisao(item.revisao)}`,
                  lista: sugestoesVisiveis.filter((s) => s.revisao >= item.revisao),
                },
                {
                  chave: "anteriores",
                  titulo: "Sugestões de revisões anteriores",
                  lista: sugestoesVisiveis.filter((s) => s.revisao < item.revisao),
                },
              ]
                .filter((grupo) => grupo.lista.length > 0)
                .map((grupo) => (
                  <div key={grupo.chave} className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                      {grupo.titulo}
                    </p>
                    {grupo.lista.map((s) => (
                      <div key={s.id} className="rounded-lg border border-[#D9E0EA] bg-white p-2.5">
                        <p className="text-[12px] font-semibold text-[#1F2937]">
                          <Lightbulb className="mr-1 inline h-3 w-3 text-amber-500" />
                          {s.usuarioNome || s.usuarioEmail} sugeriu
                        </p>
                        <p className="mt-0.5 whitespace-pre-wrap text-[12.5px] text-[#475569]">
                          {s.sugestao}
                        </p>
                      </div>
                    ))}
                  </div>
                ))}
            </div>
          ) : gestao && !politicasDisponiveis() && item.sugestoes.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {item.sugestoes.map((s) => (
                <li
                  key={s.id}
                  className="rounded-lg bg-white p-2 text-xs text-[#475569] ring-1 ring-[#E9EEF5]"
                >
                  <span className="font-semibold text-[#1F2937]">Sugestão · {s.data}:</span>{" "}
                  {s.texto}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <section className="mt-5 border-t border-[#E9EEF5] pt-5">
          <h3 className="inline-flex items-center gap-1.5 text-[13px] font-bold uppercase tracking-wide text-[#1E293B]">
            <History className="h-4 w-4 text-[#1E3A8A]" /> Histórico de modificações
          </h3>
          <div className="mt-3 overflow-hidden rounded-xl border border-[#E9EEF5]">
            <table className="w-full border-collapse text-left">
              <thead className="bg-[#F8FAFC]">
                <tr className="text-[11px] uppercase tracking-wide text-[#64748B]">
                  <th className="px-3 py-2 font-semibold">Revisão</th>
                  <th className="px-3 py-2 font-semibold">Data da revisão</th>
                  <th className="px-3 py-2 font-semibold">Observação da revisão</th>
                  <th className="px-3 py-2 font-semibold">Versão</th>
                </tr>
              </thead>
              <tbody>
                {linhasHistorico.map((linha) => (
                  <tr key={linha.id} className="border-t border-[#E9EEF5] bg-white">
                    <td
                      className={cn(
                        "px-3 py-2 text-[12.5px] font-semibold",
                        linha.vigente ? "text-[#1E3A8A]" : "text-[#475569]",
                      )}
                    >
                      {!linha.vigente && verRevisoesAnteriores && linha.entrada ? (
                        <button
                          type="button"
                          onClick={() => setRevisaoAberta(linha.entrada)}
                          className="underline decoration-dotted underline-offset-2 hover:text-[#1E3A8A]"
                        >
                          {rotuloRevisao(linha.numero)}
                        </button>
                      ) : (
                        rotuloRevisao(linha.numero)
                      )}
                    </td>
                    <td className="px-3 py-2 text-[12.5px] text-[#334155]">{linha.data || "—"}</td>
                    <td className="px-3 py-2 text-[12.5px] text-[#334155]">
                      {linha.observacao || "—"}
                    </td>
                    <td className="px-3 py-2">
                      {linha.vigente ? (
                        <span className="rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#047857]">
                          Vigente
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                          Anterior
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </article>

      <RevisaoAnteriorDialog
        revisao={revisaoAberta}
        atual={item}
        leituras={leituras}
        onFechar={() => setRevisaoAberta(null)}
      />
    </div>
  );
}

/* Comparação de uma revisão anterior com a vigente — só para quem pode ver revisões anteriores. */
function RevisaoAnteriorDialog({
  revisao,
  atual,
  leituras,
  onFechar,
}: {
  revisao: RevisaoPolitica | null;
  atual: PoliticaItem;
  leituras: PoliticaLeitura[];
  onFechar: () => void;
}) {
  if (!revisao) return null;

  const conteudo = revisao.conteudo;
  const textoCampo = (valor: string | string[] | null | undefined) =>
    Array.isArray(valor) ? valor.join(", ") : (valor ?? "").trim();
  const campos: { rotulo: string; anterior: string; vigente: string }[] = conteudo
    ? [
        { rotulo: "Código", anterior: textoCampo(conteudo.codigo), vigente: textoCampo(atual.codigo) },
        { rotulo: "Título", anterior: textoCampo(conteudo.titulo), vigente: textoCampo(atual.titulo) },
        { rotulo: "Objetivo", anterior: textoCampo(conteudo.objetivo), vigente: textoCampo(atual.objetivo) },
        { rotulo: "Aplicabilidade", anterior: textoCampo(conteudo.aplicabilidade), vigente: textoCampo(atual.aplicabilidade) },
        { rotulo: "Setores", anterior: textoCampo(conteudo.setores), vigente: textoCampo(atual.setores) },
        { rotulo: "Links", anterior: textoCampo(conteudo.links), vigente: textoCampo(atual.links) },
        { rotulo: "Status", anterior: textoCampo(conteudo.status), vigente: textoCampo(atual.status) },
        { rotulo: "Validade", anterior: textoCampo(conteudo.dataVencimento), vigente: textoCampo(atual.dataVencimento) },
        {
          rotulo: "Documento",
          anterior: revisao.anexo?.nome ?? "—",
          vigente: atual.anexo?.nome ?? "—",
        },
      ]
    : [];

  // Quem leu e concordou: snapshot arquivado; sem ele, quem ainda tem esta revisão como última leitura.
  const leitoresArquivados = revisao.leitores;
  const leitoresAtuais = leituras.filter(
    (l) => (l.revisaoLida || 0) === revisao.numero && l.decisao !== "discordo",
  );

  return (
    <Dialog open={true} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {rotuloRevisao(revisao.numero)} — o que mudou em relação à {rotuloRevisao(atual.revisao)} (vigente)
          </DialogTitle>
          <DialogDescription>Visível apenas para quem gerencia a Qualidade.</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <section>
            <p className="text-[13px] font-semibold text-[#1F2937]">Observação da revisão</p>
            <p className="mt-1 whitespace-pre-wrap text-[13px] text-[#475569]">
              {revisao.observacao || "—"}
            </p>
          </section>

          <section>
            <p className="text-[13px] font-semibold text-[#1F2937]">O que mudou</p>
            {conteudo ? (
              <div className="mt-2 overflow-hidden rounded-xl border border-[#E9EEF5]">
                <table className="w-full border-collapse text-left text-[12.5px]">
                  <thead className="bg-[#F8FAFC] text-[11px] uppercase tracking-wide text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Campo</th>
                      <th className="px-3 py-2 font-semibold">{rotuloRevisao(revisao.numero)}</th>
                      <th className="px-3 py-2 font-semibold">{rotuloRevisao(atual.revisao)} (vigente)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {campos.map((campo) => {
                      const mudou = campo.anterior !== campo.vigente;
                      return (
                        <tr key={campo.rotulo} className="border-t border-[#E9EEF5] align-top">
                          <td className="px-3 py-2 font-semibold text-[#1F2937]">
                            {campo.rotulo}
                            {mudou ? (
                              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                Alterado
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 text-[#475569]">{campo.anterior || "—"}</td>
                          <td className="px-3 py-2 text-[#334155]">{campo.vigente || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-1 text-[13px] text-[#64748B]">
                O conteúdo desta revisão não foi arquivado (publicada antes desta atualização).
              </p>
            )}
          </section>

          <section>
            <p className="text-[13px] font-semibold text-[#1F2937]">Documento desta revisão</p>
            <div className="mt-2">
              {revisao.anexo?.path ? (
                <PoliticaAnexoVisualizador anexo={revisao.anexo} />
              ) : (
                <p className="rounded-lg border border-[#E9EEF5] bg-[#F8FAFC] p-3 text-[13px] text-[#64748B]">
                  O documento desta revisão não foi arquivado (publicada antes desta atualização).
                </p>
              )}
            </div>
          </section>

          <section>
            <p className="text-[13px] font-semibold text-[#1F2937]">Quem leu e concordou</p>
            {leitoresArquivados ? (
              leitoresArquivados.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {leitoresArquivados.map((l) => (
                    <span
                      key={l.email}
                      className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#047857]"
                    >
                      <Check className="h-3 w-3" /> {l.nome} · {l.decisao === "concordo" ? "Li e concordo" : "Lido"}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-[13px] text-[#64748B]">Ninguém registrou leitura desta revisão.</p>
              )
            ) : (
              <>
                <p className="mt-1 text-[12px] text-[#64748B]">
                  Esta revisão é anterior ao arquivamento de leituras. Abaixo, quem ainda tem esta revisão como última leitura.
                </p>
                {leitoresAtuais.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {leitoresAtuais.map((l) => (
                      <span
                        key={l.id}
                        className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#047857]"
                      >
                        <Check className="h-3 w-3" /> {l.usuarioNome || l.usuarioEmail}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-[13px] text-[#64748B]">Nenhuma leitura registrada.</p>
                )}
              </>
            )}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* Visualizador do anexo da política — somente leitura (PDF embutido; Word como texto extraído). */
function PoliticaAnexoVisualizador({ anexo }: { anexo: PoliticaAnexo | null }) {
  const [urlPdf, setUrlPdf] = useState<string | null>(null);
  const [arquivoWord, setArquivoWord] = useState<Blob | null>(null);
  const [texto, setTexto] = useState<string | null>(null);
  const [estado, setEstado] = useState<"carregando" | "pronto" | "erro">("carregando");

  useEffect(() => {
    if (!anexo?.path) {
      setUrlPdf(null);
      setArquivoWord(null);
      setTexto(null);
      setEstado("carregando");
      return;
    }
    let ativo = true;
    setEstado("carregando");
    const ehPdf = anexo.tipo === "application/pdf";
    const ehWord = ehDocxAnexo(anexo.tipo, anexo.nome);
    Promise.all([
      urlAssinadaDoAnexo(anexo.path),
      ehPdf || ehWord ? Promise.resolve(null) : textoDoAnexoOffice(anexo.path),
      ehWord ? arquivoDoAnexo(anexo.path) : Promise.resolve(null),
    ])
      .then(([link, textoExtraido, blob]) => {
        if (!ativo) return;
        setUrlPdf(ehPdf ? link : null);
        setArquivoWord(blob);
        setTexto(textoExtraido);
        setEstado("pronto");
      })
      .catch(() => {
        if (ativo) setEstado("erro");
      });
    return () => {
      ativo = false;
    };
  }, [anexo?.path, anexo?.tipo]);

  if (!anexo) return null;

  const badgeTipo = ROTULO_TIPO_ANEXO[anexo.tipo] ?? "Documento";

  return (
    <div className="space-y-2" onContextMenu={(evento) => evento.preventDefault()}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[13px] font-semibold text-[#1F2937]">Documento da política</p>
        <Badge variant="outline" className="bg-[#EEF2F7] text-[10px] text-[#1E3A8A]">
          {badgeTipo}
        </Badge>
        <Badge
          variant="outline"
          className="ml-auto border-emerald-200 bg-emerald-50 text-[10px] text-emerald-700"
        >
          Somente leitura — download bloqueado
        </Badge>
      </div>

      {!anexo.path ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-800">
          O arquivo não foi enviado ao armazenamento. Salve a política novamente com o anexo para
          visualizá-lo aqui.
        </p>
      ) : estado === "carregando" ? (
        <p className="rounded-lg border border-[#E9EEF5] bg-[#F8FAFC] p-3 text-[13px] text-[#64748B]">
          Abrindo o documento…
        </p>
      ) : estado === "erro" ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700">
          Não foi possível abrir o documento agora. Tente novamente mais tarde.
        </p>
      ) : anexo.tipo === "application/pdf" && urlPdf ? (
        <PdfProtegido url={urlPdf} titulo={anexo.nome} altura="640px" />
      ) : arquivoWord ? (
        <DocxProtegido arquivo={arquivoWord} altura="640px" />
      ) : (
        <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap rounded-lg border border-[#D9E0EA] bg-white p-4 font-sans text-[13px] leading-relaxed text-[#334155]">
          {texto ?? ""}
        </pre>
      )}
    </div>
  );
}
