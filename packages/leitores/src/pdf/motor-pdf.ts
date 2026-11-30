// Motor de PDF (pdf.js): rolagem vertical contínua. Todas as páginas têm o tamanho reservado, mas só as que estão
// perto da tela (±2) têm canvas; o arquivo é lido aos pedaços (Range), então PDFs de centenas de MB abrem rápido.
// Posição = "pagina:fracao" (ex.: "37:0.42"). Texto selecionável (camada de texto do pdf.js) e marcações (camada própria por cima, sem ser repintada pelo tema).
import type { ConfigLeitura, CorMarcacao, Marcacao } from '@fierium/contratos';
import * as pdfjs from 'pdfjs-dist';
import {
  PDFDataRangeTransport,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
  type PDFPageProxy,
  TextLayer,
  type RenderTask,
} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { acharEm, acharNoDom, dobrarTexto, recorte, termoDeBusca, type Achado } from '../busca';
import { caixaDe, type Caixa, type MotorDeLeitura, type OpcoesMotor, type Selecao, type SessaoLeitura } from '../motor';
import { GLIFO_SELO } from '../selos';
import { criarPintor, rgbParaHex, type Pintor } from '../pintor/pintor';
import { parametrosDaPagina } from '../pintor/temas';
import './pdf.css';
import { dentro, dividirPorPagina, enxugar, juntarPartes, type Parte, type Ret } from './marcas';
import { escalaBase, formatarPosicao, lerPosicao, limitarZoom, paginaEm, type PosicaoPdf } from './posicao';

const dentroTela = (r: DOMRect, e: MouseEvent) =>
  e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2;

const MARGEM = 2; // páginas desenhadas além das visíveis
const ESPACO = 12; // px entre páginas

interface Pagina {
  el: HTMLDivElement;
  w: number; // unidades do PDF (escala 1)
  h: number;
  canvas: HTMLCanvasElement | null;
  desenhadaEm: number; // escala*dpr do canvas atual
  tarefa: RenderTask | null;
  pedido: number; // contador pra ignorar desenhos antigos
  /** escala do desenho em andamento (0 = nenhum): não recomeça um desenho que já está saindo na mesma escala */
  desenhandoEm: number;
  conhecida: boolean; // dimensões reais já lidas
  /** pixels como o pdf.js desenhou, guardados enquanto um tema repinta o canvas (null = o canvas está cru) */
  crua: ImageData | null;
  /** camada de texto selecionável (transparente, por cima do canvas) */
  texto: HTMLDivElement | null;
  textoPedido: number;
  textoCamada: TextLayer | null;
  /** camada das marcações (retângulos coloridos) */
  marcas: HTMLDivElement | null;
  /** camada da busca (Ctrl+F): as ocorrências acesas nesta página */
  achados: HTMLDivElement | null;
}

/** Raio (px) em volta do centro de um selo que conta como clique nele. */
const RAIO_SELO = 16;

/** O fundo em volta das páginas: o papel um tom mais escuro. */
export function fundoAoRedor(papel: { r: number; g: number; b: number }, escuro: boolean): string {
  const f = escuro ? 0.7 : 0.88;
  return rgbParaHex({ r: papel.r * f, g: papel.g * f, b: papel.b * f });
}

export function classificarErro(e: unknown): { codigo: string; mensagem: string } {
  const nome = (e as { name?: string } | null)?.name;
  if (nome === 'PasswordException')
    return { codigo: 'PDF_PROTEGIDO', mensagem: 'Este PDF tem senha, e ainda não sei abrir PDF protegido.' };
  return { codigo: 'PDF_ILEGIVEL', mensagem: 'Não consegui ler este PDF: o arquivo está danificado ou não é um PDF.' };
}

let workerConfigurado = false;
function configurarWorker() {
  if (workerConfigurado) return;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  workerConfigurado = true;
}

/** O pdf.js só habilita Range automaticamente em URLs HTTP(S); `fierium://` precisa de um transporte explícito. */
class TransportePdf extends PDFDataRangeTransport {
  constructor(
    readonly url: string,
    tamanho: number,
    dadosIniciais: Uint8Array,
    private readonly falha: (e: unknown) => void,
  ) {
    super(tamanho, dadosIniciais);
  }

  override requestDataRange(inicio: number, fim: number) {
    void fetch(this.url, { headers: { Range: `bytes=${inicio}-${fim - 1}` } })
      .then(async (r) => {
        if (r.status !== 206) throw new Error(`resposta ${r.status} ao pedir bytes ${inicio}-${fim - 1}`);
        const intervalo = r.headers.get('Content-Range');
        if (!intervalo?.startsWith(`bytes ${inicio}-`))
          throw new Error(`intervalo inesperado: ${intervalo ?? 'ausente'}`);
        this.onDataRange(inicio, new Uint8Array(await r.arrayBuffer()));
      })
      .catch((e: unknown) => {
        this.falha(e);
        this.onDataRange(inicio, new Uint8Array());
      });
  }
}

export const motorPdf: MotorDeLeitura = {
  nome: 'pdf',
  aceita: (f) => f.tipo === 'arquivo' && f.formato === 'pdf',
  async montar(alvo: HTMLElement, op: OpcoesMotor): Promise<SessaoLeitura> {
    if (op.fonte.tipo !== 'arquivo') throw new Error('motor de PDF recebeu outro conteúdo');
    const fonte = op.fonte;
    const doc = alvo.ownerDocument;
    const rolagem = doc.createElement('div');
    rolagem.className = 'fl-pdf';
    rolagem.tabIndex = 0;
    const lista = doc.createElement('div');
    lista.className = 'fl-pdf-lista';
    rolagem.append(lista);
    alvo.append(rolagem);

    let desmontada = false;
    const sessaoVazia = (): SessaoLeitura => ({
      aplicarAparencia: () => undefined,
      mostrarMarcacoes: () => undefined,
      irPara: () => undefined,
      limparSelecao: () => undefined,
      desmontar() {
        rolagem.remove();
      },
    });

    configurarWorker();
    const controle: { transporte?: TransportePdf; tarefa?: PDFDocumentLoadingTask } = {};
    const tarefaCarga = (async () => {
      const resposta = await fetch(fonte.url, { headers: { Range: 'bytes=0-65535' } });
      if (resposta.status !== 206) throw new Error(`resposta ${resposta.status} ao pedir os bytes iniciais do PDF`);
      const contentRange = resposta.headers.get('Content-Range');
      if (!contentRange?.startsWith('bytes 0-'))
        throw new Error(`intervalo inicial inesperado: ${contentRange ?? 'ausente'}`);
      const dados = new Uint8Array(await resposta.arrayBuffer());
      controle.transporte = new TransportePdf(fonte.url, fonte.tamanho, dados, (e) => {
        op.eventos.erro('PDF_INTERVALO', 'Não consegui carregar uma parte deste PDF.', String(e));
      });
      controle.transporte.transportReady();
      // pedaços de 1 MiB (cada pedaço é uma ida ao protocolo fierium://) e sem baixar o arquivo inteiro no fundo:
      // o pdf.js só pede o que as páginas na tela precisam, então a página aparece sem disputar com o resto
      controle.tarefa = pdfjs.getDocument({
        range: controle.transporte,
        rangeChunkSize: 1 << 20,
        disableAutoFetch: true,
      });
      return controle.tarefa.promise;
    })();
    let documento: PDFDocumentProxy;
    let primeira: PDFPageProxy;
    try {
      documento = await tarefaCarga;
      primeira = await documento.getPage(1);
    } catch (e) {
      const { codigo, mensagem } = classificarErro(e);
      op.eventos.erro(codigo, mensagem, e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      controle.transporte?.abort();
      return sessaoVazia();
    }
    const n = documento.numPages;
    const v1 = primeira.getViewport({ scale: 1 });
    const paginas: Pagina[] = [];
    for (let i = 0; i < n; i++) {
      const el = doc.createElement('div');
      el.className = 'fl-pdf-pagina';
      el.dataset.pagina = String(i + 1);
      lista.append(el);
      paginas.push({
        el,
        w: v1.width,
        h: v1.height,
        canvas: null,
        desenhadaEm: 0,
        tarefa: null,
        pedido: 0,
        desenhandoEm: 0,
        conhecida: false,
        crua: null,
        texto: null,
        textoPedido: 0,
        textoCamada: null,
        marcas: null,
        achados: null,
      });
    }
    paginas[0]!.conhecida = true;
    const cache = new Map<number, PDFPageProxy>([[1, primeira]]);

    let zoom = 1;
    let aparencia: ConfigLeitura = op.aparencia;
    let pintor: Pintor = criarPintor(parametrosDaPagina(aparencia.pagina, aparencia.temasMeus));
    let chavePintor = '';
    let topos: number[] = [];
    let base = 1;
    const visiveis = new Set<number>();
    const dpr = () => Math.min(2, doc.defaultView?.devicePixelRatio || 1);
    const escala = () => base * zoom;

    function disposicao() {
      let y = ESPACO;
      let maior = 0;
      topos = paginas.map((p) => {
        const t = y;
        const altura = p.h * escala();
        p.el.style.top = `${t}px`;
        p.el.style.width = `${p.w * escala()}px`;
        p.el.style.height = `${altura}px`;
        p.el.style.setProperty('--scale-factor', String(escala()));
        maior = Math.max(maior, p.w * escala());
        y += altura + ESPACO;
        return t;
      });
      lista.style.height = `${y}px`;
      lista.style.width = `${maior + 2 * ESPACO}px`;
      // barra lateral (horizontal) só quando o zoom deixa a página mais larga que a tela; sem isso sobrava uma
      // barra que rolava uns pixels e não servia pra nada
      rolagem.dataset.largo = String(maior + 2 * ESPACO > rolagem.clientWidth + 1);
    }

    function posicaoAtual(): PosicaoPdf {
      if (!topos.length) return { pagina: 1, fracao: 0 };
      const i = paginaEm(topos, rolagem.scrollTop + 1);
      const altura = paginas[i]!.h * escala();
      return { pagina: i + 1, fracao: Math.min(1, Math.max(0, (rolagem.scrollTop - topos[i]!) / altura)) };
    }

    function rolarPara(p: PosicaoPdf) {
      const i = Math.min(n, Math.max(1, p.pagina)) - 1;
      rolagem.scrollTop = topos[i]! + p.fracao * paginas[i]!.h * escala();
    }

    /** Refaz o layout mantendo o ponto de leitura no mesmo lugar. */
    function redisporMantendo() {
      const p = posicaoAtual();
      disposicao();
      rolarPara(p);
    }

    async function pagina(i: number): Promise<PDFPageProxy> {
      let p = cache.get(i + 1);
      if (!p) {
        p = await documento.getPage(i + 1);
        cache.set(i + 1, p);
      }
      return p;
    }

    function liberar(i: number) {
      const p = paginas[i]!;
      p.pedido++;
      p.tarefa?.cancel();
      p.tarefa = null;
      p.desenhandoEm = 0;
      if (p.canvas) {
        p.canvas.width = 0; // devolve a memória do bitmap
        p.canvas.remove();
        p.canvas = null;
      }
      p.desenhadaEm = 0;
      p.crua = null;
      p.textoPedido++;
      p.textoCamada?.cancel();
      p.textoCamada = null;
      p.texto?.remove();
      p.texto = null;
      p.achados?.remove();
      p.achados = null;
      delete p.el.dataset.pronta;
      const pg = cache.get(i + 1);
      if (pg && i !== 0) {
        pg.cleanup();
        cache.delete(i + 1);
      }
    }

    /** Aplica o tema da página no canvas (repintando a partir dos pixels crus). */
    function pintar(p: Pagina) {
      const canvas = p.canvas;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      if (pintor.identidade) {
        if (p.crua) ctx.putImageData(p.crua, 0, 0);
        p.crua = null;
        return;
      }
      const t0 = performance.now();
      p.crua ??= ctx.getImageData(0, 0, canvas.width, canvas.height);
      const saida = ctx.createImageData(p.crua.width, p.crua.height);
      pintor.pintar(saida.data, p.crua.data);
      ctx.putImageData(saida, 0, 0);
      rolagem.dataset.pinturaMs = (performance.now() - t0).toFixed(1);
    }

    async function desenhar(i: number) {
      const p = paginas[i]!;
      const chave = escala() * dpr();
      if (p.canvas && p.desenhadaEm === chave) return;
      // já está desenhando nesta escala: deixa terminar (antes, cada rolagem cancelava e recomeçava a página)
      if (p.desenhandoEm === chave) return;
      const meu = ++p.pedido;
      p.tarefa?.cancel();
      p.desenhandoEm = chave;
      try {
        const pg = await pagina(i);
        if (desmontada || meu !== p.pedido) return;
        if (!p.conhecida) {
          const v = pg.getViewport({ scale: 1 });
          p.conhecida = true;
          if (Math.abs(v.width - p.w) > 0.5 || Math.abs(v.height - p.h) > 0.5) {
            p.w = v.width;
            p.h = v.height;
            redisporMantendo();
          }
        }
        const vp = pg.getViewport({ scale: escala() * dpr() });
        const canvas = doc.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        canvas.className = 'fl-pdf-canvas';
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        const tarefa = pg.render({ canvasContext: ctx, viewport: vp });
        p.tarefa = tarefa;
        await tarefa.promise;
        if (desmontada || meu !== p.pedido) return;
        p.canvas?.remove();
        p.canvas = canvas;
        p.crua = null; // canvas novo, cru
        pintar(p);
        p.desenhadaEm = chave;
        p.desenhandoEm = 0;
        p.tarefa = null;
        p.el.append(canvas);
        p.el.dataset.pronta = 'sim';
        void camadaDeTexto(i, pg);
      } catch (e) {
        if (meu === p.pedido) p.desenhandoEm = 0;
        if ((e as { name?: string } | null)?.name === 'RenderingCancelledException') return;
        if (meu === p.pedido) op.eventos.erro('PDF_PAGINA', `Não consegui desenhar a página ${i + 1} do PDF.`);
      }
    }

    /** A camada de texto transparente (pra selecionar): criada uma vez por página desenhada; acompanha o zoom por CSS. */
    async function camadaDeTexto(i: number, pg: PDFPageProxy) {
      const p = paginas[i]!;
      if (p.texto || !p.canvas) return;
      const meu = ++p.textoPedido;
      const div = doc.createElement('div');
      div.className = 'fl-pdf-texto';
      try {
        const camada = new TextLayer({
          textContentSource: pg.streamTextContent(),
          container: div,
          viewport: pg.getViewport({ scale: 1 }),
        });
        p.textoCamada = camada;
        await camada.render();
        if (desmontada || meu !== p.textoPedido) return;
        p.texto = div;
        p.el.append(div);
        p.el.dataset.texto = 'sim';
        acenderAchados(i);
      } catch (e) {
        if ((e as { name?: string } | null)?.name === 'AbortException') return;
        if (meu === p.textoPedido) op.eventos.erro('PDF_TEXTO', `Não consegui ler o texto da página ${i + 1} do PDF.`);
      }
    }

    // --- marcações: retângulos coloridos numa camada própria (em %, então acompanham o zoom sozinhos) ---
    let marcacoes: Marcacao[] = op.marcacoes;
    let cores: CorMarcacao[] = op.cores;
    let selecionada: string | null = null;
    const corDe = (id: string) => cores.find((c) => c.id === id)?.cor ?? '#a99be6';
    const partesDe = (m: Marcacao): Parte[] =>
      m.ancora.tipo === 'pdf' ? dividirPorPagina(m.ancora.pagina, m.ancora.retangulos as Ret[]) : [];

    function camadaDeMarcas(p: Pagina): HTMLDivElement {
      if (!p.marcas) {
        p.marcas = doc.createElement('div');
        p.marcas.className = 'fl-pdf-marcas';
        p.el.append(p.marcas);
      }
      return p.marcas;
    }

    function desenharMarcas() {
      for (const p of paginas) p.marcas?.replaceChildren();
      for (const m of marcacoes) {
        if (m.tipo === 'selo') {
          const ponto = partesDe(m)[0];
          const p = ponto && paginas[ponto.pagina - 1];
          if (!ponto || !p) continue;
          const b = doc.createElement('b');
          b.className = 'fl-pdf-selo';
          b.dataset.id = m.id;
          b.dataset.estado = m.cor;
          b.textContent = GLIFO_SELO[m.cor as keyof typeof GLIFO_SELO] ?? '✓';
          b.style.cssText = `left:${ponto.ret[0] * 100}%;top:${ponto.ret[1] * 100}%`;
          camadaDeMarcas(p).append(b);
          continue;
        }
        for (const { pagina: pg, ret } of partesDe(m)) {
          const p = paginas[pg - 1];
          if (!p) continue;
          camadaDeMarcas(p);
          const r = doc.createElement('i');
          r.className = 'fl-pdf-marca';
          r.dataset.id = m.id;
          r.dataset.nota = String(!!m.nota);
          r.dataset.selecionada = String(selecionada === m.id);
          r.style.cssText = `left:${ret[0] * 100}%;top:${ret[1] * 100}%;width:${ret[2] * 100}%;height:${ret[3] * 100}%;--cor-marca:${corDe(m.cor)}`;
          p.marcas!.append(r);
        }
      }
    }
    desenharMarcas();

    /** A marcação sob um ponto da tela, se houver (o clique é resolvido aqui porque a camada de texto fica por cima). */
    function marcaEm(cx: number, cy: number): { id: string; caixa: Caixa } | null {
      for (let i = marcacoes.length - 1; i >= 0; i--) {
        const m = marcacoes[i]!;
        for (const { pagina: pg, ret } of partesDe(m)) {
          const b = paginas[pg - 1]?.el.getBoundingClientRect();
          if (!b?.width) continue;
          if (m.tipo === 'selo') {
            const x = b.left + ret[0] * b.width;
            const y = b.top + ret[1] * b.height;
            if (Math.hypot(cx - x, cy - y) <= RAIO_SELO)
              return { id: m.id, caixa: caixaDe({ left: x - 12, top: y - 12, width: 24, height: 24 }) };
            continue;
          }
          if (dentro(ret, (cx - b.left) / b.width, (cy - b.top) / b.height))
            return {
              id: m.id,
              caixa: caixaDe({
                left: b.left + ret[0] * b.width,
                top: b.top + ret[1] * b.height,
                width: ret[2] * b.width,
                height: ret[3] * b.height,
              }),
            };
        }
      }
      return null;
    }

    /** Um ponto da tela como âncora de selo: a página sob ele e onde, em 0..1. */
    function pontoEm(x: number, y: number) {
      for (let i = 0; i < n; i++) {
        const b = paginas[i]!.el.getBoundingClientRect();
        if (!b.width || y < b.top || y > b.bottom || x < b.left || x > b.right) continue;
        const fx = Math.round(((x - b.left) / b.width) * 10_000) / 10_000;
        const fy = Math.round(((y - b.top) / b.height) * 10_000) / 10_000;
        return {
          x,
          y,
          ancora: {
            tipo: 'pdf' as const,
            pagina: i + 1,
            retangulos: [[fx, fy, 0, 0]] as [number, number, number, number][],
          },
          trecho: `Página ${rotuloDa(i + 1)}`,
        };
      }
      return { x, y, ancora: null, trecho: '' };
    }

    /** A seleção atual do navegador como âncora: um retângulo por linha, uma marcação só mesmo cruzando páginas. */
    function lerSelecao(): Selecao | null {
      const s = doc.getSelection();
      if (!s || s.isCollapsed || !s.rangeCount) return null;
      const rg = s.getRangeAt(0);
      if (!rolagem.contains(rg.commonAncestorContainer)) return null;
      const trecho = s.toString().replace(/\s+/g, ' ').trim();
      if (!trecho) return null;
      const brutos = [...rg.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
      const partes: Parte[] = [];
      let primeiro: DOMRect | null = null;
      paginas.forEach((p, i) => {
        if (!p.texto) return;
        const b = p.el.getBoundingClientRect();
        if (!b.width) return;
        const meus = brutos.filter((r) => {
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          return cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom;
        });
        if (!meus.length) return;
        primeiro ??= meus[0]!;
        const norm = meus.map((r): Ret => [
          (r.left - b.left) / b.width,
          (r.top - b.top) / b.height,
          r.width / b.width,
          r.height / b.height,
        ]);
        for (const ret of enxugar(norm)) partes.push({ pagina: i + 1, ret });
      });
      const ancora = juntarPartes(partes);
      if (!ancora || !primeiro) return null;
      return { ancora: { tipo: 'pdf', ...ancora }, trecho, caixa: caixaDe(primeiro) };
    }

    function atualizarJanela() {
      if (desmontada) return;
      const meio = paginaEm(topos, rolagem.scrollTop + rolagem.clientHeight / 2);
      let ini = meio;
      let fim = meio;
      if (visiveis.size) {
        ini = Math.min(...visiveis);
        fim = Math.max(...visiveis);
      }
      ini = Math.max(0, ini - MARGEM);
      fim = Math.min(n - 1, fim + MARGEM);
      for (let i = 0; i < n; i++) {
        if ((i < ini || i > fim) && (paginas[i]!.canvas || paginas[i]!.tarefa)) liberar(i);
      }
      const ordem: number[] = [];
      for (let i = ini; i <= fim; i++) ordem.push(i);
      ordem.sort((a, b) => Math.abs(a - meio) - Math.abs(b - meio));
      for (const i of ordem) void desenhar(i);
    }

    const observador =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            (entradas) => {
              for (const e of entradas) {
                const i = Number((e.target as HTMLElement).dataset.pagina) - 1;
                if (e.isIntersecting) visiveis.add(i);
                else visiveis.delete(i);
              }
              atualizarJanela();
            },
            { root: rolagem, rootMargin: '50px 0px' },
          );
    for (const p of paginas) observador?.observe(p.el);

    // posição → casca (com atraso)
    let temporizadorPosicao: ReturnType<typeof setTimeout> | undefined;
    // o número impresso de cada página ("xii", "A-3"), quando o PDF traz; só aparece se for diferente do da posição
    let rotulos: string[] | null = null;
    const rotuloDa = (pagina: number) => rotulos?.[pagina - 1] || String(pagina);
    const emitirPosicao = () => {
      const p = posicaoAtual();
      const fracao = (p.pagina - 1 + p.fracao) / n;
      const rotulo = rotulos?.[p.pagina - 1];
      op.eventos.posicao(formatarPosicao(p), Math.min(1, Math.max(0, fracao)), {
        atual: p.pagina,
        total: n,
        rotulo: rotulo && rotulo !== String(p.pagina) ? rotulo : undefined,
      });
    };
    void documento.getPageLabels().then(
      (r) => {
        if (desmontada || !r?.some((x, i) => x && x !== String(i + 1))) return;
        rotulos = r;
        emitirPosicao();
      },
      () => undefined, // numeração impressa estragada no PDF: fica a da posição
    );
    const avisarPosicao = () => {
      clearTimeout(temporizadorPosicao);
      temporizadorPosicao = setTimeout(emitirPosicao, 400);
    };
    const aoRolar = () => {
      if (!observador) atualizarJanela();
      avisarPosicao();
    };
    rolagem.addEventListener('scroll', aoRolar, { passive: true });

    // zoom: Ctrl + roda, Ctrl +/−/0
    let temporizadorZoom: ReturnType<typeof setTimeout> | undefined;
    function mudarZoom(novo: number) {
      const z = limitarZoom(novo);
      if (z === zoom) return;
      const p = posicaoAtual();
      zoom = z;
      disposicao();
      rolarPara(p);
      // enquanto muda, os canvas velhos esticam (CSS); redesenha nítido depois de parar
      clearTimeout(temporizadorZoom);
      temporizadorZoom = setTimeout(atualizarJanela, 250);
    }
    const aoRoda = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      mudarZoom(zoom * Math.exp(-e.deltaY * 0.002));
    };
    rolagem.addEventListener('wheel', aoRoda, { passive: false });
    const aoTeclar = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      if (e.key === '+' || e.key === '=') mudarZoom(zoom * 1.15);
      else if (e.key === '-' || e.key === '_') mudarZoom(zoom / 1.15);
      else if (e.key === '0') mudarZoom(1);
      else return;
      e.preventDefault();
    };
    doc.addEventListener('keydown', aoTeclar);

    // ponteiro: soltar depois de arrastar = seleção de texto; clique sem arrastar = marcação sob o ponto ou toque
    let inicio: { x: number; y: number } | null = null;
    let comSelecao = false;
    const aoApertar = (e: PointerEvent) => {
      if (e.button === 0) inicio = { x: e.clientX, y: e.clientY };
    };
    const aoSoltar = (e: PointerEvent) => {
      if (e.button !== 0) return; // o botão direito abre o menu (abaixo), não é clique nem seleção
      const ini = inicio;
      inicio = null;
      if (!ini) return;
      const clique = Math.hypot(e.clientX - ini.x, e.clientY - ini.y) < 6;
      // o navegador fecha a seleção depois do pointerup (duplo clique, arrastar): lê no tick seguinte
      setTimeout(() => {
        if (desmontada) return;
        const sel = lerSelecao();
        if (sel) {
          comSelecao = true;
          op.eventos.selecao(sel);
          return;
        }
        if (comSelecao) {
          comSelecao = false;
          op.eventos.selecao(null);
          return;
        }
        if (!clique) return;
        const marca = marcaEm(e.clientX, e.clientY);
        if (marca) op.eventos.marcacaoClicada(marca.id, marca.caixa);
        else op.eventos.toque(pontoEm(e.clientX, e.clientY));
      }, 0);
    };
    // botão direito: no lugar do menu do navegador, a casca desenha o dela (com a seleção, a marcação ou a página)
    const aoMenu = (e: MouseEvent) => {
      e.preventDefault();
      const sel = lerSelecao();
      const marca = marcaEm(e.clientX, e.clientY);
      const pagina = paginas.findIndex((p) => {
        const b = p.el.getBoundingClientRect();
        return e.clientY >= b.top && e.clientY <= b.bottom;
      });
      // o clique caiu em cima de uma marcação e a seleção está em outro lugar: vale a marcação
      const naSelecao =
        !!sel && [...(doc.getSelection()?.getRangeAt(0).getClientRects() ?? [])].some((r) => dentroTela(r, e));
      op.eventos.menu?.({
        x: e.clientX,
        y: e.clientY,
        selecao: marca && !naSelecao ? null : sel,
        marcacaoId: marca && !naSelecao ? marca.id : null,
        pagina: pagina >= 0 ? pagina + 1 : undefined,
      });
    };
    rolagem.addEventListener('contextmenu', aoMenu);
    rolagem.addEventListener('pointerdown', aoApertar);
    doc.addEventListener('pointerup', aoSoltar);

    // largura do alvo mudou: reajusta a escala base
    let larguraVista = 0;
    const redim =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            const l = rolagem.clientWidth;
            if (!l || l === larguraVista) return;
            larguraVista = l;
            base = escalaBase(l, paginas[0]!.w);
            redisporMantendo();
            atualizarJanela();
          });
    redim?.observe(rolagem);

    function aplicarTema(a: ConfigLeitura) {
      aparencia = a;
      const params = parametrosDaPagina(a.pagina, a.temasMeus);
      const chave = JSON.stringify(params);
      if (chave === chavePintor) return;
      chavePintor = chave;
      pintor = criarPintor(params);
      const papel = rgbParaHex(pintor.papel);
      rolagem.dataset.tema = a.pagina.tema;
      rolagem.style.background = fundoAoRedor(pintor.papel, pintor.escuro);
      for (const p of paginas) {
        p.el.style.background = papel;
        pintar(p);
      }
    }

    larguraVista = rolagem.clientWidth;
    base = escalaBase(larguraVista || alvo.clientWidth || 800, paginas[0]!.w);
    disposicao();
    // a barra vertical aparece depois da primeira disposição e come a largura sem disparar o ResizeObserver
    if (rolagem.clientWidth && rolagem.clientWidth !== larguraVista) {
      larguraVista = rolagem.clientWidth;
      base = escalaBase(larguraVista, paginas[0]!.w);
      disposicao();
    }
    aplicarTema(op.aparencia);
    const inicial = op.alvo && 'posicao' in op.alvo ? lerPosicao(op.alvo.posicao) : null;
    const irParaAlvo = (a: { posicao: string } | { marcacaoId: string }) => {
      let p: PosicaoPdf | null = null;
      if ('posicao' in a) p = lerPosicao(a.posicao);
      else {
        const m = marcacoes.find((x) => x.id === a.marcacaoId);
        const primeira = m ? partesDe(m)[0] : undefined;
        // chega um pouco acima da marcação pra ela não ficar colada no topo
        if (primeira) p = { pagina: primeira.pagina, fracao: Math.max(0, primeira.ret[1] - 0.06) };
        else if (m?.ancora.tipo === 'pdf') p = { pagina: m.ancora.pagina, fracao: 0 }; // marcador de página
      }
      if (p) {
        rolarPara(p);
        atualizarJanela();
        avisarPosicao();
      }
    };
    if (op.alvo && 'marcacaoId' in op.alvo) irParaAlvo(op.alvo);
    else if (inicial) rolarPara(inicial);
    atualizarJanela();
    emitirPosicao(); // a casca precisa saber a página já na abertura (marcador de página, menu), sem esperar rolar

    // --- busca (Ctrl+F): o texto de cada página vem do pdf.js (sem desenhar); a ocorrência é acesa na camada de texto ---
    const textos = new Map<number, string>();
    async function textoDaPagina(i: number): Promise<string> {
      const pronto = textos.get(i);
      if (pronto !== undefined) return pronto;
      const pg = await documento.getPage(i + 1);
      const tc = await pg.getTextContent();
      // o mesmo texto que a camada de texto desenha (um span por item, <br> no fim da linha)
      let t = '';
      for (const it of tc.items) if ('str' in it) t += it.str + (it.hasEOL ? ' ' : '');
      textos.set(i, t);
      return t;
    }
    let achado: { pagina: number; ordem: number; termo: string; rolar: boolean } | null = null;

    /** acende as ocorrências do termo numa página que já tem a camada de texto; a atual mais forte */
    function acenderAchados(i: number) {
      const p = paginas[i]!;
      p.achados?.replaceChildren();
      if (!achado || !p.texto) return;
      const b = p.el.getBoundingClientRect();
      if (!b.width) return;
      if (!p.achados) {
        p.achados = doc.createElement('div');
        p.achados.className = 'fl-pdf-achados';
        p.el.append(p.achados);
      }
      acharNoDom(p.texto, achado.termo).forEach((rg, k) => {
        const atual = achado!.pagina === i + 1 && achado!.ordem === k;
        for (const r of rg.getClientRects()) {
          if (r.width < 1) continue;
          const el = doc.createElement('i');
          el.className = 'fl-pdf-achado';
          el.dataset.atual = String(atual);
          el.style.cssText = `left:${((r.left - b.left) / b.width) * 100}%;top:${((r.top - b.top) / b.height) * 100}%;width:${(r.width / b.width) * 100}%;height:${(r.height / b.height) * 100}%`;
          p.achados!.append(el);
        }
        if (atual && achado!.rolar) {
          achado!.rolar = false;
          const r = rg.getBoundingClientRect();
          const caixa = rolagem.getBoundingClientRect();
          // a ocorrência a 1/3 da tela, mas sem subir além do topo da página dela (senão a "página atual" seria a de cima)
          const y = rolagem.scrollTop + r.top - caixa.top;
          rolagem.scrollTop = Math.max(topos[i]!, y - rolagem.clientHeight / 3);
        }
      });
    }

    /** o destino de um item do sumário do pdf.js → página (1..n) */
    async function paginaDoDestino(dest: unknown): Promise<number | undefined> {
      try {
        const d = typeof dest === 'string' ? await documento.getDestination(dest) : (dest as unknown[] | null);
        const ref = d?.[0];
        if (ref == null) return undefined;
        const i = typeof ref === 'number' ? ref : await documento.getPageIndex(ref as never);
        return i + 1;
      } catch {
        // destino quebrado no PDF: o item fica sem página (não aparece no sumário)
        return undefined;
      }
    }

    return {
      paginas: n,
      async buscar(digitado, progresso, sinal) {
        const termo = termoDeBusca(digitado);
        const achados: Achado[] = [];
        if (!termo) return achados;
        for (let i = 0; i < n; i++) {
          if (desmontada || sinal?.aborted) break;
          let original: string;
          try {
            original = await textoDaPagina(i);
          } catch {
            continue; // página que o pdf.js não lê (danificada): a busca segue nas outras
          }
          acharEm(dobrarTexto(original), termo).forEach(([a, b], k) =>
            achados.push({
              chave: `${i + 1}#${k}`,
              onde: `p. ${rotuloDa(i + 1)}`,
              pagina: i + 1,
              ...recorte(original, a, b),
            }),
          );
          if (i % 8 === 7 || i === n - 1) progresso?.([...achados], (i + 1) / n);
        }
        return achados;
      },
      mostrarAchado(a, digitado) {
        const anterior = achado;
        const [pg, k] = (a?.chave ?? '').split('#').map(Number);
        achado = a && pg && digitado ? { pagina: pg, ordem: k ?? 0, termo: termoDeBusca(digitado), rolar: true } : null;
        if (anterior) for (let i = 0; i < n; i++) if (paginas[i]!.achados) acenderAchados(i);
        if (!achado) return;
        const p = paginas[achado.pagina - 1];
        // já desenhada: acende e rola até a ocorrência; senão vai pra página e acende quando a camada de texto chegar
        if (p?.texto) {
          rolarPara({ pagina: achado.pagina, fracao: 0 });
          for (let i = 0; i < n; i++) if (paginas[i]!.texto) acenderAchados(i);
        } else rolarPara({ pagina: achado.pagina, fracao: 0 });
        atualizarJanela();
        avisarPosicao();
      },
      irParaFracao(f) {
        const x = Math.min(1, Math.max(0, f)) * n;
        const pagina = Math.min(n, Math.floor(x) + 1);
        rolarPara({ pagina, fracao: Math.min(0.999, x - (pagina - 1)) });
        atualizarJanela();
        avisarPosicao();
      },
      async sumario() {
        type No = { title: string; dest: unknown; items: No[] };
        const raiz = ((await documento.getOutline()) ?? []) as No[];
        const saida: { titulo: string; alvo: string; nivel: number; pagina?: number }[] = [];
        const andar = async (nos: No[], nivel: number) => {
          for (const no of nos) {
            const pagina = await paginaDoDestino(no.dest);
            if (pagina) saida.push({ titulo: no.title || `Página ${pagina}`, alvo: `${pagina}:0`, nivel, pagina });
            if (no.items?.length && nivel < 3) await andar(no.items, nivel + 1);
          }
        };
        await andar(raiz, 0);
        return saida;
      },
      aplicarAparencia: aplicarTema,
      mostrarMarcacoes(novas, novasCores, sel) {
        marcacoes = novas;
        cores = novasCores;
        selecionada = sel ?? null;
        desenharMarcas();
      },
      limparSelecao() {
        comSelecao = false;
        doc.getSelection()?.removeAllRanges();
      },
      irPara: irParaAlvo,
      desmontar() {
        desmontada = true;
        clearTimeout(temporizadorPosicao);
        clearTimeout(temporizadorZoom);
        observador?.disconnect();
        redim?.disconnect();
        doc.removeEventListener('keydown', aoTeclar);
        doc.removeEventListener('pointerup', aoSoltar);
        rolagem.removeEventListener('contextmenu', aoMenu);
        for (let i = 0; i < n; i++) liberar(i);
        rolagem.remove();
        void controle.tarefa?.destroy();
      },
    };
  },
};
