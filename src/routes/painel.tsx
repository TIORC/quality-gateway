import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ChevronDown, LogOut, User } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useState, useEffect, useMemo, type ReactNode } from "react";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Label,
} from "recharts";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { PanelShell, usePanelSession } from "@/components/panel-shell";
import { SinoNotificacoes } from "@/components/sino-notificacoes";
import { PrazoBadge, StatusBadge } from "@/components/plano-badges";
import { AgendaAtas, type AcaoAgenda } from "@/components/agenda-atas";
import { AtaDialog } from "@/components/ata-dialog";
import { AtaLeituraDialog } from "@/components/ata-leitura-dialog";

import { logout, getSession } from "@/lib/auth";
import { carregarEmpresaPrincipal, type Empresa } from "@/lib/organizacao";
import { carregarPopsAcessiveis } from "@/lib/pops";
import {
  carregarPoliticasAcessiveis,
  documentosVencidosOuProximos,
  politicasDisponiveis,
  type DocumentoVencimento,
} from "@/lib/politicas";
import { listarPlanos } from "@/lib/planos-base";
import { listarAuditorias } from "@/lib/auditorias-base";
import type { Auditoria } from "@/lib/auditorias";
import { listarAgendaEventos, type AgendaEvento } from "@/lib/agenda-eventos";
import { montarExtrasPainel } from "@/lib/agenda-painel";
import {
  listarAtas,
  listarTiposReuniao,
  listarUsuariosDasAtas,
  usuarioIdPorEmail,
  type UsuarioAtaRow,
} from "@/lib/atas-base";
import type { Ata, TipoReuniao } from "@/lib/atas";
import { ehAdministrador, podeGerenciarConteudo } from "@/lib/permissoes";
import { diasParaPrazo, formatarPrazo, planoAtrasado, type PlanoAcao } from "@/lib/planos";
import { ehResponsavel } from "@/lib/planos-inter";
import {
  cn,
  formatarDataLongaBrasilia,
  formatarHoraBrasilia,
  saudacaoPorHorarioBrasilia,
} from "@/lib/utils";

export const Route = createFileRoute("/painel")({
  head: () => ({
    meta: [{ title: "Painel | Gestão da Qualidade" }],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  component: Painel,
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function contarPorCampo(planos: PlanoAcao[], campo: "status" | "origem" | "setor" | "prioridade") {
  const mapa: Record<string, number> = {};
  for (const p of planos) {
    const valor = String(p[campo]);
    mapa[valor] = (mapa[valor] || 0) + 1;
  }
  return Object.entries(mapa)
    .map(([nome, total]) => ({ nome, total }))
    .sort((a, b) => b.total - a.total);
}

const STATUS_LABELS: Record<string, string> = {
  aberta: "Aberto",
  em_andamento: "Em andamento",
  impedida: "Impedimento",
  concluida: "Concluída",
  atrasada: "Atrasada",
  cancelado: "Desconsiderado",
};

const STATUS_COLORS: Record<string, string> = {
  aberta: "#4F46E5",
  em_andamento: "#F59E0B",
  impedida: "#F97316",
  concluida: "#059669",
  atrasada: "#E11D48",
  cancelado: "#94A3B8",
};

/** Status que ainda contam como "em aberto" no painel (inclui a sugestão do líder). */
const STATUS_PENDENTES = new Set(["nao_iniciado", "aberta", "em_andamento"]);

/** Chave do painel: atraso vem do prazo; a sugestão do líder conta como Aberto. */
function chaveStatusPainel(p: PlanoAcao): string {
  if (planoAtrasado(p)) return "atrasada";
  return p.status === "nao_iniciado" ? "aberta" : p.status;
}

const ORIGEM_COLORS = [
  "#4F46E5",
  "#0EA5E9",
  "#059669",
  "#F59E0B",
  "#E11D48",
  "#8B5CF6",
  "#EC4899",
  "#14B8A6",
  "#64748B",
];

const SETOR_COLORS = [
  "#4F46E5",
  "#059669",
  "#E11D48",
  "#F59E0B",
  "#8B5CF6",
  "#0EA5E9",
  "#EC4899",
  "#14B8A6",
  "#64748B",
  "#D946EF",
];

// ---------------------------------------------------------------------------
// Componentes auxiliares
// ---------------------------------------------------------------------------

interface ItemVencimento {
  chave: string;
  tipo: "pop" | "politica" | "acao";
  id: string;
  codigo: string;
  titulo: string;
  /** Dias até vencer (negativo = já vencido). */
  diasRestantes: number;
  dataExibicao: string;
}

const ROTULO_VENCIMENTO: Record<ItemVencimento["tipo"], string> = {
  pop: "POP",
  politica: "Política",
  acao: "Ação",
};

const COR_VENCIMENTO: Record<ItemVencimento["tipo"], string> = {
  pop: "bg-[#4F46E5] text-white",
  politica: "bg-[#047857] text-white",
  acao: "bg-[#C2410C] text-white",
};

interface SummaryCardProps {
  label: string;
  value: string;
  valueClass: string;
  accent: string;
  footer: ReactNode;
}

function SummaryCard({ label, value, valueClass, accent, footer }: SummaryCardProps) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-[#D9E0EA] bg-white p-4">
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: accent }} />
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
        {label}
      </p>
      <p className={cn("mt-3 text-[30px] font-semibold leading-none", valueClass)}>{value}</p>
      <p className="mt-2 text-[13px] text-[#64748B]">{footer}</p>
    </div>
  );
}

interface ChartCardProps {
  title: string;
  className?: string;
  children: ReactNode;
}

function ChartCard({ title, className, children }: ChartCardProps) {
  return (
    <div className={cn("flex flex-col rounded-xl border border-[#D9E0EA] bg-white", className)}>
      <p className="px-5 pt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
        {title}
      </p>
      <div className="relative min-h-[220px] flex-1 px-5 pb-5 pt-4">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Gráficos
// ---------------------------------------------------------------------------

/** Grupo escolhido em um gráfico: ações que aparecem ao clicar em uma barra ou fatia. */
interface FiltroGrafico {
  titulo: string;
  planos: PlanoAcao[];
}

function GraficoStatus({
  planos,
  onSelecionar,
}: {
  planos: PlanoAcao[];
  onSelecionar: (filtro: FiltroGrafico) => void;
}) {
  // Uma ação com prazo vencido (e não encerrada) conta como "Atrasada", igual ao
  // cartão "Em atraso" e ao filtro de atraso da lista de Planos de Ação.
  const mapaStatus: Record<string, number> = {};
  for (const p of planos) {
    const chave = chaveStatusPainel(p);
    mapaStatus[chave] = (mapaStatus[chave] || 0) + 1;
  }
  const dados = Object.entries(mapaStatus)
    .map(([chave, total]) => ({ chave, total }))
    .sort((a, b) => b.total - a.total)
    .filter((d) => d.chave in STATUS_LABELS)
    .map((d) => ({
      ...d,
      nome: STATUS_LABELS[d.chave] ?? d.chave,
      cor: STATUS_COLORS[d.chave] ?? "#64748B",
    }));

  function selecionarStatus(entrada: { payload?: { chave?: string; nome?: string } }) {
    const chave = entrada.payload?.chave;
    if (!chave) return;
    const lista = planos.filter((p) => chaveStatusPainel(p) === chave);
    onSelecionar({ titulo: `Status: ${entrada.payload?.nome ?? chave}`, planos: lista });
  }

  if (dados.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-sm text-[#64748B]">Nenhum plano de ação.</p>
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={220} className="cursor-pointer">
      <PieChart>
        <Pie
          data={dados}
          cx="50%"
          cy="50%"
          innerRadius={50}
          outerRadius={80}
          paddingAngle={3}
          dataKey="total"
          nameKey="nome"
          stroke="none"
          onClick={selecionarStatus}
        >
          {dados.map((d, i) => (
            <Cell key={i} fill={d.cor} />
          ))}
          <Label
            position="center"
            content={({ viewBox }) => {
              const { cx, cy } = (viewBox ?? {}) as { cx?: number; cy?: number };
              return (
                <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central">
                  <tspan x={cx} dy={-6} className="fill-[#1F2937] text-[18px] font-bold">
                    {planos.length}
                  </tspan>
                  <tspan x={cx} dy={18} className="fill-[#94A3B8] text-[10px]">
                    Total
                  </tspan>
                </text>
              );
            }}
          />
        </Pie>
        <Tooltip
          contentStyle={{
            borderRadius: "8px",
            border: "1px solid #E9EEF5",
            fontSize: "12px",
          }}
          formatter={(value: number) => [`${value} ação(ões)`]}
        />
        <Legend
          iconType="circle"
          iconSize={8}
          wrapperStyle={{ fontSize: "11px", color: "#64748B" }}
          formatter={(value: string) => <span className="text-[11px] text-[#64748B]">{value}</span>}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

function GraficoOrigem({
  planos,
  onSelecionar,
}: {
  planos: PlanoAcao[];
  onSelecionar: (filtro: FiltroGrafico) => void;
}) {
  const dados = contarPorCampo(planos, "origem");

  if (dados.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-sm text-[#64748B]">Nenhum plano de ação.</p>
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart
        data={dados}
        layout="vertical"
        margin={{ left: 10, right: 20, top: 5, bottom: 5 }}
        className="cursor-pointer"
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11, fill: "#64748B" }} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="nome"
          width={160}
          tick={{ fontSize: 11, fill: "#64748B" }}
        />
        <Tooltip
          contentStyle={{
            borderRadius: "8px",
            border: "1px solid #E9EEF5",
            fontSize: "12px",
          }}
          formatter={(value: number) => [`${value} ação(ões)`]}
        />
        <Bar
          dataKey="total"
          radius={[0, 4, 4, 0]}
          maxBarSize={28}
          onClick={(entrada: { payload?: { nome?: string } }) => {
            const nome = entrada.payload?.nome;
            if (!nome) return;
            onSelecionar({
              titulo: `Origem: ${nome}`,
              planos: planos.filter((p) => p.origem === nome),
            });
          }}
        >
          {dados.map((_, i) => (
            <Cell key={i} fill={ORIGEM_COLORS[i % ORIGEM_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function GraficoSetor({
  planos,
  onSelecionar,
}: {
  planos: PlanoAcao[];
  onSelecionar: (filtro: FiltroGrafico) => void;
}) {
  const dados = contarPorCampo(planos, "setor");

  if (dados.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-sm text-[#64748B]">Nenhum plano de ação.</p>
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={360}>
      <BarChart data={dados} margin={{ left: -10, right: 10, top: 5, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" vertical={false} />
        <XAxis
          dataKey="nome"
          tick={{ fontSize: 10, fill: "#64748B" }}
          angle={-30}
          textAnchor="end"
          height={60}
          interval={0}
        />
        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} allowDecimals={false} />
        <Tooltip
          contentStyle={{
            borderRadius: "8px",
            border: "1px solid #E9EEF5",
            fontSize: "12px",
          }}
          formatter={(value: number) => [`${value} ação(ões)`]}
        />
        <Bar
          dataKey="total"
          radius={[4, 4, 0, 0]}
          maxBarSize={36}
          onClick={(entrada: { payload?: { nome?: string } }) => {
            const nome = entrada.payload?.nome;
            if (!nome) return;
            onSelecionar({
              titulo: `Setor: ${nome}`,
              planos: planos.filter((p) => p.setor === nome),
            });
          }}
        >
          {dados.map((_, i) => (
            <Cell key={i} fill={SETOR_COLORS[i % SETOR_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// ---------------------------------------------------------------------------
// Página principal
// ---------------------------------------------------------------------------

/* Detalhe do que foi clicado num gráfico: lista das ações do grupo. */
function DetalheGraficoDialog({
  filtro,
  onFechar,
  onAbrirPlano,
}: {
  filtro: FiltroGrafico | null;
  onFechar: () => void;
  /** Vai até a ação em Planos de Ação, já aberta. */
  onAbrirPlano: (id: string) => void;
}) {
  if (!filtro) return null;
  const ordenados = [...filtro.planos].sort((a, b) => (a.prazo ?? "").localeCompare(b.prazo ?? ""));
  return (
    <Sheet open={true} onOpenChange={(aberto) => !aberto && onFechar()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{filtro.titulo}</SheetTitle>
          <SheetDescription>
            {ordenados.length === 1
              ? "1 ação"
              : `${ordenados.length} ações`}{" "}
            neste grupo, por prazo.
          </SheetDescription>
        </SheetHeader>
        {ordenados.length === 0 ? (
          <p className="text-[13px] text-[#64748B]">Nenhuma ação.</p>
        ) : (
          <ul className="divide-y divide-[#E9EEF5]">
            {ordenados.map((p) => {
              const status = chaveStatusPainel(p);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onAbrirPlano(p.id)}
                    className="w-full rounded-md px-1 py-2.5 text-left transition hover:bg-[#F1F5F9]"
                  >
                    <p className="text-[13px] font-semibold text-[#1F2937]">
                      <span className="font-mono text-[11px] text-[#94A3B8]">{p.codigo || "—"}</span>{" "}
                      {p.titulo}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#64748B]">
                      {p.responsavelNome || "Sem responsável"} · {p.setor || "—"} · {p.origem || "—"} ·{" "}
                      {STATUS_LABELS[status] ?? status} · prazo {formatarPrazo(p.prazo)}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Painel() {
  const router = useRouter();
  const sessionFromCtx = usePanelSession();
  const [menuAberto, setMenuAberto] = useState(false);
  const [planos, setPlanos] = useState<PlanoAcao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [filtroGrafico, setFiltroGrafico] = useState<FiltroGrafico | null>(null);
  // Documentos (POPs e políticas) vencidos ou vencendo nos próximos 30 dias.
  const [documentosVencendo, setDocumentosVencendo] = useState<DocumentoVencimento[]>([]);
  const [carregandoVencimentos, setCarregandoVencimentos] = useState(true);
  // Horário de Brasília exibido no cabeçalho. Começa nulo e é preenchido no
  // cliente (o relógio é recalculado a cada segundo) para não divergir do HTML
  // gerado no servidor durante a hidratação.
  const [horaAtual, setHoraAtual] = useState<string | null>(null);
  // Saudação do cabeçalho conforme o horário real. Começa em "Bom dia" e é
  // recalculada no cliente (junto do relógio) para não divergir do HTML
  // gerado no servidor durante a hidratação.
  const [saudacao, setSaudacao] = useState("Bom dia");
  // Empresa (nome + filial) do cabeçalho. Fica nula enquanto não houver
  // nenhuma empresa cadastrada no banco — nesse caso nada é exibido.
  const [empresa, setEmpresa] = useState<Empresa | null>(null);

  // Resolve o perfil completo guardado na sessão do navegador (dados do Lovable Cloud).
  const perfil = getSession();
  const session = perfil ?? sessionFromCtx;
  const nomeUsuario = perfil?.nome ?? session?.nome ?? "Usuário";
  const cargoUsuario = perfil?.cargo ?? session?.cargo ?? "";
  const setorUsuario = perfil?.setor ?? session?.setor ?? "";
  const iniciais = nomeUsuario
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase())
    .join("");

  // Data e hora sempre no fuso de Brasília, para o cabeçalho não divergir
  // entre navegadores/servidores de fusos diferentes.
  const dataHoje = formatarDataLongaBrasilia();

  // Relógio do cabeçalho: atualiza o horário e a saudação de Brasília a cada segundo.
  useEffect(() => {
    const atualizarHora = () => {
      setHoraAtual(formatarHoraBrasilia());
      setSaudacao(saudacaoPorHorarioBrasilia());
    };
    atualizarHora();
    const intervalo = window.setInterval(atualizarHora, 1000);
    return () => window.clearInterval(intervalo);
  }, []);

  // Empresa (nome + filial) exibida no cabeçalho, direto do banco.
  useEffect(() => {
    let ativo = true;
    void carregarEmpresaPrincipal().then((registro) => {
      if (ativo) setEmpresa(registro);
    });
    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    async function carregar() {
      // Mesma origem de dados da lista de Planos de Ação (domínio PlanoAcao).
      const lista = await listarPlanos().catch(() => [] as PlanoAcao[]);
      setPlanos(lista);
      setCarregando(false);
    }
    void carregar();
  }, []);

  // Próximos vencimentos: POPs e políticas com data de validade nos próximos
  // 30 dias (inclui os já vencidos), ordenados do mais urgente ao menos.
  useEffect(() => {
    let ativo = true;
    async function carregarVencimentos() {
      try {
        const sessao = getSession();
        const [popsResp, politicasResp] = await Promise.all([
          carregarPopsAcessiveis(sessao).catch(() => ({ setores: [], pops: [] })),
          politicasDisponiveis()
            ? carregarPoliticasAcessiveis(sessao).catch(() => [])
            : Promise.resolve([]),
        ]);
        if (!ativo) return;
        setDocumentosVencendo(documentosVencidosOuProximos(popsResp.pops, politicasResp));
      } catch {
        if (ativo) setDocumentosVencendo([]);
      }
      if (ativo) setCarregandoVencimentos(false);
    }
    void carregarVencimentos();
    return () => {
      ativo = false;
    };
  }, []);

  // Indicadores do painel. Atraso considera tanto o status "Atrasada" quanto o
  // prazo vencido de uma ação ainda não concluída/cancelada.
  const totalAcoes = planos.length;
  const abertas = planos.filter((p) => STATUS_PENDENTES.has(p.status)).length;
  const atrasadas = planos.filter(planoAtrasado).length;
  const concluidas = planos.filter((p) => p.status === "concluida").length;
  // Canceladas saem da conta: nunca poderiam ser concluídas.
  const canceladas = planos.filter((p) => p.status === "cancelado").length;
  const acoesValidas = totalAcoes - canceladas;
  const taxaConclusao = acoesValidas > 0 ? Math.round((concluidas / acoesValidas) * 100) : 0;

  // "Minhas ações": as que sou responsável (mesma regra da aba "Minhas" da lista).
  const minhasAbertas = planos.filter(
    (p) => STATUS_PENDENTES.has(p.status) && ehResponsavel(p, perfil ?? session),
  );
  const minhasAtrasadas = minhasAbertas.filter(planoAtrasado).length;
  const minhasOrdenadas = [...minhasAbertas].sort((a, b) => {
    const da = diasParaPrazo(a.prazo);
    const db = diasParaPrazo(b.prazo);
    return (da ?? 9999) - (db ?? 9999);
  });

  const setoresUnicos = new Set(planos.map((p) => p.setor).filter(Boolean)).size;

  // Próximos vencimentos: documentos (POPs e políticas) e ações com prazo nos
  // próximos 30 dias, incluindo o que já venceu, do mais urgente ao menos.
  const vencimentos = useMemo<ItemVencimento[]>(() => {
    const docs: ItemVencimento[] = documentosVencendo.map((doc) => ({
      chave: `${doc.tipo}-${doc.id}`,
      tipo: doc.tipo,
      id: doc.id,
      codigo: doc.codigo,
      titulo: doc.titulo,
      diasRestantes: doc.diasRestantes,
      dataExibicao: doc.dataVencimentoExibicao,
    }));
    const acoes: ItemVencimento[] = [];
    for (const p of planos) {
      if (!STATUS_PENDENTES.has(p.status)) continue;
      const dias = diasParaPrazo(p.prazo);
      if (dias === null || dias > 30) continue;
      acoes.push({
        chave: `acao-${p.id}`,
        tipo: "acao",
        id: p.id,
        codigo: p.codigo || "Ação",
        titulo: p.titulo,
        diasRestantes: dias,
        dataExibicao: formatarPrazo(p.prazo),
      });
    }
    return [...docs, ...acoes].sort((a, b) => a.diasRestantes - b.diasRestantes);
  }, [documentosVencendo, planos]);

  // Agenda da página inicial: reuniões, eventos, prazos de ações e auditorias da pessoa.
  const emailSessao = session?.email ?? null;
  const [tiposAgenda, setTiposAgenda] = useState<TipoReuniao[]>([]);
  const [atasAgenda, setAtasAgenda] = useState<Ata[]>([]);
  const [agendados, setAgendados] = useState<AgendaEvento[]>([]);
  const [pessoasAgenda, setPessoasAgenda] = useState<UsuarioAtaRow[]>([]);
  const [auditorias, setAuditorias] = useState<Auditoria[]>([]);
  const [usuarioIdAgenda, setUsuarioIdAgenda] = useState<string | null>(null);
  const [carregandoAgenda, setCarregandoAgenda] = useState(true);
  const [ataInicial, setAtaInicial] = useState<{ tipoReuniaoId: string; dataReuniao: string } | null>(
    null,
  );
  const [ataNovaAberta, setAtaNovaAberta] = useState(false);
  const [ataVisualizada, setAtaVisualizada] = useState<Ata | null>(null);
  const podeGerenciarAgenda = podeGerenciarConteudo(session) || ehAdministrador(session);

  async function carregarAgenda() {
    try {
      const [tipos, atas, eventos] = await Promise.all([
        listarTiposReuniao(),
        listarAtas(),
        listarAgendaEventos(session),
      ]);
      setTiposAgenda(tipos);
      setAtasAgenda(atas);
      setAgendados(eventos);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar a agenda.");
    }
  }

  useEffect(() => {
    setCarregandoAgenda(true);
    Promise.all([
      carregarAgenda(),
      listarUsuariosDasAtas().then(setPessoasAgenda),
      listarAuditorias().then(setAuditorias),
      usuarioIdPorEmail(emailSessao).then(setUsuarioIdAgenda),
    ])
      .catch((e) => toast.error(e instanceof Error ? e.message : "Não foi possível carregar a agenda."))
      .finally(() => setCarregandoAgenda(false));
  }, [emailSessao]);

  const extrasPainel = useMemo(
    () => montarExtrasPainel(planos, auditorias, session, usuarioIdAgenda),
    [planos, auditorias, emailSessao, usuarioIdAgenda],
  );

  const tipoDaAtaVisualizada = ataVisualizada?.tipoReuniaoId
    ? (tiposAgenda.find((tipo) => tipo.id === ataVisualizada.tipoReuniaoId) ?? null)
    : null;

  function executarAcaoAgenda(acao: AcaoAgenda) {
    if (acao.tipo === "fazer-ata") {
      setAtaInicial({
        tipoReuniaoId: acao.tipoReuniao.id,
        dataReuniao: format(acao.data, "yyyy-MM-dd"),
      });
      setAtaNovaAberta(true);
      return;
    }
    if (acao.tipo === "plano") {
      void router.navigate({ to: "/planos-de-acao", search: { abrir: acao.planoId } });
      return;
    }
    void router.navigate({ to: "/auditorias" });
  }

  function handleLogout() {
    logout();
    router.navigate({ to: "/", replace: true });
  }

  return (
    <PanelShell wide>

      <main className="w-full pt-5">
        {/* Cabeçalho do dashboard */}
        <div className="mb-6">
          <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#64748B]">
            {setorUsuario} · {cargoUsuario}
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#1F2937] sm:text-[26px]">
            {saudacao}, {nomeUsuario.split(" ")[0]}.
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B]">
            Você é responsável por {minhasAbertas.length}{" "}
            {minhasAbertas.length === 1 ? "ação em aberto" : "ações em aberto"}. A organização tem{" "}
            {abertas} em aberto, em {setoresUnicos} {setoresUnicos === 1 ? "setor" : "setores"}.
          </p>
        </div>

        {/* Agenda: página inicial, com as reuniões, prazos e auditorias de cada pessoa */}
        <section className="mb-6">
          <AgendaAtas
            tipos={tiposAgenda}
            atas={atasAgenda}
            agendados={agendados}
            pessoas={pessoasAgenda}
            sessao={session}
            usuarioId={usuarioIdAgenda}
            podeGerenciar={podeGerenciarAgenda}
            carregando={carregandoAgenda}
            onVerAta={(ata) => setAtaVisualizada(ata)}
            onAlterado={() => void carregarAgenda()}
            extras={extrasPainel}
            podeFazerAta={podeGerenciarAgenda}
            onAcao={executarAcaoAgenda}
          />
        </section>

        {/* Cards de resumo */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label="Ações na organização"
            value={String(totalAcoes)}
            valueClass="text-[#1F2937]"
            accent="#1F2937"
            footer={
              <span>
                <span className="font-semibold text-[#1F2937]">{abertas}</span> em aberto
              </span>
            }
          />
          <SummaryCard
            label="Em atraso"
            value={String(atrasadas)}
            valueClass="text-[#E11D48]"
            accent="#E11D48"
            footer="prazo vencido"
          />
          <SummaryCard
            label="Concluídas"
            value={String(concluidas)}
            valueClass="text-[#059669]"
            accent="#059669"
            footer="no total"
          />
          <SummaryCard
            label="Taxa de conclusão"
            value={`${taxaConclusao}%`}
            valueClass="text-[#4F46E5]"
            accent="#4F46E5"
            footer="das ações não canceladas"
          />
        </section>

        {/* Seção de gráficos */}
        <section className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ChartCard title="Distribuição por status" className="lg:col-span-1">
            {carregando ? (
              <div className="flex h-full items-center justify-center">
                <p className="text-sm text-[#94A3B8]">Carregando…</p>
              </div>
            ) : (
              <GraficoStatus planos={planos} onSelecionar={setFiltroGrafico} />
            )}
          </ChartCard>

          <ChartCard title="Origem das ações" className="lg:col-span-2">
            {carregando ? (
              <div className="flex h-full items-center justify-center">
                <p className="text-sm text-[#94A3B8]">Carregando…</p>
              </div>
            ) : (
              <GraficoOrigem planos={planos} onSelecionar={setFiltroGrafico} />
            )}
          </ChartCard>
        </section>
        <DetalheGraficoDialog
          filtro={filtroGrafico}
          onFechar={() => setFiltroGrafico(null)}
          onAbrirPlano={(id) => {
            setFiltroGrafico(null);
            void router.navigate({ to: "/planos-de-acao", search: { abrir: id } });
          }}
        />
        {/* Minhas ações: as que sou responsável. */}
        <section className="mt-5">
          <div className="flex flex-col rounded-xl border border-[#D9E0EA] bg-white">
            <div className="flex items-center justify-between px-5 pt-5">
              <div>
                <h3 className="text-[14px] font-semibold text-[#1F2937]">Minhas ações</h3>
                <p className="mt-0.5 text-[12px] text-[#64748B]">
                  {minhasAbertas.length} em aberto
                  {minhasAtrasadas > 0 ? ` · ${minhasAtrasadas} em atraso` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void router.navigate({ to: "/planos-de-acao", search: { abrir: undefined } })
                }
                className="text-[13px] font-medium text-[#64748B] transition hover:text-[#1F2937]"
              >
                ver todas →
              </button>
            </div>
            <div className="mt-4 h-px w-full bg-[#E9EEF5]" />
            {carregando ? (
              <div className="flex items-center justify-center px-5 py-10">
                <p className="text-sm text-[#94A3B8]">Carregando…</p>
              </div>
            ) : minhasOrdenadas.length === 0 ? (
              <div className="flex items-center justify-center px-5 py-10">
                <p className="text-sm text-[#64748B]">Nenhuma ação atribuída a você.</p>
              </div>
            ) : (
              <ul className="divide-y divide-[#E9EEF5]">
                {minhasOrdenadas.slice(0, 5).map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() =>
                        void router.navigate({
                          to: "/planos-de-acao",
                          search: { abrir: p.id },
                        })
                      }
                      className="flex w-full flex-wrap items-center gap-3 px-5 py-3 text-left transition hover:bg-[#F8FAFC]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-[#1F2937]">
                          {p.codigo ? `${p.codigo} · ` : ""}
                          {p.titulo}
                        </span>
                        <span className="block truncate text-[12px] text-[#64748B]">
                          {p.setor}
                          {p.responsavelNome ? ` · ${p.responsavelNome}` : ""}
                        </span>
                      </span>
                      <StatusBadge status={p.status} />
                      <PrazoBadge plano={p} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Seção inferior */}
        <section className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="flex flex-col rounded-xl border border-[#D9E0EA] bg-white lg:col-span-2">
            <div className="flex items-center justify-between px-5 pt-5">
              <h3 className="text-[14px] font-semibold text-[#1F2937]">Próximos vencimentos</h3>
            </div>
            <div className="mt-4 h-px w-full bg-[#E9EEF5]" />
            {carregandoVencimentos || carregando ? (
              <div className="flex flex-1 items-center justify-center px-5 py-16">
                <p className="text-sm text-[#94A3B8]">Carregando…</p>
              </div>
            ) : vencimentos.length === 0 ? (
              <div className="flex flex-1 items-center justify-center px-5 py-16">
                <p className="text-sm text-[#64748B]">Nada vencendo nos próximos 30 dias.</p>
              </div>
            ) : (
              <ul className="max-h-[360px] divide-y divide-[#E9EEF5] overflow-y-auto">
                {vencimentos.map((doc) => {
                  const vencido = doc.diasRestantes < 0;
                  const venceHoje = doc.diasRestantes === 0;
                  return (
                    <li key={doc.chave}>
                      <button
                        type="button"
                        onClick={() => {
                          if (doc.tipo === "pop") {
                            void router.navigate({ to: "/pops", search: { abrir: doc.id } });
                          } else if (doc.tipo === "acao") {
                            void router.navigate({
                              to: "/planos-de-acao",
                              search: { abrir: doc.id },
                            });
                          } else {
                            void router.navigate({ to: "/politicas", search: { abrir: doc.id } });
                          }
                        }}
                        className="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-[#F8FAFC]"
                      >
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                            COR_VENCIMENTO[doc.tipo],
                          )}
                        >
                          {ROTULO_VENCIMENTO[doc.tipo]}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-[#1F2937]">
                            {doc.codigo}
                          </span>
                          <span className="block truncate text-[12px] text-[#64748B]">
                            {doc.titulo}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span
                            className={cn(
                              "block text-[12px] font-semibold",
                              vencido || venceHoje ? "text-[#DC2626]" : "text-[#B45309]",
                            )}
                          >
                            {vencido
                              ? `Vencido há ${Math.abs(doc.diasRestantes)} d`
                              : venceHoje
                                ? "Vence hoje"
                                : `Vence em ${doc.diasRestantes} d`}
                          </span>
                          <span className="block text-[11px] text-[#94A3B8]">
                            {doc.dataExibicao}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <ChartCard title="Ações por setor" className="lg:col-span-1">
            {carregando ? (
              <div className="flex h-full items-center justify-center">
                <p className="text-sm text-[#94A3B8]">Carregando…</p>
              </div>
            ) : (
              <GraficoSetor planos={planos} onSelecionar={setFiltroGrafico} />
            )}
          </ChartCard>
        </section>
      </main>
      <AtaDialog
        aberto={ataNovaAberta}
        ata={null}
        tipos={tiposAgenda}
        podeCriarSimples={podeGerenciarAgenda}
        inicial={ataInicial}
        onFechar={() => setAtaNovaAberta(false)}
        onSalvo={() => {
          setAtaNovaAberta(false);
          void carregarAgenda();
        }}
      />

      <AtaLeituraDialog
        aberto={ataVisualizada !== null}
        ata={ataVisualizada}
        tipo={tipoDaAtaVisualizada}
        usuarioId={usuarioIdAgenda}
        sessao={session}
        onAlterada={() => void carregarAgenda()}
        onFechar={() => setAtaVisualizada(null)}
      />
    </PanelShell>
  );
}
