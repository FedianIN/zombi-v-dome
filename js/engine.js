/* Зомби в доме — игровой движок (чистая логика, без DOM). Работает в браузере и в Node. */
(function (root) {
  'use strict';
  var N = 12;
  var ROOMS = [
    '............',
    '............',
    '...KKKBBB...',
    '...KKKBBB...',
    '...KKKTTC...',
    '...LLLLLL...',
    '...LLLLLL...',
    '...LLLHHH...',
    '...SSSHHH...',
    '...SSSHHH...',
    '............',
    '............'
  ];
  var ROOM_NAMES = { K: 'Кухня', B: 'Спальня', T: 'Ванная', C: 'Кладовка', L: 'Гостиная', H: 'Прихожая', S: 'Кабинет' };
  // двери (d) и окна (w): пары клеток [r1,c1,r2,c2,тип]
  var OPENINGS = [
    [2, 5, 2, 6, 'd'], [3, 7, 4, 7, 'd'], [4, 7, 4, 8, 'd'], [4, 7, 5, 7, 'd'], [4, 4, 5, 4, 'd'],
    [7, 5, 7, 6, 'd'], [8, 5, 8, 6, 'd'], [7, 4, 8, 4, 'd'],
    [9, 7, 10, 7, 'd'], [2, 4, 1, 4, 'd'], [6, 8, 6, 9, 'd'],
    [3, 3, 3, 2, 'w'], [5, 3, 5, 2, 'w'], [9, 3, 9, 2, 'w'], [2, 8, 2, 9, 'w'], [7, 8, 7, 9, 'w'], [4, 8, 4, 9, 'w']
  ];
  var START = [[10, 0], [10, 1], [11, 0], [11, 1]];
  var CARS = [[0, 10], [0, 11], [1, 10], [1, 11]];

  var CHARS = {
    sasha: { name: 'Саша', hp: 3, perk: 'Нож всегда с собой' },
    nastya: { name: 'Настя', hp: 3, perk: 'Аптечка лечит на 2' },
    nadya: { name: 'Надя', hp: 3, perk: 'Пистолет с самого начала' },
    max: { name: 'Макс', hp: 3, perk: '+1 к движению' },
    boris: { name: 'Боря', hp: 5, perk: '+2 жизни' }
  };
  var CHAR_IDS = ['sasha', 'nastya', 'nadya', 'max', 'boris'];
  var COLD = ['knife', 'axe', 'crossbow'];
  var FIRE = ['pistol', 'smg', 'shotgun'];
  var MONSTERS = ['zombie', 'dog', 'spider', 'boss'];
  var ITEM_KEYS = ['boards', 'medkit', 'grenade', 'key', 'canister', 'knife', 'crossbow', 'axe', 'pistol', 'smg', 'shotgun', 'launcher'];
  var NAMES = {
    zombie: 'Зомби', dog: 'Дьявольский пёс', spider: 'Паук-мутант', boss: 'Болотный ужас',
    knife: 'Нож', crossbow: 'Арбалет', axe: 'Топор', pistol: 'Пистолет', smg: 'Автомат', shotgun: 'Дробовик',
    grenade: 'Граната', launcher: 'Гранатомёт', medkit: 'Аптечка', boards: 'Доски', canister: 'Канистра', key: 'Ключ'
  };

  function idx(r, c) { return r * N + c; }
  function rc(i) { return [Math.floor(i / N), i % N]; }
  function ek(a, b) { return a < b ? a + '|' + b : b + '|' + a; }
  function inb(r, c) { return r >= 0 && c >= 0 && r < N && c < N; }
  var DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  function buildMap() {
    var ed = {};
    OPENINGS.forEach(function (o) { ed[ek(idx(o[0], o[1]), idx(o[2], o[3]))] = { t: o[4], boarded: false }; });
    return ed;
  }
  var MAP_EDGES = buildMap();
  function region(i) { var p = rc(i); return ROOMS[p[0]][p[1]]; }
  function isMulti(i) {
    var p = rc(i);
    return START.some(function (s) { return s[0] === p[0] && s[1] === p[1]; }) || CARS.some(function (s) { return s[0] === p[0] && s[1] === p[1]; });
  }
  function isStart(i) { var p = rc(i); return START.some(function (s) { return s[0] === p[0] && s[1] === p[1]; }); }
  function isCar(i) { var p = rc(i); return CARS.some(function (s) { return s[0] === p[0] && s[1] === p[1]; }); }

  // можно ли пройти из a в b (соседи). boards=false -> игнорировать забитые (для оценки расстояния)
  function passable(S, a, b, ignoreBoards) {
    var ra = region(a), rb = region(b);
    var e = S.edges[ek(a, b)];
    if (ra === rb) return true;
    if (!e) return false;
    if (e.boarded && !ignoreBoards) return false;
    return true;
  }
  function neighbors(S, i, ignoreBoards) {
    var p = rc(i), out = [];
    for (var d = 0; d < 4; d++) {
      var r = p[0] + DIRS[d][0], c = p[1] + DIRS[d][1];
      if (!inb(r, c)) continue;
      var j = idx(r, c);
      if (passable(S, i, j, ignoreBoards)) out.push(j);
    }
    return out;
  }
  function adjacentAny(a, b) { var p = rc(a), q = rc(b); return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) === 1; }

  // ---------- случайность ----------
  function rnd(n) { return Math.floor((S_rng ? S_rng() : Math.random()) * n); }
  var S_rng = null;
  function setRng(f) { S_rng = f; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  var COMBAT_SECTORS = ['sword', 'sword', 'sword', 'aim', 'aim', 'aim', 'teeth', 'teeth', 'teeth', 'teeth', 'run', 'run'];
  function spinNum() { return 1 + rnd(5); }
  function spinCombat() { return COMBAT_SECTORS[rnd(COMBAT_SECTORS.length)]; }

  // ---------- создание игры ----------
  // seats: [{name,type:'human'|'bot',char}]
  function newGame(seatCfg, opts) {
    var hpB = (opts && opts.hpBonus) || 0;
    var n = seatCfg.length;
    var S = {
      v: 1, seq: 0, edges: JSON.parse(JSON.stringify(MAP_EDGES)),
      seats: [], cells: [], turn: 0, actor: 0, phase: 'roll',
      moveLeft: 0, fleeFrom: -1, crossed: [], combat: null,
      car: { key: false, canister: false }, log: [], spin: null, winner: null, lastMon: -1, monSeq: 1,
      mroll: 0
    };
    for (var i = 0; i < N * N; i++) S.cells.push({ card: null, open: false, loot: null, mon: null });
    var chosen = [];
    seatCfg.forEach(function (cfg, k) {
      var ch = cfg.char;
      chosen.push(ch);
      var st = START[k % START.length];
      var inv = {}; ITEM_KEYS.forEach(function (x) { inv[x] = 0; });
      S.seats.push({
        id: k, name: cfg.name, type: cfg.type, char: ch, hp: Math.max(1, CHARS[ch].hp + hpB), alive: true, role: 'survivor',
        pos: idx(st[0], st[1]), inv: inv, backups: [], token: cfg.token || null, connected: !!cfg.connected
      });
    });
    // колода
    var deck = [];
    var id = 1;
    function add(kind, type, cnt) { for (var q = 0; q < cnt; q++) deck.push({ id: id++, kind: kind, type: type }); }
    add('mon', 'zombie', 17); add('mon', 'dog', 5); add('mon', 'spider', 5); add('mon', 'boss', 1);
    add('item', 'grenade', 4);
    ['knife', 'arbalet', 'axe', 'pistol', 'smg', 'shotgun', 'launcher'].forEach(function (w) { add('item', w === 'arbalet' ? 'crossbow' : w, 1); });
    add('item', 'medkit', 6); add('item', 'boards', 8); add('item', 'canister', 1); add('item', 'key', 1);
    CHAR_IDS.forEach(function (c) { if (chosen.indexOf(c) < 0) add('char', c, 1); });
    shuffle(deck);
    var cand = [];
    for (var i2 = 0; i2 < N * N; i2++) {
      if (isStart(i2)) continue;
      var w = region(i2) !== '.' ? 3 : 1;
      for (var q2 = 0; q2 < w; q2++) cand.push(i2);
    }
    shuffle(cand);
    var used = {};
    var ci = 0;
    deck.forEach(function (card) {
      while (used[cand[ci]]) ci++;
      used[cand[ci]] = true;
      S.cells[cand[ci]].card = card;
    });
    log(S, 'Игра началась. Цель: найти ключ и канистру и уехать на красной машине.');
    S.turn = 0; S.actor = 0; startTurn(S);
    return S;
  }

  function log(S, msg) { S.logN = (S.logN || 0) + 1; S.log.push(msg); if (S.log.length > 60) S.log.shift(); }
  function seatName(S, i) { return S.seats[i].name + ' (' + CHARS[S.seats[i].char].name + ')'; }

  function hasCold(s) { return s.char === 'sasha' || COLD.some(function (k) { return s.inv[k] > 0; }); }
  function hasFire(s) { return s.char === 'nadya' || FIRE.some(function (k) { return s.inv[k] > 0; }); }
  function maxHpOf(s) { return CHARS[s.char].hp; }

  // ---------- проверка конца / эвакуация ----------
  function carReady(S) { return S.car.key && S.car.canister; }
  function checkCar(S) {
    S.seats.forEach(function (s) {
      if (s.role === 'survivor' && s.alive && isCar(s.pos)) {
        if (s.inv.key > 0) { s.inv.key = 0; S.car.key = true; log(S, s.name + ' кладёт ключ в машину.'); }
        if (s.inv.canister > 0) { s.inv.canister = 0; S.car.canister = true; log(S, s.name + ' заправляет машину.'); }
      }
    });
    if (carReady(S)) {
      S.seats.forEach(function (s) {
        if (s.role === 'survivor' && s.alive && isCar(s.pos)) {
          s.role = 'escaped'; s.pos = -1;
          log(S, s.name + ' уезжает на красной машине!');
        }
      });
    }
  }
  function checkOver(S) {
    if (S.phase === 'over') return true;
    var active = S.seats.filter(function (s) { return s.role === 'survivor' && s.alive; });
    if (active.length === 0) {
      S.phase = 'over';
      var esc = S.seats.filter(function (s) { return s.role === 'escaped'; });
      S.winner = esc.length ? 'players' : 'monsters';
      log(S, esc.length ? 'Игра окончена: спасшиеся уехали.' : 'Игра окончена: монстры победили.');
      return true;
    }
    return false;
  }

  // ---------- ходы ----------
  function nextTurnIndex(S) {
    var n = S.seats.length;
    for (var k = 1; k <= n; k++) {
      var j = (S.turn + k) % n, s = S.seats[j];
      if (s.role === 'survivor' || s.role === 'monster') return j;
    }
    return S.turn;
  }
  function advanceTurn(S) {
    S.combat = null; S.crossed = []; S.fleeFrom = -1; S.moveLeft = 0;
    checkCar(S);
    if (checkOver(S)) return;
    S.turn = nextTurnIndex(S); S.actor = S.turn;
    startTurn(S);
  }
  function openMonsters(S) {
    var out = [];
    S.cells.forEach(function (c, i) { if (c.mon) out.push(i); });
    return out;
  }
  function startTurn(S) {
    S.combat = null; S.crossed = []; S.moveLeft = 0; S.fleeFrom = -1; S.actor = S.turn;
    var s = S.seats[S.turn];
    if (s.role === 'monster') {
      if (!openMonsters(S).length) { log(S, s.name + ' (за монстров) пропускает ход — нет открытых монстров.'); S.phase = 'wait'; return advanceAfterWait(S); }
      S.phase = 'mroll';
    } else S.phase = 'roll';
  }
  function advanceAfterWait(S) { advanceTurn(S); }

  // ---------- достижимость ----------
  // для игрока: возвращает {cell:path} для клеток, где можно закончить ход
  function reachable(S, seatId) {
    // как в оригинале: идти нужно ровно на выпавшее число клеток (по простому пути, без возврата в клетку).
    // Раньше можно остановиться только на закрытой карточке / открытом монстре.
    // Если ровно на столько дойти некуда — идём на максимально возможное число клеток.
    var s = S.seats[seatId], steps = S.moveLeft, start = s.pos;
    var res = {}, fb = {}, maxD = 0, visited = {}, path = [start];
    visited[start] = true;
    function dfs(cur, d) {
      neighbors(S, cur).forEach(function (j) {
        if (visited[j]) return;
        var cell = S.cells[j], d1 = d + 1;
        var occ = S.seats.some(function (o) { return o.id !== seatId && o.role === 'survivor' && o.alive && o.pos === j; });
        var stop = !!(cell.card && !cell.open) || !!cell.mon;
        var canEnd = (!occ || isMulti(j)) && j !== S.fleeFrom;
        visited[j] = true; path.push(j);
        if (canEnd) {
          if ((stop || d1 === steps) && !res[j]) res[j] = path.slice();
          if (d1 > maxD) { maxD = d1; fb = {}; }
          if (d1 === maxD && !fb[j]) fb[j] = path.slice();
        }
        if (!stop && d1 < steps) dfs(j, d1);
        path.pop(); delete visited[j];
      });
    }
    if (steps > 0) dfs(start, 0);
    return Object.keys(res).length ? res : fb;
  }
  function pathTo(best, j) { var p = []; while (j !== -1) { p.unshift(j); j = best[j].from; } return p; }

  // монстры двигаются через всё, кроме стен/досок; нельзя закончить на монстре, закрытой карточке; на игроке — атака
  function monsterReach(S, from, steps) {
    var best = {}; best[from] = { d: 0, from: -1 };
    var q = [from], res = {};
    while (q.length) {
      var cur = q.shift(), d = best[cur].d;
      if (d >= steps) continue;
      neighbors(S, cur).forEach(function (j) {
        if (best[j] !== undefined) return;
        best[j] = { d: d + 1, from: cur };
        var cell = S.cells[j];
        var player = S.seats.some(function (o) { return o.role === 'survivor' && o.alive && o.pos === j; });
        if (player) { res[j] = { path: pathTo(best, j), attack: true }; return; }
        q.push(j);
        if (cell.mon || (cell.card && !cell.open)) return;
        res[j] = { path: pathTo(best, j), attack: false };
      });
    }
    return res;
  }
  function monStep(S, type, roll) {
    if (type === 'zombie') return Math.max(0, roll - 1);
    if (type === 'dog') return roll + 1;
    return roll;
  }

  // ---------- действия ----------
  function actorOf(S) { return S.seats[S.actor]; }
  function setSpin(S, kind, val) { S.spinId = (S.spinId || 0) + 1; S.spin = { id: S.spinId, kind: kind, val: val, by: S.actor }; }

  function hp(S, s, delta) { s.hp += delta; }

  function applyAction(S, seatId, a) {
    if (S.phase === 'over') return { ok: false, err: 'Игра окончена' };
    if (seatId !== S.actor) return { ok: false, err: 'Сейчас не ваш ход' };
    var s = S.seats[seatId];
    var r = handle(S, s, a);
    if (r.ok) { S.seq++; }
    return r;
  }
  function err(m) { return { ok: false, err: m }; }

  function handle(S, s, a) {
    var t = a.t;
    if (t === 'heal') {
      if (s.inv.medkit < 1) return err('Нет аптечки');
      if (['roll', 'combat', 'post'].indexOf(S.phase) < 0) return err('Сейчас нельзя');
      s.inv.medkit--; var add = s.char === 'nastya' ? 2 : 1; s.hp += add;
      log(S, s.name + ' использует аптечку: +' + add + ' жизн.');
      return { ok: true };
    }
    if (S.phase === 'roll') {
      if (t === 'roll') {
        var n = spinNum(); setSpin(S, 'num', n);
        var bonus = s.char === 'max' ? 1 : 0;
        S.moveLeft = n + bonus;
        S.phase = 'move';
        log(S, s.name + ' крутит: ' + n + (bonus ? ' (+1 Макс)' : '') + '.');
        if (!Object.keys(reachable(S, s.id)).length) { log(S, 'Идти некуда.'); S.phase = 'post'; autoPost(S); }
        return { ok: true };
      }
      if (t === 'breakBoard' || t === 'breakGrenade') return breakBoards(S, s, a);
      return err('Нужно крутить вертушку');
    }
    if (S.phase === 'move') {
      if (t !== 'move') return err('Нужно выбрать клетку');
      var reach = reachable(S, s.id);
      var to = a.to;
      if (!reach[to]) return err('Туда не дойти');
      var path = reach[to];
      for (var i = 1; i < path.length; i++) {
        var e = S.edges[ek(path[i - 1], path[i])];
        if (e) S.crossed.push(ek(path[i - 1], path[i]));
      }
      s.pos = to; S.fleeFrom = -1;
      land(S, s);
      return { ok: true };
    }
    if (S.phase === 'combat') return combatAct(S, s, a);
    if (S.phase === 'post') {
      if (t === 'endTurn') { advanceTurn(S); return { ok: true }; }
      if (t === 'board') return boardEdge(S, s, a);
      if (t === 'give') return give(S, s, a);
      return err('Нельзя');
    }
    if (S.phase === 'mroll') {
      if (t === 'mroll') {
        var n2 = spinNum(); setSpin(S, 'num', n2); S.mroll = n2; S.phase = 'mmove';
        log(S, s.name + ' (за монстров) крутит: ' + n2 + '.');
        if (!anyMonsterCanAct(S)) { log(S, 'Монстры не могут двигаться.'); advanceTurn(S); }
        return { ok: true };
      }
      if (t === 'mbreak') return monsterBreak(S, s, a);
      return err('Нужно крутить вертушку');
    }
    if (S.phase === 'mmove') {
      if (t !== 'mmove') return err('Выберите монстра и клетку');
      return monsterMove(S, s, a);
    }
    return err('Нельзя');
  }

  function anyMonsterCanAct(S) {
    return openMonsters(S).some(function (i) { return monsterCanMove(S, i); });
  }
  function monsterCanMove(S, i) {
    var cell = S.cells[i]; if (!cell.mon) return false;
    if (S.lastMon === cell.mon.id && openMonsters(S).length > 1) return false;
    return Object.keys(monsterReach(S, i, monStep(S, cell.mon.type, S.mroll))).length > 0;
  }

  function autoPost(S) {
    var s = S.seats[S.actor];
    if (!postOptions(S, s).any) advanceTurn(S);
  }
  function postOptions(S, s) {
    var boards = [];
    if (s.inv.boards > 0) S.crossed.forEach(function (k) {
      var e = S.edges[k]; if (!e || e.boarded) return;
      var parts = k.split('|').map(Number);
      if (parts.indexOf(s.pos) >= 0) boards.push(k);
    });
    var give = [];
    S.seats.forEach(function (o) {
      if (o.id !== s.id && o.role === 'survivor' && o.alive && o.pos >= 0 && adjacentAny(o.pos, s.pos)) give.push(o.id);
    });
    var hasItems = ITEM_KEYS.some(function (k) { return s.inv[k] > 0; });
    return { boards: boards, give: hasItems ? give : [], any: boards.length > 0 || (hasItems && give.length > 0) || s.inv.medkit > 0 && false };
  }

  function boardEdge(S, s, a) {
    var o = postOptions(S, s);
    if (o.boards.indexOf(a.edge) < 0) return err('Туда нельзя положить доски');
    S.edges[a.edge].boarded = true; s.inv.boards--;
    S.crossed = S.crossed.filter(function (k) { return k !== a.edge; });
    log(S, s.name + ' забивает ' + (S.edges[a.edge].t === 'w' ? 'окно' : 'дверь') + ' досками.');
    return { ok: true };
  }
  function give(S, s, a) {
    var o = postOptions(S, s);
    if (o.give.indexOf(a.to) < 0) return err('Нужно стоять рядом');
    if (ITEM_KEYS.indexOf(a.item) < 0 || s.inv[a.item] < 1) return err('Нет такого предмета');
    s.inv[a.item]--; S.seats[a.to].inv[a.item]++;
    log(S, s.name + ' передаёт «' + NAMES[a.item] + '» игроку ' + S.seats[a.to].name + '.');
    return { ok: true };
  }

  // приземление игрока на клетку
  function land(S, s) {
    var cell = S.cells[s.pos];
    if (cell.card && !cell.open) {
      var card = cell.card; cell.open = true;
      if (card.kind === 'mon') {
        cell.mon = { type: card.type, id: S.monSeq++ }; cell.card = null; cell.open = false;
        log(S, s.name + ' открывает карточку: ' + NAMES[card.type] + '! Нападение!');
        S.phase = 'combat'; S.combat = { cell: s.pos, pid: s.id };
        return;
      }
      cell.card = null; cell.open = false;
      if (card.kind === 'item') {
        s.inv[card.type]++; log(S, s.name + ' находит: ' + NAMES[card.type] + '.');
      } else if (card.kind === 'char') {
        s.backups.push(card.type);
        log(S, s.name + ' находит друга: ' + CHARS[card.type].name + '! Он ждёт в запасе.');
      }
    }
    if (cell.mon) {
      log(S, s.name + ' встречает ' + NAMES[cell.mon.type] + '!');
      S.phase = 'combat'; S.combat = { cell: s.pos, pid: s.id };
      return;
    }
    if (cell.loot) {
      var got = [];
      ITEM_KEYS.forEach(function (k) { if (cell.loot[k] > 0) { s.inv[k] += cell.loot[k]; got.push(NAMES[k] + (cell.loot[k] > 1 ? '×' + cell.loot[k] : '')); } });
      (cell.loot.chars || []).forEach(function (c) { s.backups.push(c); got.push(CHARS[c].name); });
      cell.loot = null;
      if (got.length) log(S, s.name + ' подбирает вещи: ' + got.join(', ') + '.');
    }
    endOfAction(S, s);
  }
  function endOfAction(S, s) {
    checkCar(S);
    if (checkOver(S)) return;
    if (S.seats[S.actor].role !== 'survivor') { return advanceTurn(S); }
    S.phase = 'post'; S.moveLeft = 0;
    autoPost(S);
  }

  function combatAct(S, s, a) {
    var cell = S.cells[S.combat.cell], mon = cell.mon;
    if (!mon) { endOfAction(S, s); return { ok: true }; }
    if (a.t === 'grenade') {
      if (s.inv.grenade < 1) return err('Нет гранаты');
      if (mon.type === 'boss') return err('Гранатой босса не убить');
      s.inv.grenade--; cell.mon = null; log(S, s.name + ' применяет гранату — ' + NAMES[mon.type] + ' уничтожен!');
      afterKill(S, s); return { ok: true };
    }
    if (a.t === 'launcher') {
      if (mon.type !== 'boss') return err('Только на Болотный ужас');
      if (s.inv.launcher < 1) return err('Нет гранатомёта');
      cell.mon = null; s.inv.launcher--; log(S, s.name + ' стреляет из гранатомёта — Болотный ужас уничтожен!');
      afterKill(S, s); return { ok: true };
    }
    if (a.t !== 'spin') return err('Крутите вертушку');
    var res, guard = 0;
    while (true) {
      res = spinCombat(); guard++;
      if (res === 'sword' && hasCold(s) && mon.type !== 'boss') break;
      if (res === 'aim' && hasFire(s) && mon.type !== 'boss') break;
      if (res === 'teeth' || res === 'run') break;
      if (guard > 50) { res = 'teeth'; break; }
    }
    setSpin(S, 'combat', res);
    if (res === 'sword' || res === 'aim') {
      cell.mon = null; log(S, s.name + ' побеждает: ' + NAMES[mon.type] + ' убит!');
      afterKill(S, s);
    } else if (res === 'teeth') {
      s.hp--; log(S, NAMES[mon.type] + ' кусает ' + s.name + '! Осталось жизней: ' + s.hp + '.');
      if (s.hp <= 0) die(S, s);
    } else {
      var n = spinNum();
      log(S, s.name + ' убегает от ' + NAMES[mon.type] + '! Крутит ещё раз: ' + n + '.');
      S.fleeFrom = S.combat.cell; S.combat = null;
      S.moveLeft = n + (s.char === 'max' ? 1 : 0); S.phase = 'move';
      if (!Object.keys(reachable(S, s.id)).length) { log(S, 'Бежать некуда.'); S.phase = 'post'; autoPost(S); }
    }
    return { ok: true };
  }
  function afterKill(S, s) {
    S.combat = null;
    // выжившая клетка: если там вещи — подобрать
    var cell = S.cells[s.pos];
    if (cell.loot) {
      var got = [];
      ITEM_KEYS.forEach(function (k) { if (cell.loot[k] > 0) { s.inv[k] += cell.loot[k]; got.push(NAMES[k] + (cell.loot[k] > 1 ? '×' + cell.loot[k] : '')); } });
      (cell.loot.chars || []).forEach(function (c) { s.backups.push(c); got.push(CHARS[c].name); });
      cell.loot = null;
      if (got.length) log(S, s.name + ' подбирает вещи: ' + got.join(', ') + '.');
    }
    endOfAction(S, s);
  }

  function nearestFree(S, from) {
    var seen = {}; seen[from] = true; var q = [from];
    while (q.length) {
      var cur = q.shift();
      var nb = neighbors(S, cur, false);
      for (var k = 0; k < nb.length; k++) {
        var j = nb[k]; if (seen[j]) continue; seen[j] = true; q.push(j);
        var cell = S.cells[j];
        var occ = S.seats.some(function (o) { return o.role === 'survivor' && o.alive && o.pos === j; });
        if (!cell.mon && !(cell.card && !cell.open) && (!occ || isMulti(j))) return j;
      }
    }
    return from;
  }

  function die(S, s) {
    var cell = S.cells[S.combat ? S.combat.cell : s.pos];
    var pos = s.pos;
    // вещи остаются на клетке
    if (s.backups.length && false) { }
    if (s.backups.length) {
      var ch = s.backups.shift();
      log(S, s.name + ' съеден, но друг ' + CHARS[ch].name + ' встаёт на его место!');
      s.char = ch; s.hp = ch === 'boris' ? 3 : 1;
      var np = nearestFree(S, pos);
      s.pos = np;
      S.combat = null;
      checkCar(S);
      if (checkOver(S)) return;
      advanceTurn(S);
      return;
    }
    var loot = cell.loot || { chars: [] };
    ITEM_KEYS.forEach(function (k) { loot[k] = (loot[k] || 0) + s.inv[k]; s.inv[k] = 0; });
    loot.chars = loot.chars || [];
    cell.loot = loot;
    s.alive = false; s.role = 'monster'; s.pos = -1;
    log(S, s.name + ' съеден! Теперь играет за монстров. Вещи остались на клетке.');
    S.combat = null;
    if (checkOver(S)) return;
    advanceTurn(S);
  }

  // ---------- доски ----------
  function adjacentBoarded(S, pos) {
    var out = [];
    var p = rc(pos);
    for (var d = 0; d < 4; d++) {
      var r = p[0] + DIRS[d][0], c = p[1] + DIRS[d][1];
      if (!inb(r, c)) continue;
      var j = idx(r, c), e = S.edges[ek(pos, j)];
      if (e && e.boarded) out.push(ek(pos, j));
    }
    return out;
  }
  function breakBoards(S, s, a) {
    var cand = adjacentBoarded(S, s.pos);
    if (cand.indexOf(a.edge) < 0) return err('Нужно стоять рядом с забитым проходом');
    if (a.t === 'breakGrenade') {
      if (s.inv.grenade < 1) return err('Нет гранаты');
      s.inv.grenade--; S.edges[a.edge].boarded = false;
      log(S, s.name + ' взрывает доски гранатой!');
      advanceTurn(S); return { ok: true };
    }
    var res = spinCombat(); setSpin(S, 'combat', res);
    if ((res === 'sword' && hasCold(s)) || (res === 'aim' && hasFire(s))) {
      S.edges[a.edge].boarded = false; log(S, s.name + ' пробивает доски!');
    } else log(S, s.name + ' не смог пробить доски.');
    advanceTurn(S); return { ok: true };
  }
  function monsterBreak(S, s, a) {
    var cell = S.cells[a.from];
    if (!cell || !cell.mon) return err('Нет монстра');
    if (S.lastMon === cell.mon.id && openMonsters(S).length > 1) return err('Этим монстром нельзя ходить два раза подряд');
    if (adjacentBoarded(S, a.from).indexOf(a.edge) < 0) return err('Монстр не у забитого прохода');
    var res = spinCombat(); setSpin(S, 'combat', res);
    S.lastMon = cell.mon.id;
    if (res === 'teeth') { S.edges[a.edge].boarded = false; log(S, NAMES[cell.mon.type] + ' ломает доски!'); }
    else log(S, NAMES[cell.mon.type] + ' бьётся в доски, но они держатся.');
    advanceTurn(S); return { ok: true };
  }
  function monsterMove(S, s, a) {
    var cell = S.cells[a.from];
    if (!cell || !cell.mon) return err('Нет монстра');
    if (S.lastMon === cell.mon.id && openMonsters(S).length > 1) return err('Этим монстром нельзя ходить два раза подряд');
    var reach = monsterReach(S, a.from, monStep(S, cell.mon.type, S.mroll));
    var opt = reach[a.to];
    if (!opt) return err('Туда не дойти');
    var mon = cell.mon;
    cell.mon = null;
    var dest = S.cells[a.to];
    dest.mon = mon;
    S.lastMon = mon.id;
    log(S, NAMES[mon.type] + ' двигается.');
    if (opt.attack) {
      var victim = S.seats.filter(function (o) { return o.role === 'survivor' && o.alive && o.pos === a.to; })[0];
      if (victim) {
        log(S, NAMES[mon.type] + ' нападает на ' + victim.name + '!');
        S.phase = 'combat'; S.combat = { cell: a.to, pid: victim.id }; S.actor = victim.id;
        return { ok: true };
      }
    }
    advanceTurn(S);
    return { ok: true };
  }

  // побег после атаки монстра: после боя актёр возвращается к ходу владельца
  // (handled by advanceTurn which resets actor to the next turn)

  // ---------- публичный вид (скрываем закрытые карточки) ----------
  function viewFor(S) {
    var v = JSON.parse(JSON.stringify(S));
    v.cells.forEach(function (c) { if (c.card) c.card = { id: c.card.id, hidden: true }; });
    return v;
  }

  // ---------- ИИ ----------
  function bfsDist(S, goals, ignoreBoards, blockMon) {
    var dist = new Array(N * N).fill(-1), q = [];
    goals.forEach(function (g) { dist[g] = 0; q.push(g); });
    while (q.length) {
      var cur = q.shift();
      neighbors(S, cur, ignoreBoards).forEach(function (j) {
        if (dist[j] >= 0) return;
        if (blockMon && S.cells[j].mon) { dist[j] = 99; return; }
        dist[j] = dist[cur] + 1; q.push(j);
      });
    }
    return dist;
  }
  function carCells() { return CARS.map(function (c) { return idx(c[0], c[1]); }); }

  function botAct(S) {
    var s = S.seats[S.actor], ph = S.phase;
    if (ph === 'roll') {
      if (s.hp <= 1 && s.inv.medkit > 0) return { t: 'heal' };
      if (s.hp < maxHpOf(s) && s.inv.medkit > 1) return { t: 'heal' };
      var brk = botBreakNeeded(S, s);
      if (brk) return brk;
      return { t: 'roll' };
    }
    if (ph === 'move') return botMove(S, s);
    if (ph === 'combat') {
      var mon = S.cells[S.combat.cell].mon;
      if (!mon) return { t: 'spin' };
      if (mon.type === 'boss' && s.inv.launcher > 0) return { t: 'launcher' };
      if (s.hp <= 1 && s.inv.medkit > 0) return { t: 'heal' };
      var armed = mon.type !== 'boss' && (hasCold(s) || hasFire(s));
      if (s.inv.grenade > 0 && mon.type !== 'boss' && (s.hp <= 1 || !armed && s.hp <= 2)) return { t: 'grenade' };
      return { t: 'spin' };
    }
    if (ph === 'post') {
      var o = postOptions(S, s);
      var hostile = S.seats.some(function (x) { return x.role === 'monster'; });
      if (hostile && o.boards.length) return { t: 'board', edge: o.boards[0] };
      return { t: 'endTurn' };
    }
    if (ph === 'mroll') {
      // если рядом забитый проход у монстра, и цель за ним — ломаем
      var tg = botMonsterBreak(S);
      if (tg) return tg;
      return { t: 'mroll' };
    }
    if (ph === 'mmove') return botMonsterMove(S);
    return null;
  }

  function botGoals(S, s) {
    var goals = [];
    var haveItem = s.inv.key > 0 || s.inv.canister > 0;
    if (haveItem || carReady(S)) goals = carCells();
    if (!goals.length) {
      S.cells.forEach(function (c, i) { if (c.loot && (c.loot.key > 0 || c.loot.canister > 0 || c.loot.launcher > 0)) goals.push(i); });
      S.cells.forEach(function (c, i) { if (c.card && !c.open) goals.push(i); });
    }
    if (!goals.length) goals = carCells();
    return goals;
  }
  // расстояния до цели: сначала в обход монстров, потом сквозь них, потом сквозь доски
  function botDist(S, s) {
    var goals = botGoals(S, s);
    var d = bfsDist(S, goals, false, true), viaMon = false;
    if (d[s.pos] < 0 || d[s.pos] >= 99) { d = bfsDist(S, goals, false, false); viaMon = true; }
    if (d[s.pos] < 0) return { d: bfsDist(S, goals, true, false), boards: true, viaMon: true };
    return { d: d, boards: false, viaMon: viaMon };
  }

  function botMove(S, s) {
    var reach = reachable(S, s.id);
    var cells = Object.keys(reach).map(Number);
    if (!cells.length) return { t: 'move', to: s.pos };
    var haveItem = s.inv.key > 0 || s.inv.canister > 0;
    var ready = carReady(S);
    var bd = botDist(S, s), dist = bd.d;
    var armed = hasCold(s) || hasFire(s) || s.inv.grenade > 0;
    var mons = openMonsters(S);
    var best = null, bestScore = 1e9;
    cells.forEach(function (c) {
      var d = dist[c] < 0 ? 50 : (dist[c] >= 99 ? 30 : dist[c]);
      var score = d * 2;
      var cell = S.cells[c];
      if (cell.card && !cell.open) score -= 3; // охотно открываем карточки
      if (cell.mon) score += bd.viaMon ? (armed ? -1 : 6) : (armed || cell.mon.type === 'boss' ? 14 : 10);
      if (cell.mon && cell.mon.type === 'boss' && s.inv.launcher < 1) score += 30;
      if (isCar(c) && (haveItem || ready)) score -= 6;
      if (cell.loot) score -= 2;
      var danger = S.seats.some(function (o) { return o.role === 'monster'; });
      if (danger) mons.forEach(function (m) {
        var md = Math.abs(rc(m)[0] - rc(c)[0]) + Math.abs(rc(m)[1] - rc(c)[1]);
        if (md <= 2 && c !== m) score += (3 - md) * 3;
      });
      score += rnd(3) * 0.1;
      // если путь заблокирован — не топчемся на месте, а идём к цели даже через монстров
      if (dist[s.pos] >= 0 && dist[c] >= 0 && dist[c] < dist[s.pos]) score -= 1;
      if (score < bestScore) { bestScore = score; best = c; }
    });
    return { t: 'move', to: best };
  }

  // нужно ли выбить доски на пути к цели
  function botBreakNeeded(S, s) {
    if (!(hasCold(s) || hasFire(s) || s.inv.grenade > 0)) return null;
    var bd = botDist(S, s);
    if (!bd.boards) return null;
    var dist = bd.d, cur = dist[s.pos], best = null;
    adjacentBoarded(S, s.pos).forEach(function (k) {
      var ps = k.split('|').map(Number), other = ps[0] === s.pos ? ps[1] : ps[0];
      if (dist[other] >= 0 && (cur < 0 || dist[other] < cur)) best = k;
    });
    if (!best) return null;
    return (hasCold(s) || hasFire(s)) ? { t: 'breakBoard', edge: best } : { t: 'breakGrenade', edge: best };
  }

  function botMonsterBreak(S) {
    var targets = S.seats.filter(function (o) { return o.role === 'survivor' && o.alive; });
    if (!targets.length) return null;
    var ms = openMonsters(S);
    for (var k = 0; k < ms.length; k++) {
      var m = ms[k], cell = S.cells[m];
      if (S.lastMon === cell.mon.id && ms.length > 1) continue;
      var reachNormal = bfsDist(S, targets.map(function (t) { return t.pos; }), false, false)[m];
      var reachIgn = bfsDist(S, targets.map(function (t) { return t.pos; }), true, false)[m];
      if (reachNormal < 0 || reachNormal > reachIgn) {
        var e = adjacentBoarded(S, m);
        if (e.length) return { t: 'mbreak', from: m, edge: e[0] };
      }
    }
    return null;
  }
  function botMonsterMove(S) {
    var targets = S.seats.filter(function (o) { return o.role === 'survivor' && o.alive && o.pos >= 0; });
    var ms = openMonsters(S);
    var distIgn = bfsDist(S, targets.map(function (t) { return t.pos; }), true, false);
    var best = null, bestScore = 1e9;
    ms.forEach(function (m) {
      var cell = S.cells[m];
      if (S.lastMon === cell.mon.id && ms.length > 1) return;
      var steps = monStep(S, cell.mon.type, S.mroll);
      var reach = monsterReach(S, m, steps);
      Object.keys(reach).forEach(function (k) {
        k = Number(k);
        var o = reach[k];
        var sc = o.attack ? -100 : (distIgn[k] < 0 ? 50 : distIgn[k]);
        sc += rnd(3) * 0.1;
        if (sc < bestScore) { bestScore = sc; best = { t: 'mmove', from: m, to: k }; }
      });
    });
    if (!best) {
      // нечем двигаться: попробуем сломать доски
      for (var i = 0; i < ms.length; i++) {
        var e = adjacentBoarded(S, ms[i]);
        if (e.length && !(S.lastMon === S.cells[ms[i]].mon.id && ms.length > 1)) return { t: 'mbreak', from: ms[i], edge: e[0] };
      }
      return { t: 'mmove', from: ms[0], to: ms[0] };
    }
    return best;
  }

  root.ZVD = {
    N: N, ROOMS: ROOMS, ROOM_NAMES: ROOM_NAMES, START: START, CARS: CARS, CHARS: CHARS, CHAR_IDS: CHAR_IDS, NAMES: NAMES, ITEM_KEYS: ITEM_KEYS,
    COLD: COLD, FIRE: FIRE, idx: idx, rc: rc, ek: ek, region: region, isStart: isStart, isCar: isCar, isMulti: isMulti,
    newGame: newGame, applyAction: applyAction, viewFor: viewFor, reachable: reachable, monsterReach: monsterReach, monStep: monStep,
    botAct: botAct, postOptions: postOptions, adjacentBoarded: adjacentBoarded, openMonsters: openMonsters, hasCold: hasCold, hasFire: hasFire,
    carReady: carReady, setRng: setRng, MAP_EDGES: MAP_EDGES, maxHpOf: maxHpOf, adjacentAny: adjacentAny, monsterCanMove: monsterCanMove,
    OPENINGS: OPENINGS
  };
  if (typeof module !== 'undefined') module.exports = root.ZVD;
})(typeof window !== 'undefined' ? window : globalThis);
