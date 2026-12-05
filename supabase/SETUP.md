# Configuração do Supabase — CRM Fluxa

## 1. Preparar o projeto

Crie um projeto Supabase e abra **SQL Editor**. Execute `CRM_SCHEMA.sql` integralmente como administrador. Em seguida, execute os arquivos de `migrations/` em ordem crescente. O schema inicial cria o seed Fluxa Demo: 1 organização, 5 clientes e 3 ordens de serviço; o trigger registra as OS na timeline. Também adiciona duas interações antigas para demonstrar o widget de reativação. As migrations acrescentam recursos incrementais como Inbox, entitlements e tarefas/funil padrão.

As OS seed são inseridas como abertas e então transitadas para concluídas; assim, o trigger registra tanto a criação quanto a conclusão. IDs fixos e a condição de transição evitam repetir eventos de conclusão quando o seed é reaplicado.

## 2. Criar e autorizar um usuário

Crie um usuário de login por e-mail/senha em **Authentication → Users** (ou convide-o). O schema não cria usuário ou senha seed: isso evita credenciais fictícias e depende do seu projeto.

Atribua a organização ao usuário por meio de `app_metadata`, editável somente por um administrador/servidor. No SQL Editor, substitua `<UUID_DO_USUARIO>` pelo ID real visto em Authentication → Users:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
  || jsonb_build_object('org_id', '00000000-0000-0000-0000-000000000001')
where id = '<UUID_DO_USUARIO>'::uuid;
```

Depois, saia e entre novamente no CRM para receber um JWT atualizado. Se for vincular o usuário a outra organização, use o respectivo UUID existente em `organizations`. Não permita que o usuário escolha ou altere `app_metadata` por uma tela pública.

## 3. Configurar o app localmente

Na raiz do projeto, copie `.env.example` para `.env` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com os valores públicos exibidos em **Project Settings → API**. A chave `anon`/`publishable` pode ser usada no browser com RLS habilitado; nunca use `service_role` no cliente. Depois execute `pnpm install` e `npm run dev`.

Sem as duas variáveis, o build continua possível e a tela de login informa que é necessário configurar o Supabase. O app exige um usuário autenticado e um claim `app_metadata.org_id`; não habilita acesso de demonstração nem contorna RLS.

## 5. Configuração de produção Webdev

Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no escopo **Production** pelo fluxo seguro do projeto; não reutilize automaticamente valores de Development. O container lê esses valores em runtime e os fornece ao navegador por `/runtime-config.js`. A chave anon/publishable é pública e depende de RLS, mas `service_role` nunca deve ser configurada no cliente.

## 6. Segurança do schema

O campo `phone` tem um check constraint para formato E.164; em bases antigas a constraint é adicionada `NOT VALID` para proteger novos inserts/updates sem bloquear a migração por dados legados. Corrija registros antigos antes de validar a constraint se necessário.

O claim foi movido de `user_metadata.org_id` para `app_metadata.org_id`: `user_metadata` é controlável pelo usuário e não deve decidir autorização. As políticas são deny-by-default, aplicadas ao papel `authenticated`, com verificações `USING` e `WITH CHECK` conforme operação. A view `customer_ltv` usa `security_invoker = true`, então respeita as políticas subjacentes; o cliente não calcula LTV. FKs compostas garantem que `org_id` e `customer_id` de OS/interações/tarefas correspondam ao mesmo cliente/organização. Tarefas e entitlements têm policies por organização; concessões de módulos só podem ser feitas administrativamente, enquanto cada organização só lê seus próprios entitlements. A função `organization_has_module()` fica vinculada ao claim JWT e pode ser usada nas policies das futuras tabelas modulares.

Se o schema antigo já existia, o script troca as políticas nomeadas e acrescenta as chaves compostas quando possível. Antes de aplicar em produção, faça backup e resolva dados históricos que possam associar customer, OS ou interação a organizações diferentes.
