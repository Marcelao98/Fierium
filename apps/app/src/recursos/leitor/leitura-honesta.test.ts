import { describe, expect, it } from 'vitest';
import * as h from './leitura-honesta';

const PAGINAS = 300;
const pagina = 1 / PAGINAS;

/** lê `segundos` parado (contando) */
function ler(x: h.Honesta, segundos: number): h.Honesta {
  for (let i = 0; i < segundos; i++) x = h.tique(x, true, PAGINAS);
  return x;
}

describe('leitura honesta', () => {
  it('ler uma página por um minuto e virar conta a página inteira', () => {
    let x = ler(h.comecar(0.1), 60);
    x = h.tique(h.mudou(x, 0.1 + pagina), true, PAGINAS);
    expect(h.paginasLidas(x, PAGINAS)).toBe(1);
  });

  it('rolar 100 páginas em 2 s por engano conta no máximo o balde (3 páginas)', () => {
    let x = ler(h.comecar(0.1), 120); // leu 2 min antes: balde cheio
    x = h.tique(h.mudou(x, 0.1 + 50 * pagina), true, PAGINAS);
    x = h.tique(h.mudou(x, 0.1 + 100 * pagina), true, PAGINAS);
    expect(h.paginasLidas(x, PAGINAS)).toBeLessThanOrEqual(h.BALDE_PAGINAS);
  });

  it('abrir e rolar direto até o fim não conta página nem termina o livro', () => {
    let x = h.comecar(0);
    x = h.tique(h.mudou(x, 1), true, PAGINAS);
    expect(h.paginasLidas(x, PAGINAS)).toBe(0);
    expect(h.terminouDeVerdade(x)).toBe(false);
  });

  it('ficar no fim lendo confirma que terminou; rolar de novo zera a espera', () => {
    let x = h.tique(h.mudou(h.comecar(0.5), 0.99), true, PAGINAS);
    x = ler(x, h.PARADO_PRA_CONFIRMAR - 2);
    expect(h.terminouDeVerdade(x)).toBe(false);
    x = h.mudou(x, 0.995); // mexeu: recomeça a contar
    x = ler(x, h.PARADO_PRA_CONFIRMAR - 1);
    expect(h.terminouDeVerdade(x)).toBe(false);
    x = ler(x, 1);
    expect(h.terminouDeVerdade(x)).toBe(true);
  });

  it('com o app de lado (sem contar) nada é creditado nem confirmado', () => {
    let x = h.comecar(0.2);
    for (let i = 0; i < 60; i++) x = h.tique(x, false, PAGINAS);
    x = h.tique(h.mudou(x, 0.99), false, PAGINAS);
    for (let i = 0; i < 30; i++) x = h.tique(x, false, PAGINAS);
    expect(h.paginasLidas(x, PAGINAS)).toBe(0);
    expect(h.terminouDeVerdade(x)).toBe(false);
  });

  it('voltar no livro não credita; reler pra frente credita de novo', () => {
    let x = ler(h.comecar(0.5), 30);
    x = h.tique(h.mudou(x, 0.4), true, PAGINAS);
    expect(h.paginasLidas(x, PAGINAS)).toBe(0);
    x = ler(x, 30);
    x = h.tique(h.mudou(x, 0.4 + pagina), true, PAGINAS);
    expect(h.paginasLidas(x, PAGINAS)).toBe(1);
  });
});
