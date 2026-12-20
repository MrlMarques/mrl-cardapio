'use strict';
/* MRL Cardápio — Cardápio online com pedidos pelo WhatsApp (MRL Marques)
   Vitrine pública + sacola + pedido pelo WhatsApp + painel da loja.

   DOIS MODOS:
   - DEMONSTRAÇÃO (URL_PLANILHA vazio): loja fictícia Brasa & Sabor, dados
     isolados neste navegador (localStorage), painel aberto sem senha,
     selo de demonstração. Nada é salvo em planilha de verdade.
   - REAL (URL_PLANILHA preenchido): itens/categorias/adicionais/config vêm
     da planilha Google via Apps Script; o painel exige a senha guardada na
     propriedade SENHA_CARDAPIO do script (nunca no código do site); cada
     pedido é salvo na planilha antes de abrir o WhatsApp — se a planilha
     falhar, o cliente é avisado e o pedido ainda vai pelo WhatsApp.

   TODO para ligar o modo real: cole abaixo a URL /exec da implantação do
   Apps Script (apps-script/Codigo.gs) na planilha da loja. */
const URL_PLANILHA = 'https://script.google.com/macros/s/AKfycbx8kCXfarsWKW-nuDihnQ49aiLXa2Z4wZvXmHtpCkmjU6t9cFdgGkFlxpFNoW7yj6mJ/exec';
const WHATSAPP_MRL = '5512991421077';
const CHAVE_DEMO = 'mrl-cardapio-demo-v1';
const CHAVE_SACOLA = 'mrl-cardapio-sacola-v1';
const STATUS_PEDIDO = ['Novo', 'Confirmado', 'Em preparo', 'Saiu para entrega', 'Concluído', 'Cancelado'];
const FOTO_PADRAO = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><rect width="800" height="800" fill="#0a0a0c"/>' +
  '<polygon points="400,180 590,290 590,510 400,620 210,510 210,290" fill="none" stroke="#f5c518" stroke-width="12"/>' +
  '<text x="400" y="415" text-anchor="middle" font-family="monospace" font-size="54" font-weight="bold" fill="#f5c518">SEM FOTO</text></svg>');

const $ = (id) => document.getElementById(id);
const demo = () => !URL_PLANILHA;
const moeda = (v) => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const hojeISO = () => new Date().toISOString().slice(0, 10);
const novoId = (p) => p + '-' + Date.now() + '-' + Math.floor(Math.random() * 100000);
const precoFinal = (i) => (Number(i.precoPromo) > 0 && Number(i.precoPromo) < Number(i.preco)) ? Number(i.precoPromo) : Number(i.preco);
const fotoSrc = (i) => (i && i.foto) ? i.foto : FOTO_PADRAO;
const lojaAberta = () => estado.config.aberto !== false && String(estado.config.aberto).toLowerCase() !== 'não' && String(estado.config.aberto).toLowerCase() !== 'nao';

/* Confirmação com diálogo próprio: o confirm() nativo não aparece em
   PWA instalado na tela de início do iOS (retorna falso sem mostrar nada),
   o que deixava os botões de excluir "mortos" no iPhone. */
function confirmarAcao(texto, rotuloOk) {
  return new Promise((resolve) => {
    const dlg = $('dlg-confirmar');
    $('confirmar-texto').textContent = texto;
    $('confirmar-ok').textContent = rotuloOk || 'Excluir';
    const limpar = () => {
      $('confirmar-ok').onclick = null;
      $('confirmar-cancelar').onclick = null;
      dlg.oncancel = null;
    };
    $('confirmar-ok').onclick = () => { limpar(); dlg.close(); resolve(true); };
    $('confirmar-cancelar').onclick = () => { limpar(); dlg.close(); resolve(false); };
    dlg.oncancel = () => { limpar(); resolve(false); };
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else resolve(window.confirm(texto));
  });
}
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('mostra');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('mostra'), 3400);
}

/* ---------------- dados de demonstração (Brasa & Sabor, fictício) ----------------
   Itens, preços e adicionais da demonstração aprovada pelo Murilo.
   As fotos em assets/*.svg são arquivos de texto: a imagem JPEG vai
   incorporada em base64 dentro do SVG, para o projeto inteiro poder ser
   publicado no GitHub sem nenhum arquivo binário. */
function seedDemo() {
  const item = (id, nome, categoria, preco, precoPromo, descricao, foto, destaque) =>
    ({ id, nome, categoria, preco, precoPromo, descricao, foto: 'assets/' + foto + '.svg', destaque: !!destaque, ativo: true });
  const adic = (id, nome, preco, categoria) => ({ id, nome, preco, categoria, ativo: true });
  return {
    config: {
      nomeLoja: 'Brasa & Sabor', whatsapp: WHATSAPP_MRL, taxaEntrega: 6, aberto: true,
      cupomCodigo: 'BEMVINDO10', cupomPercentual: 10,
      horario: 'Ter a Dom, 18h às 23h', endereco: 'Rua das Palmeiras, 456 — Centro'
    },
    categorias: ['Lanches', 'Pizzas', 'Porções', 'Bebidas', 'Sobremesas'],
    itens: [
      item('item-smash', 'Smash Duplo', 'Lanches', 38.9, 32.9, 'Dois blends de 90g prensados na chapa, cheddar derretido, picles, cebola e molho da casa no pão brioche.', 'smash', true),
      item('item-bacon', 'X-Bacon da Casa', 'Lanches', 36.9, 0, 'Blend de 160g, bacon crocante em tiras, queijo prato, alface, tomate e maionese temperada.', 'bacon', false),
      item('item-chicken', 'Chicken Crispy', 'Lanches', 29.9, 0, 'Filé de frango empanado crocante, queijo, alface americana e molho honey mustard no pão brioche.', 'chicken', true),
      item('item-veggie', 'Veggie Grill', 'Lanches', 27.9, 0, 'Hambúrguer de grão-de-bico e legumes grelhados, queijo, rúcula e maionese de ervas.', 'veggie', false),
      item('item-pizza-cal', 'Pizza de Calabresa', 'Pizzas', 56.9, 49.9, 'Molho de tomate, muçarela, calabresa fatiada, cebola roxa e orégano. 8 fatias, massa de fermentação lenta.', 'pizza-cal', true),
      item('item-pizza-mar', 'Pizza Margherita', 'Pizzas', 44.9, 0, 'Molho de tomate fresco, muçarela de búfala, manjericão e fio de azeite. 8 fatias.', 'pizza-mar', false),
      item('item-fries', 'Batata Cheddar & Bacon', 'Porções', 26.9, 0, 'Batata frita crocante coberta com creme de cheddar e bacon em cubos. Serve 2 pessoas.', 'fries', true),
      item('item-wings', 'Frango Crocante', 'Porções', 34.9, 0, 'Tirinhas de frango empanadas e douradas, acompanham molho barbecue e maionese temperada.', 'wings', false),
      item('item-onion', 'Anéis de Cebola', 'Porções', 19.9, 0, 'Cebola empanada crocante por fora e macia por dentro, com molho da casa.', 'onion', false),
      item('item-suco', 'Suco de Laranja 500ml', 'Bebidas', 12.9, 0, 'Laranja espremida na hora, sem conservantes. Adoce do seu jeito: peça na observação.', 'suco', false),
      item('item-milkshake', 'Milkshake de Chocolate', 'Bebidas', 18.9, 0, 'Sorvete de chocolate batido com leite, calda de chocolate e chantilly. 400ml.', 'milkshake', false),
      item('item-acai', 'Açaí 500ml', 'Sobremesas', 22.9, 0, 'Açaí cremoso com banana, morango, granola e leite condensado.', 'acai', true),
      item('item-brownie', 'Brownie com Sorvete', 'Sobremesas', 19.9, 0, 'Brownie de chocolate meio amargo quentinho, bola de sorvete de creme e calda quente.', 'brownie', false)
    ],
    /* Adicionais vinculados por categoria: categoria '' = vale para todos. */
    adicionais: [
      adic('adic-bacon-extra', 'Bacon extra', 6, 'Lanches'),
      adic('adic-cheddar-extra', 'Cheddar extra', 4, 'Lanches'),
      adic('adic-ovo', 'Ovo', 3.5, 'Lanches'),
      adic('adic-molho-casa', 'Molho da casa', 3, 'Lanches'),
      adic('adic-borda-catupiry', 'Borda de catupiry', 8, 'Pizzas'),
      adic('adic-queijo-extra', 'Queijo extra', 7, 'Pizzas'),
      adic('adic-calabresa-extra', 'Calabresa extra', 9, 'Pizzas'),
      adic('adic-molho-cheddar', 'Molho cheddar', 5, 'Porções'),
      adic('adic-maionese-temperada', 'Maionese temperada', 3, 'Porções'),
      adic('adic-bacon-crocante', 'Bacon crocante', 6, 'Porções'),
      adic('adic-chantilly-bebida', 'Chantilly', 4, 'Bebidas'),
      adic('adic-calda-bebida', 'Calda extra', 3, 'Bebidas'),
      adic('adic-leite-ninho', 'Leite ninho', 4, 'Sobremesas'),
      adic('adic-calda-sobremesa', 'Calda extra', 3, 'Sobremesas'),
      adic('adic-chantilly-sobremesa', 'Chantilly', 4, 'Sobremesas')
    ],
    pedidos: [
      { id: 'ped-1', numero: 1041, cliente: 'Maria Silva', telefone: '(12) 98888-1111', entrega: 'Entrega', endereco: 'Rua A, 100 — Centro', pagamento: 'Pix', troco: 0, cupom: '', subtotal: 65.8, desconto: 0, taxa: 6, total: 71.8, status: 'Concluído', criadoEm: hojeISO(), itens: [{ itemId: 'item-smash', nome: 'Smash Duplo', adicionais: [{ id: 'adic-bacon-extra', nome: 'Bacon extra', preco: 6 }], observacao: 'Sem cebola', qtd: 1, preco: 38.9 }, { itemId: 'item-fries', nome: 'Batata Cheddar & Bacon', adicionais: [], observacao: '', qtd: 1, preco: 26.9 }] },
      { id: 'ped-2', numero: 1042, cliente: 'João Santos', telefone: '(12) 97777-2222', entrega: 'Retirada', endereco: '', pagamento: 'Cartão', troco: 0, cupom: 'BEMVINDO10', subtotal: 49.9, desconto: 4.99, taxa: 0, total: 44.91, status: 'Em preparo', criadoEm: hojeISO(), itens: [{ itemId: 'item-pizza-cal', nome: 'Pizza de Calabresa', adicionais: [], observacao: '', qtd: 1, preco: 49.9 }] },
      { id: 'ped-3', numero: 1043, cliente: 'Ana Oliveira', telefone: '(12) 96666-3333', entrega: 'Entrega', endereco: 'Av. Central, 500 — Jardim', pagamento: 'Dinheiro', troco: 100, cupom: '', subtotal: 39.8, desconto: 0, taxa: 6, total: 45.8, status: 'Novo', criadoEm: hojeISO(), itens: [{ itemId: 'item-acai', nome: 'Açaí 500ml', adicionais: [{ id: 'adic-leite-ninho', nome: 'Leite ninho', preco: 4 }], observacao: '', qtd: 1, preco: 26.9 }, { itemId: 'item-suco', nome: 'Suco de Laranja 500ml', adicionais: [], observacao: 'Sem açúcar', qtd: 1, preco: 12.9 }] }
    ],
    seq: 1044
  };
}

let estado = seedDemo();
let sacola = [];
let filtroCategoria = 'Todos';
let buscaTexto = '';
let senhaPainel = '';
let painelAberto = false;
let detalheAtual = null;
let detalheQtd = 1;
let detalheAdicionais = new Set();
let editandoLinha = -1; // índice da linha da sacola em edição (-1 = item novo)
let cupomAplicado = ''; // código validado na sacola
let pedidoPendente = null;
let fotoForm = '';
let viewAtual = 'vitrine';
let carregandoCardapio = false;

function salvarDemo() {
  if (!demo()) return;
  try { localStorage.setItem(CHAVE_DEMO, JSON.stringify(estado)); }
  catch (e) { toast('Espaço do navegador cheio. Remova fotos enviadas ou restaure a demonstração.'); }
}
function carregarDemo() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_DEMO) || 'null');
    if (salvo && salvo.itens && salvo.config) estado = salvo;
  } catch (e) { /* mantém o seed */ }
  try { sacola = JSON.parse(localStorage.getItem(CHAVE_SACOLA) || '[]'); } catch (e) { sacola = []; }
}
function salvarSacola() { try { localStorage.setItem(CHAVE_SACOLA, JSON.stringify(sacola)); } catch (e) {} }

/* ---------------- comunicação com a planilha (modo real) ---------------- */
async function apiGet(params) {
  const url = URL_PLANILHA + '?' + new URLSearchParams(params).toString();
  const r = await fetch(url);
  return r.json();
}
async function apiPost(corpo, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs || 15000);
  try {
    const r = await fetch(URL_PLANILHA, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(corpo)
    });
    return await r.json();
  } finally { clearTimeout(t); }
}
function aplicarDados(dados) {
  estado.config = Object.assign(estado.config, dados.config || {});
  estado.categorias = dados.categorias || [];
  estado.itens = dados.itens || [];
  estado.adicionais = dados.adicionais || [];
  if (dados.pedidos) estado.pedidos = dados.pedidos;
}
async function carregarReal() {
  const dados = await apiGet({ acao: 'dados' });
  if (!dados.ok) throw new Error(dados.erro || 'erro');
  aplicarDados(dados);
}

/* ---------------- vitrine ---------------- */
function aplicarConfig() {
  const c = estado.config;
  $('nome-loja').textContent = c.nomeLoja || 'Brasa & Sabor';
  document.title = (c.nomeLoja || 'Cardápio Online') + ' — Cardápio Online | MRL Marques';
  const aberta = lojaAberta();
  const status = $('info-status');
  status.textContent = aberta ? '● Aberto agora' : '● Fechado agora';
  status.className = aberta ? 'aberto' : 'fechado';
  $('info-horario').textContent = c.horario || '';
  $('info-taxa').textContent = 'Taxa de entrega ' + moeda(c.taxaEntrega);
  $('aviso-fechado').classList.toggle('oculto', aberta);
  const temCupom = !!(c.cupomCodigo && Number(c.cupomPercentual) > 0);
  $('promo-cupom').classList.toggle('oculto', !temCupom);
  if (temCupom) {
    $('promo-titulo').textContent = Number(c.cupomPercentual) + '% OFF com cupom';
    $('promo-codigo').textContent = c.cupomCodigo;
  }
  $('selo-demo').classList.toggle('oculto', !demo());
  $('selo-demo-painel').classList.toggle('oculto', !demo());
  $('bloco-restaurar').classList.toggle('oculto', !demo());
  $('cta-mrl').href = 'https://wa.me/' + WHATSAPP_MRL + '?text=' +
    encodeURIComponent('Olá! Vi a demonstração do cardápio online e quero um para a minha loja.');
}
function renderChips() {
  const cats = ['Todos', 'Promoções'].concat(estado.categorias);
  $('chips').innerHTML = cats.map((c) =>
    '<button type="button" class="chip' + (filtroCategoria === c ? ' ativo' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>').join('');
  $('chips').querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
    filtroCategoria = b.dataset.cat; renderChips(); renderVitrine();
  }));
}
function itensVisiveis() {
  return estado.itens.filter((i) => {
    if (!i.ativo) return false;
    if (filtroCategoria === 'Promoções' && !(Number(i.precoPromo) > 0 && Number(i.precoPromo) < Number(i.preco))) return false;
    if (filtroCategoria !== 'Todos' && filtroCategoria !== 'Promoções' && i.categoria !== filtroCategoria) return false;
    if (buscaTexto && !semAcento(i.nome + ' ' + i.categoria + ' ' + (i.descricao || '')).includes(semAcento(buscaTexto))) return false;
    return true;
  }).sort((a, b) => (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0));
}
function htmlPreco(i) {
  const promo = Number(i.precoPromo) > 0 && Number(i.precoPromo) < Number(i.preco);
  return (promo ? '<span class="de">' + moeda(i.preco) + '</span>' : '') +
    '<span class="por">' + moeda(precoFinal(i)) + '</span>';
}
function htmlCard(i) {
  const promo = Number(i.precoPromo) > 0 && Number(i.precoPromo) < Number(i.preco);
  const off = promo ? Math.round((1 - i.precoPromo / i.preco) * 100) : 0;
  const aberta = lojaAberta();
  return '<article class="card">' +
    '<div class="ph"><img src="' + esc(fotoSrc(i)) + '" alt="' + esc(i.nome) + '" loading="lazy" referrerpolicy="no-referrer">' +
    (promo ? '<span class="tag">-' + off + '%</span>' : '') +
    (i.destaque ? '<span class="tag destaque">DESTAQUE</span>' : '') + '</div>' +
    '<div class="corpo"><div class="cat">' + esc(i.categoria) + '</div>' +
    '<h3>' + esc(i.nome) + '</h3><p class="desc">' + esc(i.descricao || '') + '</p>' +
    '<div class="preco">' + htmlPreco(i) + '</div>' +
    '<button type="button" class="btn" data-ver="' + esc(i.id) + '">' + (aberta ? 'Ver e pedir' : 'Ver item') + '</button></div></article>';
}
function renderVitrine() {
  const lista = itensVisiveis();
  $('vitrine-vazia').classList.toggle('oculto', lista.length > 0 || carregandoCardapio);
  let html = '';
  if (filtroCategoria === 'Todos' && !buscaTexto) {
    // cardápio completo: uma seção por categoria, na ordem cadastrada
    let numero = 0;
    estado.categorias.forEach((cat) => {
      const daCategoria = lista.filter((i) => i.categoria === cat);
      if (!daCategoria.length) return;
      numero++;
      html += '<div class="secao-titulo"><span class="num">/' + String(numero).padStart(2, '0') + '</span>' +
        '<h2>' + esc(cat) + '</h2><span class="regra"></span>' +
        '<span class="qtd-itens">' + daCategoria.length + (daCategoria.length === 1 ? ' ITEM' : ' ITENS') + '</span></div>' +
        '<div class="grade">' + daCategoria.map(htmlCard).join('') + '</div>';
    });
    const semCategoria = lista.filter((i) => !estado.categorias.includes(i.categoria));
    if (semCategoria.length) html += '<div class="grade" style="margin-top:14px">' + semCategoria.map(htmlCard).join('') + '</div>';
  } else {
    html = '<div class="grade">' + lista.map(htmlCard).join('') + '</div>';
  }
  $('secoes').innerHTML = html;
  $('secoes').querySelectorAll('[data-ver]').forEach((b) =>
    b.addEventListener('click', () => abrirDetalhe(b.dataset.ver)));
}
function adicionaisDoItem(item) {
  return estado.adicionais.filter((a) => a.ativo && (!a.categoria || a.categoria === item.categoria));
}
function precoDetalhe() {
  if (!detalheAtual) return 0;
  let unitario = precoFinal(detalheAtual);
  detalheAdicionais.forEach((id) => {
    const a = estado.adicionais.find((x) => x.id === id);
    if (a) unitario += Number(a.preco || 0);
  });
  return unitario * detalheQtd;
}
function atualizarBotaoDetalhe() {
  const aberta = lojaAberta();
  const btn = $('det-adicionar');
  btn.disabled = !aberta;
  btn.textContent = !aberta ? 'Loja fechada' :
    (editandoLinha >= 0 ? 'Salvar na sacola • ' : 'Adicionar à sacola • ') + moeda(precoDetalhe());
  $('det-fechado').classList.toggle('oculto', aberta);
}
function abrirDetalhe(id, linha) {
  const item = estado.itens.find((x) => x.id === id);
  if (!item) return;
  detalheAtual = item;
  editandoLinha = (typeof linha === 'number') ? linha : -1;
  const daLinha = editandoLinha >= 0 ? sacola[editandoLinha] : null;
  detalheQtd = daLinha ? daLinha.qtd : 1;
  detalheAdicionais = new Set(daLinha ? daLinha.adicionais.map((a) => a.id) : []);
  $('det-foto').src = fotoSrc(item); $('det-foto').alt = item.nome;
  $('det-cat').textContent = item.categoria;
  $('det-nome').textContent = item.nome;
  $('det-desc').textContent = item.descricao || '';
  $('det-preco').innerHTML = htmlPreco(item);
  $('det-obs').value = daLinha ? (daLinha.observacao || '') : '';
  $('det-qtd').textContent = detalheQtd;
  const adicionais = adicionaisDoItem(item);
  $('det-adicionais-wrap').classList.toggle('oculto', adicionais.length === 0);
  $('det-adicionais').innerHTML = adicionais.map((a) =>
    '<button type="button" class="adicional' + (detalheAdicionais.has(a.id) ? ' ativo' : '') + '" data-adicional="' + esc(a.id) + '" aria-pressed="' + detalheAdicionais.has(a.id) + '">' +
    '<span class="ad-info"><span class="ad-nome">' + esc(a.nome) + '</span><br>' +
    '<span class="ad-preco">+ ' + moeda(a.preco) + '</span></span>' +
    '<span class="ad-check">' + (detalheAdicionais.has(a.id) ? '✓' : '') + '</span></button>').join('');
  $('det-adicionais').querySelectorAll('[data-adicional]').forEach((b) =>
    b.addEventListener('click', () => {
      const adicId = b.dataset.adicional;
      if (detalheAdicionais.has(adicId)) detalheAdicionais.delete(adicId);
      else detalheAdicionais.add(adicId);
      b.classList.toggle('ativo', detalheAdicionais.has(adicId));
      b.setAttribute('aria-pressed', detalheAdicionais.has(adicId));
      b.querySelector('.ad-check').textContent = detalheAdicionais.has(adicId) ? '✓' : '';
      atualizarBotaoDetalhe();
    }));
  atualizarBotaoDetalhe();
  $('dlg-detalhe').showModal();
  atualizarBarraSacola();
}

/* ---------------- sacola e checkout ---------------- */
function abrirSacola() {
  renderSacola();
  $('dlg-sacola').showModal();
  atualizarBarraSacola();
}
function atualizarContador() {
  $('sacola-count').textContent = sacola.reduce((s, i) => s + i.qtd, 0);
  atualizarBarraSacola();
}
function atualizarBarraSacola() {
  const qtd = sacola.reduce((s, i) => s + i.qtd, 0);
  const dialogoAberto = document.querySelector('dialog[open]');
  const mostrar = qtd > 0 && viewAtual === 'vitrine' && !dialogoAberto;
  const barra = $('barra-sacola');
  barra.classList.toggle('visivel', mostrar);
  document.body.classList.toggle('com-barra-sacola', mostrar);
  if (mostrar) {
    $('barra-qtd').textContent = qtd + (qtd === 1 ? ' item na sacola' : ' itens na sacola');
    $('barra-total').textContent = moeda(totaisSacola('Retirada').subtotal);
  }
}
function mostrarSkeleton(mostrar) {
  const skel = $('grade-skeleton');
  if (mostrar && !skel.children.length) {
    skel.innerHTML = Array.from({ length: 6 }, () =>
      '<div class="skel-card"><div class="skel-bloco skel-foto"></div>' +
      '<div class="skel-bloco skel-linha curta"></div><div class="skel-bloco skel-linha"></div>' +
      '<div class="skel-bloco skel-linha preco"></div></div>').join('');
  }
  skel.classList.toggle('oculto', !mostrar);
  $('secoes').classList.toggle('oculto', mostrar);
  if (mostrar) $('vitrine-vazia').classList.add('oculto');
}
function chaveLinha(itemId, adicionais, observacao) {
  return itemId + '|' + adicionais.map((a) => a.id).sort().join(',') + '|' + semAcento(observacao);
}
function adicionarASacola() {
  if (!detalheAtual || !lojaAberta()) return;
  const adicionais = Array.from(detalheAdicionais)
    .map((id) => estado.adicionais.find((a) => a.id === id))
    .filter(Boolean)
    .map((a) => ({ id: a.id, nome: a.nome, preco: Number(a.preco || 0) }));
  const observacao = $('det-obs').value.trim();
  const unitario = precoFinal(detalheAtual) + adicionais.reduce((s, a) => s + a.preco, 0);
  const linha = {
    chave: chaveLinha(detalheAtual.id, adicionais, observacao),
    itemId: detalheAtual.id, nome: detalheAtual.nome, adicionais, observacao,
    qtd: detalheQtd, preco: unitario, foto: fotoSrc(detalheAtual)
  };
  if (editandoLinha >= 0) {
    sacola.splice(editandoLinha, 1);
    editandoLinha = -1;
  }
  const existente = sacola.find((i) => i.chave === linha.chave);
  if (existente) existente.qtd += linha.qtd;
  else sacola.push(linha);
  salvarSacola(); atualizarContador();
  $('dlg-detalhe').close();
  toast(linha.nome + ' na sacola.');
}
function descontoCupom(subtotal) {
  if (!cupomAplicado) return 0;
  const pct = Number(estado.config.cupomPercentual || 0);
  if (!estado.config.cupomCodigo || semAcento(cupomAplicado) !== semAcento(estado.config.cupomCodigo) || pct <= 0) return 0;
  return Math.round(subtotal * pct) / 100;
}
function totaisSacola(entrega) {
  const subtotal = sacola.reduce((s, i) => s + i.qtd * i.preco, 0);
  const desconto = descontoCupom(subtotal);
  const taxa = entrega === 'Entrega' && subtotal > 0 ? Number(estado.config.taxaEntrega || 0) : 0;
  return { subtotal, desconto, taxa, total: subtotal - desconto + taxa };
}
function renderSacola() {
  const vazia = sacola.length === 0;
  $('sacola-vazia').classList.toggle('oculto', !vazia);
  $('checkout').classList.toggle('oculto', vazia);
  $('sacola-itens').innerHTML = sacola.map((i, idx) => {
    const detalhes = [];
    if (i.adicionais && i.adicionais.length) detalhes.push('+ ' + i.adicionais.map((a) => esc(a.nome)).join(', '));
    if (i.observacao) detalhes.push('Obs.: ' + esc(i.observacao));
    detalhes.push(moeda(i.preco) + ' un.');
    return '<div class="item-sacola"><img src="' + esc(i.foto) + '" alt="" referrerpolicy="no-referrer">' +
      '<div class="sacola-info" style="flex:1;min-width:0"><div class="nome">' + esc(i.nome) + '</div>' +
      '<div class="det">' + detalhes.join('<br>') + '</div>' +
      '<div class="qtd" style="margin-top:6px"><button type="button" data-menos="' + idx + '" aria-label="Diminuir">−</button><span>' + i.qtd + '</span><button type="button" data-mais="' + idx + '" aria-label="Aumentar">+</button></div></div>' +
      '<div class="sacola-acoes" style="text-align:right"><div style="font-weight:700;color:var(--dourado)">' + moeda(i.qtd * i.preco) + '</div>' +
      '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">' +
      '<button type="button" class="btn ghost pequeno" data-editar-linha="' + idx + '">Editar</button>' +
      '<button type="button" class="btn ghost pequeno" data-remover="' + idx + '">Remover</button></div></div></div>';
  }).join('');
  $('sacola-itens').querySelectorAll('[data-mais]').forEach((b) => b.addEventListener('click', () => { sacola[+b.dataset.mais].qtd++; salvarSacola(); atualizarContador(); renderSacola(); }));
  $('sacola-itens').querySelectorAll('[data-menos]').forEach((b) => b.addEventListener('click', () => {
    const i = sacola[+b.dataset.menos]; i.qtd--;
    if (i.qtd < 1) sacola.splice(+b.dataset.menos, 1);
    salvarSacola(); atualizarContador(); renderSacola();
  }));
  $('sacola-itens').querySelectorAll('[data-remover]').forEach((b) => b.addEventListener('click', () => {
    sacola.splice(+b.dataset.remover, 1); salvarSacola(); atualizarContador(); renderSacola();
  }));
  $('sacola-itens').querySelectorAll('[data-editar-linha]').forEach((b) => b.addEventListener('click', () => {
    const idx = +b.dataset.editarLinha;
    $('dlg-sacola').close();
    abrirDetalhe(sacola[idx].itemId, idx);
  }));
  atualizarTotais();
}
function atualizarTotais() {
  const entrega = $('ck-entrega').value;
  $('ck-endereco-wrap').classList.toggle('oculto', entrega !== 'Entrega');
  const retirada = $('ck-retirada-info');
  retirada.classList.toggle('oculto', entrega === 'Entrega' || !estado.config.endereco);
  retirada.textContent = 'Retirada em: ' + (estado.config.endereco || '');
  $('ck-troco-wrap').classList.toggle('oculto', $('ck-pagamento').value !== 'Dinheiro');
  const t = totaisSacola(entrega);
  $('ck-totais').innerHTML =
    'Subtotal: ' + moeda(t.subtotal) + '<br>' +
    (t.desconto > 0 ? '<span class="desconto">Cupom ' + esc(cupomAplicado.toUpperCase()) + ': −' + moeda(t.desconto) + '</span><br>' : '') +
    (entrega === 'Entrega' ? 'Taxa de entrega: ' + moeda(t.taxa) + '<br>' : 'Retirada na loja: sem taxa<br>') +
    '<span class="total">Total: ' + moeda(t.total) + '</span>';
  const aberta = lojaAberta();
  $('ck-fechado').classList.toggle('oculto', aberta);
  $('ck-enviar').disabled = sacola.length === 0 || !aberta;
  $('ck-enviar').textContent = aberta ? 'Enviar pedido pelo WhatsApp' : 'Loja fechada';
}
function aplicarCupom() {
  const codigo = $('ck-cupom').value.trim();
  const msg = $('ck-cupom-msg');
  if (!codigo) { cupomAplicado = ''; msg.textContent = ''; atualizarTotais(); return; }
  if (estado.config.cupomCodigo && semAcento(codigo) === semAcento(estado.config.cupomCodigo) && Number(estado.config.cupomPercentual) > 0) {
    cupomAplicado = estado.config.cupomCodigo;
    msg.textContent = 'Cupom aplicado: ' + Number(estado.config.cupomPercentual) + '% de desconto.';
    msg.style.color = 'var(--verde)';
  } else {
    cupomAplicado = '';
    msg.textContent = 'Cupom inválido. Confira o código e tente de novo.';
    msg.style.color = 'var(--vermelho)';
  }
  atualizarTotais();
}

function montarMensagem(pedido) {
  const linhas = ['Olá, ' + estado.config.nomeLoja + '! Quero fazer um pedido:', ''];
  pedido.itens.forEach((i) => {
    linhas.push('• ' + i.qtd + 'x ' + i.nome + ' — ' + moeda(i.qtd * i.preco));
    if (i.adicionais && i.adicionais.length) {
      linhas.push('   + ' + i.adicionais.map((a) => a.nome + ' (' + moeda(a.preco) + ')').join(', '));
    }
    if (i.observacao) linhas.push('   Obs.: ' + i.observacao);
  });
  linhas.push('', 'Subtotal: ' + moeda(pedido.subtotal));
  if (pedido.desconto > 0) linhas.push('Cupom ' + pedido.cupom + ': −' + moeda(pedido.desconto));
  if (pedido.entrega === 'Entrega') linhas.push('Taxa de entrega: ' + moeda(pedido.taxa));
  linhas.push('Total: ' + moeda(pedido.total), '');
  linhas.push('Nome: ' + pedido.cliente);
  if (pedido.telefone) linhas.push('WhatsApp: ' + pedido.telefone);
  linhas.push(pedido.entrega === 'Entrega' ? 'Entrega: ' + pedido.endereco : 'Retirada na loja' + (estado.config.endereco ? ' (' + estado.config.endereco + ')' : ''));
  linhas.push('Pagamento: ' + pedido.pagamento +
    (pedido.pagamento === 'Dinheiro' && pedido.troco > 0 ? ' (troco para ' + moeda(pedido.troco) + ')' : ''));
  return linhas.join('\n');
}
function prepararEnvio() {
  if (!lojaAberta()) { toast('A loja está fechada e não está aceitando pedidos agora.'); return; }
  const nome = $('ck-nome').value.trim();
  if (!nome) { toast('Informe seu nome para enviar o pedido.'); $('ck-nome').focus(); return; }
  const entrega = $('ck-entrega').value;
  const endereco = $('ck-endereco').value.trim();
  if (entrega === 'Entrega' && !endereco) { toast('Informe o endereço de entrega.'); $('ck-endereco').focus(); return; }
  const t = totaisSacola(entrega);
  pedidoPendente = {
    id: novoId('ped'), numero: estado.seq || (estado.pedidos.length + 1),
    cliente: nome, telefone: $('ck-telefone').value.trim(), entrega, endereco,
    pagamento: $('ck-pagamento').value, troco: Number($('ck-troco').value || 0),
    cupom: t.desconto > 0 ? cupomAplicado : '',
    subtotal: t.subtotal, desconto: t.desconto, taxa: t.taxa, total: t.total,
    status: 'Novo', criadoEm: hojeISO(),
    itens: sacola.map((i) => ({
      itemId: i.itemId, nome: i.nome,
      adicionais: (i.adicionais || []).map((a) => ({ id: a.id, nome: a.nome, preco: a.preco })),
      observacao: i.observacao || '', qtd: i.qtd, preco: i.preco
    }))
  };
  $('previa-texto').textContent = montarMensagem(pedidoPendente);
  $('previa-aviso').classList.add('oculto');
  $('dlg-sacola').close();
  $('dlg-previa').showModal();
}
async function enviarPedido() {
  if (!pedidoPendente) return;
  if (!lojaAberta()) { toast('A loja fechou e não está aceitando pedidos agora.'); return; }
  const pedido = pedidoPendente;
  const btn = $('previa-enviar');
  btn.disabled = true; btn.textContent = 'Registrando pedido...';
  let aviso = '';
  if (demo()) {
    estado.pedidos.unshift(pedido);
    estado.seq = (estado.seq || pedido.numero) + 1;
    salvarDemo();
  } else {
    try {
      const r = await apiPost({ acao: 'registrarPedido', pedido }, 8000);
      if (!r.ok) aviso = 'Não consegui registrar o pedido no sistema da loja (' + (r.erro || 'erro') + '), mas ele vai pelo WhatsApp do mesmo jeito.';
      else if (r.numero) pedido.numero = r.numero;
    } catch (e) {
      aviso = 'Não consegui registrar o pedido no sistema da loja agora, mas ele vai pelo WhatsApp do mesmo jeito.';
    }
  }
  const numeroLoja = String(estado.config.whatsapp || WHATSAPP_MRL).replace(/\D/g, '');
  const destino = numeroLoja.length >= 12 ? numeroLoja : '55' + numeroLoja;
  window.open('https://wa.me/' + destino + '?text=' + encodeURIComponent(montarMensagem(pedido)), '_blank');
  sacola = []; cupomAplicado = ''; $('ck-cupom').value = ''; $('ck-cupom-msg').textContent = '';
  salvarSacola(); atualizarContador();
  pedidoPendente = null;
  btn.disabled = false; btn.textContent = 'Abrir WhatsApp e enviar';
  $('dlg-previa').close();
  toast(aviso || 'Pedido enviado! A loja confirma pelo WhatsApp.');
  if (painelAberto) renderPainel();
}

/* ---------------- painel da loja ---------------- */
function mostrarView(nome) {
  viewAtual = nome;
  ['vitrine', 'login', 'painel'].forEach((v) => $('view-' + v).classList.toggle('oculto', v !== nome));
  window.scrollTo({ top: 0 });
  atualizarBarraSacola();
}
function abrirPainel() {
  if (demo() || senhaPainel) { painelAberto = true; mostrarView('painel'); renderPainel(); return; }
  mostrarView('login');
  setTimeout(() => $('login-senha').focus(), 60);
}
async function entrarPainel() {
  const senha = $('login-senha').value;
  if (!senha) { toast('Digite a senha do painel.'); return; }
  const btn = $('btn-entrar'); btn.disabled = true; btn.textContent = 'Entrando...';
  try {
    const dados = await apiGet({ acao: 'painel', chave: senha });
    if (!dados.ok) {
      toast(dados.erro === 'senha_nao_configurada'
        ? 'A senha do painel ainda não foi configurada na planilha (propriedade SENHA_CARDAPIO).'
        : 'Senha incorreta.');
      return;
    }
    senhaPainel = senha;
    aplicarDados(dados);
    painelAberto = true;
    aplicarConfig(); renderChips(); renderVitrine();
    mostrarView('painel'); renderPainel();
  } catch (e) { toast('Não consegui falar com a planilha. Confira a conexão e tente de novo.'); }
  finally { btn.disabled = false; btn.textContent = 'Entrar'; }
}
async function sincronizar(acao, corpo) {
  if (demo()) { salvarDemo(); return true; }
  try {
    const r = await apiPost(Object.assign({ acao, chave: senhaPainel }, corpo));
    if (!r.ok) { toast('A planilha recusou: ' + (r.erro || 'erro')); return false; }
    return true;
  } catch (e) { toast('Não consegui salvar na planilha. Tente de novo.'); return false; }
}
function trocarAba(aba) {
  document.querySelectorAll('#abas .chip').forEach((c) => c.classList.toggle('ativo', c.dataset.aba === aba));
  ['resumo', 'pedidos', 'itens', 'adicionais', 'categorias', 'config'].forEach((a) =>
    $('aba-' + a).classList.toggle('oculto', a !== aba));
}
function renderPainel() {
  renderResumo(); renderPedidos(); renderItensPainel(); renderAdicionaisPainel();
  renderCategoriasPainel(); preencherConfig(); preencherCategoriasForm(); preencherCategoriasAdicional();
}
function renderResumo() {
  const hoje = estado.pedidos.filter((p) => p.criadoEm === hojeISO() && p.status !== 'Cancelado');
  const valorHoje = hoje.reduce((s, p) => s + Number(p.total || 0), 0);
  const novos = estado.pedidos.filter((p) => p.status === 'Novo').length;
  const ativos = estado.itens.filter((i) => i.ativo).length;
  $('cards-resumo').innerHTML =
    [['Pedidos hoje', hoje.length], ['Valor de hoje', moeda(valorHoje)],
     ['Pedidos novos', novos], ['Itens ativos', ativos]]
      .map((c) => '<div class="resumo"><div class="num">' + c[1] + '</div><div class="rot">' + c[0] + '</div></div>').join('');
  const contagem = {};
  estado.pedidos.filter((p) => p.status !== 'Cancelado').forEach((p) =>
    (p.itens || []).forEach((i) => { if (i.qtd > 0) contagem[i.nome] = (contagem[i.nome] || 0) + i.qtd; }));
  const top = Object.entries(contagem).sort((a, b) => b[1] - a[1]).slice(0, 5);
  $('mais-pedidos').innerHTML = top.length
    ? top.map((t) => '<div class="lista-item"><div class="cresce"><div class="nome">' + esc(t[0]) + '</div></div><strong>' + t[1] + ' un.</strong></div>').join('')
    : '<p class="ajuda">Nenhum pedido ainda.</p>';
}
function renderPedidos() {
  const filtro = $('filtro-status').value;
  const lista = estado.pedidos.filter((p) => !filtro || p.status === filtro);
  $('lista-pedidos').innerHTML = lista.length ? lista.map((p) => {
    const itens = (p.itens || []).filter((i) => i.qtd > 0).map((i) =>
      i.qtd + 'x ' + esc(i.nome) +
      (i.adicionais && i.adicionais.length ? ' (+ ' + i.adicionais.map((a) => esc(a.nome)).join(', ') + ')' : '') +
      (i.observacao ? ' — Obs.: ' + esc(i.observacao) : '')).join('<br>');
    const classe = p.status === 'Concluído' ? ' concluido' : p.status === 'Cancelado' ? ' cancelado' : '';
    return '<div class="lista-item" style="align-items:flex-start"><div class="cresce">' +
      '<div class="nome">Pedido #' + esc(p.numero) + ' — ' + esc(p.cliente) + '</div>' +
      '<div class="det">' + itens + '<br>' + esc(p.entrega) + (p.endereco ? ': ' + esc(p.endereco) : '') +
      ' • ' + esc(p.pagamento) + (p.cupom ? ' • cupom ' + esc(p.cupom) : '') +
      (p.telefone ? ' • ' + esc(p.telefone) : '') + ' • ' + esc(p.criadoEm || '') + '</div></div>' +
      '<div class="pedido-acoes" style="text-align:right"><div style="font-weight:700;color:var(--dourado)">' + moeda(p.total) + '</div>' +
      '<span class="status' + classe + '">' + esc(p.status) + '</span>' +
      '<select class="txt" data-status="' + esc(p.id) + '" style="margin-top:8px;padding:8px" aria-label="Status do pedido ' + esc(p.numero) + '">' +
      STATUS_PEDIDO.map((s) => '<option' + (s === p.status ? ' selected' : '') + '>' + s + '</option>').join('') +
      '</select></div></div>';
  }).join('') : '<p class="ajuda">Nenhum pedido neste status.</p>';
  $('lista-pedidos').querySelectorAll('[data-status]').forEach((sel) =>
    sel.addEventListener('change', async () => {
      const pedido = estado.pedidos.find((p) => p.id === sel.dataset.status);
      if (!pedido) return;
      const anterior = pedido.status;
      pedido.status = sel.value;
      if (!(await sincronizar('atualizarStatusPedido', { id: pedido.id, status: sel.value }))) pedido.status = anterior;
      renderPedidos(); renderResumo();
      toast('Pedido #' + pedido.numero + ': ' + pedido.status);
    }));
}

function renderItensPainel() {
  $('lista-itens').innerHTML = estado.itens.length ? estado.itens.map((i) =>
    '<div class="lista-item"><img src="' + esc(fotoSrc(i)) + '" alt="" referrerpolicy="no-referrer">' +
    '<div class="cresce"><div class="nome">' + esc(i.nome) + (i.ativo ? '' : ' <span style="color:var(--vermelho)">(pausado)</span>') + '</div>' +
    '<div class="det">' + esc(i.categoria) + ' • ' + moeda(precoFinal(i)) + (i.destaque ? ' • destaque' : '') + '</div></div>' +
    '<button type="button" class="btn ghost pequeno" data-editar-item="' + esc(i.id) + '">Editar</button>' +
    '<button type="button" class="btn ghost pequeno" data-pausar-item="' + esc(i.id) + '">' + (i.ativo ? 'Pausar' : 'Ativar') + '</button>' +
    '<button type="button" class="btn perigo pequeno" data-excluir-item="' + esc(i.id) + '">Excluir</button></div>').join('')
    : '<p class="ajuda">Nenhum item cadastrado.</p>';
  $('lista-itens').querySelectorAll('[data-editar-item]').forEach((b) =>
    b.addEventListener('click', () => editarItem(b.dataset.editarItem)));
  $('lista-itens').querySelectorAll('[data-pausar-item]').forEach((b) =>
    b.addEventListener('click', async () => {
      const item = estado.itens.find((x) => x.id === b.dataset.pausarItem);
      if (!item) return;
      item.ativo = !item.ativo;
      renderItensPainel(); renderVitrine(); renderResumo();
      if (!(await sincronizar('salvarItem', { item }))) {
        item.ativo = !item.ativo;
        renderItensPainel(); renderVitrine(); renderResumo();
        return;
      }
      toast(item.nome + (item.ativo ? ' ativo no cardápio.' : ' pausado.'));
    }));
  $('lista-itens').querySelectorAll('[data-excluir-item]').forEach((b) =>
    b.addEventListener('click', async () => {
      const item = estado.itens.find((x) => x.id === b.dataset.excluirItem);
      if (!item) return;
      if (!(await confirmarAcao('Excluir o item "' + item.nome + '"? Ele sai do cardápio e do painel.', 'Excluir item'))) return;
      const anteriores = estado.itens;
      estado.itens = estado.itens.filter((x) => x.id !== item.id);
      renderItensPainel(); renderVitrine(); renderResumo();
      if (!(await sincronizar('excluirItem', { id: item.id }))) {
        estado.itens = anteriores;
        renderItensPainel(); renderVitrine(); renderResumo();
        return;
      }
      toast('Item excluído.');
    }));
}
function preencherCategoriasForm(selecionada) {
  $('if-categoria').innerHTML = estado.categorias.map((c) =>
    '<option' + (c === selecionada ? ' selected' : '') + '>' + esc(c) + '</option>').join('') +
    '<option value="__nova__">+ Nova categoria…</option>';
  $('if-nova-cat-wrap').classList.add('oculto');
}
function limparFormItem() {
  $('item-form').reset();
  $('if-id').value = ''; fotoForm = '';
  $('if-foto-previa').src = FOTO_PADRAO;
  $('if-foto-remover').classList.add('oculto');
  $('if-ativo').checked = true;
  $('item-form-titulo').textContent = 'Novo item';
  $('if-salvar').textContent = 'Adicionar item';
  $('if-cancelar').classList.add('oculto');
  preencherCategoriasForm(estado.categorias[0]);
}
function editarItem(id) {
  const i = estado.itens.find((x) => x.id === id);
  if (!i) return;
  $('if-id').value = i.id; $('if-nome').value = i.nome;
  preencherCategoriasForm(i.categoria);
  $('if-preco').value = i.preco; $('if-promo').value = i.precoPromo || '';
  $('if-desc').value = i.descricao || '';
  fotoForm = i.foto || '';
  $('if-foto-previa').src = fotoSrc(i);
  $('if-foto-url').value = /^https?:/.test(fotoForm) ? fotoForm : '';
  $('if-foto-remover').classList.toggle('oculto', !fotoForm);
  $('if-destaque').checked = !!i.destaque; $('if-ativo').checked = !!i.ativo;
  $('item-form-titulo').textContent = 'Editar item';
  $('if-salvar').textContent = 'Salvar alterações';
  $('if-cancelar').classList.remove('oculto');
  trocarAba('itens');
  $('item-form').scrollIntoView({ behavior: 'smooth' });
}
async function garantirCategoria(nome) {
  const limpo = String(nome || '').trim();
  if (!limpo) return '';
  const existente = estado.categorias.find((c) => semAcento(c) === semAcento(limpo));
  if (existente) return existente;
  estado.categorias.push(limpo);
  await sincronizar('salvarCategoria', { nome: limpo });
  return limpo;
}
async function salvarItem(ev) {
  ev.preventDefault();
  let categoria = $('if-categoria').value;
  if (categoria === '__nova__') {
    categoria = await garantirCategoria($('if-nova-cat').value);
    if (!categoria) { toast('Digite o nome da categoria nova.'); $('if-nova-cat').focus(); return; }
  }
  const urlFoto = $('if-foto-url').value.trim();
  const foto = urlFoto || fotoForm;
  if (!demo() && foto.startsWith('data:') && foto.length > 950000) {
    toast('A foto ficou grande demais para enviar. Envie uma foto menor ou use uma URL de foto.');
    return;
  }
  const item = {
    id: $('if-id').value || novoId('item'),
    nome: $('if-nome').value.trim(), categoria,
    preco: Number($('if-preco').value || 0), precoPromo: Number($('if-promo').value || 0),
    descricao: $('if-desc').value.trim(), foto,
    destaque: $('if-destaque').checked, ativo: $('if-ativo').checked
  };
  const idx = estado.itens.findIndex((i) => i.id === item.id);
  const anterior = idx >= 0 ? estado.itens[idx] : null;
  if (idx >= 0) estado.itens[idx] = item; else estado.itens.unshift(item);
  const ok = await sincronizar('salvarItem', { item });
  if (!ok && !demo()) {
    if (anterior) estado.itens[idx] = anterior;
    else estado.itens = estado.itens.filter((i) => i.id !== item.id);
    renderItensPainel(); renderVitrine();
    return;
  }
  limparFormItem(); renderItensPainel(); renderCategoriasPainel();
  renderChips(); renderVitrine(); renderResumo();
  toast('Item salvo: ' + item.nome);
}

/* ---------------- adicionais (vinculados por categoria; '' = todas) ---------------- */
function preencherCategoriasAdicional(selecionada) {
  $('af-categoria').innerHTML = '<option value=""' + (!selecionada ? ' selected' : '') + '>Todas as categorias</option>' +
    estado.categorias.map((c) => '<option' + (c === selecionada ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
}
function renderAdicionaisPainel() {
  $('lista-adicionais').innerHTML = estado.adicionais.length ? estado.adicionais.map((a) =>
    '<div class="lista-item"><div class="cresce"><div class="nome">' + esc(a.nome) + (a.ativo ? '' : ' <span style="color:var(--vermelho)">(pausado)</span>') + '</div>' +
    '<div class="det">' + moeda(a.preco) + ' • ' + (a.categoria ? esc(a.categoria) : 'Todas as categorias') + '</div></div>' +
    '<button type="button" class="btn ghost pequeno" data-editar-adic="' + esc(a.id) + '">Editar</button>' +
    '<button type="button" class="btn ghost pequeno" data-pausar-adic="' + esc(a.id) + '">' + (a.ativo ? 'Pausar' : 'Ativar') + '</button>' +
    '<button type="button" class="btn perigo pequeno" data-excluir-adic="' + esc(a.id) + '">Excluir</button></div>').join('')
    : '<p class="ajuda">Nenhum adicional cadastrado.</p>';
  $('lista-adicionais').querySelectorAll('[data-editar-adic]').forEach((b) =>
    b.addEventListener('click', () => editarAdicional(b.dataset.editarAdic)));
  $('lista-adicionais').querySelectorAll('[data-pausar-adic]').forEach((b) =>
    b.addEventListener('click', async () => {
      const adic = estado.adicionais.find((x) => x.id === b.dataset.pausarAdic);
      if (!adic) return;
      adic.ativo = !adic.ativo;
      renderAdicionaisPainel();
      if (!(await sincronizar('salvarAdicional', { adicional: adic }))) {
        adic.ativo = !adic.ativo;
        renderAdicionaisPainel();
        return;
      }
      toast(adic.nome + (adic.ativo ? ' ativo.' : ' pausado.'));
    }));
  $('lista-adicionais').querySelectorAll('[data-excluir-adic]').forEach((b) =>
    b.addEventListener('click', async () => {
      const adic = estado.adicionais.find((x) => x.id === b.dataset.excluirAdic);
      if (!adic) return;
      if (!(await confirmarAcao('Excluir o adicional "' + adic.nome + '"?', 'Excluir adicional'))) return;
      const anteriores = estado.adicionais;
      estado.adicionais = estado.adicionais.filter((x) => x.id !== adic.id);
      renderAdicionaisPainel();
      if (!(await sincronizar('excluirAdicional', { id: adic.id }))) {
        estado.adicionais = anteriores;
        renderAdicionaisPainel();
        return;
      }
      toast('Adicional excluído.');
    }));
}
function limparFormAdicional() {
  $('adic-form').reset();
  $('af-id').value = '';
  $('af-ativo').checked = true;
  $('adic-form-titulo').textContent = 'Novo adicional';
  $('af-salvar').textContent = 'Adicionar adicional';
  $('af-cancelar').classList.add('oculto');
  preencherCategoriasAdicional('');
}
function editarAdicional(id) {
  const a = estado.adicionais.find((x) => x.id === id);
  if (!a) return;
  $('af-id').value = a.id; $('af-nome').value = a.nome; $('af-preco').value = a.preco;
  preencherCategoriasAdicional(a.categoria || '');
  $('af-ativo').checked = !!a.ativo;
  $('adic-form-titulo').textContent = 'Editar adicional';
  $('af-salvar').textContent = 'Salvar alterações';
  $('af-cancelar').classList.remove('oculto');
  trocarAba('adicionais');
  $('adic-form').scrollIntoView({ behavior: 'smooth' });
}
async function salvarAdicional(ev) {
  ev.preventDefault();
  const adicional = {
    id: $('af-id').value || novoId('adic'),
    nome: $('af-nome').value.trim(),
    preco: Number($('af-preco').value || 0),
    categoria: $('af-categoria').value,
    ativo: $('af-ativo').checked
  };
  const idx = estado.adicionais.findIndex((a) => a.id === adicional.id);
  const anterior = idx >= 0 ? estado.adicionais[idx] : null;
  if (idx >= 0) estado.adicionais[idx] = adicional; else estado.adicionais.push(adicional);
  const ok = await sincronizar('salvarAdicional', { adicional });
  if (!ok && !demo()) {
    if (anterior) estado.adicionais[idx] = anterior;
    else estado.adicionais = estado.adicionais.filter((a) => a.id !== adicional.id);
    renderAdicionaisPainel();
    return;
  }
  limparFormAdicional(); renderAdicionaisPainel();
  toast('Adicional salvo: ' + adicional.nome);
}

/* ---------------- categorias ---------------- */
function renderCategoriasPainel() {
  $('lista-categorias').innerHTML = estado.categorias.length ? estado.categorias.map((c) => {
    const qtd = estado.itens.filter((i) => i.categoria === c).length;
    const qtdAdic = estado.adicionais.filter((a) => a.categoria === c).length;
    return '<div class="lista-item"><div class="cresce"><div class="nome">' + esc(c) + '</div>' +
      '<div class="det">' + qtd + ' item(ns) • ' + qtdAdic + ' adicional(is)</div></div>' +
      '<button type="button" class="btn ghost pequeno" data-renomear-cat="' + esc(c) + '">Renomear</button>' +
      '<button type="button" class="btn perigo pequeno" data-excluir-cat="' + esc(c) + '">Excluir</button></div>';
  }).join('') : '<p class="ajuda">Nenhuma categoria.</p>';
  $('lista-categorias').querySelectorAll('[data-renomear-cat]').forEach((b) =>
    b.addEventListener('click', () => abrirRenomearCategoria(b.dataset.renomearCat)));
  $('lista-categorias').querySelectorAll('[data-excluir-cat]').forEach((b) =>
    b.addEventListener('click', async () => {
      const nome = b.dataset.excluirCat;
      if (!(await confirmarAcao('Excluir a categoria "' + nome + '"? Os itens dela vão para "Outros" e os adicionais passam a valer para todas as categorias.', 'Excluir categoria'))) return;
      const copia = JSON.parse(JSON.stringify({ categorias: estado.categorias, itens: estado.itens, adicionais: estado.adicionais }));
      estado.categorias = estado.categorias.filter((c) => c !== nome);
      if (!estado.categorias.some((c) => semAcento(c) === 'outros')) estado.categorias.push('Outros');
      estado.itens.forEach((i) => { if (i.categoria === nome) i.categoria = 'Outros'; });
      estado.adicionais.forEach((a) => { if (a.categoria === nome) a.categoria = ''; });
      if (!(await sincronizar('excluirCategoria', { nome }))) {
        estado.categorias = copia.categorias; estado.itens = copia.itens; estado.adicionais = copia.adicionais;
        renderCategoriasPainel(); preencherCategoriasForm(estado.categorias[0]); preencherCategoriasAdicional('');
        renderChips(); renderVitrine(); renderItensPainel(); renderAdicionaisPainel();
        return;
      }
      if (filtroCategoria === nome) filtroCategoria = 'Todos';
      renderCategoriasPainel(); preencherCategoriasForm(estado.categorias[0]); preencherCategoriasAdicional('');
      renderChips(); renderVitrine(); renderItensPainel(); renderAdicionaisPainel();
      toast('Categoria excluída.');
    }));
}
let renomeandoCategoria = '';
function abrirRenomearCategoria(nome) {
  renomeandoCategoria = nome;
  $('renomear-nome').value = nome;
  $('dlg-renomear').showModal();
  setTimeout(() => $('renomear-nome').select(), 60);
}
async function confirmarRenomearCategoria() {
  const novo = $('renomear-nome').value.trim();
  const antigo = renomeandoCategoria;
  if (!novo || semAcento(novo) === semAcento(antigo)) { $('dlg-renomear').close(); return; }
  if (estado.categorias.some((c) => semAcento(c) === semAcento(novo))) {
    toast('Já existe uma categoria com esse nome.');
    return;
  }
  const copia = JSON.parse(JSON.stringify({ categorias: estado.categorias, itens: estado.itens, adicionais: estado.adicionais }));
  estado.categorias = estado.categorias.map((c) => (c === antigo ? novo : c));
  estado.itens.forEach((i) => { if (i.categoria === antigo) i.categoria = novo; });
  estado.adicionais.forEach((a) => { if (a.categoria === antigo) a.categoria = novo; });
  $('dlg-renomear').close();
  if (!(await sincronizar('renomearCategoria', { antigo, novo }))) {
    estado.categorias = copia.categorias; estado.itens = copia.itens; estado.adicionais = copia.adicionais;
  } else if (filtroCategoria === antigo) filtroCategoria = novo;
  renderCategoriasPainel(); preencherCategoriasForm(estado.categorias[0]); preencherCategoriasAdicional('');
  renderChips(); renderVitrine(); renderItensPainel(); renderAdicionaisPainel();
  toast('Categoria renomeada para "' + novo + '".');
}

/* ---------------- configurações ---------------- */
function preencherConfig() {
  const c = estado.config;
  $('cf-nome').value = c.nomeLoja || ''; $('cf-whatsapp').value = c.whatsapp || '';
  $('cf-taxa').value = c.taxaEntrega;
  $('cf-aberto').value = lojaAberta() ? 'Sim' : 'Não';
  $('cf-cupom').value = c.cupomCodigo || '';
  $('cf-cupom-pct').value = c.cupomPercentual || '';
  $('cf-horario').value = c.horario || ''; $('cf-endereco').value = c.endereco || '';
}
async function salvarConfig(ev) {
  ev.preventDefault();
  estado.config = {
    nomeLoja: $('cf-nome').value.trim() || 'Brasa & Sabor',
    whatsapp: $('cf-whatsapp').value.replace(/\D/g, ''),
    taxaEntrega: Number($('cf-taxa').value || 0),
    aberto: $('cf-aberto').value === 'Sim',
    cupomCodigo: $('cf-cupom').value.trim().toUpperCase(),
    cupomPercentual: Math.min(90, Math.max(0, Number($('cf-cupom-pct').value || 0))),
    horario: $('cf-horario').value.trim(), endereco: $('cf-endereco').value.trim()
  };
  await sincronizar('salvarConfig', { config: estado.config });
  aplicarConfig(); renderVitrine(); atualizarTotais();
  toast('Configurações salvas.');
}

/* ---------------- foto do aparelho ---------------- */
function processarFoto(arquivo) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(arquivo);
    img.onload = () => {
      const lado = Math.min(img.width, img.height);
      const destino = Math.min(1000, lado);
      const canvas = document.createElement('canvas');
      canvas.width = destino; canvas.height = destino;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, destino, destino);
      URL.revokeObjectURL(url);
      let qualidade = 0.82;
      let dataUrl = canvas.toDataURL('image/jpeg', qualidade);
      while (dataUrl.length > 700000 && qualidade > 0.4) {
        qualidade -= 0.14;
        dataUrl = canvas.toDataURL('image/jpeg', qualidade);
      }
      resolve(dataUrl);
    };
    img.onerror = reject;
    img.src = url;
  });
}

/* ---------------- ligação dos eventos ---------------- */
function ligarEventos() {
  $('busca').addEventListener('input', (e) => { buscaTexto = e.target.value; renderVitrine(); });
  $('btn-sacola').addEventListener('click', abrirSacola);
  $('barra-sacola').addEventListener('click', abrirSacola);
  $('btn-painel').addEventListener('click', abrirPainel);
  $('btn-entrar').addEventListener('click', entrarPainel);
  $('login-senha').addEventListener('keydown', (e) => { if (e.key === 'Enter') entrarPainel(); });
  $('btn-voltar-login').addEventListener('click', () => mostrarView('vitrine'));
  $('btn-ver-vitrine').addEventListener('click', () => mostrarView('vitrine'));
  $('btn-sair').addEventListener('click', () => { painelAberto = false; senhaPainel = ''; mostrarView('vitrine'); });
  document.querySelectorAll('#abas .chip').forEach((c) =>
    c.addEventListener('click', () => trocarAba(c.dataset.aba)));
  document.querySelectorAll('[data-fechar]').forEach((b) =>
    b.addEventListener('click', () => $(b.dataset.fechar).close()));
  document.querySelectorAll('dialog').forEach((d) =>
    d.addEventListener('close', () => setTimeout(atualizarBarraSacola, 0)));
  $('btn-copiar-cupom').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(estado.config.cupomCodigo || ''); toast('Cupom copiado: ' + estado.config.cupomCodigo); }
    catch (e) { toast('Cupom: ' + estado.config.cupomCodigo); }
  });
  // gaveta do detalhe: tocar fora fecha; arrastar a alça para baixo fecha
  $('dlg-detalhe').addEventListener('click', (e) => {
    const r = $('dlg-detalhe').getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $('dlg-detalhe').close();
  });
  const alca = $('det-alca');
  let arrastoY = null;
  alca.addEventListener('pointerdown', (e) => { arrastoY = e.clientY; alca.setPointerCapture(e.pointerId); });
  alca.addEventListener('pointermove', (e) => {
    if (arrastoY === null) return;
    $('dlg-detalhe').style.transform = 'translateY(' + Math.max(0, e.clientY - arrastoY) + 'px)';
  });
  const fimArrasto = (e) => {
    if (arrastoY === null) return;
    const dy = e.clientY - arrastoY;
    arrastoY = null;
    $('dlg-detalhe').style.transform = '';
    if (dy > 90) $('dlg-detalhe').close();
  };
  alca.addEventListener('pointerup', fimArrasto);
  alca.addEventListener('pointercancel', fimArrasto);
  const topo = document.querySelector('header.topo');
  let rolagemPendente = false;
  window.addEventListener('scroll', () => {
    if (rolagemPendente) return;
    rolagemPendente = true;
    requestAnimationFrame(() => {
      rolagemPendente = false;
      const y = window.scrollY;
      if (y > 90) topo.classList.add('compacto');
      else if (y < 40) topo.classList.remove('compacto');
    });
  }, { passive: true });
  $('det-menos').addEventListener('click', () => { detalheQtd = Math.max(1, detalheQtd - 1); $('det-qtd').textContent = detalheQtd; atualizarBotaoDetalhe(); });
  $('det-mais').addEventListener('click', () => { detalheQtd = Math.min(99, detalheQtd + 1); $('det-qtd').textContent = detalheQtd; atualizarBotaoDetalhe(); });
  $('det-adicionar').addEventListener('click', adicionarASacola);
  ['ck-entrega', 'ck-pagamento'].forEach((id) => $(id).addEventListener('change', atualizarTotais));
  $('ck-cupom-aplicar').addEventListener('click', aplicarCupom);
  $('ck-cupom').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); aplicarCupom(); } });
  $('ck-enviar').addEventListener('click', prepararEnvio);
  $('ck-continuar').addEventListener('click', () => $('dlg-sacola').close());
  $('previa-enviar').addEventListener('click', enviarPedido);
  $('previa-voltar').addEventListener('click', () => { $('dlg-previa').close(); abrirSacola(); });
  $('filtro-status').addEventListener('change', renderPedidos);
  $('item-form').addEventListener('submit', salvarItem);
  $('if-cancelar').addEventListener('click', limparFormItem);
  $('if-categoria').addEventListener('change', (e) => {
    $('if-nova-cat-wrap').classList.toggle('oculto', e.target.value !== '__nova__');
    if (e.target.value === '__nova__') $('if-nova-cat').focus();
  });
  $('if-foto-btn').addEventListener('click', () => $('if-foto-file').click());
  $('if-foto-file').addEventListener('change', async (e) => {
    const arquivo = e.target.files[0];
    if (!arquivo) return;
    try {
      fotoForm = await processarFoto(arquivo);
      $('if-foto-previa').src = fotoForm;
      $('if-foto-url').value = '';
      $('if-foto-remover').classList.remove('oculto');
      toast('Foto pronta: recortada em quadrado e comprimida.');
    } catch (err) { toast('Não consegui ler essa imagem. Tente outra foto.'); }
    e.target.value = '';
  });
  $('if-foto-remover').addEventListener('click', () => {
    fotoForm = ''; $('if-foto-previa').src = FOTO_PADRAO;
    $('if-foto-remover').classList.add('oculto');
  });
  $('adic-form').addEventListener('submit', salvarAdicional);
  $('af-cancelar').addEventListener('click', limparFormAdicional);
  $('btn-nova-categoria').addEventListener('click', async () => {
    const nome = $('nova-categoria').value.trim();
    if (!nome) { toast('Digite o nome da categoria.'); return; }
    const criada = await garantirCategoria(nome);
    $('nova-categoria').value = '';
    renderCategoriasPainel(); preencherCategoriasForm(criada); preencherCategoriasAdicional(''); renderChips(); renderVitrine();
    toast('Categoria pronta: ' + criada);
  });
  $('renomear-cancelar').addEventListener('click', () => $('dlg-renomear').close());
  $('renomear-ok').addEventListener('click', confirmarRenomearCategoria);
  $('config-form').addEventListener('submit', salvarConfig);
  $('btn-restaurar').addEventListener('click', async () => {
    if (!(await confirmarAcao('Restaurar a demonstração? Itens, adicionais, pedidos e configurações de exemplo voltam ao início.', 'Restaurar'))) return;
    estado = seedDemo(); sacola = []; cupomAplicado = '';
    salvarDemo(); salvarSacola(); atualizarContador();
    aplicarConfig(); renderChips(); renderVitrine(); renderPainel(); limparFormItem(); limparFormAdicional();
    toast('Demonstração restaurada.');
  });
  const tel = $('ck-telefone');
  tel.addEventListener('input', () => {
    let d = tel.value.replace(/\D/g, '').slice(0, 11);
    if (d.length > 6) d = '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
    else if (d.length > 2) d = '(' + d.slice(0, 2) + ') ' + d.slice(2);
    tel.value = d;
  });
}

async function iniciar() {
  carregarDemo();
  ligarEventos();
  limparFormItem();
  limparFormAdicional();
  aplicarConfig(); renderChips(); atualizarContador();
  if (demo()) {
    renderVitrine();
  } else {
    carregandoCardapio = true;
    mostrarSkeleton(true);
    try {
      await carregarReal();
      carregandoCardapio = false;
      mostrarSkeleton(false);
      aplicarConfig(); renderChips(); renderVitrine();
      preencherCategoriasForm(estado.categorias[0]); preencherCategoriasAdicional('');
    } catch (e) {
      carregandoCardapio = false;
      mostrarSkeleton(false);
      $('secoes').innerHTML = '';
      $('vitrine-vazia').textContent = 'Não consegui carregar o cardápio agora. Confira a conexão e recarregue a página.';
      $('vitrine-vazia').classList.remove('oculto');
      toast('Não consegui carregar o cardápio da planilha agora.');
    }
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
document.addEventListener('DOMContentLoaded', iniciar);
