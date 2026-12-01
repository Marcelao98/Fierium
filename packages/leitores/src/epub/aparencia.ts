// Aparência do EPUB: mapeia a config do app (fonte, tema, medidas) pro CSS que vai dentro do iframe do epub.js.
// Puro (sem DOM): testável sem navegador.
import type { ConfigLeitura } from '@fierium/contratos';
import { criarPintor } from '../pintor/pintor';
import { parametrosDaPagina } from '../pintor/temas';

const SERIFA = 'Georgia, "Times New Roman", serif';
const SEM_SERIFA = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Família CSS (com reserva do sistema, pra o caso de a fonte não existir dentro do iframe). */
export function familiaDe(fonte: ConfigLeitura['fonte']): string {
  switch (fonte) {
    case 'inter':
      return `"Inter Variable", ${SEM_SERIFA}`;
    case 'literata':
      return `"Literata Variable", ${SERIFA}`;
    case 'cormorant':
    case 'fraunces':
    default:
      return `"Cormorant Garamond Variable", ${SERIFA}`;
  }
}

/**
 * As cores do capítulo: o tema da página (papel = fundo, tinta = texto) já com brilho, contraste e luz quente
 * aplicados. Pinta só o fundo e o texto: as imagens do livro não são repintadas.
 */
export function coresDoEpub(a: ConfigLeitura): { fundo: string; texto: string } {
  const c = criarPintor(parametrosDaPagina(a.pagina, a.temasMeus)).cores();
  return { fundo: c.papel, texto: c.tinta };
}

const MARGEM = '0 auto';
// Sem respiro embaixo DENTRO do capítulo: o epub.js mede a altura até o fim do texto (sem o padding do <body>), e o
// que sobra vira uma rolagem de 64 px dentro do iframe. No WebKit (o app no Linux) a roda do mouse grudava nessa
// rolagem e parava de descer o capítulo. O respiro de baixo fica no contêiner de fora (motor-epub.ts).
const RESPIRO = '2rem 1.25rem 0';

/** As propriedades que vão no <body> do capítulo. */
export function estiloDoCorpo(a: ConfigLeitura): Record<string, string> {
  const t = coresDoEpub(a);
  return {
    background: t.fundo,
    color: t.texto,
    'font-family': familiaDe(a.fonte),
    'font-size': `${a.tamanho}px`,
    'line-height': String(a.entrelinha),
    'max-width': `${a.largura}ch`,
    margin: MARGEM,
    padding: RESPIRO,
  };
}

/** Regras gerais do capítulo (links na cor do texto, imagens que cabem). */
export function regrasGerais(a: ConfigLeitura): Record<string, Record<string, string>> {
  const t = coresDoEpub(a);
  return {
    // o epub.js regrava a margem e o respiro do <body> a cada redimensionamento (a coluna ia parar colada na
    // esquerda); a regra com !important vale mais que o estilo que ele escreve
    body: { margin: `${MARGEM} !important`, padding: `${RESPIRO} !important` },
    // o capítulo nunca rola sozinho: quem rola é o contêiner de fora (ver o RESPIRO)
    html: { overflow: 'hidden !important' },
    'a, a:link, a:visited': { color: `${t.texto} !important`, 'text-decoration': 'underline' },
    img: { 'max-width': '100% !important', height: 'auto !important' },
  };
}
