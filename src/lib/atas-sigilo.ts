import type { DocumentoAta } from "@/lib/atas";
import { cifrarSigilo, decifrarSigilo } from "@/lib/sigilo";

/** Parte da ata que vai cifrada quando ela é sigilosa. */
export type ConteudoSigiloso = Pick<
  DocumentoAta,
  "areas" | "horario" | "pauta" | "plano" | "participantes" | "elaboradoPor" | "aprovadoPor"
> & { texto: string };

/**
 * Troca o conteúdo da ata por texto cifrado. Ficam abertos só nome do documento, marcados
 * (quem é convocado), revisão e data — o banco não guarda pauta, plano nem texto em claro.
 * Sem plano em claro, o envio da ata não cria planos de ação automáticos para ela.
 */
export async function protegerDocumento(
  doc: DocumentoAta,
  texto: string,
): Promise<{ documento: DocumentoAta; texto: string }> {
  const conteudo: ConteudoSigiloso = {
    areas: doc.areas,
    horario: doc.horario,
    pauta: doc.pauta,
    plano: doc.plano,
    participantes: doc.participantes,
    elaboradoPor: doc.elaboradoPor,
    aprovadoPor: doc.aprovadoPor,
    texto,
  };
  return {
    texto: "",
    documento: {
      nomeDocumento: doc.nomeDocumento,
      marcados: doc.marcados,
      revisao: doc.revisao,
      dataRevisao: doc.dataRevisao,
      areas: "",
      horario: "",
      pauta: [],
      plano: [],
      participantes: [],
      elaboradoPor: "",
      aprovadoPor: "",
      sigilosa: true,
      cifrado: await cifrarSigilo(conteudo),
    },
  };
}

export async function conteudoSigilosoDaAta(doc: DocumentoAta): Promise<ConteudoSigiloso> {
  return decifrarSigilo<ConteudoSigiloso>(doc.cifrado ?? "");
}
