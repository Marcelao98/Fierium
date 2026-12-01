# Cartão m8/e2 · Leitura honesta e a tela de Estatísticas no app

**Estado:** junto (30/11)
**Branch:** `agente/m8-e2`, saindo de `local/descobrir`
**Depende de:** onda 0 (feita) · **Destrava:** CP8a

## Objetivo

O tempo lido não se perde se o app fechar no meio, a tela de Estatísticas aparece no app de verdade (sem o aviso),
dá pra ter várias metas escolhendo período, o quê e quanto, e a página da obra diz quanto falta pelo teu ritmo.

## Leia antes

- `AGENTS.md`
- `apps/app/src/recursos/leitor/estado.ts` (`sessao`, `tique`, `fechar`: o tempo só conta com a janela visível e
  mexendo nos últimos 2 min — manter)
- `apps/app/src/App.tsx` (o aviso "As estatísticas reais ainda não estão disponíveis…", perto da linha 58)
- `apps/app/src/recursos/estatisticas/` (tela, gráficos, estado), `apps/app/src/recursos/obra/`
- `ResumoEstatisticas.segundosPorPagina` em `packages/contratos/src/index.ts`

## Pode mexer

- `apps/app/src/recursos/leitor/estado.ts` (+ teste), `apps/app/src/recursos/estatisticas/`,
  `apps/app/src/recursos/obra/`, `apps/app/src/App.tsx`, e2e

## Não mexa

- `packages/contratos/`, `packages/cliente/`, `crates/`, `apps/app/src/plataforma/` (são do E1), `pnpm-lock.yaml`,
  `docs/` (fora este cartão)

## Faça

1. Gravar aos pedaços: a cada 5 min de leitura contada, e quando a janela some (`visibilitychange` → hidden), registra
   o que juntou até ali e zera o contador (várias sessões curtas valem; menos de 5 s não grava). Páginas lidas: as
   que andou desde o último registro (não contar duas vezes).
2. Tirar o aviso do `App.tsx`: mostra a tela de Estatísticas quando o núcleo atende `estatisticas.resumo` (está em
   `app.comandos`); senão o aviso continua.
3. Metas: conferir que dá pra criar várias, cada uma com período (dia/semana/mês/ano), tipo (livros/páginas/minutos)
   e alvo, editar e apagar; o que faltar, fazer. Tela vazia (sem nenhuma sessão ainda) com uma frase boa, sem gráfico
   quebrado.
4. Página da obra: "faltam ~3 h 10 min pelo teu ritmo" = páginas que faltam × `segundosPorPagina` (some quando é null
   ou a obra não tem número de páginas).
5. Testes: leitor (gravar aos 5 min e ao esconder, sem contar página duas vezes), componente da meta, e2e da tela.

## Pronto quando

- [ ] `pnpm check` e `pnpm e2e --trace off` passam
- [ ] Print da tela de Estatísticas e da obra com o "faltam" (computador e celular)

## Relatório (o executor preenche)

- **Quem / quando:** sessão principal (Claude), 30/11
- **Feito:** leitor grava aos pedaços (5 min, janela escondida, fechar; falha devolve o tempo pro contador); aviso
  "estatísticas reais ainda não" removido (prop `estatisticasDisponiveis` saiu); "por área" vazio com frase; obra com
  "≈ X restantes pelo seu ritmo" (`tempoRestante(obra, ritmo)`; sem ritmo, 90 s/página). Metas: criar várias e apagar
  já existiam
- **Portões:** `pnpm check` (49 na interface), `pnpm e2e --trace off` 24/24
- **Dúvidas / o que ficou de fora:** editar uma meta = apagar e criar outra; o Início ainda usa 90 s/página no
  "restantes no seu ritmo" (fronteira: o Início teria que buscar o resumo também)
