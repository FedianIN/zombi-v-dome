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
    return { hpBonus: lobby.hpBonus || 0, seats: lobby.seats.map(function (s) { return { type: s.type, name: s.name, char: s.char, taken: !!s.connId }; }) };
  }
  function bcast(m) { Object.keys(conns).forEach(function (k) { try { conns[k].send(m); } catch (e) { } }); }
  function lobbyChanged() { renderLobby(); bcast({ t: 'lobby', lobby: lobbyPublic() }); }

  var PORTRAIT = { sasha: 'sasha', nastya: 'nastya', nadya: 'nadya', max: 'max', boris: 'boris' };
  function renderLobby() {
    var box = $('seats'); box.innerHTML = '';
    var L = lobby, host = mode === 'host';
    // стартовые жизни
    var ob = $('lobby-opts'); ob.innerHTML = '';
    var hb = L.hpBonus || 0;
    var ol = el('div', 'opt-l', '❤ Жизней в начале игры:'); ob.appendChild(ol);
    [[0, 'Как в правилах'], [1, '+1 (легче)'], [2, '+2 (легко)'], [-1, '−1 (жёстко)']].forEach(function (o) {
      var b = el('button', 'opt' + (hb === o[0] ? ' on' : ''), o[1]); b.disabled = !host && hb !== o[0];
      b.onclick = function () { if (!host) return; lobby.hpBonus = o[0]; lobbyChanged(); };
      ob.appendChild(b);
    });
    L.seats.forEach(function (s, i) {
      var card = el('div', 'seat' + (s.type === 'empty' ? ' empty' : '')); card.style.setProperty('--c', COLORS[i]);
      var mine = host ? i === 0 : i === mySeat;
      var head = el('div', 'seat-head');
      head.appendChild(el('span', 'seat-n', 'Место ' + (i + 1)));
      if (host && i > 0) {
        var typeSel = el('select');
        [['human', '👤 Человек (онлайн)'], ['bot', '🤖 Компьютер'], ['empty', '— Пусто']].forEach(function (o) {
          var op = el('option', null, o[1]); op.value = o[0]; if (s.type === o[0]) op.selected = true; typeSel.appendChild(op);
        });
        if (!online) typeSel.querySelector('option[value=human]').remove();
        typeSel.onchange = function () {
          if (s.connId && s.connId !== 'host' && typeSel.value !== 'human') { try { conns[s.connId].close(); } catch (e) { } s.connId = null; }
          s.type = typeSel.value; if (s.type === 'bot') s.name = BOT_NAMES[i - 1]; lobbyChanged();
        };
        head.appendChild(typeSel);
      } else head.appendChild(el('span', 'seat-t', i === 0 && host ? '👑 Хозяин' : s.type === 'bot' ? '🤖 Компьютер' : '👤 Игрок'));
      card.appendChild(head);
      if (s.type === 'empty') { card.appendChild(el('div', 'seat-empty', 'Место свободно')); box.appendChild(card); return; }
      // имя
      var nm = el('div', 'seat-name');
      if (s.type === 'human' && mine) {
        var inp = el('input'); inp.value = s.name; inp.maxLength = 14; inp.placeholder = 'Ваше имя';
        inp.oninput = function () { if (host) { s.name = inp.value || 'Игрок'; sessionStorage.setItem('zvd-name', s.name); bcast({ t: 'lobby', lobby: lobbyPublic() }); } else hostConn.send({ t: 'name', name: inp.value || 'Игрок' }); };
        nm.appendChild(inp);
      } else nm.innerHTML = '<b>' + esc(s.name) + '</b>' + (s.type === 'human' && !(host ? s.connId : s.taken) ? ' <span class="muted">— ждём игрока…</span>' : '');
      card.appendChild(nm);
      // большой портрет выбранного героя
      var ch = Z.CHARS[s.char];
      var big = el('div', 'seat-big');
      var pic = el('div', 'pic'); pic.style.backgroundImage = 'url(img/' + s.char + '.jpg)'; big.appendChild(pic);
      var inf = el('div', 'inf');
      inf.innerHTML = '<div class="cn">' + ch.name + '</div><div class="ch">' + '♥'.repeat(Math.max(1, ch.hp + hb)) + '</div><div class="cp">' + ch.perk + '</div>';
      big.appendChild(inf); card.appendChild(big);
      // выбор героя
      var canEdit = host ? (s.type === 'bot' || mine) : mine;
      var strip = el('div', 'picker' + (canEdit ? '' : ' lock'));
      Z.CHAR_IDS.forEach(function (c) {
        var owner = null; L.seats.forEach(function (o, j) { if (j !== i && o.type !== 'empty' && o.char === c) owner = o; });
        var th = el('button', 'thumb' + (s.char === c ? ' sel' : '') + (owner ? ' taken' : ''));
        th.style.backgroundImage = 'url(img/' + c + '.jpg)'; th.title = Z.CHARS[c].name + ' — ' + Z.CHARS[c].perk;
        th.appendChild(el('span', null, Z.CHARS[c].name));
        th.disabled = !canEdit || !!owner;
        th.onclick = function () { if (host) { s.char = c; lobbyChanged(); } else hostConn.send({ t: 'char', char: c }); };
        strip.appendChild(th);
      });
      card.appendChild(strip);
      box.appendChild(card);
    });
    $('b-start').disabled = !host;
    $('b-start').textContent = host ? '▶ Начать игру' : 'Ждём, когда хозяин начнёт…';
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
    S = Z.newGame(cfg, { hpBonus: lobby.hpBonus || 0 });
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
    if (seat.type !== 'bot' || evOpen) return;
    botTimer = setTimeout(function () {
      if (!S || S.phase === 'over') return;
      var a = Z.botAct(S);
      dbg('bot', { seat: S.actor, phase: S.phase, a: a });
      if (!a) return;
      var r = Z.applyAction(S, S.actor, a);
      if (!r.ok) { dbg('bot.rejected', { err: r.err, a: a }); console.warn('bot error', r.err, a); a = { t: 'endTurn' }; Z.applyAction(S, S.actor, a); }
      afterChange();
    }, 700);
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

  var ICON = { sword: '⚔ Шпаги', aim: '🎯 Прицел', teeth: '🦷 Зубы — укус!', run: '🏃 Бегущий — побег' };
  var CSECT = ['sword', 'sword', 'sword', 'aim', 'aim', 'aim', 'teeth', 'teeth', 'teeth', 'teeth', 'run', 'run'];
  var CEMO = { sword: '⚔', aim: '🎯', teeth: '🦷', run: '🏃' };
  var CCOL = { sword: '#4d5f7a', aim: '#b9772a', teeth: '#a8261e', run: '#2d7a3a' };
  var NCOL = ['#6b5a34', '#4a4128', '#6b5a34', '#4a4128', '#5a4c2e'];
  function legend(kind) {
    if (kind === 'num') return '<div class="lg"><b>Число</b> — на сколько клеток идти</div>';
    return ['sword|Шпаги|убить, если есть холодное оружие', 'aim|Прицел|убить, если есть огнестрел', 'teeth|Зубы|вас кусают: −1 жизнь', 'run|Бегущий|побег: уходите и крутите ещё раз'].map(function (x) { var q = x.split('|'); return '<div class="lg"><i style="background:' + CCOL[q[0]] + '">' + CEMO[q[0]] + '</i><span><b>' + q[1] + '</b> — ' + q[2] + '</span></div>'; }).join('');
  }
  // колесо вертушки: SVG, поворачивается так, чтобы под стрелкой оказался сектор с результатом
  function buildWheel(kind, size) {
    var secs = kind === 'num' ? ['1', '2', '3', '4', '5'] : CSECT, n = secs.length, A = 360 / n;
    function pt(deg, r) { var q = deg * Math.PI / 180; return (r * Math.sin(q)).toFixed(2) + ' ' + (-r * Math.cos(q)).toFixed(2); }
    var svg = '<svg viewBox="-104 -104 208 208">';
    secs.forEach(function (s, i) {
      var a0 = i * A, a1 = (i + 1) * A, c = kind === 'num' ? NCOL[i] : CCOL[s];
      svg += '<path d="M0 0 L' + pt(a0, 100) + ' A100 100 0 0 1 ' + pt(a1, 100) + ' Z" fill="' + c + '" stroke="#111" stroke-width="2"/>';
      svg += '<text transform="rotate(' + (a0 + A / 2) + ') translate(0,-' + (kind === 'num' ? 62 : 66) + ')" text-anchor="middle" dominant-baseline="central" font-size="' + (kind === 'num' ? 40 : 26) + '" fill="#fff" font-family="Creepster,serif">' + (kind === 'num' ? s : CEMO[s]) + '</text>';
    });
    svg += '<circle r="12" fill="#111" stroke="#888" stroke-width="2"/><circle r="100" fill="none" stroke="#000" stroke-width="4"/></svg>';
    var box = el('div', 'wheel2'); box.style.width = box.style.height = size + 'px';
    var sp = el('div', 'wspin', svg); box.appendChild(sp); box.appendChild(el('div', 'wptr'));
    box._rot = 0;
    box.spinTo = function (val, ms) {
      var key = kind === 'num' ? String(val) : val, idx = [];
      secs.forEach(function (s, i) { if (s === key) idx.push(i); });
      var i = idx[Math.floor(Math.random() * idx.length)] || 0;
      var center = (i + .5) * A + (Math.random() - .5) * A * .55;
      var base = -center, cur = box._rot;
      var tgt = ms ? base + 360 * Math.ceil((cur - base) / 360 + 5) : base;
      clearInterval(box._iv);
      sp.style.transition = 'none';
      if (ms) {
        var t0 = performance.now();
        box._iv = setInterval(function () {
          var k = Math.min(1, (performance.now() - t0) / ms), e = 1 - Math.pow(1 - k, 3);
          sp.style.transform = 'rotate(' + (cur + (tgt - cur) * e) + 'deg)';
          if (k >= 1) clearInterval(box._iv);
        }, 16);
      } else sp.style.transform = 'rotate(' + tgt + 'deg)';
      box._rot = tgt;
    };
    box.snap = function () { clearInterval(box._iv); sp.style.transition = 'none'; sp.style.transform = 'rotate(' + box._rot + 'deg)'; };
    return box;
  }
  var sideWheel = {};
  function setSideWheel(sp) {
    var host = $('wheelside');
    if (!sideWheel[sp.kind]) sideWheel[sp.kind] = buildWheel(sp.kind, 150);
    $('spinlegend').innerHTML = legend(sp.kind);
    host.innerHTML = ''; var w = sideWheel[sp.kind]; host.appendChild(w); w.spinTo(sp.val, 0);
    $('spinres').innerHTML = sp.kind === 'num' ? '<span class="big-n">' + sp.val + '</span>' : esc(ICON[sp.val]);
  }

  // ---------- крупные события с кнопкой «Дальше» ----------
  var evq = [], evOpen = false, evSeen = null, evStep = null, evTimer = null, evDone = true, lastSpinShown = 0;
  var EVSOUND = [
    [/Нападение!|нападает на|встречает/, 'growl'], [/кусает/, 'bite'], [/убит!|уничтожен!/, 'hit'],
    [/гранатой|гранатомёт|взрывает/, 'shot'], [/убегает/, 'run'], [/съеден/, 'death'], [/аптечку/, 'heal'],
    [/забивает/, 'hammer'], [/пробивает доски|ломает доски|взрывает доски/, 'crash'], [/находит друга/, 'friend'],
    [/находит:|подбирает/, 'pickup'], [/кладёт ключ|заправляет/, 'pickup'], [/уезжает/, 'engine'], [/Игра окончена: спасшиеся/, 'win'], [/монстры победили/, 'lose']
  ];
  function evImg(m) {
    var f = function (k) { return 'img/' + k + '.jpg'; };
    if (/гранатомёт/.test(m)) return f('launcher');
    if (/гранат/.test(m) && !/Граната/.test(m)) return f('grenade');
    var keys = Object.keys(Z.NAMES).sort(function (x, y) { return Z.NAMES[y].length - Z.NAMES[x].length; });
    for (var i = 0; i < keys.length; i++) if (m.indexOf(Z.NAMES[keys[i]]) >= 0) return f(keys[i]);
    if (/аптечк/.test(m)) return f('medkit');
    if (/доск|забивает/.test(m)) return f('boards');
    if (/ключ/.test(m)) return f('key');
    if (/заправляет/.test(m)) return f('canister');
    if (/уезжает|красной машине/.test(m)) return 'img/map/carred.webp';
    var ids = Z.CHAR_IDS;
    for (var j = 0; j < ids.length; j++) if (/друг/.test(m) && m.indexOf(Z.CHARS[ids[j]].name) >= 0) return f(ids[j]);
    for (var q = 0; q < G.seats.length; q++) if (m.indexOf(G.seats[q].name) === 0) return f(G.seats[q].char);
    return null;
  }
  function enqueueEvents() {
    var n = G.logN || 0;
    if (firstRender || evSeen === null || n < evSeen) { evSeen = n; evq = []; if (G.spin) { lastSpinShown = G.spin.id; setSideWheel(G.spin); } return; }
    if (n === evSeen) return;
    var fresh = G.log.slice(-Math.min(n - evSeen, G.log.length)); evSeen = n;
    var steps = [], sp = (G.spin && G.spin.id !== lastSpinShown) ? G.spin : null;
    if (sp) lastSpinShown = sp.id;
    var cap = '';
    if (sp && sp.kind === 'num') fresh = fresh.filter(function (m) { if (/крутит:/.test(m) && !cap) { cap = m; return false; } return true; });
    if (sp) steps.push({ spin: { kind: sp.kind, val: sp.val }, text: cap || (sp.kind === 'combat' ? 'Бой! Крутим вертушку…' : 'Вертушка'), sound: 'spin' });
    fresh.forEach(function (m) {
      var snd = null; for (var i = 0; i < EVSOUND.length; i++) if (EVSOUND[i][0].test(m)) { snd = EVSOUND[i][1]; break; }
      steps.push({ text: m, img: evImg(m), sound: snd, bad: /кусает|съеден|погиб|победили/.test(m), good: /убит!|уничтожен|находит|уезжает|побеждает|ключ|заправляет/.test(m) });
    });
    evq = evq.concat(steps);
    if (steps.length && (!evOpen || (evStep && evStep.combat))) nextEv();
  }
  function evBusy() { return evOpen; }
  function nextEv() {
    var box = $('ev');
    if (!evq.length) { if (needCombat()) { showCombat(); return; } closeEv(); return; }
    $('ev-btns').classList.add('hidden'); $('ev-next').classList.remove('hidden'); $('ev-skip').classList.remove('hidden');
    evOpen = true; evDone = true; clearTimeout(evTimer);
    var s = evStep = evq.shift();
    box.classList.remove('hidden'); $('actions').classList.add('locked');
    var wh = $('ev-wheel'), im = $('ev-img'), tx = $('ev-text'), rs = $('ev-res'), card = $('ev-card');
    card.className = 'ev-card' + (s.bad ? ' bad' : '') + (s.good ? ' good' : '');
    void card.offsetWidth; card.classList.add('pop');
    $('ev-count').textContent = evq.length ? 'ещё ' + evq.length : '';
    tx.textContent = s.text; rs.textContent = '';
    if (s.spin) {
      im.classList.add('hidden'); wh.classList.remove('hidden'); wh.innerHTML = ''; $('ev-legend').innerHTML = legend(s.spin.kind);
      var w = buildWheel(s.spin.kind, Math.min(300, Math.round($('board').offsetWidth * .5), Math.round(innerHeight * .34))); wh.appendChild(w);
      evDone = false;
      var shown = s.spin.kind === 'num' ? '<span class="big-n">' + s.spin.val + '</span>' : esc(ICON[s.spin.val]);
      w.spinTo(s.spin.val, 3600);
      A.play('spin');
      evStep.finish = function () { if (evDone) return; evDone = true; clearTimeout(evTimer); clearInterval(evStep.fl); card.classList.remove('shake'); w.snap(); rs.innerHTML = shown; rs.classList.add('show'); setSideWheel(s.spin); $('ev-next').textContent = 'Дальше ▶'; A.play('tick'); };
      rs.classList.remove('show');
      evTimer = setTimeout(evStep.finish, 3700);
      // быстрое мелькание значений, как на игровом автомате — видно, что вертушка крутится
      var pool = s.spin.kind === 'num' ? ['1', '2', '3', '4', '5'] : ['sword', 'aim', 'teeth', 'run'], lastv = -1;
      card.classList.add('shake'); rs.classList.add('show');
      evStep.fl = setInterval(function () {
        var i; do { i = Math.floor(Math.random() * pool.length); } while (i === lastv); lastv = i;
        rs.innerHTML = s.spin.kind === 'num' ? '<span class="big-n flick">' + pool[i] + '</span>' : '<span class="big-n flick">' + CEMO[pool[i]] + '</span>';
      }, 90);
      $('ev-next').textContent = 'Пропустить вращение';
    } else {
      wh.classList.add('hidden'); $('ev-legend').innerHTML = '';
      if (s.img) { im.src = s.img; im.classList.remove('hidden'); } else im.classList.add('hidden');
      if (s.sound) A.play(s.sound);
      $('ev-next').textContent = (evq.length || needCombat()) ? 'Дальше ▶' : 'Понятно ▶';
    }
  }
  // бой прямо в центре: после показа событий вертушка и действия остаются в окне
  function needCombat() { return !!(G && G.phase === 'combat' && G.actor === mySeat && G.combat && G.cells[G.combat.cell] && G.cells[G.combat.cell].mon); }
  function showCombat() {
    var mon = G.cells[G.combat.cell].mon, me = G.seats[mySeat];
    evOpen = true; evDone = true; evStep = { combat: true }; clearTimeout(evTimer);
    $('ev').classList.remove('hidden'); $('actions').classList.add('locked');
    var card = $('ev-card'); card.className = 'ev-card bad'; void card.offsetWidth; card.classList.add('pop');
    $('ev-wheel').classList.add('hidden'); $('ev-count').textContent = ''; $('ev-legend').innerHTML = legend('combat');
    var im = $('ev-img'); im.src = 'img/' + mon.type + '.jpg'; im.classList.remove('hidden');
    $('ev-text').textContent = 'Бой: ' + Z.NAMES[mon.type] + '!';
    var res = $('ev-res'); res.classList.remove('show');
    var hint = mon.type === 'boss' ? 'Убить Болотный ужас можно только гранатомётом.' : (Z.hasCold(me) || Z.hasFire(me)) ? 'У вас есть оружие: ' + [Z.hasCold(me) ? '⚔ шпаги' : '', Z.hasFire(me) ? '🎯 прицел' : ''].filter(Boolean).join(' и ') + ' убьют монстра.' : 'У вас нет оружия: спасёт только 🏃 побег или граната.';
    res.innerHTML = '<span class="hp">' + '♥'.repeat(Math.max(0, me.hp)) + '</span><div class="ev-hint">' + hint + '</div>';
    var bx = $('ev-btns'); bx.innerHTML = ''; bx.classList.remove('hidden');
    function add(txt, a, cls) { var b = el('button', cls || '', txt); b.onclick = function () { Array.prototype.forEach.call(bx.children, function (x) { x.disabled = true; }); act(a); }; bx.appendChild(b); }
    add('🎲 Крутить вертушку', { t: 'spin' }, 'big');
    if (me.inv.grenade > 0 && mon.type !== 'boss') add('💣 Применить гранату (' + me.inv.grenade + ')', { t: 'grenade' });
    if (me.inv.launcher > 0 && mon.type === 'boss') add('🚀 Выстрелить из гранатомёта', { t: 'launcher' });
    if (me.inv.medkit > 0) add('💊 Аптечка (' + me.inv.medkit + ')', { t: 'heal' });
    $('ev-next').classList.add('hidden'); $('ev-skip').classList.add('hidden');
  }
  function closeEv() {
    $('ev-btns').classList.add('hidden');
    evOpen = false; evq = []; clearTimeout(evTimer);
    $('ev').classList.add('hidden'); $('actions').classList.remove('locked');
    if (G && G.phase === 'over' && !render.shown) { render.shown = true; setTimeout(showOver, 300); }
    if (mode !== 'client') scheduleBot();
  }
  $('ev-next').onclick = function () { if (!evDone && evStep && evStep.finish) { evStep.finish(); return; } nextEv(); };
  $('ev-skip').onclick = function () { if (evStep && evStep.finish) evStep.finish(); evq = []; closeEv(); };
  document.addEventListener('keydown', function (e) { if (evOpen && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('ev-next').click(); } });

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
    // данные подсветки для 3D-поля
    var HL = { move: {}, atk: {}, mon: {}, sel: selMon };
    Object.keys(reach).forEach(function (k) { HL.move[k] = 1; });
    Object.keys(mreach).forEach(function (k) { (mreach[k].attack ? HL.atk : HL.move)[k] = 1; });
    Object.keys(mvable).forEach(function (k) { if (selMon !== +k) HL.mon[k] = 1; });
    if (window.ZVD3D) window.ZVD3D.update(G, HL);
    // доски на проходах
    document.querySelectorAll('#walls .bd').forEach(function (l) { var e = G.edges[l.getAttribute('data-bk')]; l.style.display = e && e.boarded ? '' : 'none'; });
    document.querySelectorAll('#walls .o').forEach(function (l) { var e = G.edges[l.getAttribute('data-k')]; l.style.opacity = e && e.boarded ? .35 : 1; });

    // верхняя полоса
    var tb = $('turnbar');
    if (G.phase === 'over') tb.innerHTML = G.winner === 'players' ? '<b>Победа!</b> Выжившие уехали.' : '<b>Монстры победили.</b>';
    else tb.innerHTML = 'Ходит: <b style="color:' + COLORS[G.turn] + '">' + esc(G.seats[G.turn].name) + '</b>' + (G.seats[G.turn].role === 'monster' ? ' (за монстров)' : '') + (G.actor !== G.turn ? '<br>Действует: <b style="color:' + COLORS[G.actor] + '">' + esc(actor.name) + '</b>' : '');

    enqueueEvents();
    if (evOpen && evStep && evStep.combat) { if (needCombat()) showCombat(); else closeEv(); }
    else if (!evOpen && needCombat()) showCombat();
    firstRender = false;

    playEvents(me);
    renderActions(myAct, me);
    renderPlayers();
    renderInv(me);
    var lg = $('log'); lg.innerHTML = ''; G.log.slice(-30).forEach(function (m) { lg.appendChild(el('div', null, esc(m))); }); lg.scrollTop = 1e6;
    if (G.phase === 'over' && !render.shown && !evOpen) { render.shown = true; setTimeout(showOver, 900); }
    if (G.phase !== 'over') render.shown = false;
  }


  // ---------- звуки по событиям ----------
  var lastLogN = null, lastPos = null, lastTurn = -1;
  function playEvents(me) {
    A.startAmbient();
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
    if (!G || G.actor !== mySeat || evOpen) return;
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
  // ---------------- 3D / 2D ----------------
  var is3D = localStorage.getItem('zvd-3d') !== '0', mod3d = null;
  function set3D(on) {
    is3D = on; localStorage.setItem('zvd-3d', on ? '1' : '0');
    $('board').classList.toggle('m3d', on); $('b-3d').textContent = on ? '🧊 3D' : '▦ 2D'; $('b-view').classList.toggle('hidden', !on); $('b-top').classList.toggle('hidden', !on);
    if (!on) { if (window.ZVD3D) window.ZVD3D.setActive(false); return; }
    if (window.ZVD3D) { window.ZVD3D.setActive(true); return; }
    if (mod3d) return;
    mod3d = import('./board3d.js?v=20261212g').then(function (m) { m.init($('board')); if (G) window.ZVD3D.update(G, {}); window.ZVD3D.setActive(true); if (G) render(); }).catch(function (e) { dbg('3d.error', String(e && e.message || e)); mod3d = null; toast('3D недоступно в этом браузере — включён 2D'); set3D(false); });
  }
  $('b-3d').onclick = function () { set3D(!is3D); };
  $('b-view').onclick = function () { if (window.ZVD3D) window.ZVD3D.resetView(); };
  $('b-top').onclick = function () { if (window.ZVD3D) window.ZVD3D.topView(); };
  set3D(is3D);
  window.__zvd = { cellClick: function (i) { cellClick(i); }, get S() { return S; }, get G() { return G; }, act: act, report: function () { return buildReport(); } };
})();
