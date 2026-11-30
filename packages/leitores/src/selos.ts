// Selos de exercício (✓ ✗ ?): o estado vai no campo `cor` da marcação (D33). Aqui ficam as contas (puras): o
// próximo estado ao clicar, o total do livro e a divisão por capítulo usando o sumário.
import type { EstadoSelo, Marcacao } from '@fierium/contratos';
import type { ItemSumario } from './motor';

export const GLIFO_SELO: Record<EstadoSelo, string> = { certo: '✓', errado: '✗', revisar: '?' };
export const NOME_SELO: Record<EstadoSelo, string> = { certo: 'Certo', errado: 'Errei', revisar: 'Revisar' };

/** Clicar num selo: ✓ → ✗ → ? → (some). */
export function proximoEstado(atual: string): EstadoSelo | null {
  if (atual === 'certo') return 'errado';
  if (atual === 'errado') return 'revisar';
  return null;
}

export interface ContaSelos {
  certo: number;
  errado: number;
  revisar: number;
  total: number;
}

const zero = (): ContaSelos => ({ certo: 0, errado: 0, revisar: 0, total: 0 });
function somar(c: ContaSelos, m: Marcacao) {
  if (m.cor === 'certo' || m.cor === 'errado' || m.cor === 'revisar') c[m.cor]++;
  c.total++;
}

export const ehSelo = (m: Marcacao) => m.tipo === 'selo';

export function contarSelos(marcacoes: readonly Marcacao[]): ContaSelos {
  const c = zero();
  for (const m of marcacoes) if (ehSelo(m)) somar(c, m);
  return c;
}

/** "epubcfi(/6/8!/4/2)" → 3 (a posição do capítulo no livro). */
export function secaoDoCfi(cfi: string): number | undefined {
  const m = /^epubcfi\(\/6\/(\d+)/.exec(cfi);
  return m ? Number(m[1]) / 2 - 1 : undefined;
}

/** Onde o selo está, na mesma régua do sumário: página (PDF) ou capítulo (EPUB). */
function lugarDo(m: Marcacao): { pagina?: number | undefined; secao?: number | undefined } {
  if (m.ancora.tipo === 'pdf') return { pagina: m.ancora.pagina };
  if (m.ancora.tipo === 'epub') return { secao: secaoDoCfi(m.ancora.cfiInicio) };
  return {};
}

export interface SelosDoCapitulo extends ContaSelos {
  titulo: string;
  /** a posição do capítulo (vai pro irPara) */
  alvo: string;
}

/**
 * Os selos divididos pelos capítulos de primeiro nível do sumário (só os capítulos com algum selo). Selo antes do
 * primeiro capítulo vai pra "Antes do primeiro capítulo". Sem sumário que sirva: lista vazia.
 */
export function selosPorCapitulo(marcacoes: readonly Marcacao[], sumario: readonly ItemSumario[]): SelosDoCapitulo[] {
  const porPagina = sumario.some((s) => s.pagina !== undefined);
  const chave = (s: { pagina?: number | undefined; secao?: number | undefined }) => (porPagina ? s.pagina : s.secao);
  const caps = sumario.filter((s) => s.nivel === 0 && chave(s) !== undefined).sort((a, b) => chave(a)! - chave(b)!);
  if (!caps.length) return [];
  const saida = new Map<number, SelosDoCapitulo>();
  for (const m of marcacoes) {
    if (!ehSelo(m)) continue;
    const k = chave(lugarDo(m));
    if (k === undefined) continue;
    let i = -1;
    for (let j = 0; j < caps.length && chave(caps[j]!)! <= k; j++) i = j;
    let c = saida.get(i);
    if (!c) {
      const cap = caps[i];
      c = { ...zero(), titulo: cap?.titulo ?? 'Antes do primeiro capítulo', alvo: cap?.alvo ?? '' };
      saida.set(i, c);
    }
    somar(c, m);
  }
  return [...saida.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c);
}
