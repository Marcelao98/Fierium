<p align="center">
  <img src="docs/imagens/selo-fieri.svg" width="140" alt="Selo de Fieri: a centelha, a lua crescente e a órbita aberta">
</p>

<h1 align="center">Fierium</h1>

<p align="center">
  <em>A biblioteca de tudo que já foi imaginado.</em><br>
  Os seus livros, PDFs, EPUBs e mangás num lugar que parece seu: local, offline, sem conta e sem nuvem.
</p>

<p align="center">
  <img alt="Linux primeiro" src="https://img.shields.io/badge/Linux-primeiro-f1d9a0?style=flat-square&labelColor=0b0a1a">
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-a99be6?style=flat-square&labelColor=0b0a1a">
  <img alt="React + TypeScript" src="https://img.shields.io/badge/React_+_TypeScript-interface-7cc7b4?style=flat-square&labelColor=0b0a1a">
  <img alt="Rust" src="https://img.shields.io/badge/Rust-núcleo-d98a9c?style=flat-square&labelColor=0b0a1a">
  <img alt="Estado" src="https://img.shields.io/badge/estado-em_construção-ece8f6?style=flat-square&labelColor=0b0a1a">
</p>

<p align="center">
  <a href="https://github.com/Marcelao98/Fierium/releases/latest"><img alt="Baixar pra Linux" src="https://img.shields.io/badge/Baixar-Linux_(.rpm_·_AppImage)-f1d9a0?style=for-the-badge&labelColor=0b0a1a&logo=linux&logoColor=f1d9a0"></a>
  <a href="https://github.com/Marcelao98/Fierium/releases/latest"><img alt="Baixar pra Windows" src="https://img.shields.io/badge/Baixar-Windows_(.exe_·_.msi)-a99be6?style=for-the-badge&labelColor=0b0a1a&logo=windows&logoColor=a99be6"></a>
  <a href="https://github.com/Marcelao98/Fierium/releases/latest"><img alt="Baixar pra macOS" src="https://img.shields.io/badge/Baixar-macOS_(.dmg)-7cc7b4?style=for-the-badge&labelColor=0b0a1a&logo=apple&logoColor=7cc7b4"></a>
</p>

<p align="center">
  <img src="docs/imagens/inicio.jpg" width="92%" alt="O Início do Fierium: continuar lendo Dom Casmurro, uma marcação antiga que volta e as obras em andamento">
</p>

---

## Baixar

Os instaladores ficam na [página de versões](https://github.com/Marcelao98/Fierium/releases/latest) e são gerados pelo GitHub a cada versão nova (tag `v*`).

| Sistema | Arquivo | Como instalar |
|---|---|---|
| **Fedora** / openSUSE | `Fierium-*.x86_64.rpm` | `sudo dnf install ./Fierium-*.x86_64.rpm` |
| **Qualquer Linux** | `Fierium_*_amd64.AppImage` | `chmod +x Fierium_*.AppImage` e abrir |
| **Windows 10/11** | `Fierium_*_x64-setup.exe` (ou `.msi`) | abrir o instalador |
| **macOS** (Intel e Apple Silicon) | `Fierium_*_universal.dmg` | arrastar pra Aplicativos e rodar o comando abaixo uma vez |

> Ainda é **versão de teste**. No Windows, o instalador ainda não é assinado: se aparecer "O Windows protegeu o
> computador", clique em **Mais informações → Executar assim mesmo**. Os seus arquivos nunca são alterados.
>
> No **macOS** o app também não é assinado pela Apple, e o Mac diz que ele "está danificado". Depois de arrastar pra
> Aplicativos, abra o Terminal e rode uma vez: `xattr -cr /Applications/Fierium.app`. O Mac ainda é **experimental**:
> é testado no Linux, não num Mac de verdade.

## O que é

**Fieri** é a primordial dos sonhos e da imaginação: de onde vem tudo que um dia foi imaginado. **Fierium** é o
lugar dela, a biblioteca de tudo que existe. Aqui, a sua coleção não é uma pasta de arquivos: é a sua parte desse
céu. Cada área é um mundo, cada obra é uma estrela, cada série é uma constelação, e ler é atravessar a estrela.

Na prática, é uma **biblioteca pessoal com leitores integrados**:

- **Obras, não arquivos.** *Dom Casmurro* em EPUB, um PDF escaneado e o audiolivro são **uma obra** com três jeitos de viver.
- **Ler sem distração.** A interface some enquanto você lê; temas de papel, sépia, noite e tinta.
- **Marcar e pensar.** Cores com o significado que você der, notas, ligações entre trechos de livros diferentes,
  tudo exportável em Markdown.
- **Ler de verdade.** PDF e EPUB com temas que repintam a página, sumário, régua pra pular, menu rápido no botão
  direito, **busca no livro** (Ctrl+F, sem acento) e "voltar" pra onde você estava.
- **Corrigir exercícios no livro.** Modo exercícios: um clique põe ✓, outro troca pra ✗ ou ?, com o placar por
  capítulo e a % de acerto.
- **Descobrir.** Os clássicos de domínio público (Project Gutenberg) aparecem em cinza na biblioteca: um clique e baixa.
- **Estatísticas sem culpa.** O programa grava as suas sessões de leitura de verdade: tempo, sequência, metas e o seu
  ritmo em cada obra. E é honesto: rolar por engano não conta página nem termina o livro.
- **Seu, pra sempre.** Funciona sem internet, sem conta, e nunca altera os seus arquivos.

O Fierium vai **substituir o [KOFlibrary](https://github.com/Marcelao98/KOFLibrary)** quando fizer tudo o que ele faz.

## Como está agora

<table>
  <tr>
    <td width="50%"><img src="docs/imagens/leitor.jpg" alt="Leitor: selecionar um trecho, escolher a cor (Dúvida) e escrever uma nota"></td>
    <td width="50%"><img src="docs/imagens/mapa.jpg" alt="Mapa da biblioteca: as obras como luzes agrupadas por área, com a deriva parada numa obra nunca aberta"></td>
  </tr>
  <tr>
    <td align="center"><sub>Marcação dinâmica: cada cor tem o seu significado</sub></td>
    <td align="center"><sub>O mapa: a biblioteca como um céu, e a deriva</sub></td>
  </tr>
  <tr>
    <td><img src="docs/imagens/estatisticas.jpg" alt="Estatísticas: hoje, semana, sequência, recorde e o calendário do ano"></td>
    <td><img src="docs/imagens/linux-abertura.jpg" alt="O Fierium rodando como programa no Linux (Tauri)"></td>
  </tr>
  <tr>
    <td align="center"><sub>Estatísticas: tempo, sequência e o ano de leitura</sub></td>
    <td align="center"><sub>Rodando como programa de verdade no Linux</sub></td>
  </tr>
</table>

> **Próximo checkpoint: validar a leitura no Linux.** O cartão [lendo/CONTINUAR](docs/cartoes/lendo/CONTINUAR.md)
> registra os testes feitos e o que ainda falta conferir no Tauri.

## Estado atual

| | |
|---|---|
| ✅ Biblioteca | SQLite local, pastas, metadados e capas de dentro do arquivo, obra ≠ arquivo (edições), catálogo do Gutenberg |
| ✅ PDF | aos pedaços (PDFs de centenas de MB), temas, sumário, régua, busca, marcações que cruzam páginas |
| ✅ EPUB | capítulos, posição exata, sumário, busca em todos os capítulos, marcações; rolar no fim abre o próximo capítulo |
| ✅ Marcações | cores com significado, notas, citações, exportar em Markdown, selos de exercício |
| ✅ Estatísticas | sessões de leitura gravadas de verdade, resumo, metas, ritmo por obra; rolar por engano não conta |
| ⬜ Mangá/HQ | CBZ/CBR depois (M6) |

## Roadmap

Cada marco termina num checkpoint: o Marcelo testa no Linux dele e só então o próximo começa.
Checklist completo em [docs/ROADMAP.md](docs/ROADMAP.md).

| | Marco | |
|---|---|---|
| ✅ | **M0** Fundação e plano | monorepo, regras de camada, CI, documentação |
| ✅ | **M1** Interface e arquitetura modular | início, biblioteca (grade, lista, mapa), obra, coleções, leitor, notas, estatísticas |
| ⏸️ | **M2** Programa Linux (Tauri 2) | núcleo Rust, log em arquivo, `.deb` e `.rpm`; AppImage pendente |
| ⏭️ | **M1.5** Identidade de Fieri | o sonho, os mundos, as constelações, o selo |
| 🟨 | **M3** Biblioteca de verdade | SQLite e pastas conectados; metadados e aceite pendentes |
| 🟨 | **M4** Leitor de PDF | intervalos, temas, sumário, régua, busca; zoom e cortar margens pendentes |
| 🟨 | **M7** Marcações · 🟨 **M8** estatísticas reais | marcações no PDF e EPUB prontas; estatísticas reais feitas, em teste |
| 🟨 | **M5** Leitor de EPUB · ⬜ **M6** mangá | motor EPUB implementado; validar Tauri; CBZ/CBR depois |
| ⬜ | **M9 · M10** Backup, importar o KOFlibrary, v1.0 Linux | atualização assinada |
| ⬜ | **M11–M13** Windows, Android, sincronia | e aí o KOFlibrary se aposenta |

## Como é feito

```mermaid
flowchart LR
  T["Telas<br/>(uma pasta por funcionalidade)"] --> E["Estado de cada<br/>funcionalidade"]
  E --> S["Serviços<br/>cliente · log · eventos"]
  S --> C{"Cliente"}
  C -->|navegador| MEM["exemplo em memória"]
  C -->|programa| RUST["núcleo Rust (Tauri)<br/>SQLite · pastas · formatos"]
  T --> L["Leitores<br/>texto · PDF · EPUB · mangá"]
```

- **Regra de negócio só no Rust**; a interface mostra e pede.
- **Cada funcionalidade isolada** na sua pasta: o lint barra uma importar a outra; elas conversam por eventos tipados.
- **Dependências injetadas**: cada parte é testável sozinha, sem tela e sem Rust.
- **Leitores como motores trocáveis**: PDF, EPUB e mangá entram sem mexer no resto.
- **Depuração de verdade**: log central, rastro de cada comando e um inspetor (**Ctrl+Shift+D**).

Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md); receitas pra estender em [docs/EXPANDIR.md](docs/EXPANDIR.md).

## Rodar

Precisa de **Node 22+**, **pnpm 10** (`npm i -g pnpm@10.28.0`) e, pro programa, **Rust pelo rustup** e as bibliotecas
do Tauri:

```bash
sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libsoup-3.0-dev
```

```bash
sudo dnf install webkit2gtk4.1-devel gtk3-devel librsvg2-devel libsoup3-devel
```

(a primeira linha é pro Ubuntu/Debian, a segunda pro Fedora)

```bash
pnpm install
```

| Comando | O que faz |
|---|---|
| `pnpm dev` | a interface no navegador (http://localhost:5180) com a biblioteca de exemplo |
| `pnpm tauri dev` | o programa de verdade (Rust + interface) |
| `pnpm pacote:linux` | gera `.deb` e AppImage em `target/release/bundle/` (no Fedora: `pnpm tauri build --bundles rpm`) |
| `git tag v0.x.y && git push --tags` | o GitHub gera os instaladores de Linux, Windows e macOS e publica a versão |
| `pnpm check` | formato, lint (camadas e fronteiras), tipos e testes da interface |
| `pnpm check:rust` | formato, clippy e testes do Rust |
| `pnpm e2e` | testes de fluxo no Chromium, com prints em `apps/app/e2e/prints/` |
| `sh ferramentas/fumaca-linux.sh` | abre o executável numa tela virtual e confere que a interface falou com o Rust |

Atalhos: **Ctrl+K** busca tudo · **Ctrl+Shift+D** inspetor · `#/vitrine` cada componente sozinho (desenvolvimento) ·
`?novo=1` recomeça o exemplo do zero.

## Documentação

| | |
|---|---|
| [Visão de produto](docs/FIERIUM_PRODUCT_VISION.md) | o que o Fierium quer ser, e a Alma dele |
| [Identidade de Fieri](docs/IDENTIDADE.md) | o sonho, os mundos, o selo (próximo marco) |
| [Plano de engenharia](docs/PLANO.md) | processo, qualidade, testes, versões, riscos |
| [Roadmap](docs/ROADMAP.md) | os marcos em checklist |
| [Arquitetura](docs/ARQUITETURA.md) · [Modelo de dados](docs/MODELO_DE_DADOS.md) · [Contratos](docs/CONTRATOS.md) | como é montado |
| [Como estender](docs/EXPANDIR.md) | comando, funcionalidade ou formato novo; como achar defeito |
| [Decisões](docs/DECISOES.md) · [Jornal](docs/JORNAL.md) | o porquê de cada escolha, e o que aconteceu em cada sessão |

Agentes de IA: comecem por [AGENTS.md](AGENTS.md).

---

<p align="center"><sub>Feito pelo Marcelo, no Linux. Nenhum livro, ROM ou arquivo protegido é distribuído aqui: os testes geram os seus próprios.</sub></p>
