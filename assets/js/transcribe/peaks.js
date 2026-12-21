// Waveform peaks for the transcribe page: a min and max per block of samples, and one min/max pair per pixel column of a view.

// Min and max of the channel mix for every `bin` samples.
export function buildPeaks(channels, bin = 256) {
  const len = channels[0].length, n = Math.ceil(len / bin), k = 1 / channels.length;
  const min = new Float32Array(n), max = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let lo = Infinity, hi = -Infinity;
    for (let j = i * bin, e = Math.min(len, j + bin); j < e; j++) {
      let v = 0;
      for (const c of channels) v += c[j];
      v *= k;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    min[i] = lo; max[i] = hi;
  }
  return { bin, min, max };
}

// [min0, max0, min1, max1, ...] for w columns covering seconds v0 to v1. Zoomed in, it reads the samples; zoomed out, the peaks.
export function columns(channels, peaks, v0, v1, w, rate) {
  const out = new Float32Array(w * 2), len = channels[0].length, k = 1 / channels.length;
  const spp = ((v1 - v0) * rate) / w;
  for (let x = 0; x < w; x++) {
    const s0 = Math.floor((v0 * rate) + x * spp), s1 = Math.max(s0 + 1, Math.floor((v0 * rate) + (x + 1) * spp));
    let lo = Infinity, hi = -Infinity;
    if (spp < peaks.bin * 2) {
      for (let j = Math.max(0, s0), e = Math.min(len, s1); j < e; j++) {
        let v = 0;
        for (const c of channels) v += c[j];
        v *= k;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    } else {
      for (let i = Math.max(0, Math.floor(s0 / peaks.bin)), e = Math.min(peaks.min.length, Math.ceil(s1 / peaks.bin)); i < e; i++) {
        if (peaks.min[i] < lo) lo = peaks.min[i];
        if (peaks.max[i] > hi) hi = peaks.max[i];
      }
    }
    out[x * 2] = lo === Infinity ? 0 : lo;
    out[x * 2 + 1] = hi === -Infinity ? 0 : hi;
  }
  return out;
}
