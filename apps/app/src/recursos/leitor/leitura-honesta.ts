// Leitura honesta: rolar o livro por engano (ou rápido demais pra ler) não vira página lida nem livro terminado.
//
// Páginas: um "balde" de crédito que enche com o tempo de leitura contado (1 página a cada SEG_POR_PAGINA s, até
// BALDE_PAGINAS). Avançar no livro gasta o balde; o que passa dele não conta. Assim, ler uma página por um minuto e
// virar conta inteira; descer 50 páginas em 2 s conta no máximo o que estava no balde.
//
// Terminado: só quando a pessoa FICA no fim (PARADO_PRA_CONFIRMAR s de leitura contada perto do fim). Chegar lá
// rolando não marca o livro como lido; o Rust só marca com `confirmada: true` (progresso.salvar).
//
// Puro (sem DOM nem relógio): o estado do leitor chama `tique` a cada segundo e `mudou` a cada posição.

/** Mais rápido que 1 página a cada 5 s não é leitura (nem passando o olho). */
export const SEG_POR_PAGINA = 5;
/** O balde guarda no máximo 3 páginas: virar uma página depois de ler conta; uma rolada longa, não. */
export const BALDE_PAGINAS = 3;
/** Segundos de leitura parada perto do fim pra confirmar que terminou. */
export const PARADO_PRA_CONFIRMAR = 8;
/** Sem número de páginas (alguns EPUB), o livro vale por isto pra medir o ritmo. */
const PAGINAS_SEM_NUMERO = 300;
const FIM = 0.98;

export interface Honesta {
  /** fração do livro creditada como lida nesta sessão (desde o último registro) */
  creditado: number;
  /** crédito disponível, em fração do livro */
  balde: number;
  /** posição no último tique */
  anterior: number;
  /** posição atual */
  atual: number;
  /** segundos de leitura contada sem sair do lugar */
  parado: number;
}

export function comecar(fracao: number): Honesta {
  return { creditado: 0, balde: 0, anterior: fracao, atual: fracao, parado: 0 };
}

/** A posição mudou (rolagem, página, salto). */
export function mudou(h: Honesta, fracao: number): Honesta {
  return { ...h, atual: fracao, parado: fracao === h.atual ? h.parado : 0 };
}

/**
 * Um segundo passou. `contou` = a pessoa estava lendo (janela visível e mexendo nos últimos 2 min). Só nesse caso o
 * balde enche e o avanço é creditado; avanço com o app de lado não vira leitura.
 */
export function tique(h: Honesta, contou: boolean, paginas: number): Honesta {
  const total = paginas > 0 ? paginas : PAGINAS_SEM_NUMERO;
  const avanco = Math.max(0, h.atual - h.anterior);
  if (!contou) return { ...h, anterior: h.atual };
  const balde = Math.min(BALDE_PAGINAS / total, h.balde + 1 / (SEG_POR_PAGINA * total));
  const credito = Math.min(avanco, balde);
  return {
    creditado: h.creditado + credito,
    balde: balde - credito,
    anterior: h.atual,
    atual: h.atual,
    parado: h.parado + 1,
  };
}

/** Páginas lidas de verdade nesta sessão (pra `sessao.registrar`). */
export function paginasLidas(h: Honesta, paginas: number): number {
  return paginas > 0 ? Math.round(h.creditado * paginas) : 0;
}

/** Zera o crédito depois de registrar (o balde e a posição continuam). */
export function registrado(h: Honesta): Honesta {
  return { ...h, creditado: 0 };
}

/** A pessoa ficou no fim tempo bastante pra dizer que terminou. */
export function terminouDeVerdade(h: Honesta): boolean {
  return h.atual >= FIM && h.parado >= PARADO_PRA_CONFIRMAR;
}
