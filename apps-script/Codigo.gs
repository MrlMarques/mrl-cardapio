/**
 * MRL Cardápio — ponte entre o PWA e a planilha Google (banco de dados)
 * MRL Marques — Sistemas sob medida para a sua empresa
 *
 * COMO IMPLANTAR (uma vez só):
 * 1. Crie uma planilha Google nova chamada exatamente
 *    "MRL Marques — Banco de Dados do Cardápio".
 * 2. Na planilha, abra Extensões > Apps Script, apague o conteúdo e cole
 *    este arquivo inteiro. Renomeie o projeto para
 *    "MRL Cardápio — Ponte Planilha".
 * 3. Salve e execute a função prepararPlanilha() uma vez (autorize quando
 *    o Google pedir). Ela cria as abas e os itens de exemplo da loja
 *    fictícia Brasa & Sabor — troque pelos itens reais no painel depois.
 * 4. Em Configurações do projeto > Propriedades do script, crie a
 *    propriedade SENHA_CARDAPIO com a senha do painel da loja.
 *    A senha NUNCA fica no código.
 * 5. Clique em Implantar > Nova implantação > App da web:
 *    - Descrição: MRL Cardápio v1
 *    - Executar como: Eu
 *    - Quem pode acessar: Qualquer pessoa
 * 6. Copie a URL terminada em /exec e configure em URL_PLANILHA no topo
 *    do js/app.js do site.
 *
 * ATUALIZAÇÕES FUTURAS: cole o código novo, salve e implante como NOVA
 * VERSÃO da implantação existente (a URL /exec continua a mesma). Só rode
 * prepararPlanilha() de novo se surgirem abas/colunas novas.
 *
 * Para um cliente pagante, a planilha e este script devem ficar na conta
 * Google do próprio cliente.
 *
 * FOTOS: a foto enviada pelo painel NÃO fica dentro da célula. O script
 * salva o arquivo numa pasta do Google Drive chamada
 * "MRL Cardápio — Fotos", compartilha como "qualquer pessoa com o link
 * pode ver" (necessário para o cardápio mostrar a foto) e grava na coluna
 * Foto só o link curto da imagem. URL de imagem colada manualmente e os
 * caminhos assets/*.svg dos itens de exemplo continuam funcionando.
 * Não apague a pasta nem os arquivos dela, senão as fotos somem.
 * Se alguma foto antiga estiver gravada como texto (data URL) dentro da
 * célula, rodar prepararPlanilha() migra para a pasta do Drive.
 *
 * ADICIONAIS: cada adicional pertence a uma categoria (ex.: "Bacon extra"
 * em Lanches) ou vale para todas, quando a coluna Categoria fica vazia.
 * Ao excluir uma categoria, os itens dela vão para "Outros" e os
 * adicionais dela passam a valer para todas — nada é apagado.
 *
 * PREÇOS: o pedido público é sempre recalculado aqui, a partir da
 * planilha (item, adicionais, cupom e taxa). O navegador nunca define
 * preço. Com a loja fechada (config "aberto" = Não), o pedido é recusado
 * com o erro loja_fechada.
 */

var ABAS = {
  Itens: ['ID', 'Nome', 'Categoria', 'Preco', 'PrecoPromocional', 'Descricao',
    'Foto', 'Destaque', 'Ativo', 'CriadoEm'],
  Categorias: ['ID', 'Nome'],
  Adicionais: ['ID', 'Nome', 'Preco', 'Categoria', 'Ativo'],
  Pedidos: ['ID', 'Numero', 'Cliente', 'Telefone', 'Entrega', 'Endereco',
    'Pagamento', 'Troco', 'Cupom', 'Subtotal', 'Desconto', 'TaxaEntrega',
    'Total', 'Status', 'CriadoEm'],
  ItensPedido: ['ID', 'PedidoId', 'ItemId', 'ItemNome', 'Adicionais',
    'Observacao', 'Quantidade', 'PrecoUnitario', 'Subtotal'],
  Configuracoes: ['Chave', 'Valor']
};

var CATEGORIAS_INICIAIS = ['Lanches', 'Pizzas', 'Porções', 'Bebidas', 'Sobremesas'];
var CONFIG_INICIAL = {
  nomeLoja: 'Brasa & Sabor',
  whatsapp: '5512991421077',
  taxaEntrega: 6,
  aberto: 'Sim',
  cupomCodigo: 'BEMVINDO10',
  cupomPercentual: 10,
  horario: 'Ter a Dom, 18h às 23h',
  endereco: 'Rua das Palmeiras, 456 — Centro'
};
// [nome, categoria, preco, precoPromo, descricao, foto, destaque]
var ITENS_INICIAIS = [
  ['Smash Duplo', 'Lanches', 38.9, 32.9, 'Dois blends de 90g prensados na chapa, cheddar derretido, picles, cebola e molho da casa no pão brioche.', 'assets/smash.svg', 'Sim'],
  ['X-Bacon da Casa', 'Lanches', 36.9, 0, 'Blend de 160g, bacon crocante em tiras, queijo prato, alface, tomate e maionese temperada.', 'assets/bacon.svg', 'Não'],
  ['Chicken Crispy', 'Lanches', 29.9, 0, 'Filé de frango empanado crocante, queijo, alface americana e molho honey mustard no pão brioche.', 'assets/chicken.svg', 'Sim'],
  ['Veggie Grill', 'Lanches', 27.9, 0, 'Hambúrguer de grão-de-bico e legumes grelhados, queijo, rúcula e maionese de ervas.', 'assets/veggie.svg', 'Não'],
  ['Pizza de Calabresa', 'Pizzas', 56.9, 49.9, 'Molho de tomate, muçarela, calabresa fatiada, cebola roxa e orégano. 8 fatias, massa de fermentação lenta.', 'assets/pizza-cal.svg', 'Sim'],
  ['Pizza Margherita', 'Pizzas', 44.9, 0, 'Molho de tomate fresco, muçarela de búfala, manjericão e fio de azeite. 8 fatias.', 'assets/pizza-mar.svg', 'Não'],
  ['Batata Cheddar & Bacon', 'Porções', 26.9, 0, 'Batata frita crocante coberta com creme de cheddar e bacon em cubos. Serve 2 pessoas.', 'assets/fries.svg', 'Sim'],
  ['Frango Crocante', 'Porções', 34.9, 0, 'Tirinhas de frango empanadas e douradas, acompanham molho barbecue e maionese temperada.', 'assets/wings.svg', 'Não'],
  ['Anéis de Cebola', 'Porções', 19.9, 0, 'Cebola empanada crocante por fora e macia por dentro, com molho da casa.', 'assets/onion.svg', 'Não'],
  ['Suco de Laranja 500ml', 'Bebidas', 12.9, 0, 'Laranja espremida na hora, sem conservantes. Adoce do seu jeito: peça na observação.', 'assets/suco.svg', 'Não'],
  ['Milkshake de Chocolate', 'Bebidas', 18.9, 0, 'Sorvete de chocolate batido com leite, calda de chocolate e chantilly. 400ml.', 'assets/milkshake.svg', 'Não'],
  ['Açaí 500ml', 'Sobremesas', 22.9, 0, 'Açaí cremoso com banana, morango, granola e leite condensado.', 'assets/acai.svg', 'Sim'],
  ['Brownie com Sorvete', 'Sobremesas', 19.9, 0, 'Brownie de chocolate meio amargo quentinho, bola de sorvete de creme e calda quente.', 'assets/brownie.svg', 'Não']
];
// [id, nome, preco, categoria] — categoria vazia = vale para todas
var ADICIONAIS_INICIAIS = [
  ['adic-bacon-extra', 'Bacon extra', 6, 'Lanches'],
  ['adic-cheddar-extra', 'Cheddar extra', 4, 'Lanches'],
  ['adic-ovo', 'Ovo', 3.5, 'Lanches'],
  ['adic-molho-casa', 'Molho da casa', 3, 'Lanches'],
  ['adic-borda-catupiry', 'Borda de catupiry', 8, 'Pizzas'],
  ['adic-queijo-extra', 'Queijo extra', 7, 'Pizzas'],
  ['adic-calabresa-extra', 'Calabresa extra', 9, 'Pizzas'],
  ['adic-molho-cheddar', 'Molho cheddar', 5, 'Porções'],
  ['adic-maionese-temperada', 'Maionese temperada', 3, 'Porções'],
  ['adic-bacon-crocante', 'Bacon crocante', 6, 'Porções'],
  ['adic-chantilly-bebida', 'Chantilly', 4, 'Bebidas'],
  ['adic-calda-bebida', 'Calda extra', 3, 'Bebidas'],
  ['adic-leite-ninho', 'Leite ninho', 4, 'Sobremesas'],
  ['adic-calda-sobremesa', 'Calda extra', 3, 'Sobremesas'],
  ['adic-chantilly-sobremesa', 'Chantilly', 4, 'Sobremesas']
];
var IDS_ITENS_INICIAIS = ['item-smash', 'item-bacon', 'item-chicken', 'item-veggie',
  'item-pizza-cal', 'item-pizza-mar', 'item-fries', 'item-wings', 'item-onion',
  'item-suco', 'item-milkshake', 'item-acai', 'item-brownie'];
var STATUS_VALIDOS = ['Novo', 'Confirmado', 'Em preparo', 'Saiu para entrega', 'Concluído', 'Cancelado'];
var PASTA_FOTOS = 'MRL Cardápio — Fotos';
var LIMITE_FOTO = 1000000;

// ---------- preparação da planilha ----------
function prepararPlanilha() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(ABAS).forEach(function (nome) {
    var aba = ss.getSheetByName(nome) || ss.insertSheet(nome);
    var cabecalhos = ABAS[nome];
    var atuais = aba.getLastColumn() > 0
      ? aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0]
      : [];
    cabecalhos.forEach(function (cab, i) {
      if (atuais[i] !== cab) aba.getRange(1, i + 1).setValue(cab);
    });
    aba.getRange(1, 1, 1, cabecalhos.length)
      .setBackground('#171200').setFontColor('#f5c518').setFontWeight('bold');
    aba.setFrozenRows(1);
    if (nome !== 'Itens') aba.autoResizeColumns(1, cabecalhos.length);
  });

  var categorias = ss.getSheetByName('Categorias');
  if (categorias.getLastRow() < 2) {
    CATEGORIAS_INICIAIS.forEach(function (nome, i) {
      categorias.appendRow(['cat-' + (i + 1), nome]);
    });
  }
  var itens = ss.getSheetByName('Itens');
  if (itens.getLastRow() < 2) {
    ITENS_INICIAIS.forEach(function (item, i) {
      itens.appendRow([IDS_ITENS_INICIAIS[i], item[0], item[1], item[2], item[3],
        item[4], item[5], item[6], 'Sim', hoje_()]);
    });
  }
  var adicionais = ss.getSheetByName('Adicionais');
  if (adicionais.getLastRow() < 2) {
    ADICIONAIS_INICIAIS.forEach(function (adic) {
      adicionais.appendRow([adic[0], adic[1], adic[2], adic[3], 'Sim']);
    });
  }
  var config = ss.getSheetByName('Configuracoes');
  if (config.getLastRow() < 2) {
    Object.keys(CONFIG_INICIAL).forEach(function (chave) {
      config.appendRow([chave, CONFIG_INICIAL[chave]]);
    });
  }
  ['Página1', 'Sheet1', 'Planilha1'].forEach(function (nome) {
    var aba = ss.getSheetByName(nome);
    if (aba && aba.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(aba);
  });
  var migradas = migrarFotosAntigas_(itens);
  formatarItens_(itens);
  return 'Planilha preparada: ' + Object.keys(ABAS).join(', ') +
    '. Fotos migradas para o Drive: ' + migradas + '.';
}

function formatarItens_(aba) {
  var larguras = {
    ID: 140, Nome: 210, Categoria: 130, Preco: 90, PrecoPromocional: 130,
    Descricao: 260, Foto: 140, Destaque: 90, Ativo: 70, CriadoEm: 110
  };
  ABAS.Itens.forEach(function (cab, i) {
    if (larguras[cab]) aba.setColumnWidth(i + 1, larguras[cab]);
  });
  aba.setRowHeights(1, 1, 21);
  if (aba.getLastRow() < 2) return;
  var linhas = aba.getLastRow() - 1;
  aba.setRowHeights(2, linhas, 21);
  aba.getRange(2, 1, linhas, ABAS.Itens.length).setVerticalAlignment('middle');
  ['Nome', 'Descricao'].forEach(function (cab) {
    aba.getRange(2, ABAS.Itens.indexOf(cab) + 1, linhas, 1)
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  });
  aba.getRange(2, ABAS.Itens.indexOf('Foto') + 1, linhas, 1)
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
}

function migrarFotosAntigas_(aba) {
  if (aba.getLastRow() < 2) return 0;
  var colFoto = ABAS.Itens.indexOf('Foto') + 1;
  var colNome = ABAS.Itens.indexOf('Nome') + 1;
  var linhas = aba.getLastRow() - 1;
  var fotos = aba.getRange(2, colFoto, linhas, 1).getValues();
  var nomes = aba.getRange(2, colNome, linhas, 1).getValues();
  var migradas = 0;
  fotos.forEach(function (linha, i) {
    var foto = String(linha[0] || '');
    if (foto.indexOf('data:image') !== 0) return;
    try {
      var url = salvarFotoDrive_(foto, nomes[i][0]);
      if (url) {
        aba.getRange(i + 2, colFoto).setValue(url);
        migradas++;
      }
    } catch (err) { /* foto ilegível: deixa como está */ }
  });
  return migradas;
}

// ---------- utilidades ----------
function aba_(nome) {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nome);
}
function lerAba_(nome) {
  var aba = aba_(nome);
  if (!aba || aba.getLastRow() < 2) return [];
  var valores = aba.getDataRange().getValues();
  var cab = valores[0];
  return valores.slice(1).filter(function (linha) { return linha[0] !== ''; }).map(function (linha) {
    var obj = {};
    cab.forEach(function (c, i) { obj[c] = linha[i]; });
    return obj;
  });
}
function linhaDoId_(nome, id) {
  var aba = aba_(nome);
  if (!aba || aba.getLastRow() < 2) return -1;
  var ids = aba.getRange(2, 1, aba.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return i + 2;
  }
  return -1;
}
function gravarLinha_(nome, valores) {
  var aba = aba_(nome);
  var linha = linhaDoId_(nome, valores[0]);
  if (linha > 0) aba.getRange(linha, 1, 1, valores.length).setValues([valores]);
  else aba.appendRow(valores);
}
function excluirPorId_(nome, id) {
  var linha = linhaDoId_(nome, id);
  if (linha > 0) aba_(nome).deleteRow(linha);
}
function hoje_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}
function dataISO_(valor) {
  if (!valor) return '';
  if (valor instanceof Date) {
    return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(valor).slice(0, 10);
}
function numero_(valor) {
  var n = Number(valor);
  return isNaN(n) ? 0 : n;
}
function sim_(valor) {
  var v = String(valor == null ? '' : valor).toLowerCase();
  return v === 'sim' || v === 'true' || v === '1';
}
function ativo_(valor) {
  var v = String(valor == null ? '' : valor).toLowerCase();
  return v !== 'não' && v !== 'nao' && valor !== false;
}
function novoId_(prefixo) {
  return prefixo + '-' + new Date().getTime() + '-' + Math.floor(Math.random() * 100000);
}
function resposta_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
function senhaConfere_(chave) {
  var senha = PropertiesService.getScriptProperties().getProperty('SENHA_CARDAPIO');
  if (!senha) return 'senha_nao_configurada';
  return String(chave || '') === senha ? '' : 'senha_incorreta';
}
function semAcento_(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
function arredondar_(v) {
  return Math.round(v * 100) / 100;
}

// ---------- montagem dos objetos ----------
function lerConfig_() {
  var config = {};
  Object.keys(CONFIG_INICIAL).forEach(function (chave) { config[chave] = CONFIG_INICIAL[chave]; });
  lerAba_('Configuracoes').forEach(function (linha) {
    if (linha.Chave) config[linha.Chave] = linha.Valor;
  });
  config.taxaEntrega = numero_(config.taxaEntrega);
  config.cupomPercentual = numero_(config.cupomPercentual);
  config.cupomCodigo = String(config.cupomCodigo || '');
  config.whatsapp = String(config.whatsapp || '');
  config.aberto = ativo_(config.aberto) && String(config.aberto).toLowerCase() !== '';
  return config;
}
function montarItem_(i) {
  return {
    id: String(i.ID), nome: i.Nome, categoria: i.Categoria,
    preco: numero_(i.Preco), precoPromo: numero_(i.PrecoPromocional),
    descricao: i.Descricao || '', foto: i.Foto || '',
    destaque: sim_(i.Destaque), ativo: ativo_(i.Ativo)
  };
}
function montarAdicional_(a) {
  return {
    id: String(a.ID), nome: a.Nome, preco: numero_(a.Preco),
    categoria: a.Categoria || '', ativo: ativo_(a.Ativo)
  };
}
function montarPedidos_() {
  var itens = lerAba_('ItensPedido');
  return lerAba_('Pedidos').map(function (p) {
    return {
      id: String(p.ID), numero: numero_(p.Numero), cliente: p.Cliente,
      telefone: String(p.Telefone || ''), entrega: p.Entrega, endereco: p.Endereco || '',
      pagamento: p.Pagamento, troco: numero_(p.Troco), cupom: p.Cupom || '',
      subtotal: numero_(p.Subtotal), desconto: numero_(p.Desconto),
      taxa: numero_(p.TaxaEntrega), total: numero_(p.Total), status: p.Status,
      criadoEm: dataISO_(p.CriadoEm),
      itens: itens.filter(function (i) { return String(i.PedidoId) === String(p.ID); }).map(function (i) {
        return {
          itemId: String(i.ItemId), nome: i.ItemNome,
          adicionais: String(i.Adicionais || '').split(',').map(function (n) { return n.trim(); })
            .filter(Boolean).map(function (n) { return { id: '', nome: n, preco: 0 }; }),
          observacao: i.Observacao || '',
          qtd: numero_(i.Quantidade), preco: numero_(i.PrecoUnitario)
        };
      })
    };
  }).sort(function (a, b) { return b.numero - a.numero; });
}
function dadosPublicos_() {
  return {
    ok: true,
    config: lerConfig_(),
    categorias: lerAba_('Categorias').map(function (c) { return c.Nome; }),
    itens: lerAba_('Itens').map(montarItem_).filter(function (i) { return i.ativo; }),
    adicionais: lerAba_('Adicionais').map(montarAdicional_).filter(function (a) { return a.ativo; })
  };
}
function dadosPainel_() {
  var dados = dadosPublicos_();
  dados.itens = lerAba_('Itens').map(montarItem_);
  dados.adicionais = lerAba_('Adicionais').map(montarAdicional_);
  dados.pedidos = montarPedidos_();
  return dados;
}

// ---------- fotos no Drive ----------
function pastaFotos_() {
  var pastas = DriveApp.getFoldersByName(PASTA_FOTOS);
  while (pastas.hasNext()) {
    var pasta = pastas.next();
    if (!pasta.isTrashed()) return pasta;
  }
  return DriveApp.createFolder(PASTA_FOTOS);
}
function salvarFotoDrive_(dataUrl, nomeItem) {
  var partes = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/.exec(dataUrl);
  if (!partes) return '';
  var mime = partes[1].toLowerCase();
  var extensoes = {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
    'image/gif': 'gif', 'image/svg+xml': 'svg'
  };
  var base = semAcento_(nomeItem).replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '').slice(0, 40) || 'item';
  var nomeArquivo = base + '-' + new Date().getTime() + '.' + (extensoes[mime] || 'jpg');
  var blob = Utilities.newBlob(Utilities.base64Decode(partes[2]), mime, nomeArquivo);
  var arquivo = pastaFotos_().createFile(blob);
  arquivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?id=' + arquivo.getId() + '&sz=w1000';
}
function resolverFoto_(foto, nomeItem) {
  if (foto.indexOf('data:') !== 0) return foto;
  if (foto.indexOf('data:image') !== 0) return null;
  if (foto.length > LIMITE_FOTO) return null;
  return salvarFotoDrive_(foto, nomeItem) || null;
}

// ---------- gravações do painel ----------
function salvarItem_(item) {
  if (!item || !item.nome) return 'item_invalido';
  var fotoBruta = String(item.foto || '');
  if (fotoBruta.length > LIMITE_FOTO) return 'foto_muito_grande';
  var foto;
  try {
    foto = resolverFoto_(fotoBruta, item.nome);
  } catch (err) {
    return 'foto_invalida';
  }
  if (foto === null) return 'foto_invalida';
  var id = item.id || novoId_('item');
  var existente = lerAba_('Itens').filter(function (i) { return String(i.ID) === String(id); })[0];
  gravarLinha_('Itens', [
    id, item.nome, item.categoria || 'Outros',
    numero_(item.preco), numero_(item.precoPromo),
    item.descricao || '', foto,
    item.destaque ? 'Sim' : 'Não', item.ativo === false ? 'Não' : 'Sim',
    existente ? dataISO_(existente.CriadoEm) : hoje_()
  ]);
  garantirCategoria_(item.categoria);
  return '';
}
function salvarAdicional_(adicional) {
  if (!adicional || !adicional.nome) return 'adicional_invalido';
  var id = adicional.id || novoId_('adic');
  gravarLinha_('Adicionais', [
    id, adicional.nome, numero_(adicional.preco),
    adicional.categoria || '', adicional.ativo === false ? 'Não' : 'Sim'
  ]);
  if (adicional.categoria) garantirCategoria_(adicional.categoria);
  return '';
}
function garantirCategoria_(nome) {
  var limpo = String(nome || '').trim();
  if (!limpo) return '';
  var existente = lerAba_('Categorias').filter(function (c) {
    return semAcento_(c.Nome) === semAcento_(limpo);
  })[0];
  if (existente) return existente.Nome;
  aba_('Categorias').appendRow([novoId_('cat'), limpo]);
  return limpo;
}
function trocarCategoria_(antigo, novo, abaNome, coluna) {
  var aba = aba_(abaNome);
  if (!aba || aba.getLastRow() < 2) return;
  var valores = aba.getRange(2, coluna, aba.getLastRow() - 1, 1).getValues();
  valores.forEach(function (linha, i) {
    if (semAcento_(linha[0]) === semAcento_(antigo)) aba.getRange(i + 2, coluna).setValue(novo);
  });
}
function renomearCategoria_(antigo, novo) {
  var limpo = String(novo || '').trim();
  if (!antigo || !limpo) return 'categoria_invalida';
  var existe = lerAba_('Categorias').some(function (c) {
    return semAcento_(c.Nome) === semAcento_(limpo) && semAcento_(c.Nome) !== semAcento_(antigo);
  });
  if (existe) return 'categoria_ja_existe';
  trocarCategoria_(antigo, limpo, 'Categorias', 2);
  trocarCategoria_(antigo, limpo, 'Itens', ABAS.Itens.indexOf('Categoria') + 1);
  trocarCategoria_(antigo, limpo, 'Adicionais', ABAS.Adicionais.indexOf('Categoria') + 1);
  return '';
}
function excluirCategoria_(nome) {
  garantirCategoria_('Outros');
  lerAba_('Categorias').forEach(function (c) {
    if (semAcento_(c.Nome) === semAcento_(nome)) excluirPorId_('Categorias', c.ID);
  });
  // itens da categoria excluída vão para "Outros"; adicionais passam a
  // valer para todas as categorias (Categoria vazia). Nada é apagado.
  trocarCategoria_(nome, 'Outros', 'Itens', ABAS.Itens.indexOf('Categoria') + 1);
  trocarCategoria_(nome, '', 'Adicionais', ABAS.Adicionais.indexOf('Categoria') + 1);
  return '';
}
function salvarConfig_(config) {
  if (!config) return 'config_invalida';
  var aba = aba_('Configuracoes');
  Object.keys(CONFIG_INICIAL).forEach(function (chave) {
    if (config[chave] === undefined) return;
    var valor = config[chave];
    if (chave === 'aberto') valor = (valor === true || sim_(valor)) ? 'Sim' : 'Não';
    var linha = -1;
    if (aba.getLastRow() >= 2) {
      var chaves = aba.getRange(2, 1, aba.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < chaves.length; i++) {
        if (String(chaves[i][0]) === chave) { linha = i + 2; break; }
      }
    }
    if (linha > 0) aba.getRange(linha, 2).setValue(valor);
    else aba.appendRow([chave, valor]);
  });
  return '';
}
function atualizarStatusPedido_(id, status) {
  if (STATUS_VALIDOS.indexOf(status) < 0) return 'status_invalido';
  var linha = linhaDoId_('Pedidos', id);
  if (linha < 0) return 'pedido_nao_encontrado';
  aba_('Pedidos').getRange(linha, ABAS.Pedidos.indexOf('Status') + 1).setValue(status);
  return '';
}

// ---------- pedido público (sem senha) ----------
function registrarPedido_(pedido) {
  if (!pedido || !pedido.cliente || !pedido.itens || !pedido.itens.length) return { erro: 'pedido_invalido' };
  var config = lerConfig_();
  if (!config.aberto) return { erro: 'loja_fechada' };
  var cardapio = {};
  lerAba_('Itens').map(montarItem_).forEach(function (i) { cardapio[i.id] = i; });
  var adicionaisPorId = {};
  lerAba_('Adicionais').map(montarAdicional_).forEach(function (a) { adicionaisPorId[a.id] = a; });

  var itens = [];
  var subtotal = 0;
  for (var i = 0; i < pedido.itens.length; i++) {
    var linha = pedido.itens[i];
    var item = cardapio[linha.itemId];
    var qtd = Math.floor(numero_(linha.qtd));
    if (!item || !item.ativo || qtd < 1 || qtd > 99) return { erro: 'item_invalido' };
    // preço sempre recalculado pela planilha, nunca pelo navegador
    var unitario = (item.precoPromo > 0 && item.precoPromo < item.preco)
      ? item.precoPromo : item.preco;
    var nomesAdicionais = [];
    var pedidosAdicionais = linha.adicionais || [];
    for (var j = 0; j < pedidosAdicionais.length; j++) {
      var adic = adicionaisPorId[pedidosAdicionais[j].id];
      if (!adic || !adic.ativo) return { erro: 'adicional_invalido' };
      if (adic.categoria && semAcento_(adic.categoria) !== semAcento_(item.categoria)) {
        return { erro: 'adicional_invalido' };
      }
      unitario += adic.preco;
      nomesAdicionais.push(adic.nome);
    }
    unitario = arredondar_(unitario);
    subtotal += qtd * unitario;
    itens.push({
      itemId: item.id, nome: item.nome, adicionais: nomesAdicionais.join(', '),
      observacao: String(linha.observacao || '').slice(0, 160), qtd: qtd, preco: unitario
    });
  }
  subtotal = arredondar_(subtotal);
  var desconto = 0;
  var cupom = '';
  if (pedido.cupom && config.cupomCodigo &&
      semAcento_(pedido.cupom) === semAcento_(config.cupomCodigo) && config.cupomPercentual > 0) {
    desconto = arredondar_(subtotal * config.cupomPercentual / 100);
    cupom = config.cupomCodigo;
  }
  var entrega = pedido.entrega === 'Retirada' ? 'Retirada' : 'Entrega';
  if (entrega === 'Entrega' && !String(pedido.endereco || '').trim()) return { erro: 'endereco_obrigatorio' };
  var taxa = entrega === 'Entrega' ? config.taxaEntrega : 0;
  var total = arredondar_(subtotal - desconto + taxa);

  var numero = 1001;
  lerAba_('Pedidos').forEach(function (p) { numero = Math.max(numero, numero_(p.Numero) + 1); });
  var id = novoId_('ped');
  aba_('Pedidos').appendRow([
    id, numero, String(pedido.cliente).slice(0, 60), String(pedido.telefone || '').slice(0, 20),
    entrega, String(pedido.endereco || '').slice(0, 160),
    ['Pix', 'Cartão', 'Dinheiro'].indexOf(pedido.pagamento) >= 0 ? pedido.pagamento : 'Pix',
    numero_(pedido.troco), cupom, subtotal, desconto, taxa, total, 'Novo', hoje_()
  ]);
  itens.forEach(function (item) {
    aba_('ItensPedido').appendRow([
      novoId_('itemped'), id, item.itemId, item.nome, item.adicionais,
      item.observacao, item.qtd, item.preco, arredondar_(item.qtd * item.preco)
    ]);
  });
  return { ok: true, numero: numero, subtotal: subtotal, desconto: desconto, taxa: taxa, total: total };
}

// ---------- entrada HTTP ----------
function doGet(e) {
  var acao = (e && e.parameter && e.parameter.acao) || '';
  try {
    if (acao === 'dados') return resposta_(dadosPublicos_());
    if (acao === 'painel') {
      var erro = senhaConfere_(e.parameter.chave);
      if (erro) return resposta_({ ok: false, erro: erro });
      return resposta_(dadosPainel_());
    }
    return resposta_({ ok: true, servico: 'mrl-cardapio' });
  } catch (err) {
    return resposta_({ ok: false, erro: 'erro_interno' });
  }
}

function doPost(e) {
  var corpo = {};
  try { corpo = JSON.parse(e.postData.contents || '{}'); } catch (err) { corpo = {}; }
  var trava = LockService.getScriptLock();
  trava.waitLock(20000);
  try {
    if (corpo.acao === 'registrarPedido') {
      var resultado = registrarPedido_(corpo.pedido);
      return resposta_(resultado.erro ? { ok: false, erro: resultado.erro } : resultado);
    }
    var erroSenha = senhaConfere_(corpo.chave);
    if (erroSenha) return resposta_({ ok: false, erro: erroSenha });
    var erro = '';
    if (corpo.acao === 'salvarItem') erro = salvarItem_(corpo.item);
    else if (corpo.acao === 'excluirItem') excluirPorId_('Itens', corpo.id);
    else if (corpo.acao === 'salvarAdicional') erro = salvarAdicional_(corpo.adicional);
    else if (corpo.acao === 'excluirAdicional') excluirPorId_('Adicionais', corpo.id);
    else if (corpo.acao === 'salvarCategoria') garantirCategoria_(corpo.nome);
    else if (corpo.acao === 'renomearCategoria') erro = renomearCategoria_(corpo.antigo, corpo.novo);
    else if (corpo.acao === 'excluirCategoria') erro = excluirCategoria_(corpo.nome);
    else if (corpo.acao === 'salvarConfig') erro = salvarConfig_(corpo.config);
    else if (corpo.acao === 'atualizarStatusPedido') erro = atualizarStatusPedido_(corpo.id, corpo.status);
    else erro = 'acao_desconhecida';
    return resposta_(erro ? { ok: false, erro: erro } : { ok: true });
  } catch (err) {
    return resposta_({ ok: false, erro: 'erro_interno' });
  } finally {
    trava.releaseLock();
  }
}
