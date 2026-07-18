# Cenário de Teste: Prevenção de Quebra de Contrato em Microsserviços

Este documento detalha o fluxo de trabalho simulado para testar o **Blast Radius Guardian** em um ambiente realistico, demonstrando seu valor prático em arquiteturas distribuídas.

## 1. Arquitetura do Ecosistema

Para simular um ambiente corporativo real, modelamos três microsserviços interconectados:

1.  **`auth-service` (Provider/Core):** 
    *   Serviço fundacional responsável por gerenciar identidades e emitir tokens.
    *   Possui um contrato formal via `openapi.yaml`.
    *   É a raiz do grafo de dependências deste escopo.

2.  **`payment-service` (Consumer Intermediário):**
    *   Serviço de faturamento e processamento de pagamentos.
    *   Possui dependência estrita e estrutural (via `package.json`) do `@acme/auth-service` para validar usuários e checar estornos atrelados a contas.

3.  **`api-gateway` (Edge/Consumer Final):**
    *   Roteador e porta de entrada pública do ecossistema.
    *   Agrupa as dependências de `@acme/auth-service` e `@acme/payment-service`.

### Grafo de Risco (Blast Radius)

Qualquer alteração crítica no nó raiz gerará o seguinte vetor de impacto transitivo:

```mermaid
graph TD;
  auth-service -->|Impacts| payment-service;
  auth-service -->|Impacts| api-gateway;
  payment-service -->|Impacts| api-gateway;
```

---

## 2. A Simulação: Dia a Dia de Desenvolvimento

### O Contexto
Um desenvolvedor assume a tarefa de "Limpeza e otimização do serviço de Autenticação", focado em remover código legado.

### A Ação (O Gatilho da Quebra)
O desenvolvedor acessa o repositório e, ao revisar os endpoints descritos em `auth-service/openapi.yaml`, deduz incorretamente que o endpoint para busca individual de perfil (`GET /users/{id}`) não é mais necessário pelas interfaces mais recentes.
Ele remove o respectivo trecho do YAML, realiza o commit e abre um Pull Request visando realizar o merge dessa alteração em produção.

### A Execução do Blast Radius Guardian
Ao receber o evento `pull_request`, a Action é triggada nativamente no runner do GitHub.

1.  **Parsing de Diff:** O `OpenApiAnalyzer` varre o patch e intercepta a exclusão das linhas referentes ao *path* `/users/{id}`.
2.  **Cálculo do Grafo:** O `Dependency Graph Builder` (via AST/Workspace scan) lê as declarações de dependência, descobrindo instantaneamente que `payment-service` e `api-gateway` englobam o `auth-service`.
3.  **Enriquecimento LLM (Se ativado):** A IA capta o erro de deleção e elabora uma resposta explicando por que remover rotas base compromete consumidores dependentes.

### O Resultado Visual (Feedback Cycle Rápido)
Antes de qualquer rotina longa de E2E rodar, ou pior, da quebra chegar a um ambiente de homologação, o Pull Request é comentado automaticamente pelo bot do **Blast Radius Guardian**, com severidade `error`:

*   **Identificação do Erro Crítico:** `openapi-path.remove` acionado.
*   **Mapa Visual:** O comentário exibe um gráfico de fluxo atestando que os times/squads do `payment-service` e do Gateway terão suas rotinas afetadas e serviços provavelmente degradados.
*   **Veredito de Segurança:** A pipeline bloqueia o merge (Exit code 1).

### Benefícios Obtidos no Cenário
- **Economia de Tempo e CI:** Bloqueio veloz sem a necessidade de esperar compilações demoradas.
- **Transparência Arquitetural:** O desenvolvedor entende o conceito de *Blast Radius* e as implicações downstream de suas mudanças (silos quebrados).
- **Contenção Produtiva:** Prevenção de um *incident/downtime* severo caso os microsserviços consumidores não conseguissem contatar os dados essenciais de autenticação removidos do contrato da API.
