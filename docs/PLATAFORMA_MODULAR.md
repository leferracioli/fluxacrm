# Fluxa — direção da plataforma base modular

## Objetivo

O Fluxa é um CRM com atendimento. Sua promessa é integrar as partes do negócio, ajudar a gerir tarefas e dar clareza sobre os dados da operação. Seu diferencial é a camada de inteligência que conecta essas informações e ajuda a pessoa a entender o que está acontecendo e o que merece atenção.

O produto terá uma base comum e módulos ativáveis por organização para adaptar o CRM ao modelo de negócio. Toda empresa começa com uma assinatura padrão e pode adicionar funções em pacotes como +2, +4 ou uma composição personalizada. O modelo comercial ainda precisa definir quais módulos entram em cada pacote e seus preços. A modularidade organiza a adaptação; ela não substitui a identidade central do Fluxa como CRM com atendimento.

## Estado atual observado

- A aplicação tem autenticação Supabase e associa a sessão a uma organização via `app_metadata.org_id`.
- O banco já separa dados por `org_id` e usa RLS para clientes, interações e ordens de serviço.
- O CRM implementa clientes, histórico, LTV, Inbox e uma integração de WhatsApp.
- A navegação é definida estaticamente em `AppShell`; não há catálogo de módulos nem controle de capacidades por assinatura.
- A especificação atual do CRM está focada em empresas de serviço. As experiências de salão e instituto-escola são protótipos de soluções verticais e devem orientar módulos, não virar versões independentes do produto.
- O fluxo de organização atual suporta um `org_id` por usuário. Para equipes e múltiplas organizações por pessoa, será necessário evoluir para associação usuário-organização com papéis.

## Proposta de produto

### Decisões fechadas

- A assinatura padrão já entrega um CRM utilizável com contatos e histórico, atendimento, tarefas/próximos passos e visão básica da operação.
- Módulos adicionam processos especializados do negócio; não removem do núcleo o atendimento ou a gestão cotidiana.
- O CRM padrão inclui um funil básico. Funis personalizados são uma oferta adicional.
- Os pacotes +2 e +4 permitem escolher módulos do catálogo, respeitando dependências; combinações fora desses pacotes podem ser personalizadas.
- No piloto, os módulos serão concedidos manualmente por administração; integração de cobrança fica para uma fase posterior.

### Núcleo comum — assinatura padrão

O núcleo oferece a experiência central de CRM com atendimento e integra o trabalho cotidiano da equipe:

- conta, organização e perfil do negócio;
- membros e permissões básicas;
- cadastro e visão centralizada de clientes/contatos;
- histórico de atendimento e interações conectado ao contato;
- registro e acompanhamento de tarefas e próximos passos;
- busca, campos comuns, configurações e dados exportáveis;
- painel inicial com clareza sobre a operação, pendências e indicadores comuns;
- gestão dos módulos e da assinatura.

Alunos, pacientes modelo, clientes de salão e outros públicos compartilham identidade e histórico no CRM. Os módulos acrescentam etapas, objetos e regras específicas do negócio, sem duplicar contatos, tarefas ou conversas. A camada de inteligência deve atravessar o núcleo e os módulos: relacionar atividade, tarefas e dados da operação para destacar contexto, gargalos e próximas ações. Recursos inteligentes específicos podem variar por módulo, mas integração e clareza são princípios do produto.

O funil básico acompanha contatos em um fluxo padrão. Personalização de etapas, múltiplos funis especializados e regras próprias de jornada pertencem ao módulo de Funis personalizados; o escopo exato desse módulo ainda será definido.

### Matriz inicial do piloto Roberta

| Núcleo padrão do Fluxa | Módulos adicionais do piloto |
| --- | --- |
| CRM de contatos, histórico e atendimento | Agenda |
| Tarefas e próximos passos | Cursos |
| Visão básica da operação e inteligência transversal | Funis personalizados: jornadas distintas para alunos e pacientes modelo |
| Funil básico padrão |  |

Esta matriz define escopo funcional inicial, não preço. A Roberta está aprovada como piloto com Agenda, Cursos e Funis personalizados.

### Módulos

Cada módulo deve ter uma chave estável, nome e descrição, rotas e itens de navegação, permissões, dependências, configuração própria e migrations de dados quando necessárias. Exemplos possíveis a validar: Agenda, Ordens de serviço, Funis personalizados, Cursos e Comissões. WhatsApp e atendimento fazem parte da identidade do Fluxa; níveis de automação ou integrações específicas podem variar por pacote, mas o atendimento não deve ser tratado como um acessório alheio ao CRM.

O catálogo será controlado pelo produto. Não será execução arbitrária de plugins de terceiros. A assinatura habilita chaves de módulo específicas, e limites comerciais (por exemplo, número de usuários ou volume) são capacidades distintas da quantidade de módulos.

### Acesso e cobrança

- O backend é a fonte confiável para plano, módulos ativos, limites e estado da assinatura.
- A interface pode ocultar ou apresentar como bloqueadas as áreas sem acesso, mas isso não substitui a autorização no servidor e no banco.
- RLS continua isolando dados por organização; permissões do módulo e papel do membro adicionam autorização funcional.
- Alterar uma assinatura não apaga dados do módulo. Desativar deve suspender o acesso e preservar dados conforme política de retenção definida.
- Catálogo, preço, cobrança e período de tolerância permanecem decisões comerciais pendentes; não codificar valores presumidos.

## Contrato técnico inicial

Modelo conceitual a validar antes das migrations:

- `organizations`: organização/conta contratante e perfil do negócio;
- `organization_members`: vínculo usuário-organização, papel e estado do vínculo;
- `modules`: catálogo administrado pelo produto;
- `organization_modules`: módulos habilitados por organização, origem (plano ou complemento), estado e datas;
- `subscriptions` ou uma integração de billing: plano, estado e período, sem misturar esses dados com o catálogo funcional;
- `module_settings`: configurações por organização e módulo, apenas quando não pertencerem naturalmente a uma entidade própria.

O catálogo de módulos é definido pelo produto no código e associado a chaves estáveis. Entitlements opcionais são armazenados por organização; a base CRM é sempre incluída e não precisa de entitlement. Não confiar em nomes de rota ou módulos enviados pelo navegador. Verificar acesso no backend para operações protegidas; RLS deve permanecer como barreira final para dados de uma organização. No piloto, a concessão é administrativa; integração de cobrança fica para depois.

## Sequência de desenvolvimento

### Fase 1 — Base e contrato modular

1. Confirmar o que entra na assinatura padrão e quais dados são universais.
2. Definir catálogo, dependências, papéis, estados de acesso e comportamento quando um módulo é removido.
3. Criar migrations aditivas para associação de membros e entitlements sem interromper o CRM atual.
4. Implementar um serviço central de capacidades por organização e um registro de módulos no frontend.
5. Fazer a navegação refletir os módulos ativos e proteger também as rotas e operações.

### Fase 2 — Onboarding e operação da conta

1. Criar organização e primeiro administrador com fluxo seguro.
2. Coletar perfil do negócio e sugerir uma configuração inicial.
3. Mostrar módulos disponíveis, ativos e bloqueados com explicação simples.
4. Implementar gestão de equipe e configurações essenciais.

### Fase 3 — Primeiro vertical validado

O Instituto Roberta Reis está disponível para atuar como piloto. Escopo funcional aprovado: CRM padrão com funil básico mais três módulos adicionais — Agenda, Cursos e Funis personalizados para jornadas de alunos e pacientes modelo. A estrutura comercial do pacote que contemplará esses módulos permanece em aberto.

### Fase 4 — Preparação para produção

Fechar configuração de produção, políticas de acesso, observabilidade, backup/recuperação, suporte, termos e privacidade, cobrança (quando definida), domínio e publicação. Validar login, isolamento entre organizações, permissões por módulo, fluxos críticos e operação real com uma organização piloto.

### Fase 5 — Expansão gradual

Priorizar novos módulos pelo problema validado e uso observado. Cada módulo novo deve reutilizar contatos, identidade, permissões, eventos e padrões visuais da plataforma.

## Critérios para considerar a base pronta

- Uma organização consegue criar sua conta e configurar o negócio sem intervenção técnica rotineira.
- Um administrador consegue convidar e remover membros com papéis claros.
- Uma conta vê apenas dados da própria organização, inclusive em APIs e realtime.
- O acesso aos módulos corresponde ao entitlement da organização e é aplicado também fora da interface.
- Ativar um módulo habilita suas rotas e capacidades; desativá-lo impede novo uso e preserva dados.
- O produto funciona em uma implantação de produção monitorada e com recuperação documentada.
- Existe ao menos um caso piloto usando a plataforma com dados e operação reais.

## Decisões que continuam abertas

- Preço, cobrança, limites de usuários e condições de upgrade/downgrade.
- Primeiro vertical a levar a produção: salão ou instituto-escola.
- Um usuário poderá participar de várias organizações desde o primeiro lançamento?
- Estratégia de integração de WhatsApp para produção e requisitos de disponibilidade.
- Primeira definição concreta da camada de inteligência: quais sinais e recomendações ajudam a equipe a agir, e quais podem ser entregues com os dados já disponíveis.

## Próxima entrega técnica

Antes de alterar o banco, fechar uma matriz curta de capacidades do CRM central versus extensões modulares e revisar os fluxos de conta/organização existentes. Em seguida implementar a camada de organização-membro e capacidades em migrations compatíveis, preservando o CRM com atendimento e permitindo ativar o primeiro módulo por organização.
