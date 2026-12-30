// Interface do Faroeste FC. Toda a persistência passa por save() e loadFromServer() (/api/state).
// Local: server.py (SQLite), sem senha. Publicado (Cloudflare): functions/api (D1); todos veem, só quem tem a senha edita.
var STORAGE_KEY = 'faroeste-fc-v1';

// Garante que o calendário salvo tenha todas as datas do calendário embutido (sem duplicar).
function mergeCalendar(d) {
  d.calendar = d.calendar || [];
  var key = function (it) { return it.date || (it.nome + it.ano + it.mes); };
  var have = {};
  d.calendar.forEach(function (it) { have[key(it)] = 1; });
  buildCalendar().forEach(function (it) { if (!have[key(it)]) d.calendar.push(it); });
}

// Deixa os dados prontos para uso: completa calendário e lista inicial de jogadores.
function normalize(d) {
  if (!(d && d.players && d.sundays)) d = { players: [], sundays: [] };
  mergeCalendar(d);
  if (!d.jogadoresImportados) {
    var nomes = d.players.map(function (p) { return p.nome.toLowerCase(); });
    JOGADORES_INICIAIS.forEach(function (j, i) {
      if (nomes.indexOf(j[0].toLowerCase()) < 0) d.players.push({ id: uid() + i, nome: j[0], pos: j[1] });
    });
    d.jogadoresImportados = true;
  }
  return d;
}

function readLocal() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (e) { return null; }
}

// Fonte da verdade: banco no servidor (/api/state). O localStorage é só um espelho.
// Só gravamos no servidor depois de conseguir lê-lo, para nunca sobrescrever o banco com dados vazios.
var serverOk = false;
var avisouErro = false;
var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
var SENHA_KEY = 'faroeste-senha';
var senha = LOCAL ? '' : (localStorage.getItem(SENHA_KEY) || '');
var canEdit = LOCAL || !!senha;
var versao;           // versão dos dados no servidor (só existe no site publicado)
var gravando = false, pendente = false;

function setSenha(p) {
  senha = p; canEdit = LOCAL || !!p;
  if (p) localStorage.setItem(SENHA_KEY, p); else localStorage.removeItem(SENHA_KEY);
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  if (!serverOk || !canEdit) return;
  if (gravando) { pendente = true; return; } // grava uma de cada vez, para a versão não conflitar
  gravando = true;
  var h = { 'Content-Type': 'application/json' };
  if (senha) h['X-Senha'] = senha;
  if (versao !== undefined) h['X-Versao'] = versao;
  var fim = function () { gravando = false; if (pendente) { pendente = false; save(); } };
  fetch('/api/state', { method: 'PUT', headers: h, body: JSON.stringify(state) })
    .then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) { setSenha(''); alert('Senha de edição inválida. O site voltou para o modo leitura.'); render(); }
        else if (r.status === 409) { pendente = false; alert('Outra pessoa salvou dados depois que você abriu a página. Vou carregar os dados mais recentes: refaça a sua última alteração.'); loadFromServer(); }
        else if (!r.ok) throw new Error(r.status);
        else if (j.v !== undefined) versao = j.v;
        fim();
      });
    })
    .catch(function () {
      fim();
      if (avisouErro) return;
      avisouErro = true;
      alert('Não foi possível gravar os dados no servidor. Verifique a conexão (no computador local, o servidor "python3 server.py" precisa estar rodando).');
    });
}

function loadFromServer() {
  fetch('/api/state').then(function (r) { return r.json(); }).then(function (res) {
    serverOk = true;
    versao = res.v;
    if (res.data) {
      state = normalize(res.data);
      ui.year = years()[0];
      render();
    }
    save(); // banco vazio: grava o que já existia no navegador; senão, grava o estado normalizado
  }).catch(function () {
    alert('Não foi possível carregar os dados do servidor: o que aparece pode estar desatualizado. (No computador local, inicie com "python3 server.py".)');
  });
}

var state = normalize(readLocal());
var ui = { view: 'ranking', sundayId: null, sumula: null, year: null, month: null, sort: { key: 'pontos', dir: -1 } };
ui.year = years()[0];

var $app = document.getElementById('app');
var $nav = document.getElementById('nav');

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function fmtDate(d) { var p = d.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function lastSunday() {
  var d = new Date();
  d.setDate(d.getDate() - d.getDay());
  var m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}
function player(id) { return state.players.filter(function (p) { return p.id === id; })[0]; }
function pname(id) { var p = player(id); return p ? p.nome : '?'; }
function sunday() { return state.sundays.filter(function (s) { return s.id === ui.sundayId; })[0]; }
function colorHex(id) { return Logic.COLORS.filter(function (c) { return c.id === id; })[0].hex; }
function teamTag(id) {
  return '<span class="cor" style="--tc:' + colorHex(id) + '"></span>' + Logic.colorName(id);
}

function years() {
  var set = {};
  set[new Date().getFullYear()] = 1;
  state.sundays.forEach(function (s) { set[String(s.date).slice(0, 4)] = 1; });
  state.calendar.forEach(function (it) { set[it.ano] = 1; });
  return Object.keys(set).sort().reverse();
}

// ---------- Views ----------
function renderNav() {
  var items = [['ranking', 'Classificação'], ['ouroprata', 'Ouro/Prata'], ['estatisticas', 'Estatísticas'], ['calendario', 'Calendário'], ['domingos', 'Domingos'], ['jogadores', 'Jogadores']];
  var cur = ui.view === 'domingo' ? 'domingos' : ui.view;
  $nav.innerHTML = items.map(function (i) {
    return '<button data-a="nav" data-v="' + i[0] + '" class="' + (cur === i[0] ? 'on' : '') + '">' + i[1] + '</button>';
  }).join('');
}

function yearSelect() {
  return '<select data-c="year">' + years().map(function (y) {
    return '<option ' + (String(y) === String(ui.year) ? 'selected' : '') + '>' + y + '</option>';
  }).join('') + '</select>';
}

var COLS = [
  ['nome', 'Jogador'], ['pos', 'Posição'], ['pontos', 'Pontuação'], ['campeao', 'Títulos'],
  ['vice', 'Vice'], ['ultimo', '- 1'], ['gols', 'Gols'], ['assist', 'Assistências'],
  ['zagueiro', 'P. de Defesa'], ['coringa', 'Coringa'], ['capitao', 'Capitão'],
  ['melhor', 'Melhor do Domingo'], ['faltas', 'Faltas'], ['presencas', 'Presença'], ['pct', '% Presença']
];

function viewRanking() {
  var tot = Logic.playerTotals(state, ui.year);
  var held = Logic.sundaysHeld(state, ui.year);
  var rows = Object.keys(tot).map(function (k) {
    tot[k].pct = held ? Math.round(tot[k].presencas / held * 100) : 0;
    return tot[k];
  });
  var k = ui.sort.key, dir = ui.sort.dir;
  rows.sort(function (a, b) {
    var r = typeof a[k] === 'string' ? a[k].localeCompare(b[k]) : a[k] - b[k];
    // Desempate: pontos, mais títulos, mais vices, menos "- 1", e por fim o nome.
    return (r * dir) || (b.pontos - a.pontos) || (b.campeao - a.campeao) || (b.vice - a.vice) ||
      (a.ultimo - b.ultimo) || a.nome.localeCompare(b.nome);
  });
  var head = COLS.map(function (c) {
    var arrow = c[0] === k ? (dir > 0 ? ' ▲' : ' ▼') : '';
    return '<th class="ord ' + (c[0] === 'nome' ? 'nome' : '') + '" data-a="sort" data-k="' + c[0] + '">' + c[1] + arrow + '</th>';
  }).join('');
  var body = rows.map(function (r, i) {
    return '<tr><td>' + (i + 1) + '</td><td class="nome">' + esc(r.nome) + '</td><td>' + esc(r.pos) +
      '</td><td class="destaque ' + (r.pontos < 0 ? 'neg' : '') + '">' + r.pontos + '</td><td>' +
      r.campeao + '</td><td>' + r.vice + '</td><td>' + r.ultimo + '</td><td>' + r.gols + '</td><td>' +
      r.assist + '</td><td>' + r.zagueiro + '</td><td>' + (r.pos === 'Goleiro' ? '–' : String(r.coringa).replace('.', ',')) + '</td><td>' + r.capitao + '</td><td>' +
      r.melhor + '</td><td>' + r.faltas + '</td><td>' + r.presencas + '</td><td>' + r.pct + '%</td></tr>';
  }).join('');
  return '<div class="barra"><h2>Classificação geral <small class="regra">Desempate (mesma pontuação): 1º mais títulos · 2º mais vices · 3º menos "- 1"</small></h2>' + yearSelect() + '</div>' +
    '<div class="card tabela-wrap">' + (rows.length
      ? '<table class="rank"><thead><tr><th>#</th>' + head + '</tr></thead><tbody>' + body + '</tbody></table>'
      : '<p class="vazio">Nenhum jogador cadastrado ainda.</p>') + '</div>';
}

// Times Ouro/Prata: ordem da Classificação geral (pontos, títulos, vices, menos "- 1", nome).
// Ouro = 6 melhores jogadores de linha + melhor goleiro; Prata = 7º ao 12º de linha + 2º goleiro; Demais = o resto.
function viewOuroPrata() {
  var tot = Logic.playerTotals(state, ui.year);
  var rows = Object.keys(tot).map(function (k) { return tot[k]; }).sort(function (a, b) {
    return (b.pontos - a.pontos) || (b.campeao - a.campeao) || (b.vice - a.vice) || (a.ultimo - b.ultimo) || a.nome.localeCompare(b.nome);
  });
  var linha = rows.filter(function (r) { return r.pos !== 'Goleiro'; });
  var gks = rows.filter(function (r) { return r.pos === 'Goleiro'; });
  var grupos = [
    ['ouro', 'Time Ouro', '6 primeiros jogadores de linha + 1º goleiro', linha.slice(0, 6).concat(gks.slice(0, 1))],
    ['prata', 'Time Prata', '7º ao 12º jogador de linha + 2º goleiro', linha.slice(6, 12).concat(gks.slice(1, 2))],
    ['bronze', 'Demais jogadores', 'Restante dos jogadores de linha e goleiros', linha.slice(12).concat(gks.slice(2))]
  ];
  var quadro = function (g) {
    var body = g[3].map(function (r, i) {
      return '<tr><td>' + (i + 1) + '</td><td class="nome">' + esc(r.nome) + '</td><td>' + esc(r.pos) +
        '</td><td class="destaque ' + (r.pontos < 0 ? 'neg' : '') + '">' + r.pontos + '</td><td>' + r.campeao + '</td><td>' + r.vice + '</td><td>' + r.ultimo + '</td></tr>';
    }).join('');
    return '<div class="card tabela-wrap quadro-' + g[0] + '"><h3>' + g[1] + ' <small class="regra-card">' + g[2] + '</small></h3>' + (g[3].length
      ? '<table class="rank"><thead><tr><th>#</th><th class="nome">Jogador</th><th>Posição</th><th>Pontos</th><th>Títulos</th><th>Vice</th><th>- 1</th></tr></thead><tbody>' + body + '</tbody></table>'
      : '<p class="vazio">Nenhum jogador neste grupo.</p>') + '</div>';
  };
  return '<div class="barra"><h2>Ouro / Prata <small class="regra">Mesma pontuação e desempate da Classificação geral de ' + ui.year + '</small></h2>' + yearSelect() + '</div>' +
    '<div class="estat-grid">' + grupos.map(quadro).join('') + '</div>';
}

function fmt(n, d) { return n.toFixed(d).replace('.', ','); }

// top: quantos primeiros recebem destaque (1º amarelo; 2º em diante com cores próprias).
function estTable(titulo, cols, rows, cls, top) {
  var head = '<th>#</th>' + cols.map(function (c) { return '<th class="' + (c[2] || '') + '">' + c[0] + '</th>'; }).join('');
  var body = rows.map(function (r, i) {
    return '<tr class="' + (i === 0 ? 'lider' : (i < (top || 0) ? 'pos' + (i + 1) : '')) + '"><td>' + (i + 1) + '</td>' + cols.map(function (c) {
      return '<td class="' + (c[2] || '') + '">' + c[1](r) + '</td>';
    }).join('') + '</tr>';
  }).join('');
  return '<div class="card tabela-wrap ' + (cls || '') + '"><h3>' + titulo + '</h3>' + (rows.length
    ? '<table class="rank"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table>'
    : '<p class="vazio">Nenhum dado em ' + ui.year + '.</p>') + '</div>';
}

function viewEstatisticas() {
  var tot = Logic.playerTotals(state, ui.year), gs = Logic.playerGameStats(state, ui.year);
  var all = Object.keys(tot).map(function (k) {
    var t = tot[k], g = gs[k];
    t.jogos = g.jogos; t.gs = g.gs; t.cs = g.cs; t.gk = g.gk;
    t.mediaG = g.jogos ? t.gols / g.jogos : 0;
    t.mediaA = g.jogos ? t.assist / g.jogos : 0;
    return t;
  });
  var por = function (lista, cmp) { return lista.slice().sort(function (a, b) { return cmp(a, b) || a.nome.localeCompare(b.nome); }); };
  var nome = ['Nome', function (r) { return esc(r.nome); }, 'nome'];
  var num = function (titulo, key) { return [titulo, function (r) { return r[key]; }]; };

  var titulos = por(all.filter(function (r) { return r.campeao + r.vice + r.ultimo > 0; }), function (a, b) {
    return (b.campeao - a.campeao) || (b.vice - a.vice) || (a.ultimo - b.ultimo);
  });
  var art = por(all.filter(function (r) { return r.gols > 0; }), function (a, b) { return (b.gols - a.gols) || (b.mediaG - a.mediaG); });
  var ass = por(all.filter(function (r) { return r.assist > 0; }), function (a, b) { return (b.assist - a.assist) || (b.mediaA - a.mediaA); });
  var cor = por(all.filter(function (r) { return r.presencas > 0 && r.pos !== 'Goleiro'; }), function (a, b) { return b.coringa - a.coringa; });
  var gol = por(all.filter(function (r) { return r.gk.jogos > 0; }), function (a, b) {
    return (a.gk.gs / a.gk.jogos - b.gk.gs / b.gk.jogos) || (b.gk.cs - a.gk.cs);
  });
  var falt = por(all.filter(function (r) { return r.faltas > 0; }), function (a, b) { return b.faltas - a.faltas; });
  var zag = por(all.filter(function (r) { return r.pos === 'Zagueiro' && r.jogos > 0; }), function (a, b) {
    return (b.zagueiro - a.zagueiro) || (a.gs / a.jogos - b.gs / b.jogos);
  });

  return '<div class="barra"><h2>Estatísticas <small class="regra">Médias por jogo disputado pelo time do jogador (jogos com placar). Copa não entra.</small></h2>' + yearSelect() + '</div>' +
    '<div class="estat-grid">' +
    estTable('Títulos', [nome, num('Títulos', 'campeao'), num('Vices', 'vice'), num('- 1', 'ultimo')], titulos, '', 3) +
    estTable('Artilheiros', [nome, num('Gols', 'gols'), ['Média de gols', function (r) { return fmt(r.mediaG, 2); }]], art, '', 5) +
    estTable('Assistências', [nome, num('Assistências', 'assist'), ['Média de assist.', function (r) { return fmt(r.mediaA, 2); }]], ass, '', 5) +
    estTable('Coringa <small class="regra-card">Soma por domingo: gol 0,5 · assistência 0,5 · vice 1 · título 2 · ponto de defesa 2 · "- 1" −1. Goleiros ficam fora.</small>', [nome, ['Coringa', function (r) { return fmt(r.coringa, 2); }], num('Gols', 'gols'), num('Assistências', 'assist'),
      num('Ponto de defesa', 'zagueiro'), num('Títulos', 'campeao'), num('Vice', 'vice'), num('- 1', 'ultimo')], cor, 'larga', 3) +
    estTable('Goleiros', [['Goleiro', function (r) { return esc(r.nome); }, 'nome'], ['Gols sofridos', function (r) { return r.gk.gs; }],
      ['Média gols sofridos', function (r) { return fmt(r.gk.gs / r.gk.jogos, 2); }],
      ['Jogos sem sofrer gols', function (r) { return r.gk.cs; }]], gol, '', 3) +
    estTable('Zagueiros', [nome, num('Ponto de defesa', 'zagueiro'), num('Gols sofridos', 'gs'),
      ['Média gols sofridos', function (r) { return fmt(r.gs / r.jogos, 2); }], num('Jogos sem sofrer gols', 'cs')], zag, '', 3) +
    estTable('Faltas <small class="regra-card">A falta de ordem N no ano vale −N ponto(s): 1ª −1, 2ª −2, 3ª −3… (total −1, −3, −6…)</small>', [nome, num('Faltas', 'faltas'), ['Pontos perdidos', function (r) { return -(r.faltas * (r.faltas + 1) / 2); }], num('Presenças', 'presencas'),
      ['Domingos', function (r) { return r.datasFaltas.slice().sort().map(function (d) { return fmtDate(d).slice(0, 5); }).join(', '); }]], falt) +
    '</div>';
}

function viewJogadores() {
  var list = state.players.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome); });
  var opts = function (sel) {
    return Logic.POSITIONS.map(function (p) { return '<option ' + (p === sel ? 'selected' : '') + '>' + p + '</option>'; }).join('');
  };
  return '<div class="barra"><h2>Jogadores</h2></div>' +
    '<form class="card barra" data-f="player"><input type="text" name="nome" placeholder="Nome do jogador" required>' +
    '<select name="pos">' + opts() + '</select><button class="ac">Cadastrar</button></form>' +
    '<div class="card tabela-wrap">' + (list.length
      ? '<table><thead><tr><th class="nome">Nome</th><th>Posição</th><th></th></tr></thead><tbody>' +
        list.map(function (p) {
          return '<tr><td class="nome">' + esc(p.nome) + '</td><td><select data-c="pos" data-pid="' + p.id + '">' + opts(p.pos) +
            '</select></td><td><button class="ac perigo" data-a="del-player" data-pid="' + p.id + '">Excluir</button></td></tr>';
        }).join('') + '</tbody></table>'
      : '<p class="vazio">Nenhum jogador cadastrado ainda.</p>') + '</div>';
}

function viewDomingos() {
  var list = state.sundays.filter(function (s) { return String(s.date).slice(0, 4) === String(ui.year); })
    .sort(function (a, b) { return b.date.localeCompare(a.date); });
  return '<div class="barra"><h2>Domingos ' + ui.year + '</h2>' + yearSelect() + '<button class="ac" data-a="add-sunday">+ Novo domingo</button></div>' +
    '<div class="card">' + (list.length ? list.map(function (s) {
      var st = Logic.standings(s), done = Logic.isComplete(s);
      var info = done ? 'Campeão: ' + teamTag(st[0].team) : (s.matches.length ? 'Em andamento' : 'Sem times definidos');
      return '<div class="lista-domingo"><strong>' + fmtDate(s.date) + (s.label ? ' · ' + esc(s.label) : '') + '</strong><span>' + info +
        '</span><button class="ac" data-a="open-sunday" data-id="' + s.id + '">Abrir</button></div>';
    }).join('') : '<p class="vazio">Nenhum domingo cadastrado em ' + ui.year + '.</p>') + '</div>';
}

function sundayByDate(date) {
  return state.sundays.filter(function (s) { return s.date === date; })[0];
}

function viewCalendario() {
  var items = state.calendar.filter(function (it) { return String(it.ano) === String(ui.year); });
  var head = '<div class="barra"><h2>Calendário ' + ui.year + (ui.month ? ' · ' + MESES[ui.month - 1] : '') + '</h2>' +
    (ui.month ? '<button class="ac" data-a="back-month">← Meses</button>' : '') + yearSelect() + '</div>';
  if (!items.length) return head + '<div class="card"><p class="vazio">Nenhum calendário cadastrado para este ano.</p></div>';

  if (!ui.month) {
    return head + '<div class="meses">' + MESES.map(function (nome, i) {
      var doMes = items.filter(function (it) { return it.mes === i + 1; });
      if (!doMes.length) return '';
      var jogos = doMes.filter(function (it) { return it.tipo === 'camp' || it.tipo === 'copa'; });
      var feitos = jogos.filter(function (it) { var s = sundayByDate(it.date); return s && Logic.isComplete(s); }).length;
      return '<button class="mes" data-a="open-month" data-m="' + (i + 1) + '"><strong>' + nome + '</strong><span>' +
        jogos.length + ' jogo(s) · ' + feitos + ' concluído(s)</span></button>';
    }).join('') + '</div>';
  }

  var rows = items.filter(function (it) { return it.mes === ui.month; }).map(function (it) {
    if (it.tipo === 'evento') return '<div class="cal-evento">★ ' + esc(it.nome) + '</div>';
    var jogavel = it.tipo !== 'ferias';
    var s = sundayByDate(it.date), status = '';
    if (s) status = Logic.isComplete(s) ? 'Campeão: ' + teamTag(Logic.standings(s)[0].team) : (s.matches.length ? 'Em andamento' : 'Aberto');
    return '<div class="lista-domingo ' + (jogavel ? '' : 'sem-jogo') + '"><strong>' + fmtDate(it.date) + '</strong>' +
      '<span class="cal-nome"><b>' + esc(it.nome) + '</b>' + (it.obs ? '<small>' + esc(it.obs) + '</small>' : '') + '</span>' +
      '<span>' + status + '</span>' +
      (jogavel ? '<span><button class="ac" data-a="pick-cal" data-date="' + it.date + '">' + (s ? 'Abrir' : 'Selecionar') + '</button>' +
        (s ? ' <button class="ac perigo" data-a="reset-cal" data-date="' + it.date + '" title="Apaga este domingo e volta para Selecionar">Voltar p/ Selecionar</button>' : '') + '</span>' : '<span></span>') + '</div>';
  }).join('');
  return head + '<div class="card">' + rows + '</div>';
}

// Súmula digital do jogo: botões de gol, assistência e gol contra por jogador.
function sumulaCard(s) {
  var sm = ui.sumula;
  if (!sm || sm.sid !== s.id || !s.matches[sm.i]) return '';
  var m = s.matches[sm.i], ev = m.ev || { g: {}, a: {}, og: {} }, sc = Logic.sumulaScore(s, m);
  var teamCol = function (id) {
    var t = s.teams[id], gols = 0, ass = 0;
    var ativos = t.players.filter(function (pid) { return !Logic.absent(s, pid); });
    ativos.forEach(function (pid) { gols += ev.g[pid] || 0; ass += ev.a[pid] || 0; });
    var ctl = function (k, pid, bloqueiaMais) {
      var n = ev[k][pid] || 0, d = 'data-a="ev" data-k="' + k + '" data-pid="' + pid + '"';
      return '<span class="ctl"><button class="sbtn" ' + d + ' data-d="-1" ' + (n ? '' : 'disabled') + '>−</button><b>' + n +
        '</b><button class="sbtn mais" ' + d + ' data-d="1" ' + (bloqueiaMais ? 'disabled' : '') + '>+</button></span>';
    };
    // Sem bloqueio (a ordem dos lançamentos varia): só avisa quando as assistências não fecham com os gols.
    var avisos = [];
    var linhas = ativos.map(function (pid) {
      var g = ev.g[pid] || 0, a = ev.a[pid] || 0, outros = gols - g;
      var erro = a > outros;
      if (erro) avisos.push(esc(pname(pid)) + ': ' + a + ' assist. para ' + outros + ' gol(s) de outros jogadores');
      return '<tr class="' + (erro ? 'alerta' : '') + '"><td class="nome">' + esc(pname(pid)) + (t.gk === pid ? ' <small>(G)</small>' : '') + '</td><td>' + ctl('g', pid, false) +
        '</td><td>' + ctl('a', pid, false) + '</td><td>' + ctl('og', pid, false) + '</td></tr>';
    }).join('');
    return '<div class="sum-time" style="--tc:' + colorHex(id) + '"><h4>' + teamTag(id) + ' <span class="sum-tot">' + gols + ' gol(s) · ' + ass + ' assist.</span></h4>' +
      (ass > gols ? '<div class="aviso">⚠ Assistências (' + ass + ') maiores que gols (' + gols + ')</div>' : '') +
      (avisos.length ? '<div class="aviso">⚠ ' + avisos.join(' · ') + '</div>' : '') +
      '<table class="rank sum"><thead><tr><th class="nome">Nome</th><th>Gol</th><th>Assist.</th><th>Gol contra</th></tr></thead><tbody>' + linhas + '</tbody></table></div>';
  };
  var fin = !!m.fin;
  return '<div class="card sumula"><div class="sum-head"><h3>Súmula</h3><div class="sum-placar">' + teamTag(m.home) + ' <b>' + sc.hg + '</b> x <b>' + sc.ag + '</b> ' + teamTag(m.away) +
    '</div><span class="badge ' + (fin ? 'realizado' : 'andamento') + '">' + (fin ? 'Encerrado' : 'Em jogo') + '</span>' +
    (fin ? '<button class="ac" data-a="sum-reopen">Reabrir jogo</button>' : '<button class="ac" data-a="sum-end">Encerrar jogo</button>') +
    '<button class="ac" data-a="sum-close">Fechar súmula</button></div><div class="sum-cols">' + teamCol(m.home) + teamCol(m.away) + '</div>' +
    '<p class="vazio">Gol contra: vale como gol do adversário no placar e não conta como gol do jogador. O placar entra na classificação ao encerrar o jogo.</p></div>';
}

// Cria a súmula do jogo na primeira ação, avisando se isso substitui lançamentos manuais.
function ensureEv(s, m) {
  if (m.ev) return true;
  var manual = Object.keys(s.stats || {}).some(function (pid) { return ((s.stats[pid].g || 0) + (s.stats[pid].a || 0)) > 0; });
  if (!Logic.usesSumula(s) && manual && !confirm('Este domingo já tem gols/assistências lançados manualmente. Ao usar a súmula, os totais passam a vir só das súmulas e o lançamento manual deixa de contar. Continuar?')) return false;
  if (Logic.played(m) && !confirm('Este jogo já tem placar digitado (' + m.hg + ' x ' + m.ag + '). A súmula vai substituí-lo pelo placar dela ao encerrar o jogo. Continuar?')) return false;
  m.hg = null; m.ag = null;
  m.ev = { g: {}, a: {}, og: {} }; m.fin = false;
  return true;
}

function viewSunday() {
  var s = sunday();
  if (!s) { ui.view = 'domingos'; return viewDomingos(); }
  var assigned = Logic.participants(s);
  var available = state.players.filter(function (p) { return assigned.indexOf(p.id) < 0; })
    .sort(function (a, b) { return a.nome.localeCompare(b.nome); });

  var chk = Logic.goalCheck(s);
  var aviso = function (id) {
    var c = chk[id];
    return c && !c.ok ? '<span class="aviso" title="Placares: ' + c.gp + ' gol(s) · Jogadores: ' + c.jogadores + ' gol(s)">⚠ Gols incompatíveis: placares ' + c.gp + (c.og ? ' (sem ' + c.og + ' gol(s) contra)' : '') + ' × jogadores ' + c.jogadores + '</span>' : '';
  };

  var teams = Logic.COLORS.map(function (c) {
    var t = s.teams[c.id];
    var style = '--tc:' + c.hex;
    if (!t) {
      return '<div class="time off" style="' + style + '"><h3>' + c.nome +
        ' <button class="ac" data-a="team-on" data-color="' + c.id + '">Ativar</button></h3></div>';
    }
    var lis = t.players.map(function (pid) {
      var d = 'data-color="' + c.id + '" data-pid="' + pid + '"';
      var falta = Logic.absent(s, pid);
      return '<li class="' + (falta ? 'faltou' : '') + '"><span>' + esc(pname(pid)) + '</span>' +
        '<button title="Capitão" data-a="cap" ' + d + ' class="' + (t.captain === pid ? 'on' : '') + '">C</button>' +
        '<button title="Goleiro" data-a="gk" ' + d + ' class="' + (t.gk === pid ? 'on' : '') + '">G</button>' +
        '<button title="Faltou (penalidade crescente: 1ª falta -1, 2ª -2, 3ª -3...)" data-a="falta" ' + d + ' class="falta ' + (falta ? 'on' : '') + '">F</button>' +
        '<button title="Remover" data-a="rm" ' + d + '>×</button></li>';
    }).join('');
    var sel = '<select data-c="add-to-team" data-color="' + c.id + '"><option value="">+ jogador</option>' +
      available.map(function (p) { return '<option value="' + p.id + '">' + esc(p.nome) + '</option>'; }).join('') + '</select>';
    return '<div class="time" style="' + style + '"><h3>' + c.nome + ' (' + t.players.length +
      ') <button class="ac perigo" data-a="team-off" data-color="' + c.id + '">Desativar</button></h3>' + aviso(c.id) + '<ul>' + lis + '</ul>' + sel + '</div>';
  }).join('');

  var STATUS = { pendente: 'Pendente', andamento: 'Em andamento', realizado: 'Realizado' };
  var order = s.order || [];
  var jogos = '<p class="vazio">Ative pelo menos 2 times para gerar a tabela de jogos.</p>';
  if (s.matches.length) {
    var slots = s.matches.map(function (_, n) {
      var usados = order.filter(function (k, j) { return k && j !== n; });
      var opts = '<option value="">—</option>' + s.matches.filter(function (m) {
        return usados.indexOf(Logic.matchKey(m)) < 0;
      }).map(function (m) {
        var k = Logic.matchKey(m);
        return '<option value="' + k + '" ' + (order[n] === k ? 'selected' : '') + '>' + Logic.colorName(m.home) + ' x ' + Logic.colorName(m.away) + '</option>';
      }).join('');
      return '<div class="slot"><label>Jogo ' + (n + 1) + '</label><select data-c="slot" data-n="' + n + '">' + opts + '</select></div>';
    }).join('');
    // Jogos com número (Jogo 1, 2, 3...) primeiro, nessa ordem; os sem número depois, na ordem original.
    var seq = s.matches.map(function (_, i) { return i; }).sort(function (x, y) {
      var nx = order.indexOf(Logic.matchKey(s.matches[x])), ny = order.indexOf(Logic.matchKey(s.matches[y]));
      if (nx >= 0 && ny >= 0) return nx - ny;
      if (nx >= 0) return -1;
      if (ny >= 0) return 1;
      return x - y;
    });
    var lista = seq.map(function (i) {
      var m = s.matches[i];
      var sc = m.ev ? Logic.sumulaScore(s, m) : null;
      var inp = function (side) {
        if (sc) return '<input type="number" disabled value="' + sc[side] + '" title="Placar calculado pela súmula">';
        return '<input type="number" min="0" data-c="score" data-i="' + i + '" data-side="' + side + '" value="' + (m[side] === null ? '' : m[side]) + '">';
      };
      var st = Logic.matchStatus(s, m), n = order.indexOf(Logic.matchKey(m));
      return '<div class="jogo"><span class="t">' + teamTag(m.home) + '</span>' + inp('hg') + ' x ' + inp('ag') +
        '<span class="t">' + teamTag(m.away) + '</span><span class="badge ' + st + '">' + STATUS[st] + '</span>' +
        '<span class="nj">' + (n >= 0 ? 'Jogo ' + (n + 1) : '') + '</span>' +
        '<button class="mini ' + (ui.sumula && ui.sumula.sid === s.id && ui.sumula.i === i ? 'on' : '') + '" data-a="open-sumula" data-i="' + i + '">Súmula</button></div>';
    }).join('');
    jogos = '<div class="jogos-cols"><div class="slots">' + slots + '</div><div class="lista-jogos">' + lista + '</div></div>';
  }

  var hl = Logic.highlights(s, state.players);
  var nomes = function (pids) { return pids.map(function (pid) { return esc(pname(pid)); }).join(', '); };
  var tile = function (icone, titulo, corpo, nota) {
    return '<div class="destaque"><div class="d-titulo">' + icone + ' ' + titulo + '</div>' +
      (corpo ? '<div class="d-corpo">' + corpo + '</div>' + (nota ? '<div class="d-nota">' + nota + '</div>' : '')
        : '<div class="d-vazio">' + (nota || '—') + '</div>') + '</div>';
  };
  var aguarda = 'Disponível quando todos os jogos tiverem placar';
  var destaques = '<div class="destaques">' +
    tile('🏆', 'Campeão', hl.campeao ? teamTag(hl.campeao.team) : '', hl.campeao ? nomes(hl.campeao.pids) : aguarda) +
    tile('⚽', 'Artilheiro do dia', hl.artilheiro ? nomes(hl.artilheiro.pids) : '', hl.artilheiro ? hl.artilheiro.valor + ' gol(s)' : 'Nenhum gol lançado') +
    tile('🎯', 'Líder em assistências', hl.assist ? nomes(hl.assist.pids) : '', hl.assist ? hl.assist.valor + ' assistência(s)' : 'Nenhuma assistência lançada') +
    tile('🛡️', 'Zagueiro menos vazado', hl.zagueiro ? nomes(hl.zagueiro.pids) : '', hl.zagueiro ? hl.zagueiro.gc + ' gol(s) sofrido(s) pelo time' : (Logic.isComplete(s) ? 'Nenhum zagueiro no time menos vazado' : aguarda)) +
    tile('🧤', 'Goleiro menos vazado', hl.goleiro ? nomes(hl.goleiro.pids) : '', hl.goleiro ? hl.goleiro.gc + ' gol(s) sofrido(s) pelo time' : (Logic.isComplete(s) ? 'Nenhum goleiro na rodada (marque G no time)' : aguarda)) +
    tile('⭐', 'Melhor do domingo', s.best && player(s.best) ? nomes([s.best]) : '', s.best && player(s.best) ? '' : 'Ainda não definido (escolha em "Melhor do domingo")') +
    '</div>';

  var day = Logic.dayPlayerPoints(s), done = Logic.isComplete(s);
  var st = Logic.standings(s);
  var classif = s.matches.length ? '<table class="rank"><thead><tr><th>#</th><th class="nome">Time</th><th>Pts</th><th>J</th><th>V</th><th>E</th><th>D</th><th>GP</th><th>GC</th><th>SG</th><th>Pts jogadores</th></tr></thead><tbody>' +
    st.map(function (r, i) {
      var pp = Logic.rankPoints(st.length, i);
      return '<tr><td>' + (i + 1) + '</td><td class="nome">' + teamTag(r.team) + aviso(r.team) + '</td><td class="destaque">' + r.pts + '</td><td>' + r.j + '</td><td>' + r.v +
        '</td><td>' + r.e + '</td><td>' + r.d + '</td><td>' + r.gp + '</td><td>' + r.gc + '</td><td>' + r.sg + '</td><td>' +
        (done ? (pp > 0 ? '+' : '') + pp : '–') + '</td></tr>';
    }).join('') + '</tbody></table>' +
    (done ? '' : '<p class="vazio">Pontos dos jogadores são contabilizados quando todos os jogos tiverem placar.</p>') +
    '<div class="criterios"><b>Critérios de desempate</b><ol>' +
    '<li><b>Pontos</b></li>' +
    '<li><b>Saldo de gols</b> — diferença entre gols marcados e sofridos</li>' +
    '<li><b>Gols marcados</b> (gols pró) — maior total de gols feitos</li>' +
    '<li><b>Confronto direto</b> — soma dos pontos nos jogos entre os times empatados</li></ol></div>' : '';

  var ds = Logic.dayStats(s), usaSumula = Logic.usesSumula(s);
  var stats = Logic.activeTeams(s).map(function (id) {
    var ativos = s.teams[id].players.filter(function (pid) { return !Logic.absent(s, pid); });
    return ativos.map(function (pid) {
      var x = ds[pid] || {};
      return '<tr><td class="nome">' + teamTag(id) + (pid === ativos[0] ? aviso(id) : '') + '</td><td class="nome">' + esc(pname(pid)) + '</td>' +
        (usaSumula ? '<td>' + (x.g || 0) + '</td><td>' + (x.a || 0) + '</td></tr>' :
        '<td><input type="number" min="0" data-c="stat" data-k="g" data-pid="' + pid + '" value="' + (x.g || 0) + '"></td>' +
        '<td><input type="number" min="0" data-c="stat" data-k="a" data-pid="' + pid + '" value="' + (x.a || 0) + '"></td></tr>');
    }).join('');
  }).join('');

  var pOpts = function (sel) {
    return '<option value="">—</option>' + assigned.filter(function (pid) { return !Logic.absent(s, pid); }).map(function (pid) {
      return '<option value="' + pid + '" ' + (pid === sel ? 'selected' : '') + '>' + esc(pname(pid)) + '</option>';
    }).join('');
  };

  return '<div class="barra"><h2>Domingo ' + fmtDate(s.date) + (s.label ? ' · ' + esc(s.label) : '') + '</h2><input type="date" data-c="date" value="' + s.date + '">' +
    '<button class="ac perigo" data-a="del-sunday">Excluir domingo</button></div>' +
    (Logic.isCopa(s) ? '<div class="cal-evento">COPA — campeonato à parte: não conta nas estatísticas da classificação geral</div>' : '') +
    '<div class="card"><h3>Times (C = capitão, G = goleiro, F = faltou)</h3><div class="times">' + teams + '</div></div>' +
    '<div class="dia-cols">' +
    (s.matches.length ? '<div class="card tabela-wrap"><h3>Classificação do dia</h3>' + classif + '</div>' : '') +
    '<div class="card"><h3>Jogos</h3>' + jogos + '</div></div>' +
    sumulaCard(s) +
    (assigned.length ? '<div class="card"><h3>Destaques do dia</h3>' + destaques + '</div>' : '') +
    (assigned.length ? '<div class="card tabela-wrap"><h3>Gols e assistências' + (usaSumula ? ' <small class="regra-card">totais calculados pelas súmulas dos jogos</small>' : '') + '</h3><table><thead><tr><th class="nome">Time</th><th class="nome">Jogador</th><th>Gols</th><th>Assist.</th></tr></thead><tbody>' + stats + '</tbody></table></div>' +
      '<div class="card barra"><label>Melhor do domingo <select data-c="best">' + pOpts(s.best) + '</select></label></div>' : '');
}

function render() {
  renderNav();
  var v = ui.view;
  $app.innerHTML = v === 'ranking' ? viewRanking() : v === 'ouroprata' ? viewOuroPrata() : v === 'jogadores' ? viewJogadores() :
    v === 'estatisticas' ? viewEstatisticas() : v === 'calendario' ? viewCalendario() : v === 'domingo' ? viewSunday() : viewDomingos();
  applyLeitura();
}

// Modo leitura: sem a senha, tudo que altera dados fica desabilitado (só navegar, abrir e exportar).
var LEITURA_OK = ['nav', 'sort', 'open-month', 'back-month', 'open-sunday', 'open-sumula', 'sum-close', 'export'];
function applyLeitura() {
  var b = document.getElementById('btn-login');
  b.hidden = LOCAL;
  b.textContent = canEdit ? 'Sair da edição' : 'Entrar para editar';
  document.getElementById('aviso-leitura').hidden = canEdit;
  document.body.classList.toggle('leitura', !canEdit);
  if (canEdit) return;
  Array.prototype.forEach.call($app.querySelectorAll('[data-a],select,input,textarea'), function (el) {
    var a = el.dataset.a;
    if (a ? (LEITURA_OK.indexOf(a) >= 0 || (a === 'pick-cal' && sundayByDate(el.dataset.date))) : el.dataset.c === 'year') return;
    el.disabled = true;
  });
}

function entrar(p) {
  fetch('/api/login', { method: 'POST', headers: { 'X-Senha': p } }).then(function (r) {
    if (!r.ok) return alert('Senha incorreta.');
    setSenha(p); render();
  }).catch(function () { alert('Não foi possível verificar a senha. Tente de novo.'); });
}

// ---------- Ações ----------
function team(s, color) { return s.teams[color]; }

function openNewSunday(date, label) {
  var n = { id: uid(), date: date, label: label, teams: {}, matches: [], stats: {}, best: null };
  state.sundays.push(n);
  ui.sundayId = n.id; ui.view = 'domingo';
}

function removeFromTeam(s, color, pid) {
  var t = team(s, color);
  t.players = t.players.filter(function (x) { return x !== pid; });
  if (s.faltas) delete s.faltas[pid];
  if (t.captain === pid) t.captain = null;
  if (t.gk === pid) t.gk = null;
}

document.addEventListener('click', function (e) {
  var el = e.target.closest('[data-a]');
  if (!el) return;
  var a = el.dataset.a, s = sunday();
  if (a === 'nav') { ui.view = el.dataset.v; }
  else if (a === 'sort') {
    var k = el.dataset.k;
    ui.sort = ui.sort.key === k ? { key: k, dir: -ui.sort.dir } : { key: k, dir: k === 'nome' || k === 'pos' ? 1 : -1 };
  }
  else if (a === 'del-player') {
    if (!confirm('Excluir ' + pname(el.dataset.pid) + '? Ele também sairá dos domingos já registrados.')) return;
    var pid = el.dataset.pid;
    state.players = state.players.filter(function (p) { return p.id !== pid; });
    state.sundays.forEach(function (d) {
      Logic.activeTeams(d).forEach(function (c) { removeFromTeam(d, c, pid); });
      if (d.best === pid) d.best = null;
    });
  }
  else if (a === 'add-sunday') { openNewSunday(lastSunday(), ''); }
  else if (a === 'open-month') { ui.month = +el.dataset.m; }
  else if (a === 'back-month') { ui.month = null; }
  else if (a === 'pick-cal') {
    var date = el.dataset.date, ex = sundayByDate(date);
    if (ex) { ui.sundayId = ex.id; ui.view = 'domingo'; }
    else openNewSunday(date, state.calendar.filter(function (it) { return it.date === date; })[0].nome);
  }
  else if (a === 'reset-cal') {
    var alvo = sundayByDate(el.dataset.date);
    var temDados = alvo.matches.length || Logic.participants(alvo).length;
    if (!confirm(temDados ? 'Este domingo já tem times/placares. Voltar para "Selecionar" apaga tudo o que foi lançado nele. Continuar?'
      : 'Voltar este dia para "Selecionar"?')) return;
    state.sundays = state.sundays.filter(function (d) { return d.id !== alvo.id; });
  }
  else if (a === 'open-sumula') { ui.sumula = { sid: s.id, i: +el.dataset.i }; }
  else if (a === 'sum-close') { ui.sumula = null; }
  else if (a === 'ev') {
    var sm = s.matches[ui.sumula.i];
    if (!ensureEv(s, sm)) return;
    var evo = sm.ev[el.dataset.k], evp = el.dataset.pid;
    evo[evp] = (evo[evp] || 0) + (+el.dataset.d);
    if (evo[evp] <= 0) delete evo[evp];
    Logic.syncSumulaScore(s, sm);
  }
  else if (a === 'sum-end') {
    var se = s.matches[ui.sumula.i];
    if (!ensureEv(s, se)) return;
    se.fin = true; Logic.syncSumulaScore(s, se);
  }
  else if (a === 'sum-reopen') {
    if (!confirm('Reabrir o jogo apaga o placar oficial dele (os gols e assistências da súmula são mantidos). Continuar?')) return;
    var sr = s.matches[ui.sumula.i]; sr.fin = false; sr.hg = null; sr.ag = null;
  }
  else if (a === 'open-sunday') { ui.sundayId = el.dataset.id; ui.view = 'domingo'; }
  else if (a === 'del-sunday') {
    if (!confirm('Excluir este domingo? Todos os times, placares, gols e assistências dele serão apagados e não dá para desfazer.')) return;
    state.sundays = state.sundays.filter(function (d) { return d.id !== s.id; });
    ui.view = 'domingos';
  }
  else if (a === 'team-on') { s.teams[el.dataset.color] = { players: [], captain: null, gk: null }; Logic.syncMatches(s); }
  else if (a === 'team-off') {
    if (team(s, el.dataset.color).players.length && !confirm('Desativar o time e remover seus jogadores?')) return;
    delete s.teams[el.dataset.color]; Logic.syncMatches(s);
  }
  else if (a === 'cap') { var t = team(s, el.dataset.color); t.captain = t.captain === el.dataset.pid ? null : el.dataset.pid; }
  else if (a === 'gk') { var g = team(s, el.dataset.color); g.gk = g.gk === el.dataset.pid ? null : el.dataset.pid; }
  else if (a === 'falta') {
    s.faltas = s.faltas || {};
    if (s.faltas[el.dataset.pid]) delete s.faltas[el.dataset.pid]; else s.faltas[el.dataset.pid] = true;
  }
  else if (a === 'rm') {
    if (!confirm('Remover ' + pname(el.dataset.pid) + ' do time ' + Logic.colorName(el.dataset.color) + '?')) return;
    removeFromTeam(s, el.dataset.color, el.dataset.pid);
  }
  else if (a === 'login') {
    if (!canEdit) { var p = prompt('Senha de edição:'); if (p) entrar(p); return; }
    setSenha('');
  }
  else if (a === 'export') { exportData(); return; }
  else if (a === 'import') { document.getElementById('arquivo').click(); return; }
  save(); render();
});

document.addEventListener('change', function (e) {
  var el = e.target, c = el.dataset.c, s = sunday();
  if (!c) return;
  if (c === 'year') ui.year = el.value;
  else if (c === 'pos') player(el.dataset.pid).pos = el.value;
  else if (c === 'date') { if (el.value) s.date = el.value; }
  else if (c === 'add-to-team') { if (el.value) team(s, el.dataset.color).players.push(el.value); }
  else if (c === 'slot') { s.order = s.order || []; s.order[+el.dataset.n] = el.value || null; }
  else if (c === 'score') {
    s.matches[+el.dataset.i][el.dataset.side] = el.value === '' ? null : Math.max(0, parseInt(el.value, 10) || 0);
  }
  else if (c === 'stat') {
    var pid = el.dataset.pid;
    s.stats[pid] = s.stats[pid] || {};
    s.stats[pid][el.dataset.k] = Math.max(0, parseInt(el.value, 10) || 0);
  }
  else if (c === 'best') s.best = el.value || null;
  save(); render();
});

document.addEventListener('submit', function (e) {
  if (e.target.dataset.f !== 'player') return;
  e.preventDefault();
  var f = e.target, nome = f.nome.value.trim();
  if (!nome) return;
  state.players.push({ id: uid(), nome: nome, pos: f.pos.value });
  save(); render();
});

function exportData() {
  var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'faroeste-fc-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  URL.revokeObjectURL(a.href);
}

document.getElementById('arquivo').addEventListener('change', function (e) {
  var file = e.target.files[0];
  if (!file) return;
  var r = new FileReader();
  r.onload = function () {
    try {
      var d = JSON.parse(r.result);
      if (!d.players || !d.sundays) throw new Error('formato');
      mergeCalendar(d);
      if (!confirm('Substituir todos os dados atuais pelos do arquivo?')) return;
      state = normalize(d); save(); render();
    } catch (err) { alert('Arquivo inválido.'); }
  };
  r.readAsText(file);
  e.target.value = '';
});

render();
if (senha) fetch('/api/login', { method: 'POST', headers: { 'X-Senha': senha } }).then(function (r) { if (r.status === 401) { setSenha(''); render(); } });
loadFromServer();
