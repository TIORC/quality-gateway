# Roadmap

- [x] Login opens a Lovable Cloud session (step 1 of closing the open access rules)
- [x] Close the open access rules on the 16 flagged tables and the two attachment buckets (active signed-in users only; public survey keeps a validated anonymous insert)
- [ ] Remaining tables still open to anonymous visitors (e.g. `usuarios`, `colaboradores`, `atas`): close the same way when the user selects those findings; `usuarios` needs the login pre-check in `src/lib/auth.ts` moved fully to `abrirSessaoCloud` first
