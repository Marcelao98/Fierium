// O leitor: um modo por cima de tudo. Abre como um portal a partir de onde a pessoa clicou; a interface some enquanto
// se lê (o véu) e volta ao mexer o mouse ou tocar. A casca (barra, véu, temas, painel, balão) é a mesma pra todos os
// formatos; o conteúdo é desenhado pelo motor certo (@fierium/leitores), montado num elemento e conversando por
// eventos. Trocar de formato = trocar de motor; a casca não muda.
import type { Ancora, ConfigLeitura, Marcacao, PaginaLeitura, TemaLeitura } from '@fierium/contratos';
import {
  contarSelos,
  escolherMotor,
  GLIFO_SELO,
  MOTORES,
  proximoEstado,
  selosPorCapitulo,
  TEMAS_PAGINA,
  type Achado,
  type Caixa,
  type ItemSumario,
  type PaginaAtual,
  type PedidoMenu,
  type PontoToque,
  type SessaoLeitura,
  type Selecao,
} from '@fierium/leitores';
import { Icone } from '@fierium/ui';
import type { CSSProperties } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BuscaLivro } from './BuscaLivro';
import { citacao, formatoLembrado } from '../../compartilhado/citacao';
import { useCores } from '../../compartilhado/Marcacoes';
import { useConfig, useConfigApp, useFatia, useServicos } from '../../nucleo/contexto';
import { fecharLeitura, type Leitura } from '../../nucleo/navegacao';
import { Balao } from './Balao';
import { MenuContexto } from './MenuContexto';
import { MenuRapido, type ItemRapido } from './MenuRapido';
import { Regua, rotuloDaPosicao } from './Regua';
import { PainelNotas } from './PainelNotas';
import { itensDoMenu, type CasoMenu } from './menuItens';
import { PainelPagina } from './PainelPagina';
import type { Leitor as EstadoLeitor } from './estado';
import './leitor.css';

const TEMAS: [TemaLeitura, string, string, string][] = [
  ['pergaminho', 'Pergaminho', '#f1e6c9', '#2b2216'],
  ['papel', 'Papel', '#f7f3ea', '#1f1b16'],
  ['sepia', 'Sépia', '#efe1c6', '#3b2b1a'],
  ['noite', 'Noite', '#12101f', '#ddd6c8'],
  ['tinta', 'Tinta', '#e9e9e4', '#111'],
];
const FONTES: [ConfigLeitura['fonte'], string, string][] = [
  ['cormorant', 'Cormorant', 'var(--fonte-titulo)'],
  ['literata', 'Literata', 'var(--fonte-leitura)'],
  ['inter', 'Inter', 'var(--fonte-ui)'],
];

type EstadoBalao = { caixa: Caixa; nova: Selecao | null; marcacaoId: string | null; focar?: boolean };

export function Leitor({ leitor, leitura }: { leitor: EstadoLeitor; leitura: Leitura }) {
  const { obra, fonte, marcacoes, selecionada, fracao } = useFatia(leitor.store, (s) => s);
  const cfg = useConfig()?.leitura;
  const config = useConfigApp();
  const servicos = useServicos();
  const cores = useCores();
  const [veu, setVeu] = useState(false);
  const [painel, setPainel] = useState<'aparencia' | 'notas' | null>(null);
  const [balao, setBalao] = useState<EstadoBalao | null>(null);
  const [menu, setMenu] = useState<PedidoMenu | null>(null);
  const [rapido, setRapido] = useState(false);
  /** o que o motor montado oferece pra navegar (chega depois de montar) */
  const [nav, setNav] = useState<{ paginas?: number | undefined; pular: boolean; sumario: boolean; buscar: boolean }>({
    pular: false,
    sumario: false,
    buscar: false,
  });
  /** Ctrl+F aberto (com o texto que já vem escrito) */
  const [busca, setBusca] = useState<{ inicial?: string | undefined } | null>(null);
  /** modo exercícios: clicar põe ✓ e troca ✓ → ✗ → ? → tira */
  const [modoSelo, setModoSelo] = useState(false);
  const modoSeloRef = useRef(false);
  modoSeloRef.current = modoSelo;
  /** a página em que se está (PDF: de verdade; EPUB: aproximada) */
  const [pagina, setPagina] = useState<PaginaAtual | null>(null);
  /** de onde se pulou (busca, sumário, régua, ir para): o "voltar" leva de volta */
  const [voltas, setVoltas] = useState<{ posicao: string; rotulo: string }[]>([]);
  const voltasRef = useRef(voltas);
  voltasRef.current = voltas;
  const ultimaVolta = useRef(0);
  const [capitulos, setCapitulos] = useState<ItemSumario[]>([]);
  const selecaoAtual = useRef<Selecao | null>(null);
  const [previa, setPrevia] = useState<PaginaLeitura | null>(null);
  const palco = useRef<HTMLDivElement>(null);
  const sessao = useRef<SessaoLeitura | null>(null);
  const tempoVeu = useRef(0);
  const posicaoAtual = useRef('');
  // o motor guarda o callback do menu desde a montagem: a escolha do botão direito vai por ref
  const direitoAbreRapido = useRef(true);
  direitoAbreRapido.current = (cfg?.botaoDireito ?? 'rapido') === 'rapido';

  // enquanto o livro está aberto, a página de trás (a biblioteca) não rola: no WebKitGTK a barra dela é desenhada
  // por cima de tudo, bem em cima da barra do PDF, e rolar nela só mexia na biblioteca escondida
  useEffect(() => {
    const raiz = document.documentElement;
    const antes = [raiz.style.overflow, document.body.style.overflow];
    raiz.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      raiz.style.overflow = antes[0]!;
      document.body.style.overflow = antes[1]!;
    };
  }, []);

  // abrir a obra (e fechar ao sair: registra o tempo lido, grava a posição)
  useEffect(() => {
    void leitor.abrir(leitura.obraId, leitura.edicaoId).catch(() => fecharLeitura());
    const t = setInterval(() => leitor.tique(), 1000);
    const sumiu = () => void (document.hidden && leitor.guardar());
    document.addEventListener('visibilitychange', sumiu);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', sumiu);
      void leitor.fechar().catch(() => undefined);
    };
  }, [leitor, leitura.obraId, leitura.edicaoId]);

  // montar o motor quando a fonte chega
  useEffect(() => {
    const el = palco.current;
    if (!el || !fonte || !cfg) return;
    let vivo = true;
    let motorNome = '';
    try {
      const motor = escolherMotor(MOTORES, fonte);
      motorNome = motor.nome;
      const salvo = obra?.edicoes.find((e) => e.id === leitura.edicaoId)?.progresso?.posicao;
      void motor
        .montar(el, {
          fonte,
          alvo: leitura.marcacaoId ? { marcacaoId: leitura.marcacaoId } : salvo ? { posicao: salvo } : undefined,
          aparencia: cfg,
          marcacoes: leitor.store.getState().marcacoes,
          cores,
          eventos: {
            posicao: (p, f, pg) => {
              posicaoAtual.current = p;
              leitor.posicaoMudou(p, f);
              setPagina(pg ?? null);
            },
            selecao: (s) => {
              selecaoAtual.current = s;
              leitor.selecionar(null);
              setMenu(null);
              setBalao(s ? { caixa: s.caixa, nova: s, marcacaoId: null } : null);
            },
            marcacaoClicada: (id, caixa) => {
              const m = leitor.store.getState().marcacoes.find((x) => x.id === id);
              if (m?.tipo === 'selo') {
                // fora do modo exercícios o selo não atrapalha a leitura: o clique vale como toque
                if (modoSeloRef.current) ciclarSelo(m);
                else setVeu((v) => !v);
                return;
              }
              leitor.selecionar(id);
              setMenu(null);
              setBalao({ caixa, nova: null, marcacaoId: id });
            },
            menu: (p) => {
              selecaoAtual.current = p.selecao;
              setBalao(null);
              // fora de uma seleção ou marcação, o botão direito abre o menu rápido (dá pra mudar no próprio menu)
              if (!p.selecao && !p.marcacaoId && direitoAbreRapido.current) {
                setMenu(null);
                setRapido((r) => !r);
                return;
              }
              if (p.marcacaoId) leitor.selecionar(p.marcacaoId);
              setMenu(p);
            },
            toque: (ponto) => {
              if (modoSeloRef.current) {
                if (ponto?.ancora) carimbar(ponto);
                return;
              }
              setBalao(null);
              setMenu(null);
              leitor.selecionar(null);
              setVeu((v) => !v);
            },
            erro: (codigo, mensagem, detalhe) => {
              servicos.log.registrar('erro', 'leitor', `${codigo}: ${mensagem}`, detalhe ? { detalhe } : undefined);
              servicos.avisar(`${mensagem} (${codigo})`, 'erro');
            },
          },
        })
        .then(
          (s) => {
            if (vivo) {
              sessao.current = s;
              setNav({ paginas: s.paginas, pular: !!s.irParaFracao, sumario: !!s.sumario, buscar: !!s.buscar });
            } else s.desmontar();
            if (leitura.marcacaoId) leitor.selecionar(leitura.marcacaoId);
          },
          (e: unknown) =>
            servicos.log.registrar('erro', 'leitor', `motor ${motorNome} não montou`, { erro: String(e) }),
        );
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      servicos.avisar(m, 'erro');
      servicos.log.registrar('erro', 'leitor', m);
    }
    return () => {
      vivo = false;
      sessao.current?.desmontar();
      sessao.current = null;
    };
    // remonta só quando a fonte muda (aparência e marcações vão pela sessão, abaixo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fonte]);

  useEffect(() => {
    if (cfg) sessao.current?.aplicarAparencia(previa ? { ...cfg, pagina: previa } : cfg);
  }, [cfg, previa]);
  useEffect(() => {
    sessao.current?.mostrarMarcacoes(marcacoes, cores, selecionada);
  }, [marcacoes, cores, selecionada]);

  // o véu: a interface some 2,5 s depois do último movimento (nunca com painel ou balão aberto)
  const acordar = () => {
    leitor.mexeu();
    setVeu(false);
    clearTimeout(tempoVeu.current);
    tempoVeu.current = window.setTimeout(() => setVeu(true), 2500);
  };
  useEffect(() => {
    acordar();
    const tecla = (e: KeyboardEvent) => {
      leitor.mexeu();
      const digitando = (e.target as Element | null)?.closest?.('input, textarea, [contenteditable="true"]');
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        abrirBusca();
        return;
      }
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        voltar();
        return;
      }
      if (!digitando && !e.ctrlKey && !e.altKey && !e.metaKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        setModoSelo((m) => !m);
        return;
      }
      if (e.key === 'F2' || (e.ctrlKey && e.key.toLowerCase() === 'g')) {
        e.preventDefault();
        setMenu(null);
        setBalao(null);
        setRapido(true);
        return;
      }
      if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
        e.preventDefault();
        const s = selecaoAtual.current;
        const r = palco.current?.getBoundingClientRect();
        abrirMenu({
          x: s ? s.caixa.x + s.caixa.largura / 2 : (r?.left ?? 0) + (r?.width ?? innerWidth) / 2,
          y: s ? s.caixa.y + s.caixa.altura : (r?.top ?? 0) + (r?.height ?? innerHeight) / 3,
          selecao: s,
          marcacaoId: s ? null : leitor.store.getState().selecionada,
        });
        return;
      }
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setPainel((p) => (p === 'notas' ? null : 'notas'));
        return;
      }
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'c' && selecaoAtual.current) {
        e.preventDefault();
        copiarCitacao(selecaoAtual.current);
        return;
      }
      if (e.key !== 'Escape') return;
      if (menu) setMenu(null);
      else if (modoSeloRef.current) setModoSelo(false);
      else if (balao) setBalao(null);
      else if (painel) setPainel(null);
      else fecharLeitura();
    };
    addEventListener('keydown', tecla);
    return () => {
      removeEventListener('keydown', tecla);
      clearTimeout(tempoVeu.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- acordar só usa refs e o leitor
  }, [painel, balao, menu, leitor]);

  const formato: 'pdf' | 'epub' | 'texto' =
    fonte?.tipo === 'arquivo' ? (fonte.formato === 'pdf' ? 'pdf' : 'epub') : 'texto';

  function abrirMenu(p: PedidoMenu) {
    setBalao(null);
    setMenu(p);
  }
  const copiar = async (texto: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      servicos.avisar(msg);
    } catch {
      servicos.avisar('Não consegui copiar: o sistema não deixou acessar a área de transferência.', 'erro');
    }
  };
  function copiarCitacao(t: { trecho: string; ancora: Ancora }) {
    void copiar(citacao(t, obra ?? undefined, formatoLembrado()), 'Citação copiada.');
  }
  const corPadrao = cores.find((c) => c.id !== 'citacao')?.id ?? cores[0]?.id ?? '';
  const corCitacao = cores.find((c) => c.id === 'citacao')?.id ?? corPadrao;
  /** marca o trecho selecionado; devolve a marcação (o chamador decide o que abrir depois) */
  const marcarSelecao = (s: Selecao, cor: string) => {
    sessao.current?.limparSelecao();
    selecaoAtual.current = null;
    return leitor.marcar(s.ancora, s.trecho, cor).catch(() => null);
  };

  // --- selos de exercício (✓ ✗ ?) ---
  function ciclarSelo(m: Marcacao) {
    const prox = proximoEstado(m.cor);
    void (prox ? leitor.mudarMarcacao(m.id, { cor: prox }) : leitor.apagarMarcacao(m.id)).catch(() => undefined);
  }
  /** clique no modo exercícios: põe um ✓ ali (ou, no mesmo parágrafo de um selo, troca o estado dele) */
  function carimbar(p: PontoToque) {
    const chave = JSON.stringify(p.ancora);
    const igual = leitor.store
      .getState()
      .marcacoes.find((m) => m.tipo === 'selo' && JSON.stringify(m.ancora) === chave);
    if (igual) ciclarSelo(igual);
    else void leitor.marcar(p.ancora!, p.trecho || 'Exercício', 'certo', 'selo').catch(() => undefined);
  }

  // --- voltar: guarda onde se estava antes de pular (saltos seguidos em menos de 2 s contam como um só) ---
  function lembrar() {
    const p = posicaoAtual.current;
    const agora = Date.now();
    const seguido = agora - ultimaVolta.current < 2000;
    ultimaVolta.current = agora;
    if (!p || seguido) return;
    // a fonte vem do store (o atalho de teclado guarda a função de uma renderização antiga)
    const f = leitor.store.getState().fonte;
    const pg = f?.tipo === 'arquivo' && f.formato === 'pdf' ? Number(p.split(':')[0]) : 0;
    const rotulo = pg ? `p. ${pg}` : `${Math.round(leitor.store.getState().fracao * 100)}%`;
    setVoltas((v) => (v.at(-1)?.posicao === p ? v : [...v.slice(-19), { posicao: p, rotulo }]));
  }
  function voltar() {
    const v = voltasRef.current;
    const u = v.at(-1);
    if (!u) return;
    ultimaVolta.current = 0;
    sessao.current?.irPara({ posicao: u.posicao });
    setVoltas(v.slice(0, -1));
  }

  // --- busca (Ctrl+F) ---
  function abrirBusca(inicial?: string) {
    if (!sessao.current?.buscar) return;
    setMenu(null);
    setBalao(null);
    setRapido(false);
    lembrar();
    setBusca({ inicial: inicial ?? (selecaoAtual.current?.trecho.slice(0, 80) || undefined) });
  }
  const buscarNoLivro = useCallback(
    (t: string, progresso: (a: Achado[], f: number) => void, sinal: AbortSignal) =>
      sessao.current?.buscar?.(t, progresso, sinal) ?? Promise.resolve([]),
    [],
  );
  const mostrarAchado = useCallback((a: Achado | null, t: string) => sessao.current?.mostrarAchado?.(a, t), []);

  // o sumário (pra contar os selos por capítulo), carregado quando o painel de notas abre
  useEffect(() => {
    if (painel !== 'notas' || !nav.sumario || capitulos.length) return;
    sessao.current?.sumario?.().then(setCapitulos, () => undefined);
  }, [painel, nav.sumario, capitulos.length]);

  /** Marcador de página: lembra o lugar (sem trecho). Clicar de novo no mesmo lugar tira. */
  const marcarPagina = (pagina?: number) => {
    const fmt = fonte?.tipo === 'arquivo' ? fonte.formato : 'texto';
    const ancora: Ancora | null =
      fmt === 'pdf' && pagina ? { tipo: 'pdf', pagina, retangulos: [] } : ancoraDaPosicao(fmt, posicaoAtual.current);
    if (!ancora) return;
    const igual = marcacoes.find((m) => m.tipo === 'marcador' && JSON.stringify(m.ancora) === JSON.stringify(ancora));
    if (igual) {
      void leitor.apagarMarcacao(igual.id).catch(() => undefined);
      return;
    }
    const rotulo = ancora.tipo === 'pdf' ? `Página ${ancora.pagina}` : `Marcador (${Math.round(fracao * 100)}%)`;
    void leitor.marcar(ancora, rotulo, cores[0]?.id ?? '', 'marcador').catch(() => undefined);
  };

  const notas = useMemo(() => marcacoes.filter((m) => m.tipo !== 'selo'), [marcacoes]);
  const conta = useMemo(() => contarSelos(marcacoes), [marcacoes]);
  const porCapitulo = useMemo(
    () => (conta.total && capitulos.length ? selosPorCapitulo(marcacoes, capitulos) : []),
    [marcacoes, capitulos, conta.total],
  );

  if (!cfg) return null;
  const mudar = (m: Partial<ConfigLeitura>) => void config.mudar((c) => ({ ...c, leitura: { ...c.leitura, ...m } }));
  const edicao = obra?.edicoes.find((e) => e.id === leitura.edicaoId);
  const marcada: Marcacao | null = balao?.marcacaoId
    ? (marcacoes.find((m) => m.id === balao.marcacaoId) ?? null)
    : null;

  const marcadaNoMenu = menu?.marcacaoId ? (marcacoes.find((m) => m.id === menu.marcacaoId) ?? null) : null;
  const casoDoMenu: CasoMenu = menu?.selecao
    ? 'selecao'
    : marcadaNoMenu?.tipo === 'selo'
      ? 'selo'
      : marcadaNoMenu
        ? 'marcacao'
        : 'pagina';
  const paginaDoMenu = menu?.pagina ?? (formato === 'pdf' ? Number(posicaoAtual.current.split(':')[0]) : 0);
  const paginaMarcada = marcacoes.some(
    (m) =>
      m.tipo === 'marcador' &&
      (formato === 'pdf'
        ? m.ancora.tipo === 'pdf' && m.ancora.pagina === paginaDoMenu
        : JSON.stringify(m.ancora) === JSON.stringify(ancoraDaPosicao(formato, posicaoAtual.current))),
  );

  /** os itens do menu rápido: ◀▶ ajusta ali mesmo (como no KOFstation), Enter abre o que é tela */
  function itensRapidos(): ItemRapido[] {
    const c = cfg!;
    const ciclar = <T,>(lista: readonly T[], i: number, d: number) => lista[(i + d + lista.length) % lista.length]!;
    const s = sessao.current;
    const passo = nav.paginas ? 10 / nav.paginas : 0.05;
    const iTema = Math.max(
      0,
      TEMAS_PAGINA.findIndex((t) => t.id === c.pagina.tema),
    );
    const iCor = Math.max(
      0,
      TEMAS.findIndex(([v]) => v === c.tema),
    );
    const iFonte = Math.max(
      0,
      FONTES.findIndex(([v]) => v === c.fonte),
    );
    const ultima = voltas.at(-1);
    const l: (ItemRapido | false)[] = [
      { s: '☾', t: 'Continuar lendo', f: () => setRapido(false) },
      !!ultima && { s: '↩', t: `Voltar para ${ultima.rotulo}`, f: () => (setRapido(false), voltar()) },
      nav.buscar && { s: '⌕', t: 'Buscar no livro', f: () => abrirBusca() },
      {
        s: '✓',
        t: modoSelo ? 'Sair do modo exercícios' : 'Modo exercícios',
        v: () => `✓ ${conta.certo}  ✗ ${conta.errado}  ? ${conta.revisar}`,
        f: () => (setRapido(false), setModoSelo((m) => !m)),
      },
      nav.pular && {
        s: '⇅',
        t: nav.paginas ? 'Pular 10 páginas' : 'Pular 5%',
        v: () => rotuloDaPosicao(fracao, nav.paginas),
        aj: (d) => s?.irParaFracao?.(fracao + d * passo),
      },
      {
        s: '✦',
        t: paginaMarcada ? 'Tirar o marcador daqui' : 'Marcar esta página',
        f: () => (setRapido(false), marcarPagina()),
      },
      { s: '✎', t: `Notas deste livro (${notas.length})`, f: () => (setRapido(false), setPainel('notas')) },
      formato !== 'texto' && {
        s: '◐',
        t: 'Tema da página',
        v: () => TEMAS_PAGINA[iTema]?.nome ?? c.pagina.tema,
        aj: (d) => {
          const novo = ciclar(TEMAS_PAGINA, iTema, d);
          mudar({ pagina: { ...c.pagina, tema: novo.id, papel: undefined, tinta: undefined } });
        },
      },
      {
        s: '☀',
        t: 'Cor da interface',
        v: () => TEMAS[iCor]![1],
        aj: (d) => mudar({ tema: ciclar(TEMAS, iCor, d)[0] }),
      },
      formato !== 'pdf' && {
        s: 'Aa',
        t: 'Fonte',
        v: () => FONTES[iFonte]![1],
        aj: (d) => mudar({ fonte: ciclar(FONTES, iFonte, d)[0] }),
      },
      formato !== 'pdf' && {
        s: '±',
        t: 'Tamanho do texto',
        v: () => String(c.tamanho),
        aj: (d) => mudar({ tamanho: Math.min(32, Math.max(14, c.tamanho + d)) }),
      },
      {
        s: '◩',
        t: 'Botão direito abre',
        v: () => ((c.botaoDireito ?? 'rapido') === 'rapido' ? 'Menu rápido' : 'Menu de marcação'),
        aj: () => mudar({ botaoDireito: (c.botaoDireito ?? 'rapido') === 'rapido' ? 'marcacao' : 'rapido' }),
      },
      { s: '⚙', t: 'Aparência completa…', f: () => (setRapido(false), setPainel('aparencia')) },
      { s: '←', t: 'Voltar à biblioteca', f: () => fecharLeitura() },
    ];
    return l.filter((x): x is ItemRapido => !!x);
  }

  return (
    <div
      className="leitor"
      role="dialog"
      aria-label={obra ? `Lendo ${obra.titulo}` : 'Abrindo'}
      data-tema={cfg.tema}
      data-veu={veu && !painel && !balao && !menu && !rapido && !busca}
      data-modo-selo={modoSelo}
      style={
        {
          '--origem-x': `${leitura.origem.x}px`,
          '--origem-y': `${leitura.origem.y}px`,
          // 'fraunces' (config antiga) cai na Cormorant, que tomou o lugar dela nos títulos
          '--l-fonte': FONTES.find((f) => f[0] === cfg.fonte)?.[2] ?? 'var(--fonte-titulo)',
        } as CSSProperties
      }
      onPointerMove={acordar}
      // o menu do navegador nunca aparece aqui; PDF e EPUB pedem o nosso pelo motor, o texto corrido pela casca
      onContextMenu={(e) => {
        e.preventDefault();
        if (formato !== 'texto' || !palco.current?.contains(e.target as Node)) return;
        if (!selecaoAtual.current && direitoAbreRapido.current) setRapido((r) => !r);
        else abrirMenu({ x: e.clientX, y: e.clientY, selecao: selecaoAtual.current, marcacaoId: null });
      }}
    >
      <header className="leitor-barra">
        <button className="f-botao" data-tamanho="p" onClick={() => fecharLeitura()} aria-label="Voltar">
          <Icone nome="voltar" tamanho={16} /> Voltar
        </button>
        <span className="leitor-titulo">
          {obra ? `${obra.titulo} · ${Math.round(fracao * 100)}%` : 'Abrindo…'}
          {edicao ? ` · ${edicao.formato.toUpperCase()}` : ''}
        </span>
        <button className="f-botao" data-tamanho="p" aria-label="Marcador de página" onClick={() => marcarPagina()}>
          <Icone nome="marcador" tamanho={16} /> Marcar página
        </button>
        <button
          className="f-botao"
          data-tamanho="p"
          aria-pressed={painel === 'notas'}
          aria-label="Marcações deste livro"
          title="Notas deste livro (Ctrl+Shift+N)"
          onClick={() => setPainel(painel === 'notas' ? null : 'notas')}
        >
          <Icone nome="marcador" tamanho={16} /> {notas.length}
        </button>
        <button
          className="f-botao leitor-exercicios"
          data-tamanho="p"
          aria-pressed={modoSelo}
          aria-label="Modo exercícios"
          title="Modo exercícios (V): clique num exercício pra pôr ✓; clicar de novo troca ✓ → ✗ → ? → tira"
          onClick={() => setModoSelo((m) => !m)}
        >
          {conta.total ? (
            <>
              <b data-estado="certo">✓ {conta.certo}</b>
              <b data-estado="errado">✗ {conta.errado}</b>
              {conta.revisar > 0 && <b data-estado="revisar">? {conta.revisar}</b>}
            </>
          ) : (
            <>
              <Icone nome="check" tamanho={16} /> Exercícios
            </>
          )}
        </button>
        {nav.buscar && (
          <button
            className="f-botao"
            data-tamanho="p"
            aria-label="Buscar no livro"
            title="Buscar no livro (Ctrl+F)"
            aria-pressed={!!busca}
            onClick={() => (busca ? setBusca(null) : abrirBusca())}
          >
            <Icone nome="buscar" tamanho={16} />
          </button>
        )}
        <button
          className="f-botao"
          data-tamanho="p"
          aria-label="Menu rápido"
          title="Menu rápido: ir para, sumário, temas (F2)"
          aria-pressed={rapido}
          onClick={() => setRapido(true)}
        >
          ☰ Menu
        </button>
        <button
          className="f-botao"
          data-tamanho="p"
          aria-label="Aparência"
          aria-pressed={painel === 'aparencia'}
          onClick={() => setPainel(painel === 'aparencia' ? null : 'aparencia')}
        >
          <Icone nome="letra" tamanho={16} /> Aa
        </button>
      </header>

      {painel === 'aparencia' && (
        <aside className="leitor-painel" aria-label="Aparência da leitura">
          <PainelPagina cfg={cfg} mudar={mudar} previa={setPrevia} />
          <h3>Cor da interface</h3>
          <div className="temas-leitura">
            {TEMAS.map(([v, n, f, t]) => (
              <button
                key={v}
                aria-pressed={cfg.tema === v}
                style={{ background: f, color: t }}
                onClick={() => mudar({ tema: v })}
              >
                {n}
              </button>
            ))}
          </div>
          <h3>Fonte</h3>
          <div className="chips">
            {FONTES.map(([v, n, f]) => (
              <button
                key={v}
                className="f-chip"
                style={{ fontFamily: f }}
                aria-pressed={cfg.fonte === v}
                onClick={() => mudar({ fonte: v })}
              >
                {n}
              </button>
            ))}
          </div>
          <h3>Texto</h3>
          <label className="leitor-controle">
            Tamanho
            <input
              type="range"
              min={14}
              max={32}
              value={cfg.tamanho}
              onChange={(e) => mudar({ tamanho: Number(e.target.value) })}
            />
            <span>{cfg.tamanho}</span>
          </label>
          <label className="leitor-controle">
            Entrelinha
            <input
              type="range"
              min={1.2}
              max={2.2}
              step={0.1}
              value={cfg.entrelinha}
              onChange={(e) => mudar({ entrelinha: Number(e.target.value) })}
            />
            <span>{cfg.entrelinha.toFixed(1)}</span>
          </label>
          <label className="leitor-controle">
            Largura
            <input
              type="range"
              min={40}
              max={100}
              step={2}
              value={cfg.largura}
              onChange={(e) => mudar({ largura: Number(e.target.value) })}
            />
            <span>{cfg.largura}</span>
          </label>
        </aside>
      )}

      {painel === 'notas' && (
        <PainelNotas
          marcacoes={notas}
          cores={cores}
          exercicios={conta.total ? { conta, porCapitulo } : undefined}
          aoIrCapitulo={(alvo) => {
            lembrar();
            sessao.current?.irPara({ posicao: alvo });
          }}
          aoIr={(m) => {
            lembrar();
            sessao.current?.irPara({ marcacaoId: m.id });
            leitor.selecionar(m.id);
          }}
          aoCopiarCitacao={copiarCitacao}
          aoApagar={(m) => void leitor.apagarMarcacao(m.id).catch(() => undefined)}
        />
      )}

      <div className="leitor-palco" ref={palco} />

      {menu && (
        <MenuContexto
          x={menu.x}
          y={menu.y}
          aoFechar={() => setMenu(null)}
          itens={itensDoMenu({
            caso: casoDoMenu,
            cores,
            corAtual: marcadaNoMenu?.cor,
            formato,
            paginaMarcada,
            acoes: {
              marcarCor: (cor) => {
                setMenu(null);
                if (menu.selecao) void marcarSelecao(menu.selecao, cor);
              },
              anotar: () => {
                const s = menu.selecao;
                setMenu(null);
                if (!s) return;
                void marcarSelecao(s, corPadrao).then(
                  (m) => m && setBalao({ caixa: s.caixa, nova: null, marcacaoId: m.id, focar: true }),
                );
              },
              salvarCitacao: () => {
                const s = menu.selecao;
                setMenu(null);
                if (!s) return;
                void marcarSelecao(s, corCitacao).then((m) => m && servicos.avisar('Citação salva em Notas.'));
              },
              copiar: () => {
                setMenu(null);
                const t = menu.selecao?.trecho ?? marcadaNoMenu?.trecho;
                if (t) void copiar(t, 'Copiado.');
              },
              copiarCitacao: () => {
                setMenu(null);
                const t = menu.selecao ?? marcadaNoMenu;
                if (t) copiarCitacao(t);
              },
              editarNota: () => {
                setMenu(null);
                if (!marcadaNoMenu) return;
                leitor.selecionar(marcadaNoMenu.id);
                setBalao({
                  caixa: { x: menu.x, y: menu.y, largura: 0, altura: 0 },
                  nova: null,
                  marcacaoId: marcadaNoMenu.id,
                  focar: true,
                });
              },
              trocarCor: (cor) => {
                setMenu(null);
                if (marcadaNoMenu) void leitor.mudarMarcacao(marcadaNoMenu.id, { cor }).catch(() => undefined);
              },
              apagar: () => {
                setMenu(null);
                if (marcadaNoMenu) void leitor.apagarMarcacao(marcadaNoMenu.id).catch(() => undefined);
              },
              mudarSelo: (estado) => {
                setMenu(null);
                if (marcadaNoMenu) void leitor.mudarMarcacao(marcadaNoMenu.id, { cor: estado }).catch(() => undefined);
              },
              ...(nav.buscar
                ? {
                    pesquisar: () => {
                      const t = menu.selecao?.trecho;
                      setMenu(null);
                      abrirBusca(t?.slice(0, 80));
                    },
                  }
                : {}),
              marcarPagina: () => {
                setMenu(null);
                marcarPagina(menu.pagina);
              },
              abrirNotas: () => {
                setMenu(null);
                setPainel('notas');
              },
              abrirTema: () => {
                setMenu(null);
                setPainel('aparencia');
              },
              copiarPagina: () => {
                setMenu(null);
                const n = menu.pagina ?? Number(posicaoAtual.current.split(':')[0]);
                if (n) void copiar(String(n), `Página ${n} copiada.`);
              },
            },
          })}
        />
      )}

      {balao && (balao.nova || marcada) && (
        <Balao
          caixa={balao.caixa}
          cores={cores}
          marcacao={balao.nova ? null : marcada}
          aoEscolherCor={(cor) => {
            if (balao.nova) {
              const n = balao.nova;
              sessao.current?.limparSelecao();
              void leitor.marcar(n.ancora, n.trecho, cor).then(
                (m) => m && setBalao({ caixa: balao.caixa, nova: null, marcacaoId: m.id }),
                () => undefined,
              );
            } else if (marcada) void leitor.mudarMarcacao(marcada.id, { cor }).catch(() => undefined);
          }}
          aoSalvarNota={(nota) => {
            if (marcada) void leitor.mudarMarcacao(marcada.id, { nota }).catch(() => undefined);
            setBalao(null);
            leitor.selecionar(null);
          }}
          aoApagar={() => {
            if (marcada) void leitor.apagarMarcacao(marcada.id).catch(() => undefined);
            setBalao(null);
          }}
          aoFechar={() => setBalao(null)}
          focarNota={balao.focar}
        />
      )}
      {nav.pular ? (
        <Regua
          fracao={fracao}
          paginas={nav.paginas}
          aoVivo={formato !== 'epub'}
          aoIr={(f) => {
            lembrar();
            sessao.current?.irParaFracao?.(f);
          }}
        />
      ) : (
        <div className="leitor-progresso" aria-hidden="true">
          <span style={{ width: `${fracao * 100}%` }} />
        </div>
      )}

      {busca && (
        <BuscaLivro
          inicial={busca.inicial}
          buscar={buscarNoLivro}
          aoMostrar={mostrarAchado}
          aoFechar={() => setBusca(null)}
        />
      )}

      {modoSelo && (
        <div className="leitor-aviso-selo" role="status">
          <b>Modo exercícios</b> clique num exercício pra pôr <i data-estado="certo">{GLIFO_SELO.certo}</i> · clique de
          novo: <i data-estado="errado">{GLIFO_SELO.errado}</i> errei, <i data-estado="revisar">{GLIFO_SELO.revisar}</i>{' '}
          revisar, tira · <kbd>V</kbd> ou <kbd>Esc</kbd> sai
        </div>
      )}

      {voltas.length > 0 && (
        <div className="leitor-voltar">
          <button onClick={voltar} title="Voltar pra onde você estava (Alt+←)">
            ↩ Voltar para {voltas.at(-1)!.rotulo}
          </button>
          <button aria-label="Esquecer o caminho de volta" title="Esquecer" onClick={() => setVoltas([])}>
            ✕
          </button>
        </div>
      )}

      {pagina && (
        <div
          className="leitor-pagina"
          data-regua={!!nav.paginas}
          aria-label={`Página ${pagina.atual} de ${pagina.total}`}
        >
          {pagina.aproximada && '≈ '}
          {pagina.rotulo ? `${pagina.rotulo} · ` : ''}
          {pagina.atual} / {pagina.total}
        </div>
      )}

      {rapido && (
        <MenuRapido
          titulo={obra ? `${obra.titulo} · ${rotuloDaPosicao(fracao, nav.paginas)}` : 'Abrindo…'}
          itens={itensRapidos()}
          paginas={nav.paginas}
          aoIrPara={(v) => {
            const s = sessao.current;
            if (!s) return;
            lembrar();
            if (nav.paginas) s.irPara({ posicao: `${Math.min(nav.paginas, Math.max(1, Math.round(v)))}:0` });
            else s.irParaFracao?.(v / 100);
          }}
          sumario={nav.sumario ? () => sessao.current?.sumario?.() ?? Promise.resolve([]) : undefined}
          aoEscolherCapitulo={(c) => {
            lembrar();
            sessao.current?.irPara({ posicao: c.alvo });
          }}
          paginaAtual={formato === 'pdf' ? Number(posicaoAtual.current.split(':')[0]) || undefined : undefined}
          aoFechar={() => setRapido(false)}
        />
      )}
    </div>
  );
}

/** A posição de leitura do motor → a âncora de um marcador de página (sem trecho). */
export function ancoraDaPosicao(formato: string, posicao: string): Ancora | null {
  if (!posicao) return null;
  if (formato === 'pdf') {
    const pagina = Number(posicao.split(':')[0]);
    return Number.isInteger(pagina) && pagina >= 1 ? { tipo: 'pdf', pagina, retangulos: [] } : null;
  }
  if (formato === 'epub') return { tipo: 'epub', cfiInicio: posicao, cfiFim: posicao };
  const [capitulo, paragrafo] = posicao.split(':').map(Number);
  return Number.isInteger(capitulo) && Number.isInteger(paragrafo)
    ? { tipo: 'texto', capitulo: capitulo!, paragrafo: paragrafo!, inicio: 0, fim: 0 }
    : null;
}
