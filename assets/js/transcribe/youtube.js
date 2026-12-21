// A YouTube video as a player for the transcribe page, with the same calls as the file engine.
// YouTube plays in its own frame, so there is no waveform, no pitch shift, no filter and no note hint; speed comes in fixed steps.

let api = null;
function loadApi() {
  if (api) return api;
  api = new Promise((resolve, reject) => {
    if (window.YT && window.YT.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.onerror = () => { api = null; reject(new Error("blocked")); };
    document.head.appendChild(s);
  });
  return api;
}

// Puts the video in the element and resolves when it can play. Rejects with a message for the page to show.
export async function createYouTube(el, videoId) {
  let YT;
  try { YT = await loadApi(); } catch { throw new Error("The YouTube player did not load. Check the connection or a content blocker."); }
  const holder = document.createElement("div");
  el.replaceChildren(holder);
  const player = await new Promise((resolve, reject) => {
    const p = new YT.Player(holder, {
      videoId,
      playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
      events: {
        onReady: () => resolve(p),
        onError: (e) => reject(new Error(`YouTube does not play this video here (error ${e.data}). Some videos do not allow embedding.`)),
      },
    });
  });
  let dur = player.getDuration() || 0;
  const rates = (player.getAvailablePlaybackRates && player.getAvailablePlaybackRates()) || [0.25, 0.5, 0.75, 1, 1.25, 1.5];
  return {
    kind: "yt",
    seamless: false, // the page watches the clock and jumps back
    rates: rates.filter((r) => r <= 1.5),
    title: (player.getVideoData && player.getVideoData().title) || "",
    get dur() { return dur || (dur = player.getDuration() || 0); },
    get playing() { return player.getPlayerState() === 1 || player.getPlayerState() === 3; },
    time: () => player.getCurrentTime() || 0,
    play: () => player.playVideo(),
    pause: () => player.pauseVideo(),
    seek: (t) => player.seekTo(t, true),
    setRate: (r) => player.setPlaybackRate(r),
    setVolume: (v) => player.setVolume(Math.round(v * 100)),
    setLoop() {}, setPitch() {}, setMode() {}, setBand() {},
    destroy: () => player.destroy(),
  };
}
