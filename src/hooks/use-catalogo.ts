import { useEffect, useState } from "react";
import type { Colaborador } from "@/lib/dados";
import {
  carregarColaboradores,
  carregarSetoresECargos,
  carregarUnidades,
  organizacaoDisponivel,
} from "@/lib/organizacao";

export interface CatalogoOrganizacional {
  /** Só colaboradores ativos: quem foi desativado some de todas as listas e seletores. */
  colaboradores: Colaborador[];
  /** Colaboradores desativados (para ocultar o nome deles em telas que leem nomes de relatórios). */
  inativos: Colaborador[];
  /** Nomes dos setores cadastrados. */
  setores: string[];
  /** Nomes dos cargos cadastrados (across setores). */
  cargos: string[];
  /** Nomes das unidades cadastradas. */
  unidades: string[];
  carregando: boolean;
  disponivel: boolean;
}

/**
 * Carrega as listas da estrutura organizacional (colaboradores, setores e
 * unidades) direto do Lovable Cloud. Enquanto o Cloud não estiver configurado,
 * devolve listas vazias.
 */
export function useCatalogoOrganizacional(): CatalogoOrganizacional {
  const [estado, setEstado] = useState<CatalogoOrganizacional>({
    colaboradores: [],
    inativos: [],
    setores: [],
    cargos: [],
    unidades: [],
    carregando: true,
    disponivel: organizacaoDisponivel(),
  });

  useEffect(() => {
    if (!organizacaoDisponivel()) {
      setEstado((atual) => ({ ...atual, carregando: false }));
      return;
    }

    let ativo = true;
    Promise.all([carregarColaboradores(), carregarSetoresECargos(), carregarUnidades()])
      .then(([colaboradores, setoresECargos, unidades]) => {
        if (!ativo) return;
        setEstado({
          colaboradores: colaboradores.filter((c) => c.status !== "Inativo"),
          inativos: colaboradores.filter((c) => c.status === "Inativo"),
          setores: setoresECargos.map((setor) => setor.nome),
          cargos: setoresECargos.flatMap((setor) => setor.cargos.map((cargo) => cargo.nome)),
          unidades: unidades.map((unidade) => unidade.nome),
          carregando: false,
          disponivel: true,
        });
      })
      .catch(() => {
        if (ativo) setEstado((atual) => ({ ...atual, carregando: false }));
      });

    return () => {
      ativo = false;
    };
  }, []);

  return estado;
}
