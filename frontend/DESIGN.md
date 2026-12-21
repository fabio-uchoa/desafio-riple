# Design

Sistema visual do front do Desafio Riple. Modo **Operate**: ferramenta de trabalho de gestor. Escolha do Fabio em 21/12/2026: identidade própria e sóbria; saldo de horas e situação da OS são o que salta aos olhos.

Cena física: gestor no escritório, monitor de mesa, luz de escritório durante o dia, alternando com planilhas e o SEI. Por isso fundo **claro**, densidade de tabela e números alinhados.

## Mundo

- **Casco em azul-petróleo.** A barra superior carrega a cor do projeto inteira; o resto é fundo claro levemente esverdeado, superfícies brancas e bordas finas. A cor de ação é o mesmo petróleo, mais claro.
- **Movimento-assinatura: a régua de saldo.** Todo saldo de horas aparece como número tabular acompanhado de uma régua horizontal: o comprimento inteiro é o total de horas, o trecho preenchido em petróleo é o saldo, o resto é o consumido. Na lista é uma régua fina sob o número (colunas: Número, Situação, Saldo de horas, Projeto, Fornecedor); no detalhe é o quadro de horas, uma régua larga com Consumidas à esquerda, Saldo em destaque e Totais à direita. A régua sempre vem com os números em texto: ela nunca substitui o dado.
- **Selo de situação.** A situação da OS é um selo retangular com borda, fundo tingido e o rótulo por extenso ("Ativa", "Suspensa", "Concluída", "Cancelada"). Cor nunca sozinha.

## Tokens

Declarados como variáveis CSS em `src/styles/_tokens.scss` e usados só por `var(--...)`. Nenhuma cor hexadecimal fora desse arquivo.

### Cores

| Token | Valor | Uso | Contraste |
| --- | --- | --- | --- |
| `--cor-casco` | `#123f4a` | barra superior | branco sobre ele 11,4:1 |
| `--cor-casco-texto` | `#ffffff` | texto e link ativo no casco | |
| `--cor-casco-texto-2` | `#c9dcdf` | links inativos no casco | 8,1:1 |
| `--cor-fundo` | `#f4f6f5` | fundo da página | |
| `--cor-superficie` | `#ffffff` | painéis, tabelas, campos | |
| `--cor-superficie-2` | `#e9eeed` | cabeçalho de tabela, rodapé do formulário | |
| `--cor-linha-hover` | `#f7faf9` | linha de tabela sob o mouse | |
| `--cor-borda` | `#cfd8d6` | divisórias, bordas de painel | |
| `--cor-borda-forte` | `#7f9491` | borda de campo, de botão secundário e da régua | 3,2:1 sobre branco |
| `--cor-texto` | `#17262a` | texto principal | 14,4:1 |
| `--cor-texto-2` | `#4a5d61` | rótulos, textos de apoio | 6,4:1 |
| `--cor-acao` | `#0f6b78` | botão principal, links, foco, trecho de saldo da régua | 6,2:1 |
| `--cor-acao-hover` | `#0b5762` | hover do botão principal | |
| `--cor-acao-texto` | `#ffffff` | texto sobre ação | |
| `--cor-regua-trilho` | `#c3d0ce` | trecho consumido da régua (com borda `--cor-borda-forte`) | ação sobre ele 3,9:1 |
| `--cor-erro` | `#a8322d` | texto de erro, botão de perigo | 6,7:1 sobre branco |
| `--cor-erro-fundo` | `#fbeceb` | fundo do alerta de erro | |
| `--cor-erro-borda` | `#e3b1ae` | borda do alerta de erro | |
| `--cor-ativa` / `-fundo` / `-borda` | `#1c6b3a` / `#e5f3ea` / `#9cccae` | selo Ativa | 5,7:1 |
| `--cor-suspensa` / `-fundo` / `-borda` | `#8a5a00` / `#fdf3dc` / `#e8c87a` | selo Suspensa | 5,4:1 |
| `--cor-concluida` / `-fundo` / `-borda` | `#2f4f7a` / `#e7edf6` / `#a9bcd8` | selo Concluída | 7,1:1 |
| `--cor-cancelada` / `-fundo` / `-borda` | `#8f2d2d` / `#f8e8e8` / `#ddaaaa` | selo Cancelada | 6,9:1 |

### Tipografia

- Família única: `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`. Pesos 400 e 600.
- Números (horas, valores, datas, número da OS, processo SEI) sempre com `font-variant-numeric: tabular-nums`.
- Escala fixa em rem (razão ~1,15): `--fonte-xs 0.8125rem`, `--fonte-sm 0.875rem`, `--fonte-md 1rem` (corpo), `--fonte-lg 1.125rem`, `--fonte-xl 1.375rem`, `--fonte-2xl 1.625rem` (título da página).
- Nada de rótulo pequeno em caixa alta acima de título, nem numeração de seções.

### Espaço, forma e movimento

- Espaçamento em múltiplos de 0.25rem: `--esp-1 .25rem`, `--esp-2 .5rem`, `--esp-3 .75rem`, `--esp-4 1rem`, `--esp-6 1.5rem`, `--esp-8 2rem`, `--esp-12 3rem`. Mais espaço acima de um título do que abaixo.
- Raio: `--raio-controle 6px` (botões, campos), `--raio-painel 8px`, `--raio-selo 4px`.
- Painéis com borda, sem sombra. Sem gradiente, vidro, sombra dura ou barra lateral colorida em caixa.
- Transições só de cor e fundo, 150 ms; com `prefers-reduced-motion: reduce`, nenhuma.
- Foco: `outline: 2px solid var(--cor-acao); outline-offset: 2px` em todo interativo; no casco, `outline-color: var(--cor-casco-texto)`.

## Componentes (classes globais em `src/styles/`)

Um vocabulário só em todas as telas. Se um botão "Salvar" parece diferente em duas telas, uma delas está errada.

| Classe | O que é |
| --- | --- |
| `.casco`, `.casco__marca`, `.casco__nav` | Barra superior: nome "Desafio Riple" à esquerda e os links de navegação ("Ordens de serviço", "Situação dos serviços"). Link ativo com sublinhado de 2px, não barra lateral. Altura 3.5rem. |
| `.conteudo` | Área de trabalho, largura máxima 75rem, `padding: var(--esp-6) var(--esp-8)`. |
| `.voltar` | Link de volta no topo da página ("Ordens de serviço"), `--fonte-sm`, acima do `.cabecalho-pagina`. |
| `.cabecalho-pagina` | Título `h1` (`--fonte-2xl`, 600) e a ação principal alinhada à direita. Acima dele, quando houver, o link de volta ("Ordens de serviço"). |
| `.botao`, `.botao--principal`, `.botao--secundario`, `.botao--perigo`, `.botao--perigo-cheio` | Altura 2.5rem, `padding: 0 var(--esp-4)`, peso 600, raio de controle. Principal: fundo ação, texto branco. Secundário: fundo branco, borda forte. Perigo: fundo branco, borda e texto de erro; cheio: fundo erro, texto branco. Estados: hover, foco, desabilitado (opacidade .55, `cursor: not-allowed`), ocupado (`aria-busy="true"` e texto "Salvando..."). |
| `.botao--compacto` | Modificador de `.botao` para ação dentro de célula de tabela: altura 2rem, `padding: 0 var(--esp-3)`, `--fonte-sm`. |
| `.tabela` (dentro de `.tabela-rolagem`) | `<table>` real com `<caption>` (pode ser visualmente oculto), `<th scope="col">` em `--fonte-xs`/600/`--cor-texto-2` sobre `--cor-superficie-2`; linhas de 2.75rem com divisória; números alinhados à direita. O invólucro `.tabela-rolagem` rola na horizontal em tela estreita e tem `tabindex="0"`, `role="region"` e `aria-label`. |
| `.tabela--empilhada` | Modificador de `.tabela` para tabelas de dados (lista de OS, itens do detalhe, itens do formulário). Acima de 48rem é a tabela de sempre; abaixo, o `thead` fica visualmente oculto, cada linha vira um bloco e cada célula um par rótulo/valor, com o rótulo vindo de `data-rotulo` (mesmo texto do `<th>` da coluna). A primeira célula (identificador da linha) não leva `data-rotulo` e vira o título do bloco. Leva `role` explícito (`table`, `rowgroup`, `row`, `columnheader`, `cell`) para não perder a semântica nos leitores de tela. A `.tabela-rolagem` que a envolve deixa de rolar. Use em toda tabela de dados com várias colunas. |
| `.selo`, `.selo--ativa`, `.selo--suspensa`, `.selo--concluida`, `.selo--cancelada` | Selo de situação: `--fonte-xs`, 600, borda 1px, raio de selo, `padding: 0.125rem var(--esp-2)`. Na lista (`--fonte-sm`) e ao lado do título do detalhe (`--fonte-md`) o selo cresce, com `padding: 0.25rem var(--esp-3)`. |
| `.regua`, `.regua__saldo` | Régua de saldo. Trilho com fundo `--cor-regua-trilho` e borda 1px `--cor-borda-forte`; trecho de saldo em `--cor-acao`, largura = saldo / total. `role="img"` e `aria-label` com o texto completo ("Saldo de 150,00 h de 150,00 h"). Total zero: régua vazia. `.regua--fina` (6px, 8rem) na lista; `.regua--larga` (14px, 100%, com divisória de 1px `--cor-superficie` entre saldo e trilho) no detalhe. `.regua--inativa`: trecho de saldo em `--cor-borda-forte`, para OS concluída ou cancelada (que não recebem mais trabalho). OS cancelada mostra "—" no lugar do saldo, com "Horas devolvidas ao contrato"; concluída mostra o saldo em `--cor-texto-2`. |
| `.alerta`, `.alerta--erro` | Caixa com borda e fundo de erro, texto `--cor-erro`, `role="alert"`. Erro de carregamento traz o botão "Tentar de novo". Erro do servidor no formulário fica logo acima do botão de salvar. |
| `.vazio` | Estado vazio que ensina: a frase do estado, uma linha do que fazer e a ação principal. |
| `.esqueleto` | Linhas cinzas no lugar da tabela enquanto carrega, com `aria-busy="true"` no contêiner e texto oculto "Carregando...". Nada de spinner no meio do conteúdo. |
| `.campo`, `.campo__rotulo`, `.campo__controle`, `.campo__ajuda`, `.campo__erro` | Rótulo visível acima do campo (`--fonte-sm`, 600), campo de 2.5rem com borda forte; obrigatório com `*` visível e `required`; erro abaixo do campo ligado por `aria-describedby`, com `aria-invalid="true"`. |
| `.grupo`, `.grupo__campos` | `<fieldset>` com `<legend>` para agrupar campos ("Identificação", "Vínculos", "Vigência", "Itens"). `.grupo__campos` dispõe os campos em duas colunas, uma coluna abaixo de 48rem. |
| `.confirmacao` | Confirmação em linha, nunca `confirm()` nem modal: o texto da pergunta e dois botões ("Sim, cancelar a OS" em perigo cheio, "Voltar" secundário). O foco vai para a confirmação quando ela abre e volta ao botão de origem quando fecha. |
| `.visualmente-oculto` | Texto só para leitor de tela. |

## Formatação

Funções puras em `src/app/formatacao.ts`, a partir das strings decimais da API (nunca somar `number` para valor):

- Horas: `"150.000000"` → `150,00 h`.
- Reais: `"14000.00"` → `R$ 14.000,00` (espaço normal entre `R$` e o número).
- Data: `"2026-01-31"` → `31/01/2026`.

## Responsivo

Alvo principal: desktop a partir de 1024px. Abaixo de 48rem, `.casco` e `.conteudo` usam padding lateral `--esp-4`, os links do casco baixam para 2.75rem, a navegação quebra em linha, as tabelas de dados empilham (`.tabela--empilhada`: cada linha vira um bloco de pares rótulo/valor, sem rolagem horizontal) e os campos do formulário ficam em uma coluna.
