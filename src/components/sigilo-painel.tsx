import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { UserSession } from "@/lib/auth";
import {
  carregarCofre, criarCofre, desbloquearSigilo, ehTitular, useSigiloDesbloqueado, type Cofre,
} from "@/lib/sigilo";

/** Pede a senha do sigilo (ou cria o cofre na primeira vez). Some quando desbloqueado. */
export function SigiloPainel({ sessao, descricao }: { sessao: UserSession | null; descricao?: string }) {
  const aberto = useSigiloDesbloqueado();
  const [cofre, setCofre] = useState<Cofre | null | undefined>(undefined);
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [titulares, setTitulares] = useState(sessao?.email ?? "");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let ativo = true;
    carregarCofre()
      .then((c) => ativo && setCofre(c))
      .catch((e) => {
        if (ativo) setCofre(null);
        toast.error(e instanceof Error ? e.message : "Não foi possível consultar o cofre do sigilo.");
      });
    return () => {
      ativo = false;
    };
  }, []);

  if (aberto) return null;

  async function executar(acao: () => Promise<void>) {
    setOcupado(true);
    try {
      await acao();
      setSenha("");
      setConfirmacao("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir.");
    } finally {
      setOcupado(false);
    }
  }

  const criando = cofre === null;
  const semAcesso = cofre && !ehTitular(cofre, sessao);

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-4 text-foreground">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Lock className="h-4 w-4" /> Conteúdo sigiloso
      </h3>
      <p className="text-xs text-muted-foreground">
        {descricao ??
          "O conteúdo é cifrado e só abre com a senha do sigilo. Nem a equipe de TI consegue lê-lo."}
      </p>
      {cofre === undefined ? (
        <p className="text-xs text-muted-foreground">Verificando…</p>
      ) : semAcesso ? (
        <p className="text-sm text-destructive">Seu usuário não é titular do sigilo.</p>
      ) : (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void executar(() =>
              criando
                ? senha !== confirmacao
                  ? Promise.reject(new Error("A confirmação da senha não confere."))
                  : criarCofre(senha, titulares.split(/[;,\s]+/), sessao)
                : desbloquearSigilo(senha, sessao),
            );
          }}
        >
          {criando ? (
            <>
              <p className="text-xs text-muted-foreground">
                Primeiro uso: defina a senha. Guarde-a bem — se for perdida, o conteúdo sigiloso não pode ser
                recuperado por ninguém.
              </p>
              <Input
                value={titulares}
                onChange={(e) => setTitulares(e.target.value)}
                placeholder="E-mails dos titulares, separados por vírgula"
                aria-label="Titulares"
              />
            </>
          ) : null}
          <Input type="password" autoComplete="off" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Senha do sigilo" aria-label="Senha do sigilo" />
          {criando ? (
            <Input type="password" autoComplete="off" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} placeholder="Repita a senha" aria-label="Confirmação da senha" />
          ) : null}
          <Button type="submit" size="sm" disabled={ocupado || !senha}>
            {ocupado ? "Aguarde…" : criando ? "Criar cofre" : "Desbloquear"}
          </Button>
        </form>
      )}
    </div>
  );
}
