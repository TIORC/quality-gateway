import { exigirCloud } from "@/integrations/supabase/client";
import type { UserSession } from "@/lib/auth";
import { traduzErro } from "@/lib/organizacao";
import { clienteLivre } from "@/lib/supabase-livro";

const BUCKET = "atas-acervo";
export const TAMANHO_MAXIMO_ACERVO = 25 * 1024 * 1024;

export interface PastaAcervo {
  id: string;
  nome: string;
  paiId: string | null;
}

export interface ArquivoAcervo {
  id: string;
  pastaId: string | null;
  nome: string;
  dataAta: string;
  arquivo: string;
  nomeOriginal: string;
  tamanho: number;
  enviadoPor: string;
}

type Rec = Record<string, unknown>;

export async function listarAcervo(): Promise<{ pastas: PastaAcervo[]; arquivos: ArquivoAcervo[] }> {
  const client = clienteLivre();
  const [p, a] = await Promise.all([
    client.from("acervo_pastas").select("*").order("nome"),
    client.from("acervo_atas").select("*").order("data_ata", { ascending: false }),
  ]);
  if (p.error) throw traduzErro(p.error);
  if (a.error) throw traduzErro(a.error);
  return {
    pastas: ((p.data ?? []) as Rec[]).map((r) => ({
      id: String(r.id),
      nome: String(r.nome ?? ""),
      paiId: r.pai_id ? String(r.pai_id) : null,
    })),
    arquivos: ((a.data ?? []) as Rec[]).map((r) => ({
      id: String(r.id),
      pastaId: r.pasta_id ? String(r.pasta_id) : null,
      nome: String(r.nome ?? ""),
      dataAta: String(r.data_ata ?? ""),
      arquivo: String(r.arquivo ?? ""),
      nomeOriginal: String(r.nome_original ?? ""),
      tamanho: Number(r.tamanho ?? 0),
      enviadoPor: String(r.enviado_por ?? ""),
    })),
  };
}

export async function criarPasta(nome: string, paiId: string | null, sessao: UserSession | null): Promise<void> {
  if (!nome.trim()) throw new Error("Informe o nome da pasta.");
  const { error } = await clienteLivre()
    .from("acervo_pastas")
    .insert({ nome: nome.trim(), pai_id: paiId, criado_por: sessao?.email ?? "" });
  if (error) throw traduzErro(error);
}

export async function excluirPasta(id: string): Promise<void> {
  const { error } = await clienteLivre().from("acervo_pastas").delete().eq("id", id);
  if (error) {
    if (/foreign key|violates/i.test(error.message))
      throw new Error("A pasta não está vazia. Mova ou exclua o conteúdo antes.");
    throw traduzErro(error);
  }
}

export interface EntradaArquivoAcervo {
  arquivo: File;
  nome: string;
  dataAta: string;
}

/** Envia vários arquivos; devolve os que falharam com o motivo. */
export async function enviarArquivosAcervo(
  pastaId: string | null,
  itens: EntradaArquivoAcervo[],
  sessao: UserSession | null,
): Promise<{ nome: string; motivo: string }[]> {
  const falhas: { nome: string; motivo: string }[] = [];
  const storage = exigirCloud().storage.from(BUCKET);
  for (const item of itens) {
    try {
      if (!item.nome.trim()) throw new Error("Informe o nome da ata.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(item.dataAta)) throw new Error("Informe a data da ata.");
      if (item.arquivo.size > TAMANHO_MAXIMO_ACERVO) throw new Error("O arquivo passa de 25 MB.");
      const ext = item.arquivo.name.includes(".") ? (item.arquivo.name.split(".").pop() ?? "bin").toLowerCase() : "bin";
      const caminho = `${pastaId ?? "raiz"}/${crypto.randomUUID()}.${ext}`;
      const { error: erroEnvio } = await storage.upload(caminho, item.arquivo, {
        contentType: item.arquivo.type || undefined,
        upsert: false,
      });
      if (erroEnvio) throw traduzErro(erroEnvio);
      const { error } = await clienteLivre().from("acervo_atas").insert({
        pasta_id: pastaId,
        nome: item.nome.trim(),
        data_ata: item.dataAta,
        arquivo: caminho,
        nome_original: item.arquivo.name,
        tamanho: item.arquivo.size,
        enviado_por: sessao?.email ?? "",
      });
      if (error) {
        await storage.remove([caminho]);
        throw traduzErro(error);
      }
    } catch (e) {
      falhas.push({ nome: item.arquivo.name, motivo: e instanceof Error ? e.message : "Erro desconhecido." });
    }
  }
  return falhas;
}

/** Muda o arquivo de pasta (`null` = raiz do acervo). */
export async function moverArquivoAcervo(item: ArquivoAcervo, pastaId: string | null): Promise<void> {
  const { error } = await clienteLivre().from("acervo_atas").update({ pasta_id: pastaId }).eq("id", item.id);
  if (error) throw traduzErro(error);
}

export async function excluirArquivoAcervo(item: ArquivoAcervo): Promise<void> {
  const { error } = await clienteLivre().from("acervo_atas").delete().eq("id", item.id);
  if (error) throw traduzErro(error);
  await exigirCloud().storage.from(BUCKET).remove([item.arquivo]);
}

export async function urlArquivoAcervo(caminho: string): Promise<string> {
  const { data, error } = await exigirCloud().storage.from(BUCKET).createSignedUrl(caminho, 60 * 5);
  if (error || !data) throw traduzErro(error ?? new Error("Não foi possível abrir o arquivo."));
  return data.signedUrl;
}

/** Conteúdo do arquivo em memória, para visualizar no sistema (sem link de download). */
export async function conteudoArquivoAcervo(caminho: string): Promise<Blob> {
  const { data, error } = await exigirCloud().storage.from(BUCKET).download(caminho);
  if (error || !data) throw traduzErro(error ?? new Error("Não foi possível abrir o arquivo."));
  return data;
}
