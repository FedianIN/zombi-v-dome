/* Декор поля: полы, мебель, двор, машины. Чисто визуальный слой (SVG, единицы = клетки). */
(function () {
  'use strict';
  var Z = window.ZVD;
  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

  function R(x, y, w, h, f, rx, extra) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (rx || 0) + '" fill="' + f + '" ' + (extra || 'stroke="#0007" stroke-width=".02"') + '/>'; }
  function C(x, y, r, f, extra) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '" ' + (extra || 'stroke="#0006" stroke-width=".02"') + '/>'; }
  function E(x, y, rx, ry, f, extra) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + f + '" ' + (extra || 'stroke="#0006" stroke-width=".02"') + '/>'; }
  function L(x1, y1, x2, y2, col, w, extra) { return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + col + '" stroke-width="' + w + '" ' + (extra || '') + '/>'; }
  function P(pts, f, extra) { return '<polygon points="' + pts + '" fill="' + f + '" ' + (extra || 'stroke="#0006" stroke-width=".02"') + '/>'; }
  function G(inner, tr) { return '<g' + (tr ? ' transform="' + tr + '"' : '') + '>' + inner + '</g>'; }

  var DEFS =
    '<defs>' +
    '<pattern id="pTile" width=".5" height=".5" patternUnits="userSpaceOnUse"><rect width=".5" height=".5" fill="#4a4137"/><rect width=".25" height=".25" fill="#5a5044"/><rect x=".25" y=".25" width=".25" height=".25" fill="#5a5044"/></pattern>' +
    '<pattern id="pBath" width=".4" height=".4" patternUnits="userSpaceOnUse"><rect width=".4" height=".4" fill="#2f4a50"/><path d="M0 0H.4V.4H0Z" fill="none" stroke="#1d3237" stroke-width=".02"/></pattern>' +
    '<pattern id="pWood" width="1" height=".25" patternUnits="userSpaceOnUse"><rect width="1" height=".25" fill="#4a3526"/><line x1="0" y1=".25" x2="1" y2=".25" stroke="#2a1b10" stroke-width=".025"/><line x1=".45" y1="0" x2=".45" y2=".25" stroke="#2a1b10" stroke-width=".02"/></pattern>' +
    '<pattern id="pWoodD" width="1" height=".25" patternUnits="userSpaceOnUse"><rect width="1" height=".25" fill="#3a2a20"/><line x1="0" y1=".25" x2="1" y2=".25" stroke="#1d130c" stroke-width=".025"/><line x1=".7" y1="0" x2=".7" y2=".25" stroke="#1d130c" stroke-width=".02"/></pattern>' +
    '<pattern id="pPark" width=".5" height=".5" patternUnits="userSpaceOnUse"><rect width=".5" height=".5" fill="#4c3a22"/><path d="M0 0L.5 .5M.5 0L0 .5" stroke="#2c200f" stroke-width=".02"/></pattern>' +
    '<pattern id="pCarpet" width=".2" height=".2" patternUnits="userSpaceOnUse"><rect width=".2" height=".2" fill="#2c3a28"/><circle cx=".1" cy=".1" r=".02" fill="#3a4b34"/></pattern>' +
    '<pattern id="pGrass" width="1" height="1" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="#16241a"/></pattern>' +
    '<radialGradient id="gFire"><stop offset="0" stop-color="#ffb347"/><stop offset=".6" stop-color="#d9531e"/><stop offset="1" stop-color="#7a1a0a00"/></radialGradient>' +
    '<radialGradient id="gVig" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#0000"/><stop offset="1" stop-color="#000a"/></radialGradient>' +
    '<radialGradient id="gLamp"><stop offset="0" stop-color="#ffe9a055"/><stop offset="1" stop-color="#ffe9a000"/></radialGradient>' +
    '</defs>';

  function floors() {
    var s = '';
    var fill = { '.': 'url(#pGrass)', K: 'url(#pTile)', B: 'url(#pWood)', T: 'url(#pBath)', C: 'url(#pWoodD)', L: 'url(#pWood)', H: 'url(#pWoodD)', S: 'url(#pCarpet)' };
    for (var r = 0; r < 12; r++) for (var c = 0; c < 12; c++) {
      var ch = Z.ROOMS[r][c];
      s += '<rect x="' + c + '" y="' + r + '" width="1.01" height="1.01" fill="' + fill[ch] + '"/>';
    }
    return s;
  }

  function yardDetail() {
    var s = '';
    // трава: пучки
    for (var i = 0; i < 700; i++) {
      var x = rnd() * 12, y = rnd() * 12, cc = Math.floor(x), rr = Math.floor(y);
      if (Z.ROOMS[rr][cc] !== '.') continue;
      var h = .08 + rnd() * .1;
      s += L(x, y, x + (rnd() - .5) * .08, y - h, rnd() > .5 ? '#2c4a2a' : '#223a22', .025);
    }
    // тропинки (гравий)
    s += '<polyline points="1.5,10.5 7.5,10.5 7.5,9.9" fill="none" stroke="#5b4a33" stroke-width=".55" stroke-linecap="round" stroke-linejoin="round"/>';
    s += '<polyline points="1.5,10.5 7.5,10.5 7.5,9.9" fill="none" stroke="#7a6548" stroke-width=".5" stroke-dasharray=".05 .22" stroke-linecap="round" stroke-linejoin="round"/>';
    s += '<polyline points="4.5,2 4.5,1.2 10.2,1.2" fill="none" stroke="#5b4a33" stroke-width=".55" stroke-linecap="round" stroke-linejoin="round"/>';
    s += '<polyline points="4.5,2 4.5,1.2 10.2,1.2" fill="none" stroke="#7a6548" stroke-width=".5" stroke-dasharray=".05 .22" stroke-linecap="round" stroke-linejoin="round"/>';
    s += '<polyline points="9,6.5 10.4,6.5 10.4,10.2" fill="none" stroke="#5b4a33" stroke-width=".5" stroke-linecap="round" stroke-linejoin="round"/>';
    // пятна крови на тропинках
    [[3.3, 10.5], [5.6, 10.45], [7.45, 10.1], [6.5, 1.2], [8.5, 1.25]].forEach(function (p) { s += E(p[0], p[1], .22, .12, '#6a0f0f88', 'stroke="none"'); });
    return s;
  }

  function tree(x, y, r, dead) {
    if (dead) return L(x, y + .3, x, y - .25, '#2a2018', .1) + L(x, y - .1, x - .3, y - .35, '#2a2018', .05) + L(x, y - .02, x + .3, y - .3, '#2a2018', .05) + L(x - .15, y - .2, x - .32, y - .1, '#2a2018', .035);
    return E(x + .08, y + r * .55, r * .95, r * .45, '#0008', 'stroke="none"') + C(x, y, r, '#17331a') + C(x - r * .3, y - r * .25, r * .55, '#1f4223', 'stroke="none"') + C(x + r * .35, y + r * .15, r * .4, '#12281a', 'stroke="none"');
  }
  function bush(x, y, r) { return C(x, y, r, '#1c3a20') + C(x - r * .5, y + r * .2, r * .6, '#244a28', 'stroke="none"') + C(x + r * .5, y + r * .15, r * .55, '#163019', 'stroke="none"'); }

  function yard() {
    var s = yardDetail();
    // деревья и кусты
    [[.55, .55, .5], [1.9, .45, .38], [.4, 3.3, .45], [1.5, 2.2, .33], [.7, 5.1, .4], [11.4, 3.2, .45], [10.6, 4.2, .35], [11.3, 7.5, .42], [5.4, 11.4, .4], [3.3, 11.45, .35], [9.4, 11.2, .0]].forEach(function (t) { if (t[2]) s += tree(t[0], t[1], t[2]); });
    s += tree(1.2, 8.6, .4, true) + tree(8.9, .5, .4, true);
    // кусты вдоль дома
    [[3.3, 10.25], [4.1, 10.28], [5.0, 10.25], [5.8, 10.28], [2.7, 4.5], [2.72, 7.0], [2.72, 8.3], [6.6, 1.72], [7.5, 1.76], [8.5, 1.72], [3.5, 1.75], [9.3, 4.9], [9.3, 8.9], [9.28, 5.4]].forEach(function (b) { s += bush(b[0], b[1], .22); });
    // песочница
    s += R(9.1, 10.1, 1.8, 1.7, '#6b4f2a', .06) + R(9.2, 10.2, 1.6, 1.5, '#c9b27a', .04, 'stroke="#8a7440" stroke-width=".02"') + E(9.8, 10.9, .3, .2, '#b19a63', 'stroke="none"') + R(10.2, 11.2, .22, .2, '#d44', .03) + L(10.3, 11.2, 10.3, 11.05, '#222', .02);
    s += '<path d="M9.4 11.4 q.15 -.3 .3 0z" fill="#3a76c4" stroke="#0006" stroke-width=".02"/>';
    // мусорные баки
    s += R(9.25, 8.3, .42, .55, '#2f3a30', .05) + R(9.22, 8.25, .48, .1, '#47564a', .03) + R(9.8, 8.3, .42, .55, '#3a3a2f', .05) + R(9.77, 8.25, .48, .1, '#56564a', .03) + L(9.3, 8.5, 9.62, 8.5, '#0006', .02) + L(9.85, 8.5, 10.17, 8.5, '#0006', .02);
    // будка и миска
    s += P('.15,9.2 .7,8.8 1.25,9.2', '#6a3a22') + R(.2, 9.2, 1.0, .65, '#8a5a36', 0) + R(.5, 9.45, .4, .4, '#150e08', .18) + E(.95, 9.95, .13, .06, '#aaa');
    // колодец
    s += C(1.25, 6.9, .3, '#555', 'stroke="#222" stroke-width=".04"') + C(1.25, 6.9, .2, '#0a1a1c', 'stroke="none"');
    // могилы
    [[.55, 6.2], [1.05, 5.75], [.35, 7.0]].forEach(function (p, k) { s += R(p[0], p[1], .22, .3, '#7b7f78', .08) + (k % 2 ? L(p[0] + .11, p[1] + .08, p[0] + .11, p[1] + .22, '#444', .025) : L(p[0] + .05, p[1] + .13, p[0] + .17, p[1] + .13, '#444', .025)); });
    // мангал и скамейка
    s += C(10.65, 2.1, .22, '#222') + C(10.65, 2.1, .14, '#e04a1a', 'stroke="none"') + R(10.2, 5.15, .8, .25, '#5a3b22', .03) + L(10.3, 5.4, 10.3, 5.55, '#222', .04) + L(10.9, 5.4, 10.9, 5.55, '#222', .04);
    // качели
    s += L(10.3, 3.6, 10.3, 3.9, '#444', .04) + L(10.9, 3.6, 10.9, 3.9, '#444', .04) + R(10.28, 3.85, .65, .08, '#7a5a30', .02);
    // бочка, ящики
    s += C(2.45, 9.75, .17, '#4a3520') + R(2.15, 10.15, .3, .3, '#6a4a28', .02);
    // сломанный забор у старта
    for (var f = 0; f < 5; f++) s += R(2.35 + f * .13, 11.1, .08, .55, '#5b4630', .02);
    return s;
  }

  function cars() {
    var s = '';
    // красная машина (финиш), клетки x10..12, y0..2
    s += R(10.08, 0.12, 1.82, 1.76, '#1b1b1b55', .1, 'stroke="none"') +
      R(10.18, .3, 1.62, 1.42, '#b3201a', .22) + R(10.28, .5, 1.42, .5, '#2a3238', .12) + R(10.28, 1.1, 1.42, .35, '#8f1813', .1, 'stroke="none"') +
      R(10.06, .36, .14, .3, '#111', .04) + R(10.06, 1.3, .14, .3, '#111', .04) + R(11.8, .36, .14, .3, '#111', .04) + R(11.8, 1.3, .14, .3, '#111', .04) +
      C(10.35, .24, .07, '#ffe27a', 'stroke="none"') + C(11.65, .24, .07, '#ffe27a', 'stroke="none"') + R(10.5, .55, 1.0, .3, '#789', .08, 'stroke="none" opacity=".35"');
    // жёлтая сломанная (старт), x0..2, y10..12
    s += R(.08, 10.12, 1.82, 1.76, '#1b1b1b55', .1, 'stroke="none"') +
      R(.18, 10.3, 1.62, 1.42, '#d4a60c', .22) + R(.28, 10.9, 1.42, .45, '#2a2f33', .12) + R(.28, 10.4, 1.42, .45, '#b58a0a', .1, 'stroke="none"') +
      P('.3,10.45 1.7,10.45 1.62,10.12 .38,10.12', '#9b7608') + R(.06, 10.36, .14, .3, '#111', .04) + R(.06, 11.3, .14, .3, '#111', .04) + R(1.8, 10.36, .14, .3, '#111', .04) + E(1.88, 11.5, .14, .06, '#111') +
      C(.55, 10.2, .12, '#8886', 'stroke="none"') + C(.8, 10.05, .16, '#7776', 'stroke="none"') + C(.62, 9.88, .2, '#6666', 'stroke="none"');
    return s;
  }

  function indoor() {
    var s = '';
    // ---- кухня (x3..6, y2..5)
    s += R(3.05, 2.05, 2.9, .42, '#6a5a48', .02) + R(3.05, 2.05, 2.9, .1, '#8a7a66', 0, 'stroke="none"') +
      R(3.9, 2.1, .62, .34, '#222', .03) + C(4.03, 2.2, .07, '#555') + C(4.4, 2.2, .07, '#555') + C(4.03, 2.34, .06, '#555') + C(4.4, 2.34, .06, '#555') +
      R(5.05, 2.12, .5, .3, '#b9c4c4', .04) + R(5.1, 2.16, .4, .22, '#6a8087', .03, 'stroke="none"') +
      R(3.08, 2.55, .48, .62, '#cfd5d2', .05) + L(3.08, 2.86, 3.56, 2.86, '#0006', .02) + R(3.5, 2.65, .03, .15, '#777', 0, 'stroke="none"') +
      R(3.9, 3.35, 1.1, .6, '#7a5a38', .04) + C(3.8, 3.65, .13, '#5a3f26') + C(5.1, 3.65, .13, '#5a3f26') + C(4.45, 3.25, .13, '#5a3f26') + C(4.45, 4.05, .13, '#5a3f26') +
      C(4.45, 3.65, .09, '#d8d0c0') + R(5.55, 3.3, .3, .5, '#44444a', .04) + R(5.6, 4.1, .25, .3, '#3a2a1a', .03) + E(3.4, 4.7, .17, .17, '#3a2a1a');
    // ---- спальня (x6..9, y2..4)
    s += R(6.25, 2.15, 1.15, 1.6, '#3a2f45', .05) + R(6.3, 2.2, 1.05, .35, '#d8d2c8', .06) + R(6.3, 2.58, 1.05, 1.12, '#6a2a2a', .04) + L(6.3, 3.05, 7.35, 3.05, '#4a1a1a', .03) + L(6.3, 3.3, 7.35, 3.3, '#4a1a1a', .02) +
      R(7.5, 2.15, .28, .3, '#5a3f26', .03) + C(7.64, 2.3, .09, '#ffe9a0', 'stroke="none"') + C(7.64, 2.3, .4, 'url(#gLamp)', 'stroke="none"') +
      R(8.45, 2.1, .45, 1.0, '#5a3b22', .03) + L(8.675, 2.1, 8.675, 3.1, '#2a1a0c', .02) + R(8.5, 2.55, .04, .1, '#caa', 0, 'stroke="none"') + R(8.8, 2.55, .04, .1, '#caa', 0, 'stroke="none"') +
      E(7.65, 3.4, .45, .22, '#4a3566', 'stroke="#2a1c3c" stroke-width=".02"') + R(7.55, 3.62, .5, .3, '#3a2a1a', .03);
    // ---- ванная (x6..8, y4..5)
    s += R(6.08, 4.12, .95, .76, '#e4e8e6', .22) + R(6.14, 4.18, .83, .64, '#7bb0c4', .18, 'stroke="none"') + C(6.27, 4.5, .04, '#999') +
      R(7.2, 4.16, .22, .3, '#e4e8e6', .08) + E(7.31, 4.66, .11, .13, '#e4e8e6') + R(7.5, 4.12, .22, .26, '#dde', .05) + C(7.61, 4.25, .07, '#7bb0c4', 'stroke="none"') + R(7.55, 4.65, .3, .2, '#b8d', .03, 'stroke="none" opacity=".5"');
    // ---- кладовка (x8..9, y4..5)
    s += R(8.06, 4.06, .88, .17, '#5a3b22', .02) + R(8.06, 4.77, .88, .17, '#5a3b22', .02) + C(8.2, 4.14, .05, '#a33') + C(8.38, 4.14, .05, '#3a3') + C(8.6, 4.14, .05, '#aa3') + C(8.8, 4.14, .05, '#a33') + R(8.2, 4.3, .3, .3, '#6a4a28', .02) + R(8.55, 4.4, .25, .25, '#5a3b22', .02);
    // ---- гостиная (L: x3..9, y5..7 + x3..6, y7..8)
    s += R(4.0, 5.3, 3.1, 1.5, '#5a1a1c', .15, 'stroke="#3a0e10" stroke-width=".03"') + R(4.12, 5.42, 2.86, 1.26, 'none', .1, 'stroke="#c9a05a" stroke-width=".03"') +
      R(4.3, 6.5, 1.9, .5, '#2f4a5a', .1) + R(4.34, 6.54, 1.82, .16, '#3c5c70', .06, 'stroke="none"') + R(3.3, 6.0, .5, .55, '#2f4a5a', .1) +
      R(4.9, 5.75, .7, .38, '#4a321c', .05) + C(5.2, 5.94, .08, '#b9a') +
      R(5.45, 5.05, .95, .3, '#111', .04) + R(5.5, 5.08, .85, .22, '#1c2530', .02, 'stroke="none"') + R(6.9, 5.08, .22, .5, '#4a3520', .03) + R(3.05, 5.05, .3, .3, '#222', .02) +
      R(7.55, 5.1, .35, .6, '#2a3a2a', .08) + R(7.55, 6.3, .62, .6, '#6a2a22', .15) + R(7.62, 6.38, .48, .44, '#7a342c', .1, 'stroke="none"') + C(8.5, 5.25, .17, '#244a28') + R(8.4, 5.4, .2, .2, '#7a3b22', .03) +
      R(3.1, 7.15, .95, .55, '#1a1a1a', .05) + R(3.1, 7.15, .95, .14, '#e8e0d0', .02, 'stroke="none"') + R(3.5, 7.5, .3, .2, '#222', .03) + C(4.9, 7.4, .17, '#244a28') + R(4.8, 7.52, .2, .2, '#7a3b22', .03);
    // камин: огонь
    s += R(5.55, 5.08, .75, .22, '#0b0b0b', .03) + E(5.92, 5.2, .22, .12, 'url(#gFire)', 'stroke="none"');
    // ---- прихожая (x6..9, y7..10)
    s += R(6.55, 7.35, .9, 1.45, '#5a2a22', .08, 'stroke="#c9a05a" stroke-width=".02"') + R(6.65, 7.45, .7, 1.25, 'none', .05, 'stroke="#b8905a" stroke-width=".02" stroke-dasharray=".05 .04"') +
      R(8.72, 7.15, .2, .85, '#3a2a1a', .03) + C(8.82, 7.28, .06, '#aaa') + C(8.82, 7.55, .06, '#aaa') + C(8.82, 7.82, .06, '#aaa') +
      R(6.08, 9.5, .95, .4, '#4a3520', .03) + R(6.12, 9.45, .2, .08, '#222', .02) + R(6.7, 9.45, .2, .08, '#333', .02) +
      R(7.1, 9.45, .85, .4, '#3a3a2a', .05, 'stroke="#222" stroke-width=".02"') + L(7.2, 9.6, 7.85, 9.6, '#555', .02, 'stroke-dasharray=".05 .04"') +
      R(8.45, 9.25, .4, .55, '#2c2c34', .03) + R(8.5, 9.3, .3, .35, '#6a8b99', .02, 'stroke="none" opacity=".6"') + R(8.1, 7.15, .25, .25, '#5a3b22', .03);
    // ---- кабинет (x3..6, y8..10)
    s += R(3.1, 8.2, .38, .38, '#4a3520', .05) + R(4.15, 8.3, 1.4, .55, '#3b2a1c', .03) + R(4.3, 8.35, .35, .28, '#bfae80', .01, 'stroke="none"') + R(5.0, 8.38, .3, .2, '#222', .02) + C(4.85, 8.98, .17, '#222') + C(5.35, 8.4, .06, '#ffe9a0', 'stroke="none"') + C(5.35, 8.4, .35, 'url(#gLamp)', 'stroke="none"') +
      R(3.08, 9.58, 2.82, .32, '#4a2f1a', .02);
    var bc = ['#a33', '#37a', '#3a5', '#da3', '#738', '#a63', '#389', '#c55', '#555'];
    for (var b = 0; b < 17; b++) s += R(3.14 + b * .165, 9.62, .12, .24, bc[b % bc.length], 0, 'stroke="#0005" stroke-width=".01"');
    s += C(3.3, 9.1, .17, '#2a6a8a') + L(3.3, 9.27, 3.3, 9.38, '#444', .03) + R(3.1, 8.65, .4, .4, '#4a3520', .05);
    return s;
  }

  function curtains() {
    var s = '';
    Z.OPENINGS.forEach(function (o) {
      if (o[4] !== 'w') return;
      var r1 = o[0], c1 = o[1], r2 = o[2], c2 = o[3];
      var inside = Z.ROOMS[r1][c1] !== '.' ? [r1, c1] : [r2, c2];
      var out = inside[0] === r1 && inside[1] === c1 ? [r2, c2] : [r1, c1];
      var dr = inside[0] - out[0], dc = inside[1] - out[1];
      var x = inside[1], y = inside[0];
      if (dc !== 0) { var ex = dc > 0 ? x : x + 1, sx = dc > 0 ? 0 : -.14; s += R(ex + sx, y + .02, .14, .24, '#7a1a22', .02, 'stroke="none"') + R(ex + sx, y + .74, .14, .24, '#7a1a22', .02, 'stroke="none"'); }
      else { var ey = dr > 0 ? y : y + 1, sy = dr > 0 ? 0 : -.14; s += R(x + .02, ey + sy, .24, .14, '#7a1a22', .02, 'stroke="none"') + R(x + .74, ey + sy, .24, .14, '#7a1a22', .02, 'stroke="none"'); }
    });
    return s;
  }

  function atmosphere() {
    var s = '';
    // кровавые пятна в доме
    [[4.4, 4.45, .25], [6.9, 3.9, .3], [5.3, 6.2, .22], [7.6, 8.9, .28], [4.2, 7.9, .2], [3.7, 3.0, .18], [8.3, 5.8, .2]].forEach(function (p) {
      s += E(p[0], p[1], p[2], p[2] * .6, '#7a0d0d99', 'stroke="none"') + C(p[0] + p[2] * .9, p[1] - p[2] * .2, p[2] * .18, '#7a0d0d99', 'stroke="none"') + C(p[0] - p[2] * .7, p[1] + p[2] * .5, p[2] * .12, '#7a0d0d99', 'stroke="none"');
    });
    // следы лап
    for (var i = 0; i < 6; i++) s += E(4.6 + i * .35, 4.3 + (i % 2) * .08, .035, .05, '#6a0f0f88', 'stroke="none"');
    // паутина по углам комнат
    function web(x, y, dx, dy) { var t = ''; for (var k = 1; k <= 3; k++) t += '<path d="M' + x + ' ' + (y + dy * k * .12) + ' Q' + (x + dx * k * .05) + ' ' + (y + dy * k * .05) + ' ' + (x + dx * k * .12) + ' ' + y + '" fill="none" stroke="#ddd8" stroke-width=".012"/>'; return t + L(x, y, x + dx * .38, y + dy * .38, '#ddd8', .012); }
    [[3.04, 2.04, 1, 1], [8.96, 2.04, -1, 1], [3.04, 9.96, 1, -1], [8.96, 9.96, -1, -1], [6.04, 7.04, 1, 1], [8.96, 5.04, -1, 1]].forEach(function (w) { s += web(w[0], w[1], w[2], w[3]); });
    // трещины
    s += '<path d="M3.5 7.0 l.2 .15 l-.1 .15 l.25 .1" fill="none" stroke="#0008" stroke-width=".02"/><path d="M8.0 8.6 l.15 .12 l-.12 .13" fill="none" stroke="#0008" stroke-width=".02"/>';
    return s;
  }

  window.ZVD_DECOR = function () {
    seed = 7;
    var svg = DEFS + floors() + yard() + cars() + indoor() + curtains() + atmosphere() +
      '<rect width="12" height="12" fill="url(#gVig)"/>';
    return svg;
  };
})();
