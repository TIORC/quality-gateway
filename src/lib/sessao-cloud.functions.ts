import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const entrada = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  senha: z.string().min(1).max(200),
});

async function hashSenha(senha: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${senha}`));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Confere e-mail e senha no servidor e devolve um código de uso único que abre
 * a sessão do Lovable Cloud no navegador. É essa sessão que identifica a pessoa
 * para o banco; sem ela, o banco enxerga todo mundo como visitante anônimo.
 */
export const abrirSessaoCloud = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => entrada.parse(d))
  .handler(async ({ data }): Promise<{ ok: true; tokenHash: string } | { ok: false }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: usuario, error } = await supabaseAdmin
      .from("usuarios")
      .select("senha_salt,senha_hash,ativo")
      .eq("email", data.email)
      .maybeSingle();
    if (error) {
      console.error("abrirSessaoCloud usuarios:", error.message);
      return { ok: false };
    }
    if (!usuario || !usuario.ativo || !usuario.senha_salt || !usuario.senha_hash) return { ok: false };
    if ((await hashSenha(data.senha, usuario.senha_salt)) !== usuario.senha_hash) return { ok: false };

    // Garante a conta no Cloud (sem senha própria: a senha continua sendo a do sistema).
    const criada = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      email_confirm: true,
    });
    if (criada.error && !/already|registered|exists/i.test(criada.error.message)) {
      console.error("abrirSessaoCloud createUser:", criada.error.message);
      return { ok: false };
    }

    const link = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email: data.email,
    });
    const tokenHash = link.data?.properties?.hashed_token;
    if (link.error || !tokenHash) {
      console.error("abrirSessaoCloud generateLink:", link.error?.message);
      return { ok: false };
    }
    return { ok: true, tokenHash };
  });
