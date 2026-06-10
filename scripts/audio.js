// ============================================================
// AUDIO ENGINE — YouTube IFrame API → local MP3 → Web Audio synthesis
// ============================================================

// ━━━ State ━━━
let isPlaying     = false;
let analyser      = null;   // non-null only during synthesis
let activeNodes   = [];
let audioCtx      = null;
let ytCurrentStar = null;
let ytFallbackTimer = null;
let localAudio    = null;   // HTML5 Audio element (local MP3 fallback)

// ━━━ YouTube IFrame API ━━━
let ytPlayer = null;
let ytReady  = false;

(function () {
  const tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(tag);
})();

window.onYouTubeIframeAPIReady = function () {
  ytPlayer = new YT.Player('ytPlayer', {
    height: '1', width: '1',
    playerVars: {
      autoplay: 0, controls: 0, disablekb: 1,
      fs: 0, iv_load_policy: 3, modestbranding: 1,
      rel: 0, playsinline: 1,
    },
    events: {
      onReady: (e) => {
        ytReady = true;
        const iframe = e.target.getIframe();
        if (iframe) iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
      },
      onStateChange: onYTStateChange,
      onError:       onYTError,
    },
  });
};

function clearYTFallback() {
  if (ytFallbackTimer) { clearTimeout(ytFallbackTimer); ytFallbackTimer = null; }
}

function onYTStateChange(e) {
  if (e.data === YT.PlayerState.PLAYING) {
    clearYTFallback();
    isPlaying = true;
    const dur = ytPlayer.getDuration();
    if (dur > 0) {
      durSec_total = Math.floor(dur);
      document.getElementById('tDur').textContent = fmtTime(durSec_total);
    }
    document.getElementById('playIcon').innerHTML =
      '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
  } else if (e.data === YT.PlayerState.PAUSED) {
    isPlaying = false;
    document.getElementById('playIcon').innerHTML = '<polygon points="6,4 20,12 6,20"/>';
  } else if (e.data === YT.PlayerState.ENDED) {
    isPlaying = false;
    durSec_now = 0;
    document.getElementById('tNow').textContent = fmtTime(0);
    document.getElementById('playIcon').innerHTML = '<polygon points="6,4 20,12 6,20"/>';
  }
}

function onYTError() {
  clearYTFallback();
  if (ytCurrentStar) tryLocalAudio(ytCurrentStar);
}

// ━━━ Local MP3 fallback ━━━
function stopLocalAudio() {
  if (localAudio) {
    localAudio.pause();
    localAudio.ontimeupdate = null;
    localAudio.onended      = null;
    localAudio.oncanplay    = null;
    localAudio.onerror      = null;
    localAudio.src = '';
    localAudio = null;
  }
}

function tryLocalAudio(star) {
  stopLocalAudio();
  const a = new Audio(`assets/audio/${star.id}.mp3`);
  localAudio = a;

  // If local MP3 doesn't start within 10s, fall through to YouTube/synthesis
  let timer = setTimeout(() => {
    if (localAudio === a) { stopLocalAudio(); tryYouTube(star); }
  }, 10000);

  a.oncanplay = () => {
    clearTimeout(timer);
    if (localAudio !== a) return;
    a.play().then(() => {
      isPlaying = true;
      durSec_total = isFinite(a.duration) && a.duration > 0 ? Math.round(a.duration) : 30;
      document.getElementById('tDur').textContent = fmtTime(durSec_total);
      document.getElementById('playIcon').innerHTML =
        '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
      a.ontimeupdate = () => {
        durSec_now = a.currentTime;
        document.getElementById('tNow').textContent = fmtTime(durSec_now);
      };
      a.onended = () => {
        isPlaying = false;
        durSec_now = 0;
        document.getElementById('playIcon').innerHTML = '<polygon points="6,4 20,12 6,20"/>';
      };
    }).catch(() => { stopLocalAudio(); synthesizeGenre(star); });
  };

  a.onerror = () => {
    clearTimeout(timer);
    if (localAudio === a) { stopLocalAudio(); tryYouTube(star); }
  };

  a.load();
}

// ━━━ YouTube last-resort (after local MP3 fails) ━━━
function tryYouTube(star) {
  if (star.yt && ytPlayer && ytReady) {
    ytPlayer.loadVideoById(star.yt);
    ytFallbackTimer = setTimeout(() => {
      if (!isPlaying) synthesizeGenre(star);
    }, 5000);
  } else {
    synthesizeGenre(star);
  }
}

// ━━━ Synthesis fallback (genre-aware Web Audio) ━━━
const GENRE = {
  night:    { wave:'sine',     reverb:0.7, delay:0.45, attack:2.0, volume:0.20, lfo:0.08 },
  roots:    { wave:'triangle', reverb:0.4, delay:0.30, attack:1.2, volume:0.22, lfo:0.12 },
  heart:    { wave:'sine',     reverb:0.5, delay:0.35, attack:1.6, volume:0.21, lfo:0.10 },
  fire:     { wave:'sawtooth', reverb:0.2, delay:0.18, attack:0.8, volume:0.18, lfo:0.20 },
  carnival: { wave:'square',   reverb:0.3, delay:0.22, attack:0.6, volume:0.17, lfo:0.25 },
};

function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}

function makeImpulse(ctx, duration, decay) {
  const sr = ctx.sampleRate, len = sr * duration;
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

function stopSynthesis() {
  activeNodes.forEach(n => {
    try { n.gain.gain.cancelScheduledValues(audioCtx.currentTime); } catch(e){}
    try { n.gain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.5); } catch(e){}
    try { setTimeout(() => n.osc.stop(), 600); } catch(e){}
    if (n.lfo) { try { setTimeout(() => n.lfo.stop(), 600); } catch(e){} }
  });
  activeNodes = [];
  analyser = null;
}

function synthesizeGenre(star) {
  ensureAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const preset = GENRE[star.constId] || GENRE.heart;
  const t = audioCtx.currentTime;

  isPlaying    = true;
  durSec_total = 120;
  durSec_now   = 0;
  document.getElementById('tDur').textContent = fmtTime(durSec_total);
  document.getElementById('playIcon').innerHTML =
    '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';

  const master = audioCtx.createGain();
  master.gain.setValueAtTime(0, t);
  master.gain.linearRampToValueAtTime(preset.volume, t + preset.attack);

  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;

  const convolver = audioCtx.createConvolver();
  convolver.buffer = makeImpulse(audioCtx, 2.5, 3.5);
  const reverbGain = audioCtx.createGain(); reverbGain.gain.value = preset.reverb;
  const dryGain   = audioCtx.createGain(); dryGain.gain.value = 1 - preset.reverb * 0.5;

  master.connect(dryGain);   dryGain.connect(analyser);
  master.connect(convolver); convolver.connect(reverbGain); reverbGain.connect(analyser);
  analyser.connect(audioCtx.destination);

  const delay = audioCtx.createDelay(1.0); delay.delayTime.value = preset.delay;
  const delayFB  = audioCtx.createGain(); delayFB.gain.value  = 0.38;
  const delayWet = audioCtx.createGain(); delayWet.gain.value = 0.32;
  master.connect(delay); delay.connect(delayFB); delayFB.connect(delay);
  delay.connect(delayWet); delayWet.connect(analyser);

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = star.constId === 'fire' || star.constId === 'carnival' ? 8000 : 3200;
  filter.Q.value = 0.8;
  master.connect(filter); filter.connect(analyser);

  star.tone.forEach((freq, i) => {
    const osc = audioCtx.createOscillator();
    if (preset.wave === 'square') {
      osc.type = i % 3 === 0 ? 'square' : (i % 3 === 1 ? 'sawtooth' : 'sine');
    } else if (preset.wave === 'sawtooth') {
      osc.type = i === 0 ? 'sawtooth' : (i % 2 === 0 ? 'triangle' : 'sawtooth');
    } else {
      osc.type = i === 0 ? 'sine' : (i % 2 === 0 ? 'triangle' : 'sine');
    }
    osc.frequency.setValueAtTime(freq, t);
    osc.detune.value = (Math.random() - 0.5) * 8 + i * 2;

    const gain = audioCtx.createGain();
    const peak = (0.20 / Math.sqrt(star.tone.length)) * (1 - i * 0.06);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(peak, t + preset.attack + i * 0.25);

    const lfo = audioCtx.createOscillator();
    lfo.frequency.value = preset.lfo + i * 0.03 + Math.random() * 0.04;
    const lfoGain = audioCtx.createGain(); lfoGain.gain.value = peak * 0.28;
    lfo.connect(lfoGain); lfoGain.connect(gain.gain);
    lfo.start(t);

    if (i === 0) {
      const sub = audioCtx.createOscillator(); sub.type = 'sine';
      sub.frequency.value = freq * 0.5;
      const subGain = audioCtx.createGain();
      subGain.gain.setValueAtTime(0, t);
      subGain.gain.linearRampToValueAtTime(peak * 0.5, t + preset.attack * 1.4);
      sub.connect(subGain); subGain.connect(master);
      sub.start(t);
      activeNodes.push({ osc: sub, gain: subGain });
    }

    osc.connect(gain); gain.connect(master);
    osc.start(t);
    activeNodes.push({ osc, gain, lfo });
  });
}

// ━━━ Public API ━━━
function stopAudio() {
  clearYTFallback();
  if (ytPlayer && ytReady) { try { ytPlayer.stopVideo(); } catch(e){} }
  stopLocalAudio();
  stopSynthesis();
  isPlaying = false;
  document.getElementById('playIcon').innerHTML = '<polygon points="6,4 20,12 6,20"/>';
}

function playAudio(star) {
  stopAudio();
  ytCurrentStar = star;
  tryLocalAudio(star);
}

function pauseOrResumeAudio(star) {
  if (!isPlaying) {
    // Resume paused local MP3
    if (localAudio && ytCurrentStar && ytCurrentStar.id === star.id) {
      localAudio.play()
        .then(() => {
          isPlaying = true;
          document.getElementById('playIcon').innerHTML =
            '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
        })
        .catch(() => playAudio(star));
    // Resume paused YouTube (only if YouTube was the active source)
    } else if (!localAudio && ytCurrentStar && ytCurrentStar.id === star.id && star.yt && ytPlayer && ytReady) {
      ytPlayer.playVideo();
    } else {
      playAudio(star);
    }
  } else {
    if (localAudio) {
      localAudio.pause();
      isPlaying = false;
      document.getElementById('playIcon').innerHTML = '<polygon points="6,4 20,12 6,20"/>';
    } else if (ytPlayer && ytReady && star.yt) {
      ytPlayer.pauseVideo();
    } else {
      stopSynthesis();
      isPlaying = false;
      document.getElementById('playIcon').innerHTML = '<polygon points="6,4 20,12 6,20"/>';
    }
  }
}

// ============================================================
// WAVEFORM VISUALISER
// ============================================================
const waveCanvas = document.getElementById('wave');
const wctx = waveCanvas.getContext('2d');

function resizeWave() {
  const r = waveCanvas.getBoundingClientRect();
  if (r.width < 1) return;
  waveCanvas.width  = r.width  * DPR;
  waveCanvas.height = r.height * DPR;
  wctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resizeWave);
setTimeout(resizeWave, 120);

let durSec_total = 30, durSec_now = 0, lastTick = performance.now();
function fmtTime(s) { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

document.getElementById('waveWrap').addEventListener('click', e => {
  const r = e.currentTarget.getBoundingClientRect();
  const pct = (e.clientX - r.left) / r.width;
  durSec_now = pct * durSec_total;
  if (localAudio) {
    localAudio.currentTime = durSec_now;
  } else if (ytPlayer && ytReady && isPlaying) {
    ytPlayer.seekTo(durSec_now, true);
  }
  document.getElementById('tNow').textContent = fmtTime(durSec_now);
});

function drawWave() {
  const r = waveCanvas.getBoundingClientRect();
  const w = r.width, h = r.height;
  wctx.clearRect(0, 0, w, h);

  const now = performance.now();
  const dt = (now - lastTick) / 1000; lastTick = now;

  if (isPlaying && !localAudio) {
    // localAudio updates durSec_now via ontimeupdate; handle the other two sources here
    if (ytPlayer && ytReady && ytCurrentStar && ytCurrentStar.yt) {
      try { durSec_now = ytPlayer.getCurrentTime() || durSec_now; } catch(e){}
    } else {
      durSec_now += dt;
      if (durSec_now > durSec_total) durSec_now = 0;
    }
    document.getElementById('tNow').textContent = fmtTime(durSec_now);
  }

  // Real analyser data (synthesis) or decorative sine (YouTube / local MP3 / idle)
  let data;
  if (isPlaying && analyser) {
    const buf = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteTimeDomainData(buf);
    data = buf;
  }

  const bars = Math.floor(w / 4);
  const progress = durSec_total > 0 ? durSec_now / durSec_total : 0;

  // Background curve
  wctx.beginPath();
  for (let i = 0; i <= bars; i++) {
    const x = i * 4;
    let v;
    if (data) { v = (data[Math.floor(i / bars * data.length)] - 128) / 128; }
    else { v = Math.sin(i * 0.32 + now * 0.001) * 0.18 + Math.sin(i * 0.18 - now * 0.0008) * 0.10; }
    const bell = Math.sin((i / bars) * Math.PI) * 0.8 + 0.2;
    const y = h / 2 - v * (isPlaying ? 14 : 5) * bell;
    i === 0 ? wctx.moveTo(x, y) : wctx.lineTo(x, y);
  }
  wctx.strokeStyle = 'rgba(244,196,48,0.22)'; wctx.lineWidth = 1; wctx.stroke();

  // Amplitude bars
  for (let i = 0; i < bars; i++) {
    const x = i * 4 + 1;
    let v;
    if (data) { v = (data[Math.floor(i / bars * data.length)] - 128) / 128; }
    else {
      v = Math.sin(i * 0.3 + now * 0.001) * 0.15 + Math.sin(i * 0.18) * 0.1;
      if (isPlaying && ytCurrentStar) v *= 1 + 0.6 * Math.abs(Math.sin(now * 0.003 + i * 0.2));
    }
    const bh = Math.max(2, Math.abs(v) * (isPlaying ? 1 : 0.35) * h * 1.3 + Math.sin((i / bars) * Math.PI) * 8);
    wctx.fillStyle = i / bars < progress ? 'rgba(244,196,48,0.9)' : 'rgba(255,255,255,0.18)';
    wctx.fillRect(x, h / 2 - bh / 2, 2, bh);
  }

  // Progress dot
  if (isPlaying) {
    const px = progress * w;
    wctx.shadowColor = '#ffd76a'; wctx.shadowBlur = 14;
    wctx.fillStyle = '#ffd76a';
    wctx.beginPath(); wctx.arc(px, h / 2, 3.5, 0, Math.PI * 2); wctx.fill();
    wctx.shadowBlur = 0;
  }

  requestAnimationFrame(drawWave);
}
requestAnimationFrame(drawWave);
