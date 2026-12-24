/**
 * Acesso aos dados da estrutura organizacional no Lovable Cloud (Supabase).
 *
 * As tabelas (`empresas`, `setores`, `cargos`, `unidades`, `colaboradores` e
 * `usuarios`) são criadas em `supabase/migrations/20260915030000_org.sql` e
 * `supabase/migrations/20260916000000_empresas.sql`. Estas funções substituem
 * os antigos mocks em memória (`COLABORADORES`, `SETORES`,
 * `CARGOS_POR_SETOR`, `UNIDADES`, `FUNCIONARIOS`).
 */

import { exigirCloud, lovableCloudConfigurado } from "@/integrations/supabase/client";
import type {
  CargoRow,
  ColaboradorRow,
  EmpresaRow,
  SetorRow,
  UnidadeRow,
} from "@/integrations/supabase/db-types";
import type { Colaborador, Funcionario, StatusFuncionario } from "@/lib/dados";

/** `true` quando o Lovable Cloud está configurado (fonte de dados da org). */
export function organizacaoDisponivel(): boolean {
  return lovableCloudConfigurado;
}

export interface CargoConfig {
  id: string;
  nome: string;
}

export interface SetorConfig {
  id: string;
  nome: string;
  cargos: CargoConfig[];
}

/** Telas do menu que uma unidade libera (vazio = sem restrição). */
export interface AcessoUnidade {
  rotas: string[];
}

export interface Unidade {
  id: string;
  nome: string;
  cidade: string;
  acesso: AcessoUnidade;
}

/** Lê o campo `acesso` gravado (objeto JSON); valor inválido vira "sem restrição". */
export function acessoDaUnidade(valor: unknown): AcessoUnidade {
  let bruto = valor;
  if (typeof bruto === "string") {
    try {
      bruto = JSON.parse(bruto);
    } catch {
      return { rotas: [] };
    }
  }
  const rotas = (bruto as { rotas?: unknown } | null)?.rotas;
  return { rotas: Array.isArray(rotas) ? rotas.filter((r): r is string => typeof r === "string") : [] };
}

/** Empresa e filial exibidas na barra superior do painel. */
export interface Empresa {
  id: string;
  nome: string;
  filial: string;
}

export function traduzErro(erro: unknown): Error {
  if (erro && typeof erro === "object" && "message" in erro) {
    return new Error(String((erro as { message: unknown }).message));
  }
  return new Error("Não foi possível concluir a operação. Tente novamente.");
}

/** Indica que a tabela ainda não existe no Cloud (migration não aplicada). */
export function tabelaAusente(erro: unknown): boolean {
  if (!erro || typeof erro !== "object") return false;
  const info = erro as { code?: unknown; message?: unknown };
  const codigo = typeof info.code === "string" ? info.code : "";
  const mensagem = typeof info.message === "string" ? info.message : "";
  return codigo === "42P01" || codigo === "PGRST205" || mensagem.includes("does not exist");
}

/** Conta as linhas de uma tabela de ciência/visualização por e-mail de usuário. */
async function contarPopPorEmail(
  tabela: "pop_leituras" | "pop_visualizacoes",
): Promise<Map<string, number>> {
  const client = exigirCloud();
  // O Supabase devolve no máximo 1000 linhas por consulta: lemos em páginas para contar tudo.
  const TAMANHO_PAGINA = 1000;
  const mapa = new Map<string, number>();
  for (let inicio = 0; ; inicio += TAMANHO_PAGINA) {
    const { data, error } = await client
      .from(tabela)
      .select("pop_id,usuario_email")
      .order("pop_id", { ascending: true })
      .order("usuario_email", { ascending: true })
      .range(inicio, inicio + TAMANHO_PAGINA - 1);
    if (error) {
      if (tabelaAusente(error)) return new Map();
      throw traduzErro(error);
    }
    for (const linha of data ?? []) {
      const email = linha.usuario_email.trim().toLowerCase();
      mapa.set(email, (mapa.get(email) ?? 0) + 1);
    }
    if ((data ?? []).length < TAMANHO_PAGINA) break;
  }
  return mapa;
}

function novoId(prefixo: string): string {
  return `${prefixo}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function setorDoRow(row: Pick<SetorRow, "id" | "nome">): { id: string; nome: string } {
  return { id: row.id, nome: row.nome };
}

function cargoDoRow(row: CargoRow): CargoConfig {
  return { id: row.id, nome: row.nome };
}

function unidadeDoRow(row: Pick<UnidadeRow, "id" | "nome" | "cidade"> & { acesso?: unknown }): Unidade {
  return { id: row.id, nome: row.nome, cidade: row.cidade, acesso: acessoDaUnidade(row.acesso) };
}

function empresaDoRow(row: EmpresaRow): Empresa {
  return { id: row.id, nome: row.nome, filial: row.filial };
}

function colaboradoraDoRow(
  row: Pick<
    ColaboradorRow,
    | "id"
    | "nome"
    | "cargo"
    | "email"
    | "unidade"
    | "cidade"
    | "setor"
    | "nivel_acesso"
    | "grupos"
    | "exclusao"
    | "perm_adicionar_documentos"
    | "perm_modificar_documentos"
    | "perm_excluir_documentos"
    | "perm_excluir_planos"
    | "setores_liderados"
    | "setores_adicionais"
  > & { status?: string | null },
): Colaborador {
  return {
    status: row.status === "Inativo" ? "Inativo" : "Ativo",
    id: row.id,
    nome: row.nome,
    cargo: row.cargo,
    email: row.email,
    unidade: row.unidade,
    cidade: row.cidade,
    setor: row.setor,
    nivelAcesso: row.nivel_acesso,
    grupos: row.grupos,
    exclusao: row.exclusao,
    permAdicionarDocumentos: row.perm_adicionar_documentos,
    permModificarDocumentos: row.perm_modificar_documentos,
    permExcluirDocumentos: row.perm_excluir_documentos,
    permExcluirPlanos: row.perm_excluir_planos,
    setoresLiderados: row.setores_liderados ?? [],
    setoresAdicionais: row.setores_adicionais ?? [],
  };
}

function funcionarioDoRow(
  row: Pick<
    ColaboradorRow,
    "id" | "nome" | "email" | "cargo" | "setor" | "status" | "ultimo_acesso"
  >,
): Funcionario {
  return {
    id: row.id,
    nome: row.nome,
    email: row.email,
    cargo: row.cargo,
    setor: row.setor,
    status: (row.status === "Inativo" ? "Inativo" : "Ativo") as StatusFuncionario,
    ultimoAcesso: row.ultimo_acesso,
    processosVisualizados: 0,
    processosLidos: 0,
  };
}

function colaboradorParaInsercao(dados: Colaborador): {
  id: string;
  nome: string;
  email: string;
  cargo: string;
  unidade: string;
  cidade: string;
  setor: string;
  nivel_acesso: string;
  grupos: string;
  exclusao: string;
  perm_adicionar_documentos: boolean;
  perm_modificar_documentos: boolean;
  perm_excluir_documentos: boolean;
  perm_excluir_planos: boolean;
  setores_liderados: string[];
  setores_adicionais: string[];
} {
  return {
    id: dados.id,
    nome: dados.nome,
    email: dados.email ?? "",
    cargo: dados.cargo,
    unidade: dados.unidade ?? "Matriz",
    cidade: dados.cidade ?? "",
    setor: dados.setor ?? "",
    nivel_acesso: dados.nivelAcesso ?? "Colaborador",
    grupos: dados.grupos ?? "",
    exclusao: dados.exclusao ?? "Sem acesso",
    perm_adicionar_documentos: dados.permAdicionarDocumentos ?? false,
    perm_modificar_documentos: dados.permModificarDocumentos ?? false,
    perm_excluir_documentos: dados.permExcluirDocumentos ?? false,
    perm_excluir_planos: dados.permExcluirPlanos ?? false,
    setores_liderados: nivelLideraSetores(dados.nivelAcesso) ? (dados.setoresLiderados ?? []) : [],
    setores_adicionais: dados.setoresAdicionais ?? [],
  };
}

function colaboradorParaAtualizacao(dados: Colaborador): {
  nome: string;
  email: string;
  cargo: string;
  unidade: string;
  cidade: string;
  setor: string;
  nivel_acesso: string;
  grupos: string;
  exclusao: string;
  perm_adicionar_documentos: boolean;
  perm_modificar_documentos: boolean;
  perm_excluir_documentos: boolean;
  perm_excluir_planos: boolean;
  setores_liderados: string[];
  setores_adicionais: string[];
  status: "Ativo" | "Inativo";
} {
  return {
    status: dados.status === "Inativo" ? "Inativo" : "Ativo",
    nome: dados.nome,
    email: dados.email ?? "",
    cargo: dados.cargo,
    unidade: dados.unidade ?? "Matriz",
    cidade: dados.cidade ?? "",
    setor: dados.setor ?? "",
    nivel_acesso: dados.nivelAcesso ?? "Colaborador",
    grupos: dados.grupos ?? "",
    exclusao: dados.exclusao ?? "Sem acesso",
    perm_adicionar_documentos: dados.permAdicionarDocumentos ?? false,
    perm_modificar_documentos: dados.permModificarDocumentos ?? false,
    perm_excluir_documentos: dados.permExcluirDocumentos ?? false,
    perm_excluir_planos: dados.permExcluirPlanos ?? false,
    setores_liderados: nivelLideraSetores(dados.nivelAcesso) ? (dados.setoresLiderados ?? []) : [],
    setores_adicionais: dados.setoresAdicionais ?? [],
  };
}

/** Níveis que podem liderar setores (`setores_liderados`): Líder de setor e Gestor da Qualidade. */
function nivelLideraSetores(nivel: string | undefined): boolean {
  return nivel === "Líder de setor" || nivel === "Gestor da Qualidade";
}

/** Relação setor × cargos (estrutura usada na tela de Configurações). */
export async function carregarSetoresECargos(): Promise<SetorConfig[]> {
  const client = exigirCloud();
  const { data: setores, error: erroSetores } = await client
    .from("setores")
    .select("id,nome,ordem,created_at,updated_at")
    .order("ordem", { ascending: true });
  if (erroSetores) throw traduzErro(erroSetores);

  const { data: cargos, error: erroCargos } = await client
    .from("cargos")
    .select("id,setor_id,nome,ordem,created_at,updated_at")
    .order("ordem", { ascending: true });
  if (erroCargos) throw traduzErro(erroCargos);

  const cargosPorSetor = new Map<string, CargoConfig[]>();
  for (const cargo of cargos ?? []) {
    const lista = cargosPorSetor.get(cargo.setor_id) ?? [];
    lista.push(cargoDoRow(cargo));
    cargosPorSetor.set(cargo.setor_id, lista);
  }

  return (setores ?? []).map((setor) => {
    const base = setorDoRow(setor);
    return { ...base, cargos: cargosPorSetor.get(setor.id) ?? [] };
  });
}

/** Lista de unidades cadastradas. */
export async function carregarUnidades(): Promise<Unidade[]> {
  const client = exigirCloud();
  const { data, error } = await client
    .from("unidades")
    .select("id,nome,cidade,acesso,ordem,created_at,updated_at")
    .order("ordem", { ascending: true });
  if (error) {
    // Antes de a migração da coluna `acesso` ser aplicada, a lista segue sem o controle de acesso.
    if (/acesso/i.test(error.message ?? "")) {
      const semAcesso = await client
        .from("unidades")
        .select("id,nome,cidade,ordem,created_at,updated_at")
        .order("ordem", { ascending: true });
      if (semAcesso.error) throw traduzErro(semAcesso.error);
      return (semAcesso.data ?? []).map(unidadeDoRow);
    }
    throw traduzErro(error);
  }
  return (data ?? []).map(unidadeDoRow);
}

/** Grava as telas liberadas para a unidade. */
export async function salvarAcessoUnidade(id: string, acesso: AcessoUnidade): Promise<void> {
  const client = exigirCloud();
  const { error } = await client
    .from("unidades")
    .update({ acesso: { rotas: [...new Set(acesso.rotas)] } } as never)
    .eq("id", id);
  if (error) throw traduzErro(error);
}

/** Cria uma unidade e devolve o registro persistido. */
export async function criarUnidade(nome: string, cidade: string): Promise<Unidade> {
  const client = exigirCloud();
  const limpo = nome.trim();
  if (!limpo) throw new Error("Informe o nome da unidade.");
  const { data, error } = await client
    .from("unidades")
    .insert({ id: novoId("uni"), nome: limpo, cidade: cidade.trim(), ordem: 999 })
    .select("id,nome,cidade")
    .single();
  if (error) throw traduzErro(error);
  if (!data) throw new Error("Não foi possível criar a unidade.");
  return unidadeDoRow(data);
}

/** Edita o nome e/ou a cidade de uma unidade. */
export async function atualizarUnidade(id: string, nome: string, cidade: string): Promise<void> {
  const client = exigirCloud();
  const limpo = nome.trim();
  if (!limpo) throw new Error("Informe o nome da unidade.");
  const { error } = await client
    .from("unidades")
    .update({ nome: limpo, cidade: cidade.trim() })
    .eq("id", id);
  if (error) throw traduzErro(error);
}

/** Remove uma unidade. */
export async function removerUnidade(id: string): Promise<void> {
  const client = exigirCloud();
  const { error } = await client.from("unidades").delete().eq("id", id);
  if (error) throw traduzErro(error);
}

/**
 * Empresa (nome + filial) exibida na barra superior do painel — a de menor
 * `ordem` entre as cadastradas.
 *
 * Devolve `null` quando não há nenhuma empresa cadastrada ou quando o banco
 * não está acessível, para o cabeçalho simplesmente não exibir nada.
 */
export async function carregarEmpresaPrincipal(): Promise<Empresa | null> {
  if (!organizacaoDisponivel()) return null;

  try {
    const client = exigirCloud();
    const { data, error } = await client
      .from("empresas")
      .select("id,nome,filial,ordem,created_at,updated_at")
      .order("ordem", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw traduzErro(error);
    return data ? empresaDoRow(data) : null;
  } catch {
    return null;
  }
}

/** Lista de colaboradores cadastrados no portal. */
export async function carregarColaboradores(): Promise<Colaborador[]> {
  const client = exigirCloud();
  const { data, error } = await client
    .from("colaboradores")
    .select(
      "id,nome,email,cargo,unidade,cidade,setor,nivel_acesso,grupos,exclusao,status,ultimo_acesso,perm_adicionar_documentos,perm_modificar_documentos,perm_excluir_documentos,perm_excluir_planos,setores_liderados,setores_adicionais,created_at,updated_at",
    )
    .order("created_at", { ascending: true });
  if (error) throw traduzErro(error);
  return (data ?? []).map(colaboradoraDoRow);
}

/**
 * Lista de funcionários com situação de acesso e leitura de processos.
 *
 * Os contadores são calculados da origem real do sistema: visualizados =
 * `public.pop_visualizacoes` (aberturas) e lidos = `public.pop_leituras`
 * (ciência registrada), somados por e-mail do colaborador.
 */
export async function carregarFuncionarios(): Promise<Funcionario[]> {
  const client = exigirCloud();
  const { data, error } = await client
    .from("colaboradores")
    .select(
      "id,nome,email,cargo,unidade,cidade,setor,nivel_acesso,grupos,exclusao,status,ultimo_acesso,created_at,updated_at",
    )
    .order("created_at", { ascending: true });
  if (error) throw traduzErro(error);

  const [visualizadosPorEmail, lidosPorEmail] = await Promise.all([
    contarPopPorEmail("pop_visualizacoes"),
    contarPopPorEmail("pop_leituras"),
  ]);

  return (data ?? []).map((row) => {
    const base = funcionarioDoRow(row);
    const email = (row.email ?? "").trim().toLowerCase();
    return {
      ...base,
      processosVisualizados: visualizadosPorEmail.get(email) ?? 0,
      processosLidos: lidosPorEmail.get(email) ?? 0,
    };
  });
}

/** Perfil de visitante: dados organizacionais do colaborador + contadores. */
export interface PerfilColaborador extends Colaborador {
  status: StatusFuncionario;
  /** Data e hora do último acesso (ISO). `null` quando nunca acessou. */
  ultimoAcesso: string | null;
  processosVisualizados: number;
  processosLidos: number;
}

/** Conta visualizações/leituras de processos vinculadas a um e-mail específico. */
async function contarPopsPorEmail(
  tabela: "pop_leituras" | "pop_visualizacoes",
  email: string,
): Promise<number> {
  const client = exigirCloud();
  const { count, error } = await client
    .from(tabela)
    .select("usuario_email", { count: "exact", head: true })
    .eq("usuario_email", email);
  if (error) {
    if (tabelaAusente(error)) return 0;
    throw traduzErro(error);
  }
  return count ?? 0;
}

/**
 * Perfil público de um colaborador para a tela de visitar perfis: dados
 * organizacionais (cargo, setor, unidade, e-mail) mais a situação de acesso
 * e os contadores de visualização/leitura de processos. Devolve `null`
 * quando não existe colaborador com o id informado.
 */
export async function carregarPerfilColaborador(id: string): Promise<PerfilColaborador | null> {
  if (!organizacaoDisponivel()) return null;
  const client = exigirCloud();
  const { data, error } = await client
    .from("colaboradores")
    .select(
      "id,nome,email,cargo,unidade,cidade,setor,nivel_acesso,grupos,exclusao,status,ultimo_acesso,perm_adicionar_documentos,perm_modificar_documentos,perm_excluir_documentos,perm_excluir_planos,setores_liderados,setores_adicionais",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw traduzErro(error);
  if (!data) return null;

  const base = colaboradoraDoRow(data);
  const email = (data.email ?? "").trim().toLowerCase();
  const [processosVisualizados, processosLidos] = email
    ? await Promise.all([
        contarPopsPorEmail("pop_visualizacoes", email),
        contarPopsPorEmail("pop_leituras", email),
      ])
    : [0, 0];

  return {
    ...base,
    status: (data.status === "Inativo" ? "Inativo" : "Ativo") as StatusFuncionario,
    ultimoAcesso: data.ultimo_acesso,
    processosVisualizados,
    processosLidos,
  };
}

/** Cria um colaborador no banco e devolve o registro persistido. */
export async function criarColaborador(dados: Colaborador): Promise<Colaborador> {
  const client = exigirCloud();
  const { data, error } = await client
    .from("colaboradores")
    .insert(colaboradorParaInsercao({ ...dados, id: dados.id || novoId("col") }))
    .select(
      "id,nome,email,cargo,unidade,cidade,setor,nivel_acesso,grupos,exclusao,perm_adicionar_documentos,perm_modificar_documentos,perm_excluir_documentos,perm_excluir_planos,setores_liderados,setores_adicionais",
    )
    .single();
  if (error) throw traduzErro(error);
  if (!data) throw new Error("Não foi possível criar o colaborador.");
  return colaboradoraDoRow(data);
}

/** Atualiza um colaborador no banco e devolve o registro persistido. */
export async function atualizarColaborador(dados: Colaborador): Promise<Colaborador> {
  const client = exigirCloud();
  const { data, error } = await client
    .from("colaboradores")
    .update(colaboradorParaAtualizacao(dados))
    .eq("id", dados.id)
    .select(
      "id,nome,email,cargo,unidade,cidade,setor,nivel_acesso,grupos,exclusao,status,perm_adicionar_documentos,perm_modificar_documentos,perm_excluir_documentos,perm_excluir_planos,setores_liderados,setores_adicionais",
    )
    .single();
  if (error) throw traduzErro(error);
  if (!data) throw new Error("Colaborador não encontrado.");
  // Desativar bloqueia o login (auth.ts recusa usuarios.ativo = false); reativar libera de novo.
  const { error: erroLogin } = await client
    .from("usuarios")
    .update({ ativo: data.status !== "Inativo" })
    .eq("colaborador_id", dados.id);
  if (erroLogin) throw traduzErro(erroLogin);
  return colaboradoraDoRow(data);
}

/** Cria um setor e devolve a estrutura com a lista de cargos vazia. */
export async function criarSetor(nome: string): Promise<SetorConfig> {
  const client = exigirCloud();
  const limpo = nome.trim();
  if (!limpo) throw new Error("Informe o nome do setor.");
  const { data, error } = await client
    .from("setores")
    .insert({ id: novoId("setor"), nome: limpo, ordem: 999 })
    .select("id,nome")
    .single();
  if (error) throw traduzErro(error);
  if (!data) throw new Error("Não foi possível criar o setor.");
  return { id: data.id, nome: data.nome, cargos: [] };
}

/** Renomeia um setor. */
export async function renomearSetor(setorId: string, nome: string): Promise<void> {
  const client = exigirCloud();
  const limpo = nome.trim();
  if (!limpo) throw new Error("Informe o nome do setor.");
  const { error } = await client.from("setores").update({ nome: limpo }).eq("id", setorId);
  if (error) throw traduzErro(error);
}

/** Remove um setor (cargos associados são removidos em cascata). */
export async function removerSetor(setorId: string): Promise<void> {
  const client = exigirCloud();
  const { error } = await client.from("setores").delete().eq("id", setorId);
  if (error) throw traduzErro(error);
}

/**
 * Permissões concedidas ao setor inteiro (`setores.permissoes`), indexadas pelo id.
 * Se a coluna ainda não existir no banco, devolve vazio: a tela segue funcionando.
 */
export async function lerPermissoesSetores(): Promise<Record<string, { verTodosPops: boolean }>> {
  const client = exigirCloud();
  try {
    const { data, error } = await client.from("setores").select("id,permissoes");
    if (error) throw error;
    const mapa: Record<string, { verTodosPops: boolean }> = {};
    for (const linha of data ?? []) {
      const perm = (linha.permissoes ?? {}) as Record<string, unknown>;
      mapa[linha.id] = { verTodosPops: perm.ver_todos_pops === true };
    }
    return mapa;
  } catch {
    return {};
  }
}

/** Liga ou desliga "Visualizar todos os POPs" para todo o setor. */
export async function salvarVerTodosPopsDoSetor(setorId: string, verTodosPops: boolean): Promise<void> {
  const client = exigirCloud();
  const { error } = await client
    .from("setores")
    .update({ permissoes: { ver_todos_pops: verTodosPops } })
    .eq("id", setorId);
  if (error) throw traduzErro(error);
}

/** Cria um cargo dentro de um setor e devolve o setor atualizado. */
export async function criarCargo(setorId: string, nome: string): Promise<SetorConfig> {
  const client = exigirCloud();
  const limpo = nome.trim();
  if (!limpo) throw new Error("Informe o nome do cargo.");
  const { error } = await client
    .from("cargos")
    .insert({ id: novoId("cargo"), setor_id: setorId, nome: limpo, ordem: 999 });
  if (error) throw traduzErro(error);
  return setorAposMutacao(setorId);
}

/** Edita um cargo (nome e/ou setor de destino) e devolve o setor atualizado. */
export async function editarCargo(
  cargoId: string,
  setorDestinoId: string,
  nome: string,
): Promise<void> {
  const client = exigirCloud();
  const limpo = nome.trim();
  if (!limpo) throw new Error("Informe o nome do cargo.");
  const { error } = await client
    .from("cargos")
    .update({ nome: limpo, setor_id: setorDestinoId })
    .eq("id", cargoId);
  if (error) throw traduzErro(error);
}

/** Remove um cargo do setor. */
export async function removerCargo(cargoId: string): Promise<void> {
  const client = exigirCloud();
  const { error } = await client.from("cargos").delete().eq("id", cargoId);
  if (error) throw traduzErro(error);
}

/** Recarrega setores + cargos e devolve o setor com o id informado. */
async function setorAposMutacao(setorId: string): Promise<SetorConfig> {
  const setores = await carregarSetoresECargos();
  const setor = setores.find((item) => item.id === setorId);
  if (!setor) throw new Error("Setor não encontrado.");
  return setor;
}

/**
 * Exclui o cadastro do colaborador e o login dele (`usuarios`), para não sobrar
 * acesso ao portal. O banco recusa a exclusão do Desenvolvedor do Sistema.
 */
export async function excluirColaborador(colaboradorId: string): Promise<void> {
  const client = exigirCloud();
  const { error: erroLogin } = await client
    .from("usuarios")
    .delete()
    .eq("colaborador_id", colaboradorId);
  if (erroLogin) throw traduzErro(erroLogin);
  const { error } = await client.from("colaboradores").delete().eq("id", colaboradorId);
  if (error) throw traduzErro(error);
}


/** Janela em que uma pessoa sem novo sinal ainda conta como online. */
const JANELA_ONLINE_MS = 2 * 60 * 1000;

/** Marca a pessoa como ativa agora (batimento enviado enquanto o portal está aberto). */
export async function registrarPresenca(colaboradorId: string): Promise<void> {
  if (!colaboradorId) return;
  await exigirCloud()
    .from("colaboradores")
    .update({ ultimo_acesso: new Date().toISOString() })
    .eq("id", colaboradorId);
}

/** Online = último sinal de atividade dentro da janela de presença. */
export function estaOnline(ultimoAcesso: string | null | undefined): boolean {
  if (!ultimoAcesso) return false;
  const quando = new Date(ultimoAcesso).getTime();
  return Number.isFinite(quando) && Date.now() - quando < JANELA_ONLINE_MS;
}
