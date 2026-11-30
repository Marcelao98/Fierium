// A régua do leitor: a barra de progresso que dá pra agarrar. Arrastar pula pelo livro inteiro (no PDF mostra a
// página de destino enquanto arrasta). Some junto com a interface (o véu).
import type { CSSProperties } from 'react';
import { useState } from 'react';

interface Props {
  fracao: number;
  /** total de páginas (PDF); sem isso, mostra porcentagem */
  paginas?: number | undefined;
  /** pula ao vivo enquanto arrasta (PDF e texto); o EPUB só pula ao soltar (abrir capítulo custa) */
  aoVivo: boolean;
  aoIr(fracao: number): void;
}

const MAX = 1000;

export function rotuloDaPosicao(fracao: number, paginas?: number): string {
  if (!paginas) return `${Math.round(fracao * 100)}%`;
  const pagina = Math.min(paginas, Math.floor(fracao * paginas) + 1);
  return `Página ${pagina} de ${paginas}`;
}

export function Regua({ fracao, paginas, aoVivo, aoIr }: Props) {
  const [arrastando, setArrastando] = useState<number | null>(null);
  const valor = arrastando ?? fracao;
  const soltar = () => {
    if (arrastando !== null) aoIr(arrastando);
    setArrastando(null);
  };
  return (
    <div className="leitor-regua" data-arrastando={arrastando !== null}>
      <input
        type="range"
        min={0}
        max={MAX}
        step={1}
        aria-label="Ir para um ponto do livro"
        aria-valuetext={rotuloDaPosicao(valor, paginas)}
        value={Math.round(valor * MAX)}
        style={{ '--r': `${valor * 100}%` } as CSSProperties}
        onChange={(e) => {
          const f = Number(e.target.value) / MAX;
          setArrastando(f);
          if (aoVivo) aoIr(f);
        }}
        onPointerUp={soltar}
        onKeyUp={soltar}
        onBlur={soltar}
      />
      <span className="leitor-regua-rotulo">{rotuloDaPosicao(valor, paginas)}</span>
    </div>
  );
}
