/* Карта: ландшафт и комнаты — картинки ComfyUI (один стиль), собранные в SVG. Единицы = клетки поля. */
(function () {
  'use strict';
  var Z = window.ZVD;
  var ROOM_IMG = { K: 'k', B: 'b', T: 't', C: 'c', L: 'l', H: 'h', S: 's' };
  var BASE = 'img/map/';

  function img(name, ext, x, y, w, h, extra) {
    return '<image href="' + BASE + name + '.' + ext + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" preserveAspectRatio="none" ' + (extra || '') + '/>';
  }
  function L(x1, y1, x2, y2, col, w, extra) { return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + col + '" stroke-width="' + w + '" ' + (extra || '') + '/>'; }
  function E(x, y, rx, ry, f) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + f + '"/>'; }
  function C(x, y, r, f) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '"/>'; }

  var PATHS = ['2,10.5 7.5,10.5 7.5,9.9', '4.5,2 4.5,1.2 10,1.2', '9,6.5 10.4,6.5 10.4,9'];

  function defs() {
    var d = '<defs>';
    d += '<pattern id="pDirt" width="3" height="3" patternUnits="userSpaceOnUse"><image href="' + BASE + 'dirt.jpg" width="3" height="3" preserveAspectRatio="none"/></pattern>';
    d += '<filter id="fSoft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".07"/></filter>';
    d += '<filter id="fShadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx=".04" dy=".06" stdDeviation=".05" flood-color="#000" flood-opacity=".7"/></filter>';
    d += '<mask id="mPath"><g filter="url(#fSoft)">';
    PATHS.forEach(function (p) { d += '<polyline points="' + p + '" fill="none" stroke="#fff" stroke-width=".62" stroke-linecap="round" stroke-linejoin="round"/>'; });
    d += '</g></mask>';
    // клипы комнат: объединение клеток региона
    Object.keys(ROOM_IMG).forEach(function (ch) {
      var p = '';
      for (var r = 0; r < 12; r++) for (var c = 0; c < 12; c++) if (Z.ROOMS[r][c] === ch) p += '<rect x="' + c + '" y="' + r + '" width="1.005" height="1.005"/>';
      d += '<clipPath id="clip' + ch + '">' + p + '</clipPath>';
    });
    d += '<radialGradient id="gVig" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#0000"/><stop offset="1" stop-color="#000b"/></radialGradient>';
    d += '</defs>';
    return d;
  }

  function bbox(ch) {
    var x1 = 99, y1 = 99, x2 = -1, y2 = -1;
    for (var r = 0; r < 12; r++) for (var c = 0; c < 12; c++) if (Z.ROOMS[r][c] === ch) { x1 = Math.min(x1, c); y1 = Math.min(y1, r); x2 = Math.max(x2, c + 1); y2 = Math.max(y2, r + 1); }
    return [x1, y1, x2 - x1, y2 - y1];
  }

  function landscape() {
    var s = img('yard', 'jpg', 0, 0, 12, 12);
    // тропинки из текстуры грязи
    s += '<rect width="12" height="12" fill="url(#pDirt)" mask="url(#mPath)" opacity=".92"/>';
    // участки: кладбище и песочница
    s += img('grave', 'webp', 0, 5, 3, 3, 'filter="url(#fShadow)"');
    s += img('sand', 'webp', 9, 9, 3, 3, 'filter="url(#fShadow)"');
    // машины
    s += img('carred', 'webp', 9.9, -0.1, 2.2, 2.2);
    s += img('caryellow', 'webp', -0.1, 9.9, 2.2, 2.2);
    return s;
  }

  function rooms() {
    var s = '';
    Object.keys(ROOM_IMG).forEach(function (ch) {
      var b = bbox(ch);
      s += '<g clip-path="url(#clip' + ch + ')">' + img(ROOM_IMG[ch], 'jpg', b[0], b[1], b[2], b[3]) + '<rect x="' + b[0] + '" y="' + b[1] + '" width="' + b[2] + '" height="' + b[3] + '" fill="#000" opacity=".16"/></g>';
    });
    return s;
  }

  function atmosphere() {
    var s = '';
    // следы крови (в тон картинкам)
    [[4.4, 4.45, .22], [6.9, 3.9, .26], [5.3, 6.2, .2], [7.6, 8.9, .24], [4.2, 7.9, .18], [8.3, 5.8, .18]].forEach(function (p) {
      s += E(p[0], p[1], p[2], p[2] * .6, '#6a0d0d88') + C(p[0] + p[2] * .9, p[1] - p[2] * .2, p[2] * .16, '#6a0d0d88');
    });
    function web(x, y, dx, dy) { var t = ''; for (var k = 1; k <= 3; k++) t += '<path d="M' + x + ' ' + (y + dy * k * .12) + ' Q' + (x + dx * k * .05) + ' ' + (y + dy * k * .05) + ' ' + (x + dx * k * .12) + ' ' + y + '" fill="none" stroke="#ddd7" stroke-width=".012"/>'; return t + L(x, y, x + dx * .38, y + dy * .38, '#ddd7', .012); }
    [[3.04, 2.04, 1, 1], [8.96, 2.04, -1, 1], [3.04, 9.96, 1, -1], [8.96, 9.96, -1, -1], [6.04, 7.04, 1, 1], [8.96, 5.04, -1, 1]].forEach(function (w) { s += web(w[0], w[1], w[2], w[3]); });
    return s;
  }

  window.ZVD_DECOR = function () {
    return defs() + landscape() + rooms() + atmosphere() + '<rect width="12" height="12" fill="url(#gVig)"/>';
  };
})();
