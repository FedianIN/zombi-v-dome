/* Звук: всё синтезируется Web Audio (без файлов). Эмбиент + эффекты. */
(function () {
  'use strict';
  var ctx = null, master = null, sfxGain = null, ambGain = null, noiseBuf = null;
  var muted = localStorage.getItem('zvd-mute') === '1';
  var ambOn = false, moanTimer = null, heartTimer = null;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.9; sfxGain.connect(master);
    ambGain = ctx.createGain(); ambGain.gain.value = 0.35; ambGain.connect(master);
    var len = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  function t0() { return ctx.currentTime; }
  function env(g, a, d, peak, end) { var t = t0(); g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end || 0.0001, t + a + d); }
  function tone(type, f1, f2, dur, vol, delay, dest) {
    var t = t0() + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || sfxGain); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, ftype, f1, f2, delay, q, dest) {
    var t = t0() + (delay || 0), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = ftype; f.frequency.setValueAtTime(f1, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur); if (q) f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || sfxGain); s.start(t); s.stop(t + dur + 0.05);
  }

  var SFX = {
    click: function () { tone('square', 900, 500, 0.05, 0.05); },
    tick: function () { noise(0.03, 0.18, 'highpass', 3000); tone('triangle', 1400, 900, 0.03, 0.08); },
    spin: function () { var t = 0, step = 0.045; for (var i = 0; i < 16; i++) { (function (d) { noise(0.03, 0.15, 'highpass', 3200, 0, d); tone('triangle', 1300 - i * 25, 0, 0.03, 0.06, d); })(t); t += step; step *= 1.13; } },
    step: function () { noise(0.09, 0.22, 'lowpass', 500, 200); tone('sine', 90, 50, 0.1, 0.22); },
    pickup: function () { tone('sine', 660, 0, 0.18, 0.18); tone('sine', 880, 0, 0.22, 0.18, 0.1); tone('sine', 1320, 0, 0.3, 0.12, 0.2); },
    growl: function () {
      var t = t0(), o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.9); o2.frequency.setValueAtTime(47, t); o2.frequency.exponentialRampToValueAtTime(30, t + 0.9);
      f.type = 'lowpass'; f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(180, t + 0.9); f.Q.value = 6;
      lfo.frequency.value = 26; lg.gain.value = 0.25; lfo.connect(lg); lg.connect(g.gain);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      o.connect(f); o2.connect(f); f.connect(g); g.connect(sfxGain); [o, o2, lfo].forEach(function (x) { x.start(t); x.stop(t + 1.1); });
      noise(0.8, 0.12, 'bandpass', 700, 300, 0, 3);
    },
    bite: function () { tone('sine', 120, 40, 0.25, 0.7); noise(0.18, 0.5, 'bandpass', 1800, 600, 0, 2); tone('sawtooth', 300, 90, 0.2, 0.18, 0.03); },
    hit: function () { noise(0.14, 0.7, 'bandpass', 2500, 500, 0, 1.5); tone('triangle', 260, 70, 0.2, 0.4); },
    shot: function () { noise(0.35, 0.9, 'lowpass', 6000, 300); tone('sine', 150, 35, 0.3, 0.6); },
    run: function () { noise(0.5, 0.35, 'bandpass', 400, 2400, 0, 1.2); for (var i = 0; i < 4; i++) tone('sine', 80, 55, 0.08, 0.2, i * 0.11); },
    heal: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone('sine', f, 0, 0.35, 0.14, i * 0.09); }); },
    hammer: function () { for (var i = 0; i < 3; i++) { noise(0.07, 0.6, 'bandpass', 1400, 600, i * 0.17, 2); tone('sine', 180, 80, 0.08, 0.5, i * 0.17); } },
    crash: function () { noise(0.5, 0.8, 'bandpass', 1500, 200, 0, 0.8); tone('sine', 110, 40, 0.4, 0.6); },
    death: function () { tone('sawtooth', 200, 40, 1.6, 0.3); tone('sawtooth', 207, 42, 1.6, 0.25); noise(1.4, 0.2, 'lowpass', 900, 100); tone('sine', 60, 30, 1.2, 0.5, 0.1); },
    friend: function () { [392, 494, 587].forEach(function (f, i) { tone('triangle', f, 0, 0.5, 0.16, i * 0.12); }); },
    door: function () { tone('sawtooth', 140, 190, 0.5, 0.1); noise(0.5, 0.1, 'bandpass', 300, 600, 0, 8); },
    engine: function () { tone('sawtooth', 50, 130, 1.6, 0.3); tone('square', 25, 65, 1.6, 0.25); noise(1.6, 0.15, 'lowpass', 400, 900); tone('sawtooth', 130, 70, 0.5, 0.2, 1.6); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone('triangle', f, 0, 0.9, 0.2, i * 0.16); tone('sine', f / 2, 0, 0.9, 0.12, i * 0.16); }); },
    lose: function () { [440, 415, 392, 349, 262].forEach(function (f, i) { tone('sawtooth', f, f * 0.97, 0.9, 0.15, i * 0.35); }); noise(2.2, 0.12, 'lowpass', 700, 90); },
    turn: function () { tone('sine', 520, 0, 0.12, 0.1); tone('sine', 700, 0, 0.18, 0.1, 0.1); }
  };

  function play(name) {
    if (muted || !init() || !SFX[name]) return;
    try { SFX[name](); } catch (e) { }
  }

  // ---- эмбиент ----
  function startAmbient() {
    if (ambOn || !init()) return; ambOn = true;
    var t = t0();
    // гул
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = 'sawtooth'; o1.frequency.value = 55; o2.frequency.value = 55.7;
    lp.type = 'lowpass'; lp.frequency.value = 190; lp.Q.value = 3;
    lfo.frequency.value = 0.08; lg.gain.value = 70; lfo.connect(lg); lg.connect(lp.frequency);
    g.gain.value = 0.14; o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(ambGain);
    [o1, o2, lfo].forEach(function (x) { x.start(t); });
    // ветер
    var s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), wg = ctx.createGain(), wl = ctx.createOscillator(), wlg = ctx.createGain(), wl2 = ctx.createOscillator(), wl2g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 1.2;
    wg.gain.value = 0.13; wl.frequency.value = 0.11; wlg.gain.value = 0.08; wl.connect(wlg); wlg.connect(wg.gain);
    wl2.frequency.value = 0.07; wl2g.gain.value = 220; wl2.connect(wl2g); wl2g.connect(bp.frequency);
    s.connect(bp); bp.connect(wg); wg.connect(ambGain); s.start(t); wl.start(t); wl2.start(t);
    // далёкие стоны и скрипы
    (function moan() {
      moanTimer = setTimeout(function () {
        if (ctx && !muted && ambOn) {
          var tt = t0(), o = ctx.createOscillator(), f = ctx.createBiquadFilter(), gg = ctx.createGain(), base = 110 + Math.random() * 60;
          o.type = 'sawtooth'; o.frequency.setValueAtTime(base, tt); o.frequency.linearRampToValueAtTime(base * (0.6 + Math.random() * 0.3), tt + 2.2);
          f.type = 'bandpass'; f.frequency.setValueAtTime(500, tt); f.frequency.linearRampToValueAtTime(300, tt + 2.2); f.Q.value = 5;
          gg.gain.setValueAtTime(0.0001, tt); gg.gain.exponentialRampToValueAtTime(0.18, tt + 0.7); gg.gain.exponentialRampToValueAtTime(0.0001, tt + 2.4);
          o.connect(f); f.connect(gg); gg.connect(ambGain); o.start(tt); o.stop(tt + 2.5);
        }
        moan();
      }, 12000 + Math.random() * 14000);
    })();
  }
  function stopAmbient() { ambOn = false; clearTimeout(moanTimer); stopHeart(); if (ctx) { try { ctx.close(); } catch (e) { } ctx = null; } }
  // сердцебиение при 1 жизни
  function heart(on) {
    if (!on) return stopHeart();
    if (heartTimer || !init()) return;
    heartTimer = setInterval(function () { if (muted || !ctx) return; tone('sine', 62, 40, 0.14, 0.55); tone('sine', 56, 38, 0.14, 0.4, 0.2); }, 1100);
  }
  function stopHeart() { clearInterval(heartTimer); heartTimer = null; }

  function setMuted(m) {
    muted = m; localStorage.setItem('zvd-mute', m ? '1' : '0');
    if (master) master.gain.value = m ? 0 : 0.8;
    document.querySelectorAll('.mute-btn').forEach(function (b) { b.textContent = m ? '🔇' : '🔊'; b.title = m ? 'Включить звук' : 'Выключить звук'; });
  }
  window.ZVD_AUDIO = { play: play, init: init, startAmbient: startAmbient, stopAmbient: stopAmbient, heart: heart, setMuted: setMuted, isMuted: function () { return muted; } };
})();
