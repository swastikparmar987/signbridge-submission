/* SignBridge landing · hand moments
   Ten things the two hands do beyond signing, layered on top of the film in scene.js:
     1 Spell your name   2 Ask the hands   3 Mirror you          (the "Try it" chapter)
     4 Catch the light   5 High five                              (click anywhere / on the listener)
     6 First touch  7 Light painting  8 Sign to sound  9 Shared heartbeat  10 Fall apart, come together
                                                                  (keyframed by story.js)
   scene.js calls four hooks every frame: targets() → afterPlace() → livePose() → update(). */
import * as THREE from 'three';
import { POSES, FINGERS, LETTER_MOTION } from './hand-rig.js';

const V = THREE.Vector3;
const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth01 = v => { v = clamp01(v); return v * v * (3 - 2 * v) };
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* "Sign to sound": real words the signer signs while each one travels to the listener as sound */
const SOUND_SEQ = [['HELLO', 'Hello', 'wave'], ['B', 'Thank you', 'forward'], ['LOVE', 'I love you', 'pulse'], ['POINT', 'You', 'point']];
const SOUND_DUR = 1.8;

/* "Ask the hands": what the signer signs, and how the listener answers. Each step is a pose plus an
   optional wrist motion, with the English gloss shown as a caption. */
const PHRASES = {
  hello: { you: 'Hello!', ask: [['HELLO', 'wave', 'HELLO']], reply: [['HELLO', 'wave', 'HELLO']], answer: 'Hello! Nice to meet you.' },
  thanks: { you: 'Thank you.', ask: [['B', 'forward', 'THANK-YOU']], reply: [['B', 'forward', 'THANK-YOU'], ['POINT', 'point', 'YOU']], answer: 'Thank you too.' },
  love: { you: 'I love you.', ask: [['LOVE', 'pulse', 'I-LOVE-YOU']], reply: [['LOVE', 'pulse', 'I-LOVE-YOU']], answer: 'I love you too.' },
  how: { you: 'How are you?', ask: [['A', 'roll', 'HOW'], ['POINT', 'point', 'YOU']], reply: [['OPEN', 'tap', 'FINE'], ['POINT', 'point', 'YOU']], answer: 'Fine. And you?' },
  meet: { you: 'Nice to meet you.', ask: [['B', 'slide', 'NICE'], ['POINT', 'meet', 'MEET'], ['POINT', 'point', 'YOU']], reply: [['B', 'slide', 'NICE'], ['POINT', 'meet', 'MEET'], ['POINT', 'point', 'YOU']], answer: 'Nice to meet you too.' },
};
const WORD_SIGNS = { HELLO: 'hello', HI: 'hello', THANKS: 'thanks', THANK: 'thanks', LOVE: 'love' };

export function initMoments(ctx) {
  const { scene, camera, renderer, H, bridgeMat, glowTex, coreTex, additive, SB, Sound, mobile, CAM_Z, FOV } = ctx;
  const PR = renderer.getPixelRatio();
  const reduceMotion = () => SB.reduce;
  const Gm = { touch: 0, paint: 0, sound: 0, heart: 0, morph: 0, play: 0 };
  const B = bridgeMat.uniforms;
  const tmp = new V(), tmp2 = new V(), tmp3 = new V();
  let now = 0;

  const halfH = () => Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CAM_Z;
  const bez = (u, out) => {
    const v = 1 - u;
    return out.set(0, 0, 0)
      .addScaledVector(B.uP0.value, v * v * v).addScaledVector(B.uP1.value, 3 * v * v * u)
      .addScaledVector(B.uP2.value, 3 * v * u * u).addScaledVector(B.uP3.value, u * u * u);
  };
  const toScreen = p => {
    const q = tmp3.copy(p).project(camera);
    return { x: (q.x * 0.5 + 0.5) * innerWidth, y: (-q.y * 0.5 + 0.5) * innerHeight };
  };
  const bothVisible = () => H.L.rig && H.R.rig && H.R.st.vis > 0.5 && SB.phase === 'film';

  /* ---------- shared sprites ---------- */
  const sprite = (tex, order = 14) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, ...additive, opacity: 0, depthTest: false }));
    s.renderOrder = order; scene.add(s); return s;
  };
  const ring = () => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 128), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xFFB27E).multiplyScalar(2.2), ...additive, opacity: 0, side: THREE.DoubleSide, depthTest: false }));
    m.renderOrder = 13; scene.add(m); return m;
  };
  const sparkGlow = sprite(glowTex), sparkCore = sprite(coreTex, 15), sparkRing = ring();
  const flash = (at, size, strength = 1) => { flashState = { at: at.clone(), size, t0: now, k: strength } };
  let flashState = null;

  /* a generic point cloud whose positions/alpha we write from the CPU each frame */
  function cloud(n, size, color) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(n), 1));
    geo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
    const mat = new THREE.ShaderMaterial({
      ...additive, depthTest: false,
      uniforms: { uSize: { value: size * PR }, uCol: { value: new THREE.Color(color) } },
      vertexShader: `attribute float aA, aS; uniform float uSize; varying float vA;
        void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = uSize * aS / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uCol; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5 || vA < 0.002) discard; float a = pow(smoothstep(0.5, 0.0, d), 1.5); gl_FragColor = vec4(uCol * 1.8 * a * vA, 1.0); }`,
    });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 12; scene.add(pts);
    return { pts, pos: geo.attributes.position, a: geo.attributes.aA, s: geo.attributes.aS, n };
  }

  /* ================= 6 · First touch ================= */
  const touch = { offX: 0, offY: 0, sparked: false };

  /* ================= 7 · Light painting: fingertip ribbons that drift to the listener ================= */
  const TIPS = [4, 8, 12, 16, 20], TRAIL = mobile ? 28 : 46;
  const paint = cloud(TIPS.length * TRAIL, 64, 0xFFB27E);
  const paintHist = TIPS.map(() => ({ head: 0, pts: Array.from({ length: TRAIL }, () => new V()), age: new Float32Array(TRAIL).fill(99) }));

  /* ================= 8 · Sign to sound ================= */
  const waves = [];
  const wavePool = Array.from({ length: 9 }, ring);
  const spokenEl = document.createElement('div');
  spokenEl.className = 'sb-spoken'; spokenEl.setAttribute('aria-live', 'polite');
  document.body.appendChild(spokenEl);
  let lastStep = -1, spokenT = -10;
  const soundOn = () => Gm.sound > 0.5 && !seq.L.length && SB.phase === 'film';
  const soundIdx = () => Math.floor(now / SOUND_DUR) % SOUND_SEQ.length;
  function speak(text) {
    if (!Sound || !Sound.on || !('speechSynthesis' in window)) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; u.pitch = 1.05; speechSynthesis.speak(u) } catch { /* speech unavailable */ }
  }

  /* ================= 9 · Shared heartbeat: a braided second stream ================= */
  const BRAID = mobile ? 260 : 520;
  const braidGeo = new THREE.BufferGeometry();
  const bSeed = new Float32Array(BRAID), bStrand = new Float32Array(BRAID);
  for (let i = 0; i < BRAID; i++) { bSeed[i] = Math.random(); bStrand[i] = i % 2 }
  braidGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BRAID * 3), 3));
  braidGeo.setAttribute('aSeed', new THREE.BufferAttribute(bSeed, 1));
  braidGeo.setAttribute('aStrand', new THREE.BufferAttribute(bStrand, 1));
  const braidMat = new THREE.ShaderMaterial({
    ...additive,
    uniforms: { uP0: B.uP0, uP1: B.uP1, uP2: B.uP2, uP3: B.uP3, uTime: { value: 0 }, uO: { value: 0 }, uBeat: { value: 0 }, uPR: { value: PR }, uR: { value: 0.1 } },
    vertexShader: `attribute float aSeed, aStrand; uniform vec3 uP0, uP1, uP2, uP3; uniform float uTime, uO, uBeat, uPR, uR; varying float vA; varying float vS;
      vec3 bez(float u){ float v = 1.0 - u; return v*v*v*uP0 + 3.0*v*v*u*uP1 + 3.0*v*u*u*uP2 + u*u*u*uP3; }
      void main(){
        float dir = aStrand > 0.5 ? -1.0 : 1.0;
        float u = fract(aSeed + dir * uTime * 0.16);
        vec3 p = bez(u), t = normalize(bez(min(u + 0.01, 1.0)) - bez(max(u - 0.01, 0.0)));
        vec3 n = normalize(cross(t, vec3(0.0, 0.0, 1.0))), b = cross(t, n);
        float ang = u * 22.0 + uTime * 2.2 + aStrand * 3.14159;
        float env = sin(u * 3.14159);
        p += (n * cos(ang) + b * sin(ang)) * uR * env * (1.0 + uBeat * 0.6);
        vA = env * uO * (0.55 + 0.45 * sin(aSeed * 50.0 + uTime * 3.0)); vS = aStrand;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = (22.0 + aSeed * 22.0) * uPR * (1.0 + uBeat * 0.5) / -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; varying float vS;
      void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; float a = pow(smoothstep(0.5, 0.0, d), 1.6);
        vec3 c = mix(vec3(1.0, 0.42, 0.52), vec3(0.75, 0.85, 1.0), vS) * 1.9; gl_FragColor = vec4(c * a * vA, 1.0); }`,
  });
  const braid = new THREE.Points(braidGeo, braidMat); braid.frustumCulled = false; braid.renderOrder = 9; scene.add(braid);
  const heartGlowL = sprite(glowTex, 8), heartGlowR = sprite(glowTex, 8);
  let lastHeart = -10;

  /* ================= 10 · Fall apart, come together ================= */
  const MORPH_PER = mobile ? 5 : 9;
  const morph = cloud(21 * MORPH_PER, 90, 0xFFC08A);
  const morphSeed = Float32Array.from({ length: 21 * MORPH_PER }, () => Math.random());
  let morphFlashed = false;

  /* ================= 4 · Catch the light ================= */
  const comet = { active: false, t0: 0, glow: sprite(glowTex, 15), core: sprite(coreTex, 16) };
  let catchT = -10;

  /* ================= 5 · High five ================= */
  const hf = { t0: -10, burst: false };

  /* ================= 1/2 · Sequences for spelling and conversation ================= */
  const seq = { L: [], R: [], tL: 0, tR: 0, prevL: 'HELLO', prevR: 'HELLO' };
  const STEP = 0.95;                         // seconds per sign while spelling or answering
  const caption = document.getElementById('playCaption');
  const setCaption = html => { if (caption) caption.innerHTML = html };

  /* glyphs: each fingerspelled letter flies across the bridge and lands in a row of light */
  const GLYPH_MAX = 14, GLYPH_PTS = mobile ? 90 : 150;
  const glyph = cloud(GLYPH_MAX * GLYPH_PTS, 30, 0xFFD3A8);
  const glyphs = [];                         // { pts: [[x,y]], t0, slot, total, from, flying }
  const letterShape = (() => {
    const cache = new Map(), c = document.createElement('canvas'); c.width = c.height = 96;
    const g = c.getContext('2d');
    return ch => {
      if (cache.has(ch)) return cache.get(ch);
      g.clearRect(0, 0, 96, 96); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '600 78px Onest, "Plus Jakarta Sans", system-ui, sans-serif'; g.fillText(ch, 48, 52);
      const img = g.getImageData(0, 0, 96, 96).data, pts = [];
      for (let y = 0; y < 96; y += 2) for (let x = 0; x < 96; x += 2) if (img[(y * 96 + x) * 4 + 3] > 120) pts.push([(x - 48) / 48, -(y - 48) / 48]);
      for (let i = pts.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [pts[i], pts[j]] = [pts[j], pts[i]] }
      const out = Array.from({ length: GLYPH_PTS }, (_, i) => pts[i % Math.max(1, pts.length)] || [0, 0]);
      cache.set(ch, out); return out;
    };
  })();

  function queue(side, steps) {
    const q = seq[side];
    q.length = 0;
    steps.forEach(s => q.push({ ...s, at: 0 }));
    seq[side === 'L' ? 'tL' : 'tR'] = now;
  }
  function clearGlyphs() { glyphs.length = 0; for (let i = 0; i < glyph.n; i++) glyph.a.array[i] = 0 }

  function spellName(raw) {
    const name = (raw || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, GLYPH_MAX);
    if (!name) return false;
    clearGlyphs();
    const steps = [...name].map((ch, i) => ({ pose: ch, motion: LETTER_MOTION[ch] || null, letter: ch, index: i, total: name.length }));
    queue('L', steps);
    queue('R', [{ pose: 'HELLO', wait: steps.length * STEP + 1.2, motion: 'wave' }]);
    setCaption(`Fingerspelling <b>${name.split('').join('-')}</b>`);
    Sound?.cast?.();
    return true;
  }

  function askHands(key, freeText) {
    let p = PHRASES[key];
    if (!p) {
      const words = (freeText || '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 4);
      if (!words.length) return false;
      const ask = [];
      words.forEach(w => {
        const known = WORD_SIGNS[w] && PHRASES[WORD_SIGNS[w]];
        if (known) ask.push(...known.ask);
        else [...w.slice(0, 8)].forEach(ch => ask.push([ch, LETTER_MOTION[ch] || null, ch]));
      });
      p = { you: freeText.trim(), ask, reply: [['O', null, 'O'], ['K', null, 'K']], answer: 'OK, got it!' };
    }
    clearGlyphs();
    const toSteps = arr => arr.map(([pose, motion, gloss]) => ({ pose, motion, gloss }));
    const ask = toSteps(p.ask), reply = toSteps(p.reply);
    queue('L', ask);
    queue('R', [{ pose: 'OPEN', wait: ask.length * STEP + 0.5 }, ...reply]);
    setCaption(`<span class="who">You</span> “${escapeHtml(p.you)}” <span class="gloss">${ask.map(s => s.gloss).join(' ')}</span>`);
    seq.answer = { at: now + ask.length * STEP + 0.5, text: p.answer, gloss: reply.map(s => s.gloss).join(' ') };
    Sound?.cast?.();
    return true;
  }
  const escapeHtml = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* current sequence step for one hand: { step, k (0..1 within the step), prev } */
  function seqStep(side) {
    const q = seq[side]; if (!q.length) return null;
    let t = now - seq[side === 'L' ? 'tL' : 'tR'];
    for (let i = 0; i < q.length; i++) {
      const d = q[i].wait != null ? q[i].wait : STEP;
      if (t < d) return { step: q[i], i, k: t / d, prev: i ? q[i - 1].pose : seq[side === 'L' ? 'prevL' : 'prevR'] };
      t -= d;
    }
    const last = q[q.length - 1];
    if (t > 2.4) { seq[side === 'L' ? 'prevL' : 'prevR'] = last.pose; q.length = 0; return null }
    return { step: last, i: q.length - 1, k: 1, prev: last.pose, hold: true };
  }

  /* ================= 3 · Mirror you ================= */
  const mirror = { on: false, pose: null, rz: 0, rx: 0, px: 0, py: 0, seen: 0, stream: null, hands: null, video: null, raf: 0 };
  const MP_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands';
  function loadHandsLib() {
    if (window.Hands) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = `${MP_BASE}/hands.js`; s.crossOrigin = 'anonymous';
      s.onload = () => res(); s.onerror = () => rej(new Error('Could not load hand tracking')); document.head.appendChild(s);
    });
  }
  const vsub = (a, b) => new V(a.x - b.x, a.y - b.y, a.z - b.z);
  const ang = (a, b) => a.angleTo(b);
  function landmarksToPose(lm) {
    const P = lm.map(p => new V(-(p.x - 0.5), -(p.y - 0.5), -p.z));   // mirrored, y up
    const xAx = vsub(P[5], P[17]).normalize(), yAx = vsub(P[9], P[0]).normalize(), palm = P[0].distanceTo(P[9]) || 1;
    const pose = { rotation: [0.05, 0.1, 0] };
    const REST = { index: 0.12, middle: 0, ring: -0.1, pinky: -0.22 };
    [['index', 5], ['middle', 9], ['ring', 13], ['pinky', 17]].forEach(([f, i]) => {
      const base = vsub(P[i], P[0]), s1 = vsub(P[i + 1], P[i]), s2 = vsub(P[i + 2], P[i + 1]), s3 = vsub(P[i + 3], P[i + 2]);
      const spread = Math.atan2(s1.dot(xAx), s1.dot(yAx));
      pose[f] = { mcp: Math.min(1.6, ang(base, s1)), pip: Math.min(1.7, ang(s1, s2)), dip: Math.min(1.3, ang(s2, s3)),
        spread: Math.max(-0.4, Math.min(0.4, (spread - REST[f]) * 0.8 + REST[f])) };
    });
    const d = P[4].distanceTo(P[5]) / palm;
    const tOpen = clamp01((d - 0.3) / 0.75);
    pose.thumb = { mcp: 1.5 + (0.2 - 1.5) * tOpen, pip: Math.min(1.2, ang(vsub(P[3], P[2]), vsub(P[4], P[3])) * 1.2),
      dip: 0.1, spread: Math.max(0.1, Math.min(0.85, ang(vsub(P[4], P[1]), vsub(P[5], P[0])) * 0.9)) };
    const roll = Math.atan2(-yAx.x, yAx.y);
    return { pose, roll, pitch: Math.max(-0.6, Math.min(0.6, -yAx.z * 1.2)), cx: P[9].x, cy: P[9].y };
  }
  async function startMirror(videoEl, previewEl, onStatus) {
    if (mirror.on) return;
    try {
      onStatus('Starting your camera…');
      await loadHandsLib();
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
      const hands = new window.Hands({ locateFile: f => `${MP_BASE}/${f}` });
      hands.setOptions({ maxNumHands: 1, modelComplexity: 1, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
      const pctx = previewEl.getContext('2d');
      hands.onResults(r => {
        const lm = r.multiHandLandmarks && r.multiHandLandmarks[0];
        if (previewEl.width !== videoEl.videoWidth) { previewEl.width = videoEl.videoWidth; previewEl.height = videoEl.videoHeight }
        pctx.drawImage(videoEl, 0, 0, previewEl.width, previewEl.height);
        if (lm) {
          pctx.fillStyle = '#FB6A18';
          lm.forEach(p => { pctx.beginPath(); pctx.arc(p.x * previewEl.width, p.y * previewEl.height, 3.5, 0, 6.283); pctx.fill() });
          const res = landmarksToPose(lm);
          mirror.target = res; mirror.seen = now;
          onStatus('Move your fingers. The 3D hand follows you.');
        } else if (now - mirror.seen > 1) onStatus('Show one hand to the camera.');
      });
      videoEl.srcObject = stream; await videoEl.play();
      Object.assign(mirror, { on: true, stream, hands, video: videoEl });
      previewEl.hidden = false;
      let busy = false;
      const pump = async () => {
        if (!mirror.on) return;
        if (!busy && videoEl.readyState >= 2) { busy = true; try { await hands.send({ image: videoEl }) } catch { /* skip frame */ } busy = false }
        mirror.raf = requestAnimationFrame(pump);
      };
      pump();
    } catch (e) {
      stopMirror(previewEl);
      onStatus(e && e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in your browser to try this.' : 'Your camera isn’t available right now.');
    }
  }
  function stopMirror(previewEl) {
    mirror.on = false; cancelAnimationFrame(mirror.raf);
    if (mirror.stream) mirror.stream.getTracks().forEach(t => t.stop());
    try { mirror.hands?.close() } catch { /* already closed */ }
    Object.assign(mirror, { stream: null, hands: null, target: null, pose: null });
    if (previewEl) previewEl.hidden = true;
  }

  /* ================= input: comets, high fives, hover ================= */
  function listenerHit(cx, cy) {
    if (!bothVisible() || !H.R.pts[0]) return false;
    const a = toScreen(H.R.palmC), w = toScreen(H.R.pts[0]), tip = toScreen(H.R.pts[12]);
    const r = Math.max(50, Math.hypot(w.x - tip.x, w.y - tip.y) * 0.6);
    return Math.hypot(cx - a.x, cy - a.y) < r;
  }
  const isUi = el => el && el.closest && el.closest('a,button,input,textarea,select,label,form,.nav,.faq,.copy,.hero-copy,.hero-side,.footer,#gate,.chips,.play-panel');
  addEventListener('pointerdown', e => {
    if (SB.phase !== 'film' || isUi(e.target) || !bothVisible() || mirror.on) return;
    if (listenerHit(e.clientX, e.clientY)) {
      if (now - hf.t0 > 2.2) { hf.t0 = now; hf.burst = false; Sound?.whoosh?.() }
      return;
    }
    if (B.uBridge.value > 0.25 && !comet.active && !reduceMotion()) { comet.active = true; comet.t0 = now; Sound?.cast?.() }
  });
  addEventListener('pointermove', e => {
    if (SB.phase !== 'film') return;
    const over = !isUi(e.target) && listenerHit(e.clientX, e.clientY);
    document.documentElement.classList.toggle('sb-hf', over);
  }, { passive: true });

  /* ============================================================================================
     Hooks
     ============================================================================================ */

  /* 1 · adjust this frame's keyframe targets (S.L / S.R are rebuilt every frame by story.js) */
  function targets(SL, SR, S, dt, opening) {
    for (const k in Gm) Gm[k] = damp(Gm[k], !opening && S ? S[k] || 0 : 0, k === 'touch' ? 5 : 3, dt);
    if (opening) return;
    for (const [side, SS] of [['L', SL], ['R', SR]]) {
      const st = seqStep(side);
      if (!st) continue;
      const { step, k, prev } = st;
      SS.from = POSES[prev] ? prev : 'OPEN'; SS.to = POSES[step.pose] ? step.pose : 'OPEN';
      SS.t = step.wait != null ? 1 : Math.min(1, k / 0.3);
    }
    /* sign to sound: the signer signs real words */
    if (soundOn()) {
      const i = soundIdx(), ph = (now % SOUND_DUR) / SOUND_DUR;
      SL.from = SOUND_SEQ[(i + SOUND_SEQ.length - 1) % SOUND_SEQ.length][0]; SL.to = SOUND_SEQ[i][0]; SL.t = Math.min(1, ph / 0.3);
    }
    /* high five: both hands open */
    const hT = now - hf.t0;
    if (hT < 1.3) { SL.from = SL.to = 'OPEN'; SR.from = SR.to = 'OPEN'; SL.t = SR.t = 1 }
    /* catch: the listener closes around the light for a moment */
    const cT = now - catchT;
    if (cT < 0.5) { SR.from = SR.to; SR.to = 'S'; SR.t = Math.sin(clamp01(cT / 0.5) * Math.PI) * 0.75 }
  }

  /* the listener is mirrored (turned 180° in scene.js), so the same z-rotation already mirrors on screen;
     only sideways movement needs the direction flip */
  function applyMotion(g, motion, k, s, dir) {
    const w = Math.sin(k * Math.PI);
    switch (motion) {
      case 'wave': g.rotation.z += Math.sin(k * Math.PI * 4) * 0.28 * w; break;
      case 'forward': g.position.y -= k * 0.25 * s; g.rotation.x += k * 0.5; g.position.x += dir * k * 0.18 * s; break;
      case 'pulse': g.scale.multiplyScalar(1 + w * 0.08); break;
      case 'roll': g.rotation.z += (k - 0.5) * 1.0; break;
      case 'tap': g.position.y += Math.abs(Math.sin(k * Math.PI * 2)) * 0.1 * s; break;
      case 'point': g.rotation.z -= 1.0 * smooth01(k * 2); break;
      case 'meet': g.position.x += dir * w * 0.3 * s; g.rotation.z -= 0.6; break;
      case 'slide': g.position.x += dir * (k - 0.3) * 0.3 * s; g.rotation.x += 0.9 * w; break;
      case 'hook': g.rotation.z += smooth01(k * 1.6) * 1.2; g.position.y -= w * 0.12 * s; break;
      case 'zigzag': { const z = k * 3, seg = Math.min(2, Math.floor(z)), f = z - seg;
        g.position.x += dir * (seg === 1 ? 0.25 - f * 0.5 : seg === 0 ? -0.25 + f * 0.5 : -0.25 + f * 0.5) * s; g.position.y -= (seg === 0 ? 0 : seg === 1 ? f * 0.25 : 0.25) * s; break }
    }
  }

  /* 2 · after the film placed the hands: offsets for touch, high five, sequences, cursor lean, mirror */
  function afterPlace(dt, t, m) {
    const L = H.L.g, R = H.R.g, sl = H.L.st.s, hh = halfH();
    /* first touch: close the gap until the index fingertips nearly meet */
    if (Gm.touch > 0.02 && H.L.pts[8] && H.R.pts[8]) {
      const gap = 0.07 * sl, dx = H.R.pts[8].x - H.L.pts[8].x, dy = H.R.pts[8].y - H.L.pts[8].y;
      touch.offX = Math.max(-1.6, Math.min(1.6, touch.offX + (dx - gap) * 0.25 * Gm.touch));
      touch.offY = Math.max(-0.8, Math.min(0.8, touch.offY + dy * 0.2 * Gm.touch));
      if (!touch.sparked && Gm.touch > 0.85 && Math.abs(dx - gap) < 0.05 * sl) {
        touch.sparked = true;
        flash(tmp.copy(H.L.pts[8]).lerp(H.R.pts[8], 0.5), 0.9 * sl, 1.4);
        Sound?.bridgeOn?.(); SB.burst++;
      }
    } else {
      touch.offX = damp(touch.offX, 0, 4, dt); touch.offY = damp(touch.offY, 0, 4, dt);
      if (Gm.touch < 0.1) touch.sparked = false;
    }
    const tk = smooth01(Gm.touch);
    L.position.x += touch.offX * 0.5 * tk; R.position.x -= touch.offX * 0.5 * tk;
    L.position.y += touch.offY * 0.5 * tk; R.position.y -= touch.offY * 0.5 * tk;

    /* high five: rush to the middle, palms meet, burst, spring back */
    const hT = now - hf.t0;
    if (hT < 1.3) {
      const a = hT < 0.38 ? easeInOut(hT / 0.38) : hT < 0.6 ? 1 : 1 - easeInOut((hT - 0.6) / 0.7);
      const midX = (L.position.x + R.position.x) / 2, midY = (L.position.y + R.position.y) / 2, half = 0.34 * sl;
      L.position.x += (midX - half - L.position.x) * a; R.position.x += (midX + half - R.position.x) * a;
      L.position.y += (midY - L.position.y) * a; R.position.y += (midY - R.position.y) * a;
      L.rotation.y -= 1.05 * a; R.rotation.y += 1.05 * a;
      if (!hf.burst && hT >= 0.38) {
        hf.burst = true; flash(tmp.set(midX, midY + 0.35 * sl, 0.2), 0.75 * sl, 1.0);
        Sound?.meet?.(); SB.burst++;
      }
    }

    /* sequence motions (wave, thank-you, J/Z traces...) */
    for (const [side, g] of [['L', L], ['R', R]]) {
      const st = seqStep(side);
      if (st && st.step.motion && st.step.wait == null) applyMotion(g, st.step.motion, st.k, side === 'L' ? sl : H.R.st.s, side === 'L' ? 1 : -1);
    }
    if (soundOn()) { const ph = (now % SOUND_DUR) / SOUND_DUR; applyMotion(L, SOUND_SEQ[soundIdx()][2], Math.min(1, ph / 0.75), sl, 1) }

    /* cursor: the signer leans gently toward the pointer */
    if (!reduceMotion() && !mirror.on) { L.rotation.z -= m.x * 0.08; L.rotation.x -= m.y * 0.05 }

    /* mirror: the signer follows your hand's roll, tilt and position */
    if (mirror.on && mirror.target) {
      const k = 1 - Math.exp(-dt * 12), tg = mirror.target;
      mirror.rz = damp(mirror.rz, tg.roll, 12, dt); mirror.rx = damp(mirror.rx, tg.pitch, 12, dt);
      mirror.px = damp(mirror.px, tg.cx, 10, dt); mirror.py = damp(mirror.py, tg.cy, 10, dt);
      L.rotation.z += mirror.rz; L.rotation.x += mirror.rx;
      L.position.x += mirror.px * hh * camera.aspect * 0.6; L.position.y += mirror.py * hh * 0.6;
      void k;
    }
  }

  /* 3 · per-hand live pose overrides, applied just before the rig is posed */
  function livePose(h, lv) {
    if (h !== H.L || !mirror.on || !mirror.target) return;
    const tg = mirror.target.pose;
    if (!mirror.pose) mirror.pose = JSON.parse(JSON.stringify(tg));
    for (const f of FINGERS) for (const key of ['mcp', 'pip', 'dip', 'spread']) {
      mirror.pose[f][key] += (tg[f][key] - mirror.pose[f][key]) * 0.45;
      lv[f][key] = mirror.pose[f][key];
    }
  }

  /* 4 · draw everything */
  function update(dt, t, info) {
    now = t;
    const { opening } = info;
    const L = H.L, R = H.R, sl = L.st.s;
    if (!L.rig || !R.rig) return;
    const reduce = reduceMotion();

    /* flash (touch spark, catch, high five) */
    if (flashState) {
      const a = (t - flashState.t0) / 0.9;
      if (a > 1) { flashState = null; sparkGlow.material.opacity = sparkCore.material.opacity = sparkRing.material.opacity = 0 }
      else {
        const e = 1 - a, sz = flashState.size;
        [sparkGlow, sparkCore, sparkRing].forEach(o => o.position.copy(flashState.at));
        sparkRing.quaternion.copy(camera.quaternion);
        sparkGlow.scale.setScalar(sz * (0.6 + a * 1.4)); sparkGlow.material.opacity = e * flashState.k;
        sparkCore.scale.setScalar(sz * 0.35 * (1 + (1 - a) * 0.5)); sparkCore.material.opacity = Math.min(1, e * 1.5 * flashState.k);
        sparkRing.scale.setScalar(sz * (0.2 + easeInOut(Math.min(1, a * 1.3)) * 1.8)); sparkRing.material.opacity = e * 0.9;
      }
    }

    /* 7 · light painting */
    {
      const on = Gm.paint > 0.02 && !reduce;
      const P3 = B.uP3.value;
      TIPS.forEach((ji, f) => {
        const hst = paintHist[f];
        if (on) {
          hst.head = (hst.head + 1) % TRAIL; hst.pts[hst.head].copy(L.pts[ji]); hst.age[hst.head] = 0;
        }
        for (let i = 0; i < TRAIL; i++) {
          hst.age[i] += dt;
          const p = hst.pts[i], idx = f * TRAIL + i, ag = hst.age[i];
          p.lerp(P3, Math.min(1, dt * 0.35 * ag));
          p.y += dt * 0.05;
          paint.pos.setXYZ(idx, p.x, p.y, p.z);
          paint.a.array[idx] = Math.pow(Math.max(0, 1 - ag / 1.8), 1.3) * Gm.paint * 1.4;
          paint.s.array[idx] = 0.35 + Math.max(0, 1 - ag / 1.8) * 1.1;
        }
      });
      paint.pos.needsUpdate = paint.a.needsUpdate = paint.s.needsUpdate = true;
      paint.pts.visible = Gm.paint > 0.01;
      paint.pts.material.uniforms.uCol.value.setRGB(1, 0.62 + 0.1 * Math.sin(t), 0.3);
    }

    /* 8 · sign to sound: each new sign sends a sound wave along the bridge; the word lands on the listener */
    const sStep = Math.floor(t / SOUND_DUR);
    if (soundOn() && !opening && sStep !== lastStep && (t % SOUND_DUR) / SOUND_DUR > 0.3) {
      lastStep = sStep;
      const freeRings = wavePool.filter(r => !waves.some(w => w.rings.includes(r))).slice(0, 3);
      if (freeRings.length === 3) waves.push({ t0: t, word: SOUND_SEQ[soundIdx()][1], rings: freeRings, landed: false });
    }
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i], a = (t - w.t0) / 1.05;
      w.rings.forEach((r, k) => {
        const u = clamp01(a - k * 0.08);
        bez(easeInOut(u), r.position); r.quaternion.copy(camera.quaternion);
        const pulse = 0.5 + 0.5 * Math.sin((t - w.t0) * 16 - k * 1.5);
        r.scale.setScalar((0.08 + k * 0.06 + pulse * 0.04) * sl);
        r.material.opacity = u > 0 && u < 1 ? (0.9 - k * 0.22) * Math.sin(u * Math.PI) : 0;
      });
      if (!w.landed && a >= 1) {
        w.landed = true; spokenT = t; spokenEl.textContent = w.word;
        flash(R.palmC, 0.5 * R.st.s, 0.8); speak(w.word);
      }
      if (a > 1.3) { w.rings.forEach(r => (r.material.opacity = 0)); waves.splice(i, 1) }
    }
    {
      const age = t - spokenT, vis = Gm.sound > 0.3 && age < 1.6;
      spokenEl.classList.toggle('on', vis);
      if (vis) { const p = toScreen(tmp.copy(R.palmC).add(tmp2.set(0, 0.85 * R.st.s, 0))); spokenEl.style.transform = `translate(${p.x.toFixed(0)}px,${p.y.toFixed(0)}px) translate(-50%,-50%)` }
    }

    /* 9 · shared heartbeat */
    {
      const hb = (() => { const ph = (t * 1.15) % 1; return Math.exp(-ph * 14) + Math.exp(-Math.max(0, ph - 0.18) * 16) * 0.6 * (ph > 0.18 ? 1 : 0) })();
      const k = Gm.heart * (reduce ? 0 : 1);
      if (k > 0.5 && Math.floor(t * 1.15) !== lastHeart) { lastHeart = Math.floor(t * 1.15); if (Sound?.on) Sound.heartbeat?.(false) }
      braidMat.uniforms.uTime.value = t; braidMat.uniforms.uO.value = k; braidMat.uniforms.uBeat.value = hb * k;
      braidMat.uniforms.uR.value = 0.12 * sl; braid.visible = k > 0.01;
      L.rig.material.userData.uniforms.uRim.value += hb * 0.5 * k;
      R.rig.material.userData.uniforms.uRim.value += hb * 0.5 * k; R.rig.material.userData.uniforms.uInner.value += hb * 0.18 * k;
      [[heartGlowL, L], [heartGlowR, R]].forEach(([s, h]) => {
        s.position.copy(h.palmC).addScaledVector(h.palmN, 0.1 * h.st.s); s.scale.setScalar(h.st.s * (0.5 + hb * 0.5));
        s.material.opacity = hb * 0.55 * k; s.material.color.setRGB(1, 0.45, 0.55);
      });
    }

    /* 10 · fall apart, come together */
    {
      const mv = reduce ? 0 : Gm.morph, active = mv > 0.015 && mv < 0.985;
      const away = mv < 0.5, k = away ? mv * 2 : 2 - mv * 2;   // 0 → signer, 1 → listener
      L.rig.material.opacity = active ? 1 - Math.pow(Math.sin(mv * Math.PI), 0.6) * 0.95 : 1;
      if (active) {
        for (let j = 0; j < 21; j++) for (let c = 0; c < MORPH_PER; c++) {
          const idx = j * MORPH_PER + c, sd = morphSeed[idx];
          const kk = smooth01((k - sd * 0.35) / 0.65);
          tmp.copy(L.pts[j]).lerp(R.pts[j], kk);
          tmp.y += Math.sin(kk * Math.PI) * (0.5 + sd * 0.5) * sl;
          tmp.z += Math.sin(kk * Math.PI) * (sd - 0.5) * 1.2;
          tmp.x += Math.sin(t * 3 + sd * 40) * 0.02 * c;
          morph.pos.setXYZ(idx, tmp.x, tmp.y, tmp.z);
          morph.a.array[idx] = Math.min(1, Math.sin(mv * Math.PI) * 1.6) * (c === 0 ? 1 : 0.7);
          morph.s.array[idx] = c === 0 ? 1.2 : 0.5 + sd * 0.4;
        }
        morph.pos.needsUpdate = morph.a.needsUpdate = morph.s.needsUpdate = true;
        if (!morphFlashed && mv > 0.48 && mv < 0.52) { morphFlashed = true; flash(R.palmC, 0.7 * R.st.s, 1); Sound?.chime?.(4) }
      }
      if (mv < 0.4 || mv > 0.6) morphFlashed = false;
      morph.pts.visible = active;
    }

    /* 4 · catch the light */
    if (comet.active) {
      const a = (t - comet.t0) / 0.75;
      if (a >= 1) {
        comet.active = false; comet.glow.material.opacity = comet.core.material.opacity = 0;
        catchT = t; flash(R.palmC, 0.6 * R.st.s, 1.2); Sound?.chime?.(6);
      } else {
        const u = easeInOut(a);
        bez(u, comet.glow.position); comet.core.position.copy(comet.glow.position);
        comet.glow.scale.setScalar(0.5 * sl); comet.glow.material.opacity = 0.9;
        comet.core.scale.setScalar(0.14 * sl); comet.core.material.opacity = 1;
      }
    }

    /* 1 · glyphs: letters fly from the signer's fingertip over the bridge into a row of light */
    {
      const st = seqStep('L');
      if (st && st.step.letter && st.k > 0.32 && !glyphs.some(g => g.index === st.step.index && g.run === seq.tL)) {
        glyphs.push({ ch: st.step.letter, index: st.step.index, total: st.step.total, t0: t, run: seq.tL, pts: letterShape(st.step.letter) });
        Sound?.letter?.();
      }
      const mid = tmp2.copy(L.palmC).lerp(R.palmC, 0.5);
      const rowY = Math.min(L.palmC.y, R.palmC.y) - 0.95 * sl, size = 0.17 * sl, gapX = size * 2.2;
      for (let gi = 0; gi < GLYPH_MAX; gi++) {
        const g = glyphs[gi];
        for (let p = 0; p < GLYPH_PTS; p++) {
          const idx = gi * GLYPH_PTS + p;
          if (!g) { glyph.a.array[idx] = 0; continue }
          const slotX = mid.x + (g.index - (g.total - 1) / 2) * gapX;
          const [gx, gy] = g.pts[p];
          const a = reduce ? 9 : (t - g.t0);
          const fly = clamp01(a / 0.85), land = clamp01((a - 0.85) / 0.6), sd = ((p * 37) % 100) / 100;
          if (land <= 0) {
            bez(easeInOut(clamp01(fly - sd * 0.15)), tmp3);
            tmp3.x += gx * size * 0.6; tmp3.y += gy * size * 0.6;
          } else {
            bez(1, tmp3);
            const e = easeInOut(land);
            tmp3.x += (slotX + gx * size - tmp3.x) * e; tmp3.y += (rowY + gy * size - tmp3.y) * e; tmp3.z *= 1 - e;
            tmp3.y += Math.sin(t * 1.5 + g.index) * 0.01;
          }
          glyph.pos.setXYZ(idx, tmp3.x, tmp3.y, tmp3.z);
          glyph.a.array[idx] = Math.min(1, a * 3) * (0.55 + 0.45 * Math.sin(t * 2 + sd * 30)) * Gm.play;
          glyph.s.array[idx] = 0.7 + sd * 0.6;
        }
      }
      glyph.pos.needsUpdate = glyph.a.needsUpdate = glyph.s.needsUpdate = true;
      glyph.pts.visible = glyphs.length > 0 && Gm.play > 0.02;
    }

    /* 2 · the listener's answer appears in the caption when it starts replying */
    if (seq.answer && t >= seq.answer.at) {
      const a = seq.answer; seq.answer = null;
      if (caption) caption.insertAdjacentHTML('beforeend', `<br><span class="who">Listener</span> “${escapeHtml(a.text)}” <span class="gloss">${a.gloss}</span>`);
      speak(a.text);
    }
  }

  /* switching tabs in "Try it" stops whatever the hands were doing */
  function resetPlay() { seq.L.length = 0; seq.R.length = 0; seq.answer = null; clearGlyphs(); setCaption('') }

  return { targets, afterPlace, livePose, update, spellName, askHands, startMirror, stopMirror, resetPlay, mirror };
}
