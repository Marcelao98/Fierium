// Busca dentro do livro (Ctrl+F): sem acento, sem maiúscula e com os espaços juntos. Cada motor monta o texto do
// jeito dele (PDF por página, EPUB por capítulo, texto por parágrafo) e usa estas funções pra achar as ocorrências,
// recortar o trecho em volta e, no DOM, transformar uma ocorrência num Range (pra acender na tela).

/** Uma ocorrência achada pelo motor. `chave` é do formato do motor e volta pro `mostrarAchado`. */
export interface Achado {
  chave: string;
  /** onde está, pra mostrar na lista ("p. 37", "Capítulo 3") */
  onde: string;
  /** página (PDF), pra ordenar e pular */
  pagina?: number | undefined;
  antes: string;
  termo: string;
  depois: string;
}

/** O texto comparável e, pra cada caractere dele, o índice no original. */
export interface TextoDobrado {
  texto: string;
  mapa: number[];
}

const ESPACO = /\s/;

/** "Ação  Rápida" → "acao rapida" (com o mapa de volta pro original). */
export function dobrarTexto(original: string): TextoDobrado {
  let texto = '';
  const mapa: number[] = [];
  let espaco = false;
  for (let i = 0; i < original.length; i++) {
    const c = original[i]!;
    if (ESPACO.test(c)) {
      if (!espaco && texto) {
        texto += ' ';
        mapa.push(i);
      }
      espaco = true;
      continue;
    }
    espaco = false;
    for (const x of c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()) {
      texto += x;
      mapa.push(i);
    }
  }
  return { texto, mapa };
}

/** O que a pessoa digitou, no mesmo formato do texto dobrado. */
export function termoDeBusca(digitado: string): string {
  return dobrarTexto(digitado).texto.trim();
}

/** Todas as ocorrências do termo (já dobrado), como [início, fim) no texto ORIGINAL. */
export function acharEm(d: TextoDobrado, termo: string): [number, number][] {
  if (!termo) return [];
  const r: [number, number][] = [];
  let i = d.texto.indexOf(termo);
  while (i >= 0) {
    r.push([d.mapa[i]!, d.mapa[i + termo.length - 1]! + 1]);
    i = d.texto.indexOf(termo, i + termo.length);
  }
  return r;
}

/** O trecho em volta de uma ocorrência (~`lado` caracteres de cada lado), sem quebras de linha. */
export function recorte(
  original: string,
  ini: number,
  fim: number,
  lado = 40,
): Pick<Achado, 'antes' | 'termo' | 'depois'> {
  const a = Math.max(0, ini - lado);
  const b = Math.min(original.length, fim + lado);
  const limpa = (s: string) => s.replace(/\s+/g, ' ');
  return {
    antes: (a > 0 ? '…' : '') + limpa(original.slice(a, ini)).trimStart(),
    termo: limpa(original.slice(ini, fim)),
    depois: limpa(original.slice(fim, b)).trimEnd() + (b < original.length ? '…' : ''),
  };
}

/**
 * O texto de um pedaço do DOM, com um mapa pros nós. `<br>` conta como espaço (a camada de texto do PDF quebra as
 * linhas com `<br>`, e sem isso "fim da linha" + "começo" virava uma palavra só).
 */
export function textoDoDom(raiz: Node): { original: string; faixa(ini: number, fim: number): Range } {
  const doc = raiz.ownerDocument ?? (raiz as Document);
  const nos: { no: Text | null; inicio: number }[] = [];
  let original = '';
  const w = doc.createTreeWalker(raiz, 1 | 4 /* SHOW_ELEMENT | SHOW_TEXT */);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) {
      nos.push({ no: n as Text, inicio: original.length });
      original += n.textContent ?? '';
    } else if ((n as Element).localName === 'br') {
      nos.push({ no: null, inicio: original.length });
      original += ' ';
    }
  }
  /** o nó de texto que contém o caractere k */
  const onde = (k: number): [Text, number] | null => {
    let lo = 0;
    let hi = nos.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (nos[m]!.inicio <= k) lo = m;
      else hi = m - 1;
    }
    const e = nos[lo];
    return e?.no ? [e.no, k - e.inicio] : null;
  };
  return {
    original,
    faixa(ini, fim) {
      const r = doc.createRange();
      const a = onde(ini);
      const b = onde(fim - 1);
      if (a && b) {
        r.setStart(a[0], a[1]);
        r.setEnd(b[0], b[1] + 1);
      }
      return r;
    },
  };
}

/** As ocorrências do termo dentro de um pedaço do DOM, como Ranges (na ordem do texto). */
export function acharNoDom(raiz: Node, termo: string): Range[] {
  const t = textoDoDom(raiz);
  return acharEm(dobrarTexto(t.original), termo).map(([a, b]) => t.faixa(a, b));
}
