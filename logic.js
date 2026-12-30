// Regras do campeonato (sem acesso ao DOM, para poder ser testado isoladamente).
var Logic = (function () {
  var COLORS = [
    { id: 'preto', nome: 'Preto', hex: '#1a1a1a' },
    { id: 'azul', nome: 'Azul', hex: '#1e6fff' },
    { id: 'rosa', nome: 'Rosa', hex: '#ff5fa2' },
    { id: 'amarelo', nome: 'Amarelo', hex: '#ffd21f' },
    { id: 'verde', nome: 'Verde', hex: '#1fb35a' }
  ];
  var POSITIONS = ['Goleiro', 'Zagueiro', 'Meia', 'Atacante'];

  function colorName(id) {
    for (var i = 0; i < COLORS.length; i++) if (COLORS[i].id === id) return COLORS[i].nome;
    return id;
  }

  function activeTeams(s) {
    return COLORS.map(function (c) { return c.id; }).filter(function (id) { return !!s.teams[id]; });
  }

  // Todos contra todos (turno único).
  function pairs(ids) {
    var out = [];
    for (var i = 0; i < ids.length; i++)
      for (var j = i + 1; j < ids.length; j++) out.push([ids[i], ids[j]]);
    return out;
  }

  // Recria a tabela de jogos conforme os times ativos, mantendo placares já lançados.
  function syncMatches(s) {
    var old = {};
    (s.matches || []).forEach(function (m) { old[m.home + '|' + m.away] = m; });
    s.matches = pairs(activeTeams(s)).map(function (p) {
      var prev = old[p[0] + '|' + p[1]];
      var m = { home: p[0], away: p[1], hg: prev ? prev.hg : null, ag: prev ? prev.ag : null };
      if (prev && prev.ev) { m.ev = prev.ev; m.fin = !!prev.fin; }
      return m;
    });
    // Ordem dos jogos (Jogo 1, Jogo 2...): mantém só escolhas ainda válidas e sem repetição.
    var valid = {}, used = {};
    s.matches.forEach(function (m) { valid[matchKey(m)] = 1; });
    var order = [];
    for (var i = 0; i < s.matches.length; i++) {
      var k = (s.order || [])[i];
      if (k && valid[k] && !used[k]) { order.push(k); used[k] = 1; } else order.push(null);
    }
    s.order = order;
  }

  // ---- Súmula por jogo: m.ev = { g: {jogador: n}, a: {...}, og: {...} } (gol, assistência, gol contra); m.fin = encerrado.
  function usesSumula(s) {
    return (s.matches || []).some(function (m) { return !!m.ev; });
  }

  function evSum(o, pids) {
    var t = 0;
    pids.forEach(function (pid) { t += (o && o[pid]) || 0; });
    return t;
  }

  // Placar do jogo pela súmula: gols dos jogadores do time + gols contra do adversário.
  function sumulaScore(s, m) {
    var ev = m.ev || {}, h = s.teams[m.home].players, a = s.teams[m.away].players;
    return { hg: evSum(ev.g, h) + evSum(ev.og, a), ag: evSum(ev.g, a) + evSum(ev.og, h) };
  }

  // Jogo encerrado: mantém o placar oficial (hg/ag) igual ao da súmula.
  function syncSumulaScore(s, m) {
    if (!m.ev || !m.fin) return;
    var sc = sumulaScore(s, m);
    m.hg = sc.hg; m.ag = sc.ag;
  }

  // Soma da súmula por jogador { g, a, og }; onlyPlayed considera só jogos encerrados.
  function eventsStats(s, onlyPlayed) {
    var out = {};
    s.matches.forEach(function (m) {
      if (!m.ev || (onlyPlayed && !played(m))) return;
      ['g', 'a', 'og'].forEach(function (k) {
        Object.keys(m.ev[k] || {}).forEach(function (pid) {
          out[pid] = out[pid] || { g: 0, a: 0, og: 0 };
          out[pid][k] += m.ev[k][pid];
        });
      });
    });
    return out;
  }

  // Gols e assistências do domingo por jogador: vêm das súmulas quando o domingo usa súmula; senão, do lançamento manual.
  function dayStats(s) {
    return usesSumula(s) ? eventsStats(s, false) : (s.stats || {});
  }

  // Confere, por time, os gols marcados nos placares (GP, sem gols contra) com a soma dos gols lançados aos jogadores.
  function goalCheck(s) {
    var sumula = usesSumula(s), stats = sumula ? eventsStats(s, true) : (s.stats || {}), out = {};
    standings(s).forEach(function (r) {
      var soma = 0, og = 0;
      s.teams[r.team].players.forEach(function (pid) { soma += (stats[pid] || {}).g || 0; });
      if (sumula) {
        s.matches.forEach(function (m) {
          if (!m.ev || !played(m)) return;
          var opp = m.home === r.team ? m.away : (m.away === r.team ? m.home : null);
          if (opp) og += evSum(m.ev.og, s.teams[opp].players);
        });
      }
      out[r.team] = { gp: r.gp - og, og: og, jogadores: soma, ok: r.gp - og === soma };
    });
    return out;
  }

  function matchKey(m) { return m.home + '|' + m.away; }

  function played(m) {
    return typeof m.hg === 'number' && typeof m.ag === 'number';
  }

  // Jogo do momento: o primeiro da ordem (Jogo 1, 2...) que ainda não tem placar.
  function currentMatchKey(s) {
    var order = s.order || [];
    for (var i = 0; i < order.length; i++) {
      var k = order[i];
      if (!k) continue;
      for (var j = 0; j < s.matches.length; j++)
        if (matchKey(s.matches[j]) === k && !played(s.matches[j])) return k;
    }
    return null;
  }

  // 'realizado' (tem placar), 'andamento' (jogo do momento) ou 'pendente'.
  function matchStatus(s, m) {
    if (played(m)) return 'realizado';
    return matchKey(m) === currentMatchKey(s) ? 'andamento' : 'pendente';
  }

  function isComplete(s) {
    return s.matches.length > 0 && s.matches.every(played);
  }

  // Classificação do domingo: 3 pts vitória, 1 empate; desempate por vitórias, saldo e gols pró.
  function standings(s) {
    var order = activeTeams(s);
    var rows = {};
    order.forEach(function (id) {
      rows[id] = { team: id, pts: 0, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, sg: 0 };
    });
    s.matches.forEach(function (m) {
      if (!played(m)) return;
      var h = rows[m.home], a = rows[m.away];
      if (!h || !a) return;
      h.j++; a.j++;
      h.gp += m.hg; h.gc += m.ag; a.gp += m.ag; a.gc += m.hg;
      if (m.hg > m.ag) { h.v++; h.pts += 3; a.d++; }
      else if (m.hg < m.ag) { a.v++; a.pts += 3; h.d++; }
      else { h.e++; a.e++; h.pts++; a.pts++; }
    });
    var list = order.map(function (id) {
      rows[id].sg = rows[id].gp - rows[id].gc;
      return rows[id];
    });
    // Critérios: 1º pontos, 2º saldo de gols, 3º gols marcados, 4º confronto direto (abaixo).
    list.sort(function (x, y) {
      return (y.pts - x.pts) || (y.sg - x.sg) || (y.gp - x.gp) || (order.indexOf(x.team) - order.indexOf(y.team));
    });
    var res = [], i = 0;
    while (i < list.length) {
      var j = i;
      while (j + 1 < list.length && list[j + 1].pts === list[i].pts && list[j + 1].sg === list[i].sg &&
        list[j + 1].gp === list[i].gp) j++;
      var grupo = list.slice(i, j + 1);
      if (grupo.length > 1) {
        // Confronto direto: pontos conquistados nos jogos entre os próprios times empatados.
        var ids = grupo.map(function (r) { return r.team; }), h2h = {};
        ids.forEach(function (id) { h2h[id] = 0; });
        s.matches.forEach(function (m) {
          if (!played(m) || ids.indexOf(m.home) < 0 || ids.indexOf(m.away) < 0) return;
          if (m.hg > m.ag) h2h[m.home] += 3;
          else if (m.hg < m.ag) h2h[m.away] += 3;
          else { h2h[m.home]++; h2h[m.away]++; }
        });
        grupo.sort(function (x, y) {
          return (h2h[y.team] - h2h[x.team]) || (order.indexOf(x.team) - order.indexOf(y.team));
        });
      }
      res = res.concat(grupo);
      i = j + 1;
    }
    return res;
  }

  // 1º +3, 2º +2, 3º +1, 4º 0, último -1 (com 5 times).
  function rankPoints(n, i) {
    if (i === 0) return 3;
    if (i === 1) return 2;
    if (i === 2) return 1;
    if (i === n - 1 && n >= 4) return -1;
    return 0;
  }

  // Pontos por jogador no domingo (somente se todos os jogos foram lançados).
  function dayPlayerPoints(s) {
    var res = {};
    if (!isComplete(s)) return res;
    var st = standings(s);
    st.forEach(function (row, i) {
      var pts = rankPoints(st.length, i);
      s.teams[row.team].players.forEach(function (pid) {
        if (absent(s, pid)) return;
        res[pid] = { pts: pts, champion: i === 0, vice: i === 1, last: pts === -1 };
      });
    });
    return res;
  }

  // Jogador marcado com F (faltou) no domingo: perde pontos (1ª falta do ano -1, 2ª -2, 3ª -3...) e não conta presença, gols, jogos nem prêmios.
  function absent(s, pid) {
    return !!(s.faltas && s.faltas[pid]);
  }

  function participants(s) {
    var out = [];
    activeTeams(s).forEach(function (id) {
      s.teams[id].players.forEach(function (pid) { if (out.indexOf(pid) < 0) out.push(pid); });
    });
    return out;
  }

  function teamOf(s, pid) {
    var ids = activeTeams(s);
    for (var i = 0; i < ids.length; i++)
      if (s.teams[ids[i]].players.indexOf(pid) >= 0) return ids[i];
    return null;
  }

  // P. de Defesa: todos os jogadores do(s) time(s) que menos sofreu gols no domingo (vale para o Coringa).
  // Com soZagueiros = true, devolve apenas os de posição Zagueiro (premiação de zagueiro).
  function defenseWinners(s, players, soZagueiros) {
    if (!isComplete(s)) return [];
    var st = standings(s);
    var min = Math.min.apply(null, st.map(function (r) { return r.gc; }));
    var pos = {};
    players.forEach(function (p) { pos[p.id] = p.pos; });
    var out = [];
    st.forEach(function (r) {
      if (r.gc !== min) return;
      s.teams[r.team].players.forEach(function (pid) { if (!absent(s, pid) && (!soZagueiros || pos[pid] === 'Zagueiro')) out.push(pid); });
    });
    return out;
  }

  // Líder(es) do dia em uma estatística dos jogadores ('g' = gols, 'a' = assistências); null se ninguém pontuou.
  function topStat(s, key) {
    var best = 0, pids = [], ds = dayStats(s);
    participants(s).forEach(function (pid) {
      if (absent(s, pid)) return;
      var v = (ds[pid] || {})[key] || 0;
      if (v > best) { best = v; pids = [pid]; } else if (v === best && v > 0) pids.push(pid);
    });
    return best > 0 ? { valor: best, pids: pids } : null;
  }

  // Goleiro(s) menos vazado(s): entre os times que têm goleiro na rodada (marcado com G ou, se não houver,
  // jogador de posição Goleiro), vale o menor número de gols sofridos pelo time do goleiro.
  function goalkeeperWinners(s, players) {
    if (!isComplete(s)) return null;
    var pos = {};
    players.forEach(function (p) { pos[p.id] = p.pos; });
    var cand = [];
    standings(s).forEach(function (r) {
      var t = s.teams[r.team];
      var gks = (t.gk ? [t.gk] : t.players.filter(function (pid) { return pos[pid] === 'Goleiro'; })).filter(function (pid) { return !absent(s, pid); });
      if (gks.length) cand.push({ gc: r.gc, pids: gks });
    });
    if (!cand.length) return null;
    var min = Math.min.apply(null, cand.map(function (c) { return c.gc; }));
    var pids = [];
    cand.forEach(function (c) { if (c.gc === min) pids = pids.concat(c.pids); });
    return { gc: min, pids: pids };
  }

  // Quadro de destaques do domingo.
  function highlights(s, players) {
    var done = isComplete(s), st = done ? standings(s) : [];
    var zag = defenseWinners(s, players, true);
    return {
      campeao: done ? { team: st[0].team, pids: s.teams[st[0].team].players.filter(function (pid) { return !absent(s, pid); }) } : null,
      artilheiro: topStat(s, 'g'),
      assist: topStat(s, 'a'),
      zagueiro: zag.length ? { gc: Math.min.apply(null, st.map(function (r) { return r.gc; })), pids: zag } : null,
      goleiro: goalkeeperWinners(s, players)
    };
  }

  // Jogos disputados e gols sofridos por jogador no ano, a partir dos jogos com placar do time dele.
  // jogos = confrontos do time; gs = gols sofridos; cs = jogos sem sofrer gols. 'gk' vale só como goleiro da rodada.
  function playerGameStats(state, year) {
    var pos = {}, out = {};
    state.players.forEach(function (p) {
      pos[p.id] = p.pos;
      out[p.id] = { jogos: 0, gs: 0, cs: 0, gk: { jogos: 0, gs: 0, cs: 0 } };
    });
    state.sundays.forEach(function (s) {
      if (String(s.date).slice(0, 4) !== String(year) || isCopa(s)) return;
      activeTeams(s).forEach(function (id) {
        var j = 0, gc = 0, cs = 0;
        s.matches.forEach(function (m) {
          if (!played(m)) return;
          var sof;
          if (m.home === id) sof = m.ag; else if (m.away === id) sof = m.hg; else return;
          j++; gc += sof; if (sof === 0) cs++;
        });
        var t = s.teams[id];
        var gks = (t.gk ? [t.gk] : t.players.filter(function (pid) { return pos[pid] === 'Goleiro'; })).filter(function (pid) { return !absent(s, pid); });
        t.players.forEach(function (pid) {
          var o = absent(s, pid) ? null : out[pid];
          if (o) { o.jogos += j; o.gs += gc; o.cs += cs; }
        });
        gks.forEach(function (pid) {
          var o = out[pid];
          if (o) { o.gk.jogos += j; o.gk.gs += gc; o.gk.cs += cs; }
        });
      });
    });
    return out;
  }

  // Copa é um campeonato à parte: não entra nas estatísticas gerais.
  function isCopa(s) {
    return s.tipo === 'copa' || /^COPA/i.test(s.label || '');
  }

  // Totais acumulados por jogador no ano informado.
  function playerTotals(state, year) {
    var tot = {};
    state.players.forEach(function (p) {
      tot[p.id] = {
        id: p.id, nome: p.nome, pos: p.pos, presencas: 0, capitao: 0, campeao: 0, vice: 0, ultimo: 0,
        gols: 0, assist: 0, zagueiro: 0, melhor: 0, coringa: 0, pontos: 0, faltas: 0, datasFaltas: []
      };
    });
    // Em ordem de data: a falta de ordem N no ano vale -N pontos (1ª -1, 2ª -2, 3ª -3...).
    state.sundays.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }).forEach(function (s) {
      if (String(s.date).slice(0, 4) !== String(year) || isCopa(s)) return;
      var day = dayPlayerPoints(s);
      var defs = defenseWinners(s, state.players);
      var ds = dayStats(s);
      participants(s).forEach(function (pid) {
        var t = tot[pid];
        if (!t) return;
        if (absent(s, pid)) { t.faltas++; t.datasFaltas.push(s.date); t.pontos -= t.faltas; return; }
        t.presencas++;
        var st = ds[pid] || {};
        t.gols += st.g || 0;
        t.assist += st.a || 0;
        // Coringa do domingo: gol 0,5 + assist. 0,5 + vice 1 + título 2 + P. de Defesa 2 + (-1 = -1).
        var cor = (st.g || 0) * 0.5 + (st.a || 0) * 0.5;
        if (day[pid]) {
          t.pontos += day[pid].pts;
          if (day[pid].champion) { t.campeao++; cor += 2; }
          if (day[pid].vice) { t.vice++; cor += 1; }
          if (day[pid].last) { t.ultimo++; cor -= 1; }
        }
        if (s.best === pid) t.melhor++;
        if (defs.indexOf(pid) >= 0) { t.zagueiro++; cor += 2; }
        if (t.pos !== 'Goleiro') t.coringa += cor; // goleiros ficam fora do Coringa
      });
      activeTeams(s).forEach(function (id) {
        var c = s.teams[id].captain;
        if (c && tot[c] && !absent(s, c)) tot[c].capitao++;
      });
    });
    return tot;
  }

  // Domingos do ano com times escalados (base do % de presença).
  function sundaysHeld(state, year) {
    return state.sundays.filter(function (s) {
      return String(s.date).slice(0, 4) === String(year) && !isCopa(s) && participants(s).length > 0;
    }).length;
  }

  return {
    sundaysHeld: sundaysHeld, isCopa: isCopa, defenseWinners: defenseWinners,
    COLORS: COLORS, POSITIONS: POSITIONS, colorName: colorName, activeTeams: activeTeams,
    syncMatches: syncMatches, playerGameStats: playerGameStats, highlights: highlights, goalCheck: goalCheck, usesSumula: usesSumula, sumulaScore: sumulaScore, syncSumulaScore: syncSumulaScore, dayStats: dayStats, matchKey: matchKey, matchStatus: matchStatus, played: played, isComplete: isComplete, standings: standings,
    rankPoints: rankPoints, dayPlayerPoints: dayPlayerPoints, participants: participants,
    absent: absent, teamOf: teamOf, playerTotals: playerTotals
  };
})();
