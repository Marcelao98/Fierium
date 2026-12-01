# Testes por funcionalidade

Regra (pedido do Marcelo, 01/12): **toda funcionalidade nova tem os seus testes**, e todo bug começa com um teste que
falha. Esta página diz onde mora o teste de cada coisa e o que conferir **no app de verdade** (o executável no Fedora,
WebKitGTK), porque o e2e roda no Chromium e não pega tudo (rolagem, roda do mouse, iframe, fontes).

Como rodar: `pnpm check` (unidade e componente), `pnpm check:rust` (núcleo), `pnpm e2e --trace off` (fluxos).
App real: `pnpm build && cargo build --release -p fierium-app --features tauri/custom-protocol` e `target/release/fierium`.

| Funcionalidade | Teste automático | Conferir no app real |
|---|---|---|
| Leitor PDF: abrir, rolar, reabrir no lugar | `e2e/pdf.spec.ts`, `e2e/navegar.spec.ts` | rolar um PDF grande com a roda até o fim; fechar e reabrir |
| Leitor EPUB: capítulo, CFI, reabrir | `e2e/epub.spec.ts`, `motor-epub.test.ts` | **rolar com a roda do mouse um capítulo longo até o fim e continuar girando: entra no próximo capítulo; no começo, subir volta pro fim do anterior**; setas ‹ › |
| Busca no livro, voltar | `busca.test.ts`, `e2e/busca-exercicios.spec.ts` | Ctrl+F num PDF e num EPUB reais; Alt+← |
| Selos de exercício | `selos.test.ts`, Rust `selo_guarda_o_estado…` | modo V num PDF, placar na obra |
| Marcações e notas | `e2e/marcacoes-*.spec.ts`, Rust `marcacoes.rs` | marcar com nota, fechar, reabrir pintado |
| Temas da página | `e2e/pagina.spec.ts` | trocar tema num PDF e num EPUB |
| Estatísticas e metas (M8) | Rust `estatisticas.rs` (fuso, sequência, metas), `leitor/estado.test.ts` (gravar aos pedaços), `obra/estado.test.ts` (ritmo) | ler 1 min, fechar, ver "hoje"; criar meta; "restantes pelo seu ritmo" na obra |
| Leitura honesta (rolar por engano não conta) | `leitor/leitura-honesta.test.ts`, `leitor/estado.test.ts`, Rust `lib.rs` (`progresso_salvar_lido`) | rolar um livro até o fim rápido: não vira "lida" nem soma páginas; ficar ~8 s no fim: vira lida |
| Catálogo / Descobrir | `e2e/catalogo.spec.ts`, Rust `fierium-catalogo` | buscar com filtro de idioma, baixar |
| Pastas e varredura | `e2e/pastas.spec.ts`, Rust `lib.rs` | adicionar pasta, livro novo aparece ao abrir |

Ao terminar uma funcionalidade: acrescente a linha aqui (teste automático + o que conferir no app).
