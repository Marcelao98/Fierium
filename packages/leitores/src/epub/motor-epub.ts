// Motor de EPUB (epub.js): um capítulo por vez, rolando. Posição = CFI. Marcações: seleção vira âncora
// { cfiInicio, cfiFim }, o realce é um highlight do epub.js (SVG por cima do texto) e o clique numa marcação é
// resolvido aqui, pelos retângulos do trecho (assim não depende dos eventos do SVG).
import type { ConfigLeitura, CorMarcacao, Marcacao } from '@fierium/contratos';
import ePub from 'epubjs';
import {
  caixaDe,
  ErroLeitor,
  type Caixa,
  type ItemSumario,
  type MotorDeLeitura,
  type OpcoesMotor,
  type Selecao,
  type SessaoLeitura,
} from '../motor';
import { acharEm, dobrarTexto, recorte, termoDeBusca, textoDoDom, type Achado } from '../busca';
import { GLIFO_SELO } from '../selos';
import { estiloDoCorpo, regrasGerais } from './aparencia';
import { fontFacesDe } from './fontes';

// o epub.js não traz tipos completos; usamos só o que precisamos
/* eslint-disable @typescript-eslint/no-explicit-any */

/** "epubcfi(/6/4!/4/2,/1:0,/1:10)" → início e fim, cada um um CFI de ponto. */
export function dividirCfi(intervalo: string): { cfiInicio: string; cfiFim: string } | null {
  const m = /^epubcfi\((.*)\)$/.exec(intervalo);
  const partes = m?.[1]?.split(',');
  if (!partes || partes.length !== 3) return null;
  const [base, a, b] = partes as [string, string, string];
  return { cfiInicio: `epubcfi(${base}${a})`, cfiFim: `epubcfi(${base}${b})` };
}

/** O contrário: dois CFIs de ponto → o CFI de intervalo que o epub.js usa pra realçar. */
export function juntarCfi(cfiInicio: string, cfiFim: string): string | null {
  const ini = /^epubcfi\((.*)\)$/.exec(cfiInicio)?.[1];
  const fim = /^epubcfi\((.*)\)$/.exec(cfiFim)?.[1];
  if (ini === undefined || fim === undefined) return null;
  let n = 0;
  while (n < ini.length && n < fim.length && ini[n] === fim[n]) n++;
  const corte = ini.slice(0, n).lastIndexOf('/');
  if (corte < 0) return `epubcfi(,${ini},${fim})`;
  return `epubcfi(${ini.slice(0, corte)},${ini.slice(corte)},${fim.slice(corte)})`;
}

const TEMPO_LIMITE_MS = 30_000;

/** Onde um selo de exercício gruda no EPUB: o bloco de texto mais próximo do clique. */
const BLOCOS = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, dd, dt, td, th, figure, pre, div';

/** O selo (✓ ✗ ?) antes do parágrafo, desenhado dentro do capítulo (o iframe não vê o CSS da casca). */
const CSS_SELOS = `[data-fl-selo]::before{content:attr(data-fl-glifo);display:inline-block;width:1.35em;height:1.35em;line-height:1.35em;margin-right:.4em;border-radius:50%;text-align:center;font:700 .85em/1.35em system-ui,sans-serif;text-indent:0;color:#fff;background:#2e9e5b;vertical-align:.1em}
[data-fl-selo=errado]::before{background:#d0443e}
[data-fl-selo=revisar]::before{background:#d8a224}
html[data-fl-modo-selo] body{cursor:copy}`;

/** Tira do capítulo tudo o que executaria código do livro: <script>, atributos on* e endereços javascript:. */
export function tirarScripts(capitulo: Document): void {
  for (const el of [...capitulo.querySelectorAll('script')]) el.remove();
  for (const el of capitulo.querySelectorAll('*')) {
    for (const at of [...el.attributes]) {
      const nome = at.name.toLowerCase();
      if (nome.startsWith('on')) el.removeAttribute(at.name);
      else if ((nome === 'href' || nome === 'xlink:href' || nome === 'src') && /^\s*javascript:/i.test(at.value))
        el.removeAttribute(at.name);
    }
  }
}

export const motorEpub: MotorDeLeitura = {
  nome: 'epub',
  aceita: (f) => f.tipo === 'arquivo' && f.formato === 'epub',
  async montar(alvo: HTMLElement, op: OpcoesMotor): Promise<SessaoLeitura> {
    const fonte = op.fonte;
    if (fonte.tipo !== 'arquivo') throw new Error('motor de EPUB recebeu outro conteúdo');
    const doc = alvo.ownerDocument;
    const falhar = (detalhe: string): never => {
      const mensagem = `Não consegui abrir este EPUB (${detalhe}).`;
      op.eventos.erro('EPUB_ILEGIVEL', mensagem);
      throw new ErroLeitor('EPUB_ILEGIVEL', mensagem);
    };

    let dados: ArrayBuffer;
    try {
      const r = await fetch(fonte.url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      dados = await r.arrayBuffer();
    } catch (e) {
      return falhar(e instanceof Error ? e.message : 'arquivo inacessível');
    }

    // todo EPUB é um zip ("PK"); o epub.js não avisa quando recebe outra coisa, então conferimos antes
    const cab = new Uint8Array(dados, 0, Math.min(4, dados.byteLength));
    if (cab[0] !== 0x50 || cab[1] !== 0x4b) return falhar('não é um arquivo EPUB (zip)');

    const raiz = doc.createElement('div');
    raiz.className = 'fl-epub';
    raiz.style.cssText = 'position:relative;width:100%;height:100%;';
    const palco = doc.createElement('div');
    palco.style.cssText = 'width:100%;height:100%;';
    raiz.append(palco);
    const botao = (rotulo: string, texto: string, lado: 'left' | 'right') => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'fl-epub-nav';
      b.setAttribute('aria-label', rotulo);
      b.textContent = texto;
      b.style.cssText = `position:absolute;${lado}:8px;top:50%;transform:translateY(-50%);z-index:5;width:40px;height:56px;border:0;border-radius:12px;background:rgba(127,127,127,.28);color:inherit;font-size:22px;cursor:pointer;opacity:.7;`;
      return b;
    };
    const anterior = botao('Capítulo anterior', '‹', 'left');
    const proximo = botao('Próximo capítulo', '›', 'right');
    raiz.append(anterior, proximo);
    alvo.append(raiz);

    let book: any;
    let rendition: any;
    try {
      book = (ePub as any)(dados);
      // O WebKit (o app no Linux e no Mac) não roda NENHUM ouvinte de evento num iframe sem 'allow-scripts', nem os
      // nossos: sem isto, dentro do capítulo não há clique, seleção, botão direito nem teclado. Em troca, os scripts
      // do próprio livro são arrancados antes de o capítulo ser montado (e a CSP do app também não os deixa rodar).
      book.spine.hooks.content.register((capitulo: Document) => tirarScripts(capitulo));
      rendition = book.renderTo(palco, {
        flow: 'scrolled-doc',
        width: '100%',
        height: '100%',
        allowScriptedContent: true,
      });
    } catch (e) {
      raiz.remove();
      return falhar(e instanceof Error ? e.message : 'formato inválido');
    }

    let marcacoes: Marcacao[] = op.marcacoes;
    let cores: CorMarcacao[] = op.cores;
    let selecionada: string | null = null;
    let comSelecao = false;
    // marcador de página (tipo 'marcador') só lembra o lugar: não tem trecho pra realçar
    // selo de exercício também não: ele marca o parágrafo inteiro com o ✓ na frente (desenharSelos)
    const cfiDe = (m: Marcacao) =>
      m.ancora.tipo === 'epub' && m.tipo !== 'marcador' && m.tipo !== 'selo'
        ? juntarCfi(m.ancora.cfiInicio, m.ancora.cfiFim)
        : null;
    let ap: ConfigLeitura = { ...op.aparencia };
    const fontFaces = fontFacesDe(doc);
    const aplicar = () => {
      const corpo = estiloDoCorpo(ap);
      raiz.style.background = corpo.background!;
      rendition.themes.default(regrasGerais(ap));
      for (const [k, v] of Object.entries(corpo)) rendition.themes.override(k, v);
    };

    let ultimoCfi = '';
    let ultimoIndice = 0;
    let locaisProntas = false;
    const emitir = () => {
      if (!ultimoCfi) return;
      let f: number;
      if (locaisProntas) f = book.locations.percentageFromCfi(ultimoCfi) ?? 0;
      else {
        const n = book.spine?.length ?? 1;
        f = n > 1 ? ultimoIndice / (n - 1) : 0;
      }
      // com os pontos prontos, cada ponto (1600 caracteres) conta como uma página: não existe página no EPUB
      const total: number = locaisProntas ? (book.locations.length?.() ?? 0) : 0;
      const pagina =
        total > 0
          ? { atual: Math.min(total, (book.locations.locationFromCfi(ultimoCfi) ?? 0) + 1), total, aproximada: true }
          : undefined;
      op.eventos.posicao(ultimoCfi, Math.round(Math.min(1, Math.max(0, f)) * 1000) / 1000, pagina);
    };
    rendition.on('relocated', (loc: any) => {
      ultimoCfi = loc.start.cfi;
      ultimoIndice = loc.start.index ?? 0;
      emitir();
    });

    // o respiro embaixo do capítulo fica no contêiner que rola, não dentro do iframe (ver o RESPIRO em aparencia.ts)
    rendition.on('rendered', () => {
      const c = palco.querySelector<HTMLElement>('.epub-container');
      if (c) c.style.paddingBottom = '4rem';
    });

    const navegar = (dir: 1 | -1) => void (dir > 0 ? rendition.next() : rendition.prev());

    // O leitor mostra um capítulo por vez: no fim dele a rolagem acaba. Continuar girando a roda pra baixo no fim (ou
    // pra cima no começo) troca de capítulo; precisa insistir um pouco (BORDA px) pra um toque sem querer não pular.
    const BORDA = 300;
    let empurrado = 0;
    let ultimoEmpurrao = 0;
    let trocando = false;
    /** roda com o contêiner já na borda: true = consumiu (empurrou pra outro capítulo) */
    const rodaNaBorda = (caixa: HTMLElement, dy: number): boolean => {
      const noFim = caixa.scrollTop + caixa.clientHeight >= caixa.scrollHeight - 2;
      const noComeco = caixa.scrollTop <= 0;
      const dir: 1 | -1 | 0 = dy > 0 && noFim ? 1 : dy < 0 && noComeco ? -1 : 0;
      const agora = Date.now();
      if (!dir || Math.sign(empurrado) !== dir || agora - ultimoEmpurrao > 1200) empurrado = 0;
      if (!dir) return false;
      ultimoEmpurrao = agora;
      empurrado += dy;
      if (trocando || Math.abs(empurrado) < BORDA) return true;
      empurrado = 0;
      trocando = true;
      const fim = (): void => {
        trocando = false;
      };
      if (dir > 0) rendition.next().then(fim, fim);
      else
        rendition.prev().then(() => {
          // voltou: começa no fim do capítulo anterior, que é de onde a leitura vinha
          const c = palco.querySelector<HTMLElement>('.epub-container');
          if (c) c.scrollTop = c.scrollHeight;
          fim();
        }, fim);
      return true;
    };
    palco.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        const caixa = palco.querySelector<HTMLElement>('.epub-container');
        if (!caixa || e.ctrlKey) return;
        const escala = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? caixa.clientHeight : 1;
        if (rodaNaBorda(caixa, e.deltaY * escala)) e.preventDefault();
      },
      { passive: false },
    );
    anterior.addEventListener('click', () => navegar(-1));
    proximo.addEventListener('click', () => navegar(1));
    const tecla = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return; // Alt+← é o "voltar" da casca, não capítulo anterior
      if (e.key === 'ArrowRight' || e.key === 'PageDown') navegar(1);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') navegar(-1);
      else return;
      e.preventDefault();
    };
    doc.addEventListener('keydown', tecla);

    /** onde o intervalo está na tela (o iframe do capítulo desloca as coordenadas) */
    const retangulosNaTela = (contents: any, cfi: string): DOMRect[] => {
      const range: Range | null = contents.range(cfi);
      if (!range) return [];
      const quadro = (contents.document.defaultView as Window | null)?.frameElement?.getBoundingClientRect();
      const dx = quadro?.left ?? 0;
      const dy = quadro?.top ?? 0;
      return [...range.getClientRects()].map((r) => new DOMRect(r.left + dx, r.top + dy, r.width, r.height));
    };
    const marcaEm = (contents: any, x: number, y: number): { id: string; caixa: Caixa } | null => {
      for (let i = marcacoes.length - 1; i >= 0; i--) {
        const m = marcacoes[i]!;
        const cfi = cfiDe(m);
        if (!cfi) continue;
        try {
          const dentro = retangulosNaTela(contents, cfi).find(
            (r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom,
          );
          if (dentro) return { id: m.id, caixa: caixaDe(dentro) };
        } catch {
          // o trecho é de outro capítulo (não está neste documento): não é esta marcação
        }
      }
      return null;
    };

    rendition.on('selected', (cfiRange: string, contents: any) => {
      const partes = dividirCfi(cfiRange);
      const trecho = String(contents.range(cfiRange)?.toString() ?? '')
        .replace(/\s+/g, ' ')
        .trim();
      const r = retangulosNaTela(contents, cfiRange)[0];
      if (!partes || !trecho || !r) return;
      comSelecao = true;
      op.eventos.selecao({ ancora: { tipo: 'epub', ...partes }, trecho, caixa: caixaDe(r) });
    });

    rendition.hooks.content.register((contents: any) => {
      const d: Document = contents.document;
      const st = d.createElement('style');
      st.textContent = `${fontFaces ?? ''}\n${CSS_SELOS}`;
      d.head.append(st);
      queueMicrotask(() => desenharSelos());
      d.addEventListener('keydown', tecla);
      // A roda do mouse em cima do capítulo rola o contêiner de fora, por nossa conta. O WebKitGTK (o app no Linux)
      // manda a roda pro documento do iframe e não repassa pro contêiner quando ele não rola (o capítulo tem
      // overflow hidden, ver aparencia.ts): sem isto a leitura travava. Ctrl+roda fica com o navegador (zoom).
      d.addEventListener(
        'wheel',
        (e: WheelEvent) => {
          const caixa = palco.querySelector<HTMLElement>('.epub-container');
          if (!caixa || e.ctrlKey) return;
          const escala = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? caixa.clientHeight : 1;
          e.preventDefault();
          if (rodaNaBorda(caixa, e.deltaY * escala)) return;
          caixa.scrollBy({ left: e.deltaX * escala, top: e.deltaY * escala });
        },
        { passive: false },
      );
      d.addEventListener('selectionchange', () => {
        // a seleção sumiu (clicou fora): avisa pra fechar o balão
        if (comSelecao && d.getSelection()?.isCollapsed) {
          comSelecao = false;
          op.eventos.selecao(null);
        }
      });
      /** a seleção deste capítulo como o motor entrega (âncora + trecho + onde está na tela) */
      const selecaoDoCapitulo = (): Selecao | null => {
        const s = d.getSelection();
        if (!s || s.isCollapsed || !s.rangeCount) return null;
        const rg = s.getRangeAt(0);
        const partes = dividirCfi(String(contents.cfiFromRange(rg)));
        const trecho = rg.toString().replace(/\s+/g, ' ').trim();
        const quadro = (d.defaultView as Window | null)?.frameElement?.getBoundingClientRect();
        const r = rg.getClientRects()[0];
        if (!partes || !trecho || !r) return null;
        return {
          ancora: { tipo: 'epub', ...partes },
          trecho,
          caixa: caixaDe(new DOMRect(r.left + (quadro?.left ?? 0), r.top + (quadro?.top ?? 0), r.width, r.height)),
        };
      };
      // botão direito: o menu é da casca (o do navegador não abre, nem aqui dentro do iframe)
      d.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const quadro = (d.defaultView as Window | null)?.frameElement?.getBoundingClientRect();
        const x = e.clientX + (quadro?.left ?? 0);
        const y = e.clientY + (quadro?.top ?? 0);
        const sel = selecaoDoCapitulo();
        const marca = marcaEm(contents, x, y);
        const naSelecao =
          !!sel &&
          sel.caixa.x <= x &&
          x <= sel.caixa.x + sel.caixa.largura &&
          sel.caixa.y <= y &&
          y <= sel.caixa.y + sel.caixa.altura;
        op.eventos.menu?.({
          x,
          y,
          selecao: marca && !naSelecao ? null : sel,
          marcacaoId: marca && !naSelecao ? marca.id : null,
        });
      });
      // a tecla Menu / Shift+F10 e os atalhos da casca (Ctrl+Shift+N, Ctrl+Shift+C) valem aqui dentro também (o foco fica no iframe)
      d.addEventListener('keydown', (e) => {
        if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
          e.preventDefault();
          const sel = selecaoDoCapitulo();
          op.eventos.menu?.({
            x: sel ? sel.caixa.x + sel.caixa.largura / 2 : innerWidth / 2,
            y: sel ? sel.caixa.y + sel.caixa.altura : innerHeight / 3,
            selecao: sel,
            marcacaoId: null,
          });
        } else if (
          (e.ctrlKey && e.shiftKey && ['n', 'c'].includes(e.key.toLowerCase())) ||
          (e.ctrlKey && !e.shiftKey && ['f', 'g'].includes(e.key.toLowerCase())) ||
          (e.altKey && e.key === 'ArrowLeft') ||
          (!e.ctrlKey && !e.altKey && !e.metaKey && ['F2', 'F3', 'v', 'V'].includes(e.key))
        ) {
          e.preventDefault();
          doc.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: e.key,
              ctrlKey: e.ctrlKey,
              shiftKey: e.shiftKey,
              altKey: e.altKey,
              bubbles: true,
            }),
          );
        }
      });
      d.addEventListener('click', (e) => {
        if (d.getSelection()?.toString()) return;
        if ((e.target as Element | null)?.closest?.('a[href]')) return;
        const quadro = (d.defaultView as Window | null)?.frameElement?.getBoundingClientRect();
        const x = e.clientX + (quadro?.left ?? 0);
        const y = e.clientY + (quadro?.top ?? 0);
        const marca = marcaEm(contents, x, y);
        if (marca) {
          op.eventos.marcacaoClicada(marca.id, marca.caixa);
          return;
        }
        // o parágrafo clicado como âncora de selo (a casca só usa no modo exercícios)
        const bloco = (e.target as Element | null)?.closest?.(BLOCOS);
        let ancora: { tipo: 'epub'; cfiInicio: string; cfiFim: string } | null = null;
        try {
          const cfi = bloco && bloco !== d.body ? String(contents.cfiFromNode(bloco)) : '';
          if (cfi) ancora = { tipo: 'epub', cfiInicio: cfi, cfiFim: cfi };
        } catch {
          // nó que o epub.js não sabe endereçar: clique sem âncora (vira só toque)
        }
        const trecho = (bloco?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 90);
        op.eventos.toque({ x, y, ancora, trecho: trecho || 'Exercício' });
      });
    });

    // botão direito que cai no realce (o SVG fica no documento da casca, por cima do iframe): mesmo menu
    const aoMenuNaCasca = (e: MouseEvent) => {
      e.preventDefault();
      const contents = (rendition.getContents?.() ?? []) as any[];
      let marca: { id: string; caixa: Caixa } | null = null;
      for (const c of contents) marca ??= marcaEm(c, e.clientX, e.clientY);
      op.eventos.menu?.({ x: e.clientX, y: e.clientY, selecao: null, marcacaoId: marca?.id ?? null });
    };
    raiz.addEventListener('contextmenu', aoMenuNaCasca);

    aplicar();
    const cfiInicioDe = (id: string): string | undefined => {
      const m = marcacoes.find((x) => x.id === id);
      return m?.ancora.tipo === 'epub' ? m.ancora.cfiInicio : undefined;
    };
    const inicio =
      op.alvo && 'posicao' in op.alvo
        ? op.alvo.posicao || undefined
        : op.alvo && 'marcacaoId' in op.alvo
          ? cfiInicioDe(op.alvo.marcacaoId)
          : undefined;

    // realces: o epub.js guarda e reaplica a cada capítulo que abre
    let realces: string[] = [];
    let avisouRealce = false;
    const desenharRealces = () => {
      for (const cfi of realces) {
        try {
          rendition.annotations.remove(cfi, 'highlight');
        } catch {
          // já removido junto com o capítulo
        }
      }
      realces = [];
      for (const m of marcacoes) {
        const cfi = cfiDe(m);
        if (!cfi) continue;
        const cor = cores.find((c) => c.id === m.cor)?.cor ?? '#a99be6';
        try {
          rendition.annotations.highlight(
            cfi,
            { id: m.id },
            undefined,
            'fl-realce',
            selecionada === m.id
              ? { fill: cor, 'fill-opacity': '0.4', 'mix-blend-mode': 'normal', stroke: cor, 'stroke-width': '2' }
              : { fill: cor, 'fill-opacity': '0.38', 'mix-blend-mode': 'normal' },
          );
          realces.push(cfi);
        } catch (e) {
          if (!avisouRealce) {
            avisouRealce = true;
            op.eventos.erro('EPUB_MARCACAO', 'Não consegui pintar uma marcação neste EPUB.', String(e));
          }
        }
      }
    };
    // selos: um atributo no parágrafo (o ✓ é desenhado pelo CSS de dentro do capítulo); refeito a cada capítulo
    const desenharSelos = () => {
      for (const c of (rendition.getContents?.() ?? []) as any[]) {
        const d: Document | undefined = c.document;
        if (!d) continue;
        for (const el of [...d.querySelectorAll('[data-fl-selo]')]) {
          el.removeAttribute('data-fl-selo');
          el.removeAttribute('data-fl-glifo');
        }
        for (const m of marcacoes) {
          if (m.tipo !== 'selo' || m.ancora.tipo !== 'epub') continue;
          try {
            const rg: Range | null = c.range(m.ancora.cfiInicio);
            const no = rg?.startContainer;
            const el = (no?.nodeType === 1 ? (no as Element) : no?.parentElement)?.closest(BLOCOS);
            if (!el) continue;
            el.setAttribute('data-fl-selo', m.cor);
            el.setAttribute('data-fl-glifo', GLIFO_SELO[m.cor as keyof typeof GLIFO_SELO] ?? '✓');
          } catch {
            // o selo é de outro capítulo (não está neste documento)
          }
        }
      }
    };

    // busca (Ctrl+F): cada capítulo é carregado à parte (sem desenhar), procurado e descarregado
    const tituloDaSecao = (item: any, i: number): string => {
      const href = String(item?.href ?? '');
      let achou = '';
      const andar = (itens: any[]) => {
        for (const it of itens ?? []) {
          const alvo = String(it?.href ?? '').split('#')[0]!;
          if (!achou && alvo && (href.endsWith(alvo) || alvo.endsWith(href))) achou = String(it.label ?? '').trim();
          if (it?.subitems?.length) andar(it.subitems);
        }
      };
      andar(book.navigation?.toc ?? []);
      return achou || `Seção ${i + 1}`;
    };
    let realceAchado: string | null = null;

    const desfazer = () => {
      try {
        rendition.destroy();
        book.destroy();
      } catch {
        // já desmontado pelo epub.js
      }
      raiz.remove();
      doc.removeEventListener('keydown', tecla);
    };
    try {
      // um EPUB torto pode deixar o epub.js esperando pra sempre: depois do tempo limite vira erro, não tela parada
      const noTempo = <T>(p: Promise<T>): Promise<T> =>
        new Promise<T>((ok, falha) => {
          const t = setTimeout(() => falha(new Error('demorou demais pra abrir')), TEMPO_LIMITE_MS);
          p.then(
            (v) => (clearTimeout(t), ok(v)),
            (e: unknown) => (clearTimeout(t), falha(e instanceof Error ? e : new Error(String(e)))),
          );
        });
      await noTempo(book.opened); // rejeita quando o zip ou o OPF não abrem (o ready sozinho ficaria esperando)
      await noTempo(book.ready);
      try {
        await noTempo(rendition.display(inicio));
      } catch (e) {
        if (!inicio) throw e;
        // CFI que não vale mais (arquivo trocado): abre do começo em vez de falhar
        await noTempo(rendition.display());
      }
    } catch (e) {
      desfazer();
      return falhar(e instanceof Error ? e.message : 'sem conteúdo');
    }

    desenharRealces();

    // a porcentagem exata vem depois (gerar os pontos leva um tempo em livros grandes)
    let vivo = true;
    void Promise.resolve(book.locations.generate(1600))
      .then(() => {
        if (!vivo) return;
        locaisProntas = true;
        emitir();
      })
      .catch(() => {
        // sem os pontos fica a fração pela posição do capítulo; não é erro pra mostrar
      });

    return {
      async buscar(digitado, progresso, sinal) {
        const termo = termoDeBusca(digitado);
        const achados: Achado[] = [];
        if (!termo) return achados;
        const itens: any[] = book.spine?.spineItems ?? [];
        for (let i = 0; i < itens.length; i++) {
          if (!vivo || sinal?.aborted) break;
          const item = itens[i];
          try {
            await item.load(book.load.bind(book));
            const corpo: Node | undefined = item.document?.body ?? item.document?.documentElement;
            if (corpo) {
              const t = textoDoDom(corpo);
              const onde = tituloDaSecao(item, i);
              for (const [a, b] of acharEm(dobrarTexto(t.original), termo))
                achados.push({ chave: String(item.cfiFromRange(t.faixa(a, b))), onde, ...recorte(t.original, a, b) });
            }
          } catch {
            // capítulo que não abre (arquivo torto): a busca segue nos outros
          } finally {
            item.unload?.();
          }
          progresso?.([...achados], (i + 1) / itens.length);
        }
        return achados;
      },
      mostrarAchado(a) {
        if (realceAchado) {
          try {
            rendition.annotations.remove(realceAchado, 'highlight');
          } catch {
            // o capítulo do realce já foi desmontado
          }
          realceAchado = null;
        }
        if (!a) return;
        realceAchado = a.chave;
        void Promise.resolve(rendition.display(a.chave)).then(() => {
          if (realceAchado !== a.chave) return;
          try {
            rendition.annotations.highlight(a.chave, {}, undefined, 'fl-achado', {
              fill: '#ff8c00',
              'fill-opacity': '0.45',
              'mix-blend-mode': 'normal',
            });
          } catch {
            // CFI que o epub.js não acha mais: vai até lá sem acender
          }
        });
      },
      aplicarAparencia(a) {
        ap = { ...a };
        aplicar();
      },
      mostrarMarcacoes(novas, novasCores, sel) {
        marcacoes = novas;
        cores = novasCores;
        selecionada = sel ?? null;
        desenharRealces();
        desenharSelos();
      },
      irPara(a) {
        const alvoCfi = 'posicao' in a ? a.posicao : cfiInicioDe(a.marcacaoId);
        if (alvoCfi) void rendition.display(alvoCfi);
      },
      irParaFracao(f) {
        const x = Math.min(1, Math.max(0, f));
        if (locaisProntas) {
          const cfi: string | undefined = book.locations.cfiFromPercentage(x);
          if (cfi) {
            void rendition.display(cfi);
            return;
          }
        }
        // sem os pontos ainda: pula pro capítulo proporcional
        const n: number = book.spine?.length ?? 0;
        const item = n ? book.spine.get(Math.min(n - 1, Math.floor(x * n))) : null;
        if (item?.href) void rendition.display(item.href);
      },
      async sumario() {
        await book.loaded?.navigation;
        const saida: ItemSumario[] = [];
        const andar = (itens: any[], nivel: number) => {
          for (const it of itens ?? []) {
            if (it?.href)
              saida.push({
                titulo: String(it.label ?? '').trim() || it.href,
                alvo: it.href,
                nivel,
                secao: book.spine.get(it.href)?.index,
              });
            if (it?.subitems?.length && nivel < 3) andar(it.subitems, nivel + 1);
          }
        };
        andar(book.navigation?.toc ?? [], 0);
        return saida;
      },
      limparSelecao() {
        comSelecao = false;
        for (const c of rendition.getContents?.() ?? []) c.window?.getSelection()?.removeAllRanges();
      },
      desmontar() {
        vivo = false;
        desfazer();
      },
    };
  },
};
