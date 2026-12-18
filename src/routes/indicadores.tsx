import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarDays,
  Download,
  RefreshCw,
  Library,
  Network,
  Plus,
  Trash2,
  TrainFront,
  Upload,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type CSSProperties, type ReactNode } from "react";
import { Line, LineChart, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { ptBR } from "date-fns/locale";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { type DateRange } from "react-day-picker";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PanelShell, usePanelSession } from "@/components/panel-shell";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmarDialog } from "@/components/confirmar-dialog";
import { DetalheIndicadorDrawer } from "@/components/indicador-detalhe-drawer";
import { Pill, SeloAtraso, StatusApuracaoBadge, VariacaoIndicador } from "@/components/indicador-badges";
import {
  BibliotecaModelosDialog,
  FormularioIndicadorDialog,
  LancarApuracaoDialog,
  ORIGEM_INDICADOR,
  PlanoObrigatorioDialog,
} from "@/components/indicadores-dialogs";
import { useAsync } from "@/hooks/use-async";
import { useCatalogoOrganizacional } from "@/hooks/use-catalogo";
import {
  apuracaoAtrasada,
  apuracaoDoMes,
  calcularVariacao,
  DIA_LIMITE_APURACAO,
  formatarValor,
  mesAnterior,
  mesAnteriorRef,
  mesesDoPeriodo,
  mesReferenciaAtual,
  mesReferenciaDe,
  MODOS_PERIODO,
  escopoDosIndicadores,
  setoresDeMembroIndicadores,
  normalizarIntervalo,
  setorEhDaUnidade,
  podeGerenciarIndicadores,
  podeLancarApuracao,
  rotuloMes,
  rotuloMesLongo,
  rotuloPeriodo,
  ultimaApuracao,
  ultimosMeses,
  type Apuracao,
  type FiltroPeriodo,
  type Indicador,
} from "@/lib/indicadores";
import { getSession } from "@/lib/auth";
import { listarApuracoes, listarIndicadores } from "@/lib/indicadores-base";
import { definirArquivamento, fecharApuracao } from "@/lib/indicadores-crud";
import { listarOcorrencias, listarTipos } from "@/lib/ocorrencias-base";
import {
  CATEGORIA_MULTA_LABELS,
  PROCEDENCIA_LABELS,
  SETOR_RESPONSAVEL_OCORRENCIAS,
  categoriasDaParte,
  itensJulgamentoDe,
  ocorrenciaAtrasada,
  procedenciaEfetiva,
  prefixoNumeroTipo,
  setoresEnvolvidosDe,
  type Ocorrencia,
} from "@/lib/ocorrencias";
import { listarPlanos } from "@/lib/planos-base";
import { NIVEL_LIDER_SETOR, normalizarSetor } from "@/lib/niveis-acesso";
import { setoresLiderados } from "@/lib/permissoes";
import type { PlanoAcao } from "@/lib/planos";
import {
  agruparMetricas,
  calcularMetricas,
  carregarTarefas,
  carregarTarefasPorMes,
  gravarTarefasFiltradasNoCacheLocal,
  tarefasFiltradasDoCacheLocal,
  type FiltroTarefas,
  tarefasDoCacheLocal,
  tarefasDoMes,
  importarTarefas,
  lerPlanilhaAtrasadas,
  lerPlanilhaTarefas,
  pct,
  tarefasDoIndicador,
  tarefasEmCache,
  unificarSetor,
  zerarTarefas,
  type ChaveIndicador,
  type MetricasTarefas,
  type ResultadoImportacao,
  type TarefaGestta,
} from "@/lib/tarefas-gestta";
import {
  atendimentosDoColaborador,
  atendimentosDoColaboradoresDoMes,
  colaboradorCorresponde,
  atendimentosDoMes,
  carregarAtendimentos,
  carregarAtendimentosColaborador,
  importarAtendimentos,
  importarAtendimentosColaborador,
  lerPlanilhaAtendimentos,
  mesDoNomeDoArquivo,
  type AtendimentoColaborador,
  type AtendimentoDepartamento,
} from "@/lib/atendimentos";
import { carregarCelulas, type Celula } from "@/lib/celulas";
import { carregarSetoresECargos } from "@/lib/organizacao";
import { imprimirRelatorioIndicadores } from "@/lib/indicadores-pdf";

export const Route = createFileRoute("/indicadores")({
  head: () => ({
    meta: [{ title: "Indicadores | Gestão da Qualidade" }],
  }),
  component: Indicadores,
});

type SecaoIndicadores = "por-setor" | "por-colaborador" | "por-celula" | "importar" | "resumo-geral";

const SECOES_INDICADORES: { valor: SecaoIndicadores; rotulo: string; icone: typeof Building2 }[] = [
  { valor: "por-setor", rotulo: "Por Setor", icone: Building2 },
  { valor: "por-colaborador", rotulo: "Por Colaborador", icone: Users },
  { valor: "por-celula", rotulo: "Por Célula", icone: Network },
  { valor: "importar", rotulo: "Importar", icone: Upload },
  { valor: "resumo-geral", rotulo: "Resumo Geral", icone: BarChart3 },
];

function cardsDeTarefas(m: MetricasTarefas, orientacoes = 0): {
  chave: ChaveIndicador;
  label: string;
  valor: string;
  cor: string;
  rodape: string;
}[] {
  const p = (n: number) => pct(n, m.total);
  return [
    { chave: "total", label: "Total de tarefas", valor: String(m.total), cor: "#1F2937", rodape: orientacoes > 0 ? `competência no mês + ${orientacoes} orientações = ${m.total + orientacoes}` : "competência no mês" },
    { chave: "noPrazo", label: "% concluídas no prazo", valor: p(m.noPrazo), cor: "#059669", rodape: `${m.noPrazo} tarefas` },
    { chave: "foraDoPrazo", label: "% concluídas fora do prazo", valor: p(m.foraDoPrazo), cor: "#D97706", rodape: `${m.foraDoPrazo} tarefas` },
    { chave: "impedimento", label: "% em impedimento", valor: p(m.impedimento), cor: "#D97706", rodape: `${m.impedimento} tarefas` },
    { chave: "abertasEmAtraso", label: "% abertas em atraso", valor: p(m.abertasEmAtraso), cor: "#E11D48", rodape: `${m.abertasEmAtraso} tarefas` },
    {
      chave: "concluidasNoMes",
      label: "Concluídas no mês (todas competências)",
      valor: String(m.concluidasNoMes),
      cor: "#1F2937",
      rodape: "data de conclusão no mês",
    },
    {
      chave: "acumuladasAnteriores",
      label: "Tarefas Acumuladas",
      valor: String(m.acumuladasAnteriores),
      cor: "#1F2937",
      rodape: "atrasadas da competência do mês",
    },
  ];
}

function CardsTarefas({
  metricas,
  tarefas,
  mes,
  orientacoes,
  children,
}: {
  metricas: MetricasTarefas;
  tarefas: TarefaGestta[];
  mes: string;
  orientacoes: number;
  /** Cards extras (Multas, RC e NC no Por Setor) que entram na mesma grade. */
  children?: ReactNode;
}) {
  const [aberto, setAberto] = useState<{ chave: ChaveIndicador; label: string } | null>(null);
  return (
    <>
      <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {cardsDeTarefas(metricas, orientacoes).map((c) => (
          <button
            key={c.label}
            type="button"
            onClick={() => setAberto({ chave: c.chave, label: c.label })}
            className="block cursor-pointer rounded-xl text-left transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <SummaryCard
              label={c.label}
              value={c.valor}
              valueClass={`mt-3 text-[30px] font-semibold leading-none ${
                c.cor === "#1F2937" ? "text-[#1F2937] dark:text-white" : ""
              }`}
              accent={c.cor}
              footer={c.rodape}
              style={c.cor === "#1F2937" ? undefined : { color: c.cor }}
            />
          </button>
        ))}
        {children}
      </section>
      <DetalheTarefasSheet
        aberto={aberto}
        tarefas={tarefas}
        mes={mes}
        onFechar={() => setAberto(null)}
      />
    </>
  );
}

const LIMITE_LINHAS = 100;

/** Mesmas colunas, na mesma ordem, da planilha exportada do Gestta. */
const COLUNAS_PLANILHA: { titulo: string; valor: (t: TarefaGestta) => string }[] = [
  { titulo: "Id", valor: (t) => t.id },
  { titulo: "Nome", valor: (t) => t.nome },
  { titulo: "Tipo", valor: (t) => t.tipo },
  { titulo: "Status", valor: (t) => t.status },
  { titulo: "Cliente", valor: (t) => t.cliente },
  { titulo: "CNPJ/CPF", valor: (t) => t.cnpjCpf },
  { titulo: "Departamento", valor: (t) => t.departamento },
  { titulo: "Responsável", valor: (t) => t.responsavel },
  { titulo: "Vencimento", valor: (t) => formatarData(t.vencimento) },
  { titulo: "Data Legal", valor: (t) => formatarData(t.dataLegal) },
  { titulo: "Competência", valor: (t) => t.competencia },
  { titulo: "Data de Conclusão", valor: (t) => formatarData(t.dataConclusao) },
  { titulo: "Feito atrasado", valor: (t) => t.feitoAtrasado },
  { titulo: "Feito com multa", valor: (t) => t.feitoComMulta },
  { titulo: "Baixado", valor: (t) => t.baixado },
];

function formatarData(iso: string | null) {
  if (!iso) return "—";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

/** Uma linha do detalhe de atendimentos: colaborador ou departamento, conforme a visão. */
interface LinhaDetalheAtendimento {
  chave: string;
  rotulo: string;
  total: number;
}

function DetalheAtendimentosSheet({
  aberto,
  linhas,
  coluna,
  mes,
  onFechar,
}: {
  aberto: boolean;
  linhas: LinhaDetalheAtendimento[];
  coluna: "Colaborador" | "Departamento";
  mes: string;
  onFechar: () => void;
}) {
  const total = linhas.reduce((soma, l) => soma + l.total, 0);
  return (
    <Sheet open={aberto} onOpenChange={(o) => (o ? undefined : onFechar())}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Atendimentos Realizados</SheetTitle>
          <SheetDescription>
            {total} atendimento(s) em {mes.split("-").reverse().join("/")}
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4 min-h-0 flex-1 overflow-auto rounded-md border border-[#CBD5E1]">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-[#E2E8F0] text-[#1F2937] dark:bg-[#1E293B] dark:text-white">
              <tr>
                <th className="border border-[#CBD5E1] px-3 py-2 text-left font-semibold">{coluna}</th>
                <th className="border border-[#CBD5E1] px-3 py-2 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.chave} className="odd:bg-transparent even:bg-[#94A3B8]/10">
                  <td className="border border-[#CBD5E1]/60 px-3 py-1.5">{l.rotulo}</td>
                  <td className="border border-[#CBD5E1]/60 px-3 py-1.5 text-right">{l.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {linhas.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#64748B]">Nenhum atendimento importado neste mês.</p>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function DetalheTarefasSheet({
  aberto,
  tarefas,
  mes,
  onFechar,
}: {
  aberto: { chave: ChaveIndicador; label: string } | null;
  tarefas: TarefaGestta[];
  mes: string;
  onFechar: () => void;
}) {
  const [busca, setBusca] = useState("");
  const [limite, setLimite] = useState(LIMITE_LINHAS);
  const chave = aberto?.chave;
  useEffect(() => {
    setBusca("");
    setLimite(LIMITE_LINHAS);
  }, [chave]);

  const lista = useMemo(
    () => (chave ? tarefasDoIndicador(tarefas, mes, chave) : []),
    [tarefas, mes, chave],
  );
  const filtrada = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return lista;
    return lista.filter((t) =>
      `${t.nome} ${t.cliente} ${t.responsavel} ${t.departamento}`.toLowerCase().includes(q),
    );
  }, [lista, busca]);

  return (
    <Sheet open={aberto !== null} onOpenChange={(o) => (o ? undefined : onFechar())}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 sm:max-w-[min(95vw,1200px)]">
        <SheetHeader>
          <SheetTitle>{aberto?.label}</SheetTitle>
          <SheetDescription>
            {lista.length} tarefa(s) em {mes.split("-").reverse().join("/")}
          </SheetDescription>
        </SheetHeader>
        <Input
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            setLimite(LIMITE_LINHAS);
          }}
          placeholder="Buscar por tarefa, cliente, setor ou colaborador"
          className="mt-4"
        />
        <div className="mt-4 min-h-0 flex-1 overflow-auto rounded-md border border-[#CBD5E1]">
          <table className="w-max min-w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-[#E2E8F0] text-[#1F2937] dark:bg-[#1E293B] dark:text-white">
              <tr>
                {COLUNAS_PLANILHA.map((c) => (
                  <th
                    key={c.titulo}
                    className="whitespace-nowrap border border-[#CBD5E1] px-2 py-1.5 text-left font-semibold"
                  >
                    {c.titulo}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtrada.slice(0, limite).map((t) => (
                <tr key={t.id} className="odd:bg-transparent even:bg-[#94A3B8]/10">
                  {COLUNAS_PLANILHA.map((c) => (
                    <td key={c.titulo} className="whitespace-nowrap border border-[#CBD5E1]/60 px-2 py-1">
                      {c.valor(t)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {filtrada.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#64748B]">Nenhuma tarefa encontrada.</p>
          ) : null}
          {filtrada.length > limite ? (
            <div className="p-3">
              <Button variant="outline" className="w-full" onClick={() => setLimite((l) => l + LIMITE_LINHAS)}>
                Mostrar mais ({filtrada.length - limite} restantes)
              </Button>
            </div>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function TabelaMetricas({
  titulo,
  grupos,
  ocultarVazio = false,
}: {
  titulo: string;
  grupos: { nome: string; metricas: MetricasTarefas }[];
  /** Colaborador não vê o aviso de "nenhuma tarefa importada". */
  ocultarVazio?: boolean;
}) {
  if (grupos.length === 0 && ocultarVazio) return null;
  if (grupos.length === 0) {
    return (
      <p className="mt-6 rounded-xl border border-[#D9E0EA] bg-white px-6 py-10 text-center text-sm text-[#64748B]">
        Nenhuma tarefa importada para esta competência. Use a aba Importar.
      </p>
    );
  }
  const cab = ["Total", "% concl.", "% no prazo", "% fora", "% imped.", "% atraso", "Concl. no mês", "Acum. ant."];
  return (
    <div className="mt-6 overflow-x-auto rounded-xl border border-[#D9E0EA] bg-white">
      <table className="w-full text-sm">
        <thead className="bg-[#F8FAFC] text-left text-[11px] uppercase tracking-wider text-[#64748B]">
          <tr>
            <th className="px-3 py-2">{titulo}</th>
            {cab.map((c) => (
              <th key={c} className="px-3 py-2 text-right">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grupos.map(({ nome, metricas: m }) => (
            <tr key={nome} className="border-t border-[#E2E8F0]">
              <td className="px-3 py-2 font-medium text-[#1F2937]">{nome}</td>
              {[
                String(m.total),
                pct(m.concluidas, m.total),
                pct(m.noPrazo, m.total),
                pct(m.foraDoPrazo, m.total),
                pct(m.impedimento, m.total),
                pct(m.abertasEmAtraso, m.total),
                String(m.concluidasNoMes),
                String(m.acumuladasAnteriores),
              ].map((v, i) => (
                <td key={i} className="px-3 py-2 text-right tabular-nums text-[#475569]">{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface SummaryCardProps {
  label: string;
  value: string;
  valueClass: string;
  accent: string;
  footer: string;
  style?: CSSProperties;
}

/**
 * Setor do cadastro × setor do Gestta: o nome tem que ser o mesmo (sem maiúsculas e acentos).
 * Não há mais correspondência por prefixo: "Comercial" (setor próprio) não pode casar com
 * "Comercial - Maracás" nem com "Comercial - Jaguaquara".
 */
function setorDoCadastroCorresponde(setorCadastro: string | undefined, setorGestta: string): boolean {
  const cadastro = normalizarSetor(setorCadastro ? unificarSetor(setorCadastro) : "");
  const gestta = normalizarSetor(unificarSetor(setorGestta));
  return cadastro !== "" && gestta === cadastro;
}

/** Pessoa conta nos indicadores do setor principal e de todos os setores adicionais (salvo exceções). */
function colaboradorEstaNoSetor(
  colaborador: { email?: string; setor?: string; setoresAdicionais?: string[]; status?: string },
  setorGestta: string,
): boolean {
  return setoresDeMembroIndicadores(colaborador).some((setor) =>
    setorDoCadastroCorresponde(setor, setorGestta),
  );
}

/**
 * Timeout do banco (consulta longa demais): não mostra o aviso técnico na tela.
 * Os demais erros continuam aparecendo como antes.
 */
/** Meses da carga por mês: só 2026 (jan a dez), na ordem cronológica. */
const MESES_DA_CARGA = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`);

type ProgressoTarefas = {
  carregadas: number;
  total?: number | null;
  mes?: string;
  feitos?: number;
  meses?: number;
  doCache?: boolean;
};

/** Fração (0 a 1) já baixada: por mês quando o filtro baixa mês a mês; senão pelo total. */
function fracaoDoProgresso(p: ProgressoTarefas): number {
  if (p.meses) return Math.min(1, (p.feitos ?? 0) / p.meses);
  if (p.total) return Math.min(1, p.carregadas / p.total);
  return 0;
}

function avisarErro(erro: unknown, mensagemPadrao: string) {
  if (erro instanceof Error && /statement timeout|canceling statement/i.test(erro.message)) {
    console.warn("[Indicadores] consulta demorou demais:", erro.message);
    return;
  }
  toast.error(erro instanceof Error ? erro.message : mensagemPadrao);
}

/**
 * Multas (MT), Reclamações (RC) e NCs de um setor, todas as competências: abertas e fechadas.
 * Um registro conta para cada setor envolvido nele (quem abriu, como a Qualidade, não conta).
 * Só quando não há setor envolvido é que vale o setor que abriu. "todos" = sem filtro de setor.
 */
/** Ocorrências de um tipo (MT, RC ou NC) de um setor; "todos" = todos os setores. */
function ocorrenciasDoSetorETipo(lista: Ocorrencia[], setor: string, sigla: string): Ocorrencia[] {
  const alvo = setor === "todos" ? null : normalizarSetor(unificarSetor(setor));
  return lista.filter(
    (o) =>
      prefixoNumeroTipo({ nome: o.tipoNome }) === sigla &&
      (alvo === null ||
        (setoresEnvolvidosDe(o).length > 0 ? setoresEnvolvidosDe(o) : [o.abertaPorSetor]).some(
          (s) => !!s && normalizarSetor(unificarSetor(s)) === alvo,
        )),
  );
}

const JULGADAS = new Set<string>(["procedente", "parcialmente_procedente", "nao_procedente"]);

function rotuloProcedencia(o: Ocorrencia): string {
  const p = procedenciaEfetiva(o);
  if (p === "procedente") return "Procedente";
  if (p === "parcialmente_procedente") return "Parcialmente procedente";
  if (p === "nao_procedente") return "Não procedente";
  return "Sem julgamento";
}

function contarOcorrenciasDoSetor(lista: Ocorrencia[], setor: string) {
  const contar = (sigla: string) => {
    const doTipo = ocorrenciasDoSetorETipo(lista, setor, sigla);
    return {
      abertas: doTipo.filter((o) => o.status !== "encerrada").length,
      fechadas: doTipo.filter((o) => o.status === "encerrada").length,
    };
  };
  return { multas: contar("MT"), reclamacoes: contar("RC"), nc: contar("NC") };
}

/** Lista de ocorrências com número, título e o julgamento de cada parte (Resumo Geral). */
function ListaOcorrenciasDestaque({
  titulo,
  cor,
  itens,
  responsavelSetor,
}: {
  titulo: string;
  cor: string;
  itens: Ocorrencia[];
  responsavelSetor: string;
}) {
  return (
    <div className="rounded-xl border border-[#D9E0EA] bg-white p-4">
      <p className="text-xs font-semibold" style={{ color: cor }}>
        {titulo} ({itens.length})
      </p>
      <ul className="mt-2 max-h-72 space-y-2 overflow-auto text-sm text-[#1F2937] dark:text-white">
        {itens.map((o) => (
          <li key={o.id} className="flex flex-col">
            <span>
              <span className="font-mono text-xs text-[#64748B]">{o.numero}</span> · {o.titulo}
            </span>
            <span className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
              Principal envolvido: {principalEnvolvido(o)} · Responsável pelo setor: {responsavelSetor}
            </span>
            <span className="text-xs text-[#64748B]">{textoJulgamento(o)}</span>
          </li>
        ))}
        {itens.length === 0 ? <li className="text-[#64748B]">Nenhuma.</li> : null}
      </ul>
    </div>
  );
}

/** Meta de atingimento de "% concluídas no prazo" usada no Resumo Geral. */
const META_RESUMO = 97;
const MESES_CURTOS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

/** Desloca um mês "AAAA-MM" em N meses. */
function mesDeslocado(mes: string, n: number): string {
  const [ano = "2026", mm = "1"] = mes.split("-");
  const d = new Date(Number(ano), Number(mm) - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function rotuloMesCurto(mes: string): string {
  const [ano = "", mm = "1"] = mes.split("-");
  return `${MESES_CURTOS[Number(mm) - 1] ?? ""}/${ano}`;
}

function percentual(parte: number, total: number): number {
  return total > 0 ? (parte / total) * 100 : 0;
}

/** Uma casa decimal, para comparar e exibir (evita "variação" de 0,0 por arredondamento). */
function umaCasa(v: number): number {
  return Math.round(v * 10) / 10;
}

function formatarPercentual(v: number): string {
  return `${v.toFixed(1).replace(".", ",")}%`;
}

function formatarPontos(v: number): string {
  return `${v.toFixed(1).replace(".", ",")} p.p.`;
}

/** "Mês anterior: X · ▲ Aumentou +Y" ou "▼ Diminuiu −Y"; "Sem variação" quando igual. */
function textoEvolucao(
  atual: number,
  anterior: number,
  formatarValor: (n: number) => string,
  formatarDiferenca: (n: number) => string,
): string {
  const diff = umaCasa(atual - anterior);
  const base = `Mês anterior: ${formatarValor(anterior)}`;
  if (diff === 0) return `${base} · Sem variação`;
  return diff > 0
    ? `${base} · ▲ Aumentou +${formatarDiferenca(diff)}`
    : `${base} · ▼ Diminuiu −${formatarDiferenca(Math.abs(diff))}`;
}

/** Motivos mais recorrentes: a descrição de cada parte julgada, contada uma vez por ocorrência. */
function motivosMaisRecorrentes(lista: Ocorrencia[]): { texto: string; total: number }[] {
  const contagem = new Map<string, { texto: string; total: number }>();
  for (const o of lista) {
    const vistos = new Set<string>();
    for (const p of itensJulgamentoDe(o)) {
      const texto = p.descricao.trim();
      const chave = normalizarSetor(texto);
      if (!chave || vistos.has(chave)) continue;
      vistos.add(chave);
      const atual = contagem.get(chave);
      if (atual) atual.total += 1;
      else contagem.set(chave, { texto, total: 1 });
    }
  }
  return [...contagem.values()].sort((a, b) => b.total - a.total).slice(0, 3);
}

/**
 * Resumo Geral (para apresentação): evolução do setor frente ao mês anterior, destaques da
 * equipe frente à meta, motivos mais recorrentes e comparativo dos últimos meses.
 */
function ResumoGeral({
  tarefas,
  ocorrencias,
  colaboradores,
  setores,
  mesInicial,
  setorInicial,
  atualizando,
  onAtualizar,
}: {
  tarefas: TarefaGestta[];
  ocorrencias: Ocorrencia[];
  colaboradores: { nome: string; nivelAcesso?: string; setor?: string; setoresLiderados?: string[] }[];
  setores: string[];
  mesInicial: string;
  setorInicial: string;
  atualizando: boolean;
  onAtualizar: () => void;
}) {
  const [mes, setMes] = useState(mesInicial);
  const [setor, setSetor] = useState(setorInicial);
  /** Card de Reclamações ou Multas aberto na lista de detalhes. */
  const [ocorrenciasAberto, setOcorrenciasAberto] = useState<{ sigla: string; titulo: string } | null>(null);
  /** Líder de setor do setor mostrado (responsável pelo setor nas listas). */
  const gestorSetor = gestorDoSetorNoCatalogo(colaboradores, setor);

  const tarefasDoSetor = useMemo(() => {
    const alvo = normalizarSetor(unificarSetor(setor));
    return tarefas.filter((t) => normalizarSetor(unificarSetor(t.departamento)) === alvo);
  }, [tarefas, setor]);

  const atual = calcularMetricas(tarefasDoSetor, mes);
  const anterior = calcularMetricas(tarefasDoSetor, mesAnterior(mes));
  const pctAtual = umaCasa(percentual(atual.noPrazo, atual.total));
  const pctAnterior = umaCasa(percentual(anterior.noPrazo, anterior.total));

  const destaques = useMemo(() => {
    const porPessoa = agruparMetricas(tarefasDoSetor, mes, "responsavel")
      .map((g) => ({ nome: g.nome, pct: percentual(g.metricas.noPrazo, g.metricas.total), total: g.metricas.total }))
      .filter((p) => p.total > 0)
      .sort((a, b) => b.pct - a.pct);
    return {
      superaram: porPessoa.filter((p) => umaCasa(p.pct) >= META_RESUMO).slice(0, 2),
      abaixo: [...porPessoa].reverse().filter((p) => umaCasa(p.pct) < META_RESUMO).slice(0, 2),
    };
  }, [tarefasDoSetor, mes]);

  const comparativo = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => mesDeslocado(mes, i - 5)).map((m) => {
        const mm = calcularMetricas(tarefasDoSetor, m);
        return {
          mes: m,
          total: mm.total,
          anterior: calcularMetricas(tarefasDoSetor, mesDeslocado(m, -1)).total,
          pct: umaCasa(percentual(mm.noPrazo, mm.total)),
        };
      }),
    [tarefasDoSetor, mes],
  );

  // Multas, reclamações e NCs do setor (todas as competências, como nos cards de Por Setor).
  const multas = useMemo(() => ocorrenciasDoSetorETipo(ocorrencias, setor, "MT"), [ocorrencias, setor]);
  const reclamacoes = useMemo(() => ocorrenciasDoSetorETipo(ocorrencias, setor, "RC"), [ocorrencias, setor]);
  const negligencia = multas.filter((o) =>
    itensJulgamentoDe(o).some((p) => categoriasDaParte(p).includes("negligencia")),
  ).length;
  const outrosJulgamentos = multas.filter((o) =>
    itensJulgamentoDe(o).some((p) => categoriasDaParte(p).some((c) => c !== "negligencia")),
  ).length;
  const procedentes = reclamacoes.filter(
    (o) => procedenciaEfetiva(o) === "procedente" || procedenciaEfetiva(o) === "parcialmente_procedente",
  ).length;
  const improcedentes = reclamacoes.filter((o) => procedenciaEfetiva(o) === "nao_procedente").length;
  const rcProcedentes = reclamacoes.filter(
    (o) => procedenciaEfetiva(o) === "procedente" || procedenciaEfetiva(o) === "parcialmente_procedente",
  );
  const rcImprocedentes = reclamacoes.filter((o) => procedenciaEfetiva(o) === "nao_procedente");
  const mtNegligencia = multas.filter((o) =>
    itensJulgamentoDe(o).some((p) => categoriasDaParte(p).includes("negligencia")),
  );
  const mtOutros = multas.filter((o) =>
    itensJulgamentoDe(o).some((p) => categoriasDaParte(p).some((c) => c !== "negligencia")),
  );

  // Modo apresentação: tela cheia e sem a barra lateral (classe na página, desfeita ao sair).
  const [apresentando, setApresentando] = useState(false);
  useEffect(() => {
    const aoMudarTelaCheia = () => {
      if (!document.fullscreenElement) {
        document.documentElement.classList.remove("modo-apresentacao");
        setApresentando(false);
      }
    };
    document.addEventListener("fullscreenchange", aoMudarTelaCheia);
    return () => {
      document.removeEventListener("fullscreenchange", aoMudarTelaCheia);
      document.documentElement.classList.remove("modo-apresentacao");
    };
  }, []);
  const alternarApresentacao = () => {
    if (apresentando) {
      document.documentElement.classList.remove("modo-apresentacao");
      setApresentando(false);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      return;
    }
    document.documentElement.classList.add("modo-apresentacao");
    setApresentando(true);
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <div className="space-y-6">
      <style>{`html.modo-apresentacao aside, html.modo-apresentacao [data-barra-superior], html.modo-apresentacao [data-nav-secoes] { display: none !important; } html.modo-apresentacao .lg\\:pl-64 { padding-left: 0 !important; }`}</style>
      <header className="space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">Medição · Resumo geral</p>
        <h2 className="text-2xl font-semibold text-[#1F2937] dark:text-white">Indicadores – {setor}</h2>
        <p className="text-sm text-[#64748B]">
          Resumo geral do setor {setor}: evolução frente ao mês anterior, destaques da equipe e histórico de tarefas.
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[#D9E0EA] bg-white p-4">
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs text-[#64748B]">Competência</Label>
          <Input type="month" value={mes} onChange={(e) => setMes(e.target.value)} className="w-[180px]" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs text-[#64748B]">Setor</Label>
          <Select value={setor} onValueChange={setSetor}>
            <SelectTrigger className="w-[240px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {setores.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button variant="outline" onClick={onAtualizar} disabled={atualizando}>
          Atualizar
        </Button>
        <Button variant="outline" onClick={alternarApresentacao}>
          {apresentando ? "Sair do modo apresentação" : "Modo apresentação"}
        </Button>
      </div>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[#1F2937] dark:text-white">
          Evolução do setor × mês anterior ({rotuloMesCurto(mesAnterior(mes))})
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          <SummaryCard
            label="Total de tarefas"
            value={String(atual.total)}
            valueClass="mt-3 text-[30px] font-semibold leading-none text-[#1F2937] dark:text-white"
            accent="#1F2937"
            footer={textoEvolucao(atual.total, anterior.total, String, String)}
          />
          <SummaryCard
            label="% concluídas no prazo"
            value={formatarPercentual(pctAtual)}
            valueClass="mt-3 text-[30px] font-semibold leading-none"
            accent="#059669"
            style={{ color: "#059669" }}
            footer={textoEvolucao(pctAtual, pctAnterior, formatarPercentual, formatarPontos)}
          />
          <SummaryCard
            label="Abertas em atraso"
            value={String(atual.abertasEmAtraso)}
            valueClass="mt-3 text-[30px] font-semibold leading-none"
            accent="#E11D48"
            style={{ color: "#E11D48" }}
            footer={textoEvolucao(atual.abertasEmAtraso, anterior.abertasEmAtraso, String, String)}
          />
          <SummaryCard
            label="Concluídas no mês"
            value={String(atual.concluidasNoMes)}
            valueClass="mt-3 text-[30px] font-semibold leading-none text-[#1F2937] dark:text-white"
            accent="#1F2937"
            footer={textoEvolucao(atual.concluidasNoMes, anterior.concluidasNoMes, String, String)}
          />
          <CardAbertasFechadas
            titulo="Reclamações"
            siglaAbertas="RC"
            siglaFechadas="RC"
            abertas={procedentes}
            fechadas={improcedentes}
            rotuloAbertas="Procedentes"
            rotuloFechadas="Improcedentes"
            rodape={`Sem julgamento: ${reclamacoes.length - procedentes - improcedentes} (${
              reclamacoes.filter((o) => o.status === "encerrada" && !JULGADAS.has(procedenciaEfetiva(o))).length
            } já fechadas)`}
            onClick={() => setOcorrenciasAberto({ sigla: "RC", titulo: "Reclamações" })}
          />
          <CardAbertasFechadas
            titulo="Multas"
            siglaAbertas="MT"
            siglaFechadas="MT"
            abertas={negligencia}
            fechadas={outrosJulgamentos}
            rotuloAbertas="Negligência"
            rotuloFechadas="Outros julgamentos"
            onClick={() => setOcorrenciasAberto({ sigla: "MT", titulo: "Multas" })}
          />
        </div>
        <OcorrenciasSheet
          aberto={ocorrenciasAberto}
          lista={ocorrenciasAberto ? ocorrenciasDoSetorETipo(ocorrencias, setor, ocorrenciasAberto.sigla) : []}
          setorLabel={setor}
          responsavelSetor={gestorSetor}
          onFechar={() => setOcorrenciasAberto(null)}
        />
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[#1F2937] dark:text-white">Reclamações e multas julgadas</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <ListaOcorrenciasDestaque titulo="Procedentes" cor="#D97706" itens={rcProcedentes} responsavelSetor={gestorSetor} />
          <ListaOcorrenciasDestaque titulo="Improcedentes" cor="#2563EB" itens={rcImprocedentes} responsavelSetor={gestorSetor} />
          <ListaOcorrenciasDestaque titulo="Negligência" cor="#E11D48" itens={mtNegligencia} responsavelSetor={gestorSetor} />
          <ListaOcorrenciasDestaque titulo="Outros julgamentos" cor="#2563EB" itens={mtOutros} responsavelSetor={gestorSetor} />
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[#1F2937] dark:text-white">Destaques da equipe</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#D9E0EA] bg-white p-4">
            <p className="text-xs font-semibold text-[#059669]">▲ Superaram a meta ({META_RESUMO}%)</p>
            <ul className="mt-2 space-y-1 text-sm text-[#1F2937] dark:text-white">
              {destaques.superaram.map((p) => (
                <li key={p.nome}>
                  {p.nome} · {formatarPercentual(p.pct)}
                </li>
              ))}
              {destaques.superaram.length === 0 ? <li className="text-[#64748B]">Ninguém atingiu a meta no mês.</li> : null}
            </ul>
          </div>
          <div className="rounded-xl border border-[#D9E0EA] bg-white p-4">
            <p className="text-xs font-semibold text-[#E11D48]">▼ Mais abaixo da meta</p>
            <ul className="mt-2 space-y-1 text-sm text-[#1F2937] dark:text-white">
              {destaques.abaixo.map((p) => (
                <li key={p.nome}>
                  {p.nome} · {formatarPercentual(p.pct)}
                </li>
              ))}
              {destaques.abaixo.length === 0 ? <li className="text-[#64748B]">Ninguém abaixo da meta no mês.</li> : null}
            </ul>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[#1F2937] dark:text-white">Motivos mais recorrentes</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[
            { titulo: "Top 3 motivos de multas", lista: motivosMaisRecorrentes(multas) },
            { titulo: "Top 3 motivos de reclamações", lista: motivosMaisRecorrentes(reclamacoes) },
          ].map((bloco) => (
            <div key={bloco.titulo} className="rounded-xl border border-[#D9E0EA] bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">{bloco.titulo}</p>
              <ul className="mt-2 space-y-2 text-sm text-[#1F2937] dark:text-white">
                {bloco.lista.map((m, i) => (
                  <li key={m.texto} className="flex items-center justify-between gap-3">
                    <span>
                      <span className="font-semibold">{i + 1}º</span> {m.texto}
                    </span>
                    <span className="whitespace-nowrap font-semibold">
                      {m.total} {m.total === 1 ? "ocorrência" : "ocorrências"}
                    </span>
                  </li>
                ))}
                {bloco.lista.length === 0 ? <li className="text-[#64748B]">Sem julgamentos registrados.</li> : null}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[#1F2937] dark:text-white">Comparativo de tarefas e metas – meses anteriores</h3>
        <div className="overflow-auto rounded-xl border border-[#D9E0EA] bg-white">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead className="bg-[#F1F5F9] text-left text-xs uppercase tracking-[0.08em] text-[#64748B] dark:bg-[#1E293B]">
              <tr>
                {["Mês", "Tarefas", "Evolução", "Meta", "Resultado", "Diferença", "Situação"].map((c) => (
                  <th key={c} className="px-3 py-2 font-semibold">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comparativo.map((linha) => {
                const diff = linha.total - linha.anterior;
                const diffPontos = umaCasa(linha.pct - META_RESUMO);
                const atingiu = linha.pct >= META_RESUMO;
                return (
                  <tr key={linha.mes} className="border-t border-[#E9EEF5]">
                    <td className="px-3 py-2 font-semibold">{rotuloMesCurto(linha.mes)}</td>
                    <td className="px-3 py-2">{linha.total}</td>
                    <td className={`px-3 py-2 ${diff > 0 ? "text-[#059669]" : diff < 0 ? "text-[#E11D48]" : ""}`}>
                      {diff === 0 ? "Sem variação" : diff > 0 ? `▲ Aumentou +${diff}` : `▼ Diminuiu −${Math.abs(diff)}`}
                    </td>
                    <td className="px-3 py-2">{formatarPercentual(META_RESUMO)}</td>
                    <td className="px-3 py-2">{formatarPercentual(linha.pct)}</td>
                    <td className={`px-3 py-2 ${diffPontos >= 0 ? "text-[#059669]" : "text-[#E11D48]"}`}>
                      {diffPontos >= 0 ? "+" : "−"}
                      {formatarPontos(Math.abs(diffPontos))}
                    </td>
                    <td className={`px-3 py-2 font-semibold ${atingiu ? "text-[#059669]" : "text-[#E11D48]"}`}>
                      {atingiu ? "✓ Atingiu" : "✗ Não atingiu"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/** Card com duas contagens: abertas (esquerda) e fechadas (direita), com a sigla de cada uma. */
function CardAbertasFechadas({
  titulo,
  siglaAbertas,
  siglaFechadas,
  abertas,
  fechadas,
  onClick,
  rotuloAbertas,
  rotuloFechadas,
  rodape,
}: {
  titulo: string;
  siglaAbertas: string;
  siglaFechadas: string;
  abertas: number;
  fechadas: number;
  onClick?: () => void;
  /** Rótulo completo (ex.: "Procedentes"); sem ele, usa a sigla + "· Abertas/Fechadas". */
  rotuloAbertas?: string;
  rotuloFechadas?: string;
  /** Linha de apoio abaixo dos números (ex.: quantas ainda não foram julgadas). */
  rodape?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full cursor-pointer rounded-xl text-left transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
    >
    <div className="relative overflow-hidden rounded-xl border border-[#D9E0EA] bg-white p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">{titulo}</p>
      <div className="mt-3 grid grid-cols-2 gap-4">
        <div>
          <p className="text-xs font-semibold text-[#E11D48]">{rotuloAbertas ?? `${siglaAbertas} · Abertas`}</p>
          <p className="mt-2 text-[30px] font-semibold leading-none text-[#1F2937] dark:text-white">{abertas}</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold text-[#2563EB]">{rotuloFechadas ?? `${siglaFechadas} · Fechadas`}</p>
          <p className="mt-2 text-[30px] font-semibold leading-none text-[#1F2937] dark:text-white">{fechadas}</p>
        </div>
      </div>
      {rodape ? <p className="mt-3 text-[11px] text-[#64748B]">{rodape}</p> : null}
    </div>
    </button>
  );
}

/**
 * Julgamento de cada parte: descrição, classificação (multa) ou procedência (reclamação/NC) e a
 * justificativa, quando houver. Sem partes julgadas: "—".
 */
function textoJulgamento(o: Ocorrencia): string {
  const partes = itensJulgamentoDe(o);
  if (partes.length === 0) return "—";
  return partes
    .map((p) => {
      const cats = categoriasDaParte(p);
      const rotulo = cats.length ? cats.map((c) => CATEGORIA_MULTA_LABELS[c]).join(", ") : PROCEDENCIA_LABELS[p.procedencia];
      return `${p.descricao} — ${rotulo}${p.justificativa ? ` (${p.justificativa})` : ""}`;
    })
    .join("; ");
}

/** Principal envolvido: o responsável pelo processo (multa); senão, o responsável da ocorrência ou quem abriu. */
function principalEnvolvido(o: Ocorrencia): string {
  const rp = o.respostas["responsavel_processo"];
  if (typeof rp === "string" && rp.trim()) return rp.trim();
  if (o.responsavelNome && o.responsavelNome !== SETOR_RESPONSAVEL_OCORRENCIAS) return o.responsavelNome;
  return o.abertaPorNome || "—";
}

/** Responsável pelo setor: o Líder de setor cadastrado para esse setor (nome, ou "—" se não houver). */
function gestorDoSetorNoCatalogo(
  colaboradores: { nome: string; nivelAcesso?: string; setor?: string; setoresLiderados?: string[] }[],
  setor: string,
): string {
  const alvo = normalizarSetor(unificarSetor(setor));
  const gestor = colaboradores.find(
    (c) =>
      c.nivelAcesso === NIVEL_LIDER_SETOR &&
      [c.setor ?? "", ...(c.setoresLiderados ?? [])].some((s) => normalizarSetor(unificarSetor(s)) === alvo),
  );
  return gestor?.nome ?? "—";
}

/** Lista das ocorrências do card clicado (Multas, Reclamações ou NCs), com situação e setores. */
function OcorrenciasSheet({
  aberto,
  lista,
  setorLabel,
  responsavelSetor,
  onFechar,
}: {
  aberto: { sigla: string; titulo: string } | null;
  lista: Ocorrencia[];
  setorLabel: string;
  responsavelSetor: string;
  onFechar: () => void;
}) {
  const [busca, setBusca] = useState("");
  const sigla = aberto?.sigla;
  useEffect(() => {
    setBusca("");
  }, [sigla]);
  const filtrada = useMemo(() => {
    const ordenada = [...lista].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const q = busca.trim().toLowerCase();
    if (!q) return ordenada;
    return ordenada.filter((o) =>
      `${o.numero} ${o.titulo} ${o.abertaPorSetor} ${setoresEnvolvidosDe(o).join(" ")}`.toLowerCase().includes(q),
    );
  }, [lista, busca]);
  const abertas = lista.filter((o) => o.status !== "encerrada").length;
  const colunas = [
    "Número",
    "Título",
    "Principal envolvido",
    "Responsável pelo setor",
    "Setor que abriu",
    "Setores envolvidos",
    "Situação",
    "Procedência",
    "Julgamento",
    "Etapa",
    "Abertura",
  ];

  return (
    <Sheet open={aberto !== null} onOpenChange={(o) => (o ? undefined : onFechar())}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 sm:max-w-[min(95vw,1200px)]">
        <SheetHeader>
          <SheetTitle>{aberto?.titulo}</SheetTitle>
          <SheetDescription>
            {lista.length} ocorrência(s) em {setorLabel} · {abertas} aberta(s), {lista.length - abertas} fechada(s)
          </SheetDescription>
        </SheetHeader>
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por número, título ou setor"
          className="mt-4"
        />
        <div className="mt-4 min-h-0 flex-1 overflow-auto rounded-md border border-[#CBD5E1]">
          <table className="w-max min-w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-[#E2E8F0] text-[#1F2937] dark:bg-[#1E293B] dark:text-white">
              <tr>
                {colunas.map((c) => (
                  <th key={c} className="whitespace-nowrap border border-[#CBD5E1] px-2 py-1.5 text-left font-semibold">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtrada.map((o) => (
                <tr key={o.id} className="odd:bg-transparent even:bg-[#94A3B8]/10">
                  <td className="whitespace-nowrap border border-[#CBD5E1]/60 px-2 py-1">{o.numero}</td>
                  <td className="border border-[#CBD5E1]/60 px-2 py-1">{o.titulo}</td>
                  <td className="whitespace-nowrap border border-[#CBD5E1]/60 px-2 py-1">{principalEnvolvido(o)}</td>
                  <td className="whitespace-nowrap border border-[#CBD5E1]/60 px-2 py-1">{responsavelSetor}</td>
                  <td className="whitespace-nowrap border border-[#CBD5E1]/60 px-2 py-1">{o.abertaPorSetor || "—"}</td>
                  <td className="border border-[#CBD5E1]/60 px-2 py-1">{setoresEnvolvidosDe(o).join(", ") || "—"}</td>
                  <td className="whitespace-nowrap border border-[#CBD5E1]/60 px-2 py-1">
                    {o.status === "encerrada" ? "Fechada" : "Aberta"}
                  </td>
                  <td className="whitespace-nowrap border border-[#CBD5E1]/60 px-2 py-1">{aberto?.sigla === "MT" ? "—" : rotuloProcedencia(o)}</td>
                  <td className="min-w-[260px] border border-[#CBD5E1]/60 px-2 py-1">{textoJulgamento(o)}</td>
                  <td className="whitespace-nowrap border border-[#CBD5E1]/60 px-2 py-1">
                    {o.subetapaAtualNome || o.macroAtual}
                  </td>
                  <td className="whitespace-nowrap border border-[#CBD5E1]/60 px-2 py-1">
                    {o.createdAt ? new Date(String(o.createdAt)).toLocaleDateString("pt-BR") : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtrada.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#64748B]">Nenhuma ocorrência.</p>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function SummaryCard({ label, value, valueClass, accent, footer, style }: SummaryCardProps) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-[#D9E0EA] bg-white p-4">
      {/* Desenho de fundo na cor do card, animado com framer-motion. */}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 200 200"
        className="pointer-events-none absolute -bottom-12 -right-12 h-36 w-36 opacity-[0.7]"
        // Cards "neutros" (accent #1F2937) somem no tema escuro: o desenho usa um cinza médio, visível nos dois temas.
        style={{ color: accent === "#1F2937" ? "#64748B" : accent }}
        initial={{ opacity: 0, rotate: -10 }}
        animate={{ opacity: 0.7, rotate: 0 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
      >
        <motion.g
          animate={{ rotate: 360 }}
          transition={{ duration: 60, ease: "linear", repeat: Infinity }}
          style={{ originX: "100px", originY: "100px" }}
        >
          <circle cx="100" cy="100" r="90" fill="none" stroke="currentColor" strokeWidth="2" />
          <circle cx="100" cy="100" r="60" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="6 8" />
        </motion.g>
        <motion.circle
          cx="100"
          cy="100"
          r="28"
          fill="currentColor"
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ duration: 4, ease: "easeInOut", repeat: Infinity }}
          style={{ originX: "100px", originY: "100px" }}
        />
      </motion.svg>
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: accent }} />
      <p className="relative text-[11px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
        {label}
      </p>
      <p className={`relative ${valueClass}`} style={style}>{value}</p>
      <p className="relative mt-2 text-[13px] text-[#64748B]">{footer}</p>
    </div>
  );
}

function Indicadores() {
  const router = useRouter();
  const catalogo = useCatalogoOrganizacional();
  // O hook de contexto é nulo aqui: este componente RENDERIZA o PanelShell (e o
  // contexto só flui para dentro). Lê a sessão persistida no navegador como
  // fallback, igual a painel/ocorrências/planos-de-ação.
  const sessaoCtx = usePanelSession();
  const sessao = getSession() ?? sessaoCtx;
  const podeGerenciar = podeGerenciarIndicadores(sessao);

  const [indicadores, setIndicadores] = useState<Indicador[]>([]);
  const [apuracoes, setApuracoes] = useState<Apuracao[]>([]);
  const [planos, setPlanos] = useState<PlanoAcao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [setorFiltro, setSetorFiltro] = useState("todos");
  /** Ocorrências para os cards de Multas, Reclamações e NCs (abertas e fechadas) no Por Setor. */
  const ocorrenciasPainel = useAsync(listarOcorrencias, []);
  /** Card de Multas, Reclamações ou NCs aberto na lista de ocorrências. */
  const [ocorrenciasAberto, setOcorrenciasAberto] = useState<{ sigla: string; titulo: string } | null>(null);
  /** Setor da seção Por Colaborador: restringe a lista de colaboradores e a tabela. */
  const [setorDoColaborador, setSetorDoColaborador] = useState("todos");
  const [aba, setAba] = useState("visao-geral");
  const [secao, setSecao] = useState<SecaoIndicadores>("por-setor");
  const [tarefas, setTarefas] = useState<TarefaGestta[]>([]);
  const [carregandoTarefas, setCarregandoTarefas] = useState(false);
  const [progresso, setProgresso] = useState<ProgressoTarefas>({ carregadas: 0, total: null });
  const [atendimentos, setAtendimentos] = useState<AtendimentoDepartamento[]>([]);
  const [atendimentosColaborador, setAtendimentosColaborador] = useState<AtendimentoColaborador[]>([]);
  const [atendimentosAberto, setAtendimentosAberto] = useState(false);
  /** Zerar tarefas: "mes" apaga o mês escolhido; "tudo" apaga todas. `null` = sem confirmação aberta. */
  const [zerarAlvo, setZerarAlvo] = useState<"mes" | "tudo" | null>(null);
  const [zerando, setZerando] = useState(false);
  const [colaboradorFiltro, setColaboradorFiltro] = useState("todos");
  /** Por Célula: células cadastradas, a escolhida ("todas" = todas) e o colaborador dentro dela. */
  const [celulas, setCelulas] = useState<Celula[]>([]);
  const [setoresCelula, setSetoresCelula] = useState<{ id: string; nome: string }[]>([]);
  const [celulaFiltro, setCelulaFiltro] = useState("todas");
  const [atualizando, setAtualizando] = useState(false);
  const [orientacaoAberta, setOrientacaoAberta] = useState(false);
  const [retrabalhoAberto, setRetrabalhoAberto] = useState(false);
  const [colaboradorCelulaFiltro, setColaboradorCelulaFiltro] = useState("todos");

  useEffect(() => {
    Promise.all([carregarCelulas(), carregarSetoresECargos()])
      .then(([lista, setores]) => {
        setCelulas(lista);
        setSetoresCelula(setores);
      })
      .catch((e) => avisarErro(e, "Não foi possível carregar as células."));
  }, []);
  /** Período de exibição (cards, gráficos, resumo e histórico). */
  const [periodo, setPeriodo] = useState<FiltroPeriodo>({ modo: "ultimos12" });
  // Abre sempre no mês anterior ao atual.
  const [mesEscolhido, setMesEscolhido] = useState(() => mesAnterior(mesReferenciaAtual()));
  const [anoEscolhido, setAnoEscolhido] = useState(() => new Date().getFullYear());
  /** Seleção parcial do calendário de intervalo (1º clique → arrastar → 2º clique). */
  const [intervaloCal, setIntervaloCal] = useState<DateRange>({ from: undefined });
  const [popoverIntervalo, setPopoverIntervalo] = useState(false);

  const [formulario, setFormulario] = useState<{ aberto: boolean; indicador: Indicador | null }>({
    aberto: false,
    indicador: null,
  });
  const [bibliotecaAberta, setBibliotecaAberta] = useState(false);
  const [lancamento, setLancamento] = useState<Indicador | null>(null);
  const [detalhe, setDetalhe] = useState<Indicador | null>(null);
  const [planoPendente, setPlanoPendente] = useState<{ indicador: Indicador; apuracao: Apuracao } | null>(
    null,
  );

  // Primitivos: a sessão é recriada a cada render e não pode entrar nas dependências.
  const escopo = escopoDosIndicadores(sessao);
  const colaboradorId = sessao?.colaboradorId ?? "";
  const setoresDoEscopo = setoresLiderados(sessao).join("|");
  const unidadeDoEscopo = sessao?.unidade ?? "";

  const recarregar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      const [listaIndicadores, listaApuracoes, listaPlanos] = await Promise.all([
        listarIndicadores(),
        listarApuracoes(),
        listarPlanos().catch(() => [] as PlanoAcao[]),
      ]);
      // Diretoria vê os setores da sua unidade; líder de setor, os setores que lidera;
      // os demais, só os indicadores em que são responsáveis.
      const setores = new Set(setoresDoEscopo.split("|").filter(Boolean).map((s) => normalizarSetor(unificarSetor(s))));
      const permitidos = new Set(
        listaIndicadores
          .filter((i) =>
            escopo === "unidade"
              ? setorEhDaUnidade(i.setor, unidadeDoEscopo)
              : escopo === "setor"
                ? setores.has(normalizarSetor(unificarSetor(i.setor)))
                : i.responsavelId === colaboradorId,
          )
          .map((i) => i.id),
      );
      const restrito = escopo !== "todos";
      setIndicadores(restrito ? listaIndicadores.filter((i) => permitidos.has(i.id)) : listaIndicadores);
      setApuracoes(restrito ? listaApuracoes.filter((a) => permitidos.has(a.indicadorId)) : listaApuracoes);
      setPlanos(listaPlanos);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar os indicadores.");
    } finally {
      setCarregando(false);
    }
  }, [escopo, colaboradorId, setoresDoEscopo, unidadeDoEscopo]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  /** Apurações agrupadas por indicador. */
  const porIndicador = useMemo(() => {
    const mapa = new Map<string, Apuracao[]>();
    for (const apuracao of apuracoes) {
      const lista = mapa.get(apuracao.indicadorId) ?? [];
      lista.push(apuracao);
      mapa.set(apuracao.indicadorId, lista);
    }
    return mapa;
  }, [apuracoes]);

  const planosPorId = useMemo(() => new Map(planos.map((p) => [p.id, p])), [planos]);
  const ativos = useMemo(() => indicadores.filter((i) => i.ativo), [indicadores]);

  /* Período de exibição ---------------------------------------------------- */
  /** `true` quando o filtro está no padrão (últimos 12 meses). */
  const ehPadraoPeriodo = periodo.modo === "ultimos12";
  /** Meses dos cards, gráficos e resumo do topo. */
  const mesesPeriodo = useMemo(() => mesesDoPeriodo(periodo), [periodo]);
  /** Meses do histórico do drawer (no padrão, os últimos 24 — comportamento original). */
  const mesesDrawer = useMemo(
    () => (ehPadraoPeriodo ? ultimosMeses(24) : mesesPeriodo),
    [ehPadraoPeriodo, mesesPeriodo],
  );
  const rotuloPeriodoAtual = rotuloPeriodo(periodo);
  const mesesDisponiveis = useMemo(() => [...ultimosMeses(36)].reverse(), []);
  const anosDisponiveis = useMemo(() => {
    const atual = new Date().getFullYear();
    return Array.from({ length: 5 }, (_, i) => atual - i);
  }, []);

  /** Troca o modo do filtro já aplicando o valor escolhido (mês/ano). */
  function mudarModoPeriodo(modo: string) {
    if (modo === "mes") setPeriodo({ modo: "mes", mes: mesEscolhido });
    else if (modo === "ano") setPeriodo({ modo: "ano", ano: anoEscolhido });
    else if (modo === "intervalo") {
      setPeriodo({ modo: "intervalo", inicio: "", fim: "" });
      setPopoverIntervalo(true);
    } else {
      setPeriodo({ modo: "ultimos12" });
    }
  }

  /**
   * Calendário em intervalo: o 1º clique marca a data inicial, o arrastar
   * mostra a prévia e o 2º clique fecha — aí o filtro de período é aplicado.
   */
  function aoSelecionarIntervalo(range: DateRange | undefined) {
    const de = range?.from;
    const ate = range?.to;
    setIntervaloCal({ from: de, to: ate });
    if (de && ate) {
      const inicio = mesReferenciaDe(de);
      const fim = mesReferenciaDe(ate);
      setPeriodo({ modo: "intervalo", ...normalizarIntervalo(inicio, fim) });
      setPopoverIntervalo(false);
    }
  }

  /** Apaga as tarefas do mês escolhido ou todas, conforme `zerarAlvo`, e recarrega a lista. */
  async function confirmarZerar() {
    if (!zerarAlvo) return;
    setZerando(true);
    try {
      await zerarTarefas(zerarAlvo === "mes" ? mesEscolhido : undefined);
      setTarefas(await carregarTarefas());
      toast.success(
        zerarAlvo === "mes"
          ? `Tarefas de ${rotuloMesLongo(mesEscolhido)} apagadas.`
          : "Todas as tarefas importadas foram apagadas.",
      );
      setZerarAlvo(null);
    } catch (e) {
      avisarErro(e, "Não foi possível apagar as tarefas.");
    } finally {
      setZerando(false);
    }
  }

  /** Volta para o padrão (últimos 12 meses) e limpa o calendário. */
  function limparPeriodo() {
    setIntervaloCal({ from: undefined });
    setPeriodo({ modo: "ultimos12" });
  }

  useEffect(() => {
    Promise.all([carregarAtendimentos(), carregarAtendimentosColaborador()])
      .then(([departamentos, colaboradores]) => {
        setAtendimentos(departamentos);
        setAtendimentosColaborador(colaboradores);
      })
      .catch((e) => avisarErro(e, "Não foi possível carregar os atendimentos."));
  }, []);

  const setoresDoFiltro = useMemo(() => {
    const nomes = new Set(catalogo.setores.map(unificarSetor));
    for (const setor of setoresCelula) nomes.add(unificarSetor(setor.nome));
    // Setor principal e adicionais de cada colaborador também contam como setores existentes.
    for (const colaborador of catalogo.colaboradores) {
      for (const setor of setoresDeMembroIndicadores(colaborador)) nomes.add(unificarSetor(setor));
    }
    for (const indicador of ativos) if (indicador.setor) nomes.add(unificarSetor(indicador.setor));
    for (const t of tarefas) if (t.departamento) nomes.add(t.departamento);
    // "Fiscal" e "Fiscal Maracás" são o mesmo setor (unificarSetor); Jaguaquara segue separado.
    nomes.add("Fiscal Jaguaquara");
    nomes.add("Fiscal Maracás");
    // "Orientação ao Cliente" entra para quem vê todos os setores: escolhida, mostra as orientações
    // do período; em cada setor, as orientações feitas por quem é do setor.
    if (escopo === "todos" || escopo === "unidade") nomes.add("Orientação ao Cliente");
    const liderados = new Set(
      setoresDoEscopo.split("|").filter(Boolean).map((s) => normalizarSetor(unificarSetor(s))),
    );
    // Um nome por setor: variações de maiúsculas e acentos (ex.: "Analise Geral" e "ANALISE GERAL") viram uma só linha.
    const lista = [...new Map([...nomes].map((nome) => [normalizarSetor(nome), nome] as const)).values()]
      .filter((nome) => escopo !== "setor" || normalizarSetor(nome) !== "orientacao ao cliente")
      // Diretoria: só os setores da própria unidade.
      .filter((nome) => escopo !== "unidade" || setorEhDaUnidade(nome, unidadeDoEscopo))
      // Líder de setor: só os setores que ele lidera.
      .filter((nome) => escopo !== "setor" || liderados.has(normalizarSetor(nome)))
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
    // Líder cujo setor não aparece no catálogo: usa o próprio setor da sessão.
    return lista.length === 0 && escopo === "setor" && sessao?.setor ? [sessao.setor] : lista;
  }, [catalogo.setores, catalogo.colaboradores, setoresCelula, ativos, tarefas, escopo, unidadeDoEscopo, setoresDoEscopo, sessao?.setor]);

  /** Setores do card de atendimentos: null = sem filtro; undefined = sem dado por setor (card oculto). */
  const setoresAtendimentos: string[] | null | undefined =
    escopo === "proprio"
      ? undefined
      : escopo === "setor"
        ? setoresDoEscopo.split("|").filter(Boolean)
        : secao === "por-celula" || (secao === "por-colaborador" && colaboradorFiltro !== "todos")
          ? undefined
          : secao === "por-colaborador" && setorDoColaborador !== "todos"
            ? [setorDoColaborador]
            : secao === "por-setor" && setorFiltro !== "todos"
              ? [setorFiltro]
              : escopo === "unidade"
                ? setoresDoFiltro
                : null;
  /** Colaborador escolhido em Por Colaborador (visão geral): o card mostra os atendimentos dele. */
  const colaboradorAtendimento =
    escopo === "todos" && secao === "por-colaborador" && colaboradorFiltro !== "todos" ? colaboradorFiltro : null;
  /** Por Colaborador sem nome escolhido: o detalhe lista todos os colaboradores (Colaborador | Total). */
  const todosColaboradores = escopo === "todos" && secao === "por-colaborador" && colaboradorFiltro === "todos";

  /** Quem vê só o próprio setor ou as próprias tarefas: carrega só o que é dele, direto no banco. */
  const nomeSessao = sessao?.nome ?? "";
  // Setor principal e liderados como estão no cadastro, unificados no nome que o Gestta usa.
  const setoresSessao = [sessao?.setor ?? "", ...(sessao?.setoresLiderados ?? [])].join("|");
  const filtroDeTarefas = useMemo<FiltroTarefas | null>(() => {
    if (escopo === "todos" || escopo === "unidade") return null;
    if (escopo === "setor") {
      const nomes = setoresSessao.split("|").filter(Boolean).map((s) => unificarSetor(s));
      // Inclui "Orientação ao Cliente": o Registro de Orientação do setor vem dessas tarefas, feitas por quem é do setor.
      return { departamentos: [...new Set([...nomes, "Orientação ao Cliente"])] };
    }
    return { responsaveis: nomeSessao ? [nomeSessao] : [] };
  }, [escopo, setoresSessao, nomeSessao]);

  useEffect(() => {
    if (filtroDeTarefas) {
      // Mostra o que já está salvo no navegador e atualiza com o banco logo em seguida.
      let ativo = true;
      let veioDoBanco = false;
      let mostrouCache = false;
      setCarregandoTarefas(true);
      void tarefasFiltradasDoCacheLocal(filtroDeTarefas).then((local) => {
        if (ativo && local && !veioDoBanco) {
          mostrouCache = true;
          setTarefas(local);
        }
      });
      carregarTarefasPorMes(filtroDeTarefas, MESES_DA_CARGA, {
        aoProgredir: (p, parcial) => {
          setProgresso(p);
          // Com cache na tela, só troca os dados quando a carga terminar (evita números parciais).
          if (ativo && parcial && !mostrouCache) setTarefas(parcial);
        },
        continuar: () => ativo,
      })
        .then((lista) => {
          if (!ativo) return;
          veioDoBanco = true;
          setTarefas(lista);
          gravarTarefasFiltradasNoCacheLocal(filtroDeTarefas, lista);
        })
        .catch((e) => {
          if (ativo) avisarErro(e, "Não foi possível carregar as tarefas.");
        })
        .finally(() => {
          if (ativo) setCarregandoTarefas(false);
        });
      return () => {
        ativo = false;
      };
    }
    const emCache = tarefasEmCache();
    if (emCache) setTarefas(emCache);
    else void tarefasDoCacheLocal().then((local) => local && setTarefas((atual) => (atual.length ? atual : local)));
    setCarregandoTarefas(true);
    carregarTarefas((carregadas, total) => setProgresso({ carregadas, total }))
      .then(setTarefas)
      .catch((e) => avisarErro(e, "Não foi possível carregar as tarefas."))
      .finally(() => setCarregandoTarefas(false));
    return undefined;
  }, [filtroDeTarefas]);

  const controleImport = useMemo(
    () => [0, 1, 2].map(() => ({ current: null }) as MutableRefObject<(() => Promise<void>) | null>),
    [],
  );
  const [arquivosProntos, setArquivosProntos] = useState([false, false, false]);
  const [importandoTudo, setImportandoTudo] = useState(false);
  const marcarArquivo = useMemo(
    () =>
      [0, 1, 2].map((i) => (tem: boolean) =>
        setArquivosProntos((atual) => (atual[i] === tem ? atual : atual.map((v, k) => (k === i ? tem : v)))),
      ),
    [],
  );
  /** Importa na ordem: Gestta, complementares e, por último, o relatório de atrasadas (só Ids novos). */
  async function importarTudo() {
    setImportandoTudo(true);
    try {
      for (const c of controleImport) await c.current?.();
    } finally {
      setImportandoTudo(false);
    }
  }

  /** Atualizar: recarrega tarefas, atendimentos e células do banco, sem recarregar a página. */
  async function atualizarDados() {
    setAtualizando(true);
    try {
      const [lista, departamentos, porColaborador, celulasAtuais] = await Promise.all([
        filtroDeTarefas
          ? carregarTarefasPorMes(filtroDeTarefas, MESES_DA_CARGA, {
            forcar: true,
            aoProgredir: (p) => setProgresso(p),
          })
          : carregarTarefas((carregadas, total) => setProgresso({ carregadas, total })),
        carregarAtendimentos(),
        carregarAtendimentosColaborador(),
        carregarCelulas(),
      ]);
      setTarefas(lista);
      if (filtroDeTarefas) gravarTarefasFiltradasNoCacheLocal(filtroDeTarefas, lista);
      setAtendimentos(departamentos);
      setAtendimentosColaborador(porColaborador);
      setCelulas(celulasAtuais);
      toast.success("Dados atualizados.");
    } catch (e) {
      avisarErro(e, "Não foi possível atualizar os dados.");
    } finally {
      setAtualizando(false);
    }
  }

  /** Exportar snapshot: relatório completo da seção e dos filtros atuais, em PDF. */
  function exportarRelatorio() {
    const filtro =
      secao === "por-setor"
        ? setorFiltro === "todos"
          ? "Todos os setores"
          : setorFiltro
        : secao === "por-colaborador"
          ? `${setorDoColaborador === "todos" ? "Todos os setores" : setorDoColaborador} · ${
              colaboradorFiltro === "todos" ? "Todos os colaboradores" : colaboradorFiltro
            }`
          : secao === "por-celula"
            ? `${celulaAtual ? celulaAtual.nome : "Todas as células"} · ${
                colaboradorCelulaFiltro === "todos" ? "Todos da célula" : colaboradorCelulaFiltro
              }`
            : "";
    imprimirRelatorioIndicadores({
      secao: SECOES_INDICADORES.find((s) => s.valor === secao)?.rotulo ?? "",
      competencia: rotuloMesLongo(mesEscolhido),
      filtro,
      cartoes: cardsDeTarefas(metricasTarefas, orientacoesNoMes).map((c) => ({
        label: c.label,
        valor: c.valor,
        cor: c.cor,
        rodape: c.rodape,
      })),
      colunaGrupo: secao === "por-setor" ? "Setor" : "Colaborador",
      grupos: gruposTarefas,
      atendimentos: mostrarAtendimentos
        ? {
            total: totalAtendimentosMes,
            coluna: todosColaboradores ? "Colaborador" : "Departamento",
            linhas: linhasAtendimentos.map((l) => ({ rotulo: l.rotulo, total: l.total })),
          }
        : null,
    });
  }

  /** Por Célula: colaboradores da célula escolhida (ou de todas, com "todas"), ordenados por nome. */
  // Líder de setor só enxerga as células do(s) setor(es) que lidera.
  const celulasVisiveis = useMemo(() => {
    if (escopo !== "setor") return celulas;
    const meusSetores = new Set(
      setoresDoEscopo.split("|").filter(Boolean).map((s) => normalizarSetor(unificarSetor(s))),
    );
    return celulas.filter((c) => {
      const nome = setoresCelula.find((s) => s.id === c.setorId)?.nome ?? "";
      return meusSetores.has(normalizarSetor(unificarSetor(nome)));
    });
  }, [celulas, escopo, setoresDoEscopo, setoresCelula]);
  const celulaAtual = celulasVisiveis.find((c) => c.id === celulaFiltro) ?? null;
  const colaboradoresDaCelula = useMemo(() => {
    const ids = new Set(celulaAtual ? celulaAtual.colaboradorIds : celulasVisiveis.flatMap((c) => c.colaboradorIds));
    return catalogo.colaboradores
      .filter((c) => ids.has(c.id))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [catalogo.colaboradores, celulasVisiveis, celulaAtual]);
  const pertenceACelula = (responsavel: string) =>
    colaboradoresDaCelula.some((c) => colaboradorCorresponde(c.nome, responsavel));

  /** Por Colaborador com setor: os colaboradores desse setor no cadastro (null = sem setor escolhido). */
  const membrosDoSetor =
    setorDoColaborador === "todos"
      ? null
      : catalogo.colaboradores.filter((c) => colaboradorEstaNoSetor(c, setorDoColaborador));

  /** Por Célula: atendimentos dos colaboradores da célula (ou de um só, se escolhido). */
  const linhasCelula: LinhaDetalheAtendimento[] = atendimentosDoColaboradoresDoMes(
    atendimentosColaborador,
    mesEscolhido,
  )
    .filter(
      (l) =>
        colaboradoresDaCelula.some((c) => colaboradorCorresponde(l.colaborador, c.nome)) &&
        (colaboradorCelulaFiltro === "todos" || colaboradorCorresponde(l.colaborador, colaboradorCelulaFiltro)),
    )
    .map((l) => ({
      chave: `${l.colaborador}|${l.departamento}`,
      rotulo: l.departamento ? `${l.colaborador} - ${l.departamento}` : l.colaborador,
      total: l.total,
    }));
  const mostrarAtendimentos =
    colaboradorAtendimento !== null || todosColaboradores || secao === "por-celula" || setoresAtendimentos !== undefined;
  const linhasAtendimentos: LinhaDetalheAtendimento[] =
    secao === "por-celula"
      ? linhasCelula
      : todosColaboradores
        ? atendimentosDoColaboradoresDoMes(atendimentosColaborador, mesEscolhido)
            .filter((l) => !membrosDoSetor || membrosDoSetor.some((m) => colaboradorCorresponde(l.colaborador, m.nome)))
            .map((l) => ({
            chave: `${l.colaborador}|${l.departamento}`,
            rotulo: l.departamento ? `${l.colaborador} - ${l.departamento}` : l.colaborador,
            total: l.total,
          }))
        : (colaboradorAtendimento
            ? atendimentosDoColaborador(atendimentosColaborador, mesEscolhido, colaboradorAtendimento)
            : atendimentosDoMes(atendimentos, mesEscolhido, setoresAtendimentos ?? null)
          ).map((d) => ({ chave: d.departamento, rotulo: d.departamento, total: d.total }));
  const totalAtendimentosMes = linhasAtendimentos.reduce((soma, l) => soma + l.total, 0);

  // Reduz as ~400 mil tarefas às do mês uma vez só; os filtros abaixo trabalham sobre essa lista menor.
  const tarefasMes = useMemo(() => tarefasDoMes(tarefas, mesEscolhido), [tarefas, mesEscolhido]);
  /** Diretoria: as tarefas do mês só dos departamentos da unidade; demais escopos, todas. */
  const tarefasDoEscopo = useMemo(
    () =>
      escopo === "unidade"
        ? tarefasMes.filter((t) => setorEhDaUnidade(t.departamento, unidadeDoEscopo))
        : tarefasMes,
    [tarefasMes, escopo, unidadeDoEscopo],
  );
  const tarefasFiltradas = useMemo(() => {
    if (escopo === "setor") {
      const setores = new Set(setoresDoEscopo.split("|").filter(Boolean).map((s) => normalizarSetor(unificarSetor(s))));
      // Na aba Por Setor, o seletor (já no setor do líder) restringe as tarefas.
      const setorAlvo = secao === "por-setor" && setorFiltro !== "todos" ? normalizarSetor(setorFiltro) : "";
      // Orientações ao cliente feitas por quem é do setor (mesma regra da visão geral).
      const nomesSetores = setoresDoEscopo.split("|").filter(Boolean).map((s) => unificarSetor(s));
      const membros = catalogo.colaboradores.filter((c) =>
        nomesSetores.some((s) => colaboradorEstaNoSetor(c, s)),
      );
      const doSetorLider = tarefasMes.filter((t) => {
        const dep = normalizarSetor(t.departamento);
        if (dep === "orientacao ao cliente") {
          return membros.some((m) => colaboradorCorresponde(t.responsavel, m.nome));
        }
        return setores.has(dep) && (!setorAlvo || dep === setorAlvo);
      });
      // Por Célula / Por Colaborador: refina dentro do setor do líder.
      if (secao === "por-celula") {
        const daCelula = doSetorLider.filter((t) => pertenceACelula(t.responsavel));
        return colaboradorCelulaFiltro === "todos"
          ? daCelula
          : daCelula.filter((t) => colaboradorCorresponde(t.responsavel, colaboradorCelulaFiltro));
      }
      if (secao === "por-colaborador") {
        const doSetorEscolhido = membrosDoSetor
          ? doSetorLider.filter((t) => membrosDoSetor.some((m) => colaboradorCorresponde(t.responsavel, m.nome)))
          : doSetorLider;
        return colaboradorFiltro === "todos"
          ? doSetorEscolhido
          : doSetorEscolhido.filter((t) => colaboradorCorresponde(t.responsavel, colaboradorFiltro));
      }
      return doSetorLider;
    }
    if (escopo === "proprio") {
      const eu = sessao?.nome ?? "";
      return eu.trim() ? tarefasMes.filter((t) => colaboradorCorresponde(t.responsavel, eu)) : [];
    }
    if (secao === "por-setor" && setorFiltro !== "todos") {
      // Tarefas do departamento do setor, e as de "Orientação ao Cliente" feitas por quem é do setor.
      const membros = catalogo.colaboradores.filter((c) => colaboradorEstaNoSetor(c, setorFiltro));
      return tarefasDoEscopo.filter(
        (t) =>
          normalizarSetor(t.departamento) === normalizarSetor(setorFiltro) ||
          (normalizarSetor(t.departamento) === "orientacao ao cliente" &&
            membros.some((m) => colaboradorCorresponde(t.responsavel, m.nome))),
      );
    }
    if (secao === "por-celula") {
      const daCelula = tarefasDoEscopo.filter((t) => pertenceACelula(t.responsavel));
      return colaboradorCelulaFiltro === "todos"
        ? daCelula
        : daCelula.filter((t) => colaboradorCorresponde(t.responsavel, colaboradorCelulaFiltro));
    }
    if (secao === "por-colaborador") {
      const doSetor = membrosDoSetor
        ? tarefasDoEscopo.filter((t) => membrosDoSetor.some((m) => colaboradorCorresponde(t.responsavel, m.nome)))
        : tarefasDoEscopo;
      return colaboradorFiltro === "todos"
        ? doSetor
        : doSetor.filter((t) => colaboradorCorresponde(t.responsavel, colaboradorFiltro));
    }
    return tarefasDoEscopo;
  }, [
    tarefasMes,
    tarefasDoEscopo,
    secao,
    setorFiltro,
    catalogo.colaboradores,
    colaboradorFiltro,
    membrosDoSetor,
    colaboradoresDaCelula,
    colaboradorCelulaFiltro,
    escopo,
    setoresDoEscopo,
    sessao?.nome,
  ]);
  /** Registro de Orientação: tarefas do departamento "Orientação ao Cliente" da competência do mês, respeitando os filtros. */
  // Mesmas regras da lista de detalhe (tarefasDoIndicador), para o número bater com as linhas.
  const tarefasOrientacao = useMemo(
    () => tarefasDoIndicador(tarefasFiltradas, mesEscolhido, "orientacao"),
    [tarefasFiltradas, mesEscolhido],
  );
  const orientacoesNoMes = tarefasOrientacao.length;

  /** Retrabalho Escrituração/Conciliação Contábil: só quando o setor Contábil está selecionado na tela. */
  const setorNaTela = secao === "por-setor" ? setorFiltro : secao === "por-colaborador" ? setorDoColaborador : "todos";
  const mostrarRetrabalho = setorNaTela !== "todos" && normalizarSetor(setorNaTela).startsWith("contabil");
  const NOME_RETRABALHO = "retrabalho escrituracao/conciliacao contabil";
  // Mesmas regras da lista de detalhe (tarefasDoIndicador), para o número bater com as linhas.
  // Por Colaborador: usa as tarefas já filtradas pelo colaborador escolhido (e pelo escopo).
  const tarefasRetrabalho = useMemo(
    () =>
      tarefasDoIndicador(
        (secao === "por-colaborador" ? tarefasFiltradas : tarefasDoEscopo).filter(
          (t) => normalizarSetor(t.nome) === NOME_RETRABALHO && normalizarSetor(t.departamento).startsWith("contabil"),
        ),
        mesEscolhido,
        "total",
      ),
    [tarefasFiltradas, tarefasDoEscopo, secao, mesEscolhido],
  );

  const metricasTarefas = useMemo(
    () => calcularMetricas(tarefasFiltradas, mesEscolhido),
    [tarefasFiltradas, mesEscolhido],
  );
  const gruposTarefas = useMemo(
    () =>
      agruparMetricas(
        tarefasFiltradas,
        mesEscolhido,
        secao === "por-colaborador" || secao === "por-celula" ? "responsavel" : "departamento",
      ),
    [tarefasFiltradas, mesEscolhido, secao],
  );
  /** Por Colaborador: quem aparece no filtro. Com setor, só os colaboradores desse setor no cadastro. */
  const colaboradoresTarefas = useMemo(() => {
    if (membrosDoSetor) return membrosDoSetor.map((c) => c.nome).sort((a, b) => a.localeCompare(b, "pt-BR"));
    // Diretoria: só quem tem tarefas nos setores da unidade.
    const fonte =
      escopo === "unidade"
        ? tarefas.filter((t) => setorEhDaUnidade(t.departamento, unidadeDoEscopo))
        : tarefas;
    return [...new Set(fonte.map((t) => t.responsavel).filter(Boolean))]
      .filter((nome) => !catalogo.inativos.some((c) => colaboradorCorresponde(nome, c.nome)))
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [tarefas, membrosDoSetor, escopo, unidadeDoEscopo, catalogo.inativos]);

  // Colaborador: só a seção "Por Colaborador", já com o próprio nome selecionado.
  const soProprio = escopo === "proprio";
  const meuNomeNasTarefas =
    colaboradoresTarefas.find((n) => colaboradorCorresponde(n, sessao?.nome ?? "")) ??
    sessao?.nome ??
    "";
  useEffect(() => {
    if (!soProprio) return;
    setSecao((atual) => (atual === "por-colaborador" ? atual : "por-colaborador"));
    if (meuNomeNasTarefas) setColaboradorFiltro(meuNomeNasTarefas);
  }, [soProprio, meuNomeNasTarefas]);

  // Líder de setor: os seletores já vêm no próprio setor (ou no primeiro que lidera).
  useEffect(() => {
    if (escopo !== "setor") return;
    const proprio = setoresDoFiltro.find(
      (s) => normalizarSetor(s) === normalizarSetor(unificarSetor(sessao?.setor ?? "")),
    );
    const padrao = proprio ?? setoresDoFiltro[0];
    if (!padrao) return;
    setSetorFiltro((atual) => (setoresDoFiltro.includes(atual) ? atual : padrao));
    setSetorDoColaborador((atual) => (setoresDoFiltro.includes(atual) ? atual : padrao));
  }, [escopo, setoresDoFiltro, sessao?.setor]);

  const setorDaSessao = normalizarSetor(unificarSetor(sessao?.setor ?? ""));
  const listaVisaoGeral =
    setorFiltro === "todos"
      ? ativos
      : ativos.filter((i) => normalizarSetor(i.setor) === normalizarSetor(setorFiltro));
  const listaMeuSetor = ativos.filter(
    (i) => setorDaSessao !== "" && normalizarSetor(i.setor) === setorDaSessao,
  );
  const atrasadasNoMeuSetor = listaMeuSetor.filter((i) =>
    apuracaoAtrasada(porIndicador.get(i.id) ?? []),
  ).length;

  const indicadorDetalhe = detalhe
    ? (indicadores.find((i) => i.id === detalhe.id) ?? detalhe)
    : null;

  function abrirFormulario(indicador: Indicador | null) {
    setFormulario({ aberto: true, indicador });
  }

  function aposLancamento(apuracao: Apuracao) {
    const indicador = indicadores.find((i) => i.id === apuracao.indicadorId) ?? null;
    setLancamento(null);
    void recarregar();
    if (apuracao.status === "abaixo_da_meta" && indicador) {
      setPlanoPendente({ indicador, apuracao });
      toast.warning("Meta não batida: registre o plano de ação para liberar o fechamento do mês.");
      return;
    }
    toast.success(`Apuração de ${rotuloMes(apuracao.mesReferencia)} registrada.`);
  }

  async function fecharMes(apuracao: Apuracao) {
    try {
      await fecharApuracao(apuracao, sessao);
      toast.success(`Mês de ${rotuloMes(apuracao.mesReferencia)} fechado.`);
      await recarregar();
    } catch (e) {
      avisarErro(e, "Não foi possível fechar o mês.");
    }
  }

  async function alternarArquivamento(indicador: Indicador, arquivado: boolean) {
    try {
      await definirArquivamento(indicador, arquivado, sessao);
      toast.success(
        arquivado
          ? "Indicador arquivado. O histórico continua preservado."
          : "Indicador reativado e de volta à visão geral.",
      );
      await recarregar();
    } catch (e) {
      avisarErro(e, "Não foi possível alterar o indicador.");
    }
  }

  /** Abre o formulário de plano de ação do módulo Planos de Ação já preenchido. */
  function criarPlanoDeAcao(indicador: Indicador, apuracao: Apuracao) {
    void router.navigate({
      to: "/planos-de-acao",
      search: {
        preencher: "1",
        titulo: `Meta não batida em ${rotuloMesLongo(apuracao.mesReferencia)} — ${indicador.nome}`,
        detalhamento:
          `Indicador ${indicador.nome} (${indicador.setor}) apurou ` +
          `${formatarValor(apuracao.valorRealizado, indicador.unidade)} contra a meta de ` +
          `${formatarValor(apuracao.metaNoMes, indicador.unidade)} em ${rotuloMesLongo(apuracao.mesReferencia)}.\n\n` +
          (indicador.formulaDescricao ? `Como o indicador é apurado: ${indicador.formulaDescricao}` : ""),
        setor: indicador.setor,
        origem: ORIGEM_INDICADOR,
        vinculo: `${indicador.nome} · ${apuracao.mesReferencia}`,
      },
    });
  }

  function abrirPlano(planoId: string) {
    void router.navigate({ to: "/planos-de-acao", search: { abrir: planoId } });
  }

  function conteudoLista(lista: Indicador[], vazio: ReactNode) {
    if (carregando) {
      return (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-[#F1F5F9]" />
          ))}
        </div>
      );
    }
    if (erro) {
      return (
        <div className="mt-4 rounded-2xl border border-[#D9E0EA] bg-white px-6 py-14 text-center">
          <p className="text-sm text-[#E11D48]">{erro}</p>
          <Button variant="outline" className="mt-4" onClick={() => void recarregar()}>
            Tentar de novo
          </Button>
        </div>
      );
    }
    if (lista.length === 0) return <>{vazio}</>;
    return (
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {lista.map((indicador) => (
          <CartaoIndicador
            key={indicador.id}
            indicador={indicador}
            apuracoes={porIndicador.get(indicador.id) ?? []}
            meses={mesesPeriodo}
            podeLancar={podeLancarApuracao(sessao, indicador)}
            onAbrir={() => setDetalhe(indicador)}
            onLancar={() => setLancamento(indicador)}
          />
        ))}
      </div>
    );
  }

  return (
    <PanelShell wide>
      <div className="indicadores-page">
        <div className={`mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between ${secao === "resumo-geral" ? "hidden" : ""}`}>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#64748B]">
              Medição
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#1F2937] sm:text-[26px]">
              Indicadores
            </h1>
            <p className="mt-1.5 max-w-3xl text-sm text-[#64748B]">
              Acompanhe o desempenho de cada setor mês a mês. Compare com a meta e com o mês anterior,
              consulte o histórico e, quando a meta não for batida, registre o plano de ação obrigatório.
            </p>
          </div>

        </div>

        <nav
          aria-label="Seções de indicadores"
          data-nav-secoes
          className="mt-6 flex flex-wrap items-center gap-2 rounded-xl border border-[#D9E0EA] bg-white p-1.5"
        >
          {SECOES_INDICADORES.filter(
            (s) => (!soProprio || s.valor === "por-colaborador") && (s.valor !== "importar" || podeGerenciar),
          ).map((s) => {
            const Icone = s.icone;
            const ativa = secao === s.valor;
            return (
              <button
                key={s.valor}
                type="button"
                aria-current={ativa ? "page" : undefined}
                onClick={() => setSecao(s.valor)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  ativa
                    ? "bg-[#1E293B] text-white shadow-sm"
                    : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#1F2937]"
                }`}
              >
                <Icone className="h-4 w-4" />
                {s.rotulo}
              </button>
            );
          })}
          {carregandoTarefas || atualizando ? (
            <div
              role="status"
              className="ml-auto inline-flex items-center gap-2.5 whitespace-nowrap rounded-full border border-[#D9E0EA] bg-[#F8FAFC] px-3.5 py-1.5 text-sm text-[#1E3A8A] shadow-sm"
            >
              <RefreshCw className="h-4 w-4 animate-spin" />
              <span className="font-medium">
                {progresso.meses
                  ? progresso.mes
                    ? `${progresso.doCache ? "Lendo" : "Baixando"} ${rotuloMesLongo(progresso.mes)} · ${progresso.feitos ?? 0} de ${progresso.meses} meses · ${progresso.carregadas.toLocaleString("pt-BR")} tarefas`
                    : `Baixando acumuladas e sem vencimento · ${progresso.carregadas.toLocaleString("pt-BR")} tarefas`
                  : progresso.total
                    ? `Baixando tarefas… ${progresso.carregadas.toLocaleString("pt-BR")} de ${progresso.total.toLocaleString("pt-BR")}`
                    : `Baixando tarefas… ${progresso.carregadas.toLocaleString("pt-BR")} carregadas`}
              </span>
              {progresso.meses || progresso.total ? (
                <span className="h-1.5 w-28 overflow-hidden rounded-full bg-[#E9EEF5]">
                  <span
                    className="block h-full rounded-full bg-[#1E3A8A] transition-all"
                    style={{ width: `${fracaoDoProgresso(progresso) * 100}%` }}
                  />
                </span>
              ) : null}
            </div>
          ) : null}
        </nav>

        {secao !== "importar" && secao !== "resumo-geral" ? (
        <>
        <div className="mt-6 flex flex-wrap items-end gap-4 rounded-xl border border-[#D9E0EA] bg-white p-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="competencia-indicadores" className="text-xs text-[#64748B]">
              Competência (importação atual)
            </Label>
            <Input
              id="competencia-indicadores"
              type="month"
              value={mesEscolhido}
              onChange={(e) => setMesEscolhido(e.target.value)}
              className="w-[180px]"
            />
          </div>
          {secao === "por-celula" ? (
            <>
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs text-[#64748B]">Célula</Label>
                <Select
                  value={celulaFiltro}
                  onValueChange={(valor) => {
                    setCelulaFiltro(valor);
                    setColaboradorCelulaFiltro("todos");
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[260px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas as células</SelectItem>
                    {celulasVisiveis.map((celula) => (
                      <SelectItem key={celula.id} value={celula.id}>
                        {celula.nome} · {setoresCelula.find((s) => s.id === celula.setorId)?.nome ?? "—"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs text-[#64748B]">Colaborador</Label>
                <Select value={colaboradorCelulaFiltro} onValueChange={setColaboradorCelulaFiltro}>
                  <SelectTrigger className="w-full sm:w-[220px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos da célula</SelectItem>
                    {colaboradoresDaCelula.map((colaborador) => (
                      <SelectItem key={colaborador.id} value={colaborador.nome}>
                        {colaborador.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : null}
          {secao === "por-colaborador" && !soProprio ? (
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs text-[#64748B]">Setor</Label>
              <Select
                value={setorDoColaborador}
                onValueChange={(valor) => {
                  setSetorDoColaborador(valor);
                  setColaboradorFiltro("todos");
                }}
              >
                <SelectTrigger className="w-full sm:w-[220px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {escopo === "setor" ? null : <SelectItem value="todos">Todos os setores</SelectItem>}
                  {setoresDoFiltro.map((setor) => (
                    <SelectItem key={setor} value={setor}>
                      {setor}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          {secao === "por-colaborador" ? (
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs text-[#64748B]">Colaborador</Label>
              <Select
                value={colaboradorFiltro}
                onValueChange={setColaboradorFiltro}
                disabled={soProprio}
              >
                <SelectTrigger className="w-full sm:w-[220px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {soProprio ? null : <SelectItem value="todos">Todos os colaboradores</SelectItem>}
                  {(soProprio ? [meuNomeNasTarefas] : colaboradoresTarefas).filter(Boolean).map((n) => (
                    <SelectItem key={n} value={n}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : secao === "por-setor" ? (
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-[#64748B]">Setor</Label>
            <Select value={setorFiltro} onValueChange={setSetorFiltro}>
              <SelectTrigger className="w-full sm:w-[220px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {escopo === "setor" ? null : <SelectItem value="todos">Todos os setores</SelectItem>}
                {setoresDoFiltro.map((setor) => (
                  <SelectItem key={setor} value={setor}>
                    {setor}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          ) : null}
          <Button variant="outline" onClick={() => void atualizarDados()} disabled={atualizando}>
            <RefreshCw className={`h-4 w-4 ${atualizando ? "animate-spin" : ""}`} />
            {atualizando ? "Atualizando..." : "Atualizar"}
          </Button>
          <Button variant="outline" onClick={exportarRelatorio}>
            <Download className="h-4 w-4" />
            Exportar snapshot
          </Button>
          {podeGerenciar && secao === "por-setor" ? (
            <>
              <Button
                className="bg-rose-600 text-white hover:bg-rose-700"
                disabled={zerando}
                onClick={() => setZerarAlvo("mes")}
              >
                <Trash2 className="h-4 w-4" />
                Zerar Mês
              </Button>
              <Button
                className="bg-rose-600 text-white hover:bg-rose-700"
                disabled={zerando}
                onClick={() => setZerarAlvo("tudo")}
              >
                <Trash2 className="h-4 w-4" />
                Zerar Tudo
              </Button>
            </>
          ) : null}
        </div>
        <ConfirmarDialog
          open={zerarAlvo !== null}
          onOpenChange={(aberto) => {
            if (!aberto && !zerando) setZerarAlvo(null);
          }}
          tom="danger"
          titulo={zerarAlvo === "mes" ? `Zerar ${rotuloMesLongo(mesEscolhido)}?` : "Zerar todas as tarefas?"}
          descricao={
            zerarAlvo === "mes"
              ? `Todas as tarefas da competência de ${rotuloMesLongo(mesEscolhido)} serão apagadas do sistema. Essa ação não pode ser desfeita.`
              : "Todas as tarefas importadas do Gestta serão apagadas do sistema. Indicadores e apurações são mantidos. Essa ação não pode ser desfeita."
          }
          textoConfirmar={zerarAlvo === "mes" ? "Zerar mês" : "Zerar tudo"}
          carregando={zerando}
          onConfirmar={() => void confirmarZerar()}
        />
        <CardsTarefas metricas={metricasTarefas} tarefas={tarefasFiltradas} mes={mesEscolhido} orientacoes={orientacoesNoMes}>
          {secao === "por-setor" && (() => {
            const contagens = contarOcorrenciasDoSetor(ocorrenciasPainel.data ?? [], setorFiltro);
            return (
              <>
                <CardAbertasFechadas
                  titulo="Multas"
                  siglaAbertas="MA"
                  siglaFechadas="MF"
                  abertas={contagens.multas.abertas}
                  fechadas={contagens.multas.fechadas}
                  onClick={() => setOcorrenciasAberto({ sigla: "MT", titulo: "Multas" })}
                />
                <CardAbertasFechadas
                  titulo="Reclamações"
                  siglaAbertas="RC-A"
                  siglaFechadas="RC-F"
                  abertas={contagens.reclamacoes.abertas}
                  fechadas={contagens.reclamacoes.fechadas}
                  onClick={() => setOcorrenciasAberto({ sigla: "RC", titulo: "Reclamações" })}
                />
                <CardAbertasFechadas
                  titulo="Não Conformidades"
                  siglaAbertas="NC-A"
                  siglaFechadas="NC-F"
                  abertas={contagens.nc.abertas}
                  fechadas={contagens.nc.fechadas}
                  onClick={() => setOcorrenciasAberto({ sigla: "NC", titulo: "Não Conformidades" })}
                />
              </>
            );
          })()}
          {mostrarAtendimentos ? (
          <>
            {/* Mesma grade dos cards de tarefas: Atendimentos e Orientação completam a linha. */}
            <button
              type="button"
              onClick={() => setAtendimentosAberto(true)}
              className="block cursor-pointer rounded-xl text-left transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
            >
              <SummaryCard
                label="Atendimentos Realizados"
                value={String(totalAtendimentosMes)}
                valueClass="mt-3 text-[30px] font-semibold leading-none text-[#1F2937] dark:text-white"
                accent="#1F2937"
                footer={
                  colaboradorAtendimento
                    ? "atendimentos do colaborador no mês"
                    : secao === "por-celula"
                      ? "atendimentos da célula no mês"
                      : setoresAtendimentos === null
                      ? "total de atendimentos no mês"
                      : `atendimentos do setor no mês`
                }
              />
            </button>
            <button
              type="button"
              onClick={() => setOrientacaoAberta(true)}
              className="block cursor-pointer rounded-xl text-left transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
            >
              <SummaryCard
                label="Registro de Orientação"
                value={String(orientacoesNoMes)}
                valueClass="mt-3 text-[30px] font-semibold leading-none text-[#1F2937] dark:text-white"
                accent="#1F2937"
                footer="orientações ao cliente no mês"
              />
            </button>
            {mostrarRetrabalho ? (
              <button
                type="button"
                onClick={() => setRetrabalhoAberto(true)}
                className="block cursor-pointer rounded-xl text-left transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
              >
                <SummaryCard
                  label="Retrabalho Escrituração/Conciliação Contábil"
                  value={String(tarefasRetrabalho.length)}
                  valueClass="mt-3 text-[30px] font-semibold leading-none"
                  accent="#9D174D"
                  style={{ color: "#9D174D" }}
                  footer="retrabalhos do Contábil no mês"
                />
              </button>
            ) : null}
          </>
          ) : null}
        </CardsTarefas>
        <OcorrenciasSheet
          aberto={ocorrenciasAberto}
          lista={ocorrenciasAberto ? ocorrenciasDoSetorETipo(ocorrenciasPainel.data ?? [], setorFiltro, ocorrenciasAberto.sigla) : []}
          setorLabel={setorFiltro === "todos" ? "todos os setores" : setorFiltro}
          responsavelSetor={setorFiltro === "todos" ? "—" : gestorDoSetorNoCatalogo(catalogo.colaboradores, setorFiltro)}
          onFechar={() => setOcorrenciasAberto(null)}
        />
        <DetalheTarefasSheet
          aberto={orientacaoAberta ? { chave: "orientacao", label: "Registro de Orientação" } : null}
          tarefas={tarefasOrientacao}
          mes={mesEscolhido}
          onFechar={() => setOrientacaoAberta(false)}
        />
        <DetalheTarefasSheet
          aberto={retrabalhoAberto ? { chave: "total", label: "Retrabalho Escrituração/Conciliação Contábil" } : null}
          tarefas={tarefasRetrabalho}
          mes={mesEscolhido}
          onFechar={() => setRetrabalhoAberto(false)}
        />
        {mostrarAtendimentos ? (
          <DetalheAtendimentosSheet
            aberto={atendimentosAberto}
            linhas={linhasAtendimentos}
            coluna={todosColaboradores || secao === "por-celula" ? "Colaborador" : "Departamento"}
            mes={mesEscolhido}
            onFechar={() => setAtendimentosAberto(false)}
          />
        ) : null}
        <TabelaMetricas
          titulo={secao === "por-setor" ? "Setor" : "Colaborador"}
          grupos={gruposTarefas}
          ocultarVazio={soProprio || (carregandoTarefas && tarefas.length === 0)}
        />
        </>
        ) : null}

        {secao === "por-setor" ? (
        <Tabs value={aba} onValueChange={setAba}>

          <TabsContent value="visao-geral">
            {conteudoLista(listaVisaoGeral, null)}
          </TabsContent>

          <TabsContent value="meu-setor">
            {setorDaSessao === "" ? (
              <div className="mt-4 rounded-2xl border border-[#D9E0EA] bg-white px-6 py-14 text-center">
                <h3 className="text-base font-semibold text-[#1F2937]">Setor não identificado</h3>
                <p className="mt-1.5 text-sm text-[#64748B]">
                  Seu cadastro não tem setor definido, então não há indicadores para lançar aqui. Fale com a
                  Qualidade para ajustar o seu cadastro.
                </p>
              </div>
            ) : (
              <>
                <p className="mt-4 text-[13px] text-[#64748B]">
                  Indicadores do setor <span className="font-semibold text-[#1F2937]">{sessao?.setor}</span>.
                  {atrasadasNoMeuSetor > 0
                    ? ` ${atrasadasNoMeuSetor} apuração(ões) atrasada(s) — passou do dia ${
                        DIA_LIMITE_APURACAO
                      } e o mês anterior segue sem lançamento.`
                    : ""}
                </p>
                {conteudoLista(
                  listaMeuSetor,
                  <EstadoVazioIndicadores
                    podeGerenciar={podeGerenciar}
                    temIndicadores={false}
                    onCriar={() => abrirFormulario(null)}
                    onBiblioteca={() => setBibliotecaAberta(true)}
                  />,
                )}
              </>
            )}
          </TabsContent>

          <TabsContent value="ocorrencias">
            <OcorrenciasIndicadores />
          </TabsContent>
        </Tabs>
        ) : secao === "resumo-geral" ? (
          <ResumoGeral
            tarefas={tarefas}
            ocorrencias={ocorrenciasPainel.data ?? []}
            colaboradores={catalogo.colaboradores}
            setores={setoresDoFiltro.filter((s) => s !== "todos")}
            mesInicial={mesEscolhido}
            setorInicial={setorFiltro !== "todos" ? setorFiltro : (setoresDoFiltro[0] ?? "")}
            atualizando={atualizando}
            onAtualizar={() => void atualizarDados()}
          />
        ) : secao === "importar" && podeGerenciar ? (
          <div className="space-y-6">
            <ImportadorTarefas
              controle={controleImport[0]}
              aoMudarArquivo={marcarArquivo[0]}
              titulo="Tarefas - Gestta"
              descricao="Envie a planilha de tarefas exportada do Gestta (.xlsx). Tarefas já importadas (mesmo Id) não são duplicadas: se algo mudou, como status ou data de conclusão, a tarefa é atualizada."
              totalImportadas={tarefas.length}
              aoConcluir={(r, lista) => {
                setTarefas(lista);
                if (r.mesPredominante) setMesEscolhido(r.mesPredominante);
              }}
            />
            <ImportadorTarefas
              controle={controleImport[1]}
              aoMudarArquivo={marcarArquivo[1]}
              titulo="Tarefas complementares (concluídas de meses anteriores)"
              descricao="Envie o relatório de tarefas concluídas do mês (.xlsx). Todas as linhas contam pela data de conclusão, mesmo com Id repetido; reimportar substitui o período do arquivo."
              atrasadas
              origemRelatorio="complementar"
              totalImportadas={tarefas.length}
              aoConcluir={(_, lista) => setTarefas(lista)}
            />
            <ImportadorTarefas
              controle={controleImport[2]}
              aoMudarArquivo={marcarArquivo[2]}
              titulo="Tarefas acumuladas (abertas / atrasadas / impedimentos)"
              descricao="Envie o Relatório de tarefas atrasadas (.xlsx, tarefas abertas e em impedimento). Substitui apenas as acumuladas da mesma competência do arquivo: os outros meses são mantidos. Todas as linhas entram, inclusive Ids repetidos, e as tarefas que já estavam no Total saem dele."
              atrasadas
              totalImportadas={tarefas.length}
              aoConcluir={(r, lista) => {
                setTarefas(lista);
                if (r.mesCompetencia) setMesEscolhido(r.mesCompetencia);
              }}
            />
            <ImportadorAtendimentos
              mesPadrao={mesEscolhido}
              totalLinhas={atendimentos.length}
              aoConcluir={(lista, porColaborador, mes) => {
                setAtendimentos(lista);
                setAtendimentosColaborador(porColaborador);
                setMesEscolhido(mes);
              }}
            />
            <div className="flex justify-end">
              <Button
                disabled={importandoTudo || !arquivosProntos.some(Boolean)}
                onClick={() => void importarTudo()}
              >
                <Upload className="h-4 w-4" />
                {importandoTudo ? "Importando tudo..." : "Importar tudo"}
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {podeGerenciar ? (
        <>
          <FormularioIndicadorDialog
            aberto={formulario.aberto}
            indicador={formulario.indicador}
            setores={catalogo.setores}
            colaboradores={catalogo.colaboradores}
            onFechar={() => setFormulario({ aberto: false, indicador: null })}
            onSalvo={() => {
              setFormulario({ aberto: false, indicador: null });
              toast.success("Indicador salvo.");
              void recarregar();
            }}
          />
          <BibliotecaModelosDialog
            aberto={bibliotecaAberta}
            modelos={indicadores.filter((i) => i.criadoDeModelo && !i.ativo)}
            carregando={carregando}
            setores={catalogo.setores}
            colaboradores={catalogo.colaboradores}
            onFechar={() => setBibliotecaAberta(false)}
            onAtivado={() => {
              setBibliotecaAberta(false);
              toast.success("Indicador ativado da biblioteca. Confira a meta e o responsável.");
              void recarregar();
            }}
          />
        </>
      ) : null}

      <LancarApuracaoDialog
        aberto={lancamento !== null}
        indicador={lancamento}
        apuracoes={lancamento ? (porIndicador.get(lancamento.id) ?? []) : []}
        onFechar={() => setLancamento(null)}
        onLancado={aposLancamento}
      />

      <PlanoObrigatorioDialog
        aberto={planoPendente !== null}
        indicador={planoPendente?.indicador ?? null}
        apuracao={planoPendente?.apuracao ?? null}
        onCriarPlano={criarPlanoDeAcao}
        onFechar={() => setPlanoPendente(null)}
        onVinculado={() => {
          setPlanoPendente(null);
          toast.success("Plano de ação vinculado ao mês.");
          void recarregar();
        }}
      />

      <DetalheIndicadorDrawer
        indicador={indicadorDetalhe}
        apuracoes={indicadorDetalhe ? (porIndicador.get(indicadorDetalhe.id) ?? []) : []}
        meses={mesesDrawer}
        periodoRotulo={ehPadraoPeriodo ? "últimos 24 meses" : rotuloPeriodoAtual}
        planosPorId={planosPorId}
        podeGerenciar={podeGerenciar}
        podeLancar={!!indicadorDetalhe && podeLancarApuracao(sessao, indicadorDetalhe)}
        onFechar={() => setDetalhe(null)}
        onLancar={(indicador) => setLancamento(indicador)}
        onEditar={(indicador) => abrirFormulario(indicador)}
        onAlternarArquivamento={(indicador, arquivado) => void alternarArquivamento(indicador, arquivado)}
        onFecharMes={(apuracao) => void fecharMes(apuracao)}
        onVincularPlano={(indicador, apuracao) => setPlanoPendente({ indicador, apuracao })}
        onAbrirPlano={abrirPlano}
      />
    </PanelShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Cards por indicador                                                         */
/* -------------------------------------------------------------------------- */

/** Mini-gráfico dos últimos meses com lançamento (linha + linha da meta). */
function SparklineValores({
  indicador,
  apuracoes,
  meses,
}: {
  indicador: Indicador;
  apuracoes: Apuracao[];
  meses: string[];
}) {
  const pontos = meses
    .map((mes) => ({ mes, valor: apuracaoDoMes(apuracoes, mes)?.valorRealizado ?? null }))
    .filter((ponto): ponto is { mes: string; valor: number } => ponto.valor !== null);

  if (pontos.length < 2) {
    return (
      <p className="text-[12px] text-[#94A3B8]">Sem histórico suficiente para o gráfico do período.</p>
    );
  }

  return (
    <div className="h-14 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={pontos} margin={{ top: 6, right: 4, bottom: 0, left: 4 }}>
          <XAxis dataKey="mes" hide />
          <YAxis hide domain={["auto", "auto"]} />
          {indicador.meta !== null ? (
            <ReferenceLine
              y={indicador.meta}
              stroke="currentColor"
              strokeDasharray="3 3"
              className="text-[#94A3B8]"
            />
          ) : null}
          <Line
            type="monotone"
            dataKey="valor"
            stroke="currentColor"
            className="text-[#1E3A8A]"
            strokeWidth={2}
            dot={{ r: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}




interface CartaoProps {
  indicador: Indicador;
  apuracoes: Apuracao[];
  /** Meses do período de exibição (recorte do filtro da página). */
  meses: string[];
  podeLancar: boolean;
  onAbrir: () => void;
  onLancar: () => void;
}

function CartaoIndicador({ indicador, apuracoes, meses, podeLancar, onAbrir, onLancar }: CartaoProps) {
  const noPeriodo = new Set(meses);
  const apuracoesNoPeriodo = apuracoes.filter((a) => noPeriodo.has(a.mesReferencia));
  const ultima = ultimaApuracao(apuracoesNoPeriodo);
  const anterior = ultima ? apuracaoDoMes(apuracoesNoPeriodo, mesAnterior(ultima.mesReferencia)) : null;
  const variacao = calcularVariacao(
    ultima?.valorRealizado ?? null,
    anterior?.valorRealizado ?? null,
    indicador.sentido,
  );
  const atrasada = apuracaoAtrasada(apuracoes);

  return (
    <div className="flex flex-col rounded-2xl border border-[#D9E0EA] bg-white p-4 shadow-sm transition hover:border-[#94A3B8]">
      <button type="button" onClick={onAbrir} className="text-left">
        <p className="text-[15px] font-semibold leading-snug text-[#1F2937]">{indicador.nome}</p>
        <p className="mt-1 text-[12px] text-[#64748B]">
          {indicador.setor || "Sem setor"}
          {indicador.responsavelNome ? ` · ${indicador.responsavelNome}` : ""}
        </p>
      </button>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <StatusApuracaoBadge status={ultima?.status ?? "pendente"} fechado={ultima?.fechado} />
        {indicador.automatico ? <Pill tom="info">Automático</Pill> : null}
        {atrasada ? <SeloAtraso mes={rotuloMes(mesAnteriorRef())} /> : null}
      </div>

      <div className="mt-3">
        <div className="flex items-end justify-between gap-2">
          <p className="text-[24px] font-semibold leading-none text-[#1F2937]">
            {formatarValor(ultima?.valorRealizado ?? null, indicador.unidade)}
          </p>
          <p className="text-[12px] text-[#64748B]">
            meta {formatarValor(ultima?.metaNoMes ?? indicador.meta, indicador.unidade)}
          </p>
        </div>
        <p className="mt-1.5 text-[12px] text-[#94A3B8]">
          {ultima ? `Apurado em ${rotuloMes(ultima.mesReferencia)}` : "Nenhuma apuração lançada"}
        </p>
        <div className="mt-1.5">
          <VariacaoIndicador
            variacao={variacao}
            absoluta={formatarValor(variacao ? Math.abs(variacao.absoluta) : null, indicador.unidade)}
          />
        </div>
      </div>

      <div className="mt-3">
        <SparklineValores indicador={indicador} apuracoes={apuracoes} meses={meses} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#EEF2F7] pt-3">
        <Button size="sm" variant="outline" onClick={onAbrir}>
          Ver histórico
        </Button>
        {podeLancar && indicador.ativo ? (
          <Button size="sm" onClick={onLancar}>
            Lançar apuração
          </Button>
        ) : null}
      </div>
    </div>
  );
}

interface VazioProps {
  podeGerenciar: boolean;
  temIndicadores: boolean;
  onCriar: () => void;
  onBiblioteca: () => void;
}

function EstadoVazioIndicadores({ podeGerenciar, temIndicadores, onCriar, onBiblioteca }: VazioProps) {
  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-[#D9E0EA] bg-white shadow-sm">
      <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF2F7]">
          <BarChart3 className="h-7 w-7 text-[#94A3B8]" />
        </div>
        <h3 className="mt-4 text-base font-semibold text-[#1F2937]">
          {temIndicadores ? "Nenhum indicador neste setor" : "Nenhum indicador cadastrado aqui"}
        </h3>
      </div>
    </div>
  );
}


function Barra({
  rotulo,
  valor,
  cor,
  max,
}: {
  rotulo: string;
  valor: number;
  cor: string;
  max: number;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-[12px]">
        <span className="truncate text-[#334155]">{rotulo}</span>
        <span className="font-semibold text-[#1F2937]">{valor}</span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EEF2F7]">
        <div
          className="h-full rounded-full transition-all"
          style={{
            width: max > 0 ? `${Math.max(4, (valor / max) * 100)}%` : "0%",
            backgroundColor: cor,
          }}
        />
      </div>
    </div>
  );
}

function OcorrenciasIndicadores() {
  const ocorrencias = useAsync(listarOcorrencias, []);
  const tipos = useAsync(listarTipos, []);

  const lista = ocorrencias.data ?? [];
  const porNomeCor = new Map<string, string>();
  for (const t of tipos.data ?? []) porNomeCor.set(t.nome, t.cor);

  const total = lista.length;
  const emAndamento = lista.filter((o) => o.status !== "encerrada").length;
  const encerradas = lista.filter((o) => o.status === "encerrada").length;
  const reabertas = lista.filter((o) => o.reaberturas > 0).length;
  const atrasadas = lista.filter((o) => ocorrenciaAtrasada(o)).length;
  const noPrazo =
    emAndamento > 0 ? Math.round(((emAndamento - atrasadas) / emAndamento) * 100) : 100;
  const reincidencia = total > 0 ? Math.round((reabertas / total) * 100) : 0;

  const porTipo = new Map<string, number>();
  for (const o of lista) porTipo.set(o.tipoNome, (porTipo.get(o.tipoNome) ?? 0) + 1);
  const tiposRecorrentes = [...porTipo.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxTipo = tiposRecorrentes[0]?.[1] ?? 0;

  const barrasStatus = [
    { rotulo: "Em andamento", valor: emAndamento, cor: "#1E3A8A" },
    { rotulo: "Encerradas", valor: encerradas, cor: "#059669" },
    { rotulo: "Reabertas", valor: reabertas, cor: "#D97706" },
    { rotulo: "Atrasadas", valor: atrasadas, cor: "#E11D48" },
  ];
  const maxStatus = Math.max(...barrasStatus.map((b) => b.valor), 1);

  if (ocorrencias.loading) {
    return (
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-[#F1F5F9]" />
        ))}
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-4">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Ocorrências abertas"
          value={String(total)}
          valueClass="mt-3 text-[30px] font-semibold leading-none text-[#1F2937]"
          accent="#1E3A8A"
          footer="desde o início da operação"
        />
        <SummaryCard
          label="Em andamento"
          value={String(emAndamento)}
          valueClass="mt-3 text-[30px] font-semibold leading-none text-[#1E3A8A]"
          accent="#1E3A8A"
          footer={`${atrasadas} atrasada(s) na etapa atual`}
        />
        <SummaryCard
          label="No prazo"
          value={`${noPrazo}%`}
          valueClass="mt-3 text-[30px] font-semibold leading-none text-[#059669]"
          accent="#059669"
          footer="entre as ocorrências em andamento"
        />
        <SummaryCard
          label="Reincidência"
          value={`${reincidencia}%`}
          valueClass={`mt-3 text-[30px] font-semibold leading-none ${
            reincidencia > 0 ? "text-[#D97706]" : "text-[#059669]"
          }`}
          accent={reincidencia > 0 ? "#D97706" : "#059669"}
          footer={`${reabertas} reaberta(s) por ineficácia`}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-xl border border-[#D9E0EA] bg-white p-4">
          <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#94A3B8]">
            <TrainFront className="h-4 w-4" />
            Linha do metrô — situação
          </h3>
          <div className="mt-3 space-y-3">
            {barrasStatus.map((b) => (
              <Barra key={b.rotulo} rotulo={b.rotulo} valor={b.valor} cor={b.cor} max={maxStatus} />
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#D9E0EA] bg-white p-4">
          <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#94A3B8]">
            <AlertTriangle className="h-4 w-4" />
            Tipos mais recorrentes
          </h3>
          {tiposRecorrentes.length === 0 ? (
            <p className="mt-3 text-[13px] text-[#94A3B8]">Nenhuma ocorrência registrada ainda.</p>
          ) : (
            <div className="mt-3 space-y-3">
              {tiposRecorrentes.map(([nome, qtd]) => (
                <Barra
                  key={nome}
                  rotulo={nome}
                  valor={qtd}
                  max={maxTipo}
                  cor={porNomeCor.get(nome) ?? "#1E3A8A"}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}



/** Importa as abas "Por Departamento" e "Por Colaborador" do relatório de atendimentos (substitui o mês do arquivo). */
function ImportadorAtendimentos({
  mesPadrao,
  totalLinhas,
  aoConcluir,
}: {
  mesPadrao: string;
  totalLinhas: number;
  aoConcluir: (lista: AtendimentoDepartamento[], porColaborador: AtendimentoColaborador[], mes: string) => void;
}) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [importando, setImportando] = useState(false);
  const [resumo, setResumo] = useState("");
  const entradaRef = useRef<HTMLInputElement>(null);

  async function importar() {
    if (!arquivo || importando) return;
    setImportando(true);
    setResumo("");
    try {
      const { linhas, colaboradores } = await lerPlanilhaAtendimentos(arquivo);
      if (linhas.length === 0) throw new Error("Nenhum departamento encontrado na planilha.");
      // O mês vem da coluna Competência; sem ela, das datas do nome do arquivo ou do mês da tela.
      const mesPlanilha = mesDoNomeDoArquivo(arquivo.name) || mesPadrao;
      const comMes = linhas.map((l) => ({ ...l, mes: l.mes || mesPlanilha }));
      const colaboradoresComMes = colaboradores.map((l) => ({ ...l, mes: l.mes || mesPlanilha }));
      await importarAtendimentos(comMes);
      // Sem a aba "Por Colaborador", os atendimentos por colaborador do mês continuam como estavam.
      if (colaboradoresComMes.length > 0) await importarAtendimentosColaborador(colaboradoresComMes);
      const meses = [...new Set(comMes.map((l) => l.mes))].sort();
      const total = comMes.reduce((soma, l) => soma + l.total, 0);
      setResumo(`${total} atendimentos em ${meses.map(rotuloMesLongo).join(", ")}.`);
      const mes = meses[meses.length - 1]!;
      const [departamentos, porColaborador] = await Promise.all([
        carregarAtendimentos(),
        carregarAtendimentosColaborador(),
      ]);
      aoConcluir(departamentos, porColaborador, mes);
      setArquivo(null);
      toast.success("Atendimentos importados.");
    } catch (e) {
      avisarErro(e, "Falha ao importar a planilha.");
    } finally {
      setImportando(false);
    }
  }

  return (
    <section className="rounded-xl border border-[#D9E0EA] bg-white p-6">
      <h3 className="text-base font-semibold text-[#1F2937]">Atendimentos realizados</h3>
      <p className="mt-1 text-sm text-[#64748B]">
        Envie o Indicador de Atendimento (.xlsx). Lê a aba &quot;Por Departamento&quot; (colunas Departamento e
        Total) e, se existir, a aba &quot;Por Colaborador&quot; (colunas Colaborador e Total). O mês vem da coluna
        Competência, e reimportar um mês substitui os números dele.
      </p>
      <div
        role="button"
        tabIndex={0}
        onClick={() => entradaRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            entradaRef.current?.click();
          }
        }}
        className="mt-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-10 text-center text-sm text-[#475569] hover:bg-[#F1F5F9]"
      >
        <Upload className="pointer-events-none h-6 w-6 text-[#94A3B8]" />
        <span className="pointer-events-none">
          {arquivo ? arquivo.name : "Clique para escolher o arquivo"}
        </span>
        <input
          ref={entradaRef}
          type="file"
          accept=".xlsx,.xls"
          className="sr-only"
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
        />
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button disabled={!arquivo || importando} onClick={() => void importar()}>
          <Upload className="h-4 w-4" />
          {importando ? "Importando..." : "Importar atendimentos"}
        </Button>
        <span className="text-sm text-[#64748B]">{totalLinhas} linhas já importadas</span>
      </div>
      {resumo ? <p className="mt-4 text-sm text-[#475569]">{resumo}</p> : null}
    </section>
  );
}

function ImportadorTarefas({
  titulo,
  descricao,
  totalImportadas,
  aoConcluir,
  atrasadas = false,
  origemRelatorio = "acumulada",
  controle,
  aoMudarArquivo,
}: {
  atrasadas?: boolean;
  origemRelatorio?: "complementar" | "acumulada";
  controle?: MutableRefObject<(() => Promise<void>) | null>;
  aoMudarArquivo?: (temArquivo: boolean) => void;
  titulo: string;
  descricao: string;
  totalImportadas: number;
  aoConcluir: (r: ResultadoImportacao, lista: TarefaGestta[]) => void;
}) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const entradaRef = useRef<HTMLInputElement>(null);
  // Evita que o navegador abra o arquivo se ele for solto fora da área.
  useEffect(() => {
    const bloquear = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    window.addEventListener("dragover", bloquear);
    window.addEventListener("drop", bloquear);
    return () => {
      window.removeEventListener("dragover", bloquear);
      window.removeEventListener("drop", bloquear);
    };
  }, []);
  const [arrastando, setArrastando] = useState(false);
  const [importando, setImportando] = useState(false);
  const [progresso, setProgresso] = useState<{ etapa: string; valor: number } | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null);

  async function importar() {
    if (!arquivo || importando) return;
    setImportando(true);
    setResultado(null);
    setProgresso({ etapa: "Lendo a planilha...", valor: 5 });
    try {
      const { tarefas: lidas, duplicadasNoArquivo } = await (atrasadas ? (a: File) => lerPlanilhaAtrasadas(a, origemRelatorio) : lerPlanilhaTarefas)(arquivo);
      if (lidas.length === 0) throw new Error("Nenhuma tarefa encontrada na planilha.");
      setProgresso({ etapa: `Verificando ${lidas.length} tarefas já importadas...`, valor: 15 });
      const r = await importarTarefas(lidas, duplicadasNoArquivo, (feito, total) =>
        setProgresso({
          etapa: `Gravando tarefas: ${feito} de ${total}`,
          valor: 20 + (total === 0 ? 70 : Math.round((feito / total) * 70)),
        }),
        atrasadas,
      );
      setProgresso({ etapa: "Atualizando os números...", valor: 95 });
      setResultado(r);
      // Importação do Gestta já atualizou a cópia local: não baixa o banco inteiro de novo.
      const listaLocal = r.cacheAtualizado ? tarefasEmCache() : null;
      aoConcluir(
        r,
        listaLocal ??
          (await carregarTarefas((feitas, total) =>
            setProgresso({
              etapa: `Atualizando os números: ${feitas} de ${total} tarefas`,
              valor: 95 + Math.round((total === 0 ? 1 : feitas / total) * 4),
            }),
          )),
      );
      setArquivo(null);
      toast.success("Importação concluída.");
    } catch (e) {
      avisarErro(e, "Falha ao importar a planilha.");
    } finally {
      setImportando(false);
      setProgresso(null);
    }
  }

  const importarRef = useRef(importar);
  importarRef.current = importar;
  useEffect(() => {
    if (!controle) return;
    controle.current = () => importarRef.current();
    return () => {
      controle.current = null;
    };
  }, [controle]);
  useEffect(() => {
    aoMudarArquivo?.(arquivo !== null);
  }, [arquivo, aoMudarArquivo]);

  return (
    <section className="rounded-xl border border-[#D9E0EA] bg-white p-6">
      <h3 className="text-base font-semibold text-[#1F2937]">{titulo}</h3>
      <p className="mt-1 text-sm text-[#64748B]">{descricao}</p>
      <div
        role="button"
        tabIndex={0}
        onClick={() => entradaRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            entradaRef.current?.click();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setArrastando(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = "copy";
          setArrastando(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setArrastando(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setArrastando(false);
          const f = e.dataTransfer.files?.[0];
          if (!f) return;
          if (!/\.(xlsx|xls|csv)$/i.test(f.name)) {
            toast.error("Envie um arquivo .xlsx, .xls ou .csv.");
            return;
          }
          setArquivo(f);
        }}
        className={`mt-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center text-sm text-[#475569] hover:bg-[#F1F5F9] ${
          arrastando ? "border-[#2563EB] bg-[#EFF6FF]" : "border-[#CBD5E1] bg-[#F8FAFC]"
        }`}
      >
        <Upload className="pointer-events-none h-6 w-6 text-[#94A3B8]" />
        <span className="pointer-events-none">
          {arquivo ? arquivo.name : "Arraste o arquivo aqui ou clique para escolher"}
        </span>
        <input
          ref={entradaRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="sr-only"
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
        />
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button disabled={!arquivo || importando} onClick={() => void importar()}>
          <Upload className="h-4 w-4" />
          {importando ? "Importando..." : "Importar tarefas"}
        </Button>
        <span className="text-sm text-[#64748B]">{totalImportadas} tarefas já importadas</span>
      </div>
      {progresso ? (
        <div className="mt-4 max-w-xl">
          <div className="mb-1.5 flex justify-between text-sm text-[#475569]">
            <span>{progresso.etapa}</span>
            <span className="tabular-nums">{progresso.valor}%</span>
          </div>
          <Progress value={progresso.valor} />
        </div>
      ) : null}
      {resultado ? (
        <ul className="mt-4 space-y-1 text-sm text-[#475569]">
          <li>Linhas lidas: {resultado.lidas}</li>
          <li>Novas: {resultado.novas}</li>
          <li>Atualizadas: {resultado.atualizadas}</li>
          <li>Já existiam, sem mudança (ignoradas): {resultado.ignoradas}</li>
          <li>Repetidas dentro do arquivo: {resultado.duplicadasNoArquivo}</li>
        </ul>
      ) : null}
    </section>
  );
}
