// Menu rápido do leitor (F2 ou o botão ☰): como o do KOFstation, mas pra livros. Uma lista que o teclado percorre
// (↑↓ escolhe, ◀▶ ajusta, Enter confirma, Esc fecha), com "Ir para…" e o sumário do livro numa segunda vista.
import type { ItemSumario } from '@fierium/leitores';
import { useEffect, useRef, useState } from 'react';

export interface ItemRapido {
  /** o texto da linha */
  t: string;
  /** símbolo à esquerda */
  s: string;
  /** Enter / clique */
  f?: () => void;
  /** valor mostrado entre ◀ ▶ */
  v?: () => string;
  /** ◀ (-1) / ▶ (+1) */
  aj?: (d: -1 | 1) => void;
}

interface Props {
  titulo: string;
  itens: ItemRapido[];
  /** "Ir para…": PDF pede página (1..paginas); os outros, porcentagem */
  paginas?: number | undefined;
  aoIrPara(valor: number): void;
  /** carrega o sumário (undefined = o formato não tem) */
  sumario?: (() => Promise<ItemSumario[]>) | undefined;
  aoEscolherCapitulo(item: ItemSumario): void;
  /** onde se está agora (PDF: página), pra destacar o capítulo atual */
  paginaAtual?: number | undefined;
  aoFechar(): void;
}

export function MenuRapido(p: Props) {
  const [vista, setVista] = useState<'menu' | 'sumario'>('menu');
  const [sel, setSel] = useState(0);
  const [capitulos, setCapitulos] = useState<ItemSumario[] | null>(null);
  const [ir, setIr] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  // linha 0 é o "Ir para…", a 1 o Sumário (se houver), depois os itens
  const base = p.sumario ? 2 : 1;
  const total = vista === 'menu' ? p.itens.length + base : (capitulos?.length ?? 0);

  const abrirSumario = () => {
    if (!p.sumario) return;
    setVista('sumario');
    setCapitulos(null);
    p.sumario().then(
      (c) => {
        setCapitulos(c);
        const atual = p.paginaAtual ? c.findLastIndex((x) => (x.pagina ?? 0) <= p.paginaAtual!) : -1;
        setSel(Math.max(0, atual));
      },
      () => setCapitulos([]), // sumário ilegível vira "não tem sumário"
    );
  };

  const confirmarIr = () => {
    const n = Number(ir.replace(',', '.'));
    if (!ir.trim() || !Number.isFinite(n)) return;
    p.aoIrPara(n);
    p.aoFechar();
  };

  // o teclado é do menu enquanto ele está aberto (na captura: o EPUB não vira página com ◀▶)
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const noCampo = e.target === campo.current;
      let tratou = true;
      if (e.key === 'Escape' || e.key === 'F2') {
        if (vista === 'sumario') setVista('menu');
        else p.aoFechar();
      } else if (e.key === 'ArrowDown') setSel((s) => (s + 1) % Math.max(1, total));
      else if (e.key === 'ArrowUp') setSel((s) => (s - 1 + Math.max(1, total)) % Math.max(1, total));
      else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !noCampo) {
        if (vista === 'menu') {
          if (sel === 1 && p.sumario && e.key === 'ArrowRight') abrirSumario();
          else p.itens[sel - base]?.aj?.(e.key === 'ArrowLeft' ? -1 : 1);
        } else if (e.key === 'ArrowLeft') setVista('menu');
      } else if (e.key === 'Enter') {
        if (vista === 'sumario') {
          const c = capitulos?.[sel];
          if (c) {
            p.aoEscolherCapitulo(c);
            p.aoFechar();
          }
        } else if (sel === 0) confirmarIr();
        else if (sel === 1 && p.sumario) abrirSumario();
        else {
          const it = p.itens[sel - base];
          if (it?.f) it.f();
          else it?.aj?.(1);
        }
      } else tratou = false; // o resto (dígitos no campo) segue normal
      if (tratou) e.preventDefault();
      e.stopPropagation(); // nada passa pro leitor por baixo enquanto o menu está aberto
    };
    addEventListener('keydown', tecla, true);
    return () => removeEventListener('keydown', tecla, true);
  });

  // o "Ir para…" ganha o foco quando é a linha escolhida
  useEffect(() => {
    if (vista === 'menu' && sel === 0) campo.current?.focus();
    else campo.current?.blur();
    lista.current?.querySelector('[data-sel="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [sel, vista]);

  return (
    <div className="rapido-fundo" onPointerDown={(e) => e.target === e.currentTarget && p.aoFechar()}>
      <section className="rapido" role="dialog" aria-label="Menu rápido">
        <header className="rapido-cabeca">
          <span className="rapido-selo" aria-hidden="true">
            ✦
          </span>
          <div>
            <small className="f-rotulo">{vista === 'menu' ? 'Menu rápido' : 'Sumário'}</small>
            <h2>{p.titulo}</h2>
          </div>
        </header>

        {vista === 'menu' ? (
          <ul className="rapido-lista" ref={lista}>
            <li data-sel={sel === 0} onPointerEnter={() => setSel(0)}>
              <span className="rapido-s">⇥</span>
              <label className="rapido-ir">
                Ir para {p.paginas ? 'a página' : 'o ponto (%)'}
                <input
                  ref={campo}
                  inputMode="decimal"
                  placeholder={p.paginas ? `1–${p.paginas}` : '0–100'}
                  value={ir}
                  onChange={(e) => setIr(e.target.value)}
                  onFocus={() => setSel(0)}
                />
              </label>
              <button className="rapido-ok" onClick={confirmarIr} disabled={!ir.trim()}>
                Ir
              </button>
            </li>
            {p.sumario && (
              <li data-sel={sel === 1} onPointerEnter={() => setSel(1)} onClick={abrirSumario}>
                <span className="rapido-s">☰</span>
                <span className="rapido-t">Sumário</span>
                <span className="rapido-seta">›</span>
              </li>
            )}
            {p.itens.map((it, i) => (
              <li
                key={it.t}
                data-sel={sel === i + base}
                onPointerEnter={() => setSel(i + base)}
                onClick={() => it.f?.()}
              >
                <span className="rapido-s">{it.s}</span>
                <span className="rapido-t">{it.t}</span>
                {it.aj && (
                  <span className="rapido-ajuste">
                    <button
                      aria-label={`${it.t}: anterior`}
                      onClick={(e) => (e.stopPropagation(), setSel(i + base), it.aj?.(-1))}
                    >
                      ◀
                    </button>
                    <b>{it.v?.()}</b>
                    <button
                      aria-label={`${it.t}: próximo`}
                      onClick={(e) => (e.stopPropagation(), setSel(i + base), it.aj?.(1))}
                    >
                      ▶
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <ul className="rapido-lista rapido-sumario" ref={lista}>
            <li className="rapido-atalho" data-sel={false} onClick={() => setVista('menu')}>
              <span className="rapido-s">‹</span>
              <span className="rapido-t">Voltar ao menu</span>
            </li>
            {capitulos === null && <li className="rapido-vazio">Lendo o sumário…</li>}
            {capitulos?.length === 0 && <li className="rapido-vazio">Este livro não tem sumário.</li>}
            {capitulos?.map((c, i) => (
              <li
                key={`${c.alvo}-${i}`}
                data-sel={sel === i}
                style={{ paddingLeft: `${14 + c.nivel * 18}px` }}
                onPointerEnter={() => setSel(i)}
                onClick={() => (p.aoEscolherCapitulo(c), p.aoFechar())}
              >
                <span className="rapido-t">{c.titulo}</span>
                {c.pagina && <small className="rapido-pag">{c.pagina}</small>}
              </li>
            ))}
          </ul>
        )}
        <p className="rapido-dica">↑↓ escolhe · ◀▶ ajusta · Enter confirma · Esc fecha · F2 abre e fecha</p>
      </section>
    </div>
  );
}
