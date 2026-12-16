<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

## Auth
- Login checks the password against `public.usuarios` and then opens a Lovable Cloud auth session through `abrirSessaoCloud` (`src/lib/sessao-cloud.functions.ts`); a panel session without a Cloud session forces a new login. Why: the database must identify the caller so RLS policies can be restricted to `authenticated`.
- RLS/storage policies for staff data are `TO authenticated` with `(select public.usuario_ativo())` (JWT email is an active row in `public.usuarios`), never `USING (true)`. Why: a Cloud account alone must not grant access, and deactivating a user must cut access at once.
- Anonymous access exists only for the public survey (`/responder-pesquisa`: validated insert, read of surveys still within their deadline) and the pre-login screens (security definer RPCs, login pre-read of `usuarios`). Any policy change must keep those working in the published app, because preview and published share one database.
