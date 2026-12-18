import { useSyncExternalStore } from "react";
import type { UserSession } from "@/lib/auth";
import { traduzErro } from "@/lib/organizacao";
import { clienteLivre } from "@/lib/supabase-livro";

/**
 * Atas sigilosas: o conteúdo é cifrado no navegador (AES-GCM-256) com uma chave de dados (DEK).
 * A DEK é guardada no banco envolvida por uma chave derivada da senha (PBKDF2-SHA256). A senha e a
 * DEK ficam só na memória desta aba (nunca em localStorage nem no banco) e travam sozinhas.
 */

const ITERACOES = 600_000;
const AUTOTRAVA_MS = 15 * 60 * 1000;

export interface Cofre {
  salt: string;
  iteracoes: number;
  dekEnvolvida: string;
  titulares: string[];
}

const enc = new TextEncoder() as { encode(t: string): Uint8Array<ArrayBuffer> };
const dec = new TextDecoder();

function paraB64(bytes: Uint8Array): string {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
}
function deB64(texto: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));
}
function aleatorio(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n));
}

async function chaveDaSenha(senha: string, salt: Uint8Array<ArrayBuffer>, iteracoes: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", enc.encode(senha), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: iteracoes, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function cifrarBytes(chave: CryptoKey, dados: Uint8Array<ArrayBuffer>): Promise<string> {
  const iv = aleatorio(12);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, dados));
  const saida = new Uint8Array(iv.length + cifrado.length);
  saida.set(iv);
  saida.set(cifrado, iv.length);
  return paraB64(saida);
}

async function decifrarBytes(chave: CryptoKey, texto: string): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = deB64(texto);
  return new Uint8Array(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, chave, bytes.slice(12)),
  );
}

/* ------------------------------ estado em memória ------------------------------ */

let dek: CryptoKey | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const ouvintes = new Set<() => void>();

function avisar() {
  ouvintes.forEach((f) => f());
}
function armarAutotrava() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(bloquearSigilo, AUTOTRAVA_MS);
}

export function sigiloDesbloqueado(): boolean {
  return dek !== null;
}
export function bloquearSigilo(): void {
  dek = null;
  if (timer) clearTimeout(timer);
  timer = null;
  avisar();
}
/** Reage a travar/destravar o sigilo. */
export function useSigiloDesbloqueado(): boolean {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    sigiloDesbloqueado,
    () => false,
  );
}

/* ------------------------------------ cofre ------------------------------------ */

export async function carregarCofre(): Promise<Cofre | null> {
  const { data, error } = await clienteLivre().from("sigilo_cofre").select("*").eq("id", 1).maybeSingle();
  if (error) throw traduzErro(error);
  if (!data) return null;
  const r = data as Record<string, unknown>;
  return {
    salt: String(r.salt),
    iteracoes: Number(r.iteracoes),
    dekEnvolvida: String(r.dek_envolvida),
    titulares: Array.isArray(r.titulares) ? r.titulares.map((t) => String(t).toLowerCase()) : [],
  };
}

export function ehTitular(cofre: Cofre | null, sessao: UserSession | null): boolean {
  const email = (sessao?.email ?? "").trim().toLowerCase();
  return !!cofre && !!email && cofre.titulares.includes(email);
}

export function validarSenhaSigilo(senha: string): string | null {
  if (senha.length < 10) return "Use ao menos 10 caracteres na senha do sigilo.";
  return null;
}

/** Cria o cofre. Quem cria precisa ser um dos titulares informados. */
export async function criarCofre(senha: string, titulares: string[], sessao: UserSession | null): Promise<void> {
  const lista = [...new Set(titulares.map((t) => t.trim().toLowerCase()).filter(Boolean))];
  const eu = (sessao?.email ?? "").trim().toLowerCase();
  if (lista.length === 0 || lista.some((t) => !t.includes("@"))) throw new Error("Informe os e-mails dos titulares.");
  if (!lista.includes(eu)) throw new Error("Você precisa estar entre os titulares para criar o cofre.");
  const erro = validarSenhaSigilo(senha);
  if (erro) throw new Error(erro);
  const salt = aleatorio(16);
  const kek = await chaveDaSenha(senha, salt, ITERACOES);
  const bruta = aleatorio(32);
  const envolvida = await cifrarBytes(kek, bruta);
  const { error } = await clienteLivre().from("sigilo_cofre").insert({
    id: 1,
    salt: paraB64(salt),
    iteracoes: ITERACOES,
    dek_envolvida: envolvida,
    titulares: lista,
  });
  if (error) throw traduzErro(error);
  await desbloquearSigilo(senha, sessao);
}

/** Abre o cofre com a senha. Falha com mensagem clara se não for titular ou a senha estiver errada. */
export async function desbloquearSigilo(senha: string, sessao: UserSession | null): Promise<void> {
  const cofre = await carregarCofre();
  if (!cofre) throw new Error("O cofre do sigilo ainda não foi criado.");
  if (!ehTitular(cofre, sessao)) throw new Error("Seu usuário não é titular do sigilo.");
  try {
    const kek = await chaveDaSenha(senha, deB64(cofre.salt), cofre.iteracoes);
    const bruta = await decifrarBytes(kek, cofre.dekEnvolvida);
    dek = await crypto.subtle.importKey("raw", bruta, "AES-GCM", false, ["encrypt", "decrypt"]);
  } catch {
    throw new Error("Senha do sigilo incorreta.");
  }
  armarAutotrava();
  avisar();
}

/** Troca a senha sem recifrar as atas (só reenvolve a DEK). Exige a senha atual. */
export async function alterarSenhaSigilo(atual: string, nova: string, sessao: UserSession | null): Promise<void> {
  const erro = validarSenhaSigilo(nova);
  if (erro) throw new Error(erro);
  const cofre = await carregarCofre();
  if (!cofre || !ehTitular(cofre, sessao)) throw new Error("Seu usuário não é titular do sigilo.");
  let bruta: Uint8Array<ArrayBuffer>;
  try {
    bruta = await decifrarBytes(await chaveDaSenha(atual, deB64(cofre.salt), cofre.iteracoes), cofre.dekEnvolvida);
  } catch {
    throw new Error("Senha atual do sigilo incorreta.");
  }
  const salt = aleatorio(16);
  const kek = await chaveDaSenha(nova, salt, ITERACOES);
  const { error } = await clienteLivre()
    .from("sigilo_cofre")
    .update({
      salt: paraB64(salt),
      iteracoes: ITERACOES,
      dek_envolvida: await cifrarBytes(kek, bruta),
      atualizado_em: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) throw traduzErro(error);
}

/* ------------------------------ cifrar / decifrar ------------------------------ */

export async function cifrarSigilo(valor: unknown): Promise<string> {
  if (!dek) throw new Error("Desbloqueie o sigilo com a senha primeiro.");
  armarAutotrava();
  return cifrarBytes(dek, enc.encode(JSON.stringify(valor)));
}

export async function decifrarSigilo<T>(texto: string): Promise<T> {
  if (!dek) throw new Error("Desbloqueie o sigilo com a senha primeiro.");
  armarAutotrava();
  try {
    return JSON.parse(dec.decode(await decifrarBytes(dek, texto))) as T;
  } catch {
    throw new Error("Não foi possível decifrar o conteúdo (chave diferente ou dado corrompido).");
  }
}
