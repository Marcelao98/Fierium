import type { Marcacao } from '@fierium/contratos';
import { describe, expect, it } from 'vitest';
import { contarSelos, proximoEstado, secaoDoCfi, selosPorCapitulo } from './selos';

const selo = (cor: string, pagina: number): Marcacao => ({
  id: `${cor}-${pagina}`,
  obraId: 'o',
  edicaoId: 'e',
  tipo: 'selo',
  ancora: { tipo: 'pdf', pagina, retangulos: [[0.1, 0.1, 0, 0]] },
  trecho: `Página ${pagina}`,
  cor,
  etiquetas: [],
  ligacoes: [],
  criadaEm: 0,
  editadaEm: 0,
});

describe('selos de exercício', () => {
  it('clicar troca ✓ → ✗ → ? → some', () => {
    expect(proximoEstado('certo')).toBe('errado');
    expect(proximoEstado('errado')).toBe('revisar');
    expect(proximoEstado('revisar')).toBeNull();
  });

  it('conta só os selos', () => {
    const destaque = { ...selo('azul', 1), tipo: 'destaque' as const };
    expect(contarSelos([selo('certo', 1), selo('certo', 2), selo('errado', 3), destaque])).toEqual({
      certo: 2,
      errado: 1,
      revisar: 0,
      total: 3,
    });
  });

  it('divide pelos capítulos do sumário (PDF, pela página)', () => {
    const sumario = [
      { titulo: 'Cap. 1', alvo: '5:0', nivel: 0, pagina: 5 },
      { titulo: '1.1', alvo: '7:0', nivel: 1, pagina: 7 },
      { titulo: 'Cap. 2', alvo: '20:0', nivel: 0, pagina: 20 },
    ];
    const r = selosPorCapitulo([selo('certo', 2), selo('certo', 8), selo('revisar', 9), selo('errado', 25)], sumario);
    expect(r.map((c) => [c.titulo, c.certo, c.errado, c.revisar])).toEqual([
      ['Antes do primeiro capítulo', 1, 0, 0],
      ['Cap. 1', 1, 0, 1],
      ['Cap. 2', 0, 1, 0],
    ]);
  });

  it('EPUB: o capítulo sai do CFI', () => {
    expect(secaoDoCfi('epubcfi(/6/8!/4/2)')).toBe(3);
    expect(secaoDoCfi('nada')).toBeUndefined();
  });
});
