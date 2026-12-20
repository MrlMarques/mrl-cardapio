# MRL Cardápio — Cardápio online com pedidos pelo WhatsApp

**MRL Marques — Sistemas sob medida para a sua empresa**

Cardápio online completo para lanchonete, pizzaria ou restaurante: o cliente
abre o link (bio do Instagram, QR Code da mesa, status do WhatsApp), escolhe
os itens com foto e preço, monta a sacola com adicionais e observação, aplica
cupom, escolhe entrega ou retirada e pagamento — e o pedido chega organizado
no WhatsApp da loja, sem aplicativo para baixar. A loja gerencia tudo por um
painel com senha: itens, adicionais, categorias, pedidos e configurações.

> **Endereços pretendidos após a publicação** (GitHub Pages):
> - Site: https://mrlmarques.github.io/mrl-cardapio/
> - Repositório: https://github.com/MrlMarques/mrl-cardapio
>
> Enquanto a publicação não é concluída, esses endereços podem ainda não
> responder. Este projeto é hospedado somente no GitHub (GitHub Pages).

## Demonstração x sistema real

O projeto tem dois modos, controlados pela constante `URL_PLANILHA` no topo
de `js/app.js`:

| | Demonstração (`URL_PLANILHA` vazio) | Real (`URL_PLANILHA` preenchido) |
|---|---|---|
| Loja | Fictícia **Brasa & Sabor**, 13 itens de exemplo | Itens reais da loja |
| Dados | Isolados no navegador (`localStorage`), selo **DEMONSTRAÇÃO** | Planilha Google da loja, via Apps Script |
| Painel | Abre sem senha, com botão "Restaurar demonstração" | Exige a senha da propriedade `SENHA_CARDAPIO` |
| Pedido | Registrado só no navegador (aparece no painel demo) | Salvo na planilha **antes** de abrir o WhatsApp |
| Salvamento | Não finge salvar de verdade | Se a planilha falhar, avisa e o pedido ainda vai pelo WhatsApp |

Do jeito que está entregue, o projeto abre em **modo demonstração**: é a
vitrine para mostrar a clientes. Para virar o sistema de uma loja de verdade,
siga a instalação abaixo.

## Funcionalidades

### Para o cliente (vitrine)
- Cardápio por categorias (Lanches, Pizzas, Porções, Bebidas, Sobremesas),
  busca pelo nome/descrição e filtro de **Promoções** (preço de/por com % off).
- Itens em **destaque** primeiro, foto, descrição e preço.
- Detalhe do item com **adicionais selecionáveis** (com preço), **observação**
  para a cozinha e **quantidade** — no celular abre como gaveta inferior.
- **Cupom de desconto** configurável (demonstração: `BEMVINDO10`, 10%),
  validado na sacola com mensagem de cupom inválido.
- Sacola com editar (reabre o detalhe preenchido), remover e ajustar
  quantidade; barra fixa da sacola no celular/tablet.
- **Entrega ou retirada**, taxa de entrega configurável, endereço quando é
  entrega, nome e WhatsApp do cliente.
- Pagamento **Pix, cartão ou dinheiro com troco**.
- Subtotal, desconto, taxa e total calculados na hora; **prévia da mensagem**
  antes de abrir o WhatsApp com o pedido formatado.
- **Loja fechada bloqueia o pedido** com aviso claro (o cardápio continua
  visível para consulta).
- Funciona como PWA (instalável na tela de início), mobile-first, sem rolagem
  lateral, campos que não disparam zoom no iPhone e diálogos próprios
  (o `confirm()` nativo não aparece em PWA instalado no iOS).

### Para a loja (painel)
- **Resumo**: pedidos e valor do dia, pedidos novos, itens ativos e itens
  mais pedidos.
- **Pedidos** por status (Novo, Confirmado, Em preparo, Saiu para entrega,
  Concluído, Cancelado), com filtro e mudança de status.
- **Itens**: criar, editar, **pausar/ativar** e excluir; preço promocional,
  destaque, descrição e foto por **upload do aparelho** (recorte quadrado e
  compressão automáticos) ou por URL. Conectado à planilha, o upload vai para
  a pasta do Drive **"MRL Cardápio — Fotos"** e a célula guarda só o link.
- **Adicionais**: criar, editar, pausar e excluir, vinculados a uma
  **categoria** (ex.: bacon extra só nos lanches) ou valendo para **todas as
  categorias**.
- **Categorias**: criar, **renomear** (itens e adicionais acompanham) e
  excluir — ao excluir, os itens vão para **"Outros"** e os adicionais passam
  a valer para todas; **nenhum item é apagado**.
- **Configurações**: nome da loja, WhatsApp, taxa de entrega,
  **aberto/fechado**, cupom e percentual, horário e endereço de retirada.
- IDs estáveis: o ID de item/adicional é gerado na criação e nunca muda nas
  edições — é ele que liga o pedido ao item.

## Fluxo do pedido

1. Cliente monta a sacola e preenche nome, entrega/retirada e pagamento.
2. Toca em enviar e confere a **prévia** da mensagem.
3. No modo real, o pedido é **salvo na planilha** (o Apps Script recalcula
   preços, adicionais, cupom e taxa a partir da planilha — o navegador nunca
   define preço). Se o salvamento falhar, o cliente é avisado e o pedido
   **ainda abre no WhatsApp**, para não perder a venda.
4. O WhatsApp da loja abre com a mensagem pronta; é só o cliente enviar e a
   loja confirmar e preparar. O status é acompanhado no painel.

## Arquitetura

Mesma arquitetura dos outros sistemas MRL Marques, sem mensalidade:

```
Cliente (PWA no GitHub Pages)
   │  lê itens/categorias/adicionais/config · envia pedido
   ▼
Apps Script "MRL Cardápio — Ponte Planilha"  (Web App, LockService)
   │  valida senha do painel · recalcula preços · grava pedido
   ▼
Planilha "MRL Marques — Banco de Dados do Cardápio"  +  Drive (fotos)
```

- **Front-end**: HTML/CSS/JS puro (`index.html`, `js/app.js`), PWA com
  `manifest.json`, `sw.js` (cache versionado) e `icon.svg`. Identidade MRL
  Marques: preto, amarelo/dourado, conectores brancos de circuito, elemento
  hexagonal detalhado e tipografia monoespaçada nos títulos e rótulos.
- **Fotos dos itens de exemplo**: arquivos de texto `assets/*.svg`, com a
  imagem JPEG incorporada em base64 dentro do SVG. Assim o projeto inteiro
  é texto e pode ser publicado no GitHub sem nenhum arquivo binário. As
  fotos são fictícias, reutilizadas da demonstração aprovada da Brasa &
  Sabor — numa loja real, troque pelas fotos dos pratos da própria loja
  pelo painel (upload do aparelho ou URL).
- **Banco de dados**: planilha Google + Apps Script (`apps-script/Codigo.gs`).
  A senha do painel mora na propriedade `SENHA_CARDAPIO` do script, nunca no
  código do site.
- Para cliente pagante, planilha e script ficam na **conta Google do
  cliente**; o site pode ficar no domínio da loja.

## Planilha: abas e colunas

A função `prepararPlanilha()` cria tudo, com cabeçalhos formatados, primeira
linha congelada, larguras ajustadas e os dados de exemplo da Brasa & Sabor.

| Aba | Colunas |
|---|---|
| `Itens` | ID, Nome, Categoria, Preco, PrecoPromocional, Descricao, Foto, Destaque, Ativo, CriadoEm |
| `Categorias` | ID, Nome |
| `Adicionais` | ID, Nome, Preco, Categoria (vazia = todas), Ativo |
| `Pedidos` | ID, Numero, Cliente, Telefone, Entrega, Endereco, Pagamento, Troco, Cupom, Subtotal, Desconto, TaxaEntrega, Total, Status, CriadoEm |
| `ItensPedido` | ID, PedidoId, ItemId, ItemNome, Adicionais, Observacao, Quantidade, PrecoUnitario, Subtotal |
| `Configuracoes` | Chave, Valor (`nomeLoja`, `whatsapp`, `taxaEntrega`, `aberto`, `cupomCodigo`, `cupomPercentual`, `horario`, `endereco`) |

Não edite a coluna **ID** à mão nem duplique IDs: é o ID que liga item,
adicional e pedido, e que o painel usa para encontrar a linha certa.

## Instalação (ligar o modo real)

1. Crie uma planilha Google nova chamada exatamente
   **"MRL Marques — Banco de Dados do Cardápio"**
   (para cliente pagante, na conta Google do cliente).
2. Na planilha, abra **Extensões > Apps Script**, apague o conteúdo e cole o
   arquivo `apps-script/Codigo.gs` inteiro. Renomeie o projeto do Apps
   Script para **"MRL Cardápio — Ponte Planilha"**.
3. Salve e execute a função **`prepararPlanilha()`** uma vez, autorizando
   quando o Google pedir. Ela cria as abas e os itens de exemplo. Não é
   preciso executar nenhuma outra função.
4. Em **Configurações do projeto > Propriedades do script**, crie a
   propriedade **`SENHA_CARDAPIO`** com a senha do painel da loja.
   A senha nunca vai no código do site.
5. Clique em **Implantar > Nova implantação > App da web**:
   - Descrição: **MRL Cardápio v1**
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
6. Copie a URL terminada em **`/exec`** e cole em `URL_PLANILHA`, no topo de
   `js/app.js`. Publique o site atualizado (GitHub Pages). Pronto: o cardápio
   passa a ler da planilha, o painel pede senha e os pedidos são salvos antes
   de abrir o WhatsApp.
7. Entre no painel com a senha e troque nome, WhatsApp, taxa, horário,
   endereço, cupom e os itens de exemplo pelos da loja real.

### Atualizações do Apps Script

Cole o `Codigo.gs` novo no editor, salve e implante como **nova versão da
implantação existente** (Implantar > Gerenciar implantações > editar >
Versão: Nova versão). A URL `/exec` continua a mesma — não crie uma
implantação nova, senão a URL muda e o site precisa ser atualizado junto.
Rode `prepararPlanilha()` de novo só se uma atualização trouxer abas/colunas
novas (ela também migra fotos antigas gravadas dentro da célula para a pasta
do Drive). Ao atualizar o site, suba o número do cache em `sw.js` e o `?v=`
do `js/app.js` no `index.html`.

## Limites honestos

- **Sem pagamento online**: Pix/cartão/dinheiro são só a forma combinada no
  pedido; a cobrança acontece fora do sistema (maquininha, chave Pix etc.).
- **Sem rastreio de entrega** e sem cálculo de taxa por distância: a taxa é
  fixa e configurável.
- **Aberto/fechado é manual** (interruptor no painel); o horário exibido é
  texto informativo, não abre/fecha sozinho.
- **Um cupom por vez**, percentual sobre o subtotal, sem validade nem limite
  de uso.
- **Adicionais por categoria** (ou globais), sem quantidade por adicional:
  cada adicional entra no máximo uma vez por item da sacola.
- **Sem controle de estoque**: item esgotado é pausado no painel.
- A planilha é o banco: funciona muito bem para o volume de uma loja, mas não
  é um banco de dados de alta escala; não apague a pasta
  "MRL Cardápio — Fotos" do Drive, senão as fotos enviadas somem do cardápio.
- No modo demonstração, nada sai do navegador: pedidos e edições são só de
  exemplo e somem ao restaurar a demonstração ou limpar os dados do site.

## Estrutura do projeto

```
mrl-cardapio/
├── index.html            # vitrine + painel (HTML e CSS)
├── js/app.js             # lógica: sacola, cupom, painel, modos demo/real
├── manifest.json         # PWA
├── sw.js                 # service worker (cache versionado)
├── icon.svg              # ícone MRL Marques (hexágono + conectores)
├── assets/               # fotos fictícias dos 13 itens (SVG com JPEG embutido)
│   ├── smash.svg  bacon.svg  chicken.svg  veggie.svg
│   ├── pizza-cal.svg  pizza-mar.svg
│   ├── fries.svg  wings.svg  onion.svg
│   └── suco.svg  milkshake.svg  acai.svg  brownie.svg
├── apps-script/
│   └── Codigo.gs         # ponte com a planilha (colar no Apps Script)
└── README.md
```

## Itens da demonstração (Brasa & Sabor — loja fictícia)

- **Lanches**: Smash Duplo (R$ 38,90 → R$ 32,90), X-Bacon da Casa (R$ 36,90),
  Chicken Crispy (R$ 29,90), Veggie Grill (R$ 27,90)
- **Pizzas**: Pizza de Calabresa (R$ 56,90 → R$ 49,90), Pizza Margherita (R$ 44,90)
- **Porções**: Batata Cheddar & Bacon (R$ 26,90), Frango Crocante (R$ 34,90),
  Anéis de Cebola (R$ 19,90)
- **Bebidas**: Suco de Laranja 500ml (R$ 12,90), Milkshake de Chocolate (R$ 18,90)
- **Sobremesas**: Açaí 500ml (R$ 22,90), Brownie com Sorvete (R$ 19,90)
- Taxa de entrega de exemplo: R$ 6,00 · Cupom: `BEMVINDO10` (10%)

---

**MRL Marques — Sistemas sob medida para a sua empresa**
Quer um cardápio online assim para a sua loja, ou outro sistema sob medida
(agendamento, gerenciamento, orçamentos, catálogo, automações)?
Chama no WhatsApp: **(12) 99142-1077**.
