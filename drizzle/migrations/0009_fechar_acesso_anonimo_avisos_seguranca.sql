-- Quem chama é um usuário ativo do painel? (e-mail da sessão do Cloud existe em usuarios e está ativo)
CREATE OR REPLACE FUNCTION public.usuario_ativo()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios u
    WHERE u.ativo
      AND lower(u.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

REVOKE EXECUTE ON FUNCTION public.usuario_ativo() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.usuario_ativo() TO authenticated, service_role;

-- atendimentos_colaborador
ALTER POLICY "atendimentos_colaborador: leitura" ON public.atendimentos_colaborador TO authenticated USING ((SELECT public.usuario_ativo()));
ALTER POLICY "atendimentos_colaborador: inclusao" ON public.atendimentos_colaborador TO authenticated WITH CHECK ((SELECT public.usuario_ativo()));
ALTER POLICY "atendimentos_colaborador: atualizacao" ON public.atendimentos_colaborador TO authenticated USING ((SELECT public.usuario_ativo())) WITH CHECK ((SELECT public.usuario_ativo()));
ALTER POLICY "atendimentos_colaborador: exclusao" ON public.atendimentos_colaborador TO authenticated USING ((SELECT public.usuario_ativo()));

-- atendimentos_departamento
ALTER POLICY "atendimentos_departamento: leitura" ON public.atendimentos_departamento TO authenticated USING ((SELECT public.usuario_ativo()));
ALTER POLICY "atendimentos_departamento: inclusao" ON public.atendimentos_departamento TO authenticated WITH CHECK ((SELECT public.usuario_ativo()));
ALTER POLICY "atendimentos_departamento: atualizacao" ON public.atendimentos_departamento TO authenticated USING ((SELECT public.usuario_ativo())) WITH CHECK ((SELECT public.usuario_ativo()));
ALTER POLICY "atendimentos_departamento: exclusao" ON public.atendimentos_departamento TO authenticated USING ((SELECT public.usuario_ativo()));

-- tarefas_gestta
ALTER POLICY "tarefas_gestta: leitura" ON public.tarefas_gestta TO authenticated USING ((SELECT public.usuario_ativo()));
ALTER POLICY "tarefas_gestta: inclusao" ON public.tarefas_gestta TO authenticated WITH CHECK ((SELECT public.usuario_ativo()));
ALTER POLICY "tarefas_gestta: atualizacao" ON public.tarefas_gestta TO authenticated USING ((SELECT public.usuario_ativo())) WITH CHECK ((SELECT public.usuario_ativo()));
ALTER POLICY "tarefas_gestta: exclusao" ON public.tarefas_gestta TO authenticated USING ((SELECT public.usuario_ativo()));

-- celulas / celula_colaboradores
ALTER POLICY "celulas: leitura" ON public.celulas TO authenticated USING ((SELECT public.usuario_ativo()));
ALTER POLICY "celulas: escrita" ON public.celulas TO authenticated USING ((SELECT public.usuario_ativo())) WITH CHECK ((SELECT public.usuario_ativo()));
ALTER POLICY "celula_colaboradores: leitura" ON public.celula_colaboradores TO authenticated USING ((SELECT public.usuario_ativo()));
ALTER POLICY "celula_colaboradores: escrita" ON public.celula_colaboradores TO authenticated USING ((SELECT public.usuario_ativo())) WITH CHECK ((SELECT public.usuario_ativo()));

-- logs_atividade
ALTER POLICY "logs_atividade: leitura" ON public.logs_atividade TO authenticated USING ((SELECT public.usuario_ativo()));
ALTER POLICY "logs_atividade: registro" ON public.logs_atividade TO authenticated WITH CHECK ((SELECT public.usuario_ativo()));

-- ocorrencia_pareceres_qualidade
ALTER POLICY "ocorrencia_pareceres_qualidade: leitura" ON public.ocorrencia_pareceres_qualidade TO authenticated USING ((SELECT public.usuario_ativo()));
ALTER POLICY "ocorrencia_pareceres_qualidade: insert" ON public.ocorrencia_pareceres_qualidade TO authenticated WITH CHECK ((SELECT public.usuario_ativo()));

-- documentos de POPs e políticas
ALTER POLICY "pop_documentos: leitura" ON public.pop_documentos TO authenticated USING ((SELECT public.usuario_ativo()));
ALTER POLICY "politica_documentos: leitura" ON public.politica_documentos TO authenticated USING ((SELECT public.usuario_ativo()));

-- mural de reconhecimentos
ALTER POLICY "reconhecimentos: leitura autenticados" ON public.reconhecimentos USING ((SELECT public.usuario_ativo()));
ALTER POLICY "reconhecimento_curtidas: leitura autenticados" ON public.reconhecimento_curtidas USING ((SELECT public.usuario_ativo()));
ALTER POLICY "reconhecimento_comentarios: leitura autenticados" ON public.reconhecimento_comentarios USING ((SELECT public.usuario_ativo()));

-- nps_respostas (a inclusão acontece por gatilho interno)
ALTER POLICY "nps_respostas: leitura" ON public.nps_respostas TO authenticated USING ((SELECT public.usuario_ativo()));
ALTER POLICY "nps_respostas: exclusao" ON public.nps_respostas TO authenticated USING ((SELECT public.usuario_ativo()));

-- pesquisas_respostas (a inclusão pública continua pela regra "resposta", que já confere o prazo)
ALTER POLICY "pesquisas_respostas: leitura" ON public.pesquisas_respostas TO authenticated USING ((SELECT public.usuario_ativo()));
ALTER POLICY "pesquisas_respostas: edicao" ON public.pesquisas_respostas TO authenticated USING ((SELECT public.usuario_ativo())) WITH CHECK ((SELECT public.usuario_ativo()));
ALTER POLICY "pesquisas_respostas: exclusao" ON public.pesquisas_respostas TO authenticated USING ((SELECT public.usuario_ativo()));

-- pesquisas_modelos: usuários ativos veem tudo; visitante só abre pesquisa dentro do prazo
ALTER POLICY "pesquisas_modelos: leitura" ON public.pesquisas_modelos TO authenticated
  USING ((SELECT public.usuario_ativo()) OR prazo_respostas IS NULL OR now() < prazo_respostas);
CREATE POLICY "pesquisas_modelos: leitura publica no prazo" ON public.pesquisas_modelos
  FOR SELECT TO anon
  USING (prazo_respostas IS NULL OR now() < prazo_respostas);
ALTER POLICY "pesquisas_modelos: criacao" ON public.pesquisas_modelos TO authenticated WITH CHECK ((SELECT public.usuario_ativo()));
ALTER POLICY "pesquisas_modelos: edicao" ON public.pesquisas_modelos TO authenticated USING ((SELECT public.usuario_ativo())) WITH CHECK ((SELECT public.usuario_ativo()));
ALTER POLICY "pesquisas_modelos: exclusao" ON public.pesquisas_modelos TO authenticated USING ((SELECT public.usuario_ativo()));

-- pesquisas_satisfacao: leitura só para usuários ativos; resposta pública validada
ALTER POLICY "pesquisas_satisfacao: leitura" ON public.pesquisas_satisfacao TO authenticated USING ((SELECT public.usuario_ativo()));
ALTER POLICY "pesquisas_satisfacao: resposta" ON public.pesquisas_satisfacao
  WITH CHECK (
    char_length(btrim(empresa)) BETWEEN 1 AND 200
    AND char_length(email) <= 255
    AND char_length(nome_pessoa) <= 200
    AND char_length(unidade) <= 200
    AND char_length(sugestao) <= 5000
    AND nota_atendimento BETWEEN 0 AND 10
    AND (nota_qualidade IS NULL OR nota_qualidade BETWEEN 0 AND 10)
    AND (nota_orientacoes IS NULL OR nota_orientacoes BETWEEN 0 AND 10)
    AND (nota_prazos IS NULL OR nota_prazos BETWEEN 0 AND 10)
    AND (nota_recomendacao IS NULL OR nota_recomendacao BETWEEN 0 AND 10)
  );

-- Anexos (arquivos)
ALTER POLICY "atas-arquivos: leitura" ON storage.objects TO authenticated
  USING (bucket_id = 'atas-arquivos' AND (SELECT auth.uid()) IS NOT NULL AND (SELECT public.usuario_ativo()));
ALTER POLICY "atas-arquivos: envio" ON storage.objects TO authenticated
  WITH CHECK (bucket_id = 'atas-arquivos' AND (SELECT auth.uid()) IS NOT NULL AND (SELECT public.usuario_ativo()));
ALTER POLICY "atas-arquivos: atualizacao" ON storage.objects TO authenticated
  USING (bucket_id = 'atas-arquivos' AND (SELECT auth.uid()) IS NOT NULL AND (SELECT public.usuario_ativo()))
  WITH CHECK (bucket_id = 'atas-arquivos' AND (SELECT auth.uid()) IS NOT NULL AND (SELECT public.usuario_ativo()));
ALTER POLICY "atas-arquivos: exclusao" ON storage.objects TO authenticated
  USING (bucket_id = 'atas-arquivos' AND (SELECT auth.uid()) IS NOT NULL AND (SELECT public.usuario_ativo()));

ALTER POLICY "pop-anexos: leitura" ON storage.objects TO authenticated
  USING (bucket_id = 'pop-anexos' AND (SELECT auth.uid()) IS NOT NULL AND (SELECT public.usuario_ativo()));
ALTER POLICY "pop-anexos: envio" ON storage.objects TO authenticated
  WITH CHECK (bucket_id = 'pop-anexos' AND (SELECT auth.uid()) IS NOT NULL AND (SELECT public.usuario_ativo()));
ALTER POLICY "pop-anexos: atualizacao" ON storage.objects TO authenticated
  USING (bucket_id = 'pop-anexos' AND (SELECT auth.uid()) IS NOT NULL AND (SELECT public.usuario_ativo()))
  WITH CHECK (bucket_id = 'pop-anexos' AND (SELECT auth.uid()) IS NOT NULL AND (SELECT public.usuario_ativo()));
ALTER POLICY "pop-anexos: exclusao" ON storage.objects TO authenticated
  USING (bucket_id = 'pop-anexos' AND (SELECT auth.uid()) IS NOT NULL AND (SELECT public.usuario_ativo()));