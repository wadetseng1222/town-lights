/* ============================================================
   音效
   ------------------------------------------------------------
   預設的音效是程式直接合成的，不需要音檔。
   想換成自己的音檔（mp3 或 wav）：
   1. 新增 sounds 資料夾，把音檔放進去（例如 sounds/success.mp3）
   2. 把下面對應那一行的 null 改成檔名（例如 "sounds/success.mp3"）
   ============================================================ */
var SOUNDS = {
  click:   null,  // 按按鈕
  tap:     null,  // 點到接點
  connect: null,  // 接上一條電線
  remove:  null,  // 拆掉電線
  flip:    null,  // 電池調轉方向
  snap:    null,  // 兩個電池頭尾相接
  power:   null,  // 按「通電！」
  light:   null,  // 燈泡亮起來
  success: null,  // 過關
  fail:    null,  // 沒有過關
  short:   null,  // 短路
  crack:   null   // 燈泡壞掉
};

var Sound = (function () {
  var ctx = null, muted = false, files = {};

  function ac() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  // 一個音：f 頻率、d 長度（秒）、type 波形、vol 音量、at 延後幾秒、to 滑到的頻率
  function tone(f, d, type, vol, at, to) {
    var c = ac(); if (!c) return;
    var t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + d + 0.03);
  }
  function noise(d, vol, at, freq) {
    var c = ac(); if (!c) return;
    var t = c.currentTime + (at || 0), n = Math.floor(c.sampleRate * d), buf = c.createBuffer(1, n, c.sampleRate), ch = buf.getChannelData(0);
    for (var i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    s.buffer = buf; f.type = "bandpass"; f.frequency.value = freq || 2000; g.gain.value = vol || 0.2;
    s.connect(f); f.connect(g); g.connect(c.destination); s.start(t);
  }

  var synth = {
    click:   function () { tone(520, 0.06, "triangle", 0.15); },
    tap:     function () { tone(740, 0.06, "sine", 0.18); },
    connect: function () { tone(520, 0.07, "triangle", 0.2); tone(880, 0.1, "triangle", 0.2, 0.06); },
    remove:  function () { tone(480, 0.14, "triangle", 0.18, 0, 190); },
    flip:    function () { tone(300, 0.1, "square", 0.07, 0, 620); },
    snap:    function () { noise(0.05, 0.3, 0, 1400); tone(190, 0.09, "square", 0.1); },
    power:   function () { tone(110, 0.38, "sawtooth", 0.08, 0, 520); },
    light:   function () { tone(1047, 0.25, "sine", 0.16); tone(1568, 0.3, "sine", 0.1, 0.05); },
    success: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.22, "triangle", 0.2, i * 0.11); }); tone(1319, 0.45, "triangle", 0.18, 0.46); },
    fail:    function () { tone(262, 0.2, "triangle", 0.2); tone(196, 0.34, "triangle", 0.2, 0.17); },
    short:   function () { for (var i = 0; i < 5; i++) { noise(0.08, 0.3, i * 0.11, 3000); tone(95, 0.09, "sawtooth", 0.14, i * 0.11); } },
    crack:   function () { noise(0.16, 0.4, 0, 4200); tone(1300, 0.28, "sine", 0.12, 0.02, 180); }
  };

  function play(name) {
    if (muted) return;
    try {
      if (SOUNDS[name]) {
        var a = files[name] || (files[name] = new Audio(SOUNDS[name]));
        a.currentTime = 0; a.play();
      } else if (synth[name]) synth[name]();
    } catch (e) {}
  }
  return {
    play: play,
    setMuted: function (m) { muted = !!m; },
    isMuted: function () { return muted; }
  };
})();
