# 🛡️ Blast Radius Guardian

O **Blast Radius Guardian** é uma GitHub Action inteligente projetada para prevenir *Breaking Changes* silenciosas em arquiteturas de microsserviços e monorepos. 

Ele não apenas roda testes unitários; ele entende o grafo de dependências do seu projeto, analisa mudanças em contratos de API (OpenAPI), schemas de banco de dados (SQL/Prisma) e contratos de tipos (TypeScript), reportando visualmente o "raio de explosão" (*blast radius*) de qualquer modificação.

---

## 🗺️ Como Funciona (Arquitetura)

O Guardian executa uma pipeline estática e inteligente cada vez que um Pull Request é aberto ou atualizado:

```mermaid
graph TD
    PR[PR Event] --> Diff(Diff Parser)
    Diff --> Graph(Graph Resolver)
    
    subgraph Analyzers
        OpenAPI[OpenAPI Analyzer]
        DB[DB Analyzer]
        AST[AST Type Analyzer]
    end
    
    Graph --> OpenAPI
    Graph --> DB
    Graph --> AST
    
    OpenAPI & DB & AST --> Pipeline(Pipeline Engine)
    Pipeline --> LLM(LLM Enrichment)
    LLM --> Output(GitHub Comment Upsert)
```

---

## 🚀 Funcionalidades Principais

*   **🔍 Analisadores Especializados:**
    *   **OpenAPI:** Detecta remoção de endpoints, quebra de contratos de request/response e campos obrigatórios.
    *   **Database:** Identifica operações destrutivas (`DROP TABLE/COLUMN`, `ALTER TYPE`) em migrações.
    *   **AST (Typescript):** Rastreia assinaturas alteradas em `interfaces` e `types` exportados.
*   **🕸️ Grafo de Dependências:** Auto-discovery de serviços via `package.json` (workspaces) e análise de importações, permitindo mapear o impacto transitivo de uma mudança (A depende de B, que depende de C).
*   **🧠 IA Enriquecida:** Utiliza Vercel AI SDK para explicar o *impacto* da quebra em linguagem natural e sugerir correções.
*   **🛡️ Supressão:** Suporte a tags `# blast-radius-ignore` para suprimir falsos positivos.

---

## ⚙️ Configuração (`.blast-radius.yml`)

Coloque este arquivo na raiz do repositório que deseja analisar:

```yaml
graph_depth: 3
pr_limits:
  max_files: 50
llm:
  provider: 'openai'
  model: 'gpt-4o'
```

---

## ⚡ Setup da Action

No seu arquivo `.github/workflows/blast-radius.yml`:

```yaml
jobs:
  analyze:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: seu-usuario/blast-radius-guardian@main
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          llm-api-key: ${{ secrets.OPENAI_API_KEY }}
```

---

## 🛠️ Stack Tecnológica
*   **Linguagem:** TypeScript + Node.js 20
*   **Bundler:** `esbuild` (bundle único para alta performance)
*   **AST/Parsing:** `ts-morph` (Typescript), `node-sql-parser` (DB)
*   **Validação:** `zod`
*   **IA:** Vercel AI SDK (Structured Outputs)
*   **Qualidade:** Biome (Lint/Format) & Vitest
