# Cacho's Tools — Análise do Sistema

> Documento de referência para futuras alterações. Gerado a partir da leitura completa do código em 29/10/2026 (commit `791c7b8`).
> Quando mudar algo estrutural (rotas, formatos de CSV, chaves de `localStorage`, scripts injetados), atualize este arquivo.

---

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Stack e como rodar](#2-stack-e-como-rodar)
3. [Estrutura de pastas](#3-estrutura-de-pastas)
4. [Arquitetura](#4-arquitetura)
5. [Mapa de rotas e ferramentas](#5-mapa-de-rotas-e-ferramentas)
6. [Módulo Avaliador (código, prints e mobile)](#6-módulo-avaliador)
7. [Ferramentas Moodle](#7-ferramentas-moodle)
8. [Ferramentas do Sistema Acadêmico](#8-ferramentas-do-sistema-acadêmico)
9. [Fluxos de dados entre ferramentas](#9-fluxos-de-dados-entre-ferramentas)
10. [Contratos de formato (CSV / JSON)](#10-contratos-de-formato-csv--json)
11. [Persistência (`localStorage`)](#11-persistência-localstorage)
12. [Integrações externas e valores fixos](#12-integrações-externas-e-valores-fixos)
13. [Convenções do código](#13-convenções-do-código)
14. [Bugs e problemas conhecidos](#14-bugs-e-problemas-conhecidos)
15. [Dívida técnica e melhorias sugeridas](#15-dívida-técnica-e-melhorias-sugeridas)
16. [Guia rápido: onde mexer para…](#16-guia-rápido-onde-mexer-para)

---

## 1. Visão geral

**Cacho's Tools — Suite do Professor** é uma aplicação web **100% client-side** (não há backend, API routes nem banco de dados) que reúne ferramentas para um professor do IFMS:

- **Avaliar atividades de alunos** a partir das pastas baixadas do Moodle (HTML/CSS/JS, prints de tela ou projetos React/Vite), com nota automática por similaridade com um gabarito, detecção de plágio e avaliação opcional por IA (via gateway OmniRoute local).
- **Automatizar o Moodle** (`presencial.ifms.edu.br`): coletar notas, lançar notas via CSV, criar aulas com vídeo do YouTube em vários cursos, clonar recursos entre cursos.
- **Automatizar o Sistema Acadêmico do IFMS** (`academico.ifms.edu.br`): extrair o plano de ensino, preencher o diário, gerar e cadastrar avaliações, preencher a proposta de trabalho, lançar notas.

As automações do Moodle e do Acadêmico funcionam **gerando scripts JavaScript** que o professor executa na página do sistema-alvo, colando no console (F12) ou arrastando um **bookmarklet** para a barra de favoritos. A aplicação nunca acessa esses sistemas diretamente: quem faz as requisições é o script, já autenticado com a sessão do navegador.

---

## 2. Stack e como rodar

| Item | Versão / detalhe |
|---|---|
| Framework | **Next.js 16.2.9** (App Router). Atenção: o [AGENTS.md](AGENTS.md) avisa que esta versão tem breaking changes e que a documentação da versão instalada está em `node_modules/next/dist/docs/`. Consulte antes de alterar algo do framework. |
| UI | React **19.2.4**, Tailwind CSS **v4** (via `@tailwindcss/postcss`), DaisyUI **5** (`@plugin "daisyui"` em [globals.css](src/app/globals.css)) |
| Linguagem | JavaScript (sem TypeScript). Alias `@/*` → `./src/*` em [jsconfig.json](jsconfig.json) |
| Bibliotecas | `react-markdown` (render das respostas da IA), `react-syntax-highlighter` (Prism, tema `vscDarkPlus`), `@stackblitz/sdk` (preview dos projetos React), `xlsx` (instalada, **não usada**) |
| Lint | ESLint 9 + `eslint-config-next/core-web-vitals` ([eslint.config.mjs](eslint.config.mjs)) |
| Testes | **Nenhum** |

```bash
npm install
npm run dev     # http://localhost:3000
npm run build && npm start
npm run lint
```

**Variável de ambiente** (arquivo `.env.local`, ignorado pelo git):

```
OMNIROUTE_BASE_URL=http://127.0.0.1:20128/v1
OMNIROUTE_API_KEY=<chave criada no painel do OmniRoute>
OMNIROUTE_MODEL=auto
# OMNIROUTE_VISION_MODEL=<opcional, modelo com visão para os prints>
```

Sem a chave, tudo funciona exceto as abas/botões de IA. A chave fica só no servidor (usada pela Route Handler `/api/ai`); o navegador recebe apenas `AI_ENABLED` e `AI_MODEL_LABEL`, definidos em `next.config.mjs`. Mudanças no `.env.local` exigem reiniciar o `npm run dev`.

---

## 3. Estrutura de pastas

```
cachos-tools/
├── moodle_preecher.js          # Versão avulsa/antiga do Preenchedor de Notas Moodle (fora do app; ver §14)
├── src/
│   ├── app/                    # Rotas (App Router). Todas as páginas são 'use client'
│   │   ├── layout.js           # Layout raiz (server): fontes, <html data-theme="dark">, ClientLayout
│   │   ├── page.js             # Dashboard "/"
│   │   ├── globals.css         # Tailwind v4 + DaisyUI + utilities customizadas
│   │   ├── avaliador/          # Avaliador WEB (modo "code")
│   │   ├── avaliador-prints/   # Avaliador de Prints (modo "print")
│   │   ├── avaliador-mobile/   # Avaliador Mobile (modo "mobile")
│   │   ├── coletor-notas/      # Moodle: coletar notas do relatório do avaliador
│   │   ├── preenchedor-notas/  # Moodle: lançar notas via CSV
│   │   ├── criador-aula/       # Moodle: criar página com vídeo do YouTube em N cursos
│   │   ├── copiador-recursos/  # Moodle: clonar um recurso para N cursos
│   │   ├── vinculador-turmas/  # Moodle: grupos de IDs de curso (localStorage)
│   │   └── academico/
│   │       ├── coletor-plano/          # Extrai o plano de ensino (HTML → CSV)
│   │       ├── preenchedor-diario/     # Preenche o diário a partir do CSV do plano
│   │       ├── preenchedor-notas/      # Lança notas no acadêmico
│   │       ├── gerador-avaliacoes/     # Gera o calendário de avaliações (CSV)
│   │       ├── preenchedor-avaliacoes/ # Cadastra as avaliações (POST no acadêmico)
│   │       └── preenchedor-proposta/   # Preenche a Proposta de Trabalho
│   ├── components/
│   │   ├── layout/             # ClientLayout, Sidebar (menu), PageHeader
│   │   ├── avaliador/          # Toda a UI do avaliador (cards, modais, upload, plágio)
│   │   └── ui/                 # Card, CardHeader, ActionCard, BookmarkletLink, CodeBlock
│   ├── contexts/               # Estado global (React Context)
│   │   ├── SidebarContext.jsx  # Menu recolhido / aberto no mobile
│   │   ├── ToastContext.jsx    # Notificações (toast.success/error/warning/info)
│   │   ├── AppContext.jsx      # Avaliador de código: gabarito, alunos, scores, plágio, IA, filtros
│   │   ├── PrintContext.jsx    # Avaliador de prints: imagens, hashes, plágio visual
│   │   ├── MobileContext.jsx   # Avaliador mobile: arquivos dos projetos React
│   │   └── GradingContext.jsx  # Notas manuais, comentários, duplas, plágio confirmado, export CSV
│   ├── hooks/
│   │   ├── useSharedCourses.js # Texto de cursos destino compartilhado (localStorage)
│   │   └── useCourseGroups.js  # Leitura dos grupos do Vinculador de Turmas
│   ├── scripts/                # Geradores de scripts injetados nos sistemas externos
│   │   ├── moodle-scripts.js
│   │   └── academico-scripts.js
│   └── utils/                  # Lógica pura (sem React)
│       ├── htmlComparison.js   # Scores HTML/CSS/JS, conceitos, cores, diff
│       ├── plagiarism.js       # Plágio entre alunos (código)
│       ├── imageHash.js        # dHash perceptual + plágio visual + resize p/ IA
│       ├── aiClient.js         # Prompts de IA; envia texto/imagens para /api/ai (OmniRoute)
│       ├── fileHandlers.js     # Leitura de pastas (File System Access API) e agrupamento por aluno
│       └── csvExport.js        # CSV de scores do avaliador de código
└── public/                     # Só os SVGs padrão do create-next-app (não usados)
```

---

## 4. Arquitetura

### 4.1 Árvore de providers

```
RootLayout (server)                      src/app/layout.js
└── ClientLayout ('use client')          src/components/layout/ClientLayout.jsx
    └── ToastProvider
        └── SidebarProvider
            ├── Sidebar                  menu fixo à esquerda (260px / 72px recolhido)
            └── MainContent → <main> → página da rota
```

As **páginas do avaliador** montam seus próprios providers (idêntico nas 3 rotas, muda só o `mode`):

```
AppProvider → PrintProvider → MobileProvider → GradingProvider → <AvaliadorContent mode="code|print|mobile" />
```

Consequências importantes:

- **O estado do avaliador vive só enquanto a rota estiver montada.** Navegar pelo menu para outra ferramenta desmonta os providers e **perde todas as notas e comentários digitados**. O aviso `beforeunload` do `GradingContext` só cobre recarregar e fechar a aba, não a navegação interna do Next (ver §14, bug A1).
- Cada modo tem seu próprio `AppProvider`, então o gabarito de código carregado em `/avaliador` **não** está disponível em `/avaliador-prints`.
- Os três modos compartilham `GradingContext` dentro da mesma rota; a exportação "Baixar Notas" junta alunos de código, prints e mobile, mas na prática só um modo tem dados por rota.

### 4.2 Tudo é client-side

- Todas as páginas têm `'use client'`. Só [layout.js](src/app/layout.js) é server component, para `metadata` e `next/font`.
- Leitura de arquivos: **File System Access API** (`window.showDirectoryPicker`), que só existe em Chromium (Chrome/Edge). Existe um fallback com `<input webkitdirectory>` apenas no modo código.
- Previews de HTML rodam em `<iframe srcDoc sandbox="allow-scripts">`.
- IA: `fetch` direto do navegador para `generativelanguage.googleapis.com`.

### 4.3 Tema e estilo

- `data-theme="dark"` fixo no `<html>` (DaisyUI) + variante `dark:` customizada em [globals.css](src/app/globals.css).
- Os componentes usam **duas linguagens de estilo misturadas**: classes DaisyUI (`base-200`, `alert-success`, `text-base-content/50`) e classes Tailwind "puras" com `dark:` (`bg-slate-50 dark:bg-slate-900`). As páginas mais novas usam o segundo padrão.
- Utilities próprias: `sidebar-transition`, `text-gradient`, `glass-card`, `animate-pulse-glow`, `score-ring-rotate`.

---

## 5. Mapa de rotas e ferramentas

| Rota | Nome no menu | Grupo | O que faz | Arquivo principal |
|---|---|---|---|---|
| `/` | Dashboard | Geral | Cards de atalho. **Mostra só 4 ferramentas**, a lista `TOOLS` está desatualizada em relação ao menu | [app/page.js](src/app/page.js) |
| `/avaliador` | Avaliador de WEB | Moodle | Nota automática de HTML/CSS/JS vs. gabarito, plágio, IA | [AvaliadorContent.jsx](src/components/avaliador/AvaliadorContent.jsx) |
| `/avaliador-prints` | Avaliador de Prints | Moodle | Galeria de prints por aluno, plágio visual (dHash), IA Vision | idem + [PrintDetailModal.jsx](src/components/avaliador/PrintDetailModal.jsx) |
| `/avaliador-mobile` | Avaliador Mobile | Moodle | Árvore de arquivos + preview StackBlitz + IA de projetos React/Vite | idem + [MobileDetailModal.jsx](src/components/avaliador/MobileDetailModal.jsx) |
| `/coletor-notas` | Coletor de Notas | Moodle | Script que lê o relatório de notas do Moodle → JSON → tabela/CSV | [coletor-notas/page.js](src/app/coletor-notas/page.js) |
| `/preenchedor-notas` | Preenchedor de Notas | Moodle | Script que lê o CSV do avaliador e preenche a "Avaliação rápida" | [preenchedor-notas/page.js](src/app/preenchedor-notas/page.js) |
| `/criador-aula` | Criador de Aulas | Moodle | Wizard de 3 passos: vídeo → HTML → script que cria a página em N cursos | [criador-aula/page.js](src/app/criador-aula/page.js) |
| `/copiador-recursos` | Copiador de Recursos | Moodle | Script que copia o formulário de edição de um recurso para N cursos | [copiador-recursos/page.js](src/app/copiador-recursos/page.js) |
| `/vinculador-turmas` | *(fora do menu)* | — | CRUD de grupos de IDs de curso do Moodle. Só aparece no Dashboard | [vinculador-turmas/page.js](src/app/vinculador-turmas/page.js) |
| `/academico/coletor-plano` | Coletor de Plano | Acadêmico | Cola o HTML do plano de ensino → baixa `plano_ensino.csv` | [coletor-plano/page.js](src/app/academico/coletor-plano/page.js) |
| `/academico/preenchedor-diario` | Preenchedor de Diário | Acadêmico | CSV do plano → bookmarklet que preenche o conteúdo de cada aula | [preenchedor-diario/page.js](src/app/academico/preenchedor-diario/page.js) |
| `/academico/preenchedor-notas` | Preenchedor de Notas | Acadêmico | CSV `nome;nota` → script de console que preenche uma coluna | [academico/preenchedor-notas/page.js](src/app/academico/preenchedor-notas/page.js) |
| `/academico/gerador-avaliacoes` | Gerador de Avaliações | Acadêmico | Grupos de turmas + datas das provas → 9 avaliações por turma → CSV | [gerador-avaliacoes/page.js](src/app/academico/gerador-avaliacoes/page.js) |
| `/academico/preenchedor-avaliacoes` | Preenchedor de Avaliações | Acadêmico | CSV do gerador → bookmarklet que faz POST de cada avaliação | [preenchedor-avaliacoes/page.js](src/app/academico/preenchedor-avaliacoes/page.js) |
| `/academico/preenchedor-proposta` | Preenchedor de Proposta | Acadêmico | Plano antigo + avaliações + HTML da tabela nova → bookmarklet que preenche a Proposta | [preenchedor-proposta/page.js](src/app/academico/preenchedor-proposta/page.js) |

O menu lateral é definido no array `NAV_GROUPS` em [Sidebar.jsx](src/components/layout/Sidebar.jsx). O item ativo é calculado com `pathname.startsWith(item.href)`.

---

## 6. Módulo Avaliador

### 6.1 Estrutura de pastas esperada (download do Moodle)

```
PastaSelecionada/                              ← o usuário escolhe esta
├── João da Silva_12345_assignsubmission_file/ ← 1 subpasta por aluno
│   ├── index.html
│   ├── style.css
│   └── qualquer/subpasta/script.js            ← busca recursiva
└── Maria Souza_67890_assignsubmission_file/
```

O nome do aluno é extraído da **subpasta de primeiro nível**: remove `_<número>_...` e troca `_`/`-` por espaço ([fileHandlers.js `extractStudentName`](src/utils/fileHandlers.js)). Essa mesma regex aparece copiada em `AppContext`, `PrintContext` e `MobileContext` para listar as **pastas vazias**: alunos sem arquivo válido entram no CSV de notas com nota `20` e comentário `"era para enviar o codigo"`.

### 6.2 Modo código (`/avaliador`)

**Fluxo** ([UploadSection.jsx](src/components/avaliador/UploadSection.jsx) → [AppContext.jsx](src/contexts/AppContext.jsx)):

1. **Gabarito**: `loadGabarito()` abre uma pasta e lê todos os `.html/.htm/.css/.js` (recursivo). Os arquivos de cada tipo são **concatenados** em ordem: `index.html` primeiro, depois `reset.css`, depois alfabética. Guarda também `gabaritoFilesMap` (nome → conteúdo) e `gabaritoHtmlFiles`, usados no preview.
2. **Pasta dos alunos**: `loadStudentFolder()` + `processFiles()`. Para cada aluno, concatena os arquivos e chama `compareCode(gabarito, aluno)`.
3. **Plágio**: `detectPlagiarism(students)` compara todos os pares (O(n²)).
4. A UI mostra `StatsSection`, `FilterBar` (busca, ordenação, filtro por conceito) e a grade de `StudentCard`. Clicar em um card abre o `DetailModal`.

**Cálculo do score** ([htmlComparison.js](src/utils/htmlComparison.js)). O tipo de foco é escolhido por prioridade **JS > CSS > HTML**: o primeiro tipo que existe **no gabarito e no aluno** define a nota.

| Foco | Dimensão 1 | Dimensão 2 | Dimensão 3 | Linha |
|---|---|---|---|---|
| HTML | Tags: Jaccard do conjunto de tags normalizadas (×0,50) | Hierarquia: LCS da sequência DFS de tags / maior tamanho (×0,40) | Texto: Jaccard das palavras visíveis (×0,10) | `:139` |
| CSS | Seletores: Jaccard (×0,40) | Propriedades: Jaccard (×0,40) | Pares `prop:valor`: Jaccard (×0,20) | `:219` |
| JS | Estrutura: palavras-chave de controle de fluxo (×0,40) | Identificadores: funções, variáveis, métodos (×0,35) | Padrões: DOM/API (`querySelector`, `addEventListener`, `fetch`…) (×0,25) | `:371` |

- Tags equivalentes são normalizadas antes de comparar: `h1–h6 → heading`, `b/strong → bold`, `i/em → italic`, `ul/ol → list` (`TAG_EQUIV`).
- JS e CSS são analisados por **regex**, sem parser. Strings e comentários são removidos antes no JS.
- **Conceito** (`getConcept`): A ≥ 90, B ≥ 75, C ≥ 60, D ≥ 40, F < 40.
- Os rótulos e pesos exibidos na UI ficam em `SCORE_LABELS`. Se mudar um peso, mude nos **dois lugares**: na fórmula e em `SCORE_LABELS`.

**Detecção de plágio** ([plagiarism.js](src/utils/plagiarism.js)):

- Similaridade = `Jaccard(tags) × 0,4 + LCS(tags) × 0,6`. Usa **apenas o HTML** dos alunos.
- Suspeito se `similaridade ≥ 80` **ou** `≥ 2 erros em comum`. Um erro em comum é uma tag HTML **inválida** (fora de `VALID_HTML_TAGS`) com a mesma tag, a mesma profundidade e posição DFS com diferença de no máximo 2.
- Pares com similaridade ≥ 65 aparecem na lista, mesmo sem serem suspeitos.
- "Confirmar Plágio" (`GradingContext.confirmPlagiarism`) dá **nota 20** aos dois alunos e acrescenta `"Plágio na atividade com <outro>"` ao comentário.

**DetailModal** — abas:

| Aba | Conteúdo |
|---|---|
| Preview | Explorador de arquivos estilo VS Code + iframes lado a lado. `buildFullPreview` troca `<link rel=stylesheet>` e `<script src>` pelo conteúdo do `filesMap`, comparando só o nome do arquivo (ignora o caminho) |
| Diff de Tags | Chips de tags: presentes nos dois, faltando ou extras, com contagem |
| Código | Dois painéis com syntax highlight e rolagem sincronizada |
| Plágio | `PlagiarismReport`: pares, erros em comum, comparação de preview/código, IA |
| Avaliação IA | Só aparece com o toggle **IA** ligado e a chave configurada. Roda automaticamente ao abrir a aba |

Atalhos de teclado: `Esc` fecha, `←`/`→` navegam entre alunos (ignorados em input de texto e textarea). `Tab` na nota pula para o comentário. Nota, comentário e dupla têm **debounce** de 600/800 ms antes de gravar no `GradingContext`.

### 6.3 Modo prints (`/avaliador-prints`)

- Coleta imagens (`png/jpg/jpeg/gif/webp/bmp`) e **documentos** (`pdf/doc/docx/txt/rtf/odt`) por aluno ([PrintContext.jsx](src/contexts/PrintContext.jsx)).
- Cada imagem recebe um **dHash** 8×8 (64 bits) via canvas ([imageHash.js](src/utils/imageHash.js)).
- Plágio visual: para cada par de alunos, pega a **maior** similaridade entre todas as combinações de imagens (`1 − hamming/64`). Suspeito com ≥ 85, listado com ≥ 75.
- Modal: galeria com miniaturas. PDFs abrem em iframe; outros documentos mostram aviso. Botão **"Formato Incorreto"** grava nota 20 e o comentário `"tipo de arquivo errado no envio era para enviar prints"`.
- IA (modelo com visão via OmniRoute): redimensiona para 1024 px de largura (JPEG 0,85) e envia até 5 prints do aluno e até 3 imagens do gabarito. A resposta é lida no formato `NOTA: n` + `FEEDBACK:`. Se o aluno ainda não tiver nota manual, a nota da IA é **preenchida automaticamente**.
- Não existe UI para carregar o gabarito neste modo (ver §14, A6).

### 6.4 Modo mobile (`/avaliador-mobile`)

- Estrutura esperada: `raiz/Aluno/PastaDoProjeto/...`. Ignora `node_modules`, `.git`, `dist`, `build`, `android`, `ios`, `.expo`, `.next`, `.vite`, `.cache`, `__tests__`.
- Arquivos de texto são lidos como string. Imagens e fontes são lidas como base64 (`isBinary`). Áudio, vídeo, compactados e outros binários são descartados.
- `classifyMobileFile` classifica por caminho: `app | component | style | config | util | asset | data | other`.
- **Preview StackBlitz** ([MobileDetailModal.jsx](src/components/avaliador/MobileDetailModal.jsx) `StackBlitzPreview`): converte o projeto **Vite → template `create-react-app`**:
  - remove a pasta "envelope" quando todos os arquivos estão dentro dela;
  - move `index.html` para `public/index.html`;
  - renomeia `.jsx/.tsx → .js/.ts` e tira a extensão dos imports;
  - injeta `import React` nos arquivos JSX;
  - copia o `main` para `src/index.js`;
  - **substitui o `package.json`** por um fixo (react 18, react-dom, react-router-dom 6, lucide-react). Projetos com outras dependências não rodam no preview.
- IA: sem gabarito. Envia até 8 arquivos (por prioridade de tipo, ~6000 caracteres no total) e pede `NOTA`, `FEEDBACK` e `ERRORS_JSON` (lista de `{file, line, message, severity}`). Os erros aparecem em uma gaveta e, ao clicar, abrem o arquivo correspondente.

### 6.5 Exportações do avaliador

| Botão | Função | Arquivo gerado | Formato |
|---|---|---|---|
| **CSV** (só no modo código) | [csvExport.js `exportCSV`](src/utils/csvExport.js) | `avaliacao_AAAA-MM-DD.csv` | Separador `,`, valores entre aspas, BOM. Colunas: Nome, Arquivo, Tipo Foco, Score Final, Conceito, 3 dimensões, Alertas de Plágio |
| **Baixar Notas** | [GradingContext `exportGradingCSV`](src/contexts/GradingContext.jsx) | `notas_<pasta>_AAAA-MM-DD.csv` | `nome;nota;comentario;plagio`, separador `;`, CRLF, BOM. **É o CSV que o Preenchedor de Notas do Moodle consome** (ver §10) |

Regras do "Baixar Notas":

- A nota exportada é a **nota manual** do professor. O score automático **não** é exportado.
- Pastas vazias recebem nota 20 e `"era para enviar o codigo"`, a menos que já tenham nota.
- Com **"Atividade em Dupla"** ligado, o aluno informado no campo *Dupla* recebe a mesma nota e o comentário `(Nota da dupla com <aluno>)`.
- `;` nos comentários vira `,` e quebras de linha viram espaço.

### 6.6 Integração com IA ([aiClient.js](src/utils/aiClient.js) + [api/ai/route.js](src/app/api/ai/route.js))

- O navegador chama `POST /api/ai` com `{ parts: [{ text } | { image: dataUrl }] }`. A Route Handler converte para o formato da OpenAI e chama `{OMNIROUTE_BASE_URL}/chat/completions` com `Authorization: Bearer OMNIROUTE_API_KEY`.
- Modelo: `OMNIROUTE_MODEL` (padrão `auto`, roteamento automático do OmniRoute). Requisições com imagem usam `OMNIROUTE_VISION_MODEL`, se definido.
- `temperature: 0.3`, `max_tokens: 2048`.
- Não há mais rate limit no cliente: limites de cota, fallback entre provedores e retries ficam com o OmniRoute.
- Os prompts truncam o código (3000 caracteres por lado na avaliação, 2500 na análise de plágio) e pedem respostas em pt-BR com limite de palavras.
- Funções: `evaluateWithAI`, `checkPlagiarismWithAI`, `evaluatePrintWithAI`, `checkPrintPlagiarismWithAI`, `evaluateMobileWithAI`.
- Os resultados ficam em cache por aluno ou par nos contexts (`aiEvaluations`, `aiPlagiarism`, `printAi*`, `mobileAiEvaluations`) e não são refeitos enquanto a rota estiver montada.

---

## 7. Ferramentas Moodle

Todas as ferramentas geram scripts em [src/scripts/moodle-scripts.js](src/scripts/moodle-scripts.js). Os scripts são template strings: o que está dentro de `` ` `` é **código que roda no Moodle**, então escapes como `\\n` e `\\d` são intencionais (ver §13).

### 7.1 Coletor de Notas
- `COLLECTOR_SCRIPT` roda na página **Relatório do avaliador**. Lê `th[data-itemid] .gradeitemheader` (itens de nota) e `tr[data-uid]` (alunos), com nome, e-mail e `.gradevalue` por item.
- Mostra um painel flutuante com o botão "Copiar Dados", que copia um JSON `{headers, data, timestamp}`.
- Na página, o JSON (ou um TSV/CSV colado) vira uma tabela com busca e ordenação, que pode ser exportada como `notas_moodle.csv`.

### 7.2 Preenchedor de Notas
- `PREENCHEDOR_SCRIPT_MOODLE` roda em "Ver todos os envios" com a **Avaliação rápida** ligada. Cria um botão "Carregar Notas CSV".
- Lê o CSV `nome;nota;comentario;...`, normaliza os nomes (minúsculas, sem acento) e procura cada aluno da tabela: primeiro por **igualdade**, depois por **substring nos dois sentidos**.
- Preenche `input.quickgrade[name^=quickgrade_]` e `textarea[name=quickgrade_comments_<id>]` e dispara `change`.
- **Penalidade de atraso**: lê `.latesubmission` e desconta **5 pontos por dia** (só conta os dias inteiros do texto), acrescentando a observação ao comentário.
- O professor ainda precisa clicar em "Salvar todas as avaliações rápidas".

### 7.3 Criador de Aulas
- Passo 1: título + URL do YouTube (`extractYouTubeId` aceita `watch?v=`, `youtu.be/`, `embed/` ou o ID puro).
- Passo 2: `generateMoodleHTML` gera um `<div>` com `<h3>` e iframe responsivo 16:9. Botões para copiar o HTML e o script de um curso só (`generateMoodleCreateScript`).
- Passo 3: lista de cursos (URLs ou IDs; pode carregar um grupo salvo) + seção. `generateDistributeConsoleScript` faz, para cada curso, `GET /course/modedit.php?add=page&course=…&section=…`, preenche `name`, `page[text]` e `display=5` e faz o POST. Espera 500 ms entre cursos.
- O texto dos cursos é compartilhado com o Copiador pela chave `cachos_target_courses`.

### 7.4 Copiador de Recursos
- `generateResourceCopierConsoleScript` roda na página de **edição** de um recurso (`modedit.php?update=…`). Lê o `form.mform` atual, descobre o `modulename` e, para cada curso, busca o formulário em branco `modedit.php?add=<modulename>`, copia todos os campos (exceto `course`, `update`, `sesskey`, `return`, `sr`, campos `*itemid*` etc.) e faz o POST.
- Limitação já avisada na UI: arquivos anexados (draft areas) não são copiados.
- O sucesso é **heurístico**: a resposta tem `course/view.php`, houve redirecionamento ou a resposta não contém `mform`.

### 7.5 Vinculador de Turmas
- CRUD de grupos `{id, name, courses: [ids], createdAt}` em `localStorage['cachos_tools_course_groups']`.
- Os grupos são lidos pelo hook `useCourseGroups` no Criador de Aulas e no Copiador de Recursos (select "Selecionar Grupo Salvo…").
- A página **não está no menu lateral**; só é acessível pelo card do Dashboard.

---

## 8. Ferramentas do Sistema Acadêmico

Scripts em [src/scripts/academico-scripts.js](src/scripts/academico-scripts.js). Várias páginas avisam que **o Acadêmico do IFMS detecta o DevTools aberto e responde 403 nos saves**, por isso usam **bookmarklets** (componente [BookmarkletLink](src/components/ui/BookmarkletLink.jsx), que define o `href` pelo DOM para contornar o bloqueio de `javascript:` do React 19).

### 8.1 Coletor de Plano
- O usuário cola o HTML da página do plano. O parser procura o `<th>` com o texto `DETALHAMENTO DA PROPOSTA DE TRABALHO`, pega a tabela da linha seguinte e gera `plano_ensino.csv` com as colunas `Mês;Período em dias;Nº aulas;Observações;Conteúdo a ser desenvolvido;Metodologia` (`;` no texto vira `,`).

### 8.2 Preenchedor de Diário
- Lê o CSV do plano e usa a coluna 2 (`Nº aulas`) e a coluna 4 (`Conteúdo`). Cada linha ocupa `numAulas` aulas consecutivas do diário.
- O script pega a **segunda `<table>`** da página e os botões `a.edit_conteudo`. Para cada aula: clica em editar, espera o `textarea`, define o valor pelo **setter nativo** (para o jQuery perceber a mudança), dispara `input`, `change` e `blur` e, se `AUTO_SAVE` estiver ligado, clica em `.salvar_conteudo` e espera o textarea sumir.

### 8.3 Preenchedor de Notas (Acadêmico)
- CSV `nome;nota` (a vírgula decimal vira ponto). Gera um **script de console** (não bookmarklet). O script mostra um overlay e o professor clica em um **campo de nota** da coluna desejada. O script então percorre a segunda tabela, compara `row.cells[1]` (nome) por substring e preenche a coluna.

### 8.4 Gerador de Avaliações
- Grupos de turmas próprios em `localStorage['cachos_tools_academico_groups']` (formato `{id, name, classes: [classe_id], createdAt}`, **diferente** do Vinculador do Moodle). Extrai o `classe_id` de URLs `/diario/<id>/...` ou de números soltos.
- Para cada turma, com as datas da Prova B1 e da Prova B2, `generateAvaliacoes` cria **9 avaliações fixas**:

| # | Descrição | Etapa | Tipo | Data | Valor | Método | Peso |
|---|---|---|---|---|---|---|---|
| 1 | Atividades EAD | Parcial 1 (176) | Lista de Exercícios (21) | B1 − 7 dias | 10 | Média Ponderada (1) | 4 |
| 2 | Prova B1 | Parcial 1 | Prova Escrita (16) | B1 | 10 | 1 | 3 |
| 3 | AT 1Bim | Parcial 1 | Trabalhos (2) | B1 + 7 | 10 | 1 | 3 |
| 4 | Rec 1B | Recuperação 1 (179) | Prova Oral (17) | B1 + 14 | 10 | Soma (0) | — |
| 5 | `Atividades EAD ` *(com espaço no fim)* | Parcial 2 (177) | Lista (21) | B2 − 7 | 10 | 1 | 4 |
| 6 | Prova B2 | Parcial 2 | Prova Escrita | B2 | 10 | 1 | 3 |
| 7 | AT 2Bim | Parcial 2 | Projeto (23) | B2 + 7 | 10 | 1 | 3 |
| 8 | Ponto Extra | Parcial 2 | Seminários (3) | sábado seguinte ao AT 2Bim | 1 | 0 | — |
| 9 | Rec 2B | Recuperação 2 (178) | Prova Oral | B2 + 14 | 10 | 0 | — |

- A tabela gerada pode ser editada (data, descrição, etapa, tipo, peso, cálculo, valor, remover) antes de exportar `avaliacoes_AAAA-MM-DD.csv`.

### 8.5 Preenchedor de Avaliações
- Lê o CSV do gerador. O bookmarklet descobre o `classe_id` pela URL (`/diario/<id>`), filtra as avaliações daquela turma e faz `POST /administrativo/Avaliacoes/adicionar` com `FormData` no formato CakePHP (`data[Avaliacao][campo]`). Espera 800 ms entre envios. Pode ser cancelado. No fim, recarrega a página.

### 8.6 Preenchedor de Proposta
Entradas: **CSV do plano antigo**, **CSV de avaliações** (opcionalmente filtrado por turma) e **HTML da `#tabelaLote`** da página nova. Da tabela, extrai por linha `.mes-static`, `[inicio]`, `[fim]` e `[total_aulas]`.

Algoritmo de combinação (`handleCombinar`):
1. A fila de conteúdos é o plano antigo **sem** as linhas cujas *Observações* contêm `prova`, `rec `, `recuper` ou `avalia`.
2. Para cada semana da tabela nova, procura as avaliações cuja data cai na semana (`weekContainsDate` trata a virada de mês).
3. Semana com **Prova ou Recuperação**: o conteúdo vira o rótulo da avaliação, com técnica *Expositiva* (1) e recurso *Material impresso* (19). **Não consome** a fila.
4. Nas outras semanas: consome o próximo conteúdo da fila, converte a *Metodologia* em IDs de técnica e recurso por palavra-chave (`TECNICA_MAP`, `RECURSO_MAP`) e acrescenta os rótulos de trabalho/entrega. Semanas com **1 aula** recebem `"ultima entrega EAD"`, técnica *Estudo dirigido* (3) e recurso *Laboratório* (18).
5. O resultado pode ser editado (conteúdo e toggles de técnica e recurso). O bookmarklet preenche, **pelo índice da linha**, `#Proposta{i}Conteudo` (cria `<option>` se não existir), `#Proposta{i}TecnicaEnsino` e `#Proposta{i}RecursoEnsino`, e chama `chosen:updated` (exige jQuery + Chosen na página). Quem salva é o professor.

---

## 9. Fluxos de dados entre ferramentas

```
MOODLE
  Download das entregas (.zip → pasta)
        │
        ▼
  Avaliador (código / prints / mobile) ──"Baixar Notas"──▶ notas_*.csv (nome;nota;comentario;plagio)
                                                                │
                                                                ▼
                                          Preenchedor de Notas (Moodle) ──▶ Avaliação rápida do Moodle

  Relatório do avaliador ──Coletor de Notas──▶ JSON ──▶ tabela / notas_moodle.csv
                                                         │ (manual: montar nome;nota)
                                                         ▼
                                          Preenchedor de Notas (Acadêmico)

  Vinculador de Turmas ──localStorage──▶ Criador de Aulas / Copiador de Recursos (cursos destino)

ACADÊMICO
  Plano de ensino (HTML) ──Coletor de Plano──▶ plano_ensino.csv ──┬──▶ Preenchedor de Diário
                                                                  │
  Gerador de Avaliações ──▶ avaliacoes_*.csv ──┬──▶ Preenchedor de Avaliações
                                               │
                                               └──▶ Preenchedor de Proposta ◀── plano_ensino.csv (ano anterior)
                                                                             ◀── HTML #tabelaLote (ano novo)
```

---

## 10. Contratos de formato (CSV / JSON)

Estes formatos ligam ferramentas diferentes. **Mudar um lado sem mudar o outro quebra o fluxo.**

| Arquivo | Produzido por | Consumido por | Separador | Colunas (ordem importa) |
|---|---|---|---|---|
| `notas_<pasta>_<data>.csv` | `GradingContext.exportGradingCSV` | `PREENCHEDOR_SCRIPT_MOODLE` (e `moodle_preecher.js`) | `;` | `nome;nota;comentario;plagio`. O consumidor usa as colunas 0–2 e converte `,` de volta em `;` no comentário |
| `plano_ensino.csv` | Coletor de Plano | Preenchedor de Diário (cols 2 e 4), Preenchedor de Proposta (cols 0–5) | `;` | `Mês;Período em dias;Nº aulas;Observações;Conteúdo;Metodologia` |
| `avaliacoes_<data>.csv` | Gerador de Avaliações | Preenchedor de Avaliações, Preenchedor de Proposta | `;` | `classe_id;descricao;etapa_avaliacao_id;tipo_avaliacao_id;data_avaliacao(dd/mm/aaaa);valor;metodo_calculo;peso` |
| CSV de notas do Acadêmico | *(manual)* | Preenchedor de Notas (Acadêmico) | `;` | `nome;nota` |
| JSON do coletor | `COLLECTOR_SCRIPT` | Coletor de Notas (página) | — | `{ headers: string[], data: string[][], timestamp }` |

Todos os leitores usam `split('\n')` e `split(';')`, **sem suporte a aspas**. Um campo com `;` ou quebra de linha desalinha as colunas.

---

## 11. Persistência (`localStorage`)

| Chave | Formato | Escrita | Leitura |
|---|---|---|---|
| `cachos_target_courses` | string (texto livre com URLs/IDs) | `useSharedCourses` | Criador de Aulas, Copiador de Recursos |
| `cachos_tools_course_groups` | `[{id, name, courses[], createdAt}]` | Vinculador de Turmas | `useCourseGroups` (Criador, Copiador) |
| `cachos_tools_academico_groups` | `[{id, name, classes[], createdAt}]` | Gerador de Avaliações | Gerador de Avaliações |

Nada do avaliador é persistido: notas, comentários e resultados de IA ficam só em memória.

---

## 12. Integrações externas e valores fixos

| O quê | Onde | Valor |
|---|---|---|
| Moodle IFMS | [moodle-scripts.js](src/scripts/moodle-scripts.js) linhas 2, 125, 168 | `https://presencial.ifms.edu.br` (repetido 3×) |
| Acadêmico IFMS | [academico-scripts.js](src/scripts/academico-scripts.js) | Caminhos relativos: `/administrativo/Avaliacoes/adicionar`, `/diario/<id>`, `#tabelaLote`, `a.edit_conteudo`, `.salvar_conteudo` |
| IDs de etapa/tipo de avaliação | `ETAPAS`, `TIPOS`, `TIPO_LABELS`, `ETAPA_LABELS` em gerador-avaliacoes **e** preenchedor-avaliacoes (duplicado) | Parcial 1=176, Rec 1=179, Parcial 2=177, Rec 2=178; tipos 2–24 |
| IDs de técnica/recurso de ensino | `TECNICA_MAP/LABELS`, `RECURSO_MAP/LABELS` em preenchedor-proposta | Expositiva=1, Material impresso=19, Projetor=15… |
| OmniRoute (gateway de IA) | [api/ai/route.js](src/app/api/ai/route.js) | `http://127.0.0.1:20128/v1`, modelo `auto` |
| StackBlitz | `@stackblitz/sdk` `embedProject` | template `create-react-app` |
| YouTube | Criador de Aulas | `https://www.youtube.com/embed/<id>?rel=0` |

Se o IFMS mudar o layout ou os IDs dessas páginas, os scripts param de funcionar. Os seletores CSS citados acima são o primeiro lugar a verificar.

---

## 13. Convenções do código

- **Idioma**: UI, comentários e mensagens em pt-BR. Identificadores misturam inglês (`students`, `scores`) e português (`nota`, `comentario`, `dupla`, `avaliacoes`).
- **Componentes**: funções default export por arquivo `.jsx`. Os componentes de UI básicos usam named export (`export function Card`).
- **Estado**: React Context + `useCallback`. Não há bibliotecas de estado nem de data fetching.
- **Toasts**: `const toast = useToast(); toast.success('...')`. Algumas páginas do Acadêmico ainda usam `alert()`.
- **Ícones**: SVG inline (estilo Feather/Lucide) ou emojis; não há biblioteca de ícones.
- **Scripts gerados** (template strings em `src/scripts/`):
  - o conteúdo entre crases é **código de outro sistema**, então tudo que deve chegar ao navegador como `\n`, `\d` ou `\s` precisa ser escrito como `\\n`, `\\d`, `\\s`;
  - dados entram via `${JSON.stringify(...)}` (seguro) ou por interpolação direta com escape manual (frágil; ver §14);
  - bookmarklet = `'javascript:' + encodeURIComponent(script)`. **Não minifique removendo `//`**, porque isso apaga URLs `https://`;
  - para renderizar um bookmarklet arrastável no React 19, use `<BookmarkletLink>`. Um `<a href="javascript:...">` comum é bloqueado pelo React.
- **Leitura de arquivos**: sempre via helpers de [fileHandlers.js](src/utils/fileHandlers.js) (`readFileText`, `readFileAsDataUrl`, `collect*`, `group*`).

---

## 14. Bugs e problemas conhecidos

Encontrados durante a análise. Os marcados com ✅ foram **reproduzidos** (script executado em Node ou confirmação pelo código do React). Os demais vêm da leitura do código.

### A. Alta prioridade (funcionalidade quebrada ou perda de dados)

| # | Problema | Onde | Detalhe / correção sugerida |
|---|---|---|---|
| A1 | **Notas perdidas ao navegar pelo menu** | [GradingContext.jsx:33](src/contexts/GradingContext.jsx#L33), providers em `app/avaliador*/page.js` | O `beforeunload` só protege reload e fechamento da aba. Clicar em outro item do Sidebar desmonta os providers. Correção: subir `GradingProvider` (e os demais) para um layout compartilhado, persistir em `sessionStorage`/`localStorage` ou bloquear a navegação quando houver notas |
| A2 ✅ | **Bookmarklets do Coletor, Criador e Copiador não funcionam** | [coletor-notas/page.js:164](src/app/coletor-notas/page.js#L164), [criador-aula/page.js:380](src/app/criador-aula/page.js#L380), [copiador-recursos/page.js:167](src/app/copiador-recursos/page.js#L167) | Usam `ActionCard href="javascript:..."`, e o React 19.2 troca esse href por `javascript:throw new Error('React has blocked a javascript: URL…')`. Correção: usar `<BookmarkletLink>`, como as páginas do Acadêmico |
| A3 ✅ | **Bookmarklet do Copiador gera JS inválido** | [moodle-scripts.js:100-104](src/scripts/moodle-scripts.js#L100-L104) | A minificação `.replace(/\/\/.*$/gm, '')` apaga tudo depois de `https://` (URL do Moodle) → `SyntaxError`. Correção: não remover comentários (ou remover só linhas que *começam* com `//`) e usar `encodeURIComponent` sem minificar |
| A4 ✅ | **Bookmarklet de distribuição do Criador de Aulas inválido** | [moodle-scripts.js:232-238](src/scripts/moodle-scripts.js#L232-L238) | Mesmo problema da minificação (as URLs do Moodle e do YouTube são cortadas), além de **não ter o prefixo `javascript:`** nem `encodeURIComponent` |
| A5 ✅ | **Script "criar aula em 1 curso" não detecta o curso** | [moodle-scripts.js:116](src/scripts/moodle-scripts.js#L116) | `\d` dentro da template string vira `d` → a regex gerada é `/[?&]id=(d+)/`. Correção: `\\d` |
| A6 | **CSV do Coletor de Notas sai em uma linha só** | [coletor-notas/page.js:116](src/app/coletor-notas/page.js#L116) e `:122` | Usa `'\\n'` em código normal (não é template de script), o que grava os caracteres `\` + `n`. Correção: `'\n'` (ou `'\r\n'`) |
| A7 | **IA inacessível no Avaliador Mobile** | [AvaliadorContent.jsx:130](src/components/avaliador/AvaliadorContent.jsx#L130), [MobileDetailModal.jsx:438](src/components/avaliador/MobileDetailModal.jsx#L438) | O modal exige `aiEnabled`, mas o toggle "IA" só é renderizado com `mode === 'code'` e `aiEnabled` começa `false` → o botão de IA nunca aparece no modo mobile. Correção: mostrar o toggle também no modo mobile ou usar só `isAIAvailable()`, como no modo prints |
| A8 | **Falsos positivos de plágio em entregas sem HTML** | [plagiarism.js:113](src/utils/plagiarism.js#L113) | A detecção usa só `a.html`. Se o aluno enviou só CSS/JS, `DOMParser.parseFromString(null)` lê a string `"null"` → todos esses alunos ficam com `[html, head, body]` → 100% de similaridade e "Suspeito". Correção: pular pares sem HTML e/ou comparar também CSS/JS |
| A9 | **"Usar Gabarito" desligado não funciona** | [DetailModal.jsx:287](src/components/avaliador/DetailModal.jsx#L287), [AppContext.jsx:222](src/contexts/AppContext.jsx#L222) | Sem gabarito, `compareCode` retorna 0 para todos (todos ficam com conceito F) e o `DetailModal` retorna `null`, ou seja, **clicar no aluno não abre nada** e não dá para lançar nota manual |
| A10 | **Export de duplas pode usar valor antigo** | [GradingContext.jsx:138](src/contexts/GradingContext.jsx#L138) | `exportGradingCSV` usa `allowPairs`, mas a dependência do `useCallback` é só `[gradings]` (o ESLint também aponta). Se o toggle "Atividade em Dupla" mudar depois da última nota, o export ignora a mudança. Correção: adicionar `allowPairs` às dependências |

### B. Média prioridade (comportamento incorreto ou confuso)

| # | Problema | Onde |
|---|---|---|
| B1 | Os checkboxes **"Avaliar: HTML / CSS / JS"** não têm efeito: `evalTypes` não é usado por `compareCode` nem em nenhum outro lugar | [UploadSection.jsx:104-120](src/components/avaliador/UploadSection.jsx#L104-L120) |
| B2 | **Modo prints sem gabarito**: `loadPrintGabarito` e `useCodeAsGabarito` existem no context, mas nenhuma UI os chama → a IA avalia os prints sem referência | [PrintUploadSection.jsx:13](src/components/avaliador/PrintUploadSection.jsx#L13) |
| B3 | **Erros da IA na aba de plágio nunca aparecem**: a condição `error && loadingKey === key` é sempre falsa, porque `loadingKey` volta a `null` no `finally` | [PlagiarismReport.jsx:278](src/components/avaliador/PlagiarismReport.jsx#L278), [PrintDetailModal.jsx:593](src/components/avaliador/PrintDetailModal.jsx#L593) |
| B4 | **Setas trocam de aluno enquanto o professor digita**: nos modais de prints e mobile, `←`/`→` navegam mesmo com o foco no comentário (o modal de código ignora inputs de texto) | [PrintDetailModal.jsx:131-139](src/components/avaliador/PrintDetailModal.jsx#L131-L139), [MobileDetailModal.jsx:391-399](src/components/avaliador/MobileDetailModal.jsx#L391-L399) |
| B5 | **Subtítulo das páginas não aparece**: 11 páginas passam `description="…"` para `PageHeader`, que só aceita `subtitle` | `grep -rl 'description="' src/app` |
| B6 | **Penalidade de atraso diferente** nas duas versões do preenchedor Moodle: app = 5 pontos/dia, só dias inteiros ([moodle-scripts.js:571](src/scripts/moodle-scripts.js#L571)); `moodle_preecher.js` = 0,5/dia, arredondando frações para cima ([moodle_preecher.js:172](moodle_preecher.js#L172)). Decidir qual é a regra certa e apagar ou alinhar o arquivo da raiz |  |
| B7 | **Associação de nomes por substring** (preenchedores do Moodle e do Acadêmico): "Ana" casa com "Mariana", e um nome vazio no Moodle casa com o primeiro do CSV. Pode lançar a nota no aluno errado sem aviso | `findGradeForStudent` em [moodle-scripts.js:626](src/scripts/moodle-scripts.js#L626); [academico-scripts.js:240](src/scripts/academico-scripts.js#L240) |
| B9 | **Escape incompleto nos scripts do Criador de Aulas**: só escapa `` ` `` (HTML) e `'` (título). Um título ou HTML com `\` ou `${` gera script quebrado ou com interpolação indevida. Correção: injetar via `JSON.stringify` | [moodle-scripts.js:111-112](src/scripts/moodle-scripts.js#L111-L112), `:157-158` |
| B10 | Preenchedor de Proposta: **editar "Início" não tem efeito** (o script não usa `inicio`). O preenchimento é por índice de linha, então uma tabela colada com número de linhas diferente da página desalinha tudo | [preenchedor-proposta/page.js:428](src/app/academico/preenchedor-proposta/page.js#L428) |
| B11 | `classifyAvaliacao`: "Atividades EAD" contém "atividade" e cai em **TRABALHO** antes de chegar no ramo `ead`, que fica inalcançável para essa descrição. O rótulo da prova termina em `"Os conteúdos da prova será"` (frase incompleta; confirmar se é intencional) | [preenchedor-proposta/page.js:153-172](src/app/academico/preenchedor-proposta/page.js#L153-L172) |
| B12 | Dashboard lista só 4 ferramentas; o Vinculador de Turmas não está no menu lateral | [page.js](src/app/page.js), [Sidebar.jsx](src/components/layout/Sidebar.jsx) |

### C. Baixa prioridade (cosmético ou robustez)

- Animações `fadeInUp`, `modalIn` e `slideIn` são usadas em `animate-[...]`, mas não há `@keyframes` para elas em [globals.css](src/app/globals.css) (só existem `fadeIn` e `pulseGlow`), então não animam.
- `ActionCard` não tem as cores `fuchsia` e `violet` em `colorMaps` e cai no azul ([PrintUploadSection.jsx:41](src/components/avaliador/PrintUploadSection.jsx#L41), [MobileUploadSection.jsx:38](src/components/avaliador/MobileUploadSection.jsx#L38)).
- Classe Tailwind dinâmica `md:grid-cols-${…}` ([UploadSection.jsx:73](src/components/avaliador/UploadSection.jsx#L73)): o Tailwind não detecta `md:grid-cols-1`. Use as duas classes literais.
- `URL.createObjectURL` dos documentos de prints nunca é revogado ([PrintContext.jsx:96](src/contexts/PrintContext.jsx#L96)).
- CSV do Gerador de Avaliações sem BOM e sem escape de `;` na descrição.
- Placeholder do Coletor de Plano mostra `\n` literal (atributo JSX com aspas).
- `criador-aula/page.js`: `distributeBookmarkletUrl` é calculado e nunca usado (duplicado de `bookmarkletUrl`); import de `CodeBlock` sem uso.
- `preenchedor-notas/page.js` passa `language` e `maxHeight="300px"` ao `CodeBlock`, que espera uma classe Tailwind (`h-64`).
- Dependência `xlsx` instalada e não usada.
- Preview do Mobile só funciona com as dependências fixas (React 18, react-router-dom 6, lucide-react).

### D. Segurança

- A chave do OmniRoute fica só no servidor (`/api/ai`). Mesmo assim, **não publique o app** com a IA ativa: `/api/ai` não tem autenticação, e qualquer pessoa com acesso ao app poderia usar sua cota do OmniRoute.
- Os previews usam `sandbox="allow-scripts"` sem `allow-same-origin`, o que isola o código dos alunos.
- O Criador de Aulas usa `dangerouslySetInnerHTML` com o título digitado pelo próprio usuário (risco apenas para o próprio usuário).

### E. Lint (`npx eslint src`)

**23 problemas: 16 erros e 7 avisos.** Nenhum é erro de sintaxe; são regras de boas práticas do React e do Next:

| Regra | Qtd. | Onde / observação |
|---|---|---|
| `react-hooks/set-state-in-effect` (erro) | 11 | `setState` síncrono dentro de `useEffect`: hooks `useSharedCourses` e `useCourseGroups`, sincronização do estado local nos 3 modais, páginas que leem `localStorage` |
| `react/no-unescaped-entities` (erro) | 4 | Aspas `"` soltas em JSX, por exemplo [PrintDetailModal.jsx:353](src/components/avaliador/PrintDetailModal.jsx#L353) |
| `react-hooks/purity` (erro) | 1 | `Math.random()` dentro de `useMemo` no `StackBlitzPreview` ([MobileDetailModal.jsx:153](src/components/avaliador/MobileDetailModal.jsx#L153)). Trocar por `useId()` |
| `react-hooks/exhaustive-deps` (aviso) | 2 | `allowPairs` em [GradingContext.jsx:138](src/contexts/GradingContext.jsx#L138) (é o bug A10) e `containerId` em [MobileDetailModal.jsx:277](src/components/avaliador/MobileDetailModal.jsx#L277) |
| `@next/next/no-img-element` (aviso) | 5 | Uso de `<img>` nos componentes de prints (aceitável para data URLs) |

---

## 15. Dívida técnica e melhorias sugeridas

**Duplicação a consolidar:**
- `buildFullPreview(html, css, js)` está idêntica em [PlagiarismReport.jsx](src/components/avaliador/PlagiarismReport.jsx) e [PrintDetailModal.jsx](src/components/avaliador/PrintDetailModal.jsx) (a do [DetailModal.jsx](src/components/avaliador/DetailModal.jsx) é outra, baseada em `filesMap`). Mover para `utils/`.
- Os inputs de nota, comentário e dupla com debounce se repetem nos 3 modais. Extrair para um hook `useGradingInputs(studentName)` + componente `GradingHeader`.
- A regex que limpa o nome da pasta do aluno aparece 4 vezes. Usar só `extractStudentName`.
- `extractCourseIds` tem 3 implementações com regras diferentes (Criador aceita qualquer número com 3+ dígitos, Copiador e Vinculador não). Unificar em `utils/`.
- `ETAPA_LABELS` e `TIPO_LABELS` estão duplicados entre o Gerador e o Preenchedor de Avaliações. Criar `src/constants/academico.js`.
- A base `https://presencial.ifms.edu.br` aparece 3 vezes. Centralizar em uma constante.
- Gestão de grupos: o Vinculador lê e grava `localStorage` direto, enquanto o hook `useCourseGroups` só lê. Fazer um hook só para leitura e escrita.
- `moodle_preecher.js` (raiz) está desatualizado em relação a `PREENCHEDOR_SCRIPT_MOODLE`. Remover ou gerar a partir de uma fonte única.

**Arquitetura:**
- Subir os providers do avaliador para um `layout.js` de grupo de rotas (ex.: `app/(avaliador)/layout.js`) resolve A1 e permite compartilhar o gabarito entre os modos.
- O parser de CSV deveria ser um utilitário único, com suporte a aspas, `\r\n` e BOM.
- Criar testes unitários para `utils/` (scores, plágio, dHash, parsing de CSV) e para a **sintaxe dos scripts gerados** (por exemplo, `new Function(script)` em cada gerador), o que teria pegado A3, A4 e A5.
- Trocar o README padrão do create-next-app por instruções reais (ou apontar para este documento).

---

## 16. Guia rápido: onde mexer para…

| Quero… | Arquivo(s) |
|---|---|
| Adicionar uma ferramenta nova | Criar `src/app/<rota>/page.js` (`'use client'`, `PageHeader` + `Card`s), adicionar ao `NAV_GROUPS` em [Sidebar.jsx](src/components/layout/Sidebar.jsx) e, se quiser, ao `TOOLS` em [app/page.js](src/app/page.js) |
| Mudar pesos ou dimensões do score | [htmlComparison.js](src/utils/htmlComparison.js) (`compareHTML/CSS/JS`) **e** `SCORE_LABELS` no mesmo arquivo |
| Mudar faixas de conceito (A–F) ou cores | `getConcept`, `getConceptColor`, `getScoreColor` em [htmlComparison.js](src/utils/htmlComparison.js); `CONCEPT_COLORS` em [StudentCard.jsx](src/components/avaliador/StudentCard.jsx) |
| Mudar o limiar de plágio | `detectPlagiarism(students, threshold=80)` em [plagiarism.js](src/utils/plagiarism.js); `detectPrintPlagiarism(students, threshold=85)` em [imageHash.js](src/utils/imageHash.js) |
| Mudar a nota de plágio ou de entrega vazia (20) | `confirmPlagiarism` e `exportGradingCSV` em [GradingContext.jsx](src/contexts/GradingContext.jsx); botão "Formato Incorreto" em [PrintDetailModal.jsx](src/components/avaliador/PrintDetailModal.jsx) |
| Trocar o modelo de IA ou os prompts | Modelo: `OMNIROUTE_MODEL` / `OMNIROUTE_VISION_MODEL` no `.env.local`. Prompts: funções `evaluate*`/`check*` em [aiClient.js](src/utils/aiClient.js) |
| Mudar colunas do CSV de notas | `exportGradingCSV` **e** `processCSV` em `PREENCHEDOR_SCRIPT_MOODLE` (ver §10) |
| Mudar a penalidade de atraso | `PREENCHEDOR_SCRIPT_MOODLE` em [moodle-scripts.js](src/scripts/moodle-scripts.js) (~linha 571) |
| Mudar o calendário padrão de avaliações | `generateAvaliacoes` em [gerador-avaliacoes/page.js](src/app/academico/gerador-avaliacoes/page.js) |
| Adicionar um sinônimo de técnica ou recurso de ensino | `TECNICA_MAP` / `RECURSO_MAP` em [preenchedor-proposta/page.js](src/app/academico/preenchedor-proposta/page.js) |
| Ajustar a um layout novo do Moodle/Acadêmico | Seletores dentro das template strings em [moodle-scripts.js](src/scripts/moodle-scripts.js) / [academico-scripts.js](src/scripts/academico-scripts.js) (ver §12) |
| Aceitar novas extensões de arquivo | Regex no topo de [fileHandlers.js](src/utils/fileHandlers.js) (`ALL_EXTENSIONS_RE`, `PRINT_FILES_RE`, `MOBILE_*`) |
| Criar um bookmarklet novo | Gerador em `src/scripts/` retornando `'javascript:' + encodeURIComponent(script)` (sem minificar) + `<BookmarkletLink bookmarkletUrl={...} />` na página |
