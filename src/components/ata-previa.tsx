/**
 * Prévia da ata ao lado do formulário "Nova Ata de Reunião". Reproduz o modelo
 * "ATA DE REUNIÃO - BASE.docx" (mesma ordem de blocos, tabelas com bordas e
 * faixas cinza), preenchido com o que foi digitado. O papel é sempre branco e
 * preto, independente do tema do sistema, como no Word.
 */
import type { CSSProperties, ReactNode } from "react";
import {
  ehGestaoPessoas,
  NOME_DOCUMENTO_PADRAO,
  type ParticipanteDocumento,
  type PautaDocumento,
  type PlanoDocumento,
} from "@/lib/atas";

export type { ParticipanteDocumento, PautaDocumento, PlanoDocumento } from "@/lib/atas";

export interface AtaPreviaProps {
  /** Nome do documento no cabeçalho; vazio usa o padrão da ORCOMA. */
  nomeDocumento: string;
  /** Data da reunião no formato `AAAA-MM-DD`. */
  dataReuniao: string;
  areas: string;
  horario: string;
  pauta: PautaDocumento[];
  plano: PlanoDocumento[];
  participantes: ParticipanteDocumento[];
  /** Texto livre da ata, mostrado em "Observações" quando preenchido. */
  texto: string;
  elaboradoPor: string;
  /** Linhas (índice) a destacar por terem erro na importação do texto. */
  destaques?: {
    pauta?: ReadonlySet<number>;
    plano?: ReadonlySet<number>;
    participantes?: ReadonlySet<number>;
  };
  /** Quem vê o conteúdo de Gestão de Pessoas (RH e Gestor da Qualidade). Os demais veem só o aviso. */
  verGestaoPessoas: boolean;
  /** Linhas alteradas desde a última versão assinada, destacadas em amarelo. */
  alterados?: {
    pauta?: ReadonlySet<number>;
    plano?: ReadonlySet<number>;
    participantes?: ReadonlySet<number>;
  };
}

const FONTE = 'Calibri, Carlito, "Segoe UI", Arial, sans-serif';
const BORDA = "1px solid #000";
const CINZA = "#D9D9D9";

const celula: CSSProperties = {
  border: BORDA,
  padding: "3px 6px",
  verticalAlign: "top",
  textAlign: "left",
  overflowWrap: "anywhere",
  lineHeight: 1.25,
};

const cabecalho: CSSProperties = {
  ...celula,
  fontWeight: 700,
  textAlign: "center",
  whiteSpace: "nowrap",
};

const ERRO_FUNDO = "#FEE2E2";
const ALTERADO_FUNDO = "#FEF08A";

const numero: CSSProperties = { ...celula, textAlign: "center", whiteSpace: "nowrap" };

/** `AAAA-MM-DD` → `DD/MM/AAAA`; vazio quando não houver data válida. */
function dataBrasil(valor: string): string {
  const achado = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor.trim());
  return achado ? `${achado[3]}/${achado[2]}/${achado[1]}` : "";
}

/** Tabela com as larguras do modelo, em proporção, com mínimo por coluna. */
function Tabela({ larguras, children }: { larguras: number[]; children: ReactNode }) {
  const soma = larguras.reduce((a, b) => a + b, 0);
  return (
    <table
      style={{
        width: "100%",
        borderCollapse: "collapse",
        // Layout automático: no "fixed", a faixa de título (colSpan) faz as colunas ficarem iguais.
        tableLayout: "auto",
        fontFamily: FONTE,
        fontSize: 12.5,
        color: "#000",
      }}
    >
      <colgroup>
        {larguras.map((w, i) => (
          <col key={i} style={{ width: `${((w / soma) * 100).toFixed(2)}%` }} />
        ))}
      </colgroup>
      {children}
    </table>
  );
}

function Faixa({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} style={{ ...celula, background: CINZA, fontWeight: 700 }}>
        {children}
      </td>
    </tr>
  );
}

export function AtaPrevia({
  nomeDocumento,
  dataReuniao,
  areas,
  horario,
  pauta,
  plano,
  participantes,
  texto,
  elaboradoPor,
  destaques,
  verGestaoPessoas,
  alterados,
}: AtaPreviaProps) {
  // A prévia mostra exatamente as linhas do formulário: o que for removido some do documento.
  const pautaLinhas = pauta;
  const planoLinhas = plano;
  const participanteLinhas = participantes;
  const observacoes = texto.trim();
  const mostrarStatus = planoLinhas.some((l) => l.status.trim() !== "");
  const mostrarSituacao = participanteLinhas.some((l) => (l.situacao ?? "").trim() !== "");
  const fundoErro = (conjunto: ReadonlySet<number> | undefined, i: number): CSSProperties =>
    conjunto?.has(i) ? { background: ERRO_FUNDO } : {};
  const fundoAlterado = (conjunto: ReadonlySet<number> | undefined, i: number): CSSProperties =>
    conjunto?.has(i) ? { background: ALTERADO_FUNDO } : {};

  return (
    <article
      aria-label="Prévia do documento da ata"
      style={{
        background: "#FFF",
        color: "#000",
        fontFamily: FONTE,
        width: "100%",
        margin: "0 auto",
        padding: "34px 44px 38px",
        boxShadow: "0 1px 2px rgba(15,23,42,0.10), 0 10px 28px rgba(15,23,42,0.12)",
        boxSizing: "border-box",
      }}
    >
      {/* Cabeçalho: logo + título + página */}
      <Tabela larguras={[2640, 7920]}>
        <tbody>
          <tr>
            <td style={{ ...celula, border: "none", verticalAlign: "middle" }}>
              <img
                src="/logo-orcoma.png"
                alt="ORCOMA"
                style={{ maxWidth: "100%", height: "auto", display: "block" }}
              />
            </td>
            <td
              style={{
                ...celula,
                border: "none",
                verticalAlign: "middle",
                padding: 0,
              }}
            >
              <div style={{ textAlign: "right", fontSize: 11 }}>Página 1</div>
              <div
                style={{
                  textAlign: "center",
                  fontSize: 16,
                  fontWeight: 700,
                }}
              >
                {nomeDocumento.trim() || NOME_DOCUMENTO_PADRAO}
              </div>
            </td>
          </tr>
        </tbody>
      </Tabela>

      <div style={{ height: 12 }} />

      {/* Dados da reunião */}
      <Tabela larguras={[4420, 2260, 3980]}>
        <tbody>
          <tr>
            <td colSpan={3} style={{ ...cabecalho }}>
              DADOS DA REUNIÃO
            </td>
          </tr>
          <tr>
            <td style={{ ...celula, fontWeight: 700 }}>
              ÁREAS: <span style={{ fontWeight: 400 }}>{areas.trim()}</span>
            </td>
            <td style={{ ...celula, fontWeight: 700 }}>
              DATA: <span style={{ fontWeight: 400 }}>{dataBrasil(dataReuniao)}</span>
            </td>
            <td style={{ ...celula, fontWeight: 700 }}>
              HORÁRIO: <span style={{ fontWeight: 400 }}>{horario.trim()}</span>
            </td>
          </tr>
        </tbody>
      </Tabela>

      <div style={{ height: 12 }} />

      {/* Pauta */}
      <Tabela larguras={[4, 10, 14, 72]}>
        <tbody>
          <Faixa colSpan={4}>PAUTA DA REUNIÃO</Faixa>
          <tr>
            <td style={cabecalho}>Nº</td>
            <td style={cabecalho}>ÁREA</td>
            <td style={cabecalho}>PAUTA</td>
            <td style={cabecalho}>DESCRIÇÃO</td>
          </tr>
          {pautaLinhas.map((linha, i) => {
            const restrito = ehGestaoPessoas(linha) && !verGestaoPessoas;
            return (
              <tr
                key={i}
                style={{
                  ...fundoErro(destaques?.pauta, i),
                  ...fundoAlterado(alterados?.pauta, i),
                }}
              >
                <td style={{ ...numero, height: 28 }}>{linha.numero?.trim() || i + 1}</td>
                {restrito ? (
                  // Quem não pode ver: só o nome do assunto; o resto da linha fica em branco.
                  <>
                    <td style={{ ...celula, fontWeight: 700 }}>Gestão de Pessoas</td>
                    <td style={celula} />
                    <td style={celula} />
                  </>
                ) : (
                  <>
                    <td style={celula}>{linha.area}</td>
                    <td style={celula}>{linha.pauta}</td>
                    <td style={{ ...celula, whiteSpace: "pre-wrap" }}>{linha.descricao}</td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </Tabela>

      <div style={{ height: 12 }} />

      {/* Plano de ação */}
      <Tabela larguras={mostrarStatus ? [8, 20, 31, 14, 17, 10] : [8, 22, 35, 15, 20]}>
        <tbody>
          <Faixa colSpan={mostrarStatus ? 6 : 5}>PLANO DE AÇÃO</Faixa>
          <tr>
            <td style={cabecalho}>Nº</td>
            <td style={cabecalho}>O QUE?</td>
            <td style={cabecalho}>COMO</td>
            <td style={cabecalho}>QUEM</td>
            <td style={cabecalho}>QUANDO</td>
            {mostrarStatus ? <td style={cabecalho}>STATUS</td> : null}
          </tr>
          {planoLinhas.map((linha, i) => (
            <tr key={i} style={{ ...fundoErro(destaques?.plano, i), ...fundoAlterado(alterados?.plano, i) }}>
              <td style={{ ...numero, height: 30 }}>{linha.numero}</td>
              <td style={celula}>{linha.oQue}</td>
              <td style={{ ...celula, whiteSpace: "pre-wrap" }}>{linha.como}</td>
              <td style={celula}>{linha.quem}</td>
              <td style={celula}>{linha.quando}</td>
              {mostrarStatus ? <td style={celula}>{linha.status}</td> : null}
            </tr>
          ))}
        </tbody>
      </Tabela>

      <div style={{ height: 12 }} />

      {/* Participantes: nome e cargo; a assinatura fica em branco para assinar no papel */}
      <Tabela larguras={mostrarSituacao ? [3000, 1800, 1700, 4080] : [3980, 1900, 4700]}>
        <tbody>
          <tr>
            <td style={cabecalho}>PARTICIPANTE</td>
            <td style={cabecalho}>CARGO/FUNÇÃO</td>
            {mostrarSituacao ? <td style={cabecalho}>SITUAÇÃO</td> : null}
            <td style={cabecalho}>ASSINATURA</td>
          </tr>
          {participanteLinhas.map((linha, i) => (
            <tr
              key={i}
              style={{
                ...fundoErro(destaques?.participantes, i),
                ...fundoAlterado(alterados?.participantes, i),
              }}
            >
              <td style={{ ...celula, height: 26 }}>{linha.nome}</td>
              <td style={celula}>{linha.cargo}</td>
              {mostrarSituacao ? <td style={celula}>{linha.situacao ?? ""}</td> : null}
              <td style={celula} />
            </tr>
          ))}
        </tbody>
      </Tabela>

      {observacoes ? (
        <>
          <div style={{ height: 12 }} />
          <Tabela larguras={[1]}>
            <tbody>
              <Faixa colSpan={1}>OBSERVAÇÕES</Faixa>
              <tr>
                <td style={{ ...celula, whiteSpace: "pre-wrap" }}>{observacoes}</td>
              </tr>
            </tbody>
          </Tabela>
        </>
      ) : null}

      <div style={{ height: 16 }} />

      {/* Rodapé: responsáveis e revisão. Na impressão, fica fixo no pé de cada página. */}
      <div className="ata-rodape">
        <Tabela larguras={[1]}>
          <tbody>
            <tr>
              <td style={{ ...celula, border: "none" }}>
                <b>Elaborado por:</b> {elaboradoPor.trim()}
              </td>
            </tr>
          </tbody>
        </Tabela>
      </div>
    </article>
  );
}
