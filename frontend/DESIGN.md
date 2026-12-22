---
name: Desafio Riple
description: Ferramenta de ordens de serviço em que a OS se lê como uma conta, com números estreitos e pesados escritos direto no papel.
colors:
  casco: "#161a20"
  casco-hover: "#252b34"
  casco-fio: "#2c333d"
  casco-texto: "#ffffff"
  casco-texto-2: "#a9b1bd"
  acao: "#1652c8"
  acao-escura: "#0f43a8"
  acao-texto: "#ffffff"
  papel: "#f4f5f7"
  folha: "#ffffff"
  texto: "#14181f"
  texto-2: "#4a525e"
  texto-3: "#626a76"
  fio: "#dadde3"
  fio-2: "#e8eaee"
  sublinhado: "#b3bac5"
  botao-borda: "#c5cad2"
  botao-borda-hover: "#a6aeb9"
  botao-hover: "#f8f9fb"
  campo-borda: "#858c97"
  campo-borda-hover: "#626a76"
  linha-hover: "#f8f9fb"
  serie-outras: "#7d8694"
  serie-tempo: "#2a3038"
  trilho-borda: "#858c97"
  ativa-ponto: "#2e9e55"
  suspensa-ponto: "#c27c00"
  suspensa-texto: "#8a5300"
  concluida-ponto: "#3a414b"
  atencao: "#c27c00"
  atencao-texto: "#8a5300"
  critico: "#c8281c"
  critico-texto: "#b42318"
  critico-escuro: "#8f1c13"
  critico-fundo: "#fdf3f2"
  critico-borda: "#e3aaa4"
typography:
  numero-xl:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "5rem"
    fontWeight: 820
    lineHeight: 0.84
    letterSpacing: "-0.008em"
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 64"
  numero-lg:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "4.25rem"
    fontWeight: 780
    lineHeight: 0.9
    letterSpacing: "-0.005em"
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 66"
  numero-md:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "3.5rem"
    fontWeight: 780
    lineHeight: 0.9
    letterSpacing: "-0.005em"
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 66"
  numero-sm:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 780
    lineHeight: 1
    letterSpacing: "-0.005em"
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 66"
  numero-unidade:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 640
    lineHeight: 1
    fontVariation: "'wdth' 70"
  numero-tabela:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 780
    lineHeight: 1
    letterSpacing: "-0.005em"
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 66"
  marca:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 780
    lineHeight: 1.1
    letterSpacing: "-0.012em"
    fontVariation: "'wdth' 122"
  titulo:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "2.125rem"
    fontWeight: 760
    lineHeight: 1.05
    letterSpacing: "-0.022em"
    fontVariation: "'wdth' 112"
  secao:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.96875rem"
    fontWeight: 680
    lineHeight: 1.25
    letterSpacing: "-0.006em"
    fontVariation: "'wdth' 110"
  corpo:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 420
    lineHeight: 1.45
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 100"
  dado:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 460
    lineHeight: 1.45
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 92"
  botao:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 580
    lineHeight: 1
    fontVariation: "'wdth' 100"
  rotulo:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.45
  apoio:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 420
    lineHeight: 1.45
  cabecalho-tabela:
    fontFamily: "'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 620
    lineHeight: 1.45
    letterSpacing: "0.05em"
rounded:
  nav: "3px"
  controle: "4px"
  folha: "4px"
spacing:
  esp-1: "0.25rem"
  esp-2: "0.5rem"
  esp-3: "0.75rem"
  esp-4: "1rem"
  esp-5: "1.25rem"
  esp-6: "1.5rem"
  esp-7: "1.75rem"
  esp-8: "2rem"
  esp-10: "2.5rem"
  esp-11: "2.75rem"
  esp-14: "3.5rem"
components:
  botao:
    backgroundColor: "{colors.folha}"
    textColor: "{colors.texto}"
    typography: "{typography.botao}"
    rounded: "{rounded.controle}"
    padding: "0 1rem"
    height: "2.375rem"
  botao-hover:
    backgroundColor: "{colors.botao-hover}"
  botao-principal:
    backgroundColor: "{colors.acao}"
    textColor: "{colors.acao-texto}"
    typography: "{typography.botao}"
    rounded: "{rounded.controle}"
    padding: "0 1rem"
    height: "2.375rem"
  botao-principal-hover:
    backgroundColor: "{colors.acao-escura}"
  botao-perigo:
    backgroundColor: "{colors.folha}"
    textColor: "{colors.critico-texto}"
    typography: "{typography.botao}"
    rounded: "{rounded.controle}"
    padding: "0 1rem"
    height: "2.375rem"
  botao-perigo-hover:
    backgroundColor: "{colors.critico-fundo}"
  botao-perigo-cheio:
    backgroundColor: "{colors.critico-texto}"
    textColor: "{colors.acao-texto}"
    typography: "{typography.botao}"
    rounded: "{rounded.controle}"
    padding: "0 1rem"
    height: "2.375rem"
  botao-perigo-cheio-hover:
    backgroundColor: "{colors.critico-escuro}"
  botao-compacto:
    padding: "0 0.75rem"
    height: "2rem"
  campo:
    backgroundColor: "{colors.folha}"
    textColor: "{colors.texto}"
    typography: "{typography.corpo}"
    rounded: "{rounded.controle}"
    padding: "0 0.75rem"
    height: "2.375rem"
  campo-desabilitado:
    backgroundColor: "{colors.papel}"
    textColor: "{colors.texto-3}"
  seletor:
    backgroundColor: "{colors.folha}"
    textColor: "{colors.texto}"
    rounded: "{rounded.controle}"
    padding: "0 2.125rem 0 0.75rem"
    height: "2.125rem"
  casco:
    backgroundColor: "{colors.casco}"
    textColor: "{colors.casco-texto}"
    typography: "{typography.marca}"
    padding: "1.375rem 0.875rem 1.25rem"
    width: "14.25rem"
  casco-link:
    textColor: "{colors.casco-texto}"
    rounded: "{rounded.nav}"
    padding: "0 0.75rem"
    height: "2.5rem"
  casco-link-hover:
    backgroundColor: "{colors.casco-hover}"
  casco-link-ativo:
    backgroundColor: "{colors.acao}"
    textColor: "{colors.acao-texto}"
  aba:
    textColor: "{colors.texto-2}"
    typography: "{typography.corpo}"
    padding: "0 0.875rem"
    height: "3.25rem"
  aba-ativa:
    textColor: "{colors.texto}"
  folha:
    backgroundColor: "{colors.folha}"
    rounded: "{rounded.folha}"
  tabela-cabecalho:
    textColor: "{colors.texto-2}"
    typography: "{typography.cabecalho-tabela}"
    padding: "0 0.75rem"
    height: "2.25rem"
  tabela-linha:
    textColor: "{colors.texto}"
    typography: "{typography.corpo}"
    padding: "0 0.75rem"
    height: "2.9375rem"
  tabela-linha-hover:
    backgroundColor: "{colors.linha-hover}"
  barra:
    backgroundColor: "{colors.folha}"
    height: "0.875rem"
    width: "100%"
  barra-parte:
    backgroundColor: "{colors.acao}"
  barra-parte-outras:
    backgroundColor: "{colors.serie-outras}"
  barra-tempo-parte:
    backgroundColor: "{colors.serie-tempo}"
  barra-fina:
    height: "0.625rem"
  barra-grossa:
    height: "1.125rem"
  situacao-ativa:
    backgroundColor: "{colors.ativa-ponto}"
    size: "9px"
  situacao-suspensa:
    backgroundColor: "{colors.suspensa-ponto}"
    size: "9px"
  situacao-concluida:
    backgroundColor: "{colors.concluida-ponto}"
    size: "9px"
  situacao-cancelada:
    backgroundColor: "{colors.folha}"
    textColor: "{colors.texto-2}"
    size: "9px"
  amostra:
    backgroundColor: "{colors.acao}"
    size: "12px"
  alerta-erro:
    backgroundColor: "{colors.critico-fundo}"
    textColor: "{colors.critico-texto}"
    rounded: "{rounded.controle}"
    padding: "0.75rem 1rem"
  confirmacao:
    textColor: "{colors.texto}"
    rounded: "{rounded.controle}"
    padding: "0.75rem 1rem"
  vazio:
    backgroundColor: "{colors.folha}"
    textColor: "{colors.texto}"
    rounded: "{rounded.folha}"
    padding: "2rem 1.5rem"
---

# Design System: Desafio Riple

## Overview

**Creative North Star: "A Conta no Papel"**

A OS se lê como uma conta: horas alocadas, consumidas e saldo, e quanto do prazo já passou. Os números são a voz da tela. Vão em Archivo estreita e pesada, grandes, escritos direto no papel branco frio, sem caixa, sem ícone e sem fundo. Em volta deles fica uma ferramenta de trabalho comum e densa: casco lateral grafite, uma única folha branca para a tabela, fios finos no lugar de caixas e o cobalto usado na conta certa.

A primeira versão (petróleo, fonte do sistema, selos de situação) era, nas palavras do Fabio, "sem graça, sem sal". Ele escolheu a direção "muito prático e funcional" e pediu "um design mais ousado, com outras tipografias, sem esses 'retângulos' com cara de IA nas métricas das OS". Por isso o ousado mora na tipografia, não no layout. A estrutura é a de qualquer ferramenta de gestão (casco, tabela, formulário em grupos), e o eixo de largura da Archivo faz o trabalho de hierarquia que outros sistemas fazem com cartões, cores e ícones.

Rejeições confirmadas: cartões de métrica e a cara de painel genérico de IA; rosa ("não gostei desse rosa"); a identidade anterior em petróleo. O tema é claro, pela cena de uso descrita no `PRODUCT.md`.

**Key Characteristics:**
- Uma família só, Archivo variável, com a largura (`font-stretch`) como eixo de hierarquia.
- Números estreitos e pesados direto no papel, com a unidade menor ao lado e o rótulo em tinta de apoio.
- Casco lateral grafite, papel branco frio e uma folha branca só, a da tabela.
- Cobalto só na ação principal, na seleção, no consumido e no que é "esta OS".
- Fios de 1px separam seções e colunas; barras retas, sem raio, sobre trilho branco contornado.
- Situação como quadradinho de cor mais texto; tudo plano, sem sombra.

## Colors

Grafite e cobalto sobre papel frio: neutros levemente azulados e quase sem croma, um azul de ação saturado e contado, e cores de estado que só aparecem como marca pequena ou como texto.

Os nomes do frontmatter são as variáveis de `src/styles/_tokens.scss` sem o prefixo `--cor-` (`acao` é `var(--cor-acao)`). Duas variáveis do código são apelidos e não entram no frontmatter: `--cor-serie-consumo` aponta para `--cor-acao` e `--cor-trilho` aponta para `--cor-folha`. Use os apelidos nas barras e amostras, para que a série possa mudar sem mexer na ação.

### Primary
- **Cobalto** (#1652c8): ação principal ("Nova OS", "Salvar OS", "Concluir"), link ativo do casco, traço e contagem da aba ativa, anel de foco, cursor de texto, seleção de texto, `accent-color` e hover de link. Nas barras e nos números, é o que foi consumido e a parte "esta OS". Tem 6,26:1 sobre o papel, e o branco sobre ele tem 6,83:1.
- **Cobalto Fundo** (#0f43a8): hover do botão principal.

### Secondary
- **Grafite do Casco** (#161a20): o trilho lateral inteiro, até o pé da página. Também é o fundo das iniciais de pessoa alocada.
- **Grafite Aceso** (#252b34): hover dos links do casco.
- **Fio do Casco** (#2c333d): fio acima da data de hoje e barra de rolagem do casco.
- **Névoa do Casco** (#a9b1bd): texto secundário no casco, como o rótulo "Hoje" (8,07:1 sobre o grafite).

### Neutral
- **Papel Frio** (#f4f5f7): fundo de trabalho. Resumo, gráficos, par prazo x saldo, vínculos e a tabela de partes do detalhe ficam nele.
- **Folha Branca** (#ffffff): a folha da tabela, campos, botões normais e o trilho vazio das barras.
- **Tinta** (#14181f): texto principal, contorno da confirmação, fio de total do formulário e marca tracejada "hoje" (16,31:1 sobre o papel).
- **Tinta de Apoio** (#4a525e): rótulos de número, meta de seção, cabeçalho de tabela, abas inativas e ajuda de campo (7,24:1).
- **Tinta Apagada** (#626a76): placeholder, eixos de gráfico, contagem de aba inativa, traço de "sem valor" e texto de campo desabilitado (5,01:1). Também é o hover da borda de campo.
- **Fio** (#dadde3): borda da folha, fios de seção e de coluna, fio sob o cabeçalho da tabela.
- **Fio Claro** (#e8eaee): divisória entre linhas de tabela e de listas, linhas de grade do gráfico e linhas do esqueleto.
- **Sublinhado** (#b3bac5): sublinhado de link em repouso e o traço da hachura de horas devolvidas.
- **Borda de Botão** (#c5cad2, hover #a6aeb9) e **Névoa de Hover** (#f8f9fb): contorno e hover do botão normal; a mesma névoa é o hover da linha de tabela.
- **Borda de Campo** (#858c97): contorno de campo e seletor (3,11:1 sobre o papel). O mesmo valor contorna o trilho vazio das barras (3,39:1 sobre a folha).
- **Cinza de Outras OS** (#7d8694): série "outras OS" nas barras de partes do contrato e da ESP.
- **Grafite do Tempo** (#2a3038): série de prazo decorrido. O prazo é informação neutra e nunca ganha cor de alerta.

### Estado
- **Verde Ativa** (#2e9e55), **Âmbar Suspensa** (#c27c00, texto #8a5300) e **Grafite Concluída** (#3a414b): o quadradinho de situação. Cancelada não tem cor: quadradinho branco contornado em #858c97 e texto em tinta de apoio. Os pontos passam 3:1 sobre o papel.
- **Atenção** (#c27c00, texto #8a5300): alerta de consumo a partir de 70% das horas, só para OS ativa.
- **Crítico** (#c8281c): borda de campo inválido, contorno da confirmação de perigo e ponto de serviço "fora do ar".
- **Texto Crítico** (#b42318): mensagem de erro, asterisco de obrigatório, texto e fundo dos botões de perigo, percentual e saldo críticos (6,03:1 sobre o papel). O hover do perigo cheio é #8f1c13.
- **Faixa de Erro** (fundo #fdf3f2, borda #e3aaa4): a faixa de erro e o hover do botão de perigo. É o único fundo tingido de estado no sistema.

### Named Rules
**The Cobalto Contado Rule.** O cobalto tem quatro papéis e nenhum outro: ação principal, seleção e foco, o que foi consumido, e o que é "esta OS". Teste: um elemento azul que não é a ação principal, não está selecionado nem focado e não mede consumo nem "esta OS" está errado.

**The Cor Só Reforça Rule.** Situação, alerta e estado de serviço sempre têm texto. A cor entra como marca pequena (quadradinho de 9px, amostra de 12px, ícone) ou tingindo o próprio texto, nunca como fundo, exceto na faixa de erro.

**The Hex Só no Token Rule.** Nenhuma cor hexadecimal fora de `src/styles/_tokens.scss`: o resto usa `var(--cor-...)`. A única exceção no build é a seta do select, um data-URI em `_campo.scss` que não lê variáveis e repete a tinta de apoio (`%234a525e`).

## Typography

**Display Font:** Archivo Variable (`@fontsource-variable/archivo/wdth`, eixos de peso 100 a 900 e de largura 62% a 125%), com fallback `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`. É uma grotesca de largura variável: estreita e pesada, vira número de placar; um pouco larga, vira título e marca.

**Body Font:** a mesma Archivo, em largura normal e peso 420. Não há segunda família nem fonte monoespaçada.

A largura vem dos tokens `--largura-*` aplicados por `font-stretch`: estreita 66%, dado 92%, normal 100%, seção 110%, título 112% e marca 122%. Os pesos vêm de `--peso-*`: leve 300, texto 420, médio 540, forte 640, título 760 e número 780. A interface é compacta (de 0.6875rem a 1.375rem) e os números saltam para 1.625rem, 3.5rem, 4.25rem e 5rem: um salto de registro, não uma razão de escala. Horas, reais e datas saem formatados em pt-BR pelas funções de `src/app/formatacao.ts` ("747,25 h", "R$ 12.580,00", "31/12/2026"); o número grande recebe o valor sem unidade e escreve a unidade à parte.

### Hierarchy
- **Display** (820, 5rem, 0.84, -0.008em, largura 64%): o título do detalhe, "OS 2/2026", com o "OS" em peso 300 e o número pesado. Desce para 3.5rem abaixo de 48rem.
- **Número grande** (780, 4.25rem / 3.5rem / 1.625rem, 0.9, largura 66%): linha de resumo da lista (com `clamp(2.75rem, 6cqi, 4.25rem)`), par prazo x saldo do detalhe, horas por item e total da OS. A unidade vem ao lado em 640 e largura 70% (1.75rem, 1.5rem ou 1rem); o rótulo vem depois, em 0.9375rem, peso 460 e tinta de apoio. Abaixo de 48rem o valor desce para 3rem e 2.75rem.
- **Número curto** (780, 1.1875rem, 1, largura 66%): número da OS na tabela e no gráfico. A mesma voz, em outros tamanhos, escreve o percentual (1.375rem), a contagem por situação (1.875rem), a contagem da aba (1.0625rem, peso 760), a data do casco (1.375rem, peso 720) e o número no título "Editar OS" (1.32em).
- **Headline** (760, 2.125rem, 1.05, -0.022em, largura 112%): o `h1` de cada página, com `text-wrap: balance`.
- **Title** (680, 0.96875rem, 1.25, -0.006em, largura 110%): `h2` de seção e `legend` de grupo. A frase do estado vazio e o nome do serviço usam a mesma largura em 1.1875rem.
- **Marca** (780, 1.1875rem, 1.1, -0.012em, largura 122%): "Desafio Riple" no topo do casco.
- **Body** (420, 0.875rem, 1.45, largura 100%): texto, células e abas. Textos corridos ficam entre 60ch e 70ch.
- **Dado** (460, 0.875rem, largura 92%): células numéricas de tabela, alinhadas à direita.
- **Label** (600, 0.8125rem): rótulo de campo. O texto de apoio (ajuda, eixos, `small`) usa 0.75rem.
- **Cabeçalho de tabela** (620, 0.6875rem, 0.05em, caixa alta): só no `th` de coluna e no rótulo que o substitui na tabela empilhada.

### Named Rules
**The Largura É a Voz Rule.** A hierarquia sai do eixo de largura antes da cor: números a 66% (o título da OS a 64%), dados a 92%, interface a 100%, seções a 110%, `h1` a 112%, marca a 122%. A largura vai sempre por `font-stretch` com os tokens `--largura-*`, nunca por `font-variation-settings` nem por outra família.

**The Número no Papel Rule.** O número grande vai direto no papel: valor, unidade menor e rótulo em tinta de apoio, na mesma linha de base. Sem caixa, sem fundo, sem ícone, sem seta de tendência.

**The Tabular Sempre Rule.** `font-variant-numeric: tabular-nums` está no `body` e vale para tudo, inclusive campos. Coluna de número alinha à direita.

## Layout

O app é uma grade de duas colunas (`.aplicacao`): o casco com 14.25rem e o conteúdo em `minmax(0, 1fr)`, com altura mínima de 100dvh. O casco é fixo (sticky) na altura da janela, e a coluna fica grafite até o pé da página por um fundo de parada dura no contêiner. O conteúdo (`.conteudo`) tem no máximo 100rem e respiro de 1.75rem em cima, 2.75rem dos lados e 2rem embaixo.

O espaçamento tem base de 4px (`--esp-*`). Mais espaço acima do título do que abaixo: seção com 1.75rem acima e cabeçalho de seção com 0.875rem abaixo; cabeçalho de página com 1.25rem abaixo; grupo de formulário com 2rem entre grupos, fio em cima e 1rem até a legenda. Quando duas partes ficam lado a lado, um fio vertical de altura inteira as separa: vão de 3.5rem e 2.5rem de recuo depois do fio (lista: gráfico em `1fr` e "Por situação" em 20.625rem; detalhe: prazo x consumo em `1.32fr` e horas por item em `1fr`). Ao empilhar, o fio vira horizontal.

A densidade é de ferramenta: linha de tabela com 2.9375rem (47px), cabeçalho de tabela com 2.25rem, controle com 2.375rem e controle compacto com 2rem. As células têm 0.75rem de respiro lateral, e a primeira e a última têm 1rem. O formulário usa grupos de duas colunas de campos (vão de 1rem por 1.5rem). Com 60rem ou mais de contêiner, a legenda do grupo vai para uma coluna de 12rem à esquerda, com 2.5rem de vão.

Pontos de quebra: 48rem é o principal (o casco vira barra no topo, com marca e data na primeira linha e navegação na segunda; o conteúdo fica com 1rem de respiro lateral; tabelas de dados empilham; grupos ficam em uma coluna). O detalhe empilha a primeira linha em 75rem. As telas usam consultas de contêiner para se ajustar à largura da área e não à da janela: lista em 62rem e 46rem, formulário em 60rem e 66rem, conta do detalhe em 30rem.

## Elevation & Depth

O sistema é plano: não há `box-shadow` em nenhum lugar do build. A profundidade vem de duas camadas tonais, o papel frio e a folha branca contornada por fio de 1px. O casco grafite é a terceira massa, ao lado do conteúdo e não acima dele.

**Shadow Vocabulary:** nenhuma sombra. A única separação de plano é a borda de 1px (`--cor-fio` na folha, bordas de controle nos botões e campos).

### Named Rules
**The Uma Folha Rule.** Só a tabela ganha folha branca contornada (`.folha`, `.tabela-rolagem`), junto com os estados que tomam o lugar dela (esqueleto e vazio). Resumo, gráficos, par prazo x saldo, vínculos e a tabela de partes do detalhe ficam no papel.

**The Fio no Lugar da Caixa Rule.** Seções e grupos se separam por espaço e por fios de 1px que cortam a largura toda; colunas lado a lado, por um fio vertical de altura inteira. Nunca por cartão.

## Shapes

Os raios são pequenos e retos: 3px no link do casco, 4px nos controles (botões, campos, seletor, faixa de erro, confirmação) e 4px na folha (folha, rolagem da tabela, esqueleto, vazio). O que é desenho de dado não tem raio: barras e suas partes, o quadradinho de situação (9px), as amostras de legenda (12px), as linhas do esqueleto, o traço da aba ativa (3px) e o traço de prazo (3px). O único círculo do sistema é o das iniciais de pessoa alocada (1.625rem, fundo grafite).

As bordas são sempre de 1px e cheias: fio na folha e nas seções, borda de botão, borda de campo, tinta na confirmação, vermelho crítico na confirmação de perigo, tinta no fio de total do formulário. A exceção é a marca "hoje" do prazo x consumo, um traço tracejado de 1.5px em tinta que atravessa as duas barras.

A barra é um trilho branco com contorno de 1px num pseudo-elemento por baixo, e as partes preenchidas cobrem o contorno. Quando a OS é cancelada, o trilho das horas por item vira hachura a -45 graus (traço de 1px em #b3bac5 a cada 5px sobre #e8eaee), com contorno em fio.

### Named Rules
**The Barra Reta Rule.** Barras, partes, quadradinhos e amostras não têm raio, e o trilho vazio é branco contornado, nunca cinza preenchido.

## Components

### Buttons
Retângulos baixos e firmes, com ícone de traço antes do texto quando a ação cria ("Nova OS", "Adicionar item").
- **Forma:** `.botao` com 2.375rem de altura, 1rem de respiro lateral, raio de 4px, peso 580, ícone de 1rem a 0.5rem do texto. Serve em `<button>` e em `<a>`.
- **Normal:** folha branca, borda #c5cad2, texto em tinta; no hover, fundo #f8f9fb e borda #a6aeb9.
- **Principal** (`.botao--principal`): cobalto com texto branco; hover em #0f43a8. É o botão de "Nova OS", "Salvar OS" e "Concluir".
- **Perigo** (`.botao--perigo`): folha, borda #e3aaa4 e texto #b42318; hover com fundo #fdf3f2 e borda #c8281c. **Perigo cheio** (`.botao--perigo-cheio`): fundo #b42318 e texto branco, só dentro da confirmação de ação destrutiva; hover #8f1c13.
- **Compacto** (`.botao--compacto`): 2rem de altura, 0.75rem de respiro, 0.8125rem, para ações dentro da tabela.
- **Estados:** o hover só reage quando o botão está habilitado; desabilitado (`disabled` ou `aria-disabled="true"`) fica a 50% de opacidade com `cursor: not-allowed`; ocupado (`aria-busy="true"`) usa `cursor: progress`; foco com o anel global de 2px em cobalto e 2px de afastamento. Cor, fundo e borda transitam em 140ms.

### Inputs
Campos brancos com borda média e rótulo sempre visível em cima.
- **Campo** (`.campo`): rótulo em 0.8125rem/600 com asterisco em texto crítico nos obrigatórios; controle com 2.375rem, borda #858c97, raio de 4px e 0.75rem de respiro; ajuda em 0.75rem e tinta de apoio; erro embaixo em 0.8125rem/540 e texto crítico, ligado por `aria-describedby`.
- **Estados:** placeholder em tinta apagada; hover com borda #626a76; foco com borda e anel de 2px em cobalto a 1px; inválido (`aria-invalid="true"`) com borda #c8281c; desabilitado com fundo de papel, borda #c5cad2 e texto em tinta apagada. Campo numérico (`.campo__controle--numero`) alinha à direita.
- **Select:** sem aparência nativa, seta de traço (SVG em data-URI) a 0.625rem da borda e 2.125rem de respiro à direita. Textarea com no mínimo 6rem.
- **Seletor solto** (`.seletor`): o filtro de projeto na barra da tabela e o "Alocar pessoa" na linha, com 2.125rem e 0.84375rem (`.seletor--compacto`: 2rem e 0.8125rem).

### Navigation
- **Casco** (`.casco`): trilho grafite com a marca no topo (largura 122%), os links ("Ordens de serviço", "Situação dos serviços") e, no pé, separado por um fio, o rótulo "Hoje" e a data em número estreito. Não há bloco de usuário. Link com 2.5rem de altura, raio de 3px e peso 500; hover em #252b34; ativo (`aria-current="page"`) com fundo cobalto, texto branco e peso 640. O anel de foco no casco é branco. Abaixo de 48rem vira barra no topo, com links de 2.75rem.
- **Trilha** (`.trilha`): substitui o "voltar". Fica em 0.8125rem e tinta de apoio, com seta de traço de 0.875rem entre os níveis e a página atual em tinta, peso 560 e `aria-current`.
- **Abas** (`.abas`): filtros de situação dentro da barra da folha, com 3.25rem de altura e contagem em número estreito. A aba ativa (`aria-current`, `aria-pressed` ou `aria-selected`) fica em tinta e peso 640, com contagem em cobalto e um traço reto de 3px em cobalto na base. O foco vai para dentro (-2px).

### Tables
A folha é o único contêiner branco; a tabela é real, com `<caption>` e `th scope="col"`.
- **Folha** (`.folha`): fundo branco, fio de 1px e raio de 4px. A barra de ferramentas (`.folha__ferramentas`, mínimo de 3.25rem, fio embaixo) leva as abas à esquerda e o seletor à direita.
- **Tabela** (`.tabela` dentro de `.tabela-rolagem`, que rola na horizontal e tem `role="region"`, `tabindex="0"` e `aria-label`): cabeçalho em 0.6875rem/620, caixa alta, tracking de 0.05em e tinta de apoio, com fio embaixo; linhas de 2.9375rem com divisória em fio claro e hover em #f8f9fb; segunda linha da célula em `small` (0.75rem, tinta de apoio); colunas `.numero` à direita, a 92% de largura e peso 460.
- **Empilhada** (`.tabela--empilhada`): abaixo de 48rem cada linha vira um bloco e cada célula um par rótulo/valor, com o rótulo vindo de `data-rotulo` no mesmo desenho do cabeçalho. A primeira célula, sem rótulo, vira o título do bloco. Leva `role` explícito para não perder a semântica.

### Número estreito (Signature Component)
A voz do sistema: o número estreito e pesado ao lado da barra reta.
- **Número grande** (`.numero-grande`): valor, unidade e rótulo em linha de base comum, sem quebra. Tamanhos: padrão (4.25rem), `--medio` (3.5rem) e `--pequeno` (1.625rem). Cores: `--consumo` em cobalto, `--atencao` em #8a5300 e `--critico` em #b42318; saldo de OS sem trabalho em tinta de apoio.
- **Título da OS** (`.titulo-os`): "OS" em peso 300 e o número em 820, com a situação ao lado na linha de base.
- **Número curto** (`.numero-estreito`): o mesmo desenho dentro de texto, tabela, aba e casco.

### Barra reta (Signature Component)
Dado desenhado, sempre acompanhado do número em texto ou com `role="img"` e `aria-label` completo.
- **Barra** (`.barra`): trilho branco contornado; alturas fina (0.625rem), padrão (0.875rem) e grossa (1.125rem). Partes (`.barra__parte`) em cobalto, `--outras` em #7d8694 e `.barra--tempo` em grafite #2a3038.
- **Horas por OS** (lista): uma linha por OS, com o link do número à esquerda, a anotação em cima (percentual consumido, prazo decorrido, avisos) e a barra embaixo, medida contra uma escala comum com linhas de grade em fio claro. O prazo decorrido é um traço grafite de 3px logo abaixo da barra.
- **Prazo x consumo** (detalhe): duas barras grossas (prazo em grafite, horas em cobalto) com a marca tracejada "hoje" atravessando as duas, e o percentual em número estreito à direita.
- **Chave** (`.chave`): amostra quadrada de 12px mais texto curto em 0.78125rem e tinta de apoio. O trilho vazio aparece como amostra branca contornada, e o prazo como traço de 3px.

### Situação
Quadradinho mais texto, nunca selo. `.situacao` leva um quadrado de 9px sem raio antes do nome por extenso, em peso 540: Ativa em verde, Suspensa em âmbar, Concluída em grafite e Cancelada com quadradinho branco contornado e texto em tinta de apoio. A tela de serviços reusa o desenho com "Respondendo" (verde), "Fora do ar" (vermelho crítico no ponto e no texto) e "Desconhecido" (como cancelada).

### Aviso e faixa de erro
- **Aviso** (`.aviso`): ícone de alerta mais texto na cor do estado (0.84375rem/560), sem caixa. O texto diz o motivo ("Restam 4,00 h"). Variante `--compacto` em 0.8125rem dentro de gráfico e célula. Prazo não gera aviso.
- **Faixa de erro** (`.alerta.alerta--erro`, `role="alert"`): borda inteira de 1px em #e3aaa4, fundo #fdf3f2, raio de 4px e 0.75rem por 1rem de respiro, com ícone, mensagem da API (até 70ch) e a ação de recuperação ("Tentar de novo").

### Confirmação
Pergunta no lugar, sem modal e sem `confirm()`. `.confirmacao` é uma faixa contornada em tinta (`--perigo`: contorno em #c8281c), com raio de 4px, a pergunta em peso 600 e as ações logo depois dela. Recebe o foco (`tabindex="-1"`) ao abrir, e o foco volta à origem ao fechar.

### Estados de carregamento e vazio
- **Esqueleto** (`.esqueleto`): ocupa o lugar da folha, com linhas de 1.125rem em fio claro (larguras alternando 92%, 78% e 100%) pulsando até 45% de opacidade em 1.2s, e "Carregando..." oculto para leitor de tela.
- **Vazio** (`.vazio`): na folha, com 2rem por 1.5rem de respiro, a frase do estado (1.1875rem/700, largura 110%), uma linha que ensina o próximo passo (até 60ch) e a ação principal.

### Grupo de formulário
`fieldset.grupo` sem caixa: fio de 1px em cima, `legend` no desenho de título de seção e campos em duas colunas. A descrição do grupo (`.grupo__descricao`, 0.8125rem, até 65ch) explica uma trava, como "Há pessoas alocadas nesta OS". O fim do formulário traz o erro do servidor logo acima das ações, separado por um fio.

### Ícone
Componente `Icone` (`<svg appIcone="mais|alerta|pausa|seta">`): SVG desenhado à mão numa grade de 24, traço de 1,8 com pontas e junções redondas, em `currentColor`, com 1rem (0.875rem nos contextos compactos). É decorativo (`aria-hidden`), e o texto ao lado diz o que ele quer dizer.

### Pessoa alocada
Iniciais num círculo grafite de 1.625rem (0.6875rem, peso 640, largura 90%) seguidas do nome em peso 540, com "Remover" em botão compacto ao lado.

## Do's and Don'ts

### Do:
- **Do** escrever todo número da conta (horas, saldo, percentual, número da OS, contagem) em Archivo a 66% de largura e peso 780, com a unidade menor ao lado e o rótulo em tinta de apoio (#4a525e), direto no papel.
- **Do** usar cobalto (#1652c8) só na ação principal, na seleção e no foco, no consumido e no que é "esta OS".
- **Do** dizer a situação com o quadradinho de 9px mais o nome por extenso, e o alerta com ícone mais texto que dá o motivo.
- **Do** separar seções com espaço (1.75rem acima) e fio de 1px (#dadde3), e colunas lado a lado com um fio vertical de altura inteira.
- **Do** desenhar barras retas sobre trilho branco contornado em #858c97, com o número sempre em texto ao lado ou `role="img"` com `aria-label` completo.
- **Do** confirmar mudança de situação e remoção no lugar, com `.confirmacao` e o foco indo para a faixa.
- **Do** manter `tabular-nums` e alinhar à direita toda coluna numérica, e empilhar tabelas de dados abaixo de 48rem com `.tabela--empilhada`.
- **Do** desenhar ícones no componente `Icone` (grade de 24, traço de 1,8, `currentColor`), sempre com texto ao lado.

### Don't:
- **Don't** pôr métrica em cartão: nada dos "'retângulos' com cara de IA nas métricas das OS". Número grande não ganha caixa, fundo, ícone nem seta de tendência.
- **Don't** usar rosa nem trazer de volta o petróleo, a fonte do sistema e os selos da primeira versão, "sem graça, sem sal".
- **Don't** abrir uma segunda folha branca: resumo, gráficos, vínculos e partes ficam no papel (#f4f5f7).
- **Don't** usar sombra; a única separação de plano é a borda de 1px.
- **Don't** arredondar barras, partes, quadradinhos e amostras, nem preencher o trilho vazio de cinza.
- **Don't** pintar o prazo com cor de alerta: o prazo decorrido é grafite (#2a3038) e informação neutra.
- **Don't** pôr rótulo pequeno em caixa alta acima de título; a caixa alta de 0.6875rem com 0.05em de tracking é só do cabeçalho de coluna e do rótulo da tabela empilhada.
- **Don't** pôr tarja colorida num lado de caixa arredondada; os fios verticais do sistema são divisórias de coluna no papel, de altura inteira, em #dadde3.
- **Don't** usar gradiente como cor ou brilho; os dois do build são estrutura (o fundo de parada dura da coluna do casco) e padrão (a hachura de horas devolvidas).
- **Don't** usar modal nem `confirm()` para confirmar.
- **Don't** usar glifo Unicode ou emoji como ícone, nem uma segunda família tipográfica ou monoespaçada.
- **Don't** escrever cor hexadecimal fora de `src/styles/_tokens.scss`.
