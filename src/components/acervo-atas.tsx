import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { format, parseISO } from "date-fns";
import { ChevronRight, FileText, Folder, FolderPlus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DocxProtegido } from "@/components/docx-protegido";
import { PdfProtegido } from "@/components/pdf-protegido";
import type { getSession } from "@/lib/auth";
import {
  conteudoArquivoAcervo, criarPasta, enviarArquivosAcervo, excluirArquivoAcervo, excluirPasta, listarAcervo, moverArquivoAcervo, urlArquivoAcervo,
  type ArquivoAcervo, type EntradaArquivoAcervo, type PastaAcervo,
} from "@/lib/atas-acervo";
import { normalizarSetor } from "@/lib/niveis-acesso";

type Sessao = ReturnType<typeof getSession>;

/** Tipo próprio do arrastar: separa arquivo do acervo de arquivo vindo do Windows. */
const MIME_ARQUIVO_ACERVO = "application/x-acervo-arquivo";
const RAIZ = "raiz";

export function AcervoAtas({ sessao, podeGerir }: { sessao: Sessao; podeGerir: boolean }) {
  const [pastas, setPastas] = useState<PastaAcervo[]>([]);
  const [arquivos, setArquivos] = useState<ArquivoAcervo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [pastaAtual, setPastaAtual] = useState<string | null>(null);
  const [novaPasta, setNovaPasta] = useState<string | null>(null);
  const [fila, setFila] = useState<EntradaArquivoAcervo[] | null>(null);
  const [enviando, setEnviando] = useState(false);
  const seletor = useRef<HTMLInputElement>(null);
  // Só quem está no setor da Qualidade baixa (papel de admin/gestor não basta); os demais visualizam no sistema.
  const podeBaixar = normalizarSetor(sessao?.setor) === "qualidade";
  // Arrastar e soltar: arquivo sendo arrastado e destino sob o cursor ("raiz" = Acervo).
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [visualizando, setVisualizando] = useState<{ item: ArquivoAcervo; url?: string; arquivo?: Blob } | null>(null);

  const recarregar = useCallback(async () => {
    try {
      const dados = await listarAcervo();
      setPastas(dados.pastas);
      setArquivos(dados.arquivos);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar o acervo.");
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  const trilha = useMemo(() => {
    const caminho: PastaAcervo[] = [];
    let id = pastaAtual;
    while (id) {
      const p = pastas.find((x) => x.id === id);
      if (!p) break;
      caminho.unshift(p);
      id = p.paiId;
    }
    return caminho;
  }, [pastas, pastaAtual]);

  const subpastas = pastas.filter((p) => p.paiId === pastaAtual);
  const itens = arquivos.filter((a) => a.pastaId === pastaAtual);

  function escolherArquivos(lista: FileList | null) {
    if (!lista?.length) return;
    const hoje = format(new Date(), "yyyy-MM-dd");
    setFila(
      Array.from(lista).map((arquivo) => ({
        arquivo,
        nome: arquivo.name.replace(/\.[^.]+$/, ""),
        dataAta: hoje,
      })),
    );
    if (seletor.current) seletor.current.value = "";
  }

  async function enviar() {
    if (!fila) return;
    setEnviando(true);
    const falhas = await enviarArquivosAcervo(pastaAtual, fila, sessao);
    setEnviando(false);
    const ok = fila.length - falhas.length;
    if (ok > 0) toast.success(`${ok} arquivo(s) enviado(s) ao acervo.`);
    falhas.forEach((f) => toast.error(`${f.nome}: ${f.motivo}`));
    setFila(falhas.length ? fila.filter((i) => falhas.some((f) => f.nome === i.arquivo.name)) : null);
    await recarregar();
  }

  async function abrir(item: ArquivoAcervo) {
    try {
      if (podeBaixar) {
        window.open(await urlArquivoAcervo(item.arquivo), "_blank", "noopener");
        return;
      }
      const extensao = item.arquivo.includes(".") ? (item.arquivo.split(".").pop() ?? "").toLowerCase() : "";
      if (extensao === "pdf") {
        setVisualizando({ item, url: await urlArquivoAcervo(item.arquivo) });
      } else if (extensao === "docx") {
        setVisualizando({ item, arquivo: await conteudoArquivoAcervo(item.arquivo) });
      } else {
        toast.error("Este formato só pode ser visualizado por PDF ou Word. Peça à Qualidade para baixar.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível abrir o arquivo.");
    }
  }

  async function moverPara(idArquivo: string, destino: string | null) {
    const item = arquivos.find((a) => a.id === idArquivo);
    if (!item || item.pastaId === destino) return;
    try {
      await moverArquivoAcervo(item, destino);
      toast.success("Arquivo movido.");
      await recarregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível mover o arquivo.");
    }
  }

  /** Torna um destino (pasta ou raiz) capaz de receber arquivos arrastados do acervo. */
  function destinoProps(destino: string | null) {
    if (!podeGerir) return {};
    const chave = destino ?? RAIZ;
    return {
      onDragOver: (e: DragEvent<HTMLElement>) => {
        if (!e.dataTransfer.types.includes(MIME_ARQUIVO_ACERVO)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setSobre(chave);
      },
      onDragLeave: (e: DragEvent<HTMLElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(null);
      },
      onDrop: (e: DragEvent<HTMLElement>) => {
        const id = e.dataTransfer.getData(MIME_ARQUIVO_ACERVO);
        if (!id) return;
        e.preventDefault();
        setSobre(null);
        setArrastando(null);
        void moverPara(id, destino);
      },
    };
  }

  async function remover(acao: () => Promise<void>, sucesso: string) {
    try {
      await acao();
      toast.success(sucesso);
      await recarregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir.");
    }
  }

  async function confirmarNovaPasta() {
    try {
      await criarPasta(novaPasta ?? "", pastaAtual, sessao);
      setNovaPasta(null);
      await recarregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível criar a pasta.");
    }
  }

  function atualizarFila(i: number, parte: Partial<EntradaArquivoAcervo>) {
    setFila((atual) => atual && atual.map((item, idx) => (idx === i ? { ...item, ...parte } : item)));
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
        <nav className="flex flex-wrap items-center gap-1 text-sm text-foreground">
          <button type="button" className={`rounded px-1 font-medium hover:underline ${sobre === RAIZ ? "bg-primary/15 ring-1 ring-primary" : ""}`} onClick={() => setPastaAtual(null)} {...destinoProps(null)}>
            Acervo
          </button>
          {trilha.map((p) => (
            <span key={p.id} className="flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
              <button type="button" className={`rounded px-1 hover:underline ${sobre === p.id ? "bg-primary/15 ring-1 ring-primary" : ""}`} onClick={() => setPastaAtual(p.id)} {...destinoProps(p.id)}>
                {p.nome}
              </button>
            </span>
          ))}
        </nav>
        {podeGerir ? (
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setNovaPasta("")}>
              <FolderPlus className="h-4 w-4" /> Nova pasta
            </Button>
            <Button type="button" size="sm" onClick={() => seletor.current?.click()}>
              <Upload className="h-4 w-4" /> Enviar atas
            </Button>
            <input ref={seletor} type="file" multiple className="hidden" onChange={(e) => escolherArquivos(e.target.files)} />
          </div>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        {carregando ? (
          <p className="px-6 py-10 text-center text-sm text-muted-foreground">Carregando acervo…</p>
        ) : subpastas.length + itens.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-muted-foreground">
            Esta pasta está vazia.{podeGerir ? " Crie uma subpasta ou envie atas." : ""}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {subpastas.map((p) => (
              <li key={p.id} className={`flex items-center justify-between gap-3 px-5 py-3 ${sobre === p.id ? "bg-primary/10" : ""}`} {...destinoProps(p.id)}>
                <button type="button" className="flex items-center gap-2 text-sm font-medium text-foreground hover:underline" onClick={() => setPastaAtual(p.id)}>
                  <Folder className="h-4 w-4 text-primary" /> {p.nome}
                </button>
                {podeGerir ? (
                  <Button type="button" size="sm" variant="ghost" aria-label={`Excluir pasta ${p.nome}`} onClick={() => void remover(() => excluirPasta(p.id), "Pasta excluída.")}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </li>
            ))}
            {itens.map((a) => (
              <li
                key={a.id}
                draggable={podeGerir}
                onDragStart={(e) => {
                  e.dataTransfer.setData(MIME_ARQUIVO_ACERVO, a.id);
                  e.dataTransfer.effectAllowed = "move";
                  setArrastando(a.id);
                }}
                onDragEnd={() => {
                  setArrastando(null);
                  setSobre(null);
                }}
                className={`flex items-center justify-between gap-3 px-5 py-3 ${podeGerir ? "cursor-grab" : ""} ${arrastando === a.id ? "opacity-50" : ""}`}
              >
                <button type="button" className="flex min-w-0 items-center gap-2 text-left text-sm text-foreground hover:underline" onClick={() => void abrir(a)}>
                  <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="truncate font-medium">{a.nome}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {a.dataAta ? format(parseISO(a.dataAta), "dd/MM/yyyy") : ""}
                  </span>
                </button>
                {podeGerir ? (
                  <Button type="button" size="sm" variant="ghost" aria-label={`Excluir ${a.nome}`} onClick={() => void remover(() => excluirArquivoAcervo(a), "Arquivo excluído.")}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog open={visualizando !== null} onOpenChange={(a) => (!a ? setVisualizando(null) : undefined)}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>{visualizando?.item.nome}</DialogTitle>
            <DialogDescription>Somente leitura — download bloqueado.</DialogDescription>
          </DialogHeader>
          {visualizando?.url ? (
            <PdfProtegido url={visualizando.url} titulo={visualizando.item.nome} altura="70vh" />
          ) : visualizando?.arquivo ? (
            <DocxProtegido arquivo={visualizando.arquivo} altura="70vh" />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={novaPasta !== null} onOpenChange={(a) => (!a ? setNovaPasta(null) : undefined)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Nova pasta</DialogTitle>
            <DialogDescription>Será criada dentro da pasta atual.</DialogDescription>
          </DialogHeader>
          <Input autoFocus value={novaPasta ?? ""} onChange={(e) => setNovaPasta(e.target.value)} placeholder="Nome da pasta" onKeyDown={(e) => e.key === "Enter" && void confirmarNovaPasta()} />
          <DialogFooter>
            <Button type="button" onClick={() => void confirmarNovaPasta()}>Criar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={fila !== null} onOpenChange={(a) => (!a && !enviando ? setFila(null) : undefined)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Enviar atas ao acervo</DialogTitle>
            <DialogDescription>Confira o nome e a data de cada ata antes de enviar.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] space-y-2 overflow-y-auto">
            {fila?.map((item, i) => (
              <div key={i} className="grid grid-cols-[1fr_9.5rem] gap-2">
                <Input value={item.nome} onChange={(e) => atualizarFila(i, { nome: e.target.value })} aria-label="Nome da ata" />
                <Input type="date" value={item.dataAta} onChange={(e) => atualizarFila(i, { dataAta: e.target.value })} aria-label="Data da ata" />
                <p className="col-span-2 -mt-1 truncate text-[11px] text-muted-foreground">{item.arquivo.name}</p>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button type="button" disabled={enviando} onClick={() => void enviar()}>
              {enviando ? "Enviando…" : `Enviar ${fila?.length ?? 0} arquivo(s)`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
