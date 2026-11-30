// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { acharEm, acharNoDom, dobrarTexto, recorte, termoDeBusca } from './busca';

describe('busca no livro', () => {
  it('acha sem acento, sem maiúscula e com espaços juntos, devolvendo o lugar no original', () => {
    const original = 'A Ação  rápida e a ACAO lenta';
    const achados = acharEm(dobrarTexto(original), termoDeBusca('ação'));
    expect(achados.map(([a, b]) => original.slice(a, b))).toEqual(['Ação', 'ACAO']);
    const dois = acharEm(dobrarTexto(original), termoDeBusca('acao   rapida'));
    expect(dois.map(([a, b]) => original.slice(a, b))).toEqual(['Ação  rápida']);
  });

  it('termo vazio não acha nada', () => {
    expect(acharEm(dobrarTexto('qualquer'), termoDeBusca('   '))).toEqual([]);
  });

  it('recorta o trecho em volta com reticências', () => {
    const t = 'x'.repeat(100) + 'alvo' + 'y'.repeat(100);
    const r = recorte(t, 100, 104, 10);
    expect(r).toEqual({ antes: '…xxxxxxxxxx', termo: 'alvo', depois: 'yyyyyyyyyy…' });
  });

  it('no DOM, atravessa spans e trata <br> como espaço (camada de texto do PDF)', () => {
    const div = document.createElement('div');
    div.innerHTML = '<span>fim da</span><br><span>linha e </span><span>Ação</span>';
    const faixas = acharNoDom(div, termoDeBusca('da linha'));
    expect(faixas).toHaveLength(1);
    expect(faixas[0]!.toString()).toBe('dalinha');
    expect(acharNoDom(div, termoDeBusca('e acao'))[0]!.toString()).toBe('e Ação');
  });
});
