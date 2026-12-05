# CRM Fluxa

Módulo CRM multi-tenant para empresas de serviço, implementado com TanStack Start, React, TypeScript strict, Supabase Auth/Postgres/RLS, TanStack Query, React Hook Form, Zod, Tailwind CSS v4 e componentes no padrão shadcn/ui.

A aplicação inclui login por e-mail/senha, dashboard com Top 5 LTV e clientes sem interação há 30 dias, lista filtrável com busca/paginação, Drawer de cadastro, detalhe 360° do cliente, edição inline de tags, notas na timeline, Inbox WhatsApp, tarefas vinculadas a contatos e funil básico com etapas fixas. O LTV e demais métricas financeiras vêm exclusivamente da view do Postgres `customer_ltv`.

## Configuração

1. Execute `supabase/CRM_SCHEMA.sql` no SQL Editor do Supabase para preparar uma instalação nova ou alinhar a base.
2. Execute em ordem crescente todos os arquivos de `supabase/migrations/`. Migrations incrementais são necessárias para instalações existentes e criam, entre outros itens, o controle de módulos.
3. Crie o usuário em Authentication → Users e atribua o UUID da organização ao `app_metadata.org_id` de forma administrativa. Consulte `supabase/SETUP.md`.
4. Copie `.env.example` para `.env` e configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
5. Instale dependências com `pnpm install`.
6. Rode `pnpm dev` para desenvolvimento ou `pnpm run build` para compilar.

Não existe usuário seed nem senha no código: credenciais devem ser criadas no projeto Supabase do operador. Nunca exponha `service_role` em variáveis `VITE_*`.

## Segurança

As policies usam `app_metadata.org_id` confiável, grants mínimos, verificações de leitura/escrita e FKs compostas. A view `customer_ltv` usa `security_invoker = true`. A interface filtra as queries por `org_id`, e o RLS mantém a barreira final no banco.

Em desenvolvimento, quando o Supabase não está configurado, a tela de login oferece “Entrar na demonstração”. O modo usa somente registros fictícios e é somente leitura. O botão de entrada não aparece em builds de produção; as fixtures ficam em um chunk dinâmico.

## Comandos

- `pnpm install`
- `pnpm dev`
- `pnpm run typecheck`
- `npm run build`

O repositório inclui `Dockerfile` e `server.mjs` para servir o bundle SSR e arquivos públicos em produção. A publicação é uma operação separada; não copie valores de desenvolvimento para produção.

## Validação desta entrega

`pnpm install --frozen-lockfile` e `pnpm run typecheck` passaram. `npm run build` gerou os bundles client e SSR; o bundle principal do cliente ficou em 704,52 kB (207,63 kB gzip). O build avisa que esse chunk passa de 500 kB, mas conclui com sucesso. A comparação com o checkpoint sem configuração runtime (495,40 kB) confirmou que naquele build o SDK Supabase era eliminado por tree-shaking; o build atual mantém o SDK necessário para aceitar configuração Supabase em runtime.

O entrypoint Node do container foi iniciado localmente e respondeu HTTP 200 em `/login` (health path sem autenticação), `/app`, `/app/clientes`, `/manus-routes.json` e `/runtime-config.js`. O script de configuração runtime aparece no HTML SSR antes do bundle de hidratação.

O SQL ainda depende de execução no projeto Supabase de destino e login/RLS precisam ser validados nesse banco. Configure o projeto, aplique `supabase/CRM_SCHEMA.sql`, crie o usuário e atribua `app_metadata.org_id` conforme `supabase/SETUP.md`. Em publicação Webdev, forneça os valores de produção `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` pelo fluxo seguro de configuração; o servidor os expõe somente como configuração pública necessária ao cliente Supabase. Nunca use `service_role` no navegador.
