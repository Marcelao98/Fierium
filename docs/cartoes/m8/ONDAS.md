# M8 · Estatísticas e metas de verdade

Pedido do Marcelo (2026-11-30): fechar o M7 e começar o M8. Hoje, no app de verdade, a tela de Estatísticas só avisa
que os dados não chegaram: as sessões de leitura são descartadas (`criarClienteSemSessoesDeDemonstracao`) e o
resumo/metas só existem no exemplo em memória (`packages/cliente/src/memoria/estatisticas.ts`, que é a referência das
regras). Base: `local/descobrir`.

## Onda 0 🧭 (feita, 30/11)

- `sessao.registrar` e `estatisticas.resumo` ganharam `fusoMinutos?` (a interface manda `fusoMinutos(agora)` de
  `@fierium/contratos`); o Rust usa pra achar o dia e a hora locais. Sem ele, UTC.
- `ResumoEstatisticas.segundosPorPagina` (o ritmo, últimos 90 dias) — já calculado no exemplo em memória.

## Ondas

| Onda | Cartão | Dá pra você |
|---|---|---|
| 1 | [E1 núcleo das estatísticas](e1-nucleo.md) (Rust) | As sessões de leitura ficam guardadas de verdade; resumo e metas calculados no Rust |
| 1 | [E2 leitura honesta e tela](e2-tela.md) (interface) | Tempo não se perde se o app fechar no meio; a tela de Estatísticas aparece no app; metas várias; "faltam ~3 h pelo teu ritmo" na obra |
| ✅ | E1 e E2 | juntos em 30/11 (feitos na sessão principal) |
| ⏸ | CP8a | `.rpm`/executável: o Marcelo lê alguns dias e confere hoje, semana, sequência e metas |
| 2 | E3 retrospectiva do mês/ano | (contrato 🧭 na hora; depois do CP8a) |
| — | Importar as estatísticas do KOFlibrary | fica no M9 (`docs/cartoes/PROXIMO.md`, item 3) |

E1 e E2 não mexem nos mesmos arquivos: rodam juntos. Quem juntar por último roda os portões com os dois.
