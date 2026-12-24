import { NIVEL_DESENVOLVEDOR_SISTEMA, normalizarSetor, roleDoNivel } from "@/lib/niveis-acesso";
import { acessoDosGrupos, nomesDosGrupos } from "@/lib/grupos-permissoes";
/**
 * Autenticação do painel administrativo.
 *
 * As credenciais ficam no banco do Lovable Cloud (tabela `public.usuarios`,
 * criada em `supabase/migrations/20260915030000_org.sql`). A senha é guardada
 * como hash (SHA-256) com salt por usuário; a validação só compara o hash
 * calculado no navegador.
 */

import { exigirCloud, lovableCloudConfigurado } from "@/integrations/supabase/client";
import type { ColaboradorRow, UsuarioRow } from "@/integrations/supabase/db-types";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { abrirSessaoCloud } from "@/lib/sessao-cloud.functions";

export type UserRole = "admin" | "gestor" | "usuario";

export interface User {
  id: string;
  nome: string;
  email: string;
  role: UserRole;
  cargo: string;
  setor: string;
  ativo: boolean;
  /** Registro organizacional vinculado (`colaboradores.id`). */
  colaboradorId: string;
  /** Nível de acesso herdado do colaborador (`colaboradores.nivel_acesso`). */
  nivelAcesso: string;
  /** Unidade do colaborador. */
  unidade: string;
}

export interface UserSession {
  id: string;
  nome: string;
  email: string;
  role: UserRole;
  cargo: string;
  setor: string;
  /** Registro organizacional vinculado (vazio quando não há colaborador). */
  colaboradorId: string;
  /** Nível de acesso efetivo (vazio para compatibilidade). */
  nivelAcesso: string;
    /** Unidade do colaborador (vazio quando não há vínculo). */
  unidade: string;
  /**
   * Setores extras que um Líder de setor lidera (além do próprio `setor`).
   * Vazio para os demais níveis.
   */
  setoresLiderados: string[];
  /** Grupos personalizados do colaborador (texto, ex.: "CIPA;Comitê de riscos"). */
  grupos: string;
  /** Permite adicionar/criar documentos (POPs e políticas). */
  permAdicionarDocumentos: boolean;
  /** Permite modificar/editar documentos (POPs e políticas). */
  permModificarDocumentos: boolean;
  /** Permite excluir documentos (POPs e políticas). */
  permExcluirDocumentos: boolean;
  /** Permite excluir planos de ação (concedida pelo gestor em Configurações). */
  permExcluirPlanos: boolean;
  /** Aprova POPs e políticas nas etapas de aprovação (concedida por grupo de acesso). */
  permAprovarDocumentos: boolean;
  /** Vê os POPs de todos os setores, inclusive os não publicados (concedida por grupo de acesso). */
  permVerTodosPops: boolean;
  /** Caminhos do menu liberados pelos grupos de acesso da pessoa. */
  rotasDeGrupos: string[];
  /** Telas que a unidade da pessoa libera (null = sem restrição de unidade). */
  acessoUnidade?: { rotas: string[] } | null;
  /** Acesso e edição de Configurações (permissão `adm_configuracoes` do colaborador). */
  permissaoConfiguracoes: boolean;
  loginAt: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Desenvolvedor do Sistema",
  gestor: "Gestor da Qualidade",
  usuario: "Usuário",
};

/** Rótulos exibidos na página Meu Perfil. */
export const ROLE_PERFIL_LABELS: Record<UserRole, string> = {
  admin: "Desenvolvedor do Sistema",
  gestor: "Gestor da Qualidade",
  usuario: "Colaborador",
};

const SESSION_KEY = "quality-gateway:session";

function isValidRole(role: unknown): role is UserRole {
  return typeof role === "string" && Object.prototype.hasOwnProperty.call(ROLE_LABELS, role);
}

function readSession(): UserSession | null {
  // localStorage não existe no servidor (SSR) — sempre null por lá.
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserSession> | null;
    if (!parsed?.email || !isValidRole(parsed.role)) return null;
    return {
      id: parsed.id ?? "",
      nome: parsed.nome ?? "",
      email: parsed.email,
      role: parsed.role,
      cargo: parsed.cargo ?? "",
      setor: parsed.setor ?? "",
      colaboradorId: parsed.colaboradorId ?? "",
      nivelAcesso: parsed.nivelAcesso ?? "",
      unidade: parsed.unidade ?? "",
      setoresLiderados: Array.isArray(parsed.setoresLiderados) ? parsed.setoresLiderados : [],
      grupos: parsed.grupos ?? "",
      permAdicionarDocumentos: parsed.permAdicionarDocumentos ?? false,
      permModificarDocumentos: parsed.permModificarDocumentos ?? false,
      permExcluirDocumentos: parsed.permExcluirDocumentos ?? false,
      permExcluirPlanos: parsed.permExcluirPlanos ?? false,
      permAprovarDocumentos: parsed.permAprovarDocumentos ?? false,
      permVerTodosPops: parsed.permVerTodosPops ?? false,
      rotasDeGrupos: Array.isArray(parsed.rotasDeGrupos) ? parsed.rotasDeGrupos : [],
      acessoUnidade: Array.isArray(parsed.acessoUnidade?.rotas) ? parsed.acessoUnidade : null,
      permissaoConfiguracoes: parsed.permissaoConfiguracoes ?? false,
      loginAt: parsed.loginAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/** Devolve a sessão ativa (persistida no navegador) ou `null`. */
export function getSession(): UserSession | null {
  return readSession();
}

export function isAuthenticated(): boolean {
  return readSession() !== null;
}

export function isAdminSession(session: UserSession | null): boolean {
  return session?.role === "admin";
}

/**
 * Re-sincroniza a sessão persistida com o vínculo organizacional atual do
 * colaborador: cargo, setor, nível de acesso e as permissões de documentos.
 * Chamado ao abrir o painel para valer, sem novo login, mudanças feitas em
 * Configurações (ex.: troca de setor ou revogação de permissões).
 *
 * Devolve a sessão vigente (renovada quando há vínculo, original caso
 * contrário) ou `null` quando não há sessão ativa.
 */
export async function atualizarSessao(): Promise<UserSession | null> {
  const atual = readSession();
  if (!atual) return null;
  if (!lovableCloudConfigurado) return atual;
  try {
    const client = exigirCloud();
    // Sem sessão do Lovable Cloud o banco não sabe quem é a pessoa: pede novo login.
    const { data: cloud } = await client.auth.getSession();
    if (!cloud.session) return null;
    const colaborador = await buscarColaboradorVinculado(client, {
      id: atual.id,
      email: atual.email,
      colaboradorId: atual.colaboradorId,
    });
    if (!colaborador) return atual;
    const renovada: UserSession = {
      ...atual,
      colaboradorId: colaborador.id,
      nome: colaborador.nome || atual.nome,
      email: atual.email,
      cargo: colaborador.cargo || atual.cargo,
      setor: colaborador.setor || atual.setor,
      unidade: colaborador.unidade || atual.unidade,
      nivelAcesso: colaborador.nivel_acesso || atual.nivelAcesso,
      role: colaborador.nivel_acesso ? roleDoNivel(colaborador.nivel_acesso) : atual.role,
      setoresLiderados: colaborador.setores_liderados ?? [],
      // Grupos de acesso valem sem re-login: a pessoa pode ter entrado no grupo depois do último login.
      grupos: colaborador.grupos ?? atual.grupos,
      permAdicionarDocumentos: colaborador.perm_adicionar_documentos,
      permModificarDocumentos: colaborador.perm_modificar_documentos,
      permExcluirDocumentos: colaborador.perm_excluir_documentos,
      permExcluirPlanos: colaborador.perm_excluir_planos,
    };
    const comGrupos = await aplicarGruposNaSessao(client, renovada);
    persistirSession(comGrupos);
    return comGrupos;
  } catch {
    return atual;
  }
}

export async function hashSenha(senha: string, salt: string): Promise<string> {
  if (typeof crypto === "undefined" || !crypto?.subtle) {
    throw new Error("A autenticação exige um navegador com suporte a Web Crypto (HTTPS).");
  }
  const dados = new TextEncoder().encode(`${salt}:${senha}`);
  const digest = await crypto.subtle.digest("SHA-256", dados);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function buildSession(
  user: Pick<
    User,
    | "id"
    | "nome"
    | "email"
    | "role"
    | "cargo"
    | "setor"
    | "colaboradorId"
    | "nivelAcesso"
    | "unidade"
  >,
): UserSession {
  return {
    id: user.id,
    nome: user.nome,
    email: user.email,
    role: user.role,
    cargo: user.cargo,
    setor: user.setor,
    colaboradorId: user.colaboradorId,
    nivelAcesso: user.nivelAcesso,
    unidade: user.unidade,
    setoresLiderados: [],
    grupos: "",
    permAdicionarDocumentos: false,
    permModificarDocumentos: false,
    permExcluirDocumentos: false,
    permExcluirPlanos: false,
    permAprovarDocumentos: false,
    permVerTodosPops: false,
    rotasDeGrupos: [],
    permissaoConfiguracoes: false,
    loginAt: new Date().toISOString(),
  };
}

/** Lê a permissão `adm_configuracoes` do colaborador em `colaboradores.permissoes_extras`. */
async function lerPermissaoConfiguracoes(
  client: SupabaseClient<Database>,
  colaboradorId: string,
): Promise<boolean> {
  if (!colaboradorId) return false;
  try {
    const { data, error } = await client
      .from("colaboradores")
      .select("permissoes_extras")
      .eq("id", colaboradorId)
      .maybeSingle();
    if (error) throw error;
    const extras = data?.permissoes_extras;
    return extras !== null && typeof extras === "object" && (extras as Record<string, unknown>).adm_configuracoes === true;
  } catch {
    return false;
  }
}

/**
 * Soma às permissões da sessão o acesso dos grupos em que a pessoa está
 * (`colaboradores.grupos`) e a permissão de Configurações. Não bloqueia o login: se
 * uma consulta falhar, a sessão segue só com o acesso individual.
 */
/** Telas liberadas para a unidade da pessoa (pelo nome). Sem unidade ou sem restrição: null. */
async function lerAcessoDaUnidade(
  client: SupabaseClient<Database>,
  nomeUnidade: string,
): Promise<{ rotas: string[] } | null> {
  if (!nomeUnidade) return null;
  try {
    const { data, error } = await client.from("unidades").select("nome,acesso").eq("nome", nomeUnidade).maybeSingle();
    if (error || !data) return null;
    const rotas = (data.acesso as { rotas?: unknown } | null)?.rotas;
    // Lista vazia ou ausente = sem restrição.
    return Array.isArray(rotas) && rotas.length > 0
      ? { rotas: rotas.filter((r): r is string => typeof r === "string") }
      : null;
  } catch {
    return null;
  }
}

/** Indica se o setor da pessoa tem "Visualizar todos os POPs" (permissão do próprio setor). */
async function lerVerTodosPopsDoSetor(
  client: SupabaseClient<Database>,
  nomeSetor: string,
): Promise<boolean> {
  const alvo = normalizarSetor(nomeSetor);
  if (!alvo) return false;
  try {
    const { data, error } = await client.from("setores").select("nome,permissoes");
    if (error) throw error;
    const linha = (data ?? []).find((setor) => normalizarSetor(setor.nome) === alvo);
    const perm = (linha?.permissoes ?? {}) as Record<string, unknown>;
    return perm.ver_todos_pops === true;
  } catch {
    return false;
  }
}

async function aplicarGruposNaSessao(
  client: SupabaseClient<Database>,
  sessao: UserSession,
): Promise<UserSession> {
  const permissaoConfiguracoes = await lerPermissaoConfiguracoes(client, sessao.colaboradorId);
  const acessoUnidade = await lerAcessoDaUnidade(client, sessao.unidade);
  const verTodosPopsDoSetor = await lerVerTodosPopsDoSetor(client, sessao.setor);
  const comConfiguracoes = {
    ...sessao,
    permissaoConfiguracoes,
    acessoUnidade,
    permVerTodosPops: sessao.permVerTodosPops || verTodosPopsDoSetor,
  };
  const nomes = nomesDosGrupos(sessao.grupos).map((nome) => nome.toLowerCase());
  if (nomes.length === 0) return { ...comConfiguracoes, rotasDeGrupos: [] };
  try {
    const { data, error } = await client.from("grupos_acessos").select("nome,modulos_perm");
    if (error) throw error;
    const modulos = (data ?? [])
      .filter((grupo) => nomes.includes(grupo.nome.trim().toLowerCase()))
      .map((grupo) => grupo.modulos_perm);
    const acesso = acessoDosGrupos(modulos);
    return {
      ...comConfiguracoes,
      permAdicionarDocumentos: sessao.permAdicionarDocumentos || acesso.permissoes.perm_adicionar_documentos,
      permModificarDocumentos: sessao.permModificarDocumentos || acesso.permissoes.perm_modificar_documentos,
      permExcluirDocumentos: sessao.permExcluirDocumentos || acesso.permissoes.perm_excluir_documentos,
      permExcluirPlanos: sessao.permExcluirPlanos || acesso.permissoes.perm_excluir_planos,
      permAprovarDocumentos: sessao.permAprovarDocumentos || acesso.permissoes.perm_aprovar_documentos,
      permVerTodosPops: comConfiguracoes.permVerTodosPops || acesso.permissoes.perm_ver_todos_pops,
      permissaoConfiguracoes: comConfiguracoes.permissaoConfiguracoes || acesso.permissoes.adm_configuracoes,
      rotasDeGrupos: acesso.rotas,
    };
  } catch {
    return { ...comConfiguracoes, rotasDeGrupos: [] };
  }
}

function usuarioDoRow(
  row: Pick<
    UsuarioRow,
    "id" | "nome" | "email" | "senha_salt" | "senha_hash" | "role" | "cargo" | "setor" | "ativo"
  > & {
    colaborador_id?: string | null;
  },
): User {
  return {
    id: row.id,
    nome: row.nome,
    email: row.email,
    role: isValidRole(row.role) ? row.role : "usuario",
    cargo: row.cargo,
    setor: row.setor,
    ativo: row.ativo,
    colaboradorId: row.colaborador_id ?? "",
    nivelAcesso: "",
    unidade: "",
  };
}

/** Nível mínimo dado ao role quando o colaborador não informa nível. */
function nivelPorRole(role: UserRole): string {
  if (role === "admin") return NIVEL_DESENVOLVEDOR_SISTEMA;
  if (role === "gestor") return "Gestor da Qualidade";
  return "Colaborador";
}

/**
 * Busca o colaborador vinculado ao usuário: primeiro pelo `colaborador_id`,
 * com fallback pelo e-mail normalizado. Devolve `null` quando não há vínculo.
 */
async function buscarColaboradorVinculado(
  client: SupabaseClient<Database>,
  usuario: { id: string; email: string; colaboradorId: string },
): Promise<Pick<
  ColaboradorRow,
  | "id"
  | "nome"
  | "email"
  | "cargo"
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
> | null> {
  if (usuario.colaboradorId) {
    const { data } = await client
      .from("colaboradores")
      .select(
        "id,nome,email,cargo,unidade,cidade,setor,nivel_acesso,grupos,exclusao,perm_adicionar_documentos,perm_modificar_documentos,perm_excluir_documentos,perm_excluir_planos,setores_liderados",
      )
      .eq("id", usuario.colaboradorId)
      .maybeSingle();
    if (data) return data;
  }
  const email = usuario.email.trim().toLowerCase();
  if (!email) return null;
  const { data } = await client
    .from("colaboradores")
    .select(
      "id,nome,email,cargo,unidade,cidade,setor,nivel_acesso,grupos,exclusao,perm_adicionar_documentos,perm_modificar_documentos,perm_excluir_documentos,perm_excluir_planos,setores_liderados",
    )
    .eq("email", email)
    .maybeSingle();
  return data ?? null;
}

function persistirSession(session: UserSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

/**
 * Valida as credenciais contra o banco do Lovable Cloud. Precisa de HTTPS/web
 * crypto no navegador para calcular o hash da senha.
 */
export async function login(
  email: string,
  senha: string,
): Promise<{ ok: true; session: UserSession } | { ok: false; error: string }> {
  if (!lovableCloudConfigurado) {
    return {
      ok: false,
      error:
        "Lovable Cloud não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no ambiente.",
    };
  }

  const emailNormalizado = email.trim().toLowerCase();

  try {
    const client = exigirCloud();
    const { data, error } = await client
      .from("usuarios")
      .select("id,nome,email,senha_salt,senha_hash,role,cargo,setor,ativo")
      .eq("email", emailNormalizado)
      .maybeSingle();

    if (error) throw error;
    if (data && !data.ativo) {
      return { ok: false, error: "Este acesso está desativado. Procure o administrador do sistema." };
    }
    if (!data) {
      return {
        ok: false,
        error: "Credenciais inválidas. Verifique o e-mail e a senha ou peça o primeiro acesso ao administrador.",
      };
    }

    const hash = await hashSenha(senha, data.senha_salt);
    if (hash !== data.senha_hash) {
      return {
        ok: false,
        error: "Credenciais inválidas. Verifique o e-mail e a senha e tente novamente.",
      };
    }

    // Abre a sessão do Lovable Cloud: é ela que identifica a pessoa para o banco.
    const cloud = await abrirSessaoCloud({ data: { email: emailNormalizado, senha } });
    if (!cloud.ok) {
      return {
        ok: false,
        error: "Não foi possível abrir a sessão agora. Tente novamente em instantes.",
      };
    }
    const { error: erroSessao } = await client.auth.verifyOtp({
      token_hash: cloud.tokenHash,
      type: "email",
    });
    if (erroSessao) {
      return {
        ok: false,
        error: "Não foi possível abrir a sessão agora. Tente novamente em instantes.",
      };
    }

    const usuario = usuarioDoRow(data);
    const sessionBase = buildSession({
      ...usuario,
      nivelAcesso: nivelPorRole(usuario.role),
    });

    // Mescla o registro organizacional (colaboradores) na sessão, quando houver.
    try {
      const colaborador = await buscarColaboradorVinculado(client, {
        id: usuario.id,
        email: usuario.email,
        colaboradorId: usuario.colaboradorId,
      });
      if (colaborador) {
        sessionBase.colaboradorId = colaborador.id;
        sessionBase.unidade = colaborador.unidade;
        // O registro organizacional (colaboradores) prevalece sobre a fotografia
        // de `usuarios`: cargo, setor e nível de acesso refletem sempre o vínculo
        // atual, mesmo quando o usuário mudou de setor após criar o login.
        if (colaborador.nivel_acesso) {
          sessionBase.nivelAcesso = colaborador.nivel_acesso;
          sessionBase.role = roleDoNivel(colaborador.nivel_acesso);
        }
        if (colaborador.cargo) sessionBase.cargo = colaborador.cargo;
        if (colaborador.setor) sessionBase.setor = colaborador.setor;
        if (usuario.email !== colaborador.email && colaborador.email) {
          sessionBase.email = usuario.email;
        }
                sessionBase.permAdicionarDocumentos = colaborador.perm_adicionar_documentos;
        sessionBase.grupos = colaborador.grupos ?? "";
        sessionBase.permModificarDocumentos = colaborador.perm_modificar_documentos;
        sessionBase.permExcluirDocumentos = colaborador.perm_excluir_documentos;
        sessionBase.permExcluirPlanos = colaborador.perm_excluir_planos;
        sessionBase.setoresLiderados = colaborador.setores_liderados ?? [];
        // Registra o acesso real: alimenta a coluna "Último acesso" de /funcionários.
        try {
          await client
            .from("colaboradores")
            .update({ ultimo_acesso: new Date().toISOString() })
            .eq("id", colaborador.id);
        } catch {
          // Não bloqueia o login se o registro do acesso falhar.
        }
      }
    } catch {
      // Sem vínculo: mantém a sessão com os dados do usuário (compatibilidade).
    }

    const sessaoFinal = await aplicarGruposNaSessao(client, sessionBase);
    persistirSession(sessaoFinal);
    registrarAcessoNoLog("entrou", sessaoFinal);
    return { ok: true, session: sessaoFinal };
  } catch (erro) {
    return {
      ok: false,
      error: motivoDoErro(erro, "Não foi possível validar o acesso."),
    };
  }
}

/** Entrada e saída no log de atividade. Não bloqueia o login nem o logout se falhar. */
function registrarAcessoNoLog(
  acao: "entrou" | "saiu",
  sessao: UserSession | null,
  depois?: () => void,
): void {
  if (!sessao || !lovableCloudConfigurado) {
    depois?.();
    return;
  }
  const ator = sessao.colaboradorId || sessao.id || "";
  try {
    void exigirCloud()
      .from("logs_atividade")
      .insert({
        acao,
        entidade: "sistema",
        entidade_id: ator,
        codigo: "",
        titulo: acao === "entrou" ? "Entrou no sistema" : "Saiu do sistema",
        detalhe: sessao.nome ?? "",
        dados: {},
        ator_id: ator,
        ator_nome: sessao.nome ?? "",
        ator_email: sessao.email ?? "",
      })
      .then(
        () => depois?.(),
        () => depois?.(),
      );
  } catch {
    // Log indisponível: segue normalmente.
    depois?.();
  }
}

export function logout(): void {
  if (typeof window === "undefined") return;
  // Encerra a sessão do Lovable Cloud só depois de gravar a saída no log.
  registrarAcessoNoLog("saiu", getSession(), () => {
    if (!lovableCloudConfigurado) return;
    void exigirCloud()
      .auth.signOut()
      .catch(() => undefined);
  });
  window.localStorage.removeItem(SESSION_KEY);
}

/**
 * Indica se a sessão pode entrar no painel: admins, gestores e qualquer
 * colaborador com nível de acesso definido.
 */
export function rolePodeAcessarPainel(session: UserSession | null): boolean {
  if (!session) return false;
  if (session.role === "admin" || session.role === "gestor") return true;
  return session.nivelAcesso.trim() !== "";
}

/** Traduz erros do banco para uma mensagem que explica o motivo. */
export function motivoDoErro(erro: unknown, padrao: string): string {
  const texto = String((erro as { message?: unknown } | null)?.message ?? erro ?? "");
  if (/row-level security|permission denied|not authorized|jwt/i.test(texto)) {
    return "Você não tem permissão para esta ação ou sua sessão expirou. Entre novamente e tente de novo.";
  }
  if (/duplicate key|already exists|unique/i.test(texto)) {
    return "Já existe um acesso cadastrado com este e-mail.";
  }
  if (/failed to fetch|network|timeout/i.test(texto)) {
    return "Falha de conexão com o servidor. Verifique a internet e tente novamente.";
  }
  return texto ? `${padrao} Motivo: ${texto}` : padrao;
}

/** Gera um salt aleatório em hexadecimal (um por usuário). */
export function gerarSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto?.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Cria (ou substitui) o acesso de login de um colaborador: grava em `usuarios`
 * com hash de senha, salt próprio e o vínculo `colaborador_id`.
 */
export async function criarAcessoColaborador(
  colaboradorId: string,
  email: string,
  senha: string,
  role: UserRole,
): Promise<void> {
  if (!lovableCloudConfigurado) {
    throw new Error("Lovable Cloud não configurado.");
  }
  const emailNormalizado = email.trim().toLowerCase();
  if (!emailNormalizado || !emailNormalizado.includes("@")) {
    throw new Error("Informe o e-mail corporativo do colaborador.");
  }
  if (senha.trim().length < 4) {
    throw new Error("A senha de acesso deve ter pelo menos 4 caracteres.");
  }

  const client = exigirCloud();

  // Dados do colaborador para preencher nome/cargo/setor do acesso.
  const { data: colaborador, error: erroColaborador } = await client
    .from("colaboradores")
    .select("id,nome,email,cargo,setor")
    .eq("id", colaboradorId)
    .maybeSingle();
  if (erroColaborador) throw new Error(motivoDoErro(erroColaborador, "Não foi possível buscar o colaborador."));
  if (!colaborador) throw new Error("Colaborador não encontrado.");

  const salt = gerarSalt();
  const hash = await hashSenha(senha, salt);

  // Se já existe acesso para o e-mail, substitui senha/vínculo; senão cria.
  const { data: existente } = await client
    .from("usuarios")
    .select("id")
    .eq("email", emailNormalizado)
    .maybeSingle();

  const registro = {
    nome: colaborador.nome,
    email: emailNormalizado,
    senha_salt: salt,
    senha_hash: hash,
    role,
    cargo: colaborador.cargo,
    setor: colaborador.setor,
    ativo: true,
    colaborador_id: colaboradorId,
    // Senha definida pelo administrador: a pessoa ainda não criou a própria.
    senha_alterada_em: null,
  };

  const { error } = existente
    ? await client.from("usuarios").update(registro).eq("id", existente.id)
    : await client.from("usuarios").insert({ id: `usr_${colaboradorId}`, ...registro });
  if (error) throw new Error(motivoDoErro(error, "Não foi possível salvar o acesso de login."));
}

/** E-mails que já possuem acesso de login (para o badge "Tem login"). */
export async function listarEmailsComLogin(): Promise<string[]> {
  if (!lovableCloudConfigurado) return [];
  try {
    const client = exigirCloud();
    const { data, error } = await client.from("usuarios").select("email");
    if (error) return [];
    return (data ?? []).map((linha) => linha.email.trim().toLowerCase());
  } catch {
    return [];
  }
}

