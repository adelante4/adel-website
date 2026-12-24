// The transcribe page's timeline: an overview of the whole recording and a zoomable waveform with the loop, saved loops, marks, bars and playhead.
// It draws what `get()` returns and reports clicks and drags through `on`.

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const size = (cv) => {
  const r = cv.getBoundingClientRect(), dp = window.devicePixelRatio || 1, w = Math.max(1, Math.round(r.width * dp)), h = Math.max(1, Math.round(r.height * dp));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  return { w, h, dp };
};
// A tick step that puts a label roughly every 90 px.
const tickStep = (span, w, dp) => {
  const want = (span / w) * 90 * dp;
  return [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => s >= want) || 600;
};
const label = (t, step) => {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? "0" : ""}${step < 1 ? s.toFixed(2) : Math.round(s)}`;
};

// Where a saved loop's strip sits: rows from the bottom up, above the bar numbers.
const STRIP = 15, stripTop = (h, row, dp) => h - (16 + STRIP * (row + 1)) * dp;

export function createTimeline(wave, over, get, on) {
  const wx = wave.getContext("2d"), ox = over.getContext("2d");
  const layer = document.createElement("canvas"), lx = layer.getContext("2d");
  let layerKey = "", overKey = "", overLayer = document.createElement("canvas");

  function drawWave(s, c) {
    const { w, h, dp } = size(wave), [v0, v1] = s.view, X = (t) => ((t - v0) / (v1 - v0)) * w;
    const key = [w, h, v0, v1, s.version].join("|");
    if (key !== layerKey) {
      layerKey = key; layer.width = w; layer.height = h;
      lx.clearRect(0, 0, w, h);
      // ruler
      const step = tickStep(v1 - v0, w, dp);
      lx.fillStyle = c.dim; lx.font = `${10 * dp}px Space Mono, monospace`;
      for (let t = Math.ceil(v0 / step) * step; t < v1; t += step) { lx.fillRect(X(t), 0, dp, 6 * dp); lx.fillText(label(t, step), X(t) + 3 * dp, 11 * dp); }
      const cols = s.columns && s.columns(v0, v1, w);
      const mid = h / 2 + 6 * dp, amp = (h / 2 - 16 * dp);
      lx.fillStyle = c.ink;
      if (cols) for (let x = 0; x < w; x++) { const lo = cols[x * 2], hi = cols[x * 2 + 1]; lx.fillRect(x, mid - hi * amp, 1, Math.max(1, (hi - lo) * amp)); }
      else { lx.fillRect(0, mid, w, dp); lx.fillStyle = c.dim; lx.fillText("No waveform for YouTube.", 10 * dp, mid - 10 * dp); }
    }
    wx.clearRect(0, 0, w, h);
    wx.fillStyle = c.bg; wx.fillRect(0, 0, w, h);
    const has = s.loop.b > s.loop.a;
    if (has) { wx.fillStyle = s.loop.on ? c.loop : c.loopOff; wx.fillRect(X(s.loop.a), 0, X(s.loop.b) - X(s.loop.a), h); }
    wx.drawImage(layer, 0, 0);
    // bars
    wx.font = `${9 * dp}px Space Mono, monospace`;
    s.bars.forEach((t, i) => { const x = X(t); if (x < -20 || x > w) return; wx.fillStyle = c.dim; wx.fillRect(x, h - 14 * dp, dp, 14 * dp); wx.fillText(String(i + 1), x + 3 * dp, h - 3 * dp); });
    // marks
    wx.font = `700 ${10 * dp}px Space Mono, monospace`;
    for (const k of s.marks) {
      const x = X(k.t); if (x < -200 || x > w) continue;
      const text = (k.label || "").slice(0, 18), tw = wx.measureText(text).width + 8 * dp;
      wx.fillStyle = c.ink; wx.fillRect(x, 14 * dp, dp * 1.5, h - 14 * dp); wx.fillRect(x, 14 * dp, tw, 15 * dp);
      wx.fillStyle = c.bg; wx.fillText(text, x + 4 * dp, 25 * dp);
    }
    // saved loops
    wx.font = `${10 * dp}px Space Mono, monospace`;
    for (const k of s.saved) {
      const x0 = Math.max(0, X(k.a)), x1 = Math.min(w, X(k.b)), y = stripTop(h, k.row, dp), sh = (STRIP - 2) * dp;
      if (x1 <= 0 || x0 >= w) continue;
      wx.fillStyle = k.id === s.on ? c.accent : c.bg; wx.fillRect(x0, y, x1 - x0, sh);
      wx.strokeStyle = c.ink; wx.lineWidth = dp; wx.strokeRect(x0 + dp / 2, y + dp / 2, Math.max(dp, x1 - x0 - dp), sh - dp);
      wx.save(); wx.beginPath(); wx.rect(x0, y, x1 - x0 - 2 * dp, sh); wx.clip();
      wx.fillStyle = c.ink; wx.fillText(`${k.n} ${k.label}`, x0 + 4 * dp, y + 10 * dp); wx.restore();
    }
    // loop edges with grips
    if (has) for (const t of [s.loop.a, s.loop.b]) {
      const x = X(t); wx.fillStyle = s.loop.on ? c.accent : c.dim; wx.fillRect(x - dp, 0, 2 * dp, h); wx.fillRect(x - 5 * dp, h / 2 - 12 * dp, 10 * dp, 24 * dp);
    }
    // playhead
    const px = X(s.t); wx.fillStyle = c.ink; wx.fillRect(px - dp, 0, 2 * dp, h);
    wx.beginPath(); wx.moveTo(px - 6 * dp, 0); wx.lineTo(px + 6 * dp, 0); wx.lineTo(px, 9 * dp); wx.fill();
  }

  function drawOver(s, c) {
    const { w, h } = size(over), d = s.dur || 1, X = (t) => (t / d) * w;
    const key = [w, h, s.version].join("|");
    if (key !== overKey) {
      overKey = key; overLayer.width = w; overLayer.height = h;
      const g = overLayer.getContext("2d"); g.clearRect(0, 0, w, h); g.fillStyle = c.dim;
      const cols = s.columns && s.columns(0, d, w);
      if (cols) for (let x = 0; x < w; x++) { const a = Math.max(Math.abs(cols[x * 2]), Math.abs(cols[x * 2 + 1])) * (h / 2 - 2); g.fillRect(x, h / 2 - a, 1, Math.max(1, a * 2)); }
      else g.fillRect(0, h / 2, w, 1);
    }
    ox.fillStyle = c.bg; ox.fillRect(0, 0, w, h);
    if (s.loop.b > s.loop.a) { ox.fillStyle = c.loop; ox.fillRect(X(s.loop.a), 0, Math.max(2, X(s.loop.b) - X(s.loop.a)), h); }
    ox.drawImage(overLayer, 0, 0);
    for (const k of s.saved) { ox.fillStyle = k.id === s.on ? c.accent : c.ink; ox.fillRect(X(k.a), h - (k.row + 1) * h * 0.12, Math.max(2, X(k.b) - X(k.a)), h * 0.09); }
    ox.fillStyle = c.ink; for (const k of s.marks) ox.fillRect(X(k.t), 0, 2, h);
    ox.strokeStyle = c.ink; ox.lineWidth = 3; ox.strokeRect(X(s.view[0]) + 1.5, 1.5, Math.max(4, X(s.view[1]) - X(s.view[0]) - 3), h - 3);
    ox.fillStyle = c.accent; ox.fillRect(X(s.t) - 1, 0, 2, h);
  }

  function draw() {
    const s = get();
    const c = { bg: css("--bg"), ink: css("--ink"), accent: css("--accent"), dim: "#8a8a86", loop: "rgba(255,59,31,0.22)", loopOff: "rgba(17,17,17,0.08)" };
    drawWave(s, c); drawOver(s, c);
  }

  // ---- pointer: click seeks or picks a saved loop, drag selects a loop, a loop edge drags, the overview moves the view ----
  const at = (e) => { const r = wave.getBoundingClientRect(), [v0, v1] = get().view; return v0 + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (v1 - v0); };
  const edgeNear = (e) => {
    const s = get(); if (!(s.loop.b > s.loop.a)) return null;
    const r = wave.getBoundingClientRect(), [v0, v1] = s.view, px = (t) => r.left + ((t - v0) / (v1 - v0)) * r.width;
    const da = Math.abs(e.clientX - px(s.loop.a)), db = Math.abs(e.clientX - px(s.loop.b));
    return Math.min(da, db) > 8 ? null : da < db ? "a" : "b";
  };
  const stripAt = (e) => {
    const s = get(), r = wave.getBoundingClientRect(), t = at(e), y = e.clientY - r.top;
    return s.saved.find((k) => t >= k.a && t <= k.b && y >= stripTop(r.height, k.row, 1) && y < stripTop(r.height, k.row, 1) + STRIP) || null;
  };
  let drag = null;
  wave.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    drag = { x: e.clientX, t: at(e), edge: edgeNear(e), strip: stripAt(e), moved: false };
    wave.setPointerCapture(e.pointerId);
  });
  wave.addEventListener("pointermove", (e) => {
    if (!drag) { wave.style.cursor = edgeNear(e) ? "ew-resize" : stripAt(e) ? "pointer" : "crosshair"; return; }
    if (Math.abs(e.clientX - drag.x) > 4) drag.moved = true;
    if (!drag.moved) return;
    if (drag.edge) on.edge(drag.edge, at(e));
    else on.select(Math.min(drag.t, at(e)), Math.max(drag.t, at(e)));
  });
  const up = (e) => {
    if (!drag) return;
    if (!drag.moved) drag.strip ? on.pick(drag.strip.id) : on.seek(drag.t); else on.done(!drag.edge);
    drag = null;
  };
  wave.addEventListener("pointerup", up); wave.addEventListener("pointercancel", () => (drag = null));
  wave.addEventListener("wheel", (e) => {
    const s = get(), span = s.view[1] - s.view[0];
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); on.zoom(at(e), Math.exp(e.deltaY * 0.01)); }
    else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) { e.preventDefault(); on.pan(((e.deltaX || e.deltaY) / wave.getBoundingClientRect().width) * span); }
  }, { passive: false });

  let od = false;
  const centre = (e) => { const r = over.getBoundingClientRect(), s = get(), w = s.view[1] - s.view[0]; on.view([((e.clientX - r.left) / r.width) * s.dur - w / 2, ((e.clientX - r.left) / r.width) * s.dur + w / 2]); };
  over.addEventListener("pointerdown", (e) => { od = true; over.setPointerCapture(e.pointerId); centre(e); });
  over.addEventListener("pointermove", (e) => od && centre(e));
  over.addEventListener("pointerup", () => (od = false)); over.addEventListener("pointercancel", () => (od = false));

  return { draw };
}
