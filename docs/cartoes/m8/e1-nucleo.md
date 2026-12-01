# Cartão m8/e1 · Núcleo das estatísticas (sessões, resumo e metas no Rust)

**Estado:** junto (30/11)
**Branch:** `agente/m8-e1`, saindo de `local/descobrir`
**Depende de:** onda 0 (feita) · **Destrava:** CP8a, E3

## Objetivo

Cada sessão de leitura no app de verdade fica guardada no banco, e a tela de Estatísticas passa a mostrar o que a
pessoa leu de fato: hoje, semana, sequência, recorde, 365 dias, hora favorita, por área, metas e o ritmo.

## Leia antes

- `AGENTS.md`
- `packages/contratos/src/index.ts`: `ResumoEstatisticas`, `Meta`, `SituacaoMeta`, `DiaDeLeitura` e os comandos
  `sessao.registrar`, `estatisticas.resumo`, `metas.salvar` (com `fusoMinutos`)
- `packages/cliente/src/memoria/estatisticas.ts` e `leitura.ts` (`sessao.registrar`): **as regras são estas**
- `crates/fierium-biblioteca/src/lib.rs` (`migrar`, `VERSAO_BANCO`), `marcacoes.rs` (o jeito de um módulo de
  comandos), `crates/fierium-app/src/comandos.rs` (`NO_RUST` e o despacho)
- `packages/cliente/src/tauri.ts` (`criarClienteSemSessoesDeDemonstracao`) e `apps/app/src/plataforma/escolher.ts`

## Pode mexer

- `crates/fierium-biblioteca/` (migração **v5** + módulo novo `estatisticas.rs`), `crates/fierium-app/src/comandos.rs`
- `packages/cliente/src/tauri.ts` (+ teste), `apps/app/src/plataforma/escolher.ts`

## Não mexa

- `packages/contratos/`, `pnpm-lock.yaml`, `Cargo.lock` (sem crate nova: dá pra converter dia sem `chrono`),
  `apps/app/src/recursos/`, `apps/app/src/App.tsx` (são do E2), `docs/` (fora este cartão)

## Faça

1. Migração v5 (cópia do banco antes, como as outras): tabela `sessoes` (`id` UUIDv7, `obra_id`, `edicao_id`,
   `inicio` ms UTC, `segundos`, `paginas`, `dia` `AAAA-MM-DD` local, `hora` 0..23 local, `aparelho`) com índice em
   `dia`; tabela `metas` (`id`, `periodo`, `tipo`, `alvo`, `ordem`). `dia`/`hora` saem de `inicio + fusoMinutos` na
   hora de gravar (o dia da sessão não muda depois, nem com horário de verão). `aparelho` = um id gerado uma vez e
   guardado no banco (pronto pra sincronia; o diário soma por dia sem contar duas vezes a mesma sessão = mesmo `id`).
2. `sessao.registrar`: `NAO_ENCONTRADO` pra edição que não existe; `segundos < 1` não grava; `inicio = agora -
   segundos`.
3. `estatisticas.resumo { fusoMinutos? }`: igual ao exemplo em memória — dia conta com ≥ 5 min, hoje sem leitura não
   quebra a sequência, semana começa na segunda, `terminadasNoAno` pelo `terminada_em`, metas `livros|paginas|minutos`
   por `dia|semana|mes|ano`, `horaFavorita`, `porReino` (o Rust hoje tem um reino só, "biblioteca": tudo bem),
   `segundosPorPagina` (últimos 90 dias, só sessões com páginas).
4. `metas.salvar { metas }`: troca a lista inteira; alvo ≤ 0 → `ARGUMENTO_INVALIDO`; devolve a situação.
5. Os três entram em `NO_RUST`. Tirar o `criarClienteSemSessoesDeDemonstracao` (o adaptador combinado já manda pro
   Rust) e ajustar o teste dele.
6. Testes Rust com relógio fixo: sequência com hoje vazio, recorde, fuso (sessão às 23h30 de Brasília cai no dia
   certo), metas de cada tipo, alvo inválido, edição inexistente, banco v4 migrando.

## Pronto quando

- [ ] `pnpm check:rust` e `pnpm check` passam; `pnpm e2e --trace off` passa
- [ ] No executável (`pnpm build` + `cargo build --release -p fierium-app --features tauri/custom-protocol`): ler um
      PDF por 1 min, fechar, a tela de Estatísticas mostra o minuto em "hoje" (depois que o E2 tirar o aviso)

## Relatório (o executor preenche)

- **Quem / quando:** sessão principal (Claude), 30/11, a pedido do Marcelo ("pode fazer aqui")
- **Feito:** `crates/fierium-biblioteca/src/estatisticas.rs` (migração v5: `sessoes`, `metas`, `local.aparelho`;
  datas sem crate nova; resumo, metas e ritmo), os três comandos em `NO_RUST`, fim do `criarClienteSemSessoesDeDemonstracao`
- **Portões:** `pnpm check:rust` verde (5 testes novos: datas, fuso 23h30 BRT, sequência/recorde/ritmo, metas, erros)
- **Dúvidas / o que ficou de fora:** `metas.salvar` não recebe fuso (a tela recarrega o resumo com fuso logo depois);
  "por área" no Rust é um reino só ("biblioteca") até as áreas reais chegarem
