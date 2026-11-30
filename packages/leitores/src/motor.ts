// A "tomada" dos leitores (docs/ARQUITETURA.md §4). Um motor sabe desenhar UM tipo de conteúdo (texto, PDF, EPUB,
// mangá) dentro de um elemento e avisar o que acontece (posição, seleção, clique numa marcação). Não sabe de React,
// do núcleo, nem de onde vêm as marcações: a casca do leitor (no app) cuida da barra, do véu, dos temas e do balão
// de marcação, que são iguais pra todos os formatos.
import type { Ancora, ConfigLeitura, CorMarcacao, FonteLeitura, Marcacao } from '@fierium/contratos';
import type { Achado } from './busca';

export interface Caixa {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export interface Selecao {
  ancora: Ancora;
  trecho: string;
  /** onde a seleção está na tela (pra posicionar o balão) */
  caixa: Caixa;
}

/** Botão direito (ou a tecla Menu) no conteúdo: onde foi, o que há ali e a página (PDF). A casca desenha o menu. */
export interface PedidoMenu {
  /** posição na janela (já descontado o iframe do EPUB) */
  x: number;
  y: number;
  selecao: Selecao | null;
  marcacaoId: string | null;
  pagina?: number | undefined;
}

/** A página em que se está: no PDF, a de verdade (e o número impresso, se for outro); no EPUB, aproximada. */
export interface PaginaAtual {
  atual: number;
  total: number;
  /** o número impresso no livro ("xii"), quando é diferente do da posição */
  rotulo?: string | undefined;
  /** EPUB: páginas calculadas pelo tamanho do texto (não existem no arquivo) */
  aproximada?: boolean;
}

/** Um clique no conteúdo: onde foi e esse ponto como âncora de um selo (✓ ✗ ?), quando dá pra ancorar ali. */
export interface PontoToque {
  x: number;
  y: number;
  /** PDF: o ponto da página; EPUB e texto: o parágrafo */
  ancora: Ancora | null;
  /** o que o selo mostra nas listas ("Página 37", o começo do parágrafo) */
  trecho: string;
}

export interface EventosMotor {
  /** a posição de leitura mudou (formato do motor) e quanto do total já passou (0..1) */
  posicao(posicao: string, fracao: number, pagina?: PaginaAtual): void;
  /** a pessoa selecionou um trecho (ou desfez a seleção: null) */
  selecao(s: Selecao | null): void;
  marcacaoClicada(id: string, caixa: Caixa): void;
  /** botão direito / tecla Menu (o motor já impediu o menu do navegador); opcional: motores sem menu não chamam */
  menu?(p: PedidoMenu): void;
  /** toque/clique no conteúdo sem selecionar nada (a casca alterna o véu, ou põe um selo no modo exercícios) */
  toque(ponto?: PontoToque): void;
  /** algo deu errado dentro do motor (vai pro log e pro aviso) */
  erro(codigo: string, mensagem: string, detalhe?: string): void;
}

export interface OpcoesMotor {
  fonte: FonteLeitura;
  /** onde abrir (a posição salva) ou uma marcação pra mostrar */
  alvo?: { posicao: string } | { marcacaoId: string } | undefined;
  aparencia: ConfigLeitura;
  marcacoes: Marcacao[];
  cores: CorMarcacao[];
  eventos: EventosMotor;
}

export interface ItemSumario {
  titulo: string;
  /** posição no formato do motor (PDF: "pagina:0"; EPUB: href ou CFI) */
  alvo: string;
  /** 0 = capítulo, 1 = seção… */
  nivel: number;
  /** página (PDF), quando se sabe */
  pagina?: number | undefined;
  /** EPUB: a posição do capítulo no livro (spine), pra contar os selos por capítulo */
  secao?: number | undefined;
}

export interface SessaoLeitura {
  aplicarAparencia(a: ConfigLeitura): void;
  mostrarMarcacoes(marcacoes: Marcacao[], cores: CorMarcacao[], selecionada?: string | null): void;
  irPara(alvo: { posicao: string } | { marcacaoId: string }): void;
  /** navegação rápida: pula pra um ponto do livro (0..1); opcional */
  irParaFracao?(fracao: number): void;
  /** o sumário do livro (capítulos do PDF ou do EPUB); `alvo` vai pro irPara como posição */
  sumario?(): Promise<ItemSumario[]>;
  /** total de páginas (só PDF), pra mostrar "página N de M" na navegação */
  paginas?: number;
  /** Ctrl+F: procura no livro inteiro (sem acento); `progresso` recebe tudo o que já achou e quanto do livro já leu */
  buscar?(
    termo: string,
    progresso?: (achados: Achado[], fracao: number) => void,
    sinal?: AbortSignal,
  ): Promise<Achado[]>;
  /** acende uma ocorrência e vai até ela (null apaga) */
  mostrarAchado?(achado: Achado | null, termo?: string): void;
  /** desfaz a seleção do texto (depois de marcar) */
  limparSelecao(): void;
  desmontar(): void;
}

export interface MotorDeLeitura {
  /** nome curto pro log ("texto", "pdf"…) */
  nome: string;
  aceita(f: FonteLeitura): boolean;
  montar(alvo: HTMLElement, op: OpcoesMotor): Promise<SessaoLeitura>;
}

export class ErroLeitor extends Error {
  readonly codigo: string;
  constructor(codigo: string, mensagem: string) {
    super(mensagem);
    this.name = 'ErroLeitor';
    this.codigo = codigo;
  }
}

export function escolherMotor(motores: readonly MotorDeLeitura[], fonte: FonteLeitura): MotorDeLeitura {
  const m = motores.find((x) => x.aceita(fonte));
  if (!m)
    throw new ErroLeitor(
      'FORMATO_SEM_LEITOR',
      fonte.tipo === 'arquivo' ? `ainda não sei ler ${fonte.formato.toUpperCase()}` : 'conteúdo sem leitor',
    );
  return m;
}

export function caixaDe(r: DOMRect | { left: number; top: number; width: number; height: number }): Caixa {
  return { x: r.left, y: r.top, largura: r.width, altura: r.height };
}
