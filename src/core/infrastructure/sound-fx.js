const SOUND_STORAGE_KEY = 'rubik-sound';

// World-space face normals for the 6 Rubik's cube faces
export const FACE_NORMALS = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1]
};

const DEFAULT_CAMERA_BASIS = {
  right: [1, 0, 0],
  up: [0, 1, 0],
  forward: [0, 0, -1]
};

// SMPTE 5.1 speaker azimuths (0 = straight ahead Center, - = left, + = right)
const SPEAKER_AZIMUTHS = {
  FL: (-30 * Math.PI) / 180,
  FR: (30 * Math.PI) / 180,
  C: 0,
  SL: (-110 * Math.PI) / 180,
  SR: (110 * Math.PI) / 180
};

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function shortestAngle(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Projects a world-space cube face normal into listener space:
 *   +X = right, +Y = up, -Z = front (Center), +Z = behind (Rear Surround).
 */
export function projectFaceToListener(face, cameraBasis = DEFAULT_CAMERA_BASIS) {
  const normal = FACE_NORMALS[face];
  if (!normal) return [0, 0, -1];
  const basis = cameraBasis || DEFAULT_CAMERA_BASIS;
  const lx = dot3(normal, basis.right) || 0;
  const ly = dot3(normal, basis.up) || 0;
  // A face pointing toward the camera has dot(normal, forward) = -1 -> listener -Z (Center)
  const lz = dot3(normal, basis.forward) || 0;
  return [lx, ly, lz];
}

/**
 * Rotates a listener-space vector horizontally around the listener's vertical (Y) axis.
 */
function rotateHorizontal(localDir, angleRad) {
  const [x, y, z] = localDir;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [x * c - z * s, y, x * s + z * c];
}

/**
 * Computes SMPTE 5.1 channel gains `[FL, FR, C, LFE, SL, SR]` from a listener-space
 * direction `[lx, ly, lz]` (+X=right, +Y=up, -Z=front, +Z=rear).
 * Full-range channels (FL, FR, C, SL, SR) are RMS-normalized to 1.0.
 */
export function compute51Gains(localDir, lfeBoost = 0) {
  const [lx = 0, ly = 0, lz = -1] = localDir || [0, 0, -1];
  const horiz = Math.min(1, Math.hypot(lx, lz));
  const az = Math.atan2(lx, -lz);

  const lobe = (speakerAz) => {
    const d = Math.abs(shortestAngle(az, speakerAz));
    if (d >= Math.PI / 2 / 0.92) return 0;
    const v = Math.max(0, Math.cos(d * 0.92));
    return v * v;
  };

  let fl = lobe(SPEAKER_AZIMUTHS.FL);
  let fr = lobe(SPEAKER_AZIMUTHS.FR);
  let c = lobe(SPEAKER_AZIMUTHS.C);
  let sl = lobe(SPEAKER_AZIMUTHS.SL);
  let sr = lobe(SPEAKER_AZIMUTHS.SR);

  // Blend vertical elevation so U spreads warmly across front stage and D fills the room
  const vert = 1 - horiz;
  if (vert > 0) {
    if (ly >= 0) {
      fl = fl * horiz + 0.55 * vert;
      c = c * horiz + 0.65 * vert;
      fr = fr * horiz + 0.55 * vert;
      sl = sl * horiz + 0.1 * vert;
      sr = sr * horiz + 0.1 * vert;
    } else {
      fl = fl * horiz + 0.5 * vert;
      c = c * horiz + 0.25 * vert;
      fr = fr * horiz + 0.5 * vert;
      sl = sl * horiz + 0.5 * vert;
      sr = sr * horiz + 0.5 * vert;
    }
  }

  const rms = Math.hypot(fl, fr, c, sl, sr);
  if (rms > 1e-6) {
    const inv = 1 / rms;
    fl *= inv;
    fr *= inv;
    c *= inv;
    sl *= inv;
    sr *= inv;
  } else {
    c = 1;
  }

  const lfe = Math.min(0.95, Math.max(0, 0.16 + Math.max(0, -ly) * 0.42 + lfeBoost));
  return [fl, fr, c, lfe, sl, sr];
}

function resolveFaceLetter(moveOrFace) {
  if (typeof moveOrFace === 'string' && moveOrFace.length > 0) {
    const ch = moveOrFace[0].toUpperCase();
    if (FACE_NORMALS[ch]) return ch;
  }
  return null;
}

class SoundFX {
  constructor() {
    this.ctx = null;
    this.masterOut = null;
    this.merger51 = null;
    this.chMasterGains = null;
    this.lfeFilter = null;
    this.spatialMode = 'hrtf'; // '5.1' | 'hrtf'
    this.channelCount = 2;
    this._cameraBasis = {
      right: [1, 0, 0],
      up: [0, 1, 0],
      forward: [0, 0, -1]
    };
    this.enabled = this._loadPreference();
    this.listeners = [];
    this._modeListeners = [];
    this._lastCascadeTick = 0;
  }

  _loadPreference() {
    try {
      const saved = localStorage.getItem(SOUND_STORAGE_KEY);
      return saved !== 'off';
    } catch {
      return true;
    }
  }

  getSpatialMode() {
    return this.spatialMode;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, this.enabled ? 'on' : 'off');
    } catch {
      // Ignore storage errors
    }
    this.listeners.forEach((fn) => fn(this.enabled));
  }

  toggle() {
    this.setEnabled(!this.enabled);
    if (this.enabled) {
      this.playPaint();
    }
    return this.enabled;
  }

  onChange(fn) {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((f) => f !== fn);
    };
  }

  onModeChange(fn) {
    this._modeListeners.push(fn);
    return () => {
      this._modeListeners = this._modeListeners.filter((f) => f !== fn);
    };
  }

  _notifyModeChange() {
    this._modeListeners.forEach((fn) => fn(this.spatialMode));
    this.listeners.forEach((fn) => fn(this.enabled));
  }

  /** Updates listener basis vectors from the active Three.js camera matrix */
  setListenerFromCamera(camera) {
    const e = camera?.matrixWorld?.elements;
    if (!e || e.length < 16) return;
    // Column-major basis: right = col 0, up = col 1, -forward = col 2
    const rx = e[0]; const ry = e[1]; const rz = e[2];
    const ux = e[4]; const uy = e[5]; const uz = e[6];
    const fx = -e[8]; const fy = -e[9]; const fz = -e[10];

    const rLen = Math.hypot(rx, ry, rz) || 1;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    const fLen = Math.hypot(fx, fy, fz) || 1;

    this._cameraBasis.right[0] = rx / rLen;
    this._cameraBasis.right[1] = ry / rLen;
    this._cameraBasis.right[2] = rz / rLen;

    this._cameraBasis.up[0] = ux / uLen;
    this._cameraBasis.up[1] = uy / uLen;
    this._cameraBasis.up[2] = uz / uLen;

    this._cameraBasis.forward[0] = fx / fLen;
    this._cameraBasis.forward[1] = fy / fLen;
    this._cameraBasis.forward[2] = fz / fLen;
  }

  _ensureContext() {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        const ctx = new AudioCtx();
        this.ctx = ctx;
        const maxCh = ctx.destination.maxChannelCount || 2;

        if (maxCh >= 6 && typeof ctx.createChannelMerger === 'function') {
          // True discrete 5.1 surround output (SMPTE order: FL, FR, C, LFE, SL, SR)
          try {
            ctx.destination.channelCount = 6;
            ctx.destination.channelCountMode = 'explicit';
            ctx.destination.channelInterpretation = 'discrete';

            const merger = ctx.createChannelMerger(6);
            merger.connect(ctx.destination);
            this.merger51 = merger;

            this.chMasterGains = [];
            for (let ch = 0; ch < 6; ch += 1) {
              const g = ctx.createGain();
              g.gain.setValueAtTime(ch === 3 ? 0.92 : 0.86, ctx.currentTime);
              if (ch === 3) {
                // Dedicated 110 Hz low-pass crossover for the .1 subwoofer (LFE)
                const lp = ctx.createBiquadFilter();
                lp.type = 'lowpass';
                lp.frequency.setValueAtTime(110, ctx.currentTime);
                lp.Q.setValueAtTime(0.7, ctx.currentTime);
                g.connect(lp);
                lp.connect(merger, 0, 3);
                this.lfeFilter = lp;
              } else {
                g.connect(merger, 0, ch);
              }
              this.chMasterGains.push(g);
            }

            this.spatialMode = '5.1';
            this.channelCount = 6;
            this._notifyModeChange();
            return this.ctx;
          } catch {
            // Fall back to stereo HRTF if browser denies explicit 6ch routing
            this.merger51 = null;
            this.chMasterGains = null;
          }
        }

        // Stereo headphone / laptop speaker fallback: 3D HRTF + DynamicsCompressor
        if (typeof ctx.createDynamicsCompressor === 'function') {
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.setValueAtTime(-12, ctx.currentTime);
          comp.knee.setValueAtTime(18, ctx.currentTime);
          comp.ratio.setValueAtTime(6, ctx.currentTime);
          comp.attack.setValueAtTime(0.003, ctx.currentTime);
          comp.release.setValueAtTime(0.15, ctx.currentTime);
          comp.connect(ctx.destination);
          this.masterOut = comp;
        } else {
          this.masterOut = ctx.destination;
        }
        this.spatialMode = 'hrtf';
        this.channelCount = 2;
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  _withRunningContext(fn) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => fn(ctx)).catch(() => {});
    } else {
      fn(ctx);
    }
  }

  _createSpatialInput(ctx, localDir = [0, 0, -1], lfeBoost = 0, ttlSec = 0.65) {
    const input = ctx.createGain();
    const cleanupNodes = [input];

    if (this.spatialMode === '5.1' && this.chMasterGains?.length === 6) {
      const gains = compute51Gains(localDir, lfeBoost);
      const now = ctx.currentTime;
      for (let ch = 0; ch < 6; ch += 1) {
        if (gains[ch] <= 0.001) continue;
        const g = ctx.createGain();
        g.gain.setValueAtTime(gains[ch], now);
        input.connect(g);
        g.connect(this.chMasterGains[ch]);
        cleanupNodes.push(g);
      }
    } else {
      const out = this.masterOut || ctx.destination;
      if (typeof ctx.createPanner === 'function') {
        const panner = ctx.createPanner();
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'inverse';
        panner.refDistance = 1;
        panner.maxDistance = 12;
        panner.rolloffFactor = 0.7;
        const [lx, ly, lz] = localDir || [0, 0, -1];
        const now = ctx.currentTime;
        if (panner.positionX) {
          panner.positionX.setValueAtTime(lx * 2.4, now);
          panner.positionY.setValueAtTime(ly * 1.8, now);
          panner.positionZ.setValueAtTime(lz * 2.4, now);
        } else {
          panner.setPosition(lx * 2.4, ly * 1.8, lz * 2.4);
        }
        input.connect(panner);
        panner.connect(out);
        cleanupNodes.push(panner);
      } else {
        input.connect(out);
      }
    }

    setTimeout(() => {
      for (const n of cleanupNodes) {
        try { n.disconnect(); } catch { /* ignore */ }
      }
    }, Math.max(120, Math.round(ttlSec * 1000)));

    return input;
  }

  _vibrate(ms) {
    if (!this.enabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch {
      // Ignore unsupported vibration
    }
  }

  _scheduleTurnClick(ctx, targetNode, startTime, pitchScale = 1, gainScale = 1) {
    const pitchJitter = (0.94 + Math.random() * 0.12) * pitchScale;

    // 1. Crisp filtered click transient (boosted for laptop speakers & surround clarity)
    const bufferSize = Math.floor(ctx.sampleRate * 0.028);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650 * pitchJitter, startTime);
    filter.Q.setValueAtTime(2.0, startTime);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.42 * gainScale, startTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.028);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(targetNode);
    noise.start(startTime);

    // 2. Magnetic housing thud (carries cleanly into LFE on 5.1)
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(205 * pitchJitter, startTime);
    osc.frequency.exponentialRampToValueAtTime(80, startTime + 0.048);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.28 * gainScale, startTime);
    oscGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.052);

    osc.connect(oscGain);
    oscGain.connect(targetNode);
    osc.start(startTime);
    osc.stop(startTime + 0.056);
  }

  _scheduleToneAccent(ctx, targetNode, startTime, freq, durationSec, gainPeak, type = 'sine') {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(targetNode);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.01);
  }

  _getFaceSpatial(moveOrFace) {
    const face = resolveFaceLetter(moveOrFace);
    const localDir = face ? projectFaceToListener(face, this._cameraBasis) : [0, 0, -1];
    let pitchScale = 1.0;
    let lfeBoost = 0;
    if (face === 'U') pitchScale = 1.07;
    else if (face === 'D') {
      pitchScale = 0.9;
      lfeBoost = 0.25;
    }
    return { localDir, pitchScale, lfeBoost };
  }

  /** Crisp magnetic speedcube snap localized to the turning face */
  playTurn(moveOrFace = null) {
    this._vibrate(10);
    this._withRunningContext((ctx) => {
      const { localDir, pitchScale, lfeBoost } = this._getFaceSpatial(moveOrFace);
      const bus = this._createSpatialInput(ctx, localDir, lfeBoost, 0.35);
      this._scheduleTurnClick(ctx, bus, ctx.currentTime + 0.002, pitchScale, 1);
    });
  }

  /**
   * Plays one live beat of a 180° double turn directly in sync with the 3D pivot animation.
   * Beat 1 fires at turn start; Beat 2 fires at the 90° detent frame with an ascending
   * harmonic accent and slight azimuth sweep across speakers.
   */
  playTurnBeat(moveOrFace = null, beatIndex = 1) {
    const isSecond = beatIndex === 2;
    this._vibrate(isSecond ? 18 : 12);
    this._withRunningContext((ctx) => {
      const { localDir, pitchScale, lfeBoost } = this._getFaceSpatial(moveOrFace);
      const dir = isSecond ? rotateHorizontal(localDir, (28 * Math.PI) / 180) : localDir;
      const bus = this._createSpatialInput(ctx, dir, lfeBoost + (isSecond ? 0.38 : 0.22), 0.45);
      const t = ctx.currentTime + 0.002;
      if (isSecond) {
        this._scheduleTurnClick(ctx, bus, t, pitchScale * 1.24, 1.2);
        this._scheduleToneAccent(ctx, bus, t, 660, 0.12, 0.28, 'triangle');
      } else {
        this._scheduleTurnClick(ctx, bus, t, pitchScale * 0.96, 1.0);
        this._scheduleToneAccent(ctx, bus, t, 440, 0.09, 0.2, 'sine');
      }
    });
  }

  /** Standalone two-beat double-turn cue (timer-separated so both beats always fire distinctly) */
  playDoubleTurn(secondDelayMs = 260, moveOrFace = null) {
    const clampedDelayMs = Math.max(110, Math.min(520, Math.round(secondDelayMs)));
    this.playTurnBeat(moveOrFace, 1);
    setTimeout(() => this.playTurnBeat(moveOrFace, 2), clampedDelayMs);
  }

  /** Crisp throttled ratchet click for rapid scramble cascades */
  playCascadeTick(moveOrFace = null) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this._lastCascadeTick < 38) return;
    this._lastCascadeTick = nowMs;

    this._withRunningContext((ctx) => {
      const { localDir, lfeBoost } = this._getFaceSpatial(moveOrFace);
      const bus = this._createSpatialInput(ctx, localDir, lfeBoost * 0.5, 0.25);
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const pitch = 240 + Math.random() * 90;
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.026);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

      osc.connect(gain);
      gain.connect(bus);
      osc.start(now);
      osc.stop(now + 0.032);
    });
  }

  /** Tactile sticker paint tap */
  playPaint() {
    this._vibrate(8);
    this._withRunningContext((ctx) => {
      const bus = this._createSpatialInput(ctx, [0, 0.2, -1], 0, 0.28);
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.05);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      osc.connect(gain);
      gain.connect(bus);
      osc.start(now);
      osc.stop(now + 0.065);
    });
  }

  /** Subtle ascending 2-note chime when solution is ready */
  playSolveReady() {
    this._withRunningContext((ctx) => {
      const notes = [
        { freq: 523.25, dir: [-0.55, 0.1, -0.83] },
        { freq: 659.25, dir: [0.55, 0.1, -0.83] }
      ];
      notes.forEach(({ freq, dir }, idx) => {
        const bus = this._createSpatialInput(ctx, dir, 0.1, 0.6);
        const start = ctx.currentTime + idx * 0.075;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.22, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
        osc.connect(gain);
        gain.connect(bus);
        osc.start(start);
        osc.stop(start + 0.26);
      });
    });
  }

  /** 360° orbiting major-9th ascending fanfare + sub-bass LFE shockwave when solved */
  playSolvedFanfare() {
    this._vibrate([18, 35, 18, 45, 30]);
    this._withRunningContext((ctx) => {
      // Orbit FL -> C -> FR -> SR -> SL clockwise around the 5.1 room
      const orbitDeg = [-35, 0, 35, 120, -120];
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
      notes.forEach((freq, idx) => {
        const az = (orbitDeg[idx] * Math.PI) / 180;
        const dir = [Math.sin(az), 0.12, -Math.cos(az)];
        const bus = this._createSpatialInput(ctx, dir, idx === notes.length - 1 ? 0.55 : 0.12, 1.2);
        const start = ctx.currentTime + idx * 0.068;
        const osc = ctx.createOscillator();
        osc.type = idx === notes.length - 1 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.26, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.54);
        osc.connect(gain);
        gain.connect(bus);
        osc.start(start);
        osc.stop(start + 0.56);
      });

      // Deep sub-bass LFE climax pulse (78Hz -> 34Hz)
      const subBus = this._createSpatialInput(ctx, [0, -1, 0], 0.85, 0.9);
      const subStart = ctx.currentTime + 0.24;
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(78, subStart);
      subOsc.frequency.exponentialRampToValueAtTime(34, subStart + 0.48);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.0001, subStart);
      subGain.gain.linearRampToValueAtTime(0.32, subStart + 0.03);
      subGain.gain.exponentialRampToValueAtTime(0.001, subStart + 0.5);
      subOsc.connect(subGain);
      subGain.connect(subBus);
      subOsc.start(subStart);
      subOsc.stop(subStart + 0.52);
    });
  }
}

export const soundFX = new SoundFX();
export default soundFX;
