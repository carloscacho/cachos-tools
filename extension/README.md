# Cacho's Tools — extensão do Chrome

As ferramentas do Moodle e do Sistema Acadêmico, num painel lateral do Chrome.
Elas substituem os scripts de console e os favoritos (bookmarklets).
Os Avaliadores (WEB, Prints e Mobile) continuam no app web.

## Instalar (modo desenvolvedor)

1. Abra `chrome://extensions`.
2. Ative o **Modo do desenvolvedor** (canto superior direito).
3. Clique em **Carregar sem compactação** e escolha esta pasta (`extension/`).
4. Fixe o ícone na barra e clique nele para abrir o painel lateral.

Depois de mudar o código, clique em ↻ no cartão da extensão em `chrome://extensions` e reabra o painel.

## Ferramentas

| Moodle | Acadêmico |
|---|---|
| Coletor de Notas | Coletor de Plano |
| Preenchedor de Notas | Preenchedor de Diário |
| Criador de Aulas | Preenchedor de Notas |
| Copiador de Recursos | Avaliações (gerador + cadastro) |
| Copiador de Seções | Preenchedor de Proposta |
| Grupos de Cursos | |

O painel detecta o site da aba atual. Na lista, o selo **Aqui** aparece nas ferramentas que servem para a página aberta.

Os dados ficam salvos no `chrome.storage.local` e são compartilhados entre as ferramentas, sem copiar e colar:

- o **Coletor de Plano** alimenta o Diário e a Proposta;
- as **Avaliações** geradas alimentam a Proposta;
- as **notas coletadas no Moodle** podem ser lançadas no Acadêmico (Preenchedor de Notas → "Usar coluna");
- os **cursos de destino**, os **grupos** e as **seções** lidas valem para todas as ferramentas do Moodle.

## Estrutura

```
manifest.json          MV3: sidePanel, scripting, storage, activeTab; hosts *.ifms.edu.br e youtube.com
background.js          só abre o painel ao clicar no ícone
sidepanel.html/.css    interface (tema claro/escuro)
src/app.js             abas Moodle/Acadêmico, lista de ferramentas, detecção da página
src/tools/**           uma ferramenta por arquivo: { id, site, title, isHere(url), render(root, ctx) }
src/lib/               DOM, armazenamento, CSV, injeção nas abas, lógica pura do Acadêmico
src/injected/lib.js    biblioteca injetada nas páginas (globalThis.Cachos: log, sleep, fetchDoc, seções…)
src/injected/*.js      funções que rodam dentro das páginas
```

### Regras das funções em `src/injected/`

São passadas para `chrome.scripting.executeScript({ func, args })` e serializadas com `toString()`. Por isso:

- não podem usar imports nem nada do escopo do módulo, só os argumentos e `globalThis.Cachos`;
- retornam dados serializáveis, e erros esperados voltam como `{ error: '...' }`;
- rodam no **mundo isolado** (via `runIsolated`), exceto `fillProposta` e `getPageSesskey`, que usam o **mundo da página** (`runMain`) porque precisam do jQuery/Chosen e do `M.cfg` do site;
- execuções longas enviam progresso com `Cachos.run(runId).log(...)` e checam `cancelled` a cada item, o que atende o botão **Cancelar** do painel.
