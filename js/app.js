/* Зомби в доме — интерфейс, лобби, онлайн (WebRTC через PeerJS). Хост авторитетен, боты работают на хосте. */
(function () {
  'use strict';
  var Z = window.ZVD;
  var A = window.ZVD_AUDIO;
  var VERSION = 'dbg-1';
  // ---------- журнал для отладки ----------
  var DBG = [], DBG_T0 = Date.now();
  function dbg(kind, data) {
    var d = data;
    try { if (d !== undefined && typeof d !== 'string') d = JSON.parse(JSON.stringify(d)); } catch (e) { d = String(d); }
    DBG.push({ t: Date.now() - DBG_T0, k: kind, d: d });
    if (DBG.length > 3000) DBG.shift();
  }
  window.addEventListener('error', function (e) { dbg('js.error', { msg: e.message, src: (e.filename || '').split('/').pop(), line: e.lineno, col: e.colno }); });
  window.addEventListener('unhandledrejection', function (e) { dbg('js.rejection', String(e.reason && e.reason.message || e.reason)); });
  document.addEventListener('visibilitychange', function () { dbg('visibility', document.visibilityState); });
  window.addEventListener('online', function () { dbg('net.online'); });
  window.addEventListener('offline', function () { dbg('net.offline'); });
  var _ce = console.error; console.error = function () { try { dbg('console.error', Array.prototype.slice.call(arguments).map(String).join(' ').slice(0, 400)); } catch (e) { } _ce.apply(console, arguments); };
  var _cw = console.warn; console.warn = function () { try { dbg('console.warn', Array.prototype.slice.call(arguments).map(String).join(' ').slice(0, 400)); } catch (e) { } _cw.apply(console, arguments); };
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function buildReport() {
    var now = new Date(), L = [];
    L.push('=== Зомби в доме: лог сессии ===');
    L.push('Версия логгера: ' + VERSION);
    L.push('Время: ' + now.toISOString());
    L.push('Страница: ' + location.href.replace(/[?&]room=[A-Z0-9]+/i, function (m) { return m; }));
    L.push('Режим: ' + mode + ', онлайн: ' + online + ', моё место: ' + mySeat);
    L.push('Браузер: ' + navigator.userAgent);
    L.push('Язык: ' + navigator.language + ', onLine: ' + navigator.onLine + ', экран: ' + screen.width + 'x' + screen.height + ', окно: ' + innerWidth + 'x' + innerHeight);
    L.push('PeerJS: ' + (typeof Peer !== 'undefined' ? 'загружен' : 'НЕ ЗАГРУЖЕН') + (peer ? ', peer.id=' + peer.id + ', open=' + peer.open + ', destroyed=' + peer.destroyed + ', disconnected=' + peer.disconnected : ''));
    if (hostConn) L.push('Соединение клиента: open=' + hostConn.open + (hostConn.peerConnection ? ', ice=' + hostConn.peerConnection.iceConnectionState + ', conn=' + hostConn.peerConnection.connectionState : ''));
    if (mode === 'host') L.push('Подключено клиентов: ' + Object.keys(conns).length + ' [' + Object.keys(conns).map(function (k) { return k.slice(0, 12) + ':' + (conns[k].open ? 'open' : 'closed'); }).join(', ') + ']');
    L.push('');
    L.push('--- События (мс от открытия страницы) ---');
    DBG.forEach(function (e) { L.push('+' + e.t + '\t' + e.k + (e.d === undefined ? '' : '\t' + (typeof e.d === 'string' ? e.d : JSON.stringify(e.d)))); });
    L.push('');
    if (lobby) { L.push('--- Лобби ---'); try { L.push(JSON.stringify(lobby.seats.map(function (x) { return { type: x.type, name: x.name, char: x.char, taken: x.connId ? true : !!x.taken }; }))); } catch (e) { } L.push(''); }
    if (G) {
      L.push('--- Игровой лог (последние строки) ---'); G.log.forEach(function (m) { L.push(m); }); L.push('');
      L.push('--- Состояние (вид клиента) ---'); L.push(JSON.stringify(G)); L.push('');
    }
    if (S) { L.push('--- Полное состояние хоста (с закрытыми карточками) ---'); L.push(JSON.stringify(S)); }
    return L.join('\n');
  }
  function downloadLog() {
    var now = new Date();
    var name = 'zvd-log-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()) + '.txt';
    var blob = new Blob([buildReport()], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    dbg('log.downloaded', name);
  }
  dbg('page.load', { ua: navigator.userAgent.slice(0, 80), url: location.pathname + location.search });
  var COLORS = ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71', '#b36bd6'];
  var BOT_NAMES = ['Кирилл-бот', 'Лена-бот', 'Дима-бот', 'Оля-бот', 'Паша-бот'];
  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  var PEER_OPTS = { config: { iceServers: [
    { urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }
  ] } };
  var mode = 'none';          // 'host' | 'client'
  var online = false;
  var S = null;               // полное состояние (только у хоста)
  var G = null;               // публичный вид
  var mySeat = 0;
  var lobby = null;           // {seats:[{type,name,char,token,connId}]}
  var peer = null, conns = {}, hostConn = null;
  var botTimer = null, selMon = null, lastSpinId = 0, firstRender = true;
  var myToken = sessionStorage.getItem('zvd-token') || (Math.random().toString(36).slice(2) + Date.now().toString(36));
  sessionStorage.setItem('zvd-token', myToken);

  function show(id) { document.querySelectorAll('.screen').forEach(function (s) { s.classList.remove('active'); }); $(id).classList.add('active'); window.scrollTo(0, 0); }
  function toast(m) { dbg('toast', m); var t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('on'); }, 2400); }
  function modal(html, cb) { $('modal-body').innerHTML = html; $('modal').classList.remove('hidden'); $('modal-ok').onclick = function () { $('modal').classList.add('hidden'); cb && cb(); }; }

  // ---------------- меню ----------------
  var RULES = '<h3>Правила</h3><div class="rh"><img src="img/title.jpg" alt=""><p><b>Цель.</b> Найдите в доме или рядом <b>ключ</b> и <b>канистру</b>, принесите их к <b>красной машине</b> (правый верхний угол) и уезжайте. Старт — на сломанной жёлтой машине (левый нижний угол). Можно ждать друзей, а можно уехать одному.</p></div><h4>1. Ваш ход</h4><ol><li>Крутите вертушку — выпадет число от 1 до 5.</li><li>Пройдите <b>ровно столько клеток</b>, по прямой, без диагоналей. Через стены нельзя — только через двери и окна. Сквозь других игроков можно, но вставать на их клетку нельзя (вместе стоят только на машинах).</li><li>Раньше срока можно остановиться только на <b>закрытой карточке</b> (проходить сквозь неё нельзя) или на открытом монстре. Если ровно на нужное число идти некуда, идёте так далеко, как получится.</li><li>Закрытая карточка: вещь забираете, <b>монстр сразу нападает</b>. После этого ход передаётся дальше.</li><li>В конце хода игроки на соседних клетках могут обмениваться вещами (ход не тратится).</li></ol><h4>2. Бой</h4><p>Крутите вертушку, пока бой не кончится:</p><div class="rs"><div><span>⚔</span>Шпаги<br>убиваете, если есть холодное оружие</div><div><span>🎯</span>Прицел<br>убиваете, если есть огнестрел</div><div><span>🦷</span>Зубы<br>вы теряете 1 жизнь</div><div><span>🏃</span>Бегущий<br>убегаете и крутите ещё раз на ход</div></div><p>Нет подходящего оружия — вертушка крутится снова. У монстров по одной жизни. Монстр после побега остаётся лежать лицом вверх. Если у вас 0 жизней — вы съедены.</p><h4>3. Герои</h4><div class="rg"><div class="rc"><img src="img/sasha.jpg" alt=""><b>Саша · 3 ❤</b><span>Нож всегда с собой</span></div><div class="rc"><img src="img/nastya.jpg" alt=""><b>Настя · 3 ❤</b><span>Аптечка лечит на 2</span></div><div class="rc"><img src="img/nadya.jpg" alt=""><b>Надя · 3 ❤</b><span>Пистолет с начала игры</span></div><div class="rc"><img src="img/max.jpg" alt=""><b>Макс · 3 ❤</b><span>+1 к движению</span></div><div class="rc"><img src="img/boris.jpg" alt=""><b>Борис · 5 ❤</b><span>На 2 жизни больше</span></div></div><h4>4. Оружие и вещи</h4><div class="rg"><div class="rc"><img src="img/knife.jpg" alt=""><b>Нож</b><span>Холодное: убивает при ⚔</span></div><div class="rc"><img src="img/axe.jpg" alt=""><b>Топор</b><span>Холодное: убивает при ⚔</span></div><div class="rc"><img src="img/crossbow.jpg" alt=""><b>Арбалет</b><span>Холодное: убивает при ⚔</span></div><div class="rc"><img src="img/pistol.jpg" alt=""><b>Пистолет</b><span>Огнестрел: убивает при 🎯</span></div><div class="rc"><img src="img/smg.jpg" alt=""><b>Автомат</b><span>Огнестрел: убивает при 🎯</span></div><div class="rc"><img src="img/shotgun.jpg" alt=""><b>Дробовик</b><span>Огнестрел: убивает при 🎯</span></div><div class="rc"><img src="img/grenade.jpg" alt=""><b>Граната</b><span>Взрывает любого монстра, кроме босса, или доски</span></div><div class="rc"><img src="img/launcher.jpg" alt=""><b>Гранатомёт</b><span>Единственное, что убивает босса</span></div><div class="rc"><img src="img/medkit.jpg" alt=""><b>Аптечка</b><span>+1 жизнь (Настя +2), без верхнего предела</span></div><div class="rc"><img src="img/boards.jpg" alt=""><b>Доски</b><span>Забить дверь или окно, через которое прошли</span></div><div class="rc"><img src="img/key.jpg" alt=""><b>Ключ</b><span>Нужен, чтобы завести машину</span></div><div class="rc"><img src="img/canister.jpg" alt=""><b>Канистра</b><span>Нужна, чтобы заправить машину</span></div></div><h4>5. Монстры</h4><div class="rg"><div class="rc"><img src="img/zombie.jpg" alt=""><b>Зомби</b><span>ход: бросок −1</span></div><div class="rc"><img src="img/dog.jpg" alt=""><b>Дьявольский пёс</b><span>ход: бросок +1</span></div><div class="rc"><img src="img/spider.jpg" alt=""><b>Паук-мутант</b><span>ход: бросок</span></div><div class="rc"><img src="img/boss.jpg" alt=""><b>Болотный ужас</b><span>ход: бросок. Убивается только гранатомётом</span></div></div><h4>6. Если вас съели</h4><p>Вещи остаются на клетке (монстр может их охранять — придётся победить). Вы играете <b>за монстров</b>: крутите вертушку и двигаете одного открытого монстра, чтобы напасть на живых. Монстры проходят сквозь закрытые карточки и других монстров, но не открывают карточки и не встают на занятую клетку. Нельзя ходить одним и тем же монстром два хода подряд.</p><p>Найденные друзья лежат у вас «в рюкзаке»: когда вас съедят, вы продолжаете игру другим героем (1 жизнь, Борис 3) со всеми вещами.</p><h4>7. Доски</h4><p>Пройдя через дверь или окно, можно забить его доской: монстры и игроки через него не пройдут. Монстр у досок крутит вертушку: 🦷 — доски сломаны, иначе пробует снова. Игрок рядом с досками может пробить их оружием (⚔/🎯 на вертушке) или взорвать гранатой.</p><h4>8. Победа</h4><p>Ключ и канистра должны оказаться у красной машины (их могут принести разные игроки). Если в машине сидит монстр — его надо победить. Кто в машине после этого — уезжает и выигрывает.</p><p class="rn">Игра по мотивам настольной «Зомби в доме» (Магеллан). Иллюстрации сгенерированы в ComfyUI.</p>';
  $('b-log').onclick = downloadLog;
  $('b-mute').onclick = function () { A.init(); A.setMuted(!A.isMuted()); };
  A.setMuted(A.isMuted());
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('button') && !e.target.closest('#b-mute')) A.play('click'); }, true);
  $('b-rules').onclick = $('b-rules2').onclick = function () { modal(RULES); };
  $('b-solo').onclick = function () { startLobby(false); };
  $('b-host').onclick = function () { startLobby(true); };
  $('b-join').onclick = function () { joinRoom($('join-code').value.trim().toUpperCase()); };
  $('b-back').onclick = $('b-leave').onclick = leave;
  var q = new URLSearchParams(location.search).get('room');
  if (q) { $('join-code').value = q.toUpperCase(); setTimeout(function () { joinRoom(q.toUpperCase()); }, 400); }

  function leave() {
    dbg('leave', { mode: mode });
    clearTimeout(botTimer); A.stopAmbient();
    try { if (peer) peer.destroy(); } catch (e) { }
    peer = null; conns = {}; hostConn = null; mode = 'none'; online = false; S = null; G = null; lobby = null; firstRender = true;
    show('menu');
  }

  // ---------------- лобби ----------------
  function freeChar(taken) { return Z.CHAR_IDS.filter(function (c) { return taken.indexOf(c) < 0; })[0]; }
  function startLobby(isOnline) {
    mode = 'host'; online = isOnline; mySeat = 0;
    lobby = { seats: [
      { type: 'human', name: sessionStorage.getItem('zvd-name') || 'Игрок', char: 'sasha', token: myToken, connId: 'host' },
      { type: isOnline ? 'human' : 'bot', name: BOT_NAMES[0], char: 'nastya' },
      { type: 'empty', name: BOT_NAMES[1], char: 'nadya' },
      { type: 'empty', name: BOT_NAMES[2], char: 'max' },
      { type: 'empty', name: BOT_NAMES[3], char: 'boris' }
    ] };
    $('lobby-online').classList.toggle('hidden', !isOnline);
    show('lobby'); renderLobby();
    if (isOnline) openPeerHost();
  }
  function makeCode() { var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', c = ''; for (var i = 0; i < 5; i++) c += a[Math.floor(Math.random() * a.length)]; return c; }
  function openPeerHost(tries) {
    var code = makeCode();
    $('room-code').textContent = code;
    if (typeof Peer === 'undefined') { $('lobby-msg').textContent = 'Не загрузилась библиотека PeerJS: онлайн недоступен (нужен интернет).'; return; }
    peer = new Peer('zvd-' + code, PEER_OPTS);
    dbg('host.peer.create', 'zvd-' + code);
    peer.on('open', function (id) { dbg('host.peer.open', id); $('lobby-msg').textContent = 'Комната открыта. Ждём игроков…'; });
    peer.on('disconnected', function () { dbg('host.peer.disconnected'); });
    peer.on('close', function () { dbg('host.peer.close'); });
    peer.on('error', function (e) {
      dbg('host.peer.error', { type: e.type, msg: String(e.message || e) });
      if (e.type === 'unavailable-id' && (tries || 0) < 5) { try { peer.destroy(); } catch (x) { } openPeerHost((tries || 0) + 1); }
      else $('lobby-msg').textContent = 'Ошибка сети: ' + e.type + (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' ? ' — нет связи с сервером PeerJS (интернет/VPN/блокировка).' : '');
    });
    peer.on('connection', function (conn) {
      dbg('host.conn.in', conn.peer);
      conn.on('data', function (m) { hostGot(conn, m); });
      conn.on('close', function () { hostLost(conn); });
    });
    $('copy-link').onclick = function () {
      var url = location.origin + location.pathname + '?room=' + code;
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { toast('Ссылка скопирована'); }, function () { prompt('Ссылка:', url); });
    };
  }
  function lobbyPublic() {
    return { seats: lobby.seats.map(function (s) { return { type: s.type, name: s.name, char: s.char, taken: !!s.connId }; }) };
  }
  function bcast(m) { Object.keys(conns).forEach(function (k) { try { conns[k].send(m); } catch (e) { } }); }
  function lobbyChanged() { renderLobby(); bcast({ t: 'lobby', lobby: lobbyPublic() }); }

  function renderLobby() {
    var box = $('seats'); box.innerHTML = '';
    var L = mode === 'host' ? lobby : lobby;
    var host = mode === 'host';
    L.seats.forEach(function (s, i) {
      var row = el('div', 'seat'); row.style.setProperty('--c', COLORS[i]);
      var img = el('img'); img.src = 'img/' + s.char + '.jpg'; row.appendChild(img);
      var nm = el('div', 'nm');
      var mine = host ? i === 0 : i === mySeat;
      var typeSel = null;
      if (host && i > 0) {
        typeSel = el('select');
        [['human', 'Человек (онлайн)'], ['bot', 'Компьютер'], ['empty', 'Пусто']].forEach(function (o) {
          var op = el('option', null, o[1]); op.value = o[0]; if (s.type === o[0]) op.selected = true; typeSel.appendChild(op);
        });
        if (!online) typeSel.querySelector('option[value=human]').remove();
        typeSel.onchange = function () {
          if (s.connId && s.connId !== 'host' && typeSel.value !== 'human') { try { conns[s.connId].close(); } catch (e) { } s.connId = null; }
          s.type = typeSel.value; if (s.type === 'bot') s.name = BOT_NAMES[i - 1]; lobbyChanged();
        };
        nm.appendChild(typeSel);
      }
      var title = el('div');
      if (s.type === 'human') {
        if (mine) {
          var inp = el('input'); inp.value = s.name; inp.maxLength = 14;
          inp.oninput = function () { if (host) { s.name = inp.value || 'Игрок'; sessionStorage.setItem('zvd-name', s.name); bcast({ t: 'lobby', lobby: lobbyPublic() }); } else hostConn.send({ t: 'name', name: inp.value || 'Игрок' }); };
          title.appendChild(inp);
        } else title.innerHTML = '<b>' + esc(s.name) + '</b>' + ((host ? s.connId : s.taken) ? '' : ' <span class="muted">— ждём игрока…</span>');
      } else if (s.type === 'bot') title.innerHTML = '<b>' + esc(s.name) + '</b> <span class="muted">компьютер</span>';
      else title.innerHTML = '<span class="muted">пусто</span>';
      nm.appendChild(title);
      if (s.type !== 'empty') {
        var csel = el('select');
        Z.CHAR_IDS.forEach(function (c) {
          var op = el('option', null, Z.CHARS[c].name + ' — ' + Z.CHARS[c].perk); op.value = c;
          var tk = L.seats.some(function (o, j) { return j !== i && o.type !== 'empty' && o.char === c; });
          if (tk) op.disabled = true; if (s.char === c) op.selected = true; csel.appendChild(op);
        });
        var canEdit = host ? (s.type === 'bot' || mine) : mine;
        csel.disabled = !canEdit;
        csel.onchange = function () { if (host) { s.char = csel.value; lobbyChanged(); } else hostConn.send({ t: 'char', char: csel.value }); };
        nm.appendChild(csel);
      }
      row.appendChild(nm); box.appendChild(row);
    });
    $('b-start').disabled = !host;
    $('b-start').textContent = host ? 'Начать игру' : 'Ждём, когда хозяин начнёт…';
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  $('b-start').onclick = function () {
    var cfg = [];
    lobby.seats.forEach(function (s) {
      if (s.type === 'human' && (s.connId)) cfg.push({ name: s.name, type: 'human', char: s.char, token: s.token, connId: s.connId, connected: true });
      else if (s.type === 'bot') cfg.push({ name: s.name, type: 'bot', char: s.char });
    });
    if (cfg.length < 2) return toast('Нужно минимум 2 игрока (добавьте компьютер)');
    // сопоставим места: seatIndex в игре = порядок в cfg
    var map = {}; var k = 0;
    lobby.seats.forEach(function (s) { if ((s.type === 'human' && s.connId) || s.type === 'bot') { if (s.connId) map[s.connId] = k; k++; } });
    seatByConn = map;
    mySeat = map.host;
    S = Z.newGame(cfg);
    S.seats.forEach(function (st, i) { if (st.type === 'human') { var cid = Object.keys(map).filter(function (c) { return map[c] === i; })[0]; st.connId = cid; } });
    firstRender = true;
    Object.keys(conns).forEach(function (cid) { if (map[cid] !== undefined) conns[cid].send({ t: 'start', seat: map[cid] }); });
    show('game'); afterChange();
  };
  var seatByConn = {};

  // ---------------- сеть: хост ----------------
  function hostGot(conn, m) {
    var cid = conn.peer;
    dbg('host.rx', { from: cid.slice(0, 10), t: m.t, a: m.a && m.a.t });
    if (m.t === 'hello') {
      if (S) { // реконнект по токену
        var st = S.seats.filter(function (x) { return x.token === m.token && x.type !== 'bot-fixed'; })[0];
        if (st) { st.type = 'human'; st.connId = cid; st.connected = true; conns[cid] = conn; seatByConn[cid] = st.id; conn.send({ t: 'start', seat: st.id }); log('Игрок ' + st.name + ' вернулся.'); afterChange(); return; }
        conn.send({ t: 'full' }); return;
      }
      var i = lobby.seats.findIndex(function (s) { return s.type === 'human' && !s.connId; });
      if (i < 0) i = lobby.seats.findIndex(function (s, k) { return k > 0 && s.type === 'empty'; });
      if (i < 0) i = lobby.seats.findIndex(function (s, k) { return k > 0 && s.type === 'bot'; });
      if (i < 0) { conn.send({ t: 'full' }); return; }
      var seat = lobby.seats[i]; seat.type = 'human'; seat.connId = cid; seat.token = m.token; seat.name = m.name || ('Игрок ' + (i + 1));
      var taken = lobby.seats.map(function (s, j) { return j !== i && s.type !== 'empty' ? s.char : null; });
      if (taken.indexOf(seat.char) >= 0) seat.char = freeChar(taken);
      conns[cid] = conn; conn.send({ t: 'welcome', seat: i });
      lobbyChanged(); return;
    }
    var idx = lobby ? lobby.seats.findIndex(function (s) { return s.connId === cid; }) : -1;
    if (!S && idx >= 0) {
      if (m.t === 'name') { lobby.seats[idx].name = String(m.name).slice(0, 14); lobbyChanged(); }
      if (m.t === 'char') {
        var taken2 = lobby.seats.some(function (o, j) { return j !== idx && o.type !== 'empty' && o.char === m.char; });
        if (!taken2 && Z.CHARS[m.char]) { lobby.seats[idx].char = m.char; lobbyChanged(); }
      }
    }
    if (m.t === 'action' && S) {
      var sid = seatByConn[cid];
      if (sid === undefined) return;
      var r = Z.applyAction(S, sid, m.a);
      if (!r.ok) { dbg('host.action.rejected', { seat: sid, err: r.err, a: m.a }); try { conn.send({ t: 'err', msg: r.err }); } catch (e) { } return; }
      afterChange();
    }
  }
  function hostLost(conn) {
    var cid = conn.peer; dbg('host.conn.close', cid); delete conns[cid];
    if (S) {
      var sid = seatByConn[cid];
      if (sid !== undefined) { var st = S.seats[sid]; st.connected = false; st.type = 'bot'; log(st.name + ' отключился — играет компьютер.'); afterChange(); }
    } else if (lobby) {
      lobby.seats.forEach(function (s) { if (s.connId === cid) { s.connId = null; } });
      lobbyChanged();
    }
  }
  function log(m) { if (S) { S.log.push(m); S.logN = (S.logN || 0) + 1; } }

  // ---------------- сеть: клиент ----------------
  function joinRoom(code) {
    if (code.length < 4) return toast('Введите код комнаты');
    if (typeof Peer === 'undefined') return toast('Онлайн недоступен: не загрузилась библиотека PeerJS (нужен интернет)');
    mode = 'client'; online = true; dbg('client.join', code);
    toast('Подключаюсь к комнате ' + code + '…');
    var done = false;
    function fail(msg) { if (done) return; done = true; toast(msg); leave(); }
    peer = new Peer(undefined, PEER_OPTS);
    var to = setTimeout(function () { fail('Не удалось подключиться: проверьте код, что хозяин не закрыл вкладку, и попробуйте ещё раз'); }, 25000);
    peer.on('open', function (id) {
      dbg('client.peer.open', id);
      hostConn = peer.connect('zvd-' + code, { reliable: true });
      dbg('client.connect', 'zvd-' + code);
      var iceT = setInterval(function () { try { var pc = hostConn.peerConnection; if (pc) { dbg('client.ice', { ice: pc.iceConnectionState, conn: pc.connectionState, sig: pc.signalingState }); if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed' || pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') clearInterval(iceT); } } catch (e) { } }, 1500); setTimeout(function () { clearInterval(iceT); }, 30000);
      hostConn.on('open', function () { dbg('client.conn.open'); done = true; clearTimeout(to); hostConn.send({ t: 'hello', name: sessionStorage.getItem('zvd-name') || '', token: myToken }); });
      hostConn.on('data', clientGot);
      hostConn.on('error', function (er) { dbg('client.conn.error', String(er && er.message || er)); clearTimeout(to); fail('Ошибка соединения с хозяином'); });
      hostConn.on('close', function () { dbg('client.conn.close'); if (mode === 'client' && done) { toast('Связь с хозяином потеряна'); leave(); } });
    });
    peer.on('error', function (e) {
      dbg('client.peer.error', { type: e.type, msg: String(e.message || e) });
      clearTimeout(to);
      if (e.type === 'peer-unavailable') return fail('Комната с кодом ' + code + ' не найдена. Хозяин должен держать вкладку открытой.');
      if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') return fail('Нет связи с сервером соединений PeerJS. Проверьте интернет или VPN.');
      fail('Ошибка сети: ' + e.type);
    });
  }
  function clientGot(m) {
    dbg('client.rx', { t: m.t, seq: m.state && m.state.seq, phase: m.state && m.state.phase, seat: m.seat });
    if (m.t === 'full') { toast('Комната занята или игра уже идёт'); return leave(); }
    if (m.t === 'welcome') { mySeat = m.seat; lobby = lobby || { seats: [] }; $('lobby-online').classList.add('hidden'); show('lobby'); }
    if (m.t === 'lobby') { lobby = m.lobby; if (!$('lobby').classList.contains('active') && !G) show('lobby'); renderLobby(); }
    if (m.t === 'start') { mySeat = m.seat; firstRender = true; show('game'); }
    if (m.t === 'state') { G = m.state; render(); }
    if (m.t === 'err') toast(m.msg);
  }

  // ---------------- игра: общий цикл ----------------
  function act(a) {
    dbg('act', a);
    if (mode === 'client') return hostConn.send({ t: 'action', a: a });
    var r = Z.applyAction(S, mySeat, a);
    if (!r.ok) { dbg('act.rejected', r.err); return toast(r.err); }
    afterChange();
  }
  function afterChange() {
    if (S) dbg('state', { seq: S.seq, phase: S.phase, turn: S.turn, actor: S.actor });
    G = Z.viewFor(S);
    bcast({ t: 'state', state: G });
    render();
    scheduleBot();
  }
  function scheduleBot() {
    clearTimeout(botTimer);
    if (!S || S.phase === 'over') return;
    var seat = S.seats[S.actor];
    if (seat.type !== 'bot') return;
    botTimer = setTimeout(function () {
      if (!S || S.phase === 'over') return;
      var a = Z.botAct(S);
      dbg('bot', { seat: S.actor, phase: S.phase, a: a });
      if (!a) return;
      var r = Z.applyAction(S, S.actor, a);
      if (!r.ok) { dbg('bot.rejected', { err: r.err, a: a }); console.warn('bot error', r.err, a); a = { t: 'endTurn' }; Z.applyAction(S, S.actor, a); }
      afterChange();
    }, S.spin && S.spin.id !== lastSpinId ? 1800 : 1100);
  }

  // ---------------- рендер ----------------
  var built = false;
  function buildBoard() {
    $('decor').innerHTML = window.ZVD_DECOR();
    var grid = $('grid'); grid.innerHTML = '';
    for (var i = 0; i < 144; i++) {
      var c = el('div', 'cell reg-' + Z.region(i)); c.dataset.i = i;
      if (Z.isStart(i)) { c.classList.add('start'); }
      if (Z.isCar(i)) { c.classList.add('car'); }
      c.onclick = (function (ii) { return function () { cellClick(ii); }; })(i);
      grid.appendChild(c);
    }
    var NS = 'http://www.w3.org/2000/svg', svg = $('walls'); svg.innerHTML = '';
    function line(x1, y1, x2, y2, cls, col, w) { var l = document.createElementNS(NS, 'line'); l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2); l.setAttribute('stroke', col); l.setAttribute('stroke-width', w); l.setAttribute('stroke-linecap', 'butt'); if (cls) l.setAttribute('class', cls); return l; }
    var edgeLines = [];
    for (var r = 0; r < 12; r++) for (var cc = 0; cc < 12; cc++) {
      var a = Z.idx(r, cc);
      [[r, cc + 1], [r + 1, cc]].forEach(function (nb, k) {
        if (nb[0] > 11 || nb[1] > 11) return;
        var b = Z.idx(nb[0], nb[1]);
        if (Z.region(a) === Z.region(b)) return;
        var key = Z.ek(a, b), horiz = k === 0;
        var x1 = horiz ? cc + 1 : cc, y1 = horiz ? r : r + 1, x2 = horiz ? cc + 1 : cc + 1, y2 = horiz ? r + 1 : r + 1;
        edgeLines.push({ key: key, x1: x1, y1: y1, x2: x2, y2: y2 });
      });
    }
    edgeLines.forEach(function (e) {
      var op = G && G.edges[e.key];
      svg.appendChild(line(e.x1, e.y1, e.x2, e.y2, 'w', '#050505', 0.12));
      if (op) {
        var col = op.t === 'd' ? '#c98a3b' : '#7cc7ff';
        var l = line(e.x1, e.y1, e.x2, e.y2, 'o', col, 0.1); l.setAttribute('data-k', e.key); svg.appendChild(l);
        var bd = line(e.x1, e.y1, e.x2, e.y2, 'bd', '#6b3b12', 0.16); bd.setAttribute('stroke-dasharray', '0.09 0.07'); bd.setAttribute('data-bk', e.key); bd.style.display = 'none'; svg.appendChild(bd);
      }
    });
    // подписи комнат
    var lab = $('labels'); lab.innerHTML = '';
    Object.keys(Z.ROOM_NAMES).forEach(function (ch) {
      var cells = [];
      for (var r2 = 0; r2 < 12; r2++) for (var c2 = 0; c2 < 12; c2++) if (Z.ROOMS[r2][c2] === ch) cells.push([r2, c2]);
      var rr = cells.reduce(function (s, p) { return s + p[0]; }, 0) / cells.length + 0.5, cx = cells.reduce(function (s, p) { return s + p[1]; }, 0) / cells.length + 0.5;
      var sp = el('span', null, Z.ROOM_NAMES[ch]); sp.style.left = (cx / 12 * 100) + '%'; sp.style.top = (rr / 12 * 100) + '%'; lab.appendChild(sp);
    });
    built = true;
  }

  var ICON = { sword: '⚔ Холодное оружие', aim: '🎯 Прицел', teeth: '🦷 Укус!', run: '🏃 Побег' };
  function playSpin(sp) {
    var w = $('wheel'), res = $('spinres');
    res.textContent = '…';
    var rot = (w._rot || 0) + 1080 + Math.floor(Math.random() * 360); w._rot = rot; w.style.transform = 'rotate(' + rot + 'deg)';
    setTimeout(function () { res.textContent = sp.kind === 'num' ? String(sp.val) : ICON[sp.val]; }, 1000);
  }

  function nameOf(s) { return s.name + ' — ' + Z.CHARS[s.char].name; }
  function cellMonImg(m) { return 'img/' + m.type + '.jpg'; }

  function render() {
    if (!G) return;
    if (!built) buildBoard();
    var me = G.seats[mySeat];
    var actor = G.seats[G.actor];
    // подсветка и клетки
    var reach = {}, mreach = {}, mvable = {};
    var myAct = G.actor === mySeat && G.phase !== 'over';
    if (myAct && G.phase === 'move') reach = Z.reachable(G, mySeat);
    if (myAct && G.phase === 'mmove') {
      Z.openMonsters(G).forEach(function (i) { if (Z.monsterCanMove(G, i)) mvable[i] = true; });
      if (selMon != null && !mvable[selMon]) selMon = null;
      if (selMon != null) mreach = Z.monsterReach(G, selMon, Z.monStep(G, G.cells[selMon].mon.type, G.mroll));
    } else selMon = null;
    var cells = $('grid').children;
    for (var i = 0; i < 144; i++) {
      var c = cells[i], d = G.cells[i];
      c.classList.remove('hl', 'hl-atk', 'hl-mon', 'sel'); c.innerHTML = '';
      if (reach[i]) c.classList.add('hl');
      if (mvable[i] && selMon !== i) c.classList.add('hl-mon');
      if (selMon === i) c.classList.add('sel');
      if (mreach[i]) c.classList.add(mreach[i].attack ? 'hl-atk' : 'hl');
      if (Z.isStart(i) && i === Z.idx(11, 0)) c.appendChild(el('div', 'tag2', 'СТАРТ'));
      if (Z.isCar(i) && i === Z.idx(0, 11)) c.appendChild(el('div', 'tag2', 'ФИНИШ'));
      if (d.card) { var im = el('img', 'card'); im.src = 'img/back.jpg'; c.appendChild(im); }
      if (d.mon) { var mi = el('img', 'mon'); mi.src = cellMonImg(d.mon); mi.title = Z.NAMES[d.mon.type]; c.appendChild(mi); }
      if (d.loot) { var lt = el('div', 'loot', '🎒'); var names = []; Z.ITEM_KEYS.forEach(function (k) { if (d.loot[k] > 0) names.push(Z.NAMES[k] + (d.loot[k] > 1 ? '×' + d.loot[k] : '')); }); lt.title = names.join(', '); c.appendChild(lt); }
      var here = G.seats.filter(function (s) { return s.role === 'survivor' && s.alive && s.pos === i; });
      if (here.length) {
        var tk = el('div', 'toks' + (here.length > 1 ? ' many' : ''));
        here.forEach(function (s) {
          var t = el('div', 'token' + (s.id === G.turn ? ' cur' : '')); t.style.setProperty('--c', COLORS[s.id]); t.style.backgroundImage = 'url(img/' + s.char + '.jpg)';
          t.title = nameOf(s); t.appendChild(el('span', 'b', '♥' + s.hp)); tk.appendChild(t);
        });
        c.appendChild(tk);
      }
    }
    // доски на проходах
    document.querySelectorAll('#walls .bd').forEach(function (l) { var e = G.edges[l.getAttribute('data-bk')]; l.style.display = e && e.boarded ? '' : 'none'; });
    document.querySelectorAll('#walls .o').forEach(function (l) { var e = G.edges[l.getAttribute('data-k')]; l.style.opacity = e && e.boarded ? .35 : 1; });

    // верхняя полоса
    var tb = $('turnbar');
    if (G.phase === 'over') tb.innerHTML = G.winner === 'players' ? '<b>Победа!</b> Выжившие уехали.' : '<b>Монстры победили.</b>';
    else tb.innerHTML = 'Ходит: <b style="color:' + COLORS[G.turn] + '">' + esc(G.seats[G.turn].name) + '</b>' + (G.seats[G.turn].role === 'monster' ? ' (за монстров)' : '') + (G.actor !== G.turn ? '<br>Действует: <b style="color:' + COLORS[G.actor] + '">' + esc(actor.name) + '</b>' : '');

    // крутилка
    if (G.spin && G.spin.id !== lastSpinId) { if (!firstRender) playSpin(G.spin); else $('spinres').textContent = G.spin.kind === 'num' ? G.spin.val : ICON[G.spin.val]; lastSpinId = G.spin.id; }
    firstRender = false;


    playEvents(me);
    renderActions(myAct, me);
    renderPlayers();
    renderInv(me);
    var lg = $('log'); lg.innerHTML = ''; G.log.slice(-30).forEach(function (m) { lg.appendChild(el('div', null, esc(m))); }); lg.scrollTop = 1e6;
    if (G.phase === 'over' && !render.shown) { render.shown = true; setTimeout(showOver, 900); }
    if (G.phase !== 'over') render.shown = false;
  }


  // ---------- звуки по событиям ----------
  var lastLogN = null, lastPos = null, lastTurn = -1;
  function playEvents(me) {
    A.startAmbient();
    var n = G.logN || 0;
    if (lastLogN === null || n < lastLogN) { lastLogN = n; }
    var fresh = n > lastLogN ? G.log.slice(-(n - lastLogN)) : [];
    lastLogN = n;
    var delay = 0;
    var map = [
      [/Нападение!|нападает на|встречает/, 'growl'], [/кусает/, 'bite'], [/убит!|уничтожен!/, 'hit'],
      [/гранатой|гранатомёт|взрывает/, 'shot'], [/убегает/, 'run'], [/съеден/, 'death'], [/аптечку/, 'heal'],
      [/забивает/, 'hammer'], [/пробивает доски|ломает доски|взрывает доски/, 'crash'], [/находит друга/, 'friend'],
      [/находит:|подбирает/, 'pickup'], [/кладёт ключ|заправляет/, 'pickup'], [/уезжает/, 'engine'], [/Игра окончена: спасшиеся/, 'win'], [/монстры победили/, 'lose']
    ];
    var seen = {};
    fresh.forEach(function (m) {
      for (var i = 0; i < map.length; i++) if (map[i][0].test(m)) { if (!seen[map[i][1]]) { seen[map[i][1]] = 1; (function (k, d) { setTimeout(function () { A.play(k); }, d); })(map[i][1], delay); delay += 350; } break; }
    });
    // вертушка
    if (G.spin && G.spin.id !== playEvents.spinId) { if (playEvents.spinId != null) A.play('spin'); playEvents.spinId = G.spin.id; }
    // шаги
    var pos = G.seats.map(function (s) { return s.role === 'survivor' ? s.pos : -2; });
    if (lastPos) pos.forEach(function (p, i) { if (p >= 0 && lastPos[i] >= 0 && p !== lastPos[i]) { var a = Z.rc(p), b = Z.rc(lastPos[i]); var st = Math.min(6, Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])); for (var k = 0; k < st; k++) setTimeout(function () { A.play('step'); }, 1100 + k * 170); } });
    lastPos = pos;
    // ваш ход
    if (G.actor === mySeat && G.phase !== 'over' && lastTurn !== G.seq && (G.phase === 'roll' || G.phase === 'mroll') && G.turn !== lastTurn) { A.play('turn'); }
    lastTurn = G.turn;
    // сердцебиение при 1 жизни
    A.heart(me && me.role === 'survivor' && me.hp === 1 && G.phase !== 'over');
    if (G.phase === 'over') A.heart(false);
  }

  function showOver() {
    var esc2 = G.seats.filter(function (s) { return s.role === 'escaped'; }).map(function (s) { return s.name; });
    modal('<h3>' + (G.winner === 'players' ? 'Вы спаслись!' : 'Вас сожрали…') + '</h3><p>' + (esc2.length ? 'Уехали на красной машине: <b>' + esc(esc2.join(', ')) + '</b>.' : 'Никто не выбрался из дома. Побеждают монстры.') + '</p>', function () { });
  }

  function dirLabel(pos, key) {
    var ps = key.split('|').map(Number), other = ps[0] === pos ? ps[1] : ps[0];
    var a = Z.rc(pos), b = Z.rc(other);
    return b[0] < a[0] ? '↑ вверх' : b[0] > a[0] ? '↓ вниз' : b[1] < a[1] ? '← влево' : '→ вправо';
  }
  function btn(txt, fn, cls) { var b = el('button', cls, txt); b.onclick = fn; return b; }
  function edgeName(k) { return G.edges[k].t === 'w' ? 'окно' : 'дверь'; }
  function hoverEdge(b, k) { b.onmouseenter = function () { var l = document.querySelector('#walls [data-k="' + k + '"]'); if (l) l.setAttribute('stroke-width', .3); }; b.onmouseleave = function () { var l = document.querySelector('#walls [data-k="' + k + '"]'); if (l) l.setAttribute('stroke-width', .1); }; }

  function renderActions(myAct, me) {
    var box = $('actions'), hint = $('hint'); box.innerHTML = ''; hint.textContent = '';
    if (G.phase === 'over') { box.appendChild(btn('В меню', leave, 'main')); return; }
    if (!myAct) {
      var who = G.seats[G.actor];
      hint.textContent = who.type === 'bot' ? who.name + ' думает…' : 'Ждём ход: ' + who.name;
      return;
    }
    var ph = G.phase;
    var heal = me.inv.medkit > 0 ? btn('💊 Аптечка (' + me.inv.medkit + ')  +' + (me.char === 'nastya' ? 2 : 1) + ' жизнь', function () { act({ t: 'heal' }); }) : null;
    if (ph === 'roll') {
      hint.textContent = 'Ваш ход. Крутите вертушку!';
      box.appendChild(btn('🎲 Крутить вертушку', function () { act({ t: 'roll' }); }, 'main'));
      Z.adjacentBoarded(G, me.pos).forEach(function (k) {
        if (Z.hasCold(me) || Z.hasFire(me)) { var b = btn('Пробить доски (' + edgeName(k) + ' ' + dirLabel(me.pos, k) + ') — ваш ход', function () { act({ t: 'breakBoard', edge: k }); }, 'danger'); hoverEdge(b, k); box.appendChild(b); }
        if (me.inv.grenade > 0) { var b2 = btn('Взорвать доски гранатой (' + dirLabel(me.pos, k) + ')', function () { act({ t: 'breakGrenade', edge: k }); }, 'danger'); hoverEdge(b2, k); box.appendChild(b2); }
      });
      if (heal) box.appendChild(heal);
    } else if (ph === 'move') {
      hint.textContent = 'Выберите зелёную клетку (ровно ' + G.moveLeft + ' шаг. по прямой; раньше можно остановиться только на закрытой карточке).';
    } else if (ph === 'combat') {
      var mon = G.cells[G.combat.cell].mon;
      hint.textContent = mon ? Z.NAMES[mon.type] + ' нападает! У вас ' + me.hp + ' жизн.' : '';
      box.appendChild(btn('🎲 Крутить вертушку', function () { act({ t: 'spin' }); }, 'main'));
      if (me.inv.grenade > 0 && mon && mon.type !== 'boss') box.appendChild(btn('💣 Применить гранату (' + me.inv.grenade + ')', function () { act({ t: 'grenade' }); }, 'danger'));
      if (me.inv.launcher > 0 && mon && mon.type === 'boss') box.appendChild(btn('🚀 Выстрелить из гранатомёта', function () { act({ t: 'launcher' }); }, 'danger'));
      if (heal) box.appendChild(heal);
    } else if (ph === 'post') {
      hint.textContent = 'Конец хода. Можно забить проход или передать вещи соседу.';
      var o = Z.postOptions(G, me);
      o.boards.forEach(function (k) { var b = btn('🪵 Забить ' + edgeName(k) + ' (' + dirLabel(me.pos, k) + ')', function () { act({ t: 'board', edge: k }); }); hoverEdge(b, k); box.appendChild(b); });
      o.give.forEach(function (sid) {
        Z.ITEM_KEYS.forEach(function (k) {
          if (me.inv[k] > 0) box.appendChild(btn('🎁 ' + Z.NAMES[k] + ' → ' + G.seats[sid].name, function () { act({ t: 'give', to: sid, item: k }); }));
        });
      });
      box.appendChild(btn('Закончить ход', function () { act({ t: 'endTurn' }); }, 'main'));
    } else if (ph === 'mroll') {
      hint.textContent = 'Вы съедены и играете за монстров. Крутите вертушку и двигайте монстра!';
      box.appendChild(btn('🎲 Крутить вертушку', function () { act({ t: 'mroll' }); }, 'main'));
      Z.openMonsters(G).forEach(function (i) {
        Z.adjacentBoarded(G, i).forEach(function (k) {
          var m = G.cells[i].mon;
          var b = btn('Ломать доски: ' + Z.NAMES[m.type] + ' (' + dirLabel(i, k) + ')', function () { act({ t: 'mbreak', from: i, edge: k }); }, 'danger'); hoverEdge(b, k); box.appendChild(b);
        });
      });
    } else if (ph === 'mmove') {
      hint.textContent = 'Выпало ' + G.mroll + '. Нажмите на жёлтого монстра, затем на клетку (красная — нападение).';
    }
  }

  function cellClick(i) {
    if (!G || G.actor !== mySeat) return;
    if (G.phase === 'move') { if (Z.reachable(G, mySeat)[i]) act({ t: 'move', to: i }); }
    else if (G.phase === 'mmove') {
      var cell = G.cells[i];
      if (cell.mon && Z.monsterCanMove(G, i)) { selMon = i; render(); }
      else if (selMon != null) {
        var r = Z.monsterReach(G, selMon, Z.monStep(G, G.cells[selMon].mon.type, G.mroll));
        if (r[i]) { var from = selMon; selMon = null; act({ t: 'mmove', from: from, to: i }); }
      }
    }
  }

  function renderPlayers() {
    var box = $('players'); box.innerHTML = '';
    G.seats.forEach(function (s) {
      var row = el('div', 'pl' + (s.id === G.turn ? ' cur' : '') + (s.role !== 'survivor' ? ' dead' : ''));
      var av = el('div', 'av'); av.style.setProperty('--c', COLORS[s.id]); av.style.backgroundImage = 'url(img/' + s.char + '.jpg)';
      var st = s.role === 'escaped' ? 'уехал(а)' : s.role === 'monster' ? 'за монстров' : '';
      var hearts = s.role === 'survivor' ? '<span class="hp">' + '♥'.repeat(Math.max(0, s.hp)) + '</span>' : '';
      var bk = s.backups.length ? ' <small>друзья: ' + s.backups.map(function (c) { return Z.CHARS[c].name; }).join(', ') + '</small>' : '';
      row.appendChild(av);
      var t = el('div', null, '<b>' + esc(s.name) + '</b>' + (s.id === mySeat ? ' (вы)' : '') + (s.type === 'bot' ? ' 🤖' : '') + ' <small>' + Z.CHARS[s.char].name + ' ' + st + '</small><br>' + hearts + bk);
      row.appendChild(t); box.appendChild(row);
    });
    var car = el('div', null, '🚗 Машина: ключ ' + (G.car.key ? '✅' : '❌') + ' · канистра ' + (G.car.canister ? '✅' : '❌'));
    car.style.cssText = 'font-size:13px;margin-top:4px';
    box.appendChild(car);
  }
  var ITEMIMG = { boards: 'boards', medkit: 'medkit', grenade: 'grenade', key: 'key', canister: 'canister', knife: 'knife', crossbow: 'crossbow', axe: 'axe', pistol: 'pistol', smg: 'smg', shotgun: 'shotgun', launcher: 'launcher' };
  function renderInv(me) {
    var box = $('inv'); box.innerHTML = '';
    if (me.role !== 'survivor') { box.innerHTML = '<div class="perk">Вы играете за монстров. Двигайте открытые карточки монстров и нападайте на живых.</div>'; return; }
    box.appendChild(el('div', 'perk', '<b>' + Z.CHARS[me.char].name + '</b>: ' + Z.CHARS[me.char].perk));
    var any = false;
    if (me.char === 'sasha') { add('knife', '∞'); any = true; }
    if (me.char === 'nadya') { add('pistol', '∞'); any = true; }
    function add(k, n) { var d = el('div', 'it'); d.style.backgroundImage = 'url(img/' + ITEMIMG[k] + '.jpg)'; d.title = Z.NAMES[k]; d.appendChild(el('i', null, n)); box.appendChild(d); }
    Z.ITEM_KEYS.forEach(function (k) { if (me.inv[k] > 0) { add(k, me.inv[k]); any = true; } });
    if (!any) box.appendChild(el('div', 'perk', 'Рюкзак пуст.'));
  }
  window.__zvd = { get S() { return S; }, get G() { return G; }, act: act, report: function () { return buildReport(); } };
})();
