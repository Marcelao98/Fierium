// Ctrl+F: a busca dentro do livro aberto. Uma barra no topo com o campo, "3 de 47", ↑↓ e a lista dos achados (o
// trecho em volta e a página/capítulo). Quem procura é o motor (@fierium/leitores), aos poucos: os achados aparecem
// enquanto o resto do livro ainda está sendo lido. Enter = próximo, Shift+Enter = anterior, Esc fecha.
import type { Achado } from '@fierium/leitores';
import { Icone } from '@fierium/ui';
import { useEffect, useRef, useState } from 'react';

interface Props {
  /** o que já vem escrito (o trecho selecionado, ao abrir pelo menu) */
  inicial?: string | undefined;
  buscar(termo: string, progresso: (achados: Achado[], fracao: number) => void, sinal: AbortSignal): Promise<Achado[]>;
  /** vai até o achado e acende (null apaga) */
  aoMostrar(a: Achado | null, termo: string): void;
  aoFechar(): void;
}

export function BuscaLivro({ inicial, buscar, aoMostrar, aoFechar }: Props) {
  const [termo, setTermo] = useState(inicial ?? '');
  const [achados, setAchados] = useState<Achado[]>([]);
  const [atual, setAtual] = useState(-1);
  const [lido, setLido] = useState(1);
  const [lista, setLista] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const listaEl = useRef<HTMLOListElement>(null);

  useEffect(() => {
    campo.current?.focus();
    campo.current?.select();
  }, []);
  // ao fechar, apaga o realce
  useEffect(() => () => aoMostrar(null, ''), [aoMostrar]);

  // procura de novo 300 ms depois de parar de digitar; a busca anterior é cancelada
  useEffect(() => {
    const t = termo.trim();
    setAchados([]);
    setAtual(-1);
    aoMostrar(null, '');
    if (t.length < 2) {
      setLido(1);
      return;
    }
    const ctl = new AbortController();
    let primeiro = true;
    const tempo = setTimeout(() => {
      setLido(0);
      const receber = (lista: Achado[], fracao: number) => {
        if (ctl.signal.aborted) return;
        setAchados(lista);
        setLido(fracao);
        // o primeiro achado já aparece, sem esperar o livro inteiro
        if (primeiro && lista.length) {
          primeiro = false;
          setAtual(0);
          aoMostrar(lista[0]!, t);
        }
      };
      buscar(t, receber, ctl.signal).then(
        (l) => receber(l, 1),
        () => setLido(1),
      );
    }, 300);
    return () => {
      clearTimeout(tempo);
      ctl.abort();
    };
  }, [termo, buscar, aoMostrar]);

  const ir = (i: number) => {
    if (!achados.length) return;
    const n = (i + achados.length) % achados.length;
    setAtual(n);
    aoMostrar(achados[n]!, termo.trim());
    listaEl.current?.querySelector(`[data-i="${n}"]`)?.scrollIntoView({ block: 'nearest' });
  };

  const buscando = lido < 1;
  const contagem =
    termo.trim().length < 2
      ? ''
      : achados.length
        ? `${atual + 1} de ${achados.length}${buscando ? '+' : ''}`
        : buscando
          ? 'procurando…'
          : 'nada encontrado';

  return (
    <div className="busca-livro" role="search" aria-label="Buscar no livro">
      <div className="busca-livro-barra">
        <Icone nome="buscar" tamanho={16} />
        <input
          ref={campo}
          value={termo}
          placeholder="Buscar no livro…"
          aria-label="Buscar no livro"
          onChange={(e) => setTermo(e.target.value)}
          onKeyDown={(e) => {
            // as teclas daqui não chegam no leitor (Esc fecharia o livro, as setas virariam o capítulo do EPUB)
            e.stopPropagation();
            if (e.key === 'Enter') {
              e.preventDefault();
              ir(e.shiftKey ? atual - 1 : atual + 1);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              aoFechar();
            } else if (e.key === 'ArrowDown' && lista) {
              e.preventDefault();
              ir(atual + 1);
            } else if (e.key === 'ArrowUp' && lista) {
              e.preventDefault();
              ir(atual - 1);
            }
          }}
        />
        <span className="busca-livro-conta" aria-live="polite">
          {contagem}
        </span>
        {buscando && (
          <span className="busca-livro-lido" aria-hidden="true">
            <span style={{ width: `${Math.round(lido * 100)}%` }} />
          </span>
        )}
        <button aria-label="Anterior (Shift+Enter)" title="Anterior (Shift+Enter)" onClick={() => ir(atual - 1)}>
          ↑
        </button>
        <button aria-label="Próximo (Enter)" title="Próximo (Enter)" onClick={() => ir(atual + 1)}>
          ↓
        </button>
        <button
          aria-label="Lista de resultados"
          title="Lista de resultados"
          aria-pressed={lista}
          onClick={() => setLista((l) => !l)}
        >
          ☰
        </button>
        <button aria-label="Fechar a busca (Esc)" title="Fechar (Esc)" onClick={aoFechar}>
          ✕
        </button>
      </div>
      {lista && achados.length > 0 && (
        <ol className="busca-livro-lista" ref={listaEl}>
          {achados.map((a, i) => (
            <li key={a.chave}>
              <button data-i={i} aria-current={i === atual} onClick={() => ir(i)}>
                <small>{a.onde}</small>
                <span>
                  {a.antes}
                  <mark>{a.termo}</mark>
                  {a.depois}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
