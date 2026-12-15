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
- Do not restrict RLS/storage policies from `anon` to `authenticated` until the frontend that opens Cloud sessions is published: preview and published app share one database.
