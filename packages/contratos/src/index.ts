// O contrato entre a interface e o núcleo (docs/CONTRATOS.md, docs/MODELO_DE_DADOS.md).
// PROVISÓRIO (D6): escrito à mão no M1; a partir do M2/M3 estes tipos são gerados a partir do Rust.
// Só tipos: este pacote não importa nada.

/** UUIDv7 em texto. */
export type Id = string;
/** Instante em milissegundos desde 1970 (UTC). */
export type Instante = number;

export type Formato = 'epub' | 'pdf' | 'cbz' | 'cbr' | 'audio';
export type EstadoLeitura = 'nao-lida' | 'lendo' | 'lida' | 'deixada';

export interface Criador {
  nome: string;
  papel: 'autor' | 'tradutor' | 'ilustrador' | 'narrador' | 'organizador';
}

export interface Arquivo {
  id: Id;
  nome: string;
  /** relativo à pasta da biblioteca, com "/" */
  caminho: string;
  tamanho: number;
  /** o arquivo está neste aparelho */
  disponivel: boolean;
}

export interface Progresso {
  /** posição no formato da edição: página ("12"), CFI do EPUB ou "capitulo:offset" no texto de demonstração */
  posicao: string;
  /** 0..1 */
  fracao: number;
  quando: Instante;
}

export interface Edicao {
  id: Id;
  obraId: Id;
  formato: Formato;
  idioma: string;
  descricao: string;
  paginas?: number;
  /** endereço da capa (imagem); sem capa = a interface desenha um selo */
  capa?: string;
  arquivos: Arquivo[];
  progresso?: Progresso;
}

export interface Relacao {
  estado: EstadoLeitura;
  favorita: boolean;
  adicionadaEm: Instante;
  ultimaLeitura?: Instante;
  terminadaEm?: Instante;
}

/**
 * A obra é o livro; cada edição é uma forma dele (o PDF, o EPUB, outra tradução); cada arquivo é uma cópia no disco.
 * `edicoes[0]` é a que "Continuar"/"Ler" abre: a lida por último (nunca aberta: EPUB antes de PDF).
 */
export interface Obra {
  id: Id;
  titulo: string;
  subtitulo?: string;
  criadores: Criador[];
  ano?: number;
  assuntos: string[];
  /** de onde ela é no reino: "romance", "filosofia", "ciência", "mangá"… (vira região no Atlas) */
  reino: string;
  serie?: { nome: string; volume: number };
  sinopse?: string;
  /** matiz (0..360) da capa gerada (selo) quando não há imagem */
  matiz: number;
  colecaoIds: Id[];
  edicoes: Edicao[];
  relacao: Relacao;
}

export interface Colecao {
  id: Id;
  nome: string;
  descricao: string;
  /** matiz (0..360) da atmosfera do espaço */
  matiz: number;
  obraIds: Id[];
  criadaEm: Instante;
}

/** Uma cor de marcação com o significado que a pessoa deu. */
export interface CorMarcacao {
  id: string;
  nome: string;
  /** cor em hex (#rrggbb) */
  cor: string;
}

export type Ancora =
  /** texto de demonstração do M1: capítulo + parágrafo + deslocamento em caracteres */
  | { tipo: 'texto'; capitulo: number; paragrafo: number; inicio: number; fim: number }
  /** EPUB (M5/M6) */
  | { tipo: 'epub'; cfiInicio: string; cfiFim: string }
  /** PDF (M4/M6): retângulos normalizados 0..1 na página */
  | { tipo: 'pdf'; pagina: number; retangulos: [number, number, number, number][] };

/** `selo`: o ✓ ✗ ? de um exercício (D33). Num selo, `cor` guarda o estado (um `EstadoSelo`), não uma cor. */
export type TipoMarcacao = 'destaque' | 'nota' | 'marcador' | 'selo';

/** O estado de um selo: acertei, errei, pra revisar. */
export type EstadoSelo = 'certo' | 'errado' | 'revisar';
export const ESTADOS_SELO: readonly EstadoSelo[] = ['certo', 'errado', 'revisar'];

export interface Marcacao {
  id: Id;
  obraId: Id;
  edicaoId: Id;
  tipo: TipoMarcacao;
  ancora: Ancora;
  /** o texto marcado (também conserta a âncora se o layout mudar) */
  trecho: string;
  /** id de uma CorMarcacao */
  cor: string;
  nota?: string;
  etiquetas: string[];
  /** ids de outras marcações ou obras ligadas a esta */
  ligacoes: Id[];
  criadaEm: Instante;
  editadaEm: Instante;
}

export interface CapituloDemo {
  titulo: string;
  paragrafos: string[];
}

/**
 * O que o leitor precisa pra abrir uma edição. `texto` = conteúdo embutido (demonstração); `arquivo` = endereço que
 * entrega o arquivo aos pedaços (Range), lido pelo motor do formato (PDF no M4, EPUB no M5, mangá no M6).
 */
export type FonteLeitura =
  | { tipo: 'texto'; edicaoId: Id; capitulos: CapituloDemo[] }
  | { tipo: 'arquivo'; edicaoId: Id; formato: Formato; url: string; tamanho: number };

export type Periodo = 'dia' | 'semana' | 'mes' | 'ano';
export type TipoMeta = 'livros' | 'paginas' | 'minutos';

export interface Meta {
  id: Id;
  periodo: Periodo;
  tipo: TipoMeta;
  alvo: number;
}

export interface SituacaoMeta {
  meta: Meta;
  feito: number;
  /** 0..1 */
  fracao: number;
}

export interface DiaDeLeitura {
  /** AAAA-MM-DD */
  dia: string;
  segundos: number;
  paginas: number;
}

export interface ResumoEstatisticas {
  hoje: { segundos: number; paginas: number };
  semana: { segundos: number; paginas: number };
  /** dias seguidos com pelo menos 5 min (hoje sem leitura ainda não quebra) */
  sequencia: number;
  recorde: number;
  terminadasNoAno: number;
  /** últimos 365 dias, do mais antigo pro mais novo */
  dias: DiaDeLeitura[];
  metas: SituacaoMeta[];
  /** 0..23, ou null sem dados */
  horaFavorita: number | null;
  porReino: { reino: string; segundos: number }[];
  /** o teu ritmo: segundos por página nas sessões dos últimos 90 dias que viraram página; null sem dados (M8) */
  segundosPorPagina: number | null;
}

export interface Limiar {
  /** o "último sonho": a obra que estava sendo lida por último */
  ultimo: Obra | null;
  emAndamento: Obra[];
  /** um destaque antigo que volta (eco) */
  eco: { marcacao: Marcacao; obra: Obra } | null;
  novidades: Obra[];
  /** obras que nunca foram abertas ("estrelas esquecidas") */
  esquecidas: Obra[];
  totalObras: number;
}

/** Uma pasta de livros escolhida pela pessoa (M3). */
export interface PastaBiblioteca {
  /** caminho absoluto no aparelho */
  caminho: string;
  /** a pasta existe e dá pra ler */
  existe: boolean;
  /** quantos arquivos de livro a última varredura achou nela */
  arquivos: number;
}

export interface ResultadoVarredura {
  novos: number;
  sumiram: number;
  total: number;
  milissegundos: number;
}

/** O que existe no mundo (catálogos públicos), mesmo que não esteja no computador da pessoa (D30). */
export type TipoItem = 'livro' | 'manga' | 'hq' | 'revista' | 'artigo';

/** Onde baixar um item. Só aparece com licença aberta (domínio público, Creative Commons…). */
export interface OfertaCatalogo {
  /** id da fonte: "gutenberg", "standardebooks", "wikisource"… */
  fonte: string;
  formato: Formato;
  url: string;
  licenca: string;
  tamanho?: number;
}

export interface ItemCatalogo {
  /** "<fonte>:<id na fonte>", ex. "gutenberg:55752" */
  id: string;
  tipo: TipoItem;
  titulo: string;
  pessoas: Criador[];
  idioma: string;
  ano?: number;
  assuntos: string[];
  serie?: { nome: string; volume: number };
  sinopse?: string;
  /** endereço da capa (cache local), se houver */
  capa?: string;
  ofertas: OfertaCatalogo[];
  /** a obra da biblioteca que corresponde a este item, se a pessoa já tem (aí ele aparece colorido, não cinza) */
  obraId?: Id;
}

export interface FiltroCatalogo {
  texto?: string;
  /** "pt", "en"… */
  idioma?: string;
  tipo?: TipoItem;
  autor?: string;
  /** assunto ou estante da fonte, como frase ("Poetry", "Science-Fiction & Fantasy"): é como as coleções buscam */
  assunto?: string;
  limite?: number;
  deslocamento?: number;
}

/** Como está o catálogo público agora (a tela mostra isso enquanto ele não chegou). */
export interface EstadoCatalogo {
  /** `sem-rede`: vazio e com a internet desligada nos Ajustes; `vazio`: ainda não tentou baixar */
  fase: 'pronto' | 'baixando' | 'importando' | 'erro' | 'sem-rede' | 'vazio';
  /** quantos itens o catálogo tem (ou quantos já entraram, na fase `importando`) */
  itens: number;
  /** bytes já baixados e o total, na fase `baixando` */
  bytes?: number;
  total?: number;
  /** por que a última tentativa falhou */
  mensagem?: string;
}

export interface FonteCatalogo {
  id: string;
  nome: string;
  ligada: boolean;
  itens: number;
  /** quando o catálogo desta fonte foi atualizado pela última vez */
  atualizadaEm?: Instante;
}

/** Uma sugestão de dados certos pra uma obra (vinda de dentro do arquivo, do catálogo, da Open Library/Wikidata). */
export interface SugestaoObra {
  id: string;
  origem: string;
  titulo: string;
  pessoas: Criador[];
  ano?: number;
  serie?: { nome: string; volume: number };
  capa?: string;
  confianca: number;
}

export type Ordem = 'recentes' | 'titulo' | 'autor' | 'progresso';

export interface FiltroObras {
  texto?: string;
  estado?: EstadoLeitura;
  formato?: Formato;
  colecaoId?: Id;
  reino?: string;
  favoritas?: boolean;
  ordem?: Ordem;
}

export interface ResultadoBusca {
  tipo: 'obra' | 'colecao' | 'marcacao' | 'criador';
  id: Id;
  titulo: string;
  detalhe: string;
  /** a obra a abrir (marcação, criador) */
  obraId?: Id;
}

export type Tema = 'noite' | 'lucido' | 'sistema';
/** 'pergaminho' é o tema da identidade Céu antigo (D24) e o padrão a partir do M1.5 */
export type TemaLeitura = 'pergaminho' | 'papel' | 'sepia' | 'noite' | 'tinta';

export interface ConfigLeitura {
  /** 'cormorant' é o padrão a partir do M1.5 (D25); 'fraunces' fica pra config antiga continuar abrindo */
  fonte: 'cormorant' | 'literata' | 'inter' | 'fraunces';
  /** px */
  tamanho: number;
  entrelinha: number;
  /** largura máxima da coluna em caracteres (ch) */
  largura: number;
  /** cor da interface do leitor (a moldura); a cor da PÁGINA do PDF/EPUB está em `pagina` */
  tema: TemaLeitura;
  /** tema da página (PDF e EPUB): padrão e `completarLeitura` em `@fierium/leitores` */
  pagina: PaginaLeitura;
  /** temas da página que a pessoa salvou */
  temasMeus: TemaMeu[];
  /** o que o botão direito abre fora de uma seleção/marcação: o menu rápido (padrão) ou o menu de marcação */
  botaoDireito?: 'rapido' | 'marcacao' | undefined;
}

/**
 * Como a página do livro é pintada. `tema` é o id de um tema do catálogo (`@fierium/leitores`), o id de um dos
 * `temasMeus` ("meu-…") ou "personalizado" (aí valem `papel` e `tinta`, em `#rrggbb`).
 */
export interface PaginaLeitura {
  tema: string;
  /** -100..100 */
  brilho: number;
  /** 20..200 (100 = normal) */
  contraste: number;
  /** luz quente, 0..100 */
  quente: number;
  /** não repintar figuras coloridas (só escurece/clareia conforme o papel) */
  manterCores: boolean;
  papel?: string | undefined;
  tinta?: string | undefined;
}

export interface TemaMeu {
  id: string;
  nome: string;
  /** `#rrggbb` */
  papel: string;
  /** `#rrggbb` */
  tinta: string;
}

export interface Config {
  tema: Tema;
  movimento: 'normal' | 'reduzido';
  leitura: ConfigLeitura;
  cores: CorMarcacao[];
  primeiraVez: boolean;
}

export interface InfoApp {
  versao: string;
  plataforma: string;
  /** qual adaptador está respondendo: "memória" no M1 */
  adaptador: string;
}

/** Erro do núcleo: sempre um código estável e uma mensagem em português. */
export interface ErroContrato {
  codigo: string;
  mensagem: string;
}

/** Todos os comandos: nome → [argumentos, resposta]. */
export interface Comandos {
  'app.info': [Record<string, never>, InfoApp];
  /** quais comandos o núcleo Rust já atende (o resto ainda vem do exemplo em memória) */
  'app.comandos': [Record<string, never>, string[]];
  /** uma linha do log da interface no arquivo de log do núcleo */
  'log.escrever': [
    { nivel: 'debug' | 'info' | 'aviso' | 'erro'; origem: string; mensagem: string; dados?: unknown },
    null,
  ];
  'biblioteca.limiar': [Record<string, never>, Limiar];
  'obras.listar': [FiltroObras, Obra[]];
  'obra.obter': [{ id: Id }, Obra];
  'obra.atualizar': [{ id: Id; favorita?: boolean; estado?: EstadoLeitura }, Obra];
  /** junta obras à mão: todas viram a primeira (`ids[0]`), com as edições, as marcações e a relação das outras */
  'obra.juntar': [{ ids: Id[] }, Obra];
  /** separa uma edição à mão: ela vira uma obra própria (devolvida aqui); a varredura não junta de novo */
  'edicao.separar': [{ edicaoId: Id }, Obra];
  'colecoes.listar': [Record<string, never>, Colecao[]];
  'colecao.criar': [{ nome: string; descricao: string; matiz: number }, Colecao];
  'colecao.definirObras': [{ id: Id; obraIds: Id[] }, Colecao];
  'edicao.abrir': [{ edicaoId: Id }, FonteLeitura];
  /**
   * `confirmada` (padrão true): a pessoa leu até aqui de verdade. Com false, chegar a 98% NÃO marca a obra como lida
   * (rolagem por engano; o leitor só confirma quando a pessoa fica no fim — leitura-honesta.ts).
   */
  'progresso.salvar': [{ edicaoId: Id; posicao: string; fracao: number; confirmada?: boolean }, null];
  'marcacoes.listar': [{ obraId?: Id; cor?: string; texto?: string }, Marcacao[]];
  'marcacao.criar': [Omit<Marcacao, 'id' | 'criadaEm' | 'editadaEm'>, Marcacao];
  'marcacao.atualizar': [{ id: Id; cor?: string; nota?: string; etiquetas?: string[]; ligacoes?: Id[] }, Marcacao];
  'marcacao.apagar': [{ id: Id }, null];
  /**
   * `fusoMinutos` = minutos a somar ao UTC pra chegar na hora local (Brasília = -180), o contrário do
   * `getTimezoneOffset()`. O núcleo usa pra saber o dia e a hora locais da sessão (M8). Sem ele, conta em UTC.
   */
  'sessao.registrar': [{ edicaoId: Id; segundos: number; paginas: number; fusoMinutos?: number }, null];
  'estatisticas.resumo': [{ fusoMinutos?: number }, ResumoEstatisticas];
  'metas.salvar': [{ metas: Meta[] }, SituacaoMeta[]];
  'config.ler': [Record<string, never>, Config];
  'config.gravar': [{ config: Config }, Config];
  'busca.tudo': [{ texto: string }, ResultadoBusca[]];
  /** M3: as pastas de livros (caminho digitado ou colado; o diálogo do sistema vem depois) */
  'pastas.listar': [Record<string, never>, PastaBiblioteca[]];
  'pastas.adicionar': [{ caminho: string }, PastaBiblioteca[]];
  'pastas.remover': [{ caminho: string }, PastaBiblioteca[]];
  /** pastas comuns que existem neste computador (~/Livros, ~/Documentos…) e ainda dá pra sugerir */
  'pastas.sugestoes': [Record<string, never>, string[]];
  /** D30: catálogo público (o "cinza" da biblioteca) */
  'catalogo.buscar': [FiltroCatalogo, { itens: ItemCatalogo[]; total: number }];
  'catalogo.item': [{ id: string }, ItemCatalogo];
  /** baixa pra pasta de baixados (que entra na biblioteca sozinha) e devolve a obra pronta pra abrir */
  'catalogo.baixar': [{ id: string; oferta?: number }, { obraId: Id; edicaoId: Id }];
  'catalogo.fontes': [Record<string, never>, FonteCatalogo[]];
  /** baixa/atualiza o catálogo de uma fonte (ex. o do Gutenberg) */
  'catalogo.atualizar': [{ fonte: string }, FonteCatalogo];
  /** o andamento do catálogo (baixando, importando, pronto, erro): barato, dá pra perguntar a cada segundo */
  'catalogo.estado': [Record<string, never>, EstadoCatalogo];
  /** sugestões de título/autor/série/capa pra uma obra */
  'obra.sugestoes': [{ id: Id }, SugestaoObra[]];
  'obra.aplicarSugestao': [{ id: Id; sugestaoId: string }, Obra];
  /** edição à mão do que a pessoa sabe que é o certo */
  'obra.editar': [
    {
      id: Id;
      titulo?: string;
      autores?: string[];
      serie?: { nome: string; volume: number } | null;
      ano?: number | null;
    },
    Obra,
  ];
  /** o interruptor de rede (Ajustes): sem ele, nada sai do computador */
  'rede.ler': [Record<string, never>, { permitida: boolean }];
  'rede.definir': [{ permitida: boolean }, { permitida: boolean }];
  /** M3: procura PDF e EPUB nas pastas e atualiza a biblioteca */
  'biblioteca.varrer': [Record<string, never>, ResultadoVarredura];
}

export type NomeComando = keyof Comandos;
export type ArgsDe<C extends NomeComando> = Comandos[C][0];
export type RespostaDe<C extends NomeComando> = Comandos[C][1];

export const VERSAO_CONTRATO = 1;

/** O `fusoMinutos` dos comandos de estatística: minutos a somar ao UTC pra dar a hora local naquele instante. */
export function fusoMinutos(instante: number): number {
  return -new Date(instante).getTimezoneOffset();
}
