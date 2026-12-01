# Jornal do Fierium

Uma entrada por sessão de trabalho, **a mais nova em cima**. Modelo:

```markdown
## AAAA-MM-DD · Marcos · título curto

**Pedido:** o que o Marcelo pediu, resumido.
**Feito:** o que mudou (arquivos ou módulos principais).
**Decidido:** decisões novas (número em DECISOES.md).
**Medido / conferido:** testes, números.
**Deu errado / aprendido:** o que quebrou, o que não fazer de novo.
**Onde parou:** estado exato e o próximo passo (e se está esperando o Marcelo).
```

## 2026-12-01 · M8 · EPUB: a rolagem passa de um capítulo pro outro

**Pedido:** "não dá pra rolar depois da página 75" no Men at Arms.
**Causa (medida no app real, pelo inspetor do WebKitGTK):** não era travamento. O leitor mostra um capítulo por vez
(`flow: 'scrolled-doc'`) e a página 76 é o fim do capítulo 1; a moldura estava certa (texto 50835 px = moldura 50835 px).
A rolagem acabava ali e só o botão › passava de capítulo.
**Feito:** `motor-epub.ts` — continuar girando a roda no fim do capítulo (300 px de insistência) abre o próximo; no
começo, subir abre o anterior já no fim. Teste e2e novo (falhou antes, passa depois). Tiradas as tentativas no chute
(esticar moldura, diagnóstico de medidas).
**Medido / conferido:** `pnpm check`, `pnpm e2e` (25); no app real com roda simulada: entrou no capítulo 2 e voltou pro fim do 1.
**Aprendido:** pra ver o app real por dentro, compile uma cópia com `--features tauri/custom-protocol,tauri/devtools
--target-dir target/inspecao` e rode com `WEBKIT_INSPECTOR_HTTP_SERVER=127.0.0.1:9222`; o protocolo é o do Web
Inspector (mensagens embrulhadas em `Target.sendMessageToTarget`).
## 2026-12-01 · M8 · leitura honesta e testes por funcionalidade

**Pedido:** rolar o livro por engano não pode contar como lido; uma parte de testes pra cada funcionalidade.
**Feito:** `apps/app/src/recursos/leitor/leitura-honesta.ts` (puro): balde de crédito de páginas e confirmação de fim;
o `estado.ts` do leitor usa ele; `progresso.salvar` ganhou `confirmada` (Rust `progresso_salvar_lido`: sem confirmar,
98% não marca lida e uma obra já lida continua lida). Regra de testes no AGENTS.md/PLANO.md e `docs/TESTES.md`.
**Decidido:** D35.
**Medido / conferido:** `pnpm check` (56 na interface), `pnpm check:rust`, `pnpm e2e --trace off`.
**Onde parou:** rolagem do EPUB ainda não reproduzida no app real (o livro não estava aberto; teclas virtuais foram
pro terminal em vez do app). Próximo: o Marcelo abre o livro com o mouse em cima e a roda virtual (uinput) roda.

## 2026-12-01 · Leitor · EPUB parava de rolar no meio do capítulo (WebKit)

**Pedido:** no app, rolando muito o EPUB (Men at Arms), uma hora a roda do mouse parava de descer.
**Feito:** o epub.js mede a altura do capítulo até o fim do texto, sem o padding de baixo do `<body>` (4rem): sobrava
uma rolagem de 64 px DENTRO do iframe, e no WebKitGTK a roda grudava nela e não passava pro contêiner. Agora o
`<html>` do capítulo tem `overflow: hidden`, o body não tem respiro embaixo e o respiro foi pro `.epub-container`
(`aparencia.ts`, `motor-epub.ts`). e2e do EPUB confere que o capítulo não rola por dentro.
**Medido / conferido:** reproduzido com o livro real no Chromium (medindo): antes `docSH 76429 > iframe 76365`,
depois iguais. O WebKit do Playwright não roda no Fedora (pede bibliotecas do Ubuntu): falta o Marcelo conferir no app.
`pnpm check`, `pnpm e2e --trace off` 24/24.
**Deu errado / aprendido:** só o `overflow: hidden` piorou no app: o WebKitGTK manda a roda pro documento do iframe
e não repassa pro contêiner, então travou de vez. Agora o motor ouve a roda dentro do capítulo e rola o
`.epub-container` por conta própria (Ctrl+roda fica com o zoom). Não confiar no encadeamento de rolagem do WebKit.
**Onde parou:** esperando o Marcelo rolar o Men at Arms até o fim de um capítulo no app.

## 2026-11-30 · M8 · estatísticas de verdade no app (E1 + E2)

**Pedido:** fazer os cartões E1 e E2 aqui mesmo, sem despachar.
**Feito:** Rust `estatisticas.rs` (migração v5: sessões com dia/hora locais e aparelho, metas; resumo, metas e ritmo
iguais ao exemplo em memória); `sessao.registrar`, `estatisticas.resumo`, `metas.salvar` no Rust; o app não descarta
mais as sessões. Leitor grava aos pedaços (5 min, janela escondida, fechar). Tela de Estatísticas aparece no app
(sem o aviso). Página da obra: "≈ X restantes pelo seu ritmo".
**Medido / conferido:** `pnpm check` (49 na interface), `pnpm check:rust` (5 testes novos), `pnpm e2e --trace off` 24/24.
**Deu errado / aprendido:** nada quebrou; o banco do Marcelo migra pra v5 ao abrir (cópia `fierium.db.v4.bak` ao lado).
**Onde parou:** ⏸ CP8a — o Marcelo lê uns dias e confere hoje/semana/sequência/metas e o "restantes" na obra. Depois: E3
retrospectiva do mês/ano.

## 2026-11-30 · M7 fechado, M8 começado · ROADMAP acertado e cartões das estatísticas

**Pedido:** ver onde parou, abrir o app novo, fechar o M7, começar o M8 e tirar as inconsistências da documentação.
**Feito:** executável recompilado (estava sem os dois últimos commits). ROADMAP: tirada a tabela velha de marcos e o
fluxograma da ordem antiga; M7 ✅ (com as sobras num M7b: criar ligação, ajustar pontas, nota solta, região no mangá);
M3/M4/M5 🟨 com o que já está feito (temas, busca, sumário); M8 🟨 com cartões. Cartões do M7 → "junto". PROXIMO.md
atualizado. Onda 0 do M8 🧭: `fusoMinutos?` em `sessao.registrar`/`estatisticas.resumo` (+ `fusoMinutos()` nos
contratos) e `segundosPorPagina` no resumo (o exemplo em memória já calcula). Cartões `docs/cartoes/m8/` (E1 Rust,
E2 tela, juntos).
**Decidido:** D34 (o dia da sessão é o dia local de quando aconteceu).
**Medido / conferido:** `pnpm check` verde (47 na interface, 46 nos leitores, 17 no cliente).
**Deu errado / aprendido:** o ROADMAP dizia "M7 ⬜ próximo" com o M7 já juntado: ao fechar cartões, marcar o ROADMAP
na mesma hora.
**Onde parou:** despachar E1 e E2 (`pnpm despachar`, D28) → revisar e juntar → ⏸ CP8a (o Marcelo lê uns dias e confere).

## 2026-11-30 · Leitor · busca no livro, "voltar", número da página e selos de exercício

**Pedido:** continuar o leitor: buscar dentro do livro, voltar pra onde se estava depois de pular, ver o número da
página e marcar exercícios como certo/errado/revisar com um placar.
**Feito:**
- Busca (`packages/leitores/src/busca.ts`, `BuscaLivro.tsx`): Ctrl+F, sem acento/maiúscula e com espaços juntos;
  cada motor busca do seu jeito (PDF por página, EPUB por capítulo, texto por parágrafo) e acende o achado; Enter /
  Shift+Enter andam, lista de resultados ("p. 4", capítulo), Esc fecha só a busca.
- Voltar: busca, sumário, régua e "Ir para" guardam de onde se saiu (saltos seguidos em < 2 s contam como um);
  botão "↩ Voltar para p. N" e Alt+←.
- Número da página: `PaginaAtual` no `posicao` do motor (PDF de verdade, com o número impresso se for outro; EPUB
  aproximado).
- Selos (D33, `selos.ts`): modo exercícios (V, botão "Exercícios" ou menu rápido); clicar põe ✓ e troca ✓ → ✗ → ? →
  tira; botão direito num selo abre o menu do selo. Placar total e por capítulo no painel de notas, e na obra.
  Rust: tipo `selo` aceito com estado conferido, fora da busca geral e das notas esquecidas.
- Testes: `busca.test.ts`, `selos.test.ts`, motor de texto, Rust `selo_guarda_o_estado_e_fica_fora_da_busca`, e2e
  `busca-exercicios.spec.ts` (PDF e EPUB).
**Decidido:** D33.
**Medido / conferido:** `pnpm check` (46 nos leitores, 46 na interface), `pnpm e2e --trace off` 24/24,
`pnpm check:rust` verde.
**Deu errado / aprendido:** a sessão anterior parou sem JORNAL; esta só rodou os portões e registrou.
**Onde parou:** sem commit (branch `local/descobrir`). Esperando o Marcelo testar no app: Ctrl+F num PDF e num EPUB
reais, o voltar, o número da página e o modo exercícios com o placar.

## 2026-11-17 · Leitor · barra de rolagem dupla, PDF lento, navegação rápida e menu rápido

**Pedido:** (1) a barra de rolagem do PDF não funcionava: havia uma barra a mais, "que não serve pra nada", na frente
da barra do PDF; (2) lentidão nos PDFs; (3) um jeito de navegar rápido em PDF e EPUB; (4) um menu rápido como o do
KOFstation, mas pra livros, bonito e com a cara do Fierium, abrindo com o botão direito (com opção de trocar).
**Causas:** (1) a barra a mais era a do documento inteiro: a Biblioteca continua montada atrás do leitor e tem mais
altura que a janela (1846 px × 800 px no teste), então o `<html>` rolava. No WebKitGTK as barras são sobrepostas e a
do documento é desenhada por cima de tudo, exatamente em cima da barra do PDF; rolar nela mexia na biblioteca
escondida. Além disso a escala da página era medida antes da barra vertical do PDF existir, o que deixava ~15 px a
mais e uma barra horizontal inútil. (2) No motor de PDF, cada evento do IntersectionObserver chamava `desenhar` de
novo nas páginas que ainda estavam sendo desenhadas, e `desenhar` cancelava e recomeçava a tarefa: durante a rolagem
as páginas quase nunca terminavam. E o pdf.js, com o transporte Range próprio, baixava o arquivo inteiro no fundo em
pedaços de 64 KB (uma ida ao `fierium://` por pedaço), disputando com as páginas da tela.
**Feito:**
- Rolagem: o leitor trava a rolagem do `<html>`/`<body>` enquanto está aberto (`Tela.tsx`, restaura ao fechar).
  `.fl-pdf` com `scrollbar-gutter: stable`, `overflow-x: hidden` (só vira `auto` com `data-largo`, quando o zoom deixa
  a página mais larga que a tela) e remedida da largura depois da primeira disposição. Barra vertical do PDF larga
  (14 px) e dourada, fácil de agarrar.
- Velocidade (`motor-pdf.ts`): `desenhandoEm` (não recomeça um desenho em andamento na mesma escala);
  `getDocument({ rangeChunkSize: 1 MiB, disableAutoFetch: true })`; canvas com `alpha: false`.
- Navegação: `SessaoLeitura` ganhou opcionais `irParaFracao(f)`, `sumario()` → `ItemSumario[]` e `paginas`. PDF:
  sumário pelo outline (`getOutline` + `getDestination`/`getPageIndex`), pular por fração. EPUB: sumário pelo
  `navigation.toc` (href), pular por `locations.cfiFromPercentage` (ou pelo capítulo proporcional enquanto os pontos
  não estão prontos). Texto: só pular. A barra de progresso virou a **régua** (`Regua.tsx`): arrastável, mostra
  "Página N de M" (PDF) ou %; PDF e texto pulam ao vivo, EPUB ao soltar. A faixa da régua deixa o clique passar (só o
  controle pega o mouse), pra o botão direito na margem de baixo continuar chegando no livro.
- Menu rápido (`MenuRapido.tsx`), no modelo do `MenuRapido` do KOFstation: abre com o **botão direito** fora de uma
  seleção ou marcação (clicar de novo fecha), F2, Ctrl+G ou o botão "☰ Menu" da barra. Itens: Ir para a página (EPUB:
  ponto em %), Sumário (segunda vista, com o capítulo atual destacado no PDF), Continuar lendo, Pular 10 páginas/5%,
  Marcar esta página, Notas deste livro, Tema da página ◀▶ (os temas do Pintor), Cor da interface ◀▶, Fonte e Tamanho
  do texto (EPUB/texto), **Botão direito abre ◀▶** (Menu rápido / Menu de marcação), Aparência completa, Voltar à
  biblioteca. Teclado: ↑↓ escolhe, ◀▶ ajusta, Enter confirma, Esc fecha só o menu (escuta em captura, então o EPUB
  não vira página com as setas). Visual: cartão de vidro no tema do leitor, selo com a centelha, título em Cormorant,
  rótulo em Cinzel, ouro `#d9b56a`, estrelinhas nas cores do selo.
- Com seleção ou em cima de uma marcação, o botão direito continua abrindo o menu de marcação (D32).
- Contrato: `ConfigLeitura.botaoDireito?: 'rapido' | 'marcacao'` (opcional; sem valor = `'rapido'`).
- Testes: e2e novo `navegar.spec.ts` (sem barra horizontal, `<html>` sem rolar, F2, Ir para a página, régua, ◀▶ do
  tema, Esc fecha só o menu); `marcacoes-menu.spec.ts` ajustado (botão direito na página abre o menu rápido; trocar
  pra "Menu de marcação" volta o menu antigo).
**Decidido:** D32.
**Medido / conferido:** `pnpm check` (36 nos leitores, 46 na interface), `pnpm e2e --trace off` 22/22. Diagnóstico da
barra dupla por um e2e temporário que lista os elementos que rolam (apagado depois). Executável de release gerado
(`pnpm build` + `cargo build --release -p fierium-app --features tauri/custom-protocol`), instalado com
`ferramentas/instalar-linux.sh` e aberto pro Marcelo. Repositório conferido com o GitHub: nada novo no remoto; só
`agente/m1.5-i7` tem 2 commits fora daqui, e é o cartão I.7 esperando revisão (não juntado).
**Deu errado / aprendido:** a primeira correção atacou a barra horizontal, mas o Marcelo falava de duas barras
verticais: perguntar "qual barra" ou medir os elementos que rolam antes de corrigir. O `cargo` não está no PATH das
sessões (`~/.cargo/bin`); o `instalar-linux.sh` instala o executável que achar, então com o build falhando ele
reinstalou o antigo sem avisar. Usar `export PATH="$HOME/.cargo/bin:$PATH"` e só instalar se o build passar.
**Onde parou:** sem commit (branch `local/descobrir`). Esperando o Marcelo testar no app: barra de rolagem, velocidade
num PDF grande, régua, sumário de um PDF e de um EPUB reais e o menu rápido.

## 2026-11-16 · Descobrir de ponta a ponta · catálogo do Gutenberg de verdade

**Pedido:** o Descobrir funcionando no app instalado: catálogo baixa sozinho com andamento, coleções cheias, cinza na
biblioteca, página do autor, "Baixar e ler".
**Causas (por que não funcionava):** (1) o catálogo nunca chegou: o site do Gutenberg respondeu 503 (manutenção) na
primeira abertura e não havia segunda tentativa nem outro servidor; o erro só ia pro log. (2) Sem catálogo não havia
como tentar de novo: `catalogo.fontes` vinha vazio, então os Ajustes não mostravam o botão "Atualizar agora". (3) As
coleções buscavam palavras em português ("fantasia") e o conector ignorava a coluna `Bookshelves`: mesmo com catálogo
as linhas viriam vazias. (4) O CSV sem compactar tem 21 MB; numa rede a 25 kB/s leva 14 min e estourava os 10 min de
limite.
**Feito:** catálogo compactado (`pg_catalog.csv.gz`, 5,3 MB) do site e, se falhar, do espelho oficial
(`gutenberg.pglaf.org`); EPUB pelo espelho primeiro (D31), com formatos alternativos e conferência de que veio um zip.
`catalogo.estado` (baixando com bytes, importando com contagem, erro com motivo, sem-rede, vazio) e o aviso
"Baixando o catálogo do Gutenberg… N livros" com "Tentar de novo" no Descobrir e na Biblioteca. Estantes entram como
assunto; filtro `assunto` na busca; sem texto, a ordem é o número no Gutenberg (os clássicos primeiro). 15 coleções
pelas estantes reais, com o que há em português na frente. Nomes de autor do CSV de verdade ("H. G. (Herbert George)",
"Visconde de"). Selo de licença curto no cartão.
**Medido / conferido:** CSV real: 79.769 linhas, 9 colunas (`Text#,Type,Issued,Title,Language,Authors,Subjects,LoCC,
Bookshelves`), 78.518 livros (o resto é áudio e afins), 10.887 títulos com quebra de linha, 652 em português. Ler o CSV
0,5 s; importar 5,7 s; baixar 126–218 s nesta rede (25–45 kB/s); do zero ao pronto no app, 139 s. Política de robôs
lida (cópia de 2026-11-01 no Internet Archive, o site estava fora). User-Agent aceito pelo espelho; redirecionamento
não foi preciso. Teste com a rede (`na_rede_de_verdade`, ignorado nos portões): Dom Casmurro, Alice e Os Lusíadas
baixam em ~7 s cada, entram na biblioteca e o item fica colorido. No executável de release numa tela virtual: andamento
na tela, 15 linhas com 24 livros cada, "machado de assis" na Biblioteca com 17 cinzas e botão Baixar, Dom Casmurro
baixou e abriu no leitor. `pnpm check` (46 na interface), `pnpm check:rust`, `pnpm e2e --trace off` (21/21).
**Deu errado / aprendido:** o roteiro injetado parou antes de conferir, na janela, a página do autor e o "volta no
lugar" dos três livros: a máquina ficou sem memória e a rodada foi interrompida. Isso fica pro teste do Marcelo. O e2e
falha por tempo se roda junto com um `cargo build --release`.
**Onde parou:** branch `local/descobrir` enviada, sem PR; executável instalado. Esperando o Marcelo testar.

## 2026-11-16 · Cartão local/epub-e-obras · EPUB no app de verdade e obra ≠ arquivo

**Pedido:** na biblioteca, PDFs e EPUBs juntos e todos funcionando no app instalado (ler, mudar página/capítulo,
tema da página, anotar, voltar no lugar); o mesmo livro em PDF e EPUB (ou em duas pastas) como UMA obra com edições.
**Feito:** (1) o EPUB do Marcelo não aparecia porque a varredura só rodava nos Ajustes: agora roda ao abrir o app, fora
da linha da janela. (2) No WebKit, o iframe do epub.js sem `allow-scripts` não roda nenhum ouvinte: não dava pra
marcar, nem botão direito, nem teclado dentro do capítulo; liguei `allowScriptedContent` e o motor arranca os scripts
do livro. (3) Coluna do EPUB centralizada; tempo limite no abrir. (4) Migração v3: obra → edições → arquivos, chave por
título + autor, mesma impressão = uma edição; `obra.juntar` e `edicao.separar` (Rust, contrato, exemplo, página da
obra); cópia do banco antes de migrar. Detalhes no relatório do cartão.
**Medido / conferido:** `pnpm check` (93), `pnpm check:rust` (25), `pnpm e2e --trace off` (20/20). No executável de
release, com a pasta real (13 PDFs + 1 EPUB): os 14 abrem; EPUB e 3 PDFs com página/capítulo, tema, marcação com nota
e reabrir no lugar. Cópia do banco real migrou sem perder os 4 progressos.
**Deu errado / aprendido:** a CSP não era o problema; o e2e no Chromium não pega o que só o WebKit faz (iframe em
sandbox). Pra testar o app de verdade sem mão humana: um roteiro JS injetado na janela (`on_page_load` + `eval`,
remendo local que NÃO foi commitado) e o console do WebKit no stdout. `tauri dev` não serve pra conferir CSP (o
conteúdo vem do Vite); o que vale é o executável com `tauri/custom-protocol`.
**Onde parou:** branch `local/epub-e-obras` enviada, sem PR; executável instalado com `ferramentas/instalar-linux.sh`.
Esperando o Marcelo testar. Próximo passo natural: ler título/autor/capa de dentro do EPUB e do PDF (m3/03–04), que
é o que falta pra obra juntar sozinha quando os nomes dos arquivos não batem.

## 2026-11-09 · Trilha "Lendo de verdade" · PDFs grandes e estatísticas de demonstração

**Pedido:** descobrir por que alguns PDFs reais não renderizam antes do commit e remover as estatísticas falsas.
**Feito:** a causa era o esquema `fierium://`: o PDF.js só habilita Range automático em URLs HTTP(S), então tratava
o bloco inicial de 4 MiB como o documento inteiro. O motor PDF agora usa `PDFDataRangeTransport` explícito; CORS e
preflight foram incluídos no protocolo Tauri. O PDF de 19 MB que falhava renderizou no Tauri atualizado. A tela Tauri
de Estatísticas informa que os dados reais ainda não estão disponíveis e não mostra o exemplo; sessões reais não
alimentam as estatísticas de demonstração. Erros do PDF também registram o detalhe técnico no log. README, ROADMAP e
cartão atualizados com o estado do Linux, comandos de instalação e itens que ainda precisam de teste manual.
**Medido / conferido:** `pnpm check`; `pnpm e2e --trace off` (9/9); `cargo fmt --all --check`; clippy com `-D warnings`;
testes Rust (14); pacotes `.deb` e RPM gerados. AppImage não gerou porque o download de `AppRun` expirou.
**Onde parou:** cartão atualizado para revisão; conferir retomada de posição e EPUB no Tauri. Branch segue
`codex/lendo-de-verdade`, sem PR.

## 2026-11-09 · Trilha "Lendo de verdade" · CORS do protocolo e Tauri aberto para teste

**Pedido:** depois de instalar GTK/WebKit/Xvfb, continuar os testes; no fim, abrir o app real e deixá-lo disponível para
o Marcelo testar.
**Feito:** `pnpm check`, e2e (9/9), `cargo fmt`, clippy e testes da workspace passaram. No Tauri real, a pasta
sintética foi adicionada e a varredura encontrou dois PDFs e um EPUB. A leitura inicial falhou: o WebKit rejeitou as
requisições ao protocolo `fierium://` sem CORS. O protocolo agora envia `Access-Control-Allow-Origin` e responde ao
preflight `OPTIONS` de `Range`, com teste Rust. `.deb` e RPM recompilados; AppImage parou no timeout do download de
`AppRun`. Smoke do Tauri atualizado passou. App aberto na sessão gráfica para teste manual do Marcelo.
**Onde parou:** aguardando o Marcelo abrir PDF/EPUB e conferir retomada. A leitura pós-CORS ainda precisa da confirmação
manual; AppImage também depende do runtime que não baixou.

## 2026-11-09 · Trilha "Lendo de verdade" · validação e passagem para revisão

**Pedido:** analisar o que já existia na pasta, executar `docs/cartoes/lendo/CONTINUAR.md`, corrigir o mínimo,
preencher o cartão, atualizar os docs e enviar `codex/lendo-de-verdade`, sem abrir PR.
**Feito:** `pnpm install`; todos os portões web passaram (`pnpm check`, e2e 9/9 e build). `cargo fmt` passou; clippy e
testes de `fierium-core` e `fierium-biblioteca` passaram (10 testes). Relatório do cartão preenchido e roadmap marcado
com as entregas confirmadas. Não foi necessária alteração de código.
**Medido / conferido:** o e2e sintético de PDF e EPUB passou no Chromium. O app Tauri real e os pacotes não puderam ser
gerados: falta GTK 3 (`gdk-3.0.pc`); `sudo` exige senha. Build Tauri executado do crate confirmou que a pasta de assets
está correta e parou na dependência de sistema. Os prints web estão em `apps/app/e2e/prints/`; sem `.deb`.
**Deu errado / aprendido:** `pnpm` é um wrapper de `npx` e precisa de acesso à rede; no build do Tauri, executar da
raiz também selecionou a configuração da cópia local não rastreada `Fierium/`. A execução do build do crate evitou essa
cópia, mas continua exigindo as bibliotecas nativas ausentes. As pastas `Fierium/` e `fierium-agentes/` já estavam
não rastreadas no início e foram preservadas, fora dos commits.
**Onde parou:** cartão em revisão; pendentes o teste no app Tauri real (pasta sintética com 2 PDFs e 1 EPUB) e os
pacotes Linux, pois dependem de instalar GTK/WebKit/Xvfb no Fedora. Branch enviada ao remoto após os commits.

---

## 2026-11-17 · M3c · catálogo público em cinza, metadados de dentro do arquivo e capas

**Feito (executores, revisados e juntos):** `crates/fierium-catalogo` (catalogo.db separado, FTS sem acento, conector
Gutenberg com trait `Fonte`, baixar pra `~/Documentos/Livros/Fierium`, interruptor de rede); metadados de dentro do
EPUB/PDF, leitor de nome melhor (caso Discworld), capas de EPUB, reprocesso dos arquivos já na biblioteca (migração
v4), `obra.editar/sugestoes/aplicarSugestao` com Open Library; interface: cinza na Biblioteca, página do autor, ficha,
Descobrir, Corrigir dados, Internet e Catálogos nos Ajustes. Liguei o interruptor de rede nas sugestões.
**Medido / conferido:** `pnpm check`, `pnpm check:rust`, e2e 21/21, fumaça do executável.
**Deu errado / aprendido:** os executores bateram duas vezes no limite de uso (5 h) e continuaram depois do reset;
o trabalho ficou salvo nos worktrees. A rede deste contêiner bloqueia o gutenberg.org: o catálogo real não foi baixado
aqui. A mudança de assinatura de `achar_obra` (B) quebrou o uso do catálogo (A) só ao juntar: rodar os portões
integrados sempre.
**Onde parou:** ⏸ o Marcelo testa: catálogo do Gutenberg baixando na 1ª abertura, "machado de assis" em cinza, Baixar.

## 2026-11-16 · M7 adiantado · temas, anotações, citações, menu, pasta fácil e instalador

**Feito (executores Sonnet, revisados e juntos):** temas da página (Pintor do KOFlibrary, 102 temas, cor livre,
Meus temas), marcações no Rust (migração v2, busca, eco), anotações no PDF e no EPUB, menu do botão direito,
painel "Notas deste livro", tela de Notas e Citações (copiar citação, ABNT, exportar), seletor de pastas do sistema
com sugestões, instalador Linux com ícone (`ferramentas/instalar-linux.sh`). CSP com `blob:` em estilos e fontes
(suspeita do EPUB não abrir no app).
**Medido / conferido:** `pnpm check`, `pnpm check:rust` e e2e verdes ao juntar; executável passou na fumaça.
**Onde parou:** ⏸ o Marcelo testa o pacote `fierium-linux.tar.gz`. O Claude local dele faz o cartão
[local/epub-e-obras](cartoes/local/epub-e-obras.md) (EPUB no app de verdade + obra ≠ arquivo); depois juntar.

## 2026-11-16 · Prioridade nova · temas da página e marcações/citações

**Pedido:** prioridade = temas do PDF (todos os do KOFlibrary, mais até ~100, cor de fundo e de letra livres) e
marcações/citações com um jeito de acessar depois.
**Feito:** os 22 temas e o algoritmo do Pintor tirados do KOFlibrary (`nucleo/Temas.kf`, `nucleo/Pintor.kf`) e
escritos no cartão; cartões [m7/t1](cartoes/m7/t1-temas-da-pagina.md), [m7/m1](cartoes/m7/m1-marcacoes.md),
[m7/m2](cartoes/m7/m2-citacoes.md) e a fila nova em [PROXIMO.md](cartoes/PROXIMO.md).
**Decidido:** D29.
**Onde parou:** ⏸ o Marcelo dispara o próximo agente (CP "Lendo" → T1 → M1 → M2 → CP7a).

## 2026-11-14 · Passagem · o Codex fechou a trilha "Lendo de verdade"; próximo agente

**Feito (Codex, branch `codex/lendo-de-verdade`, já trazida pra `claude/eloquent-fermat-z05qmh`):** PDF grande
consertado (o pdf.js não tratava `fierium://` como HTTP: transporte de intervalos próprio + CORS/preflight de Range no
protocolo); Estatísticas sem números de demonstração no Tauri; 4 portões verdes; `.deb` e RPM gerados (AppImage
falhou no download do `AppRun`). PDF real de 19 MB abriu no Tauri.
**Falta conferir:** EPUB no Tauri e a volta na posição ao reabrir.
**Onde parou:** ROADMAP com o estado real; ordem pro próximo agente em
[cartoes/PROXIMO.md](cartoes/PROXIMO.md): CP "Lendo" → importar estatísticas do KOFlibrary → resto do M3 → M4 → M1.5.

## 2026-11-08 · Trilha "Lendo de verdade" · biblioteca no Rust, pastas, leitores de PDF e EPUB

**Pedido:** ler os livros dele hoje, gastando pouco: o Claude orquestra, executores Sonnet fazem as partes.
**Feito:** onda 0 (contrato `pastas.*`/`biblioteca.varrer`, pdfjs-dist 4.10.38 e epubjs 0.3.93, crate
`fierium-biblioteca`); quatro executores em paralelo, revisados e juntos: biblioteca no Rust (SQLite, varredura,
progresso, limiar, comandos no app), Ajustes → Pastas de livros, motor de PDF (Range, páginas sob demanda) e motor de
EPUB. CSP com iframe `blob:` pro epub.js. ESLint ignora `.claude/`.
**Medido / conferido:** `pnpm check` e `pnpm check:rust` passam depois de juntar tudo.
**Deu errado / aprendido:** três executores nasceram na `main` antiga em vez da base do dia (o worktree parte da
branch padrão): tiveram que ir pra base certa no meio. Dois executores no mesmo `pnpm e2e` brigam pela porta 4180.
**Onde parou:** os limites do Claude acabando: passagem pro **Codex** no cartão
[cartoes/lendo/CONTINUAR.md](cartoes/lendo/CONTINUAR.md) (e2e completo, teste no app de verdade, `.deb`). Branch
dele: `codex/lendo-de-verdade`.

## 2026-11-08 · Orquestração · cartões do M1.5 ao M4, painel e /orquestra

**Pedido:** o Marcelo roda os agentes no Happier; eu só orquestro e verifico (sem abrir sessões nem executar
cartões). Fazer os cartões das próximas etapas até onde der, e um comando e um fluxograma pra ele ir tocando.
**Feito:** cartões I.8 (M1.5), 13 do M3 e 8 do M4 (`docs/cartoes/`), cada marco com `ONDAS.md` (onda 0 do
orquestrador, ondas, grafo); `pnpm cartoes` (painel: estado de cada cartão e se a branch já está no GitHub);
comando `/orquestra` (`.claude/commands/orquestra.md`: painel, despacha, revisa, junta, fecha); ORQUESTRACAO.md com
"Como o Marcelo toca" (tabela de comandos + fluxograma); AGENTS.md: o executor marca o cartão "em revisão" no fim.
**Decidido:** M7 em diante só é fatiado quando o M4 fechar (o tamanho certo dos cartões vem do que se aprender).
**Depois:** `pnpm despachar <marco> <onda>` (ferramentas/cartoes/despachar.mjs): um worktree e uma sessão de agente
(tmux) por cartão, em paralelo, Codex e Claude alternando; o script envia a branch no fim. Testado num clone
descartável com um GitHub local e agentes de mentira: 4 worktrees, 4 janelas, 4 branches enviadas.
**Mudou (D28):** os executores são Codex e OpenCode (o Claude não dispara: só revisa no fim).
**Onde parou:** ⏸ o Marcelo roda `pnpm despachar m1.5 1` no Linux e me chama com `/orquestra revisa m1.5/<cartão>`
a cada um que terminar.

## 2026-11-08 · M1.5 · plano de orquestração (vários agentes)

**Pedido:** "um plano pra vários agentes; você vai ser mais orquestrador que executor; pensar isso no roadmap".
**Feito:** [ORQUESTRACAO.md](ORQUESTRACAO.md) (papéis, cartão, raias, ciclo do marco, economia de tokens, ondas do
M1.5 e esboço do M3); modelo de cartão e os quatro cartões da onda 1 do M1.5 (`docs/cartoes/m1.5/i3, i4, i6, i7`);
ROADMAP com 🧭/🤖 e os links dos cartões; AGENTS.md com o que fazer sendo executor ou orquestrador. Onda 0 do M1.5
(🧭): o contrato do leitor ganhou o tema `pergaminho` e a fonte `cormorant`, que viraram o padrão (a config antiga
com `fraunces` continua abrindo).
**Decidido:** D27 (orquestrador + executores por cartão, revisão por outro modelo).
**Medido / conferido:** `pnpm check` passa.
**Onde parou:** ⏸ onda 1 pronta pra despachar (I.3, I.4, I.6, I.7, em paralelo). O Marcelo dispara no Codex e/ou
o orquestrador abre sessões do Claude; quando voltarem, revisar e juntar, depois I.8 e I.9 (CP1.5).

## 2026-11-08 · M1.5 · escolha: Céu antigo + Astrolábio; passos pra outros agentes

**Pedido:** "vamos pelo B, astrolábio". Documentar a decisão, deixar o próximo passo do roadmap pronto e ver o que dá
pra passar pra outros agentes (tipo o Codex); depois continuar.
**Feito:** DECISOES D24–D26; ROADMAP com a seção do M1.5 (passos I.1–I.9, os delegáveis marcados com 🤖 e o "pronto
quando" de cada um) e "Trabalhar com outros agentes"; IDENTIDADE.md com a escolha no topo.
**Decidido:** D24 (direção B + selo Astrolábio), D25 (Cormorant + Cinzel embutidas; atualiza D12), D26 (passos 🤖
em branch `agente/<marco>-<passo>`, revisados antes de juntar).
**Feito depois (mesma sessão):** I.1 tokens do Céu antigo (`packages/ui/src/tokens.css`: noite azul, ouro, pergaminho,
cantos de 2–6 px, `--moldura`, botão principal como inscrição em Cinzel; o tema Lúcido virou pergaminho), I.2 fontes
(Cormorant Garamond e Cinzel pelo `@fontsource`), I.5 Início = Limiar do Sonho (selo, frase, a obra no anel do
astrolábio que gira devagar) e o componente `SeloFieri` (barra lateral, Início, abertura).
**Medido / conferido:** `pnpm check` e `pnpm e2e` (4 fluxos) passam.
**Deu errado / aprendido:** no celular (390 px) a página já rolava de lado antes desta mudança (vem das prateleiras);
fica pro I.6. O anel do astrolábio usa `overflow-x: clip` pra não piorar isso.
**Onde parou:** I.3, I.4, I.6 e I.7 estão prontos pra outro agente (🤖, com o "pronto quando" no ROADMAP); I.3 e I.4
podem ir juntos, I.6 e I.7 também. Depois: I.8 (transição) e I.9 (prints, pacote Linux, CP1.5).

## 2026-11-08 · M1.5 · três direções e três selos em print

**Pedido:** continuar de onde parou: as três direções do IDENTIDADE.md em print (Nebulosa, Céu antigo, Aurora) e três
versões do Selo de Fieri; parar pra o Marcelo escolher.
**Feito:** protótipo estático fora do app em `ferramentas/identidade/` (`prototipo.html?d=…&t=…`, `selos.html`,
`selos.js` com os três selos, `prints.mjs` que tira os prints com o Chromium). 10 prints em `docs/imagens/identidade/`
(Início, Biblioteca e leitor de cada direção + a folha dos selos), com a tabela no fim do IDENTIDADE.md. Nada do app
mudou.
**Medido / conferido:** `pnpm check` passa; prints 1440×900, deterministas (céu gerado com semente fixa).
**Deu errado / aprendido:** as fontes dos protótipos vêm do Google Fonts (só pra comparar Cormorant/Cinzel); no app
vão embutidas pelo `@fontsource`, como as outras. O `prints.mjs` acha o Playwright por `createRequire` (o do sistema serve).
**Onde parou:** ⏸ o Marcelo escolhe a direção (A, B, C ou mistura) e o selo. Depois: aplicar no app (tokens, fundo,
selo, Início, capas, transições), checkpoint com prints e pacote Linux, e seguir o M3.

## 2026-11-08 · Pausa no M3 · a identidade de Fieri

**Pedido:** o Marcelo não gostou tanto do front: Fieri é a primordial dos sonhos e da imaginação, a biblioteca de
tudo que já foi imaginado; a pessoa tem que sentir que explora outros mundos e constelações. Manter o modo normal de
navegar por enquanto. Pediu a proposta, onde estamos, e o símbolo; continuar em outra sessão.
**Feito:** proposta em [IDENTIDADE.md](IDENTIDADE.md) (o Selo de Fieri: centelha, lua crescente, órbita aberta) e o
marco M1.5 no roadmap. Nenhum código do M3 escrito (só as versões das bibliotecas conferidas: rusqlite 0.41, uuid 1.29,
blake3 1.8, walkdir 2.5, zip 2.6, quick-xml 0.37, tauri-plugin-dialog 2.8).
**Onde parou:** ⏸ o Marcelo aprova a direção do M1.5. Depois: três direções em print + três selos → ele escolhe →
aplicar → seguir o M3. O repositório agora existe: github.com/Marcelao98/Fierium (main + tags m1 e m2), com o
README novo (o Selo de Fieri desenhado em SVG e prints). **A próxima sessão começa aqui: ler IDENTIDADE.md e fazer as
três direções em print + três selos, e parar pra ele escolher.**

## 2026-11-08 · M2 · Tauri no Linux

**Pedido:** seguir até o M4 sem parar; Linux desde o começo; um commit por marco, com teste.
**Feito:** workspace Rust (`fierium-core`: erros com código, log em arquivo por dia guardando 14 dias, leitura aos
pedaços com Range; `fierium-app`: Tauri 2, porta única `chamar`, protocolo `fierium://arquivo/<id>`, ícone, CSP e
permissões mínimas). Na interface: adaptador Tauri + adaptador combinado (Rust no que já existe, exemplo no resto) e o
log da tela indo pro arquivo do Rust. `.deb` e AppImage. Teste de fumaça do executável (`ferramentas/fumaca-linux.sh`).
CI com o job do núcleo no Linux.
**Decidido:** D19–D23.
**Medido / conferido:** `pnpm check` (39 testes), `pnpm check:rust` (8 testes, clippy sem aviso), fumaça: a interface
carrega no WebKitGTK e fala com o Rust em ~1,2 s; `.deb` 3,6 MB, AppImage 79 MB (leva o WebKitGTK junto).
**Deu errado / aprendido:** o `registrar` do protocolo só é usado no M3 (marcado explicitamente, sem esconder o aviso).
A medição do PDF grande no WebKitGTK ficou pro M4 (é o leitor de PDF que lê pelo protocolo).
**Onde parou:** ⏸ CP2 (o Marcelo instala o pacote). Seguindo direto pro M3 (biblioteca de verdade), como ele pediu.

## 2026-11-08 · M0 e M1 · fundação, protótipo de interface e arquitetura modular

**Pedido:** visão do produto, plano e roadmap de engenharia com checkpoints; arquitetura "de engenharia de software de
verdade" (modular, fácil de isolar e depurar); seguir até o M4 e depois M7 e M8 (lê mais PDF agora); Linux desde o
começo; um commit por marco, com teste.
**Feito:** monorepo (pnpm, TS estrito, ESLint com regras de camadas e de fronteira entre funcionalidades, CI);
docs (visão, plano, roadmap, arquitetura, modelo de dados, contratos, como estender, decisões); `@fierium/contratos`,
`@fierium/cliente` (porta + rastro + adaptador em memória dividido por área), `@fierium/leitores` (MotorDeLeitura +
motor de texto), `@fierium/ui` (temas, fontes embutidas, ícones, selos), `@fierium/diagnostico` (log central); app com
`nucleo/` (serviços injetados, eventos tipados), `casca/` (barras, busca Ctrl+K, inspetor Ctrl+Shift+D, fundo),
`recursos/` (início, biblioteca com grade/lista/mapa e deriva, obra, coleções, leitor com balão de marcação, notas,
estatísticas, ajustes), vitrine.
**Decidido:** D1–D18 (DECISOES.md); ordem nova dos marcos (M4 → M7 → M8 → M5 → M6).
**Medido / conferido:** `pnpm check` verde; 37 testes de unidade/componente; 4 testes de fluxo no Chromium com 13 prints.
**Deu errado / aprendido:** o lint de fronteira pegou a Abertura importando o estado da Biblioteca (corrigido: conta
pelos serviços). O `?novo=1` ficava no endereço e recarregar apagava tudo de novo (corrigido e coberto pelo teste de
fluxo). O balão de marcação saía da tela com o trecho no pé da página (preso na janela). O título do cartão era lido
duas vezes pelo leitor de tela (a capa decorativa ficou `aria-hidden`).
**Onde parou:** ⏸ CP1 (o Marcelo testa com `pnpm dev`). Ele pediu pra seguir direto: próximo é o M2 (Tauri no Linux).
O repositório `Fierium` ainda não existe no GitHub: os commits estão só na sessão até ele criar.
