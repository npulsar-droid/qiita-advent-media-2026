(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // ../tmp/pf-build-phaser-shim-f0kDuH/phaser-global-shim.cjs
  var require_phaser_global_shim = __commonJS({
    "../tmp/pf-build-phaser-shim-f0kDuH/phaser-global-shim.cjs"(exports, module) {
      module.exports = globalThis.Phaser;
    }
  });

  // src/main.ts
  var import_phaser3 = __toESM(require_phaser_global_shim());

  // ../opt/pillowfort/web-kit/platform.ts
  var HOST_STORAGE_TIMEOUT_MS = 2e3;
  var timedOutStorages = /* @__PURE__ */ new WeakSet();
  function getPillowfort() {
    return globalThis.pillowfort;
  }
  function callHostStorage(storage, fn) {
    if (timedOutStorages.has(storage)) {
      return Promise.reject(new Error("Host storage timed out"));
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        timedOutStorages.add(storage);
        console.warn(
          "[web-kit] host storage timed out; falling back to localStorage for this session."
        );
        reject(new Error("Host storage timed out"));
      }, HOST_STORAGE_TIMEOUT_MS);
      Promise.resolve().then(fn).then(
        (value) => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            resolve(value);
          }
        },
        (err) => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            reject(err);
          }
        }
      );
    });
  }
  function readLocalStorage(key, defaultValue) {
    try {
      const raw = globalThis.localStorage?.getItem(key);
      if (raw === null || raw === void 0) return defaultValue;
      return JSON.parse(raw);
    } catch {
      return defaultValue;
    }
  }
  function writeLocalStorage(key, value) {
    try {
      if (value === void 0) {
        globalThis.localStorage?.removeItem(key);
        return;
      }
      const serialized = JSON.stringify(value);
      if (serialized !== void 0) {
        globalThis.localStorage?.setItem(key, serialized);
      }
    } catch {
    }
  }
  async function loadState(key, defaultValue) {
    const storage = getPillowfort()?.storage;
    if (storage?.get) {
      try {
        const value = await callHostStorage(
          storage,
          () => storage.get(key, defaultValue)
        );
        return value === null || value === void 0 ? defaultValue : value;
      } catch {
      }
    }
    return readLocalStorage(key, defaultValue);
  }
  async function saveState(key, value) {
    const storage = getPillowfort()?.storage;
    if (storage?.set) {
      try {
        return await callHostStorage(storage, () => storage.set(key, value));
      } catch {
      }
    }
    writeLocalStorage(key, value);
    return value;
  }
  function mirrorAutoSaveToLocalStorage(data, options) {
    if (data === void 0 || data === null) return;
    if (options.key) {
      writeLocalStorage(options.key, data);
    } else if (typeof data === "object" && !Array.isArray(data)) {
      for (const [k, v] of Object.entries(data)) {
        if (v !== void 0) writeLocalStorage(k, v);
      }
    }
  }
  async function persistAutoSaveResult(data, options) {
    if (data === void 0 || data === null) return;
    if (options.key) {
      await saveState(options.key, data);
    } else if (typeof data === "object" && !Array.isArray(data)) {
      await Promise.all(
        Object.entries(data).filter(([, v]) => v !== void 0).map(([k, v]) => saveState(k, v))
      );
    }
  }
  function registerAutoSave(callback, options = {}) {
    const storage = getPillowfort()?.storage;
    if (storage?.onAutoSave && !timedOutStorages.has(storage)) {
      return storage.onAutoSave(async (reason) => {
        const data = await callback(reason);
        if (timedOutStorages.has(storage)) {
          await persistAutoSaveResult(data, options);
          return void 0;
        }
        mirrorAutoSaveToLocalStorage(data, options);
        return data;
      }, options);
    }
    let disposed = false;
    const run = async (reason) => {
      if (disposed) return;
      try {
        const data = await callback(reason);
        await persistAutoSaveResult(data, options);
      } catch (error) {
        console.error("[web-kit] auto-save:", error);
      }
    };
    const abort = new AbortController();
    const listenerOpts = { signal: abort.signal };
    const doc = globalThis.document;
    const win = globalThis.window;
    doc?.addEventListener(
      "visibilitychange",
      () => {
        if (doc?.visibilityState === "hidden") void run("visibilitychange");
      },
      listenerOpts
    );
    win?.addEventListener("pagehide", () => void run("pagehide"), listenerOpts);
    const rawInterval = options.intervalMs ?? 1e4;
    let timer = null;
    if (Number.isFinite(rawInterval) && rawInterval > 0) {
      const clampedMs = Math.max(1e3, rawInterval);
      timer = setInterval(() => void run("interval"), clampedMs);
    }
    return () => {
      disposed = true;
      abort.abort();
      if (timer !== null) clearInterval(timer);
    };
  }

  // ../opt/pillowfort/web-kit/audio.ts
  function clamp01(v) {
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
  }
  async function readSavedMute(key) {
    const val = await loadState(key, null);
    return typeof val === "boolean" ? val : null;
  }
  function writeSavedMute(key, muted) {
    void saveState(key, muted);
  }
  function createAudio(options = {}) {
    let bgmVolume = clamp01(options.bgmVolume ?? 0.5);
    let sfxVolume = clamp01(options.sfxVolume ?? 0.8);
    let muted = Boolean(options.muted ?? false);
    const muteStorageKey = options.muteStorageKey;
    const defaultSfxMinGapMs = Math.max(0, options.defaultSfxMinGapMs ?? 40);
    const now = options.now ?? (() => performance.now());
    let ctx = null;
    let masterGain = null;
    let bgmGain = null;
    let sfxGain = null;
    let disposed = false;
    let muteExplicitlySet = false;
    const rawBytes = /* @__PURE__ */ new Map();
    const decoded = /* @__PURE__ */ new Map();
    const pendingLoads = /* @__PURE__ */ new Map();
    const registeredKeys = /* @__PURE__ */ new Set();
    const pendingDecodes = /* @__PURE__ */ new Map();
    const lastSfxAt = /* @__PURE__ */ new Map();
    let currentBgm = null;
    let pendingBgm = null;
    let loadingBgmKey = null;
    let bgmGeneration = 0;
    if (muteStorageKey) {
      void readSavedMute(muteStorageKey).then((saved) => {
        if (!disposed && !muteExplicitlySet && saved !== null) {
          muted = saved;
          syncGains();
        }
      });
    }
    function syncGains() {
      if (masterGain) masterGain.gain.value = muted ? 0 : 1;
      if (bgmGain) bgmGain.gain.value = bgmVolume;
      if (sfxGain) sfxGain.gain.value = sfxVolume;
    }
    function ensureContext() {
      if (disposed) return null;
      if (ctx) return ctx;
      const ctor = options.createContext ?? (() => {
        const AudioCtx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        if (!AudioCtx) throw new Error("AudioContext unavailable");
        return new AudioCtx();
      });
      try {
        ctx = ctor();
        masterGain = ctx.createGain();
        bgmGain = ctx.createGain();
        sfxGain = ctx.createGain();
        bgmGain.connect(masterGain);
        sfxGain.connect(masterGain);
        masterGain.connect(ctx.destination);
        syncGains();
        return ctx;
      } catch {
        ctx = null;
        return null;
      }
    }
    async function fetchBytes(url) {
      try {
        const res = await fetch(String(url));
        if (!res.ok) return null;
        return await res.arrayBuffer();
      } catch {
        return null;
      }
    }
    async function resolveBuffer(keyOrUrl) {
      if (disposed) return null;
      const cached = decoded.get(keyOrUrl);
      if (cached) return cached;
      const inflight = pendingDecodes.get(keyOrUrl);
      if (inflight) return inflight;
      const task = (async () => {
        try {
          const pendingLoad = pendingLoads.get(keyOrUrl);
          if (pendingLoad) {
            await pendingLoad;
            if (disposed) return null;
            const afterLoad = decoded.get(keyOrUrl);
            if (afterLoad) return afterLoad;
          }
          const audioCtx = ensureContext();
          if (!audioCtx) return null;
          let bytes = rawBytes.get(keyOrUrl);
          if (!bytes) {
            if (registeredKeys.has(keyOrUrl)) return null;
            const fetched = await fetchBytes(keyOrUrl);
            if (!fetched || disposed) return null;
            bytes = fetched;
          }
          const buf = await audioCtx.decodeAudioData(bytes.slice(0));
          if (disposed) return null;
          rawBytes.delete(keyOrUrl);
          decoded.set(keyOrUrl, buf);
          return buf;
        } catch {
          rawBytes.delete(keyOrUrl);
          return null;
        } finally {
          pendingDecodes.delete(keyOrUrl);
        }
      })();
      pendingDecodes.set(keyOrUrl, task);
      return task;
    }
    function stopBgm(fadeMs = 0) {
      bgmGeneration++;
      pendingBgm = null;
      loadingBgmKey = null;
      if (!currentBgm) return;
      const active = currentBgm;
      currentBgm = null;
      try {
        if (fadeMs > 0 && ctx && active.gain.gain.linearRampToValueAtTime) {
          const t = ctx.currentTime;
          active.gain.gain.cancelScheduledValues?.(t);
          active.gain.gain.setValueAtTime?.(active.gain.gain.value, t);
          active.gain.gain.linearRampToValueAtTime(0, t + fadeMs / 1e3);
          active.source.stop(t + fadeMs / 1e3);
        } else {
          active.source.stop();
        }
      } catch {
      }
    }
    function startBgmNow(key, opts, gen) {
      loadingBgmKey = key;
      void resolveBuffer(key).then((buffer) => {
        if (gen === bgmGeneration && loadingBgmKey === key) {
          loadingBgmKey = null;
        }
        if (disposed || gen !== bgmGeneration || !buffer || !ctx || !bgmGain) {
          return;
        }
        if (ctx.state === "suspended") {
          pendingBgm = { key, opts };
          return;
        }
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        const targetVol = clamp01(opts.volume ?? 1);
        source.buffer = buffer;
        source.loop = opts.loop ?? true;
        source.connect(gain);
        gain.connect(bgmGain);
        const fadeMs = Math.max(0, opts.fadeMs ?? 0);
        if (fadeMs > 0 && gain.gain.linearRampToValueAtTime) {
          const t = ctx.currentTime;
          gain.gain.setValueAtTime?.(0, t);
          gain.gain.linearRampToValueAtTime(targetVol, t + fadeMs / 1e3);
        } else {
          gain.gain.value = targetVol;
        }
        source.onended = () => {
          if (currentBgm?.source === source) {
            currentBgm = null;
          }
        };
        source.start();
        currentBgm = { key, source, gain };
      });
    }
    function playBgm(keyOrUrl, opts = {}) {
      if (disposed) return;
      if (currentBgm?.key === keyOrUrl || loadingBgmKey === keyOrUrl) return;
      stopBgm(opts.fadeMs ?? 0);
      const gen = ++bgmGeneration;
      const audioCtx = ensureContext();
      if (!audioCtx || audioCtx.state === "suspended") {
        pendingBgm = { key: keyOrUrl, opts };
        return;
      }
      startBgmNow(keyOrUrl, opts, gen);
    }
    async function unlock() {
      if (disposed) return;
      const audioCtx = ensureContext();
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") {
        try {
          await audioCtx.resume();
        } catch {
          return;
        }
      }
      if (audioCtx.state === "running") {
        abort.abort();
        if (pendingBgm && !disposed) {
          const { key, opts } = pendingBgm;
          pendingBgm = null;
          startBgmNow(key, opts, bgmGeneration);
        }
      }
    }
    const abort = new AbortController();
    const win = globalThis.window;
    if (win?.addEventListener) {
      const onGesture = () => {
        void unlock();
      };
      win.addEventListener("pointerdown", onGesture, { signal: abort.signal });
      win.addEventListener("keydown", onGesture, { signal: abort.signal });
    }
    return {
      get context() {
        return ctx;
      },
      get bgmGain() {
        return bgmGain;
      },
      get sfxGain() {
        return sfxGain;
      },
      unlock,
      async load(tracks) {
        if (disposed) return { loaded: [], failed: Object.keys(tracks) };
        const loaded = [];
        const failed = [];
        await Promise.all(
          Object.entries(tracks).map(([key, url]) => {
            registeredKeys.add(key);
            const task = (async () => {
              const bytes = await fetchBytes(url);
              if (!bytes || disposed) {
                failed.push(key);
                return;
              }
              if (ctx) {
                try {
                  const buf = await ctx.decodeAudioData(bytes.slice(0));
                  if (disposed) {
                    failed.push(key);
                    return;
                  }
                  decoded.set(key, buf);
                  loaded.push(key);
                  return;
                } catch {
                  failed.push(key);
                  return;
                }
              }
              rawBytes.set(key, bytes);
              loaded.push(key);
            })();
            const tracked = task.finally(() => {
              if (pendingLoads.get(key) === tracked) {
                pendingLoads.delete(key);
              }
            });
            pendingLoads.set(key, tracked);
            return tracked;
          })
        );
        return { loaded, failed };
      },
      playBgm,
      stopBgm,
      playSfx(keyOrUrl, opts = {}) {
        if (disposed || muted) return;
        const audioCtx = ensureContext();
        if (!audioCtx || audioCtx.state === "suspended" || !sfxGain) return;
        const minGap = opts.minGapMs ?? defaultSfxMinGapMs;
        const t = now();
        const prev = lastSfxAt.get(keyOrUrl);
        if (minGap > 0 && prev !== void 0 && t - prev < minGap) return;
        lastSfxAt.set(keyOrUrl, t);
        void resolveBuffer(keyOrUrl).then((buffer) => {
          if (disposed || muted || !buffer || !ctx || !sfxGain) return;
          const source = ctx.createBufferSource();
          const gain = ctx.createGain();
          source.buffer = buffer;
          const baseRate = opts.rate ?? 1;
          const jitter = opts.jitter ?? 0;
          if (source.playbackRate) {
            source.playbackRate.value = jitter > 0 ? Math.max(0.25, baseRate + (Math.random() * 2 - 1) * jitter) : baseRate;
          }
          gain.gain.value = clamp01(opts.volume ?? 1);
          source.connect(gain);
          gain.connect(sfxGain);
          source.start();
        });
      },
      setMuted(next) {
        muteExplicitlySet = true;
        muted = Boolean(next);
        syncGains();
        if (muteStorageKey) writeSavedMute(muteStorageKey, muted);
      },
      toggleMute() {
        muteExplicitlySet = true;
        muted = !muted;
        syncGains();
        if (muteStorageKey) writeSavedMute(muteStorageKey, muted);
        return muted;
      },
      isMuted: () => muted,
      setBgmVolume(volume) {
        bgmVolume = clamp01(volume);
        syncGains();
      },
      setSfxVolume(volume) {
        sfxVolume = clamp01(volume);
        syncGains();
      },
      dispose() {
        disposed = true;
        stopBgm();
        abort.abort();
        const toClose = ctx;
        ctx = null;
        masterGain = null;
        bgmGain = null;
        sfxGain = null;
        void toClose?.close?.().catch(() => {
        });
      }
    };
  }

  // src/audio.ts
  var GameAudio = class {
    audio;
    loaded = false;
    bgmPlaying = false;
    constructor() {
      this.audio = createAudio({
        bgmVolume: 0.38,
        sfxVolume: 0.65,
        muteStorageKey: "advent_rush_2026_muted",
        defaultSfxMinGapMs: 45
      });
    }
    async preload() {
      if (this.loaded) return;
      this.loaded = true;
      await this.audio.load({
        bgm: "assets/audio/bgm_advent_rush.mp3",
        star: "assets/audio/sfx_star_pickup.wav",
        day: "assets/audio/sfx_day_unlock.wav",
        powerup: "assets/audio/sfx_powerup.wav",
        shield: "assets/audio/sfx_swarm_shield.wav",
        wall: "assets/audio/sfx_wall_hit.wav",
        vortex: "assets/audio/sfx_vortex_drain.wav",
        victory: "assets/audio/sfx_victory.wav",
        gameover: "assets/audio/sfx_gameover.wav",
        click: "assets/audio/sfx_click.wav"
      });
    }
    unlockAndStartBgm() {
      this.audio.unlock();
      if (!this.bgmPlaying) {
        this.bgmPlaying = true;
        this.audio.playBgm("bgm", { loop: true, volume: 0.36, fadeMs: 450 });
      }
    }
    playSfx(key, opts) {
      this.audio.playSfx(key, opts);
    }
    toggleMute() {
      this.audio.toggleMute();
      return this.audio.isMuted();
    }
    isMuted() {
      return this.audio.isMuted();
    }
  };

  // src/ui.ts
  var GameUI = class {
    hudLayer;
    startModal;
    endModal;
    calendarGrid;
    dayCells = [];
    timerPill;
    timerVal;
    budgetFill;
    budgetText;
    scoreVal;
    comboBadge;
    daysCount;
    buffHelium;
    buffHeliumT;
    buffShield;
    buffShieldT;
    btnSwarmShield;
    swarmBtnSub;
    btnMute;
    startBestLine;
    endEyebrow;
    endTitle;
    endRank;
    endSubtitle;
    endScore;
    endDays;
    endBest;
    lastDaysFilled = 0;
    isTouch = false;
    constructor(callbacks) {
      this.hudLayer = document.getElementById("hud-layer");
      this.startModal = document.getElementById("start-modal");
      this.endModal = document.getElementById("end-modal");
      this.calendarGrid = document.getElementById("calendar-grid");
      this.timerPill = document.getElementById("hud-timer-pill");
      this.timerVal = document.getElementById("hud-timer");
      this.budgetFill = document.getElementById("hud-budget-fill");
      this.budgetText = document.getElementById("hud-budget-text");
      this.scoreVal = document.getElementById("hud-score");
      this.comboBadge = document.getElementById("hud-combo");
      this.daysCount = document.getElementById("hud-days-count");
      this.buffHelium = document.getElementById("buff-helium");
      this.buffHeliumT = document.getElementById("buff-helium-t");
      this.buffShield = document.getElementById("buff-shield");
      this.buffShieldT = document.getElementById("buff-shield-t");
      this.btnSwarmShield = document.getElementById("btn-swarm-shield");
      this.swarmBtnSub = document.getElementById("swarm-btn-sub");
      this.btnMute = document.getElementById("btn-mute");
      this.startBestLine = document.getElementById("start-best-line");
      this.endEyebrow = document.getElementById("end-eyebrow");
      this.endTitle = document.getElementById("end-title");
      this.endRank = document.getElementById("end-rank");
      this.endSubtitle = document.getElementById("end-subtitle");
      this.endScore = document.getElementById("end-score");
      this.endDays = document.getElementById("end-days");
      this.endBest = document.getElementById("end-best");
      this.isTouch = window.matchMedia("(pointer: coarse)").matches;
      const controlsHint = document.getElementById("controls-hint");
      if (controlsHint && this.isTouch) {
        controlsHint.textContent = "Drag anywhere to fly \xB7 Tap SWARM SHIELD to clear vortexes!";
      }
      this.calendarGrid.innerHTML = "";
      for (let day = 1; day <= 25; day++) {
        const cell = document.createElement("div");
        cell.className = day === 25 ? "cal-day day-25" : "cal-day";
        cell.textContent = String(day);
        this.calendarGrid.appendChild(cell);
        this.dayCells.push(cell);
      }
      const btnStart = document.getElementById("btn-start");
      const btnReplay = document.getElementById("btn-replay");
      btnStart.addEventListener("click", (e) => {
        e.stopPropagation();
        callbacks.onStart();
      });
      btnReplay.addEventListener("click", (e) => {
        e.stopPropagation();
        callbacks.onReplay();
      });
      this.btnSwarmShield.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        callbacks.onSwarmShield();
      });
      this.btnMute.addEventListener("click", (e) => {
        e.stopPropagation();
        const muted = callbacks.onToggleMute();
        this.setMuteLabel(muted);
      });
    }
    setMuteLabel(muted) {
      this.btnMute.textContent = muted ? "MUTED" : "SFX ON";
    }
    setBestScore(highScore) {
      this.startBestLine.textContent = `BEST SCORE: ${Math.floor(highScore).toLocaleString()}`;
    }
    getCalendarCellCenter(dayIndexZeroBased) {
      const idx = Math.max(0, Math.min(24, dayIndexZeroBased));
      const el = this.dayCells[idx];
      if (!el) return { x: window.innerWidth * 0.5, y: 60 };
      const rect = el.getBoundingClientRect();
      if (rect.width === 0) return { x: window.innerWidth * 0.5, y: 60 };
      return { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
    }
    getHudTopClearance() {
      const topEl = this.hudLayer.querySelector(".hud-top");
      if (!topEl || this.hudLayer.classList.contains("hidden")) {
        return Math.max(108, Math.round(window.innerHeight * 0.16));
      }
      const rect = topEl.getBoundingClientRect();
      return Math.max(96, Math.ceil(rect.bottom + 12));
    }
    sync(state) {
      const isPlaying = state.screen === "playing";
      this.hudLayer.classList.toggle("hidden", !isPlaying);
      this.startModal.classList.toggle("hidden", state.screen !== "title");
      this.endModal.classList.toggle("hidden", state.screen !== "victory" && state.screen !== "gameover");
      this.setBestScore(state.highScore);
      if (isPlaying) {
        this.timerVal.textContent = `${Math.max(0, state.timeLeft).toFixed(1)}s`;
        this.timerPill.classList.toggle("urgent", state.timeLeft <= 15);
        const budgetPct = Math.max(0, Math.min(100, Math.round(state.budget)));
        this.budgetFill.style.width = `${budgetPct}%`;
        this.budgetFill.classList.toggle("low", budgetPct <= 30);
        this.budgetText.textContent = `${budgetPct}%`;
        this.scoreVal.textContent = Math.floor(state.score).toLocaleString();
        this.daysCount.textContent = `${state.daysFilled}/${state.totalDays}`;
        if (state.combo >= 2) {
          this.comboBadge.textContent = `x${state.combo} COMBO`;
          this.comboBadge.classList.add("active");
        } else {
          this.comboBadge.classList.remove("active");
        }
        if (state.heliumTime > 0) {
          this.buffHelium.classList.add("active");
          this.buffHeliumT.textContent = `${state.heliumTime.toFixed(1)}s`;
        } else {
          this.buffHelium.classList.remove("active");
        }
        if (state.shieldTime > 0) {
          this.buffShield.classList.add("active");
          this.buffShieldT.textContent = `${state.shieldTime.toFixed(1)}s`;
        } else {
          this.buffShield.classList.remove("active");
        }
        const keyHint = this.isTouch ? "TAP" : "[SPACE]";
        this.swarmBtnSub.textContent = `BEES: ${state.swarmCount} \xB7 ${keyHint}`;
        this.btnSwarmShield.classList.toggle("disabled", state.swarmCount <= 0);
        this.btnSwarmShield.disabled = state.swarmCount <= 0;
        for (let i = 0; i < 25; i++) {
          const cell = this.dayCells[i];
          const filled = i < state.daysFilled;
          cell.classList.toggle("filled", filled);
          if (filled && i >= this.lastDaysFilled) {
            cell.classList.remove("pop");
            void cell.offsetWidth;
            cell.classList.add("pop");
          }
        }
        this.lastDaysFilled = state.daysFilled;
      } else {
        if (state.screen === "title") {
          this.lastDaysFilled = 0;
          for (const cell of this.dayCells) {
            cell.classList.remove("filled", "pop");
          }
        } else if (state.screen === "victory") {
          this.endEyebrow.textContent = "FESTIVE VICTORY!";
          this.endTitle.textContent = "DEC 25 UNLOCKED!";
          this.endRank.textContent = state.rank || "RANK S \xB7 GOLDEN QUEEN";
          this.endRank.classList.remove("hidden");
          this.endSubtitle.textContent = `All 25 Advent days filled with ${state.timeLeft.toFixed(1)}s left and ${Math.round(state.budget)}% budget!`;
          this.endScore.textContent = Math.floor(state.score).toLocaleString();
          this.endDays.textContent = `${state.daysFilled}/25`;
          this.endBest.textContent = Math.floor(state.highScore).toLocaleString();
        } else if (state.screen === "gameover") {
          this.endEyebrow.textContent = state.gameOverReason === "budget" ? "RUNAWAY STUDIO DRAIN" : "OUT OF TIME";
          this.endTitle.textContent = state.gameOverReason === "budget" ? "BUDGET DEPLETED!" : "DEC 25 PASSED!";
          this.endRank.classList.add("hidden");
          this.endSubtitle.textContent = state.gameOverReason === "budget" ? "The Runaway Studio vortexes drained your budget! Use Swarm Shield to clear them!" : "So close! Grab Helium Balloons and Swarm Bells to fill all 25 days faster!";
          this.endScore.textContent = Math.floor(state.score).toLocaleString();
          this.endDays.textContent = `${state.daysFilled}/25`;
          this.endBest.textContent = Math.floor(state.highScore).toLocaleString();
        }
      }
    }
  };

  // src/storage.ts
  var STORAGE_KEY = "advent_rush_2026_records";
  var DEFAULT_SAVE = {
    schemaVersion: 1,
    highScore: 0,
    bestTimeLeft: 0,
    totalVictories: 0,
    bestRank: ""
  };
  var cachedSave = { ...DEFAULT_SAVE };
  async function hydrateRecords() {
    const raw = await loadState(STORAGE_KEY, DEFAULT_SAVE);
    cachedSave = {
      schemaVersion: 1,
      highScore: Number.isFinite(raw?.highScore) ? Math.max(0, Math.floor(raw.highScore)) : 0,
      bestTimeLeft: Number.isFinite(raw?.bestTimeLeft) ? Math.max(0, raw.bestTimeLeft) : 0,
      totalVictories: Number.isFinite(raw?.totalVictories) ? Math.max(0, Math.floor(raw.totalVictories)) : 0,
      bestRank: typeof raw?.bestRank === "string" ? raw.bestRank : ""
    };
    return cachedSave;
  }
  function getRecords() {
    return cachedSave;
  }
  async function recordRunResult(score, victory, timeLeft, rank) {
    const updated = {
      ...cachedSave,
      highScore: Math.max(cachedSave.highScore, Math.floor(score)),
      bestTimeLeft: victory ? Math.max(cachedSave.bestTimeLeft, Math.round(timeLeft * 10) / 10) : cachedSave.bestTimeLeft,
      totalVictories: cachedSave.totalVictories + (victory ? 1 : 0),
      bestRank: victory && rank ? rank : cachedSave.bestRank
    };
    cachedSave = updated;
    await saveState(STORAGE_KEY, updated);
    return updated;
  }
  function initAutoSave() {
    return registerAutoSave(() => ({ [STORAGE_KEY]: cachedSave }), {
      intervalMs: 15e3
    });
  }

  // src/scenes/BootScene.ts
  var import_phaser = __toESM(require_phaser_global_shim());
  var BootScene = class extends import_phaser.default.Scene {
    constructor() {
      super({ key: "BootScene" });
    }
    preload() {
      this.load.image("winter_sky", "assets/backgrounds/winter_sky.png");
      this.load.image("queen_bee_static", "assets/sprites/queen_bee.png");
      this.load.image("helper_bee_static", "assets/sprites/helper_bee.png");
      this.load.image("draft_star", "assets/sprites/draft_star.png");
      this.load.image("helium_balloon", "assets/sprites/helium_balloon.png");
      this.load.image("swarm_bell", "assets/sprites/swarm_bell.png");
      this.load.image("honey_shield", "assets/sprites/honey_shield.png");
      this.load.image("star_burst", "assets/sprites/star_burst.png");
      this.load.image("rate_limit_wall", "assets/sprites/rate_limit_wall.png");
      this.load.image("studio_vortex_static", "assets/sprites/studio_vortex.png");
      this.load.pack("queen_fly_pack", "assets/queen_fly/pack.json");
      this.load.pack("queen_hurt_pack", "assets/queen_hurt/pack.json");
      this.load.pack("helper_fly_pack", "assets/helper_fly/pack.json");
      this.load.pack("vortex_spin_pack", "assets/vortex_spin/pack.json");
    }
    create() {
      this.createParticleTextures();
      this.scene.start("GameScene");
    }
    createParticleTextures() {
      if (!this.textures.exists("pt_sparkle")) {
        const g = this.make.graphics({ x: 0, y: 0 });
        g.fillStyle(16777215, 1);
        g.fillCircle(8, 8, 3);
        g.fillRect(7, 1, 2, 14);
        g.fillRect(1, 7, 14, 2);
        g.generateTexture("pt_sparkle", 16, 16);
        g.destroy();
      }
      if (!this.textures.exists("pt_snow")) {
        const g = this.make.graphics({ x: 0, y: 0 });
        g.fillStyle(16777215, 1);
        g.fillCircle(6, 6, 5);
        g.generateTexture("pt_snow", 12, 12);
        g.destroy();
      }
      if (!this.textures.exists("pt_glow")) {
        const g = this.make.graphics({ x: 0, y: 0 });
        g.fillStyle(16769149, 0.25);
        g.fillCircle(32, 32, 30);
        g.fillStyle(16774338, 0.6);
        g.fillCircle(32, 32, 18);
        g.fillStyle(16777215, 1);
        g.fillCircle(32, 32, 8);
        g.generateTexture("pt_glow", 64, 64);
        g.destroy();
      }
      if (!this.textures.exists("pt_sky_sparkle")) {
        const g = this.make.graphics({ x: 0, y: 0 });
        g.fillStyle(16777215, 0.14);
        g.fillCircle(16, 16, 11);
        g.fillStyle(16777215, 0.28);
        g.fillCircle(16, 16, 6);
        g.fillStyle(16777215, 0.92);
        g.fillTriangle(16, 1, 14, 16, 18, 16);
        g.fillTriangle(16, 31, 14, 16, 18, 16);
        g.fillTriangle(1, 16, 16, 14, 16, 18);
        g.fillTriangle(31, 16, 16, 14, 16, 18);
        g.fillStyle(16777215, 0.45);
        g.fillTriangle(8, 8, 15, 16, 16, 15);
        g.fillTriangle(24, 8, 17, 16, 16, 15);
        g.fillTriangle(8, 24, 15, 16, 16, 17);
        g.fillTriangle(24, 24, 17, 16, 16, 17);
        g.fillStyle(16777215, 1);
        g.fillCircle(16, 16, 2.4);
        g.generateTexture("pt_sky_sparkle", 32, 32);
        g.destroy();
      }
      if (!this.textures.exists("pt_sky_glint")) {
        const g = this.make.graphics({ x: 0, y: 0 });
        g.fillStyle(16777215, 0.24);
        g.fillCircle(8, 8, 5);
        g.fillStyle(16777215, 0.9);
        g.fillRect(7, 2, 2, 12);
        g.fillRect(2, 7, 12, 2);
        g.fillStyle(16777215, 1);
        g.fillCircle(8, 8, 1.8);
        g.generateTexture("pt_sky_glint", 16, 16);
        g.destroy();
      }
      if (!this.textures.exists("pt_sky_mote")) {
        const g = this.make.graphics({ x: 0, y: 0 });
        g.fillStyle(16777215, 0.14);
        g.fillCircle(8, 8, 7);
        g.fillStyle(16777215, 0.42);
        g.fillCircle(8, 8, 4);
        g.fillStyle(16777215, 0.95);
        g.fillCircle(8, 8, 1.8);
        g.generateTexture("pt_sky_mote", 16, 16);
        g.destroy();
      }
    }
  };

  // src/scenes/GameScene.ts
  var import_phaser2 = __toESM(require_phaser_global_shim());
  var TOTAL_DAYS = 25;
  var RUN_DURATION = 75;
  var MAX_HELPERS = 8;
  var GameScene = class extends import_phaser2.default.Scene {
    audio;
    ui;
    bgTile;
    skySparkles = [];
    snowFlakes = [];
    queen;
    queenAura;
    queenVel = { x: 0, y: 0 };
    queenHurtTimer = 0;
    queenInvulnTimer = 0;
    queenHasAnim = false;
    queenHurtAnim = false;
    helperHasAnim = false;
    vortexHasAnim = false;
    helpers = [];
    stars = [];
    powerUps = [];
    walls = [];
    vortexes = [];
    // Run state
    screen = "title";
    score = 0;
    daysFilled = 0;
    timeLeft = RUN_DURATION;
    budget = 100;
    combo = 0;
    comboTimer = 0;
    heliumTime = 0;
    shieldTime = 0;
    gameOverReason;
    rank = "";
    // Spawners
    starSpawnTimer = 0.6;
    wallSpawnTimer = 2.4;
    vortexSpawnTimer = 3.2;
    powerUpSpawnTimer = 5;
    fireworkTimer = 0;
    vortexSfxCooldown = 0;
    elapsed = 0;
    scrollSpeed = 140;
    // Input state
    cursors;
    keys;
    pointerTarget = { x: 0, y: 0, active: false };
    gamepadShieldWasDown = false;
    playTopY = 112;
    resizeHandler;
    constructor() {
      super({ key: "GameScene" });
    }
    init() {
      this.audio = this.registry.get("audio");
      this.ui = this.registry.get("ui");
      this.skySparkles = [];
      this.snowFlakes = [];
      this.helpers = [];
      this.stars = [];
      this.powerUps = [];
      this.walls = [];
      this.vortexes = [];
      this.screen = "title";
      this.score = 0;
      this.daysFilled = 0;
      this.timeLeft = RUN_DURATION;
      this.budget = 100;
      this.combo = 0;
      this.comboTimer = 0;
      this.heliumTime = 0;
      this.shieldTime = 0;
      this.queenHurtTimer = 0;
      this.queenInvulnTimer = 0;
      this.gameOverReason = void 0;
      this.rank = "";
      this.elapsed = 0;
      this.pointerTarget = { x: 0, y: 0, active: false };
    }
    create() {
      this.queenHasAnim = this.anims.exists("queen_fly");
      this.queenHurtAnim = this.anims.exists("queen_hurt");
      this.helperHasAnim = this.anims.exists("helper_fly");
      this.vortexHasAnim = this.anims.exists("vortex_spin");
      const { width, height } = this.scale;
      this.bgTile = this.add.tileSprite(0, 0, width, height, "winter_sky").setOrigin(0, 0).setDepth(0);
      this.updateBgScale();
      this.createSkySparkles();
      this.createSnowLayer();
      this.queenAura = this.add.graphics().setDepth(9);
      this.queen = this.createQueenSprite(width * 0.24, height * 0.54);
      this.queen.setDepth(10);
      this.spawnHelperBees(2);
      this.setupInput();
      this.updateLayout();
      this.resizeHandler = () => this.updateLayout();
      this.scale.on("resize", this.resizeHandler);
      this.events.once("shutdown", () => {
        if (this.resizeHandler) {
          this.scale.off("resize", this.resizeHandler);
        }
      });
      this.registry.set("activeGameScene", this);
      if (this.registry.get("pendingStart")) {
        this.registry.set("pendingStart", false);
        this.startRun();
      } else {
        this.syncUI();
      }
    }
    getAnimOrigin(animKey) {
      const meta = this.cache.json.get(`${animKey}__anims`);
      if (meta?.origin && meta.origin.length === 2) {
        return [meta.origin[0], meta.origin[1]];
      }
      return [0.5, 0.5];
    }
    createQueenSprite(x, y) {
      if (this.queenHasAnim) {
        const s2 = this.add.sprite(x, y, "queen_fly__f000");
        const [ox, oy] = this.getAnimOrigin("queen_fly");
        s2.setOrigin(ox, oy);
        s2.play("queen_fly");
        return s2;
      }
      const s = this.add.sprite(x, y, "queen_bee_static");
      s.setOrigin(0.5, 0.5);
      s.setScale(76 / 512);
      return s;
    }
    createHelperSprite(x, y) {
      if (this.helperHasAnim) {
        const s2 = this.add.sprite(x, y, "helper_fly__f000");
        const [ox, oy] = this.getAnimOrigin("helper_fly");
        s2.setOrigin(ox, oy);
        s2.play("helper_fly");
        return s2;
      }
      const s = this.add.sprite(x, y, "helper_bee_static");
      s.setOrigin(0.5, 0.5);
      s.setScale(44 / 256);
      return s;
    }
    createSkySparkles() {
      const { width, height } = this.scale;
      const coolPalette = [16120575, 14413567, 12769535, 10221288, 12120806, 14077183];
      const warmPalette = [16774870, 16771496, 16642768];
      const addSparkle = (texture, nx, ny, tint, baseScale, minAlpha, maxAlpha, twinkleSpeed, sharpness, parallax, floatAmp, floatSpeed, rotSpeed) => {
        const sprite = this.add.image(nx * width, ny * height, texture).setDepth(1).setBlendMode(import_phaser2.default.BlendModes.ADD).setTint(tint).setScale(baseScale).setAlpha(maxAlpha);
        this.skySparkles.push({
          sprite,
          nx,
          ny,
          parallax,
          baseScale,
          minAlpha,
          maxAlpha,
          twinkleSpeed,
          twinklePhase: import_phaser2.default.Math.FloatBetween(0, Math.PI * 2),
          sharpness,
          floatAmp,
          floatSpeed,
          rotSpeed
        });
      };
      const crossCount = 38;
      for (let i = 0; i < crossCount; i++) {
        const nx = (i + import_phaser2.default.Math.FloatBetween(0.08, 0.92)) / crossCount;
        const inUpperBand = i % 6 !== 0;
        const ny = inUpperBand ? import_phaser2.default.Math.FloatBetween(0.04, 0.35) : import_phaser2.default.Math.FloatBetween(0.35, 0.48);
        const useWarm = Math.random() < 0.35;
        const palette = useWarm ? warmPalette : coolPalette;
        const tint = palette[import_phaser2.default.Math.Between(0, palette.length - 1)];
        addSparkle(
          "pt_sky_sparkle",
          nx,
          ny,
          tint,
          import_phaser2.default.Math.FloatBetween(0.45, 0.92),
          import_phaser2.default.Math.FloatBetween(0.28, 0.46),
          import_phaser2.default.Math.FloatBetween(0.82, 1),
          import_phaser2.default.Math.FloatBetween(1.6, 3.4),
          import_phaser2.default.Math.FloatBetween(1.2, 2),
          import_phaser2.default.Math.FloatBetween(0.12, 0.26),
          import_phaser2.default.Math.FloatBetween(1, 3.5),
          import_phaser2.default.Math.FloatBetween(0.7, 1.4),
          import_phaser2.default.Math.FloatBetween(-0.22, 0.22)
        );
      }
      const glintCount = 42;
      for (let i = 0; i < glintCount; i++) {
        const nx = (i + import_phaser2.default.Math.FloatBetween(0.05, 0.95)) / glintCount;
        const inUpperBand = i % 5 !== 0;
        const ny = inUpperBand ? import_phaser2.default.Math.FloatBetween(0.03, 0.37) : import_phaser2.default.Math.FloatBetween(0.37, 0.52);
        const useWarm = Math.random() < 0.3;
        const palette = useWarm ? warmPalette : coolPalette;
        const tint = palette[import_phaser2.default.Math.Between(0, palette.length - 1)];
        addSparkle(
          "pt_sky_glint",
          nx,
          ny,
          tint,
          import_phaser2.default.Math.FloatBetween(0.42, 0.88),
          import_phaser2.default.Math.FloatBetween(0.24, 0.42),
          import_phaser2.default.Math.FloatBetween(0.74, 0.98),
          import_phaser2.default.Math.FloatBetween(2, 4.2),
          import_phaser2.default.Math.FloatBetween(1.1, 1.9),
          import_phaser2.default.Math.FloatBetween(0.08, 0.18),
          0,
          0,
          0
        );
      }
      const moteCount = 28;
      for (let i = 0; i < moteCount; i++) {
        const nx = (i + import_phaser2.default.Math.FloatBetween(0.08, 0.92)) / moteCount;
        const ny = import_phaser2.default.Math.FloatBetween(0.07, 0.35);
        const tint = coolPalette[import_phaser2.default.Math.Between(0, coolPalette.length - 1)];
        addSparkle(
          "pt_sky_mote",
          nx,
          ny,
          tint,
          import_phaser2.default.Math.FloatBetween(0.48, 0.98),
          import_phaser2.default.Math.FloatBetween(0.2, 0.36),
          import_phaser2.default.Math.FloatBetween(0.58, 0.85),
          import_phaser2.default.Math.FloatBetween(1.1, 2.3),
          1.1,
          import_phaser2.default.Math.FloatBetween(0.18, 0.32),
          import_phaser2.default.Math.FloatBetween(3, 7.5),
          import_phaser2.default.Math.FloatBetween(0.6, 1.3),
          0
        );
      }
    }
    createSnowLayer() {
      const { width, height } = this.scale;
      const count = 36;
      for (let i = 0; i < count; i++) {
        const img = this.add.image(import_phaser2.default.Math.Between(0, width), import_phaser2.default.Math.Between(0, height), "pt_snow").setDepth(2).setAlpha(import_phaser2.default.Math.FloatBetween(0.25, 0.72)).setScale(import_phaser2.default.Math.FloatBetween(0.35, 0.95));
        this.snowFlakes.push({
          sprite: img,
          vx: import_phaser2.default.Math.FloatBetween(-45, -18),
          vy: import_phaser2.default.Math.FloatBetween(22, 56),
          swayPhase: import_phaser2.default.Math.FloatBetween(0, Math.PI * 2)
        });
      }
    }
    setupInput() {
      if (this.input.keyboard) {
        this.cursors = this.input.keyboard.createCursorKeys();
        this.keys = {
          W: this.input.keyboard.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.W),
          A: this.input.keyboard.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.A),
          S: this.input.keyboard.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.S),
          D: this.input.keyboard.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.D),
          SPACE: this.input.keyboard.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.SPACE),
          SHIFT: this.input.keyboard.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.SHIFT),
          ENTER: this.input.keyboard.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.ENTER),
          M: this.input.keyboard.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.M)
        };
        this.keys.SPACE.on("down", () => {
          if (this.screen === "playing") {
            this.triggerSwarmShield();
          } else if (this.screen === "title" || this.screen === "victory" || this.screen === "gameover") {
            this.startRun();
          }
        });
        this.keys.SHIFT.on("down", () => {
          if (this.screen === "playing") {
            this.triggerSwarmShield();
          }
        });
        this.keys.ENTER.on("down", () => {
          if (this.screen !== "playing") {
            this.startRun();
          }
        });
        this.keys.M.on("down", () => {
          const muted = this.audio.toggleMute();
          this.ui.setMuteLabel(muted);
        });
      }
      this.input.on("pointerdown", (pointer) => {
        if (this.screen === "playing") {
          this.audio.unlockAndStartBgm();
          this.pointerTarget.x = pointer.x;
          this.pointerTarget.y = pointer.y;
          this.pointerTarget.active = true;
        }
      });
      this.input.on("pointermove", (pointer) => {
        if (this.screen === "playing" && (pointer.isDown || !pointer.wasTouch)) {
          this.pointerTarget.x = pointer.x;
          this.pointerTarget.y = pointer.y;
          this.pointerTarget.active = true;
        }
      });
      this.input.on("pointerup", (pointer) => {
        if (pointer.wasTouch) {
          this.pointerTarget.active = false;
        }
      });
    }
    updateBgScale() {
      if (!this.bgTile) return;
      const { width, height } = this.scale;
      this.bgTile.setSize(width, height);
      const texH = 1024;
      const scaleY = height / texH;
      this.bgTile.setTileScale(scaleY, scaleY);
    }
    updateLayout() {
      this.updateBgScale();
      const { width, height } = this.scale;
      for (const sp of this.skySparkles) {
        sp.sprite.setPosition(sp.nx * width, sp.ny * height);
      }
      this.playTopY = Math.min(height * 0.34, Math.max(96, this.ui.getHudTopClearance()));
      if (this.queen) {
        this.queen.x = import_phaser2.default.Math.Clamp(this.queen.x, 42, width - 42);
        this.queen.y = import_phaser2.default.Math.Clamp(this.queen.y, this.playTopY + 24, height - 40);
      }
    }
    startRun() {
      this.audio.unlockAndStartBgm();
      this.audio.playSfx("click", { volume: 0.7 });
      this.clearPlayfield();
      this.screen = "playing";
      this.score = 0;
      this.daysFilled = 0;
      this.timeLeft = RUN_DURATION;
      this.budget = 100;
      this.combo = 0;
      this.comboTimer = 0;
      this.heliumTime = 0;
      this.shieldTime = 0;
      this.queenHurtTimer = 0;
      this.queenInvulnTimer = 0.8;
      this.gameOverReason = void 0;
      this.rank = "";
      this.starSpawnTimer = 0.35;
      this.wallSpawnTimer = 2;
      this.vortexSpawnTimer = 2.8;
      this.powerUpSpawnTimer = 4.5;
      const { width, height } = this.scale;
      this.queen.setPosition(width * 0.22, Math.max(this.playTopY + 60, height * 0.56));
      this.queen.clearTint().setTintMode(import_phaser2.default.TintModes.MULTIPLY);
      this.queen.setAlpha(1);
      if (this.queenHasAnim) {
        const [ox, oy] = this.getAnimOrigin("queen_fly");
        this.queen.setOrigin(ox, oy);
        this.queen.play("queen_fly", true);
      }
      this.spawnHelperBees(2);
      this.syncUI();
      this.updateLayout();
      for (let i = 0; i < 3; i++) {
        this.spawnDraftStar(width * (0.68 + i * 0.12), import_phaser2.default.Math.Between(this.playTopY + 50, height - 80), false);
      }
    }
    clearPlayfield() {
      for (const h of this.helpers) h.sprite.destroy();
      this.helpers = [];
      for (const s of this.stars) {
        s.sprite.destroy();
        s.glow.destroy();
      }
      this.stars = [];
      for (const p of this.powerUps) {
        p.sprite.destroy();
        p.halo.destroy();
        p.label.destroy();
      }
      this.powerUps = [];
      for (const w of this.walls) {
        w.sprite.destroy();
        w.badge.destroy();
      }
      this.walls = [];
      for (const v of this.vortexes) {
        v.sprite.destroy();
        v.aura.destroy();
      }
      this.vortexes = [];
    }
    spawnHelperBees(count) {
      for (let i = 0; i < count; i++) {
        if (this.helpers.length >= MAX_HELPERS) break;
        const idx = this.helpers.length;
        const hx = this.queen.x - 44 - idx * 18;
        const hy = this.queen.y + (idx % 2 === 0 ? -24 : 24);
        const sprite = this.createHelperSprite(hx, hy).setDepth(9);
        this.helpers.push({
          sprite,
          orbitAngle: idx * 1.15,
          slotIndex: idx,
          targetStar: null
        });
        this.burstSparkles(hx, hy, 16765286, 8);
      }
    }
    triggerSwarmShield() {
      if (this.screen !== "playing" || this.helpers.length <= 0) return false;
      const sacrificed = this.helpers.pop();
      const sx = this.queen.x;
      const sy = this.queen.y;
      sacrificed.sprite.destroy();
      this.audio.playSfx("shield", { volume: 0.85 });
      navigator.vibrate?.(25);
      const ring = this.add.circle(sx, sy, 28, 16765286, 0.28).setDepth(15);
      ring.setStrokeStyle(5, 16774338, 1);
      this.tweens.add({
        targets: ring,
        scale: 12,
        alpha: 0,
        duration: 420,
        ease: "Cubic.easeOut",
        onComplete: () => ring.destroy()
      });
      this.burstSparkles(sx, sy, 16769149, 22);
      this.cameras.main.shake(140, 6e-3);
      const clearRadius = 380;
      let cleared = 0;
      for (let i = this.vortexes.length - 1; i >= 0; i--) {
        const v = this.vortexes[i];
        const dist = import_phaser2.default.Math.Distance.Between(sx, sy, v.sprite.x, v.sprite.y);
        if (dist <= clearRadius) {
          this.burstSparkles(v.sprite.x, v.sprite.y, 13073919, 16);
          this.spawnFloatingText(v.sprite.x, v.sprite.y - 16, "VORTEX CLEARED! +150", "#7ef2d4");
          v.sprite.destroy();
          v.aura.destroy();
          this.vortexes.splice(i, 1);
          cleared++;
        }
      }
      if (cleared > 0) {
        const mult = this.heliumTime > 0 ? 2 : 1;
        this.score += cleared * 150 * mult;
      } else {
        this.spawnFloatingText(sx, sy - 38, "SWARM SHIELD!", "#fff1a8");
      }
      this.queenInvulnTimer = Math.max(this.queenInvulnTimer, 1);
      this.syncUI();
      return true;
    }
    getSnapshot() {
      return {
        screen: this.screen,
        score: Math.floor(this.score),
        highScore: Math.max(getRecords().highScore, Math.floor(this.score)),
        daysFilled: this.daysFilled,
        totalDays: TOTAL_DAYS,
        timeLeft: Math.round(this.timeLeft * 10) / 10,
        budget: Math.round(this.budget),
        combo: this.combo,
        swarmCount: this.helpers.length,
        heliumTime: Math.round(this.heliumTime * 10) / 10,
        shieldTime: Math.round(this.shieldTime * 10) / 10,
        lives: Math.max(0, Math.ceil(this.budget / 25)),
        player: {
          x: Math.round(this.queen?.x ?? 0),
          y: Math.round(this.queen?.y ?? 0)
        },
        gameOverReason: this.gameOverReason,
        rank: this.rank
      };
    }
    update(_time, deltaMs) {
      const dt = Math.min(0.05, deltaMs / 1e3);
      this.elapsed += dt;
      const speedFactor = this.screen === "playing" ? this.heliumTime > 0 ? 1.55 : 1 : 0.45;
      this.bgTile.tilePositionX += this.scrollSpeed * speedFactor * dt;
      this.updateSkySparkles(dt, speedFactor);
      this.updateSnow(dt);
      if (this.screen === "title") {
        const { width, height } = this.scale;
        const demoX = width * 0.22 + Math.sin(this.elapsed * 1.1) * 32;
        const demoY = height * 0.56 + Math.sin(this.elapsed * 2.3) * 26;
        this.queen.setPosition(demoX, demoY);
        this.queen.setRotation(Math.cos(this.elapsed * 2.3) * 0.08);
        this.updateHelpers(dt, false);
        this.drawQueenAura();
        return;
      }
      if (this.screen === "victory") {
        const { width, height } = this.scale;
        const cx = width * 0.5 + Math.cos(this.elapsed * 1.5) * Math.min(200, width * 0.24);
        const cy = height * 0.52 + Math.sin(this.elapsed * 3) * 48;
        this.queen.setPosition(cx, cy);
        this.queen.setRotation(Math.cos(this.elapsed * 3) * 0.14);
        this.updateHelpers(dt, false);
        this.drawQueenAura();
        this.fireworkTimer -= dt;
        if (this.fireworkTimer <= 0) {
          this.fireworkTimer = import_phaser2.default.Math.FloatBetween(0.35, 0.75);
          this.launchFirework();
        }
        return;
      }
      if (this.screen === "gameover") {
        this.updateHelpers(dt, false);
        this.drawQueenAura();
        return;
      }
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }
      if (this.heliumTime > 0) this.heliumTime = Math.max(0, this.heliumTime - dt);
      if (this.shieldTime > 0) this.shieldTime = Math.max(0, this.shieldTime - dt);
      if (this.queenHurtTimer > 0) this.queenHurtTimer = Math.max(0, this.queenHurtTimer - dt);
      if (this.queenInvulnTimer > 0) this.queenInvulnTimer = Math.max(0, this.queenInvulnTimer - dt);
      if (this.vortexSfxCooldown > 0) this.vortexSfxCooldown -= dt;
      this.updateQueenMovement(dt);
      this.updateHelpers(dt, true);
      this.drawQueenAura();
      this.updateSpawners(dt);
      this.updateStars(dt);
      this.updatePowerUps(dt);
      this.updateWalls(dt);
      this.updateVortexes(dt);
      if (this.budget <= 0) {
        this.finishRun(false, "budget");
        return;
      }
      if (this.timeLeft <= 0 && this.daysFilled < TOTAL_DAYS) {
        this.finishRun(false, "time");
        return;
      }
      this.syncUI();
    }
    updateSkySparkles(dt, speedFactor) {
      const { width, height } = this.scale;
      const invW = width > 0 ? 1 / width : 0;
      const baseDrift = this.scrollSpeed * speedFactor * dt;
      for (const sp of this.skySparkles) {
        sp.nx -= baseDrift * sp.parallax * invW;
        if (sp.nx < -0.02) {
          sp.nx += 1.04;
        }
        const rawWave = 0.5 + 0.5 * Math.sin(this.elapsed * sp.twinkleSpeed + sp.twinklePhase);
        const twinkle = Math.pow(rawWave, sp.sharpness);
        const alpha = sp.minAlpha + (sp.maxAlpha - sp.minAlpha) * twinkle;
        const scale = sp.baseScale * (0.68 + 0.52 * twinkle);
        const yOffset = sp.floatAmp > 0 ? Math.sin(this.elapsed * sp.floatSpeed + sp.twinklePhase) * sp.floatAmp : 0;
        sp.sprite.setPosition(sp.nx * width, sp.ny * height + yOffset);
        sp.sprite.setAlpha(alpha);
        sp.sprite.setScale(scale);
        if (sp.rotSpeed !== 0) {
          sp.sprite.rotation += sp.rotSpeed * dt;
        }
      }
    }
    updateSnow(dt) {
      const { width, height } = this.scale;
      for (const s of this.snowFlakes) {
        s.sprite.x += (s.vx + Math.sin(this.elapsed * 1.4 + s.swayPhase) * 14) * dt;
        s.sprite.y += s.vy * dt;
        if (s.sprite.y > height + 16) {
          s.sprite.y = -12;
          s.sprite.x = import_phaser2.default.Math.Between(0, width);
        }
        if (s.sprite.x < -16) {
          s.sprite.x = width + 12;
        }
      }
    }
    updateQueenMovement(dt) {
      const { width, height } = this.scale;
      const baseSpeed = this.heliumTime > 0 ? 520 : 365;
      let ix = 0;
      let iy = 0;
      if (this.cursors && this.keys) {
        if (this.cursors.left.isDown || this.keys.A.isDown) ix -= 1;
        if (this.cursors.right.isDown || this.keys.D.isDown) ix += 1;
        if (this.cursors.up.isDown || this.keys.W.isDown) iy -= 1;
        if (this.cursors.down.isDown || this.keys.S.isDown) iy += 1;
      }
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads?.[0];
      if (pad) {
        const ax = Math.abs(pad.axes[0] || 0) > 0.2 ? pad.axes[0] : 0;
        const ay = Math.abs(pad.axes[1] || 0) > 0.2 ? pad.axes[1] : 0;
        if (ax !== 0 || ay !== 0) {
          ix = ax;
          iy = ay;
        }
        const shieldBtn = Boolean(pad.buttons[0]?.pressed || pad.buttons[1]?.pressed || pad.buttons[5]?.pressed);
        if (shieldBtn && !this.gamepadShieldWasDown) {
          this.triggerSwarmShield();
        }
        this.gamepadShieldWasDown = shieldBtn;
      }
      if (this.queenHurtTimer > 0) {
        this.queen.x += this.queenVel.x * dt;
        this.queen.y += this.queenVel.y * dt;
        this.queenVel.x *= Math.pow(0.08, dt);
        this.queenVel.y *= Math.pow(0.08, dt);
      } else if (ix !== 0 || iy !== 0) {
        this.pointerTarget.active = false;
        const len = Math.hypot(ix, iy) || 1;
        const tx = ix / len * baseSpeed;
        const ty = iy / len * baseSpeed;
        const blend = 1 - Math.exp(-14 * dt);
        this.queenVel.x = import_phaser2.default.Math.Linear(this.queenVel.x, tx, blend);
        this.queenVel.y = import_phaser2.default.Math.Linear(this.queenVel.y, ty, blend);
        this.queen.x += this.queenVel.x * dt;
        this.queen.y += this.queenVel.y * dt;
      } else if (this.pointerTarget.active) {
        const dx = this.pointerTarget.x - this.queen.x;
        const dy = this.pointerTarget.y - this.queen.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4) {
          const moveSpeed = Math.min(baseSpeed * 1.18, dist * 7.5);
          this.queenVel.x = dx / dist * moveSpeed;
          this.queenVel.y = dy / dist * moveSpeed;
          this.queen.x += this.queenVel.x * dt;
          this.queen.y += this.queenVel.y * dt;
        } else {
          this.queenVel.x *= 0.8;
          this.queenVel.y *= 0.8;
        }
      } else {
        const damp = Math.exp(-8 * dt);
        this.queenVel.x *= damp;
        this.queenVel.y *= damp;
        this.queen.x += this.queenVel.x * dt;
        this.queen.y += (this.queenVel.y + Math.sin(this.elapsed * 4.5) * 18) * dt;
      }
      this.queen.x = import_phaser2.default.Math.Clamp(this.queen.x, 42, width - 42);
      this.queen.y = import_phaser2.default.Math.Clamp(this.queen.y, this.playTopY + 26, height - 38);
      const targetRot = import_phaser2.default.Math.Clamp(this.queenVel.y / 900, -0.24, 0.24);
      this.queen.rotation = import_phaser2.default.Math.Linear(this.queen.rotation, targetRot, 1 - Math.exp(-12 * dt));
      if (this.queenInvulnTimer > 0 && this.shieldTime <= 0) {
        this.queen.setAlpha(Math.sin(this.elapsed * 32) > 0 ? 1 : 0.55);
      } else {
        this.queen.setAlpha(1);
      }
      if (this.heliumTime > 0 && Math.random() < 0.45) {
        this.burstSparkles(this.queen.x - 24, this.queen.y + import_phaser2.default.Math.Between(-10, 10), 8319700, 1);
      }
    }
    getQueenCenterY() {
      return this.queenHasAnim ? this.queen.y - 36 : this.queen.y;
    }
    drawQueenAura() {
      this.queenAura.clear();
      if (!this.queen) return;
      const x = this.queen.x;
      const y = this.getQueenCenterY();
      if (this.shieldTime > 0) {
        const pulse = 46 + Math.sin(this.elapsed * 10) * 4;
        this.queenAura.fillStyle(16765286, 0.22);
        this.queenAura.fillCircle(x, y, pulse);
        this.queenAura.lineStyle(3, 16773544, 0.9);
        this.queenAura.strokeCircle(x, y, pulse);
      }
      if (this.heliumTime > 0) {
        const pulse = 38 + Math.cos(this.elapsed * 12) * 3;
        this.queenAura.lineStyle(2.5, 8319700, 0.85);
        this.queenAura.strokeCircle(x, y, pulse);
      }
    }
    updateHelpers(dt, canAutoCollect) {
      const seekRadius = 195;
      for (let i = 0; i < this.helpers.length; i++) {
        const h = this.helpers[i];
        h.orbitAngle += dt * 3.2;
        const row = Math.floor(i / 2);
        const side = i % 2 === 0 ? -1 : 1;
        let targetX = this.queen.x - 52 - row * 34 + Math.cos(h.orbitAngle) * 10;
        let targetY = this.queen.y + side * (28 + row * 12) + Math.sin(h.orbitAngle * 1.3) * 14;
        if (canAutoCollect) {
          if (h.targetStar && (h.targetStar.collected || !h.targetStar.sprite.active)) {
            h.targetStar = null;
          }
          if (!h.targetStar) {
            let bestDist = seekRadius;
            let best = null;
            for (const st of this.stars) {
              if (st.collected) continue;
              const d = import_phaser2.default.Math.Distance.Between(this.queen.x, this.queen.y, st.sprite.x, st.sprite.y);
              if (d < bestDist) {
                bestDist = d;
                best = st;
              }
            }
            h.targetStar = best;
          }
          if (h.targetStar) {
            targetX = h.targetStar.sprite.x;
            targetY = h.targetStar.sprite.y;
            const distToStar = import_phaser2.default.Math.Distance.Between(h.sprite.x, h.sprite.y, targetX, targetY);
            if (distToStar < 30) {
              this.collectStar(h.targetStar, true);
              h.targetStar = null;
            }
          }
        }
        const speed = h.targetStar ? 9.5 : 5.8;
        const blend = 1 - Math.exp(-speed * dt);
        h.sprite.x = import_phaser2.default.Math.Linear(h.sprite.x, targetX, blend);
        h.sprite.y = import_phaser2.default.Math.Linear(h.sprite.y, targetY, blend);
        h.sprite.y = import_phaser2.default.Math.Clamp(h.sprite.y, this.playTopY + 14, this.scale.height - 20);
      }
    }
    updateSpawners(dt) {
      const { width, height } = this.scale;
      const minY = this.playTopY + 42;
      const maxY = Math.max(minY + 60, height - 56);
      const difficulty = 1 + this.daysFilled / TOTAL_DAYS * 0.55;
      this.starSpawnTimer -= dt;
      if (this.starSpawnTimer <= 0) {
        this.starSpawnTimer = import_phaser2.default.Math.FloatBetween(0.75, 1.25) / (0.85 + difficulty * 0.15);
        const y = import_phaser2.default.Math.Between(minY, maxY);
        this.spawnDraftStar(width + 36, y, false);
      }
      this.powerUpSpawnTimer -= dt;
      if (this.powerUpSpawnTimer <= 0) {
        this.powerUpSpawnTimer = import_phaser2.default.Math.FloatBetween(6, 8.8);
        const roll = Math.random();
        let type = "helium";
        if (roll < 0.34) type = "helium";
        else if (roll < 0.66) type = "swarm_bell";
        else if (roll < 0.83) type = "honey_shield";
        else type = "star_burst";
        this.spawnPowerUp(type, width + 44, import_phaser2.default.Math.Between(minY + 12, maxY - 12));
      }
      this.wallSpawnTimer -= dt;
      if (this.wallSpawnTimer <= 0) {
        this.wallSpawnTimer = import_phaser2.default.Math.FloatBetween(2.3, 3.6) / difficulty;
        this.spawnRateLimitWall(width + 64, minY, maxY, difficulty);
      }
      this.vortexSpawnTimer -= dt;
      if (this.vortexSpawnTimer <= 0) {
        this.vortexSpawnTimer = import_phaser2.default.Math.FloatBetween(2.8, 4.3) / difficulty;
        this.spawnStudioVortex(width + 54, import_phaser2.default.Math.Between(minY + 24, maxY - 24), difficulty);
      }
    }
    spawnDraftStar(x, y, isMini, vxOverride, vyOverride) {
      const scale = isMini ? 32 / 256 : 44 / 256;
      const glow = this.add.image(x, y, "pt_glow").setDepth(5).setScale(isMini ? 0.65 : 0.95).setAlpha(0.75);
      const sprite = this.add.sprite(x, y, "draft_star").setDepth(6).setScale(scale);
      this.stars.push({
        sprite,
        glow,
        vx: vxOverride ?? -import_phaser2.default.Math.FloatBetween(175, 245),
        vy: vyOverride ?? 0,
        bobPhase: import_phaser2.default.Math.FloatBetween(0, Math.PI * 2),
        baseY: y,
        isMini,
        collected: false
      });
    }
    spawnPowerUp(type, x, y) {
      const textureMap = {
        helium: "helium_balloon",
        swarm_bell: "swarm_bell",
        honey_shield: "honey_shield",
        star_burst: "star_burst"
      };
      const labelMap = {
        helium: "HELIUM -40%",
        swarm_bell: "SWARM BELL",
        honey_shield: "HONEY SHIELD",
        star_burst: "STAR BURST"
      };
      const halo = this.add.image(x, y, "pt_glow").setDepth(5).setScale(1.15).setAlpha(0.8);
      if (type === "helium") halo.setTint(8319700);
      else if (type === "swarm_bell") halo.setTint(16765286);
      else if (type === "honey_shield") halo.setTint(16758531);
      else halo.setTint(16739179);
      const sprite = this.add.sprite(x, y, textureMap[type]).setDepth(6).setScale(54 / 256);
      const label = this.add.text(x, y + 36, labelMap[type], {
        fontFamily: "Silkscreen, monospace",
        fontSize: "11px",
        color: "#fff8e7",
        stroke: "#121634",
        strokeThickness: 4
      }).setOrigin(0.5, 0.5).setDepth(7);
      this.powerUps.push({
        sprite,
        halo,
        label,
        type,
        vx: -165,
        bobPhase: import_phaser2.default.Math.FloatBetween(0, Math.PI * 2),
        baseY: y
      });
    }
    spawnRateLimitWall(x, minY, maxY, difficulty) {
      const playH = Math.max(180, maxY - minY);
      const wallH = import_phaser2.default.Math.Clamp(playH * import_phaser2.default.Math.FloatBetween(0.32, 0.44), 115, 195);
      const scale = wallH / 384;
      const y = import_phaser2.default.Math.Between(Math.round(minY + wallH * 0.45), Math.round(maxY - wallH * 0.45));
      const sprite = this.add.image(x, y, "rate_limit_wall").setDepth(7).setScale(scale);
      const badge = this.add.text(x, y + wallH * 0.04, "429\nLIMIT", {
        fontFamily: "Silkscreen, monospace",
        fontSize: "13px",
        align: "center",
        color: "#fff7d6",
        backgroundColor: "#8d1422",
        padding: { x: 5, y: 3 }
      }).setOrigin(0.5, 0.5).setDepth(8);
      this.walls.push({
        sprite,
        badge,
        vx: -import_phaser2.default.Math.FloatBetween(195, 255) * Math.min(1.35, difficulty),
        hitCooldown: 0,
        halfW: 176 * scale * 0.44,
        halfH: 370 * scale * 0.44
      });
    }
    spawnStudioVortex(x, y, difficulty) {
      const aura = this.add.image(x, y, "pt_glow").setDepth(6).setTint(11868062).setScale(1.45).setAlpha(0.55);
      let sprite;
      if (this.vortexHasAnim) {
        sprite = this.add.sprite(x, y, "vortex_spin__f000").setDepth(7);
        const [ox, oy] = this.getAnimOrigin("vortex_spin");
        sprite.setOrigin(ox, oy);
        sprite.play("vortex_spin");
      } else {
        sprite = this.add.sprite(x, y, "studio_vortex_static").setDepth(7).setScale(78 / 256);
      }
      this.vortexes.push({
        sprite,
        aura,
        vx: -import_phaser2.default.Math.FloatBetween(145, 210) * Math.min(1.3, difficulty),
        baseY: y,
        waveAmp: import_phaser2.default.Math.FloatBetween(24, 58),
        waveSpeed: import_phaser2.default.Math.FloatBetween(1.8, 3),
        wavePhase: import_phaser2.default.Math.FloatBetween(0, Math.PI * 2),
        radius: 34
      });
    }
    updateStars(dt) {
      for (let i = this.stars.length - 1; i >= 0; i--) {
        const st = this.stars[i];
        if (st.collected) {
          this.stars.splice(i, 1);
          continue;
        }
        st.sprite.x += st.vx * dt;
        if (st.isMini) {
          st.baseY += st.vy * dt;
          st.vy *= Math.pow(0.25, dt);
          st.baseY = import_phaser2.default.Math.Clamp(st.baseY, this.playTopY + 24, this.scale.height - 34);
        }
        st.sprite.y = st.baseY + Math.sin(this.elapsed * 4.5 + st.bobPhase) * 9;
        st.glow.setPosition(st.sprite.x, st.sprite.y);
        st.glow.setAlpha(0.55 + Math.sin(this.elapsed * 7 + st.bobPhase) * 0.25);
        const qy = this.getQueenCenterY();
        const dist = import_phaser2.default.Math.Distance.Between(this.queen.x, qy, st.sprite.x, st.sprite.y);
        if (dist < 115) {
          st.sprite.x = import_phaser2.default.Math.Linear(st.sprite.x, this.queen.x, 1 - Math.exp(-8 * dt));
          st.baseY = import_phaser2.default.Math.Linear(st.baseY, qy, 1 - Math.exp(-8 * dt));
        }
        if (dist < 46) {
          this.collectStar(st, false);
          this.stars.splice(i, 1);
          continue;
        }
        if (st.sprite.x < -60) {
          st.sprite.destroy();
          st.glow.destroy();
          this.stars.splice(i, 1);
        }
      }
    }
    collectStar(st, byHelper) {
      if (st.collected) return;
      st.collected = true;
      const sx = st.sprite.x;
      const sy = st.sprite.y;
      st.sprite.destroy();
      st.glow.destroy();
      this.combo = Math.min(8, this.combo + 1);
      this.comboTimer = 3.2;
      const heliumMult = this.heliumTime > 0 ? 2 : 1;
      const basePts = st.isMini ? 75 : 100;
      const earned = basePts * Math.max(1, this.combo) * heliumMult;
      this.score += earned;
      this.burstSparkles(sx, sy, 16765286, 10);
      this.audio.playSfx("star", { rate: 1 + Math.min(0.4, this.combo * 0.045), volume: 0.6 });
      navigator.vibrate?.(10);
      const tag = heliumMult > 1 ? `+${earned} (2X!)` : byHelper ? `+${earned} SWARM!` : `+${earned}`;
      this.spawnFloatingText(sx, sy - 16, tag, heliumMult > 1 ? "#7ef2d4" : "#fff1a8");
      if (this.daysFilled < TOTAL_DAYS) {
        const dayIdx = this.daysFilled;
        this.daysFilled++;
        this.audio.playSfx("day", { volume: 0.52, rate: 0.95 + dayIdx / TOTAL_DAYS * 0.25 });
        this.animateStarDelivery(sx, sy, dayIdx);
        if (this.daysFilled >= TOTAL_DAYS) {
          this.finishRun(true);
        }
      }
    }
    animateStarDelivery(fromX, fromY, dayIndexZeroBased) {
      const target = this.ui.getCalendarCellCenter(dayIndexZeroBased);
      const orb = this.add.image(fromX, fromY, "draft_star").setDepth(25).setScale(26 / 256);
      this.tweens.add({
        targets: orb,
        x: target.x,
        y: target.y,
        scale: 0.04,
        alpha: 0.2,
        duration: 360,
        ease: "Cubic.easeIn",
        onComplete: () => orb.destroy()
      });
    }
    updatePowerUps(dt) {
      const qy = this.getQueenCenterY();
      for (let i = this.powerUps.length - 1; i >= 0; i--) {
        const p = this.powerUps[i];
        p.sprite.x += p.vx * dt;
        p.sprite.y = p.baseY + Math.sin(this.elapsed * 3.8 + p.bobPhase) * 11;
        p.halo.setPosition(p.sprite.x, p.sprite.y);
        p.label.setPosition(p.sprite.x, p.sprite.y + 34);
        const dist = import_phaser2.default.Math.Distance.Between(this.queen.x, qy, p.sprite.x, p.sprite.y);
        if (dist < 50) {
          this.applyPowerUp(p);
          p.sprite.destroy();
          p.halo.destroy();
          p.label.destroy();
          this.powerUps.splice(i, 1);
          continue;
        }
        if (p.sprite.x < -80) {
          p.sprite.destroy();
          p.halo.destroy();
          p.label.destroy();
          this.powerUps.splice(i, 1);
        }
      }
    }
    applyPowerUp(p) {
      const px = p.sprite.x;
      const py = p.sprite.y;
      this.audio.playSfx("powerup", { volume: 0.75 });
      navigator.vibrate?.(18);
      this.score += 150;
      if (p.type === "helium") {
        this.heliumTime = 5;
        this.burstSparkles(px, py, 8319700, 16);
        this.spawnFloatingText(px, py - 24, "HELIUM BOOST! 2X SCORE!", "#7ef2d4");
      } else if (p.type === "swarm_bell") {
        this.spawnHelperBees(3);
        this.burstSparkles(px, py, 16765286, 18);
        this.spawnFloatingText(px, py - 24, "+3 HELPER BEES!", "#fff1a8");
      } else if (p.type === "honey_shield") {
        this.shieldTime = 6;
        this.burstSparkles(px, py, 16758531, 18);
        this.spawnFloatingText(px, py - 24, "HONEY SHIELD AURA!", "#ffd166");
      } else if (p.type === "star_burst") {
        this.burstSparkles(px, py, 16752412, 20);
        this.spawnFloatingText(px, py - 24, "STAR BURST! +6 STARS!", "#ffbe76");
        for (let k = 0; k < 6; k++) {
          const angle = import_phaser2.default.Math.DegToRad(-55 + k * 22);
          const vx = Math.cos(angle) * 140 - 95;
          const vy = Math.sin(angle) * 260;
          this.spawnDraftStar(px + 20, py, true, vx, vy);
        }
      }
    }
    updateWalls(dt) {
      const qy = this.getQueenCenterY();
      for (let i = this.walls.length - 1; i >= 0; i--) {
        const w = this.walls[i];
        w.sprite.x += w.vx * dt;
        w.badge.x = w.sprite.x;
        if (w.hitCooldown > 0) w.hitCooldown -= dt;
        const dx = Math.abs(this.queen.x - w.sprite.x);
        const dy = Math.abs(qy - w.sprite.y);
        if (dx < w.halfW + 22 && dy < w.halfH + 18 && w.hitCooldown <= 0) {
          w.hitCooldown = 0.7;
          if (this.shieldTime > 0) {
            this.burstSparkles(w.sprite.x, w.sprite.y, 16765286, 16);
            this.spawnFloatingText(w.sprite.x, w.sprite.y - 24, "BLOCKED! +100", "#ffd166");
            this.score += 100;
            this.audio.playSfx("shield", { volume: 0.55, rate: 1.25 });
            w.sprite.destroy();
            w.badge.destroy();
            this.walls.splice(i, 1);
            continue;
          } else if (this.queenInvulnTimer <= 0) {
            this.onHitRateLimitWall(w);
          }
        }
        if (w.sprite.x < -120) {
          w.sprite.destroy();
          w.badge.destroy();
          this.walls.splice(i, 1);
        }
      }
    }
    onHitRateLimitWall(w) {
      this.audio.playSfx("wall", { volume: 0.8 });
      navigator.vibrate?.(30);
      this.cameras.main.shake(170, 9e-3);
      this.combo = 0;
      this.timeLeft = Math.max(0, this.timeLeft - 3);
      this.queenHurtTimer = 0.38;
      this.queenInvulnTimer = 1.1;
      this.queenVel.x = -290;
      this.queenVel.y = this.getQueenCenterY() < w.sprite.y ? -150 : 150;
      this.queen.setTint(16739179).setTintMode(import_phaser2.default.TintModes.FILL);
      this.time.delayedCall(150, () => {
        if (this.queen?.active) {
          this.queen.clearTint().setTintMode(import_phaser2.default.TintModes.MULTIPLY);
        }
      });
      if (this.queenHurtAnim) {
        const [ox, oy] = this.getAnimOrigin("queen_hurt");
        this.queen.setOrigin(ox, oy);
        this.queen.play("queen_hurt", true);
        this.queen.once(import_phaser2.default.Animations.Events.ANIMATION_COMPLETE, () => {
          if (this.queen?.active && this.queenHasAnim) {
            const [fox, foy] = this.getAnimOrigin("queen_fly");
            this.queen.setOrigin(fox, foy);
            this.queen.play("queen_fly", true);
          }
        });
      }
      this.burstSparkles(this.queen.x, this.getQueenCenterY(), 15087942, 12);
      this.spawnFloatingText(this.queen.x, this.getQueenCenterY() - 34, "429 LIMIT! -3.0s", "#ff6b6b");
    }
    updateVortexes(dt) {
      const qy = this.getQueenCenterY();
      for (let i = this.vortexes.length - 1; i >= 0; i--) {
        const v = this.vortexes[i];
        v.sprite.x += v.vx * dt;
        const y = v.baseY + Math.sin(this.elapsed * v.waveSpeed + v.wavePhase) * v.waveAmp;
        v.sprite.y = import_phaser2.default.Math.Clamp(y, this.playTopY + 56, this.scale.height - 20);
        const vy = this.vortexHasAnim ? v.sprite.y - 38 : v.sprite.y;
        v.aura.setPosition(v.sprite.x, vy);
        if (!this.vortexHasAnim) {
          v.sprite.rotation -= dt * 3.2;
        }
        const dist = import_phaser2.default.Math.Distance.Between(this.queen.x, qy, v.sprite.x, vy);
        if (dist < v.radius + 26) {
          if (this.shieldTime > 0) {
            this.burstSparkles(v.sprite.x, vy, 13073919, 16);
            this.spawnFloatingText(v.sprite.x, vy - 18, "VORTEX ZAPPED! +150", "#7ef2d4");
            this.score += 150;
            this.audio.playSfx("shield", { volume: 0.55, rate: 1.3 });
            v.sprite.destroy();
            v.aura.destroy();
            this.vortexes.splice(i, 1);
            continue;
          } else if (this.queenInvulnTimer <= 0) {
            const drainRate = this.heliumTime > 0 ? 18 : 30;
            this.budget = Math.max(0, this.budget - drainRate * dt);
            this.combo = 0;
            this.queen.x = import_phaser2.default.Math.Linear(this.queen.x, v.sprite.x, 1.4 * dt);
            this.queen.y = import_phaser2.default.Math.Linear(this.queen.y, vy + (this.queenHasAnim ? 36 : 0), 1.4 * dt);
            if (this.vortexSfxCooldown <= 0) {
              this.vortexSfxCooldown = 0.28;
              this.audio.playSfx("vortex", { volume: 0.6 });
              this.burstSparkles(this.queen.x, qy, 13073919, 5);
              this.spawnFloatingText(this.queen.x, qy - 32, "BUDGET DRAIN!", "#e0aaff");
            }
          }
        }
        if (v.sprite.x < -80) {
          v.sprite.destroy();
          v.aura.destroy();
          this.vortexes.splice(i, 1);
        }
      }
    }
    finishRun(victory, reason) {
      this.screen = victory ? "victory" : "gameover";
      this.gameOverReason = reason;
      if (victory) {
        const timeBonus = Math.round(this.timeLeft * 30);
        const budgetBonus = Math.round(this.budget * 10);
        this.score += timeBonus + budgetBonus;
        this.rank = this.computeRank(this.score);
        this.audio.playSfx("victory", { volume: 0.85 });
        this.clearPlayfield();
        this.spawnHelperBees(4);
        this.launchFirework();
        this.launchFirework();
      } else {
        this.audio.playSfx("gameover", { volume: 0.75 });
      }
      void recordRunResult(this.score, victory, this.timeLeft, this.rank).then(() => {
        this.syncUI();
      });
      this.syncUI();
    }
    computeRank(score) {
      if (score >= 16e3) return "RANK S+ \xB7 FESTIVE LEGEND";
      if (score >= 12e3) return "RANK S \xB7 GOLDEN QUEEN";
      if (score >= 9e3) return "RANK A+ \xB7 STAR SPRINTER";
      if (score >= 6500) return "RANK A \xB7 HOLIDAY HERO";
      return "RANK B \xB7 COZY FLYER";
    }
    launchFirework() {
      const { width, height } = this.scale;
      const fx = import_phaser2.default.Math.Between(Math.round(width * 0.14), Math.round(width * 0.86));
      const fy = import_phaser2.default.Math.Between(Math.round(height * 0.15), Math.round(height * 0.62));
      const palette = [16765286, 16734564, 8319700, 13073919, 16773544, 16752412];
      const color = palette[import_phaser2.default.Math.Between(0, palette.length - 1)];
      this.burstSparkles(fx, fy, color, 26, 190);
    }
    burstSparkles(x, y, tint, count, maxSpeed = 120) {
      for (let i = 0; i < count; i++) {
        const angle = Math.PI * 2 * i / count + import_phaser2.default.Math.FloatBetween(-0.25, 0.25);
        const dist = import_phaser2.default.Math.FloatBetween(maxSpeed * 0.35, maxSpeed);
        const pt = this.add.image(x, y, "pt_sparkle").setDepth(16).setTint(tint).setScale(import_phaser2.default.Math.FloatBetween(0.5, 1.15));
        this.tweens.add({
          targets: pt,
          x: x + Math.cos(angle) * dist,
          y: y + Math.sin(angle) * dist,
          alpha: 0,
          scale: 0.1,
          duration: import_phaser2.default.Math.Between(320, 620),
          ease: "Cubic.easeOut",
          onComplete: () => pt.destroy()
        });
      }
    }
    spawnFloatingText(x, y, text, color) {
      const t = this.add.text(x, y, text, {
        fontFamily: "Silkscreen, monospace",
        fontSize: "14px",
        color,
        stroke: "#121634",
        strokeThickness: 4
      }).setOrigin(0.5, 0.5).setDepth(22);
      this.tweens.add({
        targets: t,
        y: y - 42,
        alpha: 0,
        duration: 750,
        ease: "Cubic.easeOut",
        onComplete: () => t.destroy()
      });
    }
    syncUI() {
      this.ui.sync(this.getSnapshot());
    }
  };

  // src/main.ts
  function enableTileSpriteHardwareRepeat(game) {
    const nodes = game.renderer?.renderNodes;
    const submitter = nodes?.getNode?.("SubmitterTileSprite");
    const texturer = nodes?.getNode?.("TexturerTileSprite");
    if (!submitter || !texturer || texturer._hwRepeatPatched) return;
    texturer._hwRepeatPatched = true;
    const origRun = texturer.run;
    texturer.run = function(ctx, go, el) {
      origRun.call(this, ctx, go, el);
      const f = this.frame;
      const glTex = f?.source?.glTexture;
      const hwRepeat = !go.isCropped && glTex?.wrapS === import_phaser3.default.Textures.WrapMode.REPEAT && glTex?.wrapT === import_phaser3.default.Textures.WrapMode.REPEAT && f.u0 === 0 && f.v0 === 1 && f.u1 === 1 && f.v1 === 0;
      submitter._renderOptions.wrapFrame = !hwRepeat;
      if (hwRepeat) {
        const q = this.uvMatrix.quad;
        q[1] = 1 - q[1];
        q[3] = 1 - q[3];
        q[5] = 1 - q[5];
        q[7] = 1 - q[7];
      }
    };
  }
  function bootstrap() {
    const audio = new GameAudio();
    void audio.preload();
    let game = null;
    let highScoreCached = 0;
    const getScene = () => game?.registry.get("activeGameScene");
    const requestStart = () => {
      audio.unlockAndStartBgm();
      const scene = getScene();
      if (scene) {
        scene.startRun();
      } else if (game) {
        game.registry.set("pendingStart", true);
      }
    };
    const ui = new GameUI({
      onStart: requestStart,
      onReplay: requestStart,
      onSwarmShield: () => {
        getScene()?.triggerSwarmShield();
      },
      onToggleMute: () => audio.toggleMute()
    });
    ui.setMuteLabel(audio.isMuted());
    void hydrateRecords().then((records) => {
      highScoreCached = records.highScore;
      ui.setBestScore(records.highScore);
      initAutoSave();
    });
    const config = {
      type: import_phaser3.default.AUTO,
      parent: "game-container",
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: "#0d1230",
      scale: {
        mode: import_phaser3.default.Scale.RESIZE,
        width: "100%",
        height: "100%"
      },
      render: {
        antialias: true,
        mipmapFilter: "LINEAR_MIPMAP_LINEAR"
      },
      callbacks: {
        postBoot: (bootedGame) => {
          enableTileSpriteHardwareRepeat(bootedGame);
          bootedGame.canvas.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
          });
        }
      },
      scene: [BootScene, GameScene]
    };
    game = new import_phaser3.default.Game(config);
    game.registry.set("audio", audio);
    game.registry.set("ui", ui);
    game.registry.set("pendingStart", false);
    const fallbackState = {
      screen: "title",
      score: 0,
      highScore: highScoreCached,
      daysFilled: 0,
      totalDays: 25,
      timeLeft: 75,
      budget: 100,
      combo: 0,
      swarmCount: 2,
      heliumTime: 0,
      shieldTime: 0,
      lives: 4,
      player: { x: 0, y: 0 }
    };
    window.game = {
      get state() {
        return getScene()?.getSnapshot() ?? { ...fallbackState, highScore: highScoreCached };
      },
      sim(seconds) {
        if (!game) return;
        const steps = Math.max(1, Math.round(seconds * 60));
        const dt = 1e3 / 60;
        let now = performance.now();
        for (let i = 0; i < steps; i++) {
          now += dt;
          game.step(now, dt);
        }
      },
      start() {
        requestStart();
      },
      pause() {
        game?.loop.sleep();
      },
      resume() {
        game?.loop.wake();
      },
      triggerSwarmShield() {
        return getScene()?.triggerSwarmShield() ?? false;
      }
    };
  }
  bootstrap();
})();
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vdG1wL3BmLWJ1aWxkLXBoYXNlci1zaGltLWYwa0R1SC9waGFzZXItZ2xvYmFsLXNoaW0uY2pzIiwgIi4uL3NyYy9tYWluLnRzIiwgIi4uLy4uL29wdC9waWxsb3dmb3J0L3dlYi1raXQvcGxhdGZvcm0udHMiLCAiLi4vLi4vb3B0L3BpbGxvd2ZvcnQvd2ViLWtpdC9hdWRpby50cyIsICIuLi9zcmMvYXVkaW8udHMiLCAiLi4vc3JjL3VpLnRzIiwgIi4uL3NyYy9zdG9yYWdlLnRzIiwgIi4uL3NyYy9zY2VuZXMvQm9vdFNjZW5lLnRzIiwgIi4uL3NyYy9zY2VuZXMvR2FtZVNjZW5lLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJtb2R1bGUuZXhwb3J0cyA9IGdsb2JhbFRoaXMuUGhhc2VyO1xuIiwgImltcG9ydCBQaGFzZXIgZnJvbSAncGhhc2VyJztcbmltcG9ydCB7IEdhbWVBdWRpbyB9IGZyb20gJy4vYXVkaW8nO1xuaW1wb3J0IHsgR2FtZVVJIH0gZnJvbSAnLi91aSc7XG5pbXBvcnQgeyBoeWRyYXRlUmVjb3JkcywgaW5pdEF1dG9TYXZlIH0gZnJvbSAnLi9zdG9yYWdlJztcbmltcG9ydCB7IEJvb3RTY2VuZSB9IGZyb20gJy4vc2NlbmVzL0Jvb3RTY2VuZSc7XG5pbXBvcnQgeyBHYW1lU2NlbmUgfSBmcm9tICcuL3NjZW5lcy9HYW1lU2NlbmUnO1xuaW1wb3J0IHR5cGUgeyBHYW1lU25hcHNob3QgfSBmcm9tICcuL3R5cGVzJztcblxuZnVuY3Rpb24gZW5hYmxlVGlsZVNwcml0ZUhhcmR3YXJlUmVwZWF0KGdhbWU6IFBoYXNlci5HYW1lKTogdm9pZCB7XG4gIGNvbnN0IG5vZGVzID0gKGdhbWUucmVuZGVyZXIgYXMgYW55KT8ucmVuZGVyTm9kZXM7XG4gIGNvbnN0IHN1Ym1pdHRlciA9IG5vZGVzPy5nZXROb2RlPy4oJ1N1Ym1pdHRlclRpbGVTcHJpdGUnKTtcbiAgY29uc3QgdGV4dHVyZXIgPSBub2Rlcz8uZ2V0Tm9kZT8uKCdUZXh0dXJlclRpbGVTcHJpdGUnKTtcbiAgaWYgKCFzdWJtaXR0ZXIgfHwgIXRleHR1cmVyIHx8IHRleHR1cmVyLl9od1JlcGVhdFBhdGNoZWQpIHJldHVybjtcbiAgdGV4dHVyZXIuX2h3UmVwZWF0UGF0Y2hlZCA9IHRydWU7XG4gIGNvbnN0IG9yaWdSdW4gPSB0ZXh0dXJlci5ydW47XG4gIHRleHR1cmVyLnJ1biA9IGZ1bmN0aW9uICh0aGlzOiBhbnksIGN0eDogYW55LCBnbzogYW55LCBlbDogYW55KSB7XG4gICAgb3JpZ1J1bi5jYWxsKHRoaXMsIGN0eCwgZ28sIGVsKTtcbiAgICBjb25zdCBmID0gdGhpcy5mcmFtZTtcbiAgICBjb25zdCBnbFRleCA9IGY/LnNvdXJjZT8uZ2xUZXh0dXJlO1xuICAgIGNvbnN0IGh3UmVwZWF0ID1cbiAgICAgICFnby5pc0Nyb3BwZWQgJiZcbiAgICAgIGdsVGV4Py53cmFwUyA9PT0gUGhhc2VyLlRleHR1cmVzLldyYXBNb2RlLlJFUEVBVCAmJlxuICAgICAgZ2xUZXg/LndyYXBUID09PSBQaGFzZXIuVGV4dHVyZXMuV3JhcE1vZGUuUkVQRUFUICYmXG4gICAgICBmLnUwID09PSAwICYmXG4gICAgICBmLnYwID09PSAxICYmXG4gICAgICBmLnUxID09PSAxICYmXG4gICAgICBmLnYxID09PSAwO1xuICAgIHN1Ym1pdHRlci5fcmVuZGVyT3B0aW9ucy53cmFwRnJhbWUgPSAhaHdSZXBlYXQ7XG4gICAgaWYgKGh3UmVwZWF0KSB7XG4gICAgICBjb25zdCBxID0gdGhpcy51dk1hdHJpeC5xdWFkO1xuICAgICAgcVsxXSA9IDEgLSBxWzFdO1xuICAgICAgcVszXSA9IDEgLSBxWzNdO1xuICAgICAgcVs1XSA9IDEgLSBxWzVdO1xuICAgICAgcVs3XSA9IDEgLSBxWzddO1xuICAgIH1cbiAgfTtcbn1cblxuZnVuY3Rpb24gYm9vdHN0cmFwKCk6IHZvaWQge1xuICBjb25zdCBhdWRpbyA9IG5ldyBHYW1lQXVkaW8oKTtcbiAgdm9pZCBhdWRpby5wcmVsb2FkKCk7XG5cbiAgbGV0IGdhbWU6IFBoYXNlci5HYW1lIHwgbnVsbCA9IG51bGw7XG4gIGxldCBoaWdoU2NvcmVDYWNoZWQgPSAwO1xuXG4gIGNvbnN0IGdldFNjZW5lID0gKCk6IEdhbWVTY2VuZSB8IHVuZGVmaW5lZCA9PlxuICAgIGdhbWU/LnJlZ2lzdHJ5LmdldCgnYWN0aXZlR2FtZVNjZW5lJykgYXMgR2FtZVNjZW5lIHwgdW5kZWZpbmVkO1xuXG4gIGNvbnN0IHJlcXVlc3RTdGFydCA9ICgpOiB2b2lkID0+IHtcbiAgICBhdWRpby51bmxvY2tBbmRTdGFydEJnbSgpO1xuICAgIGNvbnN0IHNjZW5lID0gZ2V0U2NlbmUoKTtcbiAgICBpZiAoc2NlbmUpIHtcbiAgICAgIHNjZW5lLnN0YXJ0UnVuKCk7XG4gICAgfSBlbHNlIGlmIChnYW1lKSB7XG4gICAgICBnYW1lLnJlZ2lzdHJ5LnNldCgncGVuZGluZ1N0YXJ0JywgdHJ1ZSk7XG4gICAgfVxuICB9O1xuXG4gIGNvbnN0IHVpID0gbmV3IEdhbWVVSSh7XG4gICAgb25TdGFydDogcmVxdWVzdFN0YXJ0LFxuICAgIG9uUmVwbGF5OiByZXF1ZXN0U3RhcnQsXG4gICAgb25Td2FybVNoaWVsZDogKCkgPT4ge1xuICAgICAgZ2V0U2NlbmUoKT8udHJpZ2dlclN3YXJtU2hpZWxkKCk7XG4gICAgfSxcbiAgICBvblRvZ2dsZU11dGU6ICgpID0+IGF1ZGlvLnRvZ2dsZU11dGUoKSxcbiAgfSk7XG4gIHVpLnNldE11dGVMYWJlbChhdWRpby5pc011dGVkKCkpO1xuXG4gIHZvaWQgaHlkcmF0ZVJlY29yZHMoKS50aGVuKChyZWNvcmRzKSA9PiB7XG4gICAgaGlnaFNjb3JlQ2FjaGVkID0gcmVjb3Jkcy5oaWdoU2NvcmU7XG4gICAgdWkuc2V0QmVzdFNjb3JlKHJlY29yZHMuaGlnaFNjb3JlKTtcbiAgICBpbml0QXV0b1NhdmUoKTtcbiAgfSk7XG5cbiAgY29uc3QgY29uZmlnOiBQaGFzZXIuVHlwZXMuQ29yZS5HYW1lQ29uZmlnID0ge1xuICAgIHR5cGU6IFBoYXNlci5BVVRPLFxuICAgIHBhcmVudDogJ2dhbWUtY29udGFpbmVyJyxcbiAgICB3aWR0aDogd2luZG93LmlubmVyV2lkdGgsXG4gICAgaGVpZ2h0OiB3aW5kb3cuaW5uZXJIZWlnaHQsXG4gICAgYmFja2dyb3VuZENvbG9yOiAnIzBkMTIzMCcsXG4gICAgc2NhbGU6IHtcbiAgICAgIG1vZGU6IFBoYXNlci5TY2FsZS5SRVNJWkUsXG4gICAgICB3aWR0aDogJzEwMCUnLFxuICAgICAgaGVpZ2h0OiAnMTAwJScsXG4gICAgfSxcbiAgICByZW5kZXI6IHtcbiAgICAgIGFudGlhbGlhczogdHJ1ZSxcbiAgICAgIG1pcG1hcEZpbHRlcjogJ0xJTkVBUl9NSVBNQVBfTElORUFSJyxcbiAgICB9LFxuICAgIGNhbGxiYWNrczoge1xuICAgICAgcG9zdEJvb3Q6IChib290ZWRHYW1lOiBQaGFzZXIuR2FtZSkgPT4ge1xuICAgICAgICBlbmFibGVUaWxlU3ByaXRlSGFyZHdhcmVSZXBlYXQoYm9vdGVkR2FtZSk7XG4gICAgICAgIGJvb3RlZEdhbWUuY2FudmFzLmFkZEV2ZW50TGlzdGVuZXIoJ3dlYmdsY29udGV4dGxvc3QnLCAoZSkgPT4ge1xuICAgICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgfSk7XG4gICAgICB9LFxuICAgIH0sXG4gICAgc2NlbmU6IFtCb290U2NlbmUsIEdhbWVTY2VuZV0sXG4gIH07XG5cbiAgZ2FtZSA9IG5ldyBQaGFzZXIuR2FtZShjb25maWcpO1xuICBnYW1lLnJlZ2lzdHJ5LnNldCgnYXVkaW8nLCBhdWRpbyk7XG4gIGdhbWUucmVnaXN0cnkuc2V0KCd1aScsIHVpKTtcbiAgZ2FtZS5yZWdpc3RyeS5zZXQoJ3BlbmRpbmdTdGFydCcsIGZhbHNlKTtcblxuICBjb25zdCBmYWxsYmFja1N0YXRlOiBHYW1lU25hcHNob3QgPSB7XG4gICAgc2NyZWVuOiAndGl0bGUnLFxuICAgIHNjb3JlOiAwLFxuICAgIGhpZ2hTY29yZTogaGlnaFNjb3JlQ2FjaGVkLFxuICAgIGRheXNGaWxsZWQ6IDAsXG4gICAgdG90YWxEYXlzOiAyNSxcbiAgICB0aW1lTGVmdDogNzUsXG4gICAgYnVkZ2V0OiAxMDAsXG4gICAgY29tYm86IDAsXG4gICAgc3dhcm1Db3VudDogMixcbiAgICBoZWxpdW1UaW1lOiAwLFxuICAgIHNoaWVsZFRpbWU6IDAsXG4gICAgbGl2ZXM6IDQsXG4gICAgcGxheWVyOiB7IHg6IDAsIHk6IDAgfSxcbiAgfTtcblxuICB3aW5kb3cuZ2FtZSA9IHtcbiAgICBnZXQgc3RhdGUoKTogR2FtZVNuYXBzaG90IHtcbiAgICAgIHJldHVybiBnZXRTY2VuZSgpPy5nZXRTbmFwc2hvdCgpID8/IHsgLi4uZmFsbGJhY2tTdGF0ZSwgaGlnaFNjb3JlOiBoaWdoU2NvcmVDYWNoZWQgfTtcbiAgICB9LFxuICAgIHNpbShzZWNvbmRzOiBudW1iZXIpOiB2b2lkIHtcbiAgICAgIGlmICghZ2FtZSkgcmV0dXJuO1xuICAgICAgY29uc3Qgc3RlcHMgPSBNYXRoLm1heCgxLCBNYXRoLnJvdW5kKHNlY29uZHMgKiA2MCkpO1xuICAgICAgY29uc3QgZHQgPSAxMDAwIC8gNjA7XG4gICAgICBsZXQgbm93ID0gcGVyZm9ybWFuY2Uubm93KCk7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHN0ZXBzOyBpKyspIHtcbiAgICAgICAgbm93ICs9IGR0O1xuICAgICAgICBnYW1lLnN0ZXAobm93LCBkdCk7XG4gICAgICB9XG4gICAgfSxcbiAgICBzdGFydCgpOiB2b2lkIHtcbiAgICAgIHJlcXVlc3RTdGFydCgpO1xuICAgIH0sXG4gICAgcGF1c2UoKTogdm9pZCB7XG4gICAgICBnYW1lPy5sb29wLnNsZWVwKCk7XG4gICAgfSxcbiAgICByZXN1bWUoKTogdm9pZCB7XG4gICAgICBnYW1lPy5sb29wLndha2UoKTtcbiAgICB9LFxuICAgIHRyaWdnZXJTd2FybVNoaWVsZCgpOiBib29sZWFuIHtcbiAgICAgIHJldHVybiBnZXRTY2VuZSgpPy50cmlnZ2VyU3dhcm1TaGllbGQoKSA/PyBmYWxzZTtcbiAgICB9LFxuICB9O1xufVxuXG5ib290c3RyYXAoKTtcbiIsICIvKipcbiAqIEBmaWxlb3ZlcnZpZXcgUGxhdGZvcm0gc3RvcmFnZSwgYXV0by1zYXZlLCBhbmQgdG91Y2gtZ2FtZXBhZCBoZWxwZXJzIGZvclxuICogUGlsbG93Zm9ydCBXZWIgZ2FtZXMuXG4gKlxuICogV3JhcHMgYHdpbmRvdy5waWxsb3dmb3J0Py5zdG9yYWdlYCAod2l0aCBhIHNhZmUgYGxvY2FsU3RvcmFnZWAgZmFsbGJhY2sgZm9yXG4gKiBsb2NhbCBwbGF5dGVzdHMgYW5kIHN0YW5kYWxvbmUgcHJldmlld3MpIGFuZCBgd2luZG93LnBpbGxvd2ZvcnQ/LmdhbWVwYWRgXG4gKiBzbyBnYW1lcyBkbyBub3QgbmVlZCB0byByZS1pbXBsZW1lbnQgcGVyc2lzdGVuY2UgcGx1bWJpbmcgb3IgcmVhZCBTREsgYC5kLnRzYFxuICogZmlsZXMgb24gZXZlcnkgYnVpbGQuXG4gKi9cblxuLyoqIEEgdG91Y2gtZ2FtZXBhZCBidXR0b24gc3BlYyBtYXRjaGluZyBgcGlsbG93Zm9ydC9nYW1lcGFkLmQudHNgLiAqL1xuZXhwb3J0IHR5cGUgR2FtZXBhZEJ1dHRvbiA9IHRydWUgfCBzdHJpbmcgfCB7bGFiZWw6IHN0cmluZzsga2V5OiBzdHJpbmd9O1xuXG4vKiogVG91Y2gtZ2FtZXBhZCBjb250cm9sIGxheW91dCBtYXRjaGluZyBgcGlsbG93Zm9ydC9nYW1lcGFkLmQudHNgLiAqL1xuZXhwb3J0IGludGVyZmFjZSBHYW1lcGFkQ29udHJvbHMge1xuICBkcGFkPzogdHJ1ZSB8ICdhcnJvd3MnIHwgJ3dhc2QnO1xuICBhPzogR2FtZXBhZEJ1dHRvbjtcbiAgYj86IEdhbWVwYWRCdXR0b247XG4gIHg/OiBHYW1lcGFkQnV0dG9uO1xuICB5PzogR2FtZXBhZEJ1dHRvbjtcbiAgbG9vaz86IChkeDogbnVtYmVyLCBkeTogbnVtYmVyKSA9PiB2b2lkO1xuICB6b29tPzogdHJ1ZTtcbn1cblxuLyoqIE9wdGlvbnMgZm9yIHJlZ2lzdGVyQXV0b1NhdmUoKSwgbWF0Y2hpbmcgYHBpbGxvd2ZvcnQvc3RvcmFnZS5kLnRzYC4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgQXV0b1NhdmVPcHRpb25zIHtcbiAgLyoqIFBlcmlvZGljIHNhdmUgaW50ZXJ2YWwgaW4gbXMgKGRlZmF1bHQgMTAwMDAsIG1pbiAxMDAwOyAwIGRpc2FibGVzKS4gKi9cbiAgaW50ZXJ2YWxNcz86IG51bWJlcjtcbiAgLyoqIFdoZW4gc2V0LCBwZXJzaXN0cyB0aGUgY2FsbGJhY2sncyByZXR1cm4gdmFsdWUgdW5kZXIgdGhpcyBzaW5nbGUga2V5LiAqL1xuICBrZXk/OiBzdHJpbmc7XG59XG5cbi8qKiBDYWxsYmFjayBwYXNzZWQgdG8gcmVnaXN0ZXJBdXRvU2F2ZSgpLiAqL1xuZXhwb3J0IHR5cGUgQXV0b1NhdmVDYWxsYmFjayA9IChcbiAgcmVhc29uOiBzdHJpbmcsXG4pID0+XG4gIHwgUmVjb3JkPHN0cmluZywgdW5rbm93bj5cbiAgfCB1bmtub3duXG4gIHwgdm9pZFxuICB8IFByb21pc2U8UmVjb3JkPHN0cmluZywgdW5rbm93bj4gfCB1bmtub3duIHwgdm9pZD47XG5cbmludGVyZmFjZSBQaWxsb3dmb3J0U3RvcmFnZSB7XG4gIGdldDxUID0gdW5rbm93bj4oa2V5OiBzdHJpbmcsIGRlZmF1bHRWYWx1ZT86IFQpOiBQcm9taXNlPFQgfCBudWxsPjtcbiAgc2V0PFQ+KGtleTogc3RyaW5nLCB2YWx1ZTogVCk6IFByb21pc2U8VD47XG4gIGRlbGV0ZShrZXk6IHN0cmluZyk6IFByb21pc2U8dm9pZD47XG4gIG9uQXV0b1NhdmUoY2FsbGJhY2s6IEF1dG9TYXZlQ2FsbGJhY2ssIG9wdGlvbnM/OiBBdXRvU2F2ZU9wdGlvbnMpOiAoKSA9PiB2b2lkO1xufVxuXG5pbnRlcmZhY2UgUGlsbG93Zm9ydEdsb2JhbCB7XG4gIHN0b3JhZ2U/OiBQaWxsb3dmb3J0U3RvcmFnZTtcbiAgZ2FtZXBhZD86IHtcbiAgICBzZXRDb250cm9scyhjb250cm9sczogR2FtZXBhZENvbnRyb2xzIHwgbnVsbCk6IHZvaWQ7XG4gIH07XG59XG5cbi8qKlxuICogTWF4IHRpbWUgKG1zKSB0byB3YWl0IGZvciB0aGUgcGFyZW50LWZyYW1lIHN0b3JhZ2UgYnJpZGdlIGJlZm9yZSBmYWxsaW5nIGJhY2tcbiAqIHRvIGBsb2NhbFN0b3JhZ2VgLiBQcmV2ZW50cyAxNXMgZnJlZXplcyB3aGVuIGEgZ2FtZSBpcyBlbWJlZGRlZCBpbiBhbiBpZnJhbWVcbiAqIHdpdGhvdXQgUGlsbG93Zm9ydCdzIHN0b3JhZ2UgaG9zdCAoZS5nLiBaaXBsaW5lIFN4UyBvciBDcm93ZFBpeCkuXG4gKi9cbmNvbnN0IEhPU1RfU1RPUkFHRV9USU1FT1VUX01TID0gMjAwMDtcblxuLyoqIFN0b3JhZ2UgaW5zdGFuY2VzIHRoYXQgdGltZWQgb3V0IHdpdGggbm8gaG9zdCByZXNwb25kZXIgKGNpcmN1aXQgYnJlYWtlcikuICovXG5jb25zdCB0aW1lZE91dFN0b3JhZ2VzID0gbmV3IFdlYWtTZXQ8UGlsbG93Zm9ydFN0b3JhZ2U+KCk7XG5cbmZ1bmN0aW9uIGdldFBpbGxvd2ZvcnQoKTogUGlsbG93Zm9ydEdsb2JhbCB8IHVuZGVmaW5lZCB7XG4gIHJldHVybiAoZ2xvYmFsVGhpcyBhcyB7cGlsbG93Zm9ydD86IFBpbGxvd2ZvcnRHbG9iYWx9KS5waWxsb3dmb3J0O1xufVxuXG5mdW5jdGlvbiBjYWxsSG9zdFN0b3JhZ2U8VD4oXG4gIHN0b3JhZ2U6IFBpbGxvd2ZvcnRTdG9yYWdlLFxuICBmbjogKCkgPT4gUHJvbWlzZTxUPixcbik6IFByb21pc2U8VD4ge1xuICBpZiAodGltZWRPdXRTdG9yYWdlcy5oYXMoc3RvcmFnZSkpIHtcbiAgICByZXR1cm4gUHJvbWlzZS5yZWplY3QobmV3IEVycm9yKCdIb3N0IHN0b3JhZ2UgdGltZWQgb3V0JykpO1xuICB9XG4gIHJldHVybiBuZXcgUHJvbWlzZTxUPigocmVzb2x2ZSwgcmVqZWN0KSA9PiB7XG4gICAgbGV0IHNldHRsZWQgPSBmYWxzZTtcbiAgICBjb25zdCB0aW1lciA9IHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgaWYgKHNldHRsZWQpIHJldHVybjtcbiAgICAgIHNldHRsZWQgPSB0cnVlO1xuICAgICAgdGltZWRPdXRTdG9yYWdlcy5hZGQoc3RvcmFnZSk7XG4gICAgICBjb25zb2xlLndhcm4oXG4gICAgICAgICdbd2ViLWtpdF0gaG9zdCBzdG9yYWdlIHRpbWVkIG91dDsgZmFsbGluZyBiYWNrIHRvIGxvY2FsU3RvcmFnZSBmb3IgdGhpcyBzZXNzaW9uLicsXG4gICAgICApO1xuICAgICAgcmVqZWN0KG5ldyBFcnJvcignSG9zdCBzdG9yYWdlIHRpbWVkIG91dCcpKTtcbiAgICB9LCBIT1NUX1NUT1JBR0VfVElNRU9VVF9NUyk7XG5cbiAgICBQcm9taXNlLnJlc29sdmUoKVxuICAgICAgLnRoZW4oZm4pXG4gICAgICAudGhlbihcbiAgICAgICAgKHZhbHVlKSA9PiB7XG4gICAgICAgICAgY2xlYXJUaW1lb3V0KHRpbWVyKTtcbiAgICAgICAgICBpZiAoIXNldHRsZWQpIHtcbiAgICAgICAgICAgIHNldHRsZWQgPSB0cnVlO1xuICAgICAgICAgICAgcmVzb2x2ZSh2YWx1ZSk7XG4gICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICAoZXJyKSA9PiB7XG4gICAgICAgICAgY2xlYXJUaW1lb3V0KHRpbWVyKTtcbiAgICAgICAgICBpZiAoIXNldHRsZWQpIHtcbiAgICAgICAgICAgIHNldHRsZWQgPSB0cnVlO1xuICAgICAgICAgICAgcmVqZWN0KGVycik7XG4gICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgKTtcbiAgfSk7XG59XG5cbmZ1bmN0aW9uIHJlYWRMb2NhbFN0b3JhZ2U8VD4oa2V5OiBzdHJpbmcsIGRlZmF1bHRWYWx1ZTogVCk6IFQge1xuICB0cnkge1xuICAgIGNvbnN0IHJhdyA9IGdsb2JhbFRoaXMubG9jYWxTdG9yYWdlPy5nZXRJdGVtKGtleSk7XG4gICAgaWYgKHJhdyA9PT0gbnVsbCB8fCByYXcgPT09IHVuZGVmaW5lZCkgcmV0dXJuIGRlZmF1bHRWYWx1ZTtcbiAgICByZXR1cm4gSlNPTi5wYXJzZShyYXcpIGFzIFQ7XG4gIH0gY2F0Y2gge1xuICAgIHJldHVybiBkZWZhdWx0VmFsdWU7XG4gIH1cbn1cblxuZnVuY3Rpb24gd3JpdGVMb2NhbFN0b3JhZ2Uoa2V5OiBzdHJpbmcsIHZhbHVlOiB1bmtub3duKTogdm9pZCB7XG4gIHRyeSB7XG4gICAgaWYgKHZhbHVlID09PSB1bmRlZmluZWQpIHtcbiAgICAgIGdsb2JhbFRoaXMubG9jYWxTdG9yYWdlPy5yZW1vdmVJdGVtKGtleSk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHNlcmlhbGl6ZWQgPSBKU09OLnN0cmluZ2lmeSh2YWx1ZSk7XG4gICAgaWYgKHNlcmlhbGl6ZWQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgZ2xvYmFsVGhpcy5sb2NhbFN0b3JhZ2U/LnNldEl0ZW0oa2V5LCBzZXJpYWxpemVkKTtcbiAgICB9XG4gIH0gY2F0Y2gge1xuICAgIC8vIE9wYXF1ZSBibG9iOiBpZnJhbWVzIGFuZCBxdW90YSBlcnJvcnMgdGhyb3c7IGlnbm9yZSBzYWZlbHkuXG4gIH1cbn1cblxuLyoqXG4gKiBSZWFkcyBwZXJzaXN0ZWQgSlNPTiBmb3IgYGtleWAsIGZhbGxpbmcgYmFjayB0byBgbG9jYWxTdG9yYWdlYCBhbmQgdGhlblxuICogYGRlZmF1bHRWYWx1ZWAgd2hlbiBtaXNzaW5nIG9yIHVucmVhZGFibGUuXG4gKi9cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBsb2FkU3RhdGU8VD4oa2V5OiBzdHJpbmcsIGRlZmF1bHRWYWx1ZTogVCk6IFByb21pc2U8VD4ge1xuICBjb25zdCBzdG9yYWdlID0gZ2V0UGlsbG93Zm9ydCgpPy5zdG9yYWdlO1xuICBpZiAoc3RvcmFnZT8uZ2V0KSB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHZhbHVlID0gYXdhaXQgY2FsbEhvc3RTdG9yYWdlKHN0b3JhZ2UsICgpID0+XG4gICAgICAgIHN0b3JhZ2UuZ2V0PFQ+KGtleSwgZGVmYXVsdFZhbHVlKSxcbiAgICAgICk7XG4gICAgICByZXR1cm4gdmFsdWUgPT09IG51bGwgfHwgdmFsdWUgPT09IHVuZGVmaW5lZCA/IGRlZmF1bHRWYWx1ZSA6IHZhbHVlO1xuICAgIH0gY2F0Y2gge1xuICAgICAgLy8gRmFsbCB0aHJvdWdoIHRvIGxvY2FsU3RvcmFnZSBmYWxsYmFjay5cbiAgICB9XG4gIH1cbiAgcmV0dXJuIHJlYWRMb2NhbFN0b3JhZ2Uoa2V5LCBkZWZhdWx0VmFsdWUpO1xufVxuXG4vKipcbiAqIFBlcnNpc3RzIEpTT04tc2VyaWFsaXphYmxlIGB2YWx1ZWAgdW5kZXIgYGtleWAgdmlhIHBsYXRmb3JtIHN0b3JhZ2UsIGZhbGxpbmdcbiAqIGJhY2sgdG8gYGxvY2FsU3RvcmFnZWAuIE5ldmVyIHRocm93cyBvbiBzdG9yYWdlIHVuYXZhaWxhYmlsaXR5LlxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gc2F2ZVN0YXRlPFQ+KGtleTogc3RyaW5nLCB2YWx1ZTogVCk6IFByb21pc2U8VD4ge1xuICBjb25zdCBzdG9yYWdlID0gZ2V0UGlsbG93Zm9ydCgpPy5zdG9yYWdlO1xuICBpZiAoc3RvcmFnZT8uc2V0KSB7XG4gICAgdHJ5IHtcbiAgICAgIHJldHVybiBhd2FpdCBjYWxsSG9zdFN0b3JhZ2Uoc3RvcmFnZSwgKCkgPT4gc3RvcmFnZS5zZXQoa2V5LCB2YWx1ZSkpO1xuICAgIH0gY2F0Y2gge1xuICAgICAgLy8gRmFsbCB0aHJvdWdoIHRvIGxvY2FsU3RvcmFnZSBmYWxsYmFjay5cbiAgICB9XG4gIH1cbiAgd3JpdGVMb2NhbFN0b3JhZ2Uoa2V5LCB2YWx1ZSk7XG4gIHJldHVybiB2YWx1ZTtcbn1cblxuLyoqIERlbGV0ZXMgYGtleWAgZnJvbSBwbGF0Zm9ybSBzdG9yYWdlIChvciBgbG9jYWxTdG9yYWdlYCBmYWxsYmFjaykuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gZGVsZXRlU3RhdGUoa2V5OiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcbiAgY29uc3Qgc3RvcmFnZSA9IGdldFBpbGxvd2ZvcnQoKT8uc3RvcmFnZTtcbiAgaWYgKHN0b3JhZ2U/LmRlbGV0ZSkge1xuICAgIHRyeSB7XG4gICAgICBhd2FpdCBjYWxsSG9zdFN0b3JhZ2Uoc3RvcmFnZSwgKCkgPT4gc3RvcmFnZS5kZWxldGUoa2V5KSk7XG4gICAgICByZXR1cm47XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBGYWxsIHRocm91Z2ggdG8gbG9jYWxTdG9yYWdlIGZhbGxiYWNrLlxuICAgIH1cbiAgfVxuICB0cnkge1xuICAgIGdsb2JhbFRoaXMubG9jYWxTdG9yYWdlPy5yZW1vdmVJdGVtKGtleSk7XG4gIH0gY2F0Y2gge1xuICAgIC8vIElnbm9yZSBpbiBvcGFxdWUgaWZyYW1lcy5cbiAgfVxufVxuXG5mdW5jdGlvbiBtaXJyb3JBdXRvU2F2ZVRvTG9jYWxTdG9yYWdlKFxuICBkYXRhOiB1bmtub3duLFxuICBvcHRpb25zOiBBdXRvU2F2ZU9wdGlvbnMsXG4pOiB2b2lkIHtcbiAgaWYgKGRhdGEgPT09IHVuZGVmaW5lZCB8fCBkYXRhID09PSBudWxsKSByZXR1cm47XG4gIGlmIChvcHRpb25zLmtleSkge1xuICAgIHdyaXRlTG9jYWxTdG9yYWdlKG9wdGlvbnMua2V5LCBkYXRhKTtcbiAgfSBlbHNlIGlmICh0eXBlb2YgZGF0YSA9PT0gJ29iamVjdCcgJiYgIUFycmF5LmlzQXJyYXkoZGF0YSkpIHtcbiAgICBmb3IgKGNvbnN0IFtrLCB2XSBvZiBPYmplY3QuZW50cmllcyhkYXRhIGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+KSkge1xuICAgICAgaWYgKHYgIT09IHVuZGVmaW5lZCkgd3JpdGVMb2NhbFN0b3JhZ2Uoaywgdik7XG4gICAgfVxuICB9XG59XG5cbmFzeW5jIGZ1bmN0aW9uIHBlcnNpc3RBdXRvU2F2ZVJlc3VsdChcbiAgZGF0YTogdW5rbm93bixcbiAgb3B0aW9uczogQXV0b1NhdmVPcHRpb25zLFxuKTogUHJvbWlzZTx2b2lkPiB7XG4gIGlmIChkYXRhID09PSB1bmRlZmluZWQgfHwgZGF0YSA9PT0gbnVsbCkgcmV0dXJuO1xuICBpZiAob3B0aW9ucy5rZXkpIHtcbiAgICBhd2FpdCBzYXZlU3RhdGUob3B0aW9ucy5rZXksIGRhdGEpO1xuICB9IGVsc2UgaWYgKHR5cGVvZiBkYXRhID09PSAnb2JqZWN0JyAmJiAhQXJyYXkuaXNBcnJheShkYXRhKSkge1xuICAgIGF3YWl0IFByb21pc2UuYWxsKFxuICAgICAgT2JqZWN0LmVudHJpZXMoZGF0YSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPilcbiAgICAgICAgLmZpbHRlcigoWywgdl0pID0+IHYgIT09IHVuZGVmaW5lZClcbiAgICAgICAgLm1hcCgoW2ssIHZdKSA9PiBzYXZlU3RhdGUoaywgdikpLFxuICAgICk7XG4gIH1cbn1cblxuLyoqXG4gKiBSZWdpc3RlcnMgYW4gYXV0by1zYXZlIGNhbGxiYWNrIHVzaW5nIGBwaWxsb3dmb3J0LnN0b3JhZ2Uub25BdXRvU2F2ZWAgd2hlblxuICogYXZhaWxhYmxlLCBvciBmYWxscyBiYWNrIHRvIGB2aXNpYmlsaXR5Y2hhbmdlYCwgYHBhZ2VoaWRlYCwgYW5kIGEgcGVyaW9kaWNcbiAqIHRpbWVyIHdyaXRpbmcgdGhyb3VnaCBgc2F2ZVN0YXRlYC4gUmV0dXJucyBgdW5zdWJzY3JpYmUoKWAuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiByZWdpc3RlckF1dG9TYXZlKFxuICBjYWxsYmFjazogQXV0b1NhdmVDYWxsYmFjayxcbiAgb3B0aW9uczogQXV0b1NhdmVPcHRpb25zID0ge30sXG4pOiAoKSA9PiB2b2lkIHtcbiAgY29uc3Qgc3RvcmFnZSA9IGdldFBpbGxvd2ZvcnQoKT8uc3RvcmFnZTtcbiAgaWYgKHN0b3JhZ2U/Lm9uQXV0b1NhdmUgJiYgIXRpbWVkT3V0U3RvcmFnZXMuaGFzKHN0b3JhZ2UpKSB7XG4gICAgcmV0dXJuIHN0b3JhZ2Uub25BdXRvU2F2ZShhc3luYyAocmVhc29uKSA9PiB7XG4gICAgICBjb25zdCBkYXRhID0gYXdhaXQgY2FsbGJhY2socmVhc29uKTtcbiAgICAgIGlmICh0aW1lZE91dFN0b3JhZ2VzLmhhcyhzdG9yYWdlKSkge1xuICAgICAgICBhd2FpdCBwZXJzaXN0QXV0b1NhdmVSZXN1bHQoZGF0YSwgb3B0aW9ucyk7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgICAvLyBNaXJyb3IgdG8gbG9jYWxTdG9yYWdlIChjYXVnaHQgbm8tb3AgaW4gcmVhbCBQaWxsb3dmb3J0IGdhbWUgaWZyYW1lcylcbiAgICAgIC8vIHNvIGhvc3RsZXNzIGlmcmFtZXMgc3RpbGwgcGVyc2lzdCBpZiBubyBlYXJsaWVyIHJlYWQgdGltZWQgb3V0LCB3aGlsZVxuICAgICAgLy8gcmV0dXJuaW5nIGBkYXRhYCBwcmVzZXJ2ZXMgc3RvcmFnZS5qcydzIHNldEJhdGNoICsgZmx1c2hJbW1lZGlhdGUuXG4gICAgICBtaXJyb3JBdXRvU2F2ZVRvTG9jYWxTdG9yYWdlKGRhdGEsIG9wdGlvbnMpO1xuICAgICAgcmV0dXJuIGRhdGE7XG4gICAgfSwgb3B0aW9ucyk7XG4gIH1cblxuICBsZXQgZGlzcG9zZWQgPSBmYWxzZTtcbiAgY29uc3QgcnVuID0gYXN5bmMgKHJlYXNvbjogc3RyaW5nKSA9PiB7XG4gICAgaWYgKGRpc3Bvc2VkKSByZXR1cm47XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGRhdGEgPSBhd2FpdCBjYWxsYmFjayhyZWFzb24pO1xuICAgICAgYXdhaXQgcGVyc2lzdEF1dG9TYXZlUmVzdWx0KGRhdGEsIG9wdGlvbnMpO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zb2xlLmVycm9yKCdbd2ViLWtpdF0gYXV0by1zYXZlOicsIGVycm9yKTtcbiAgICB9XG4gIH07XG5cbiAgY29uc3QgYWJvcnQgPSBuZXcgQWJvcnRDb250cm9sbGVyKCk7XG4gIGNvbnN0IGxpc3RlbmVyT3B0cyA9IHtzaWduYWw6IGFib3J0LnNpZ25hbH07XG4gIGNvbnN0IGRvYyA9IChnbG9iYWxUaGlzIGFzIHtkb2N1bWVudD86IERvY3VtZW50fSkuZG9jdW1lbnQ7XG4gIGNvbnN0IHdpbiA9IChnbG9iYWxUaGlzIGFzIHt3aW5kb3c/OiBXaW5kb3d9KS53aW5kb3c7XG4gIGRvYz8uYWRkRXZlbnRMaXN0ZW5lcihcbiAgICAndmlzaWJpbGl0eWNoYW5nZScsXG4gICAgKCkgPT4ge1xuICAgICAgaWYgKGRvYz8udmlzaWJpbGl0eVN0YXRlID09PSAnaGlkZGVuJykgdm9pZCBydW4oJ3Zpc2liaWxpdHljaGFuZ2UnKTtcbiAgICB9LFxuICAgIGxpc3RlbmVyT3B0cyxcbiAgKTtcbiAgd2luPy5hZGRFdmVudExpc3RlbmVyKCdwYWdlaGlkZScsICgpID0+IHZvaWQgcnVuKCdwYWdlaGlkZScpLCBsaXN0ZW5lck9wdHMpO1xuXG4gIGNvbnN0IHJhd0ludGVydmFsID0gb3B0aW9ucy5pbnRlcnZhbE1zID8/IDEwMDAwO1xuICBsZXQgdGltZXI6IFJldHVyblR5cGU8dHlwZW9mIHNldEludGVydmFsPiB8IG51bGwgPSBudWxsO1xuICBpZiAoTnVtYmVyLmlzRmluaXRlKHJhd0ludGVydmFsKSAmJiByYXdJbnRlcnZhbCA+IDApIHtcbiAgICBjb25zdCBjbGFtcGVkTXMgPSBNYXRoLm1heCgxMDAwLCByYXdJbnRlcnZhbCk7XG4gICAgdGltZXIgPSBzZXRJbnRlcnZhbCgoKSA9PiB2b2lkIHJ1bignaW50ZXJ2YWwnKSwgY2xhbXBlZE1zKTtcbiAgfVxuXG4gIHJldHVybiAoKSA9PiB7XG4gICAgZGlzcG9zZWQgPSB0cnVlO1xuICAgIGFib3J0LmFib3J0KCk7XG4gICAgaWYgKHRpbWVyICE9PSBudWxsKSBjbGVhckludGVydmFsKHRpbWVyKTtcbiAgfTtcbn1cblxuLyoqXG4gKiBTaG93cyBvciB1cGRhdGVzIHRvdWNoIGNvbnRyb2xzIG9uIHBob25lcywgb3IgaGlkZXMgdGhlbSB3aGVuIGBudWxsYC5cbiAqIFNhZmUgbm8tb3Agd2hlbiB0aGUgdG91Y2gtZ2FtZXBhZCBzY3JpcHQgaXMgbm90IGxvYWRlZC5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHNldFRvdWNoQ29udHJvbHMoY29udHJvbHM6IEdhbWVwYWRDb250cm9scyB8IG51bGwpOiB2b2lkIHtcbiAgdHJ5IHtcbiAgICAoXG4gICAgICBnbG9iYWxUaGlzIGFzIHtwaWxsb3dmb3J0PzogUGlsbG93Zm9ydEdsb2JhbH1cbiAgICApLnBpbGxvd2ZvcnQ/LmdhbWVwYWQ/LnNldENvbnRyb2xzKGNvbnRyb2xzKTtcbiAgfSBjYXRjaCB7XG4gICAgLy8gSWdub3JlIGlmIHRvdWNoLWdhbWVwYWQgaG9zdCBzY3JpcHQgaXMgdW5hdmFpbGFibGUuXG4gIH1cbn1cbiIsICIvKipcbiAqIEBmaWxlb3ZlcnZpZXcgRW5naW5lLWFnbm9zdGljIFdlYiBBdWRpbyBwbHVtYmluZyBmb3IgUGlsbG93Zm9ydCBXZWIgZ2FtZXMuXG4gKlxuICogSGFuZGxlcyBmaXJzdC1nZXN0dXJlIEF1ZGlvQ29udGV4dCB1bmxvY2ssIGlmcmFtZS1zYWZlIGBmZXRjaChzdHJpbmcpYCBhdWRpb1xuICogbG9hZGluZywgbG9vcGluZyBCR00gd2l0aCBjcm9zc2ZhZGUvc3RvcCwgcmF0ZS1saW1pdGVkIG9uZS1zaG90IFNGWCwgdm9sdW1lXG4gKiBidXNlcywgYW5kIG9wdGlvbmFsIG11dGUgcGVyc2lzdGVuY2UuIENvbnRhaW5zIG5vIHByZXNldCBzb3VuZHM7IGV4cG9zZXNcbiAqIGBjb250ZXh0YCBhbmQgYHNmeEdhaW5gL2BiZ21HYWluYCBzbyBnYW1lcyB3aXRoIGN1c3RvbSBXZWIgQXVkaW8gc3ludGhzIGNhblxuICogY29ubmVjdCBpbnRvIHRoZSBzYW1lIHVubG9ja2VkLCBtdXRlLWF3YXJlIGJ1cy5cbiAqL1xuXG5pbXBvcnQge2xvYWRTdGF0ZSwgc2F2ZVN0YXRlfSBmcm9tICdAcGlsbG93Zm9ydC93ZWIta2l0L3BsYXRmb3JtJztcblxuLyoqIE9wdGlvbnMgZm9yIGNyZWF0ZUF1ZGlvKCkuICovXG5leHBvcnQgaW50ZXJmYWNlIEF1ZGlvT3B0aW9ucyB7XG4gIC8qKiBJbml0aWFsIEJHTSBidXMgZ2FpbiBpbiBbMCwgMV0uIERlZmF1bHQgMC41LiAqL1xuICBiZ21Wb2x1bWU/OiBudW1iZXI7XG4gIC8qKiBJbml0aWFsIFNGWCBidXMgZ2FpbiBpbiBbMCwgMV0uIERlZmF1bHQgMC44LiAqL1xuICBzZnhWb2x1bWU/OiBudW1iZXI7XG4gIC8qKiBJbml0aWFsIG11dGUgc3RhdGUgKG92ZXJyaWRkZW4gaWYgYG11dGVTdG9yYWdlS2V5YCBoYXMgYSBzYXZlZCB2YWx1ZSkuICovXG4gIG11dGVkPzogYm9vbGVhbjtcbiAgLyoqIFdoZW4gc2V0LCBsb2FkcyBhbmQgcGVyc2lzdHMgdGhlIG11dGUgYm9vbGVhbiB1bmRlciB0aGlzIHN0b3JhZ2Uga2V5LiAqL1xuICBtdXRlU3RvcmFnZUtleT86IHN0cmluZztcbiAgLyoqIERlZmF1bHQgbWluaW11bSBtcyBiZXR3ZWVuIGlkZW50aWNhbCBTRlggcGxheXMuIERlZmF1bHQgNDAuICovXG4gIGRlZmF1bHRTZnhNaW5HYXBNcz86IG51bWJlcjtcbiAgLyoqIFRlc3QgaG9vayBmb3Igc3VwcGx5aW5nIGEgZmFrZSBBdWRpb0NvbnRleHQuICovXG4gIGNyZWF0ZUNvbnRleHQ/OiAoKSA9PiBBdWRpb0NvbnRleHQ7XG4gIC8qKiBUZXN0IGhvb2sgZm9yIHRoZSBtb25vdG9uaWMgY2xvY2sgKG1zKS4gRGVmYXVsdHMgdG8gYHBlcmZvcm1hbmNlLm5vd2AuICovXG4gIG5vdz86ICgpID0+IG51bWJlcjtcbn1cblxuLyoqIE9wdGlvbnMgZm9yIHBsYXlCZ20oKS4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgQmdtUGxheU9wdGlvbnMge1xuICBsb29wPzogYm9vbGVhbjtcbiAgLyoqIFBlci10cmFjayBnYWluIG11bHRpcGxpZXIgaW4gWzAsIDFdLiBEZWZhdWx0IDEuICovXG4gIHZvbHVtZT86IG51bWJlcjtcbiAgLyoqIE9wdGlvbmFsIGZhZGUtaW4vb3V0IGR1cmF0aW9uIGluIG1zLiBEZWZhdWx0IDAuICovXG4gIGZhZGVNcz86IG51bWJlcjtcbn1cblxuLyoqIE9wdGlvbnMgZm9yIHBsYXlTZngoKS4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgU2Z4UGxheU9wdGlvbnMge1xuICAvKiogUGVyLXBsYXkgZ2FpbiBtdWx0aXBsaWVyIGluIFswLCAxXS4gRGVmYXVsdCAxLiAqL1xuICB2b2x1bWU/OiBudW1iZXI7XG4gIC8qKiBCYXNlIHBsYXliYWNrIHJhdGUuIERlZmF1bHQgMS4gKi9cbiAgcmF0ZT86IG51bWJlcjtcbiAgLyoqIFJhbmRvbSBcdTAwQjEgcGxheWJhY2sgcmF0ZSBzcHJlYWQgKGUuZy4gMC4wOCBcdTIxOTIgW3JhdGUtMC4wOCwgcmF0ZSswLjA4XSkuICovXG4gIGppdHRlcj86IG51bWJlcjtcbiAgLyoqIE1pbmltdW0gbXMgYmV0d2VlbiBwbGF5cyBvZiB0aGUgc2FtZSBrZXkuIERlZmF1bHRzIHRvIGBkZWZhdWx0U2Z4TWluR2FwTXNgLiAqL1xuICBtaW5HYXBNcz86IG51bWJlcjtcbn1cblxuLyoqIEhhbmRsZSByZXR1cm5lZCBieSBjcmVhdGVBdWRpbygpLiAqL1xuZXhwb3J0IGludGVyZmFjZSBBdWRpb01hbmFnZXIge1xuICAvKiogVW5sb2NrZWQgQXVkaW9Db250ZXh0IChudWxsIGJlZm9yZSBmaXJzdCB1bmxvY2sgb3Igd2hlbiB1bnN1cHBvcnRlZCkuICovXG4gIHJlYWRvbmx5IGNvbnRleHQ6IEF1ZGlvQ29udGV4dCB8IG51bGw7XG4gIC8qKiBCR00gZ2FpbiBidXMgZm9yIGN1c3RvbSByb3V0aW5nLiAqL1xuICByZWFkb25seSBiZ21HYWluOiBHYWluTm9kZSB8IG51bGw7XG4gIC8qKiBTRlggZ2FpbiBidXMgZm9yIGN1c3RvbSBXZWIgQXVkaW8gc3ludGhzLiAqL1xuICByZWFkb25seSBzZnhHYWluOiBHYWluTm9kZSB8IG51bGw7XG4gIC8qKiBMYXppbHkgY3JlYXRlcyBhbmQgcmVzdW1lcyB0aGUgQXVkaW9Db250ZXh0OyBzYWZlIHRvIGNhbGwgcmVwZWF0ZWRseS4gKi9cbiAgdW5sb2NrKCk6IFByb21pc2U8dm9pZD47XG4gIC8qKiBQcmVsb2FkcyBuYW1lZCBhdWRpbyBVUkxzIGluIHBhcmFsbGVsOyBuZXZlciByZWplY3RzIG9uIG1pc3NpbmcgZmlsZXMuICovXG4gIGxvYWQoXG4gICAgdHJhY2tzOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmcgfCBVUkw+LFxuICApOiBQcm9taXNlPHtsb2FkZWQ6IHN0cmluZ1tdOyBmYWlsZWQ6IHN0cmluZ1tdfT47XG4gIC8qKiBQbGF5cyBhIHByZWxvYWRlZCBrZXkgb3IgVVJMIGFzIGxvb3BpbmcgQkdNLiAqL1xuICBwbGF5QmdtKGtleU9yVXJsOiBzdHJpbmcsIG9wdGlvbnM/OiBCZ21QbGF5T3B0aW9ucyk6IHZvaWQ7XG4gIC8qKiBTdG9wcyBhY3RpdmUgQkdNICh3aXRoIG9wdGlvbmFsIGZhZGUtb3V0IGluIG1zKS4gKi9cbiAgc3RvcEJnbShmYWRlTXM/OiBudW1iZXIpOiB2b2lkO1xuICAvKiogUGxheXMgYSBwcmVsb2FkZWQga2V5IG9yIFVSTCBhcyBhIG9uZS1zaG90IFNGWC4gKi9cbiAgcGxheVNmeChrZXlPclVybDogc3RyaW5nLCBvcHRpb25zPzogU2Z4UGxheU9wdGlvbnMpOiB2b2lkO1xuICBzZXRNdXRlZChtdXRlZDogYm9vbGVhbik6IHZvaWQ7XG4gIHRvZ2dsZU11dGUoKTogYm9vbGVhbjtcbiAgaXNNdXRlZCgpOiBib29sZWFuO1xuICBzZXRCZ21Wb2x1bWUodm9sdW1lOiBudW1iZXIpOiB2b2lkO1xuICBzZXRTZnhWb2x1bWUodm9sdW1lOiBudW1iZXIpOiB2b2lkO1xuICAvKiogU3RvcHMgYXVkaW8sIHJlbW92ZXMgZ2VzdHVyZSBsaXN0ZW5lcnMsIGFuZCBjbG9zZXMgdGhlIEF1ZGlvQ29udGV4dC4gKi9cbiAgZGlzcG9zZSgpOiB2b2lkO1xufVxuXG5mdW5jdGlvbiBjbGFtcDAxKHY6IG51bWJlcik6IG51bWJlciB7XG4gIHJldHVybiBOdW1iZXIuaXNGaW5pdGUodikgPyBNYXRoLm1pbigxLCBNYXRoLm1heCgwLCB2KSkgOiAwO1xufVxuXG5hc3luYyBmdW5jdGlvbiByZWFkU2F2ZWRNdXRlKGtleTogc3RyaW5nKTogUHJvbWlzZTxib29sZWFuIHwgbnVsbD4ge1xuICBjb25zdCB2YWwgPSBhd2FpdCBsb2FkU3RhdGU8Ym9vbGVhbiB8IG51bGw+KGtleSwgbnVsbCk7XG4gIHJldHVybiB0eXBlb2YgdmFsID09PSAnYm9vbGVhbicgPyB2YWwgOiBudWxsO1xufVxuXG5mdW5jdGlvbiB3cml0ZVNhdmVkTXV0ZShrZXk6IHN0cmluZywgbXV0ZWQ6IGJvb2xlYW4pOiB2b2lkIHtcbiAgdm9pZCBzYXZlU3RhdGUoa2V5LCBtdXRlZCk7XG59XG5cbi8qKiBDcmVhdGVzIGFuIGVuZ2luZS1hZ25vc3RpYyBXZWIgQXVkaW8gbWFuYWdlciB3aXRoIGF1dG9tYXRpYyBnZXN0dXJlIHVubG9jay4gKi9cbmV4cG9ydCBmdW5jdGlvbiBjcmVhdGVBdWRpbyhvcHRpb25zOiBBdWRpb09wdGlvbnMgPSB7fSk6IEF1ZGlvTWFuYWdlciB7XG4gIGxldCBiZ21Wb2x1bWUgPSBjbGFtcDAxKG9wdGlvbnMuYmdtVm9sdW1lID8/IDAuNSk7XG4gIGxldCBzZnhWb2x1bWUgPSBjbGFtcDAxKG9wdGlvbnMuc2Z4Vm9sdW1lID8/IDAuOCk7XG4gIGxldCBtdXRlZCA9IEJvb2xlYW4ob3B0aW9ucy5tdXRlZCA/PyBmYWxzZSk7XG4gIGNvbnN0IG11dGVTdG9yYWdlS2V5ID0gb3B0aW9ucy5tdXRlU3RvcmFnZUtleTtcbiAgY29uc3QgZGVmYXVsdFNmeE1pbkdhcE1zID0gTWF0aC5tYXgoMCwgb3B0aW9ucy5kZWZhdWx0U2Z4TWluR2FwTXMgPz8gNDApO1xuICBjb25zdCBub3cgPSBvcHRpb25zLm5vdyA/PyAoKCkgPT4gcGVyZm9ybWFuY2Uubm93KCkpO1xuXG4gIGxldCBjdHg6IEF1ZGlvQ29udGV4dCB8IG51bGwgPSBudWxsO1xuICBsZXQgbWFzdGVyR2FpbjogR2Fpbk5vZGUgfCBudWxsID0gbnVsbDtcbiAgbGV0IGJnbUdhaW46IEdhaW5Ob2RlIHwgbnVsbCA9IG51bGw7XG4gIGxldCBzZnhHYWluOiBHYWluTm9kZSB8IG51bGwgPSBudWxsO1xuICBsZXQgZGlzcG9zZWQgPSBmYWxzZTtcbiAgbGV0IG11dGVFeHBsaWNpdGx5U2V0ID0gZmFsc2U7XG5cbiAgY29uc3QgcmF3Qnl0ZXMgPSBuZXcgTWFwPHN0cmluZywgQXJyYXlCdWZmZXI+KCk7XG4gIGNvbnN0IGRlY29kZWQgPSBuZXcgTWFwPHN0cmluZywgQXVkaW9CdWZmZXI+KCk7XG4gIGNvbnN0IHBlbmRpbmdMb2FkcyA9IG5ldyBNYXA8c3RyaW5nLCBQcm9taXNlPHZvaWQ+PigpO1xuICBjb25zdCByZWdpc3RlcmVkS2V5cyA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICBjb25zdCBwZW5kaW5nRGVjb2RlcyA9IG5ldyBNYXA8c3RyaW5nLCBQcm9taXNlPEF1ZGlvQnVmZmVyIHwgbnVsbD4+KCk7XG4gIGNvbnN0IGxhc3RTZnhBdCA9IG5ldyBNYXA8c3RyaW5nLCBudW1iZXI+KCk7XG5cbiAgbGV0IGN1cnJlbnRCZ206IHtcbiAgICBrZXk6IHN0cmluZztcbiAgICBzb3VyY2U6IEF1ZGlvQnVmZmVyU291cmNlTm9kZTtcbiAgICBnYWluOiBHYWluTm9kZTtcbiAgfSB8IG51bGwgPSBudWxsO1xuICBsZXQgcGVuZGluZ0JnbToge2tleTogc3RyaW5nOyBvcHRzOiBCZ21QbGF5T3B0aW9uc30gfCBudWxsID0gbnVsbDtcbiAgbGV0IGxvYWRpbmdCZ21LZXk6IHN0cmluZyB8IG51bGwgPSBudWxsO1xuICBsZXQgYmdtR2VuZXJhdGlvbiA9IDA7XG5cbiAgaWYgKG11dGVTdG9yYWdlS2V5KSB7XG4gICAgdm9pZCByZWFkU2F2ZWRNdXRlKG11dGVTdG9yYWdlS2V5KS50aGVuKChzYXZlZCkgPT4ge1xuICAgICAgaWYgKCFkaXNwb3NlZCAmJiAhbXV0ZUV4cGxpY2l0bHlTZXQgJiYgc2F2ZWQgIT09IG51bGwpIHtcbiAgICAgICAgbXV0ZWQgPSBzYXZlZDtcbiAgICAgICAgc3luY0dhaW5zKCk7XG4gICAgICB9XG4gICAgfSk7XG4gIH1cblxuICBmdW5jdGlvbiBzeW5jR2FpbnMoKTogdm9pZCB7XG4gICAgaWYgKG1hc3RlckdhaW4pIG1hc3RlckdhaW4uZ2Fpbi52YWx1ZSA9IG11dGVkID8gMCA6IDE7XG4gICAgaWYgKGJnbUdhaW4pIGJnbUdhaW4uZ2Fpbi52YWx1ZSA9IGJnbVZvbHVtZTtcbiAgICBpZiAoc2Z4R2Fpbikgc2Z4R2Fpbi5nYWluLnZhbHVlID0gc2Z4Vm9sdW1lO1xuICB9XG5cbiAgZnVuY3Rpb24gZW5zdXJlQ29udGV4dCgpOiBBdWRpb0NvbnRleHQgfCBudWxsIHtcbiAgICBpZiAoZGlzcG9zZWQpIHJldHVybiBudWxsO1xuICAgIGlmIChjdHgpIHJldHVybiBjdHg7XG4gICAgY29uc3QgY3RvciA9XG4gICAgICBvcHRpb25zLmNyZWF0ZUNvbnRleHQgPz9cbiAgICAgICgoKSA9PiB7XG4gICAgICAgIGNvbnN0IEF1ZGlvQ3R4ID1cbiAgICAgICAgICBnbG9iYWxUaGlzLkF1ZGlvQ29udGV4dCA/P1xuICAgICAgICAgIChnbG9iYWxUaGlzIGFzIHt3ZWJraXRBdWRpb0NvbnRleHQ/OiB0eXBlb2YgQXVkaW9Db250ZXh0fSlcbiAgICAgICAgICAgIC53ZWJraXRBdWRpb0NvbnRleHQ7XG4gICAgICAgIGlmICghQXVkaW9DdHgpIHRocm93IG5ldyBFcnJvcignQXVkaW9Db250ZXh0IHVuYXZhaWxhYmxlJyk7XG4gICAgICAgIHJldHVybiBuZXcgQXVkaW9DdHgoKTtcbiAgICAgIH0pO1xuICAgIHRyeSB7XG4gICAgICBjdHggPSBjdG9yKCk7XG4gICAgICBtYXN0ZXJHYWluID0gY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgIGJnbUdhaW4gPSBjdHguY3JlYXRlR2FpbigpO1xuICAgICAgc2Z4R2FpbiA9IGN0eC5jcmVhdGVHYWluKCk7XG4gICAgICBiZ21HYWluLmNvbm5lY3QobWFzdGVyR2Fpbik7XG4gICAgICBzZnhHYWluLmNvbm5lY3QobWFzdGVyR2Fpbik7XG4gICAgICBtYXN0ZXJHYWluLmNvbm5lY3QoY3R4LmRlc3RpbmF0aW9uKTtcbiAgICAgIHN5bmNHYWlucygpO1xuICAgICAgcmV0dXJuIGN0eDtcbiAgICB9IGNhdGNoIHtcbiAgICAgIGN0eCA9IG51bGw7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG4gIH1cblxuICBhc3luYyBmdW5jdGlvbiBmZXRjaEJ5dGVzKHVybDogc3RyaW5nIHwgVVJMKTogUHJvbWlzZTxBcnJheUJ1ZmZlciB8IG51bGw+IHtcbiAgICB0cnkge1xuICAgICAgLy8gUGxhaW4gc3RyaW5nIGZldGNoKCkgd29ya3MgaW5zaWRlIHRoZSBibG9iOiBwcmV2aWV3IGlmcmFtZSBicmlkZ2UuXG4gICAgICBjb25zdCByZXMgPSBhd2FpdCBmZXRjaChTdHJpbmcodXJsKSk7XG4gICAgICBpZiAoIXJlcy5vaykgcmV0dXJuIG51bGw7XG4gICAgICByZXR1cm4gYXdhaXQgcmVzLmFycmF5QnVmZmVyKCk7XG4gICAgfSBjYXRjaCB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG4gIH1cblxuICBhc3luYyBmdW5jdGlvbiByZXNvbHZlQnVmZmVyKGtleU9yVXJsOiBzdHJpbmcpOiBQcm9taXNlPEF1ZGlvQnVmZmVyIHwgbnVsbD4ge1xuICAgIGlmIChkaXNwb3NlZCkgcmV0dXJuIG51bGw7XG4gICAgY29uc3QgY2FjaGVkID0gZGVjb2RlZC5nZXQoa2V5T3JVcmwpO1xuICAgIGlmIChjYWNoZWQpIHJldHVybiBjYWNoZWQ7XG4gICAgY29uc3QgaW5mbGlnaHQgPSBwZW5kaW5nRGVjb2Rlcy5nZXQoa2V5T3JVcmwpO1xuICAgIGlmIChpbmZsaWdodCkgcmV0dXJuIGluZmxpZ2h0O1xuXG4gICAgY29uc3QgdGFzayA9IChhc3luYyAoKSA9PiB7XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBwZW5kaW5nTG9hZCA9IHBlbmRpbmdMb2Fkcy5nZXQoa2V5T3JVcmwpO1xuICAgICAgICBpZiAocGVuZGluZ0xvYWQpIHtcbiAgICAgICAgICBhd2FpdCBwZW5kaW5nTG9hZDtcbiAgICAgICAgICBpZiAoZGlzcG9zZWQpIHJldHVybiBudWxsO1xuICAgICAgICAgIGNvbnN0IGFmdGVyTG9hZCA9IGRlY29kZWQuZ2V0KGtleU9yVXJsKTtcbiAgICAgICAgICBpZiAoYWZ0ZXJMb2FkKSByZXR1cm4gYWZ0ZXJMb2FkO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGF1ZGlvQ3R4ID0gZW5zdXJlQ29udGV4dCgpO1xuICAgICAgICBpZiAoIWF1ZGlvQ3R4KSByZXR1cm4gbnVsbDtcbiAgICAgICAgbGV0IGJ5dGVzID0gcmF3Qnl0ZXMuZ2V0KGtleU9yVXJsKTtcbiAgICAgICAgaWYgKCFieXRlcykge1xuICAgICAgICAgIGlmIChyZWdpc3RlcmVkS2V5cy5oYXMoa2V5T3JVcmwpKSByZXR1cm4gbnVsbDtcbiAgICAgICAgICBjb25zdCBmZXRjaGVkID0gYXdhaXQgZmV0Y2hCeXRlcyhrZXlPclVybCk7XG4gICAgICAgICAgaWYgKCFmZXRjaGVkIHx8IGRpc3Bvc2VkKSByZXR1cm4gbnVsbDtcbiAgICAgICAgICBieXRlcyA9IGZldGNoZWQ7XG4gICAgICAgIH1cbiAgICAgICAgLy8gU2xpY2Ugc28gZGVjb2RlQXVkaW9EYXRhIGRldGFjaGluZyB0aGUgYnVmZmVyIGRvZXMgbm90IGNvcnJ1cHQgY2FjaGUuXG4gICAgICAgIGNvbnN0IGJ1ZiA9IGF3YWl0IGF1ZGlvQ3R4LmRlY29kZUF1ZGlvRGF0YShieXRlcy5zbGljZSgwKSk7XG4gICAgICAgIGlmIChkaXNwb3NlZCkgcmV0dXJuIG51bGw7XG4gICAgICAgIHJhd0J5dGVzLmRlbGV0ZShrZXlPclVybCk7XG4gICAgICAgIGRlY29kZWQuc2V0KGtleU9yVXJsLCBidWYpO1xuICAgICAgICByZXR1cm4gYnVmO1xuICAgICAgfSBjYXRjaCB7XG4gICAgICAgIHJhd0J5dGVzLmRlbGV0ZShrZXlPclVybCk7XG4gICAgICAgIHJldHVybiBudWxsO1xuICAgICAgfSBmaW5hbGx5IHtcbiAgICAgICAgcGVuZGluZ0RlY29kZXMuZGVsZXRlKGtleU9yVXJsKTtcbiAgICAgIH1cbiAgICB9KSgpO1xuICAgIHBlbmRpbmdEZWNvZGVzLnNldChrZXlPclVybCwgdGFzayk7XG4gICAgcmV0dXJuIHRhc2s7XG4gIH1cblxuICBmdW5jdGlvbiBzdG9wQmdtKGZhZGVNcyA9IDApOiB2b2lkIHtcbiAgICBiZ21HZW5lcmF0aW9uKys7XG4gICAgcGVuZGluZ0JnbSA9IG51bGw7XG4gICAgbG9hZGluZ0JnbUtleSA9IG51bGw7XG4gICAgaWYgKCFjdXJyZW50QmdtKSByZXR1cm47XG4gICAgY29uc3QgYWN0aXZlID0gY3VycmVudEJnbTtcbiAgICBjdXJyZW50QmdtID0gbnVsbDtcbiAgICB0cnkge1xuICAgICAgaWYgKGZhZGVNcyA+IDAgJiYgY3R4ICYmIGFjdGl2ZS5nYWluLmdhaW4ubGluZWFyUmFtcFRvVmFsdWVBdFRpbWUpIHtcbiAgICAgICAgY29uc3QgdCA9IGN0eC5jdXJyZW50VGltZTtcbiAgICAgICAgYWN0aXZlLmdhaW4uZ2Fpbi5jYW5jZWxTY2hlZHVsZWRWYWx1ZXM/Lih0KTtcbiAgICAgICAgYWN0aXZlLmdhaW4uZ2Fpbi5zZXRWYWx1ZUF0VGltZT8uKGFjdGl2ZS5nYWluLmdhaW4udmFsdWUsIHQpO1xuICAgICAgICBhY3RpdmUuZ2Fpbi5nYWluLmxpbmVhclJhbXBUb1ZhbHVlQXRUaW1lKDAsIHQgKyBmYWRlTXMgLyAxMDAwKTtcbiAgICAgICAgYWN0aXZlLnNvdXJjZS5zdG9wKHQgKyBmYWRlTXMgLyAxMDAwKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGFjdGl2ZS5zb3VyY2Uuc3RvcCgpO1xuICAgICAgfVxuICAgIH0gY2F0Y2gge1xuICAgICAgLy8gU291cmNlIG1heSBhbHJlYWR5IGhhdmUgZW5kZWQuXG4gICAgfVxuICB9XG5cbiAgZnVuY3Rpb24gc3RhcnRCZ21Ob3coa2V5OiBzdHJpbmcsIG9wdHM6IEJnbVBsYXlPcHRpb25zLCBnZW46IG51bWJlcik6IHZvaWQge1xuICAgIGxvYWRpbmdCZ21LZXkgPSBrZXk7XG4gICAgdm9pZCByZXNvbHZlQnVmZmVyKGtleSkudGhlbigoYnVmZmVyKSA9PiB7XG4gICAgICBpZiAoZ2VuID09PSBiZ21HZW5lcmF0aW9uICYmIGxvYWRpbmdCZ21LZXkgPT09IGtleSkge1xuICAgICAgICBsb2FkaW5nQmdtS2V5ID0gbnVsbDtcbiAgICAgIH1cbiAgICAgIGlmIChkaXNwb3NlZCB8fCBnZW4gIT09IGJnbUdlbmVyYXRpb24gfHwgIWJ1ZmZlciB8fCAhY3R4IHx8ICFiZ21HYWluKSB7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIGlmIChjdHguc3RhdGUgPT09ICdzdXNwZW5kZWQnKSB7XG4gICAgICAgIHBlbmRpbmdCZ20gPSB7a2V5LCBvcHRzfTtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgICAgY29uc3Qgc291cmNlID0gY3R4LmNyZWF0ZUJ1ZmZlclNvdXJjZSgpO1xuICAgICAgY29uc3QgZ2FpbiA9IGN0eC5jcmVhdGVHYWluKCk7XG4gICAgICBjb25zdCB0YXJnZXRWb2wgPSBjbGFtcDAxKG9wdHMudm9sdW1lID8/IDEpO1xuICAgICAgc291cmNlLmJ1ZmZlciA9IGJ1ZmZlcjtcbiAgICAgIHNvdXJjZS5sb29wID0gb3B0cy5sb29wID8/IHRydWU7XG4gICAgICBzb3VyY2UuY29ubmVjdChnYWluKTtcbiAgICAgIGdhaW4uY29ubmVjdChiZ21HYWluKTtcbiAgICAgIGNvbnN0IGZhZGVNcyA9IE1hdGgubWF4KDAsIG9wdHMuZmFkZU1zID8/IDApO1xuICAgICAgaWYgKGZhZGVNcyA+IDAgJiYgZ2Fpbi5nYWluLmxpbmVhclJhbXBUb1ZhbHVlQXRUaW1lKSB7XG4gICAgICAgIGNvbnN0IHQgPSBjdHguY3VycmVudFRpbWU7XG4gICAgICAgIGdhaW4uZ2Fpbi5zZXRWYWx1ZUF0VGltZT8uKDAsIHQpO1xuICAgICAgICBnYWluLmdhaW4ubGluZWFyUmFtcFRvVmFsdWVBdFRpbWUodGFyZ2V0Vm9sLCB0ICsgZmFkZU1zIC8gMTAwMCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBnYWluLmdhaW4udmFsdWUgPSB0YXJnZXRWb2w7XG4gICAgICB9XG4gICAgICBzb3VyY2Uub25lbmRlZCA9ICgpID0+IHtcbiAgICAgICAgaWYgKGN1cnJlbnRCZ20/LnNvdXJjZSA9PT0gc291cmNlKSB7XG4gICAgICAgICAgY3VycmVudEJnbSA9IG51bGw7XG4gICAgICAgIH1cbiAgICAgIH07XG4gICAgICBzb3VyY2Uuc3RhcnQoKTtcbiAgICAgIGN1cnJlbnRCZ20gPSB7a2V5LCBzb3VyY2UsIGdhaW59O1xuICAgIH0pO1xuICB9XG5cbiAgZnVuY3Rpb24gcGxheUJnbShrZXlPclVybDogc3RyaW5nLCBvcHRzOiBCZ21QbGF5T3B0aW9ucyA9IHt9KTogdm9pZCB7XG4gICAgaWYgKGRpc3Bvc2VkKSByZXR1cm47XG4gICAgaWYgKGN1cnJlbnRCZ20/LmtleSA9PT0ga2V5T3JVcmwgfHwgbG9hZGluZ0JnbUtleSA9PT0ga2V5T3JVcmwpIHJldHVybjtcbiAgICBzdG9wQmdtKG9wdHMuZmFkZU1zID8/IDApO1xuICAgIGNvbnN0IGdlbiA9ICsrYmdtR2VuZXJhdGlvbjtcbiAgICBjb25zdCBhdWRpb0N0eCA9IGVuc3VyZUNvbnRleHQoKTtcbiAgICBpZiAoIWF1ZGlvQ3R4IHx8IGF1ZGlvQ3R4LnN0YXRlID09PSAnc3VzcGVuZGVkJykge1xuICAgICAgcGVuZGluZ0JnbSA9IHtrZXk6IGtleU9yVXJsLCBvcHRzfTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgc3RhcnRCZ21Ob3coa2V5T3JVcmwsIG9wdHMsIGdlbik7XG4gIH1cblxuICBhc3luYyBmdW5jdGlvbiB1bmxvY2soKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgaWYgKGRpc3Bvc2VkKSByZXR1cm47XG4gICAgY29uc3QgYXVkaW9DdHggPSBlbnN1cmVDb250ZXh0KCk7XG4gICAgaWYgKCFhdWRpb0N0eCkgcmV0dXJuO1xuICAgIGlmIChhdWRpb0N0eC5zdGF0ZSA9PT0gJ3N1c3BlbmRlZCcpIHtcbiAgICAgIHRyeSB7XG4gICAgICAgIGF3YWl0IGF1ZGlvQ3R4LnJlc3VtZSgpO1xuICAgICAgfSBjYXRjaCB7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKGF1ZGlvQ3R4LnN0YXRlID09PSAncnVubmluZycpIHtcbiAgICAgIGFib3J0LmFib3J0KCk7XG4gICAgICBpZiAocGVuZGluZ0JnbSAmJiAhZGlzcG9zZWQpIHtcbiAgICAgICAgY29uc3Qge2tleSwgb3B0c30gPSBwZW5kaW5nQmdtO1xuICAgICAgICBwZW5kaW5nQmdtID0gbnVsbDtcbiAgICAgICAgc3RhcnRCZ21Ob3coa2V5LCBvcHRzLCBiZ21HZW5lcmF0aW9uKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBjb25zdCBhYm9ydCA9IG5ldyBBYm9ydENvbnRyb2xsZXIoKTtcbiAgY29uc3Qgd2luID0gKGdsb2JhbFRoaXMgYXMge3dpbmRvdz86IFdpbmRvd30pLndpbmRvdztcbiAgaWYgKHdpbj8uYWRkRXZlbnRMaXN0ZW5lcikge1xuICAgIGNvbnN0IG9uR2VzdHVyZSA9ICgpID0+IHtcbiAgICAgIHZvaWQgdW5sb2NrKCk7XG4gICAgfTtcbiAgICB3aW4uYWRkRXZlbnRMaXN0ZW5lcigncG9pbnRlcmRvd24nLCBvbkdlc3R1cmUsIHtzaWduYWw6IGFib3J0LnNpZ25hbH0pO1xuICAgIHdpbi5hZGRFdmVudExpc3RlbmVyKCdrZXlkb3duJywgb25HZXN0dXJlLCB7c2lnbmFsOiBhYm9ydC5zaWduYWx9KTtcbiAgfVxuXG4gIHJldHVybiB7XG4gICAgZ2V0IGNvbnRleHQoKSB7XG4gICAgICByZXR1cm4gY3R4O1xuICAgIH0sXG4gICAgZ2V0IGJnbUdhaW4oKSB7XG4gICAgICByZXR1cm4gYmdtR2FpbjtcbiAgICB9LFxuICAgIGdldCBzZnhHYWluKCkge1xuICAgICAgcmV0dXJuIHNmeEdhaW47XG4gICAgfSxcbiAgICB1bmxvY2ssXG4gICAgYXN5bmMgbG9hZCh0cmFja3MpIHtcbiAgICAgIGlmIChkaXNwb3NlZCkgcmV0dXJuIHtsb2FkZWQ6IFtdLCBmYWlsZWQ6IE9iamVjdC5rZXlzKHRyYWNrcyl9O1xuICAgICAgY29uc3QgbG9hZGVkOiBzdHJpbmdbXSA9IFtdO1xuICAgICAgY29uc3QgZmFpbGVkOiBzdHJpbmdbXSA9IFtdO1xuICAgICAgYXdhaXQgUHJvbWlzZS5hbGwoXG4gICAgICAgIE9iamVjdC5lbnRyaWVzKHRyYWNrcykubWFwKChba2V5LCB1cmxdKSA9PiB7XG4gICAgICAgICAgcmVnaXN0ZXJlZEtleXMuYWRkKGtleSk7XG4gICAgICAgICAgY29uc3QgdGFzayA9IChhc3luYyAoKSA9PiB7XG4gICAgICAgICAgICBjb25zdCBieXRlcyA9IGF3YWl0IGZldGNoQnl0ZXModXJsKTtcbiAgICAgICAgICAgIGlmICghYnl0ZXMgfHwgZGlzcG9zZWQpIHtcbiAgICAgICAgICAgICAgZmFpbGVkLnB1c2goa2V5KTtcbiAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgaWYgKGN0eCkge1xuICAgICAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgICAgIGNvbnN0IGJ1ZiA9IGF3YWl0IGN0eC5kZWNvZGVBdWRpb0RhdGEoYnl0ZXMuc2xpY2UoMCkpO1xuICAgICAgICAgICAgICAgIGlmIChkaXNwb3NlZCkge1xuICAgICAgICAgICAgICAgICAgZmFpbGVkLnB1c2goa2V5KTtcbiAgICAgICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgZGVjb2RlZC5zZXQoa2V5LCBidWYpO1xuICAgICAgICAgICAgICAgIGxvYWRlZC5wdXNoKGtleSk7XG4gICAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgICB9IGNhdGNoIHtcbiAgICAgICAgICAgICAgICBmYWlsZWQucHVzaChrZXkpO1xuICAgICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgICAgcmF3Qnl0ZXMuc2V0KGtleSwgYnl0ZXMpO1xuICAgICAgICAgICAgbG9hZGVkLnB1c2goa2V5KTtcbiAgICAgICAgICB9KSgpO1xuICAgICAgICAgIGNvbnN0IHRyYWNrZWQgPSB0YXNrLmZpbmFsbHkoKCkgPT4ge1xuICAgICAgICAgICAgaWYgKHBlbmRpbmdMb2Fkcy5nZXQoa2V5KSA9PT0gdHJhY2tlZCkge1xuICAgICAgICAgICAgICBwZW5kaW5nTG9hZHMuZGVsZXRlKGtleSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfSk7XG4gICAgICAgICAgcGVuZGluZ0xvYWRzLnNldChrZXksIHRyYWNrZWQpO1xuICAgICAgICAgIHJldHVybiB0cmFja2VkO1xuICAgICAgICB9KSxcbiAgICAgICk7XG4gICAgICByZXR1cm4ge2xvYWRlZCwgZmFpbGVkfTtcbiAgICB9LFxuICAgIHBsYXlCZ20sXG4gICAgc3RvcEJnbSxcbiAgICBwbGF5U2Z4KGtleU9yVXJsLCBvcHRzID0ge30pIHtcbiAgICAgIGlmIChkaXNwb3NlZCB8fCBtdXRlZCkgcmV0dXJuO1xuICAgICAgY29uc3QgYXVkaW9DdHggPSBlbnN1cmVDb250ZXh0KCk7XG4gICAgICBpZiAoIWF1ZGlvQ3R4IHx8IGF1ZGlvQ3R4LnN0YXRlID09PSAnc3VzcGVuZGVkJyB8fCAhc2Z4R2FpbikgcmV0dXJuO1xuICAgICAgY29uc3QgbWluR2FwID0gb3B0cy5taW5HYXBNcyA/PyBkZWZhdWx0U2Z4TWluR2FwTXM7XG4gICAgICBjb25zdCB0ID0gbm93KCk7XG4gICAgICBjb25zdCBwcmV2ID0gbGFzdFNmeEF0LmdldChrZXlPclVybCk7XG4gICAgICBpZiAobWluR2FwID4gMCAmJiBwcmV2ICE9PSB1bmRlZmluZWQgJiYgdCAtIHByZXYgPCBtaW5HYXApIHJldHVybjtcbiAgICAgIGxhc3RTZnhBdC5zZXQoa2V5T3JVcmwsIHQpO1xuXG4gICAgICB2b2lkIHJlc29sdmVCdWZmZXIoa2V5T3JVcmwpLnRoZW4oKGJ1ZmZlcikgPT4ge1xuICAgICAgICBpZiAoZGlzcG9zZWQgfHwgbXV0ZWQgfHwgIWJ1ZmZlciB8fCAhY3R4IHx8ICFzZnhHYWluKSByZXR1cm47XG4gICAgICAgIGNvbnN0IHNvdXJjZSA9IGN0eC5jcmVhdGVCdWZmZXJTb3VyY2UoKTtcbiAgICAgICAgY29uc3QgZ2FpbiA9IGN0eC5jcmVhdGVHYWluKCk7XG4gICAgICAgIHNvdXJjZS5idWZmZXIgPSBidWZmZXI7XG4gICAgICAgIGNvbnN0IGJhc2VSYXRlID0gb3B0cy5yYXRlID8/IDE7XG4gICAgICAgIGNvbnN0IGppdHRlciA9IG9wdHMuaml0dGVyID8/IDA7XG4gICAgICAgIGlmIChzb3VyY2UucGxheWJhY2tSYXRlKSB7XG4gICAgICAgICAgc291cmNlLnBsYXliYWNrUmF0ZS52YWx1ZSA9XG4gICAgICAgICAgICBqaXR0ZXIgPiAwXG4gICAgICAgICAgICAgID8gTWF0aC5tYXgoMC4yNSwgYmFzZVJhdGUgKyAoTWF0aC5yYW5kb20oKSAqIDIgLSAxKSAqIGppdHRlcilcbiAgICAgICAgICAgICAgOiBiYXNlUmF0ZTtcbiAgICAgICAgfVxuICAgICAgICBnYWluLmdhaW4udmFsdWUgPSBjbGFtcDAxKG9wdHMudm9sdW1lID8/IDEpO1xuICAgICAgICBzb3VyY2UuY29ubmVjdChnYWluKTtcbiAgICAgICAgZ2Fpbi5jb25uZWN0KHNmeEdhaW4pO1xuICAgICAgICBzb3VyY2Uuc3RhcnQoKTtcbiAgICAgIH0pO1xuICAgIH0sXG4gICAgc2V0TXV0ZWQobmV4dCkge1xuICAgICAgbXV0ZUV4cGxpY2l0bHlTZXQgPSB0cnVlO1xuICAgICAgbXV0ZWQgPSBCb29sZWFuKG5leHQpO1xuICAgICAgc3luY0dhaW5zKCk7XG4gICAgICBpZiAobXV0ZVN0b3JhZ2VLZXkpIHdyaXRlU2F2ZWRNdXRlKG11dGVTdG9yYWdlS2V5LCBtdXRlZCk7XG4gICAgfSxcbiAgICB0b2dnbGVNdXRlKCkge1xuICAgICAgbXV0ZUV4cGxpY2l0bHlTZXQgPSB0cnVlO1xuICAgICAgbXV0ZWQgPSAhbXV0ZWQ7XG4gICAgICBzeW5jR2FpbnMoKTtcbiAgICAgIGlmIChtdXRlU3RvcmFnZUtleSkgd3JpdGVTYXZlZE11dGUobXV0ZVN0b3JhZ2VLZXksIG11dGVkKTtcbiAgICAgIHJldHVybiBtdXRlZDtcbiAgICB9LFxuICAgIGlzTXV0ZWQ6ICgpID0+IG11dGVkLFxuICAgIHNldEJnbVZvbHVtZSh2b2x1bWUpIHtcbiAgICAgIGJnbVZvbHVtZSA9IGNsYW1wMDEodm9sdW1lKTtcbiAgICAgIHN5bmNHYWlucygpO1xuICAgIH0sXG4gICAgc2V0U2Z4Vm9sdW1lKHZvbHVtZSkge1xuICAgICAgc2Z4Vm9sdW1lID0gY2xhbXAwMSh2b2x1bWUpO1xuICAgICAgc3luY0dhaW5zKCk7XG4gICAgfSxcbiAgICBkaXNwb3NlKCkge1xuICAgICAgZGlzcG9zZWQgPSB0cnVlO1xuICAgICAgc3RvcEJnbSgpO1xuICAgICAgYWJvcnQuYWJvcnQoKTtcbiAgICAgIGNvbnN0IHRvQ2xvc2UgPSBjdHg7XG4gICAgICBjdHggPSBudWxsO1xuICAgICAgbWFzdGVyR2FpbiA9IG51bGw7XG4gICAgICBiZ21HYWluID0gbnVsbDtcbiAgICAgIHNmeEdhaW4gPSBudWxsO1xuICAgICAgdm9pZCB0b0Nsb3NlPy5jbG9zZT8uKCkuY2F0Y2goKCkgPT4ge30pO1xuICAgIH0sXG4gIH07XG59XG4iLCAiaW1wb3J0IHsgY3JlYXRlQXVkaW8sIHR5cGUgQXVkaW9NYW5hZ2VyIH0gZnJvbSAnQHBpbGxvd2ZvcnQvd2ViLWtpdC9hdWRpbyc7XG5cbmV4cG9ydCBjbGFzcyBHYW1lQXVkaW8ge1xuICBwcml2YXRlIGF1ZGlvOiBBdWRpb01hbmFnZXI7XG4gIHByaXZhdGUgbG9hZGVkID0gZmFsc2U7XG4gIHByaXZhdGUgYmdtUGxheWluZyA9IGZhbHNlO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHRoaXMuYXVkaW8gPSBjcmVhdGVBdWRpbyh7XG4gICAgICBiZ21Wb2x1bWU6IDAuMzgsXG4gICAgICBzZnhWb2x1bWU6IDAuNjUsXG4gICAgICBtdXRlU3RvcmFnZUtleTogJ2FkdmVudF9ydXNoXzIwMjZfbXV0ZWQnLFxuICAgICAgZGVmYXVsdFNmeE1pbkdhcE1zOiA0NSxcbiAgICB9KTtcbiAgfVxuXG4gIGFzeW5jIHByZWxvYWQoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgaWYgKHRoaXMubG9hZGVkKSByZXR1cm47XG4gICAgdGhpcy5sb2FkZWQgPSB0cnVlO1xuICAgIGF3YWl0IHRoaXMuYXVkaW8ubG9hZCh7XG4gICAgICBiZ206ICdhc3NldHMvYXVkaW8vYmdtX2FkdmVudF9ydXNoLm1wMycsXG4gICAgICBzdGFyOiAnYXNzZXRzL2F1ZGlvL3NmeF9zdGFyX3BpY2t1cC53YXYnLFxuICAgICAgZGF5OiAnYXNzZXRzL2F1ZGlvL3NmeF9kYXlfdW5sb2NrLndhdicsXG4gICAgICBwb3dlcnVwOiAnYXNzZXRzL2F1ZGlvL3NmeF9wb3dlcnVwLndhdicsXG4gICAgICBzaGllbGQ6ICdhc3NldHMvYXVkaW8vc2Z4X3N3YXJtX3NoaWVsZC53YXYnLFxuICAgICAgd2FsbDogJ2Fzc2V0cy9hdWRpby9zZnhfd2FsbF9oaXQud2F2JyxcbiAgICAgIHZvcnRleDogJ2Fzc2V0cy9hdWRpby9zZnhfdm9ydGV4X2RyYWluLndhdicsXG4gICAgICB2aWN0b3J5OiAnYXNzZXRzL2F1ZGlvL3NmeF92aWN0b3J5LndhdicsXG4gICAgICBnYW1lb3ZlcjogJ2Fzc2V0cy9hdWRpby9zZnhfZ2FtZW92ZXIud2F2JyxcbiAgICAgIGNsaWNrOiAnYXNzZXRzL2F1ZGlvL3NmeF9jbGljay53YXYnLFxuICAgIH0pO1xuICB9XG5cbiAgdW5sb2NrQW5kU3RhcnRCZ20oKTogdm9pZCB7XG4gICAgdGhpcy5hdWRpby51bmxvY2soKTtcbiAgICBpZiAoIXRoaXMuYmdtUGxheWluZykge1xuICAgICAgdGhpcy5iZ21QbGF5aW5nID0gdHJ1ZTtcbiAgICAgIHRoaXMuYXVkaW8ucGxheUJnbSgnYmdtJywgeyBsb29wOiB0cnVlLCB2b2x1bWU6IDAuMzYsIGZhZGVNczogNDUwIH0pO1xuICAgIH1cbiAgfVxuXG4gIHBsYXlTZngoXG4gICAga2V5OiAnc3RhcicgfCAnZGF5JyB8ICdwb3dlcnVwJyB8ICdzaGllbGQnIHwgJ3dhbGwnIHwgJ3ZvcnRleCcgfCAndmljdG9yeScgfCAnZ2FtZW92ZXInIHwgJ2NsaWNrJyxcbiAgICBvcHRzPzogeyB2b2x1bWU/OiBudW1iZXI7IHJhdGU/OiBudW1iZXI7IGppdHRlcj86IG51bWJlcjsgbWluR2FwTXM/OiBudW1iZXIgfVxuICApOiB2b2lkIHtcbiAgICB0aGlzLmF1ZGlvLnBsYXlTZngoa2V5LCBvcHRzKTtcbiAgfVxuXG4gIHRvZ2dsZU11dGUoKTogYm9vbGVhbiB7XG4gICAgdGhpcy5hdWRpby50b2dnbGVNdXRlKCk7XG4gICAgcmV0dXJuIHRoaXMuYXVkaW8uaXNNdXRlZCgpO1xuICB9XG5cbiAgaXNNdXRlZCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5hdWRpby5pc011dGVkKCk7XG4gIH1cbn1cbiIsICJpbXBvcnQgdHlwZSB7IEdhbWVTbmFwc2hvdCB9IGZyb20gJy4vdHlwZXMnO1xuXG5leHBvcnQgaW50ZXJmYWNlIFVJQ2FsbGJhY2tzIHtcbiAgb25TdGFydDogKCkgPT4gdm9pZDtcbiAgb25SZXBsYXk6ICgpID0+IHZvaWQ7XG4gIG9uU3dhcm1TaGllbGQ6ICgpID0+IHZvaWQ7XG4gIG9uVG9nZ2xlTXV0ZTogKCkgPT4gYm9vbGVhbjtcbn1cblxuZXhwb3J0IGNsYXNzIEdhbWVVSSB7XG4gIHByaXZhdGUgaHVkTGF5ZXI6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIHN0YXJ0TW9kYWw6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVuZE1vZGFsOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBjYWxlbmRhckdyaWQ6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGRheUNlbGxzOiBIVE1MRWxlbWVudFtdID0gW107XG5cbiAgcHJpdmF0ZSB0aW1lclBpbGw6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIHRpbWVyVmFsOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBidWRnZXRGaWxsOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBidWRnZXRUZXh0OiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBzY29yZVZhbDogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgY29tYm9CYWRnZTogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZGF5c0NvdW50OiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBidWZmSGVsaXVtOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBidWZmSGVsaXVtVDogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgYnVmZlNoaWVsZDogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgYnVmZlNoaWVsZFQ6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGJ0blN3YXJtU2hpZWxkOiBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBzd2FybUJ0blN1YjogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgYnRuTXV0ZTogSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gIHByaXZhdGUgc3RhcnRCZXN0TGluZTogSFRNTEVsZW1lbnQ7XG5cbiAgcHJpdmF0ZSBlbmRFeWVicm93OiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbmRUaXRsZTogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZW5kUmFuazogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZW5kU3VidGl0bGU6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVuZFNjb3JlOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbmREYXlzOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbmRCZXN0OiBIVE1MRWxlbWVudDtcblxuICBwcml2YXRlIGxhc3REYXlzRmlsbGVkID0gMDtcbiAgcHJpdmF0ZSBpc1RvdWNoID0gZmFsc2U7XG5cbiAgY29uc3RydWN0b3IoY2FsbGJhY2tzOiBVSUNhbGxiYWNrcykge1xuICAgIHRoaXMuaHVkTGF5ZXIgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaHVkLWxheWVyJykhO1xuICAgIHRoaXMuc3RhcnRNb2RhbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdzdGFydC1tb2RhbCcpITtcbiAgICB0aGlzLmVuZE1vZGFsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2VuZC1tb2RhbCcpITtcbiAgICB0aGlzLmNhbGVuZGFyR3JpZCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjYWxlbmRhci1ncmlkJykhO1xuXG4gICAgdGhpcy50aW1lclBpbGwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaHVkLXRpbWVyLXBpbGwnKSE7XG4gICAgdGhpcy50aW1lclZhbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdodWQtdGltZXInKSE7XG4gICAgdGhpcy5idWRnZXRGaWxsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2h1ZC1idWRnZXQtZmlsbCcpITtcbiAgICB0aGlzLmJ1ZGdldFRleHQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaHVkLWJ1ZGdldC10ZXh0JykhO1xuICAgIHRoaXMuc2NvcmVWYWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaHVkLXNjb3JlJykhO1xuICAgIHRoaXMuY29tYm9CYWRnZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdodWQtY29tYm8nKSE7XG4gICAgdGhpcy5kYXlzQ291bnQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaHVkLWRheXMtY291bnQnKSE7XG4gICAgdGhpcy5idWZmSGVsaXVtID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J1ZmYtaGVsaXVtJykhO1xuICAgIHRoaXMuYnVmZkhlbGl1bVQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnVmZi1oZWxpdW0tdCcpITtcbiAgICB0aGlzLmJ1ZmZTaGllbGQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnVmZi1zaGllbGQnKSE7XG4gICAgdGhpcy5idWZmU2hpZWxkVCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidWZmLXNoaWVsZC10JykhO1xuICAgIHRoaXMuYnRuU3dhcm1TaGllbGQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXN3YXJtLXNoaWVsZCcpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuICAgIHRoaXMuc3dhcm1CdG5TdWIgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnc3dhcm0tYnRuLXN1YicpITtcbiAgICB0aGlzLmJ0bk11dGUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLW11dGUnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgICB0aGlzLnN0YXJ0QmVzdExpbmUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnc3RhcnQtYmVzdC1saW5lJykhO1xuXG4gICAgdGhpcy5lbmRFeWVicm93ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2VuZC1leWVicm93JykhO1xuICAgIHRoaXMuZW5kVGl0bGUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZW5kLXRpdGxlJykhO1xuICAgIHRoaXMuZW5kUmFuayA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdlbmQtcmFuaycpITtcbiAgICB0aGlzLmVuZFN1YnRpdGxlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2VuZC1zdWJ0aXRsZScpITtcbiAgICB0aGlzLmVuZFNjb3JlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2VuZC1zY29yZScpITtcbiAgICB0aGlzLmVuZERheXMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZW5kLWRheXMnKSE7XG4gICAgdGhpcy5lbmRCZXN0ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2VuZC1iZXN0JykhO1xuXG4gICAgdGhpcy5pc1RvdWNoID0gd2luZG93Lm1hdGNoTWVkaWEoJyhwb2ludGVyOiBjb2Fyc2UpJykubWF0Y2hlcztcbiAgICBjb25zdCBjb250cm9sc0hpbnQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnY29udHJvbHMtaGludCcpO1xuICAgIGlmIChjb250cm9sc0hpbnQgJiYgdGhpcy5pc1RvdWNoKSB7XG4gICAgICBjb250cm9sc0hpbnQudGV4dENvbnRlbnQgPSAnRHJhZyBhbnl3aGVyZSB0byBmbHkgXHUwMEI3IFRhcCBTV0FSTSBTSElFTEQgdG8gY2xlYXIgdm9ydGV4ZXMhJztcbiAgICB9XG5cbiAgICAvLyBCdWlsZCAyNS1kYXkgQWR2ZW50IENhbGVuZGFyIGdyaWRcbiAgICB0aGlzLmNhbGVuZGFyR3JpZC5pbm5lckhUTUwgPSAnJztcbiAgICBmb3IgKGxldCBkYXkgPSAxOyBkYXkgPD0gMjU7IGRheSsrKSB7XG4gICAgICBjb25zdCBjZWxsID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7XG4gICAgICBjZWxsLmNsYXNzTmFtZSA9IGRheSA9PT0gMjUgPyAnY2FsLWRheSBkYXktMjUnIDogJ2NhbC1kYXknO1xuICAgICAgY2VsbC50ZXh0Q29udGVudCA9IFN0cmluZyhkYXkpO1xuICAgICAgdGhpcy5jYWxlbmRhckdyaWQuYXBwZW5kQ2hpbGQoY2VsbCk7XG4gICAgICB0aGlzLmRheUNlbGxzLnB1c2goY2VsbCk7XG4gICAgfVxuXG4gICAgY29uc3QgYnRuU3RhcnQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXN0YXJ0JykhO1xuICAgIGNvbnN0IGJ0blJlcGxheSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tcmVwbGF5JykhO1xuXG4gICAgYnRuU3RhcnQuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoZSkgPT4ge1xuICAgICAgZS5zdG9wUHJvcGFnYXRpb24oKTtcbiAgICAgIGNhbGxiYWNrcy5vblN0YXJ0KCk7XG4gICAgfSk7XG5cbiAgICBidG5SZXBsYXkuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoZSkgPT4ge1xuICAgICAgZS5zdG9wUHJvcGFnYXRpb24oKTtcbiAgICAgIGNhbGxiYWNrcy5vblJlcGxheSgpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5idG5Td2FybVNoaWVsZC5hZGRFdmVudExpc3RlbmVyKCdwb2ludGVyZG93bicsIChlKSA9PiB7XG4gICAgICBlLnN0b3BQcm9wYWdhdGlvbigpO1xuICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgY2FsbGJhY2tzLm9uU3dhcm1TaGllbGQoKTtcbiAgICB9KTtcblxuICAgIHRoaXMuYnRuTXV0ZS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIChlKSA9PiB7XG4gICAgICBlLnN0b3BQcm9wYWdhdGlvbigpO1xuICAgICAgY29uc3QgbXV0ZWQgPSBjYWxsYmFja3Mub25Ub2dnbGVNdXRlKCk7XG4gICAgICB0aGlzLnNldE11dGVMYWJlbChtdXRlZCk7XG4gICAgfSk7XG4gIH1cblxuICBzZXRNdXRlTGFiZWwobXV0ZWQ6IGJvb2xlYW4pOiB2b2lkIHtcbiAgICB0aGlzLmJ0bk11dGUudGV4dENvbnRlbnQgPSBtdXRlZCA/ICdNVVRFRCcgOiAnU0ZYIE9OJztcbiAgfVxuXG4gIHNldEJlc3RTY29yZShoaWdoU2NvcmU6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMuc3RhcnRCZXN0TGluZS50ZXh0Q29udGVudCA9IGBCRVNUIFNDT1JFOiAke01hdGguZmxvb3IoaGlnaFNjb3JlKS50b0xvY2FsZVN0cmluZygpfWA7XG4gIH1cblxuICBnZXRDYWxlbmRhckNlbGxDZW50ZXIoZGF5SW5kZXhaZXJvQmFzZWQ6IG51bWJlcik6IHsgeDogbnVtYmVyOyB5OiBudW1iZXIgfSB7XG4gICAgY29uc3QgaWR4ID0gTWF0aC5tYXgoMCwgTWF0aC5taW4oMjQsIGRheUluZGV4WmVyb0Jhc2VkKSk7XG4gICAgY29uc3QgZWwgPSB0aGlzLmRheUNlbGxzW2lkeF07XG4gICAgaWYgKCFlbCkgcmV0dXJuIHsgeDogd2luZG93LmlubmVyV2lkdGggKiAwLjUsIHk6IDYwIH07XG4gICAgY29uc3QgcmVjdCA9IGVsLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgIGlmIChyZWN0LndpZHRoID09PSAwKSByZXR1cm4geyB4OiB3aW5kb3cuaW5uZXJXaWR0aCAqIDAuNSwgeTogNjAgfTtcbiAgICByZXR1cm4geyB4OiByZWN0LmxlZnQgKyByZWN0LndpZHRoICogMC41LCB5OiByZWN0LnRvcCArIHJlY3QuaGVpZ2h0ICogMC41IH07XG4gIH1cblxuICBnZXRIdWRUb3BDbGVhcmFuY2UoKTogbnVtYmVyIHtcbiAgICBjb25zdCB0b3BFbCA9IHRoaXMuaHVkTGF5ZXIucXVlcnlTZWxlY3RvcignLmh1ZC10b3AnKSBhcyBIVE1MRWxlbWVudCB8IG51bGw7XG4gICAgaWYgKCF0b3BFbCB8fCB0aGlzLmh1ZExheWVyLmNsYXNzTGlzdC5jb250YWlucygnaGlkZGVuJykpIHtcbiAgICAgIHJldHVybiBNYXRoLm1heCgxMDgsIE1hdGgucm91bmQod2luZG93LmlubmVySGVpZ2h0ICogMC4xNikpO1xuICAgIH1cbiAgICBjb25zdCByZWN0ID0gdG9wRWwuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgcmV0dXJuIE1hdGgubWF4KDk2LCBNYXRoLmNlaWwocmVjdC5ib3R0b20gKyAxMikpO1xuICB9XG5cbiAgc3luYyhzdGF0ZTogR2FtZVNuYXBzaG90KTogdm9pZCB7XG4gICAgY29uc3QgaXNQbGF5aW5nID0gc3RhdGUuc2NyZWVuID09PSAncGxheWluZyc7XG4gICAgdGhpcy5odWRMYXllci5jbGFzc0xpc3QudG9nZ2xlKCdoaWRkZW4nLCAhaXNQbGF5aW5nKTtcbiAgICB0aGlzLnN0YXJ0TW9kYWwuY2xhc3NMaXN0LnRvZ2dsZSgnaGlkZGVuJywgc3RhdGUuc2NyZWVuICE9PSAndGl0bGUnKTtcbiAgICB0aGlzLmVuZE1vZGFsLmNsYXNzTGlzdC50b2dnbGUoJ2hpZGRlbicsIHN0YXRlLnNjcmVlbiAhPT0gJ3ZpY3RvcnknICYmIHN0YXRlLnNjcmVlbiAhPT0gJ2dhbWVvdmVyJyk7XG5cbiAgICB0aGlzLnNldEJlc3RTY29yZShzdGF0ZS5oaWdoU2NvcmUpO1xuXG4gICAgaWYgKGlzUGxheWluZykge1xuICAgICAgdGhpcy50aW1lclZhbC50ZXh0Q29udGVudCA9IGAke01hdGgubWF4KDAsIHN0YXRlLnRpbWVMZWZ0KS50b0ZpeGVkKDEpfXNgO1xuICAgICAgdGhpcy50aW1lclBpbGwuY2xhc3NMaXN0LnRvZ2dsZSgndXJnZW50Jywgc3RhdGUudGltZUxlZnQgPD0gMTUpO1xuXG4gICAgICBjb25zdCBidWRnZXRQY3QgPSBNYXRoLm1heCgwLCBNYXRoLm1pbigxMDAsIE1hdGgucm91bmQoc3RhdGUuYnVkZ2V0KSkpO1xuICAgICAgdGhpcy5idWRnZXRGaWxsLnN0eWxlLndpZHRoID0gYCR7YnVkZ2V0UGN0fSVgO1xuICAgICAgdGhpcy5idWRnZXRGaWxsLmNsYXNzTGlzdC50b2dnbGUoJ2xvdycsIGJ1ZGdldFBjdCA8PSAzMCk7XG4gICAgICB0aGlzLmJ1ZGdldFRleHQudGV4dENvbnRlbnQgPSBgJHtidWRnZXRQY3R9JWA7XG5cbiAgICAgIHRoaXMuc2NvcmVWYWwudGV4dENvbnRlbnQgPSBNYXRoLmZsb29yKHN0YXRlLnNjb3JlKS50b0xvY2FsZVN0cmluZygpO1xuICAgICAgdGhpcy5kYXlzQ291bnQudGV4dENvbnRlbnQgPSBgJHtzdGF0ZS5kYXlzRmlsbGVkfS8ke3N0YXRlLnRvdGFsRGF5c31gO1xuXG4gICAgICBpZiAoc3RhdGUuY29tYm8gPj0gMikge1xuICAgICAgICB0aGlzLmNvbWJvQmFkZ2UudGV4dENvbnRlbnQgPSBgeCR7c3RhdGUuY29tYm99IENPTUJPYDtcbiAgICAgICAgdGhpcy5jb21ib0JhZGdlLmNsYXNzTGlzdC5hZGQoJ2FjdGl2ZScpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5jb21ib0JhZGdlLmNsYXNzTGlzdC5yZW1vdmUoJ2FjdGl2ZScpO1xuICAgICAgfVxuXG4gICAgICBpZiAoc3RhdGUuaGVsaXVtVGltZSA+IDApIHtcbiAgICAgICAgdGhpcy5idWZmSGVsaXVtLmNsYXNzTGlzdC5hZGQoJ2FjdGl2ZScpO1xuICAgICAgICB0aGlzLmJ1ZmZIZWxpdW1ULnRleHRDb250ZW50ID0gYCR7c3RhdGUuaGVsaXVtVGltZS50b0ZpeGVkKDEpfXNgO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5idWZmSGVsaXVtLmNsYXNzTGlzdC5yZW1vdmUoJ2FjdGl2ZScpO1xuICAgICAgfVxuXG4gICAgICBpZiAoc3RhdGUuc2hpZWxkVGltZSA+IDApIHtcbiAgICAgICAgdGhpcy5idWZmU2hpZWxkLmNsYXNzTGlzdC5hZGQoJ2FjdGl2ZScpO1xuICAgICAgICB0aGlzLmJ1ZmZTaGllbGRULnRleHRDb250ZW50ID0gYCR7c3RhdGUuc2hpZWxkVGltZS50b0ZpeGVkKDEpfXNgO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5idWZmU2hpZWxkLmNsYXNzTGlzdC5yZW1vdmUoJ2FjdGl2ZScpO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBrZXlIaW50ID0gdGhpcy5pc1RvdWNoID8gJ1RBUCcgOiAnW1NQQUNFXSc7XG4gICAgICB0aGlzLnN3YXJtQnRuU3ViLnRleHRDb250ZW50ID0gYEJFRVM6ICR7c3RhdGUuc3dhcm1Db3VudH0gXHUwMEI3ICR7a2V5SGludH1gO1xuICAgICAgdGhpcy5idG5Td2FybVNoaWVsZC5jbGFzc0xpc3QudG9nZ2xlKCdkaXNhYmxlZCcsIHN0YXRlLnN3YXJtQ291bnQgPD0gMCk7XG4gICAgICB0aGlzLmJ0blN3YXJtU2hpZWxkLmRpc2FibGVkID0gc3RhdGUuc3dhcm1Db3VudCA8PSAwO1xuXG4gICAgICAvLyBVcGRhdGUgY2FsZW5kYXIgY2VsbHMgKyBwb3AgbmV3bHkgZmlsbGVkIGRheXNcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMjU7IGkrKykge1xuICAgICAgICBjb25zdCBjZWxsID0gdGhpcy5kYXlDZWxsc1tpXTtcbiAgICAgICAgY29uc3QgZmlsbGVkID0gaSA8IHN0YXRlLmRheXNGaWxsZWQ7XG4gICAgICAgIGNlbGwuY2xhc3NMaXN0LnRvZ2dsZSgnZmlsbGVkJywgZmlsbGVkKTtcbiAgICAgICAgaWYgKGZpbGxlZCAmJiBpID49IHRoaXMubGFzdERheXNGaWxsZWQpIHtcbiAgICAgICAgICBjZWxsLmNsYXNzTGlzdC5yZW1vdmUoJ3BvcCcpO1xuICAgICAgICAgIHZvaWQgY2VsbC5vZmZzZXRXaWR0aDtcbiAgICAgICAgICBjZWxsLmNsYXNzTGlzdC5hZGQoJ3BvcCcpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICB0aGlzLmxhc3REYXlzRmlsbGVkID0gc3RhdGUuZGF5c0ZpbGxlZDtcbiAgICB9IGVsc2Uge1xuICAgICAgaWYgKHN0YXRlLnNjcmVlbiA9PT0gJ3RpdGxlJykge1xuICAgICAgICB0aGlzLmxhc3REYXlzRmlsbGVkID0gMDtcbiAgICAgICAgZm9yIChjb25zdCBjZWxsIG9mIHRoaXMuZGF5Q2VsbHMpIHtcbiAgICAgICAgICBjZWxsLmNsYXNzTGlzdC5yZW1vdmUoJ2ZpbGxlZCcsICdwb3AnKTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIGlmIChzdGF0ZS5zY3JlZW4gPT09ICd2aWN0b3J5Jykge1xuICAgICAgICB0aGlzLmVuZEV5ZWJyb3cudGV4dENvbnRlbnQgPSAnRkVTVElWRSBWSUNUT1JZISc7XG4gICAgICAgIHRoaXMuZW5kVGl0bGUudGV4dENvbnRlbnQgPSAnREVDIDI1IFVOTE9DS0VEISc7XG4gICAgICAgIHRoaXMuZW5kUmFuay50ZXh0Q29udGVudCA9IHN0YXRlLnJhbmsgfHwgJ1JBTksgUyBcdTAwQjcgR09MREVOIFFVRUVOJztcbiAgICAgICAgdGhpcy5lbmRSYW5rLmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICAgICAgICB0aGlzLmVuZFN1YnRpdGxlLnRleHRDb250ZW50ID0gYEFsbCAyNSBBZHZlbnQgZGF5cyBmaWxsZWQgd2l0aCAke3N0YXRlLnRpbWVMZWZ0LnRvRml4ZWQoMSl9cyBsZWZ0IGFuZCAke01hdGgucm91bmQoc3RhdGUuYnVkZ2V0KX0lIGJ1ZGdldCFgO1xuICAgICAgICB0aGlzLmVuZFNjb3JlLnRleHRDb250ZW50ID0gTWF0aC5mbG9vcihzdGF0ZS5zY29yZSkudG9Mb2NhbGVTdHJpbmcoKTtcbiAgICAgICAgdGhpcy5lbmREYXlzLnRleHRDb250ZW50ID0gYCR7c3RhdGUuZGF5c0ZpbGxlZH0vMjVgO1xuICAgICAgICB0aGlzLmVuZEJlc3QudGV4dENvbnRlbnQgPSBNYXRoLmZsb29yKHN0YXRlLmhpZ2hTY29yZSkudG9Mb2NhbGVTdHJpbmcoKTtcbiAgICAgIH0gZWxzZSBpZiAoc3RhdGUuc2NyZWVuID09PSAnZ2FtZW92ZXInKSB7XG4gICAgICAgIHRoaXMuZW5kRXllYnJvdy50ZXh0Q29udGVudCA9IHN0YXRlLmdhbWVPdmVyUmVhc29uID09PSAnYnVkZ2V0JyA/ICdSVU5BV0FZIFNUVURJTyBEUkFJTicgOiAnT1VUIE9GIFRJTUUnO1xuICAgICAgICB0aGlzLmVuZFRpdGxlLnRleHRDb250ZW50ID0gc3RhdGUuZ2FtZU92ZXJSZWFzb24gPT09ICdidWRnZXQnID8gJ0JVREdFVCBERVBMRVRFRCEnIDogJ0RFQyAyNSBQQVNTRUQhJztcbiAgICAgICAgdGhpcy5lbmRSYW5rLmNsYXNzTGlzdC5hZGQoJ2hpZGRlbicpO1xuICAgICAgICB0aGlzLmVuZFN1YnRpdGxlLnRleHRDb250ZW50ID1cbiAgICAgICAgICBzdGF0ZS5nYW1lT3ZlclJlYXNvbiA9PT0gJ2J1ZGdldCdcbiAgICAgICAgICAgID8gJ1RoZSBSdW5hd2F5IFN0dWRpbyB2b3J0ZXhlcyBkcmFpbmVkIHlvdXIgYnVkZ2V0ISBVc2UgU3dhcm0gU2hpZWxkIHRvIGNsZWFyIHRoZW0hJ1xuICAgICAgICAgICAgOiAnU28gY2xvc2UhIEdyYWIgSGVsaXVtIEJhbGxvb25zIGFuZCBTd2FybSBCZWxscyB0byBmaWxsIGFsbCAyNSBkYXlzIGZhc3RlciEnO1xuICAgICAgICB0aGlzLmVuZFNjb3JlLnRleHRDb250ZW50ID0gTWF0aC5mbG9vcihzdGF0ZS5zY29yZSkudG9Mb2NhbGVTdHJpbmcoKTtcbiAgICAgICAgdGhpcy5lbmREYXlzLnRleHRDb250ZW50ID0gYCR7c3RhdGUuZGF5c0ZpbGxlZH0vMjVgO1xuICAgICAgICB0aGlzLmVuZEJlc3QudGV4dENvbnRlbnQgPSBNYXRoLmZsb29yKHN0YXRlLmhpZ2hTY29yZSkudG9Mb2NhbGVTdHJpbmcoKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cbn1cbiIsICJpbXBvcnQgeyBsb2FkU3RhdGUsIHNhdmVTdGF0ZSwgcmVnaXN0ZXJBdXRvU2F2ZSB9IGZyb20gJ0BwaWxsb3dmb3J0L3dlYi1raXQvcGxhdGZvcm0nO1xuaW1wb3J0IHR5cGUgeyBTYXZlRGF0YSB9IGZyb20gJy4vdHlwZXMnO1xuXG5jb25zdCBTVE9SQUdFX0tFWSA9ICdhZHZlbnRfcnVzaF8yMDI2X3JlY29yZHMnO1xuXG5jb25zdCBERUZBVUxUX1NBVkU6IFNhdmVEYXRhID0ge1xuICBzY2hlbWFWZXJzaW9uOiAxLFxuICBoaWdoU2NvcmU6IDAsXG4gIGJlc3RUaW1lTGVmdDogMCxcbiAgdG90YWxWaWN0b3JpZXM6IDAsXG4gIGJlc3RSYW5rOiAnJyxcbn07XG5cbmxldCBjYWNoZWRTYXZlOiBTYXZlRGF0YSA9IHsgLi4uREVGQVVMVF9TQVZFIH07XG5cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBoeWRyYXRlUmVjb3JkcygpOiBQcm9taXNlPFNhdmVEYXRhPiB7XG4gIGNvbnN0IHJhdyA9IGF3YWl0IGxvYWRTdGF0ZTxQYXJ0aWFsPFNhdmVEYXRhPj4oU1RPUkFHRV9LRVksIERFRkFVTFRfU0FWRSk7XG4gIGNhY2hlZFNhdmUgPSB7XG4gICAgc2NoZW1hVmVyc2lvbjogMSxcbiAgICBoaWdoU2NvcmU6IE51bWJlci5pc0Zpbml0ZShyYXc/LmhpZ2hTY29yZSkgPyBNYXRoLm1heCgwLCBNYXRoLmZsb29yKHJhdy5oaWdoU2NvcmUhKSkgOiAwLFxuICAgIGJlc3RUaW1lTGVmdDogTnVtYmVyLmlzRmluaXRlKHJhdz8uYmVzdFRpbWVMZWZ0KSA/IE1hdGgubWF4KDAsIHJhdy5iZXN0VGltZUxlZnQhKSA6IDAsXG4gICAgdG90YWxWaWN0b3JpZXM6IE51bWJlci5pc0Zpbml0ZShyYXc/LnRvdGFsVmljdG9yaWVzKSA/IE1hdGgubWF4KDAsIE1hdGguZmxvb3IocmF3LnRvdGFsVmljdG9yaWVzISkpIDogMCxcbiAgICBiZXN0UmFuazogdHlwZW9mIHJhdz8uYmVzdFJhbmsgPT09ICdzdHJpbmcnID8gcmF3LmJlc3RSYW5rIDogJycsXG4gIH07XG4gIHJldHVybiBjYWNoZWRTYXZlO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZ2V0UmVjb3JkcygpOiBTYXZlRGF0YSB7XG4gIHJldHVybiBjYWNoZWRTYXZlO1xufVxuXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gcmVjb3JkUnVuUmVzdWx0KFxuICBzY29yZTogbnVtYmVyLFxuICB2aWN0b3J5OiBib29sZWFuLFxuICB0aW1lTGVmdDogbnVtYmVyLFxuICByYW5rOiBzdHJpbmdcbik6IFByb21pc2U8U2F2ZURhdGE+IHtcbiAgY29uc3QgdXBkYXRlZDogU2F2ZURhdGEgPSB7XG4gICAgLi4uY2FjaGVkU2F2ZSxcbiAgICBoaWdoU2NvcmU6IE1hdGgubWF4KGNhY2hlZFNhdmUuaGlnaFNjb3JlLCBNYXRoLmZsb29yKHNjb3JlKSksXG4gICAgYmVzdFRpbWVMZWZ0OiB2aWN0b3J5ID8gTWF0aC5tYXgoY2FjaGVkU2F2ZS5iZXN0VGltZUxlZnQsIE1hdGgucm91bmQodGltZUxlZnQgKiAxMCkgLyAxMCkgOiBjYWNoZWRTYXZlLmJlc3RUaW1lTGVmdCxcbiAgICB0b3RhbFZpY3RvcmllczogY2FjaGVkU2F2ZS50b3RhbFZpY3RvcmllcyArICh2aWN0b3J5ID8gMSA6IDApLFxuICAgIGJlc3RSYW5rOiB2aWN0b3J5ICYmIHJhbmsgPyByYW5rIDogY2FjaGVkU2F2ZS5iZXN0UmFuayxcbiAgfTtcbiAgY2FjaGVkU2F2ZSA9IHVwZGF0ZWQ7XG4gIGF3YWl0IHNhdmVTdGF0ZShTVE9SQUdFX0tFWSwgdXBkYXRlZCk7XG4gIHJldHVybiB1cGRhdGVkO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gaW5pdEF1dG9TYXZlKCk6ICgpID0+IHZvaWQge1xuICByZXR1cm4gcmVnaXN0ZXJBdXRvU2F2ZSgoKSA9PiAoeyBbU1RPUkFHRV9LRVldOiBjYWNoZWRTYXZlIH0pLCB7XG4gICAgaW50ZXJ2YWxNczogMTUwMDAsXG4gIH0pO1xufVxuIiwgImltcG9ydCBQaGFzZXIgZnJvbSAncGhhc2VyJztcblxuZXhwb3J0IGNsYXNzIEJvb3RTY2VuZSBleHRlbmRzIFBoYXNlci5TY2VuZSB7XG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHN1cGVyKHsga2V5OiAnQm9vdFNjZW5lJyB9KTtcbiAgfVxuXG4gIHByZWxvYWQoKTogdm9pZCB7XG4gICAgLy8gQmFja2dyb3VuZFxuICAgIHRoaXMubG9hZC5pbWFnZSgnd2ludGVyX3NreScsICdhc3NldHMvYmFja2dyb3VuZHMvd2ludGVyX3NreS5wbmcnKTtcblxuICAgIC8vIFN0YXRpYyBzcHJpdGVzICYgcGlja3Vwc1xuICAgIHRoaXMubG9hZC5pbWFnZSgncXVlZW5fYmVlX3N0YXRpYycsICdhc3NldHMvc3ByaXRlcy9xdWVlbl9iZWUucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdoZWxwZXJfYmVlX3N0YXRpYycsICdhc3NldHMvc3ByaXRlcy9oZWxwZXJfYmVlLnBuZycpO1xuICAgIHRoaXMubG9hZC5pbWFnZSgnZHJhZnRfc3RhcicsICdhc3NldHMvc3ByaXRlcy9kcmFmdF9zdGFyLnBuZycpO1xuICAgIHRoaXMubG9hZC5pbWFnZSgnaGVsaXVtX2JhbGxvb24nLCAnYXNzZXRzL3Nwcml0ZXMvaGVsaXVtX2JhbGxvb24ucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdzd2FybV9iZWxsJywgJ2Fzc2V0cy9zcHJpdGVzL3N3YXJtX2JlbGwucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdob25leV9zaGllbGQnLCAnYXNzZXRzL3Nwcml0ZXMvaG9uZXlfc2hpZWxkLnBuZycpO1xuICAgIHRoaXMubG9hZC5pbWFnZSgnc3Rhcl9idXJzdCcsICdhc3NldHMvc3ByaXRlcy9zdGFyX2J1cnN0LnBuZycpO1xuICAgIHRoaXMubG9hZC5pbWFnZSgncmF0ZV9saW1pdF93YWxsJywgJ2Fzc2V0cy9zcHJpdGVzL3JhdGVfbGltaXRfd2FsbC5wbmcnKTtcbiAgICB0aGlzLmxvYWQuaW1hZ2UoJ3N0dWRpb192b3J0ZXhfc3RhdGljJywgJ2Fzc2V0cy9zcHJpdGVzL3N0dWRpb192b3J0ZXgucG5nJyk7XG5cbiAgICAvLyBBbmltYXRlZCBzcHJpdGUgcGFja3MgZ2VuZXJhdGVkIHZpYSBhZGRfYW5pbWF0aW9uXG4gICAgdGhpcy5sb2FkLnBhY2soJ3F1ZWVuX2ZseV9wYWNrJywgJ2Fzc2V0cy9xdWVlbl9mbHkvcGFjay5qc29uJyk7XG4gICAgdGhpcy5sb2FkLnBhY2soJ3F1ZWVuX2h1cnRfcGFjaycsICdhc3NldHMvcXVlZW5faHVydC9wYWNrLmpzb24nKTtcbiAgICB0aGlzLmxvYWQucGFjaygnaGVscGVyX2ZseV9wYWNrJywgJ2Fzc2V0cy9oZWxwZXJfZmx5L3BhY2suanNvbicpO1xuICAgIHRoaXMubG9hZC5wYWNrKCd2b3J0ZXhfc3Bpbl9wYWNrJywgJ2Fzc2V0cy92b3J0ZXhfc3Bpbi9wYWNrLmpzb24nKTtcbiAgfVxuXG4gIGNyZWF0ZSgpOiB2b2lkIHtcbiAgICB0aGlzLmNyZWF0ZVBhcnRpY2xlVGV4dHVyZXMoKTtcbiAgICB0aGlzLnNjZW5lLnN0YXJ0KCdHYW1lU2NlbmUnKTtcbiAgfVxuXG4gIHByaXZhdGUgY3JlYXRlUGFydGljbGVUZXh0dXJlcygpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMudGV4dHVyZXMuZXhpc3RzKCdwdF9zcGFya2xlJykpIHtcbiAgICAgIGNvbnN0IGcgPSB0aGlzLm1ha2UuZ3JhcGhpY3MoeyB4OiAwLCB5OiAwIH0pO1xuICAgICAgZy5maWxsU3R5bGUoMHhmZmZmZmYsIDEpO1xuICAgICAgZy5maWxsQ2lyY2xlKDgsIDgsIDMpO1xuICAgICAgZy5maWxsUmVjdCg3LCAxLCAyLCAxNCk7XG4gICAgICBnLmZpbGxSZWN0KDEsIDcsIDE0LCAyKTtcbiAgICAgIGcuZ2VuZXJhdGVUZXh0dXJlKCdwdF9zcGFya2xlJywgMTYsIDE2KTtcbiAgICAgIGcuZGVzdHJveSgpO1xuICAgIH1cblxuICAgIGlmICghdGhpcy50ZXh0dXJlcy5leGlzdHMoJ3B0X3Nub3cnKSkge1xuICAgICAgY29uc3QgZyA9IHRoaXMubWFrZS5ncmFwaGljcyh7IHg6IDAsIHk6IDAgfSk7XG4gICAgICBnLmZpbGxTdHlsZSgweGZmZmZmZiwgMSk7XG4gICAgICBnLmZpbGxDaXJjbGUoNiwgNiwgNSk7XG4gICAgICBnLmdlbmVyYXRlVGV4dHVyZSgncHRfc25vdycsIDEyLCAxMik7XG4gICAgICBnLmRlc3Ryb3koKTtcbiAgICB9XG5cbiAgICBpZiAoIXRoaXMudGV4dHVyZXMuZXhpc3RzKCdwdF9nbG93JykpIHtcbiAgICAgIGNvbnN0IGcgPSB0aGlzLm1ha2UuZ3JhcGhpY3MoeyB4OiAwLCB5OiAwIH0pO1xuICAgICAgZy5maWxsU3R5bGUoMHhmZmUwN2QsIDAuMjUpO1xuICAgICAgZy5maWxsQ2lyY2xlKDMyLCAzMiwgMzApO1xuICAgICAgZy5maWxsU3R5bGUoMHhmZmY0YzIsIDAuNik7XG4gICAgICBnLmZpbGxDaXJjbGUoMzIsIDMyLCAxOCk7XG4gICAgICBnLmZpbGxTdHlsZSgweGZmZmZmZiwgMSk7XG4gICAgICBnLmZpbGxDaXJjbGUoMzIsIDMyLCA4KTtcbiAgICAgIGcuZ2VuZXJhdGVUZXh0dXJlKCdwdF9nbG93JywgNjQsIDY0KTtcbiAgICAgIGcuZGVzdHJveSgpO1xuICAgIH1cblxuICAgIGlmICghdGhpcy50ZXh0dXJlcy5leGlzdHMoJ3B0X3NreV9zcGFya2xlJykpIHtcbiAgICAgIGNvbnN0IGcgPSB0aGlzLm1ha2UuZ3JhcGhpY3MoeyB4OiAwLCB5OiAwIH0pO1xuICAgICAgLy8gU29mdCBvdXRlciBzdGFybGlnaHQgaGFsb1xuICAgICAgZy5maWxsU3R5bGUoMHhmZmZmZmYsIDAuMTQpO1xuICAgICAgZy5maWxsQ2lyY2xlKDE2LCAxNiwgMTEpO1xuICAgICAgZy5maWxsU3R5bGUoMHhmZmZmZmYsIDAuMjgpO1xuICAgICAgZy5maWxsQ2lyY2xlKDE2LCAxNiwgNik7XG4gICAgICAvLyBUYXBlcmVkIDQtcG9pbnQgZGlhbW9uZCBjcm9zcyByYXlzXG4gICAgICBnLmZpbGxTdHlsZSgweGZmZmZmZiwgMC45Mik7XG4gICAgICBnLmZpbGxUcmlhbmdsZSgxNiwgMSwgMTQsIDE2LCAxOCwgMTYpO1xuICAgICAgZy5maWxsVHJpYW5nbGUoMTYsIDMxLCAxNCwgMTYsIDE4LCAxNik7XG4gICAgICBnLmZpbGxUcmlhbmdsZSgxLCAxNiwgMTYsIDE0LCAxNiwgMTgpO1xuICAgICAgZy5maWxsVHJpYW5nbGUoMzEsIDE2LCAxNiwgMTQsIDE2LCAxOCk7XG4gICAgICAvLyBTdWJ0bGUgZGlhZ29uYWwgZ2xpbnQgcmF5c1xuICAgICAgZy5maWxsU3R5bGUoMHhmZmZmZmYsIDAuNDUpO1xuICAgICAgZy5maWxsVHJpYW5nbGUoOCwgOCwgMTUsIDE2LCAxNiwgMTUpO1xuICAgICAgZy5maWxsVHJpYW5nbGUoMjQsIDgsIDE3LCAxNiwgMTYsIDE1KTtcbiAgICAgIGcuZmlsbFRyaWFuZ2xlKDgsIDI0LCAxNSwgMTYsIDE2LCAxNyk7XG4gICAgICBnLmZpbGxUcmlhbmdsZSgyNCwgMjQsIDE3LCAxNiwgMTYsIDE3KTtcbiAgICAgIC8vIEJyaWdodCBwaW5wb2ludCBjb3JlXG4gICAgICBnLmZpbGxTdHlsZSgweGZmZmZmZiwgMSk7XG4gICAgICBnLmZpbGxDaXJjbGUoMTYsIDE2LCAyLjQpO1xuICAgICAgZy5nZW5lcmF0ZVRleHR1cmUoJ3B0X3NreV9zcGFya2xlJywgMzIsIDMyKTtcbiAgICAgIGcuZGVzdHJveSgpO1xuICAgIH1cblxuICAgIGlmICghdGhpcy50ZXh0dXJlcy5leGlzdHMoJ3B0X3NreV9nbGludCcpKSB7XG4gICAgICBjb25zdCBnID0gdGhpcy5tYWtlLmdyYXBoaWNzKHsgeDogMCwgeTogMCB9KTtcbiAgICAgIGcuZmlsbFN0eWxlKDB4ZmZmZmZmLCAwLjI0KTtcbiAgICAgIGcuZmlsbENpcmNsZSg4LCA4LCA1KTtcbiAgICAgIGcuZmlsbFN0eWxlKDB4ZmZmZmZmLCAwLjkpO1xuICAgICAgZy5maWxsUmVjdCg3LCAyLCAyLCAxMik7XG4gICAgICBnLmZpbGxSZWN0KDIsIDcsIDEyLCAyKTtcbiAgICAgIGcuZmlsbFN0eWxlKDB4ZmZmZmZmLCAxKTtcbiAgICAgIGcuZmlsbENpcmNsZSg4LCA4LCAxLjgpO1xuICAgICAgZy5nZW5lcmF0ZVRleHR1cmUoJ3B0X3NreV9nbGludCcsIDE2LCAxNik7XG4gICAgICBnLmRlc3Ryb3koKTtcbiAgICB9XG5cbiAgICBpZiAoIXRoaXMudGV4dHVyZXMuZXhpc3RzKCdwdF9za3lfbW90ZScpKSB7XG4gICAgICBjb25zdCBnID0gdGhpcy5tYWtlLmdyYXBoaWNzKHsgeDogMCwgeTogMCB9KTtcbiAgICAgIGcuZmlsbFN0eWxlKDB4ZmZmZmZmLCAwLjE0KTtcbiAgICAgIGcuZmlsbENpcmNsZSg4LCA4LCA3KTtcbiAgICAgIGcuZmlsbFN0eWxlKDB4ZmZmZmZmLCAwLjQyKTtcbiAgICAgIGcuZmlsbENpcmNsZSg4LCA4LCA0KTtcbiAgICAgIGcuZmlsbFN0eWxlKDB4ZmZmZmZmLCAwLjk1KTtcbiAgICAgIGcuZmlsbENpcmNsZSg4LCA4LCAxLjgpO1xuICAgICAgZy5nZW5lcmF0ZVRleHR1cmUoJ3B0X3NreV9tb3RlJywgMTYsIDE2KTtcbiAgICAgIGcuZGVzdHJveSgpO1xuICAgIH1cbiAgfVxufVxuIiwgImltcG9ydCBQaGFzZXIgZnJvbSAncGhhc2VyJztcbmltcG9ydCB0eXBlIHsgR2FtZUF1ZGlvIH0gZnJvbSAnLi4vYXVkaW8nO1xuaW1wb3J0IHR5cGUgeyBHYW1lVUkgfSBmcm9tICcuLi91aSc7XG5pbXBvcnQgdHlwZSB7IEdhbWVTY3JlZW4sIEdhbWVTbmFwc2hvdCwgUG93ZXJVcFR5cGUgfSBmcm9tICcuLi90eXBlcyc7XG5pbXBvcnQgeyBnZXRSZWNvcmRzLCByZWNvcmRSdW5SZXN1bHQgfSBmcm9tICcuLi9zdG9yYWdlJztcblxuaW50ZXJmYWNlIEFuaW1NZXRhIHtcbiAgb3JpZ2luPzogW251bWJlciwgbnVtYmVyXTtcbiAgdGV4dHVyZVNpemU/OiBbbnVtYmVyLCBudW1iZXJdO1xufVxuXG5pbnRlcmZhY2UgSGVscGVyQmVlIHtcbiAgc3ByaXRlOiBQaGFzZXIuR2FtZU9iamVjdHMuU3ByaXRlO1xuICBvcmJpdEFuZ2xlOiBudW1iZXI7XG4gIHNsb3RJbmRleDogbnVtYmVyO1xuICB0YXJnZXRTdGFyOiBTdGFySXRlbSB8IG51bGw7XG59XG5cbmludGVyZmFjZSBTdGFySXRlbSB7XG4gIHNwcml0ZTogUGhhc2VyLkdhbWVPYmplY3RzLlNwcml0ZTtcbiAgZ2xvdzogUGhhc2VyLkdhbWVPYmplY3RzLkltYWdlO1xuICB2eDogbnVtYmVyO1xuICB2eTogbnVtYmVyO1xuICBib2JQaGFzZTogbnVtYmVyO1xuICBiYXNlWTogbnVtYmVyO1xuICBpc01pbmk6IGJvb2xlYW47XG4gIGNvbGxlY3RlZDogYm9vbGVhbjtcbn1cblxuaW50ZXJmYWNlIFBvd2VyVXBJdGVtIHtcbiAgc3ByaXRlOiBQaGFzZXIuR2FtZU9iamVjdHMuU3ByaXRlO1xuICBoYWxvOiBQaGFzZXIuR2FtZU9iamVjdHMuSW1hZ2U7XG4gIGxhYmVsOiBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dDtcbiAgdHlwZTogUG93ZXJVcFR5cGU7XG4gIHZ4OiBudW1iZXI7XG4gIGJvYlBoYXNlOiBudW1iZXI7XG4gIGJhc2VZOiBudW1iZXI7XG59XG5cbmludGVyZmFjZSBXYWxsT2JzdGFjbGUge1xuICBzcHJpdGU6IFBoYXNlci5HYW1lT2JqZWN0cy5JbWFnZTtcbiAgYmFkZ2U6IFBoYXNlci5HYW1lT2JqZWN0cy5UZXh0O1xuICB2eDogbnVtYmVyO1xuICBoaXRDb29sZG93bjogbnVtYmVyO1xuICBoYWxmVzogbnVtYmVyO1xuICBoYWxmSDogbnVtYmVyO1xufVxuXG5pbnRlcmZhY2UgVm9ydGV4RW5lbXkge1xuICBzcHJpdGU6IFBoYXNlci5HYW1lT2JqZWN0cy5TcHJpdGU7XG4gIGF1cmE6IFBoYXNlci5HYW1lT2JqZWN0cy5JbWFnZTtcbiAgdng6IG51bWJlcjtcbiAgYmFzZVk6IG51bWJlcjtcbiAgd2F2ZUFtcDogbnVtYmVyO1xuICB3YXZlU3BlZWQ6IG51bWJlcjtcbiAgd2F2ZVBoYXNlOiBudW1iZXI7XG4gIHJhZGl1czogbnVtYmVyO1xufVxuXG5pbnRlcmZhY2UgU25vd0ZsYWtlIHtcbiAgc3ByaXRlOiBQaGFzZXIuR2FtZU9iamVjdHMuSW1hZ2U7XG4gIHZ4OiBudW1iZXI7XG4gIHZ5OiBudW1iZXI7XG4gIHN3YXlQaGFzZTogbnVtYmVyO1xufVxuXG5pbnRlcmZhY2UgU2t5U3BhcmtsZSB7XG4gIHNwcml0ZTogUGhhc2VyLkdhbWVPYmplY3RzLkltYWdlO1xuICBueDogbnVtYmVyO1xuICBueTogbnVtYmVyO1xuICBwYXJhbGxheDogbnVtYmVyO1xuICBiYXNlU2NhbGU6IG51bWJlcjtcbiAgbWluQWxwaGE6IG51bWJlcjtcbiAgbWF4QWxwaGE6IG51bWJlcjtcbiAgdHdpbmtsZVNwZWVkOiBudW1iZXI7XG4gIHR3aW5rbGVQaGFzZTogbnVtYmVyO1xuICBzaGFycG5lc3M6IG51bWJlcjtcbiAgZmxvYXRBbXA6IG51bWJlcjtcbiAgZmxvYXRTcGVlZDogbnVtYmVyO1xuICByb3RTcGVlZDogbnVtYmVyO1xufVxuXG5jb25zdCBUT1RBTF9EQVlTID0gMjU7XG5jb25zdCBSVU5fRFVSQVRJT04gPSA3NS4wO1xuY29uc3QgTUFYX0hFTFBFUlMgPSA4O1xuXG5leHBvcnQgY2xhc3MgR2FtZVNjZW5lIGV4dGVuZHMgUGhhc2VyLlNjZW5lIHtcbiAgcHJpdmF0ZSBhdWRpbyE6IEdhbWVBdWRpbztcbiAgcHJpdmF0ZSB1aSE6IEdhbWVVSTtcblxuICBwcml2YXRlIGJnVGlsZSE6IFBoYXNlci5HYW1lT2JqZWN0cy5UaWxlU3ByaXRlO1xuICBwcml2YXRlIHNreVNwYXJrbGVzOiBTa3lTcGFya2xlW10gPSBbXTtcbiAgcHJpdmF0ZSBzbm93Rmxha2VzOiBTbm93Rmxha2VbXSA9IFtdO1xuXG4gIHByaXZhdGUgcXVlZW4hOiBQaGFzZXIuR2FtZU9iamVjdHMuU3ByaXRlO1xuICBwcml2YXRlIHF1ZWVuQXVyYSE6IFBoYXNlci5HYW1lT2JqZWN0cy5HcmFwaGljcztcbiAgcHJpdmF0ZSBxdWVlblZlbCA9IHsgeDogMCwgeTogMCB9O1xuICBwcml2YXRlIHF1ZWVuSHVydFRpbWVyID0gMDtcbiAgcHJpdmF0ZSBxdWVlbkludnVsblRpbWVyID0gMDtcbiAgcHJpdmF0ZSBxdWVlbkhhc0FuaW0gPSBmYWxzZTtcbiAgcHJpdmF0ZSBxdWVlbkh1cnRBbmltID0gZmFsc2U7XG4gIHByaXZhdGUgaGVscGVySGFzQW5pbSA9IGZhbHNlO1xuICBwcml2YXRlIHZvcnRleEhhc0FuaW0gPSBmYWxzZTtcblxuICBwcml2YXRlIGhlbHBlcnM6IEhlbHBlckJlZVtdID0gW107XG4gIHByaXZhdGUgc3RhcnM6IFN0YXJJdGVtW10gPSBbXTtcbiAgcHJpdmF0ZSBwb3dlclVwczogUG93ZXJVcEl0ZW1bXSA9IFtdO1xuICBwcml2YXRlIHdhbGxzOiBXYWxsT2JzdGFjbGVbXSA9IFtdO1xuICBwcml2YXRlIHZvcnRleGVzOiBWb3J0ZXhFbmVteVtdID0gW107XG5cbiAgLy8gUnVuIHN0YXRlXG4gIHByaXZhdGUgc2NyZWVuOiBHYW1lU2NyZWVuID0gJ3RpdGxlJztcbiAgcHJpdmF0ZSBzY29yZSA9IDA7XG4gIHByaXZhdGUgZGF5c0ZpbGxlZCA9IDA7XG4gIHByaXZhdGUgdGltZUxlZnQgPSBSVU5fRFVSQVRJT047XG4gIHByaXZhdGUgYnVkZ2V0ID0gMTAwO1xuICBwcml2YXRlIGNvbWJvID0gMDtcbiAgcHJpdmF0ZSBjb21ib1RpbWVyID0gMDtcbiAgcHJpdmF0ZSBoZWxpdW1UaW1lID0gMDtcbiAgcHJpdmF0ZSBzaGllbGRUaW1lID0gMDtcbiAgcHJpdmF0ZSBnYW1lT3ZlclJlYXNvbj86ICd0aW1lJyB8ICdidWRnZXQnO1xuICBwcml2YXRlIHJhbmsgPSAnJztcblxuICAvLyBTcGF3bmVyc1xuICBwcml2YXRlIHN0YXJTcGF3blRpbWVyID0gMC42O1xuICBwcml2YXRlIHdhbGxTcGF3blRpbWVyID0gMi40O1xuICBwcml2YXRlIHZvcnRleFNwYXduVGltZXIgPSAzLjI7XG4gIHByaXZhdGUgcG93ZXJVcFNwYXduVGltZXIgPSA1LjA7XG4gIHByaXZhdGUgZmlyZXdvcmtUaW1lciA9IDA7XG4gIHByaXZhdGUgdm9ydGV4U2Z4Q29vbGRvd24gPSAwO1xuICBwcml2YXRlIGVsYXBzZWQgPSAwO1xuICBwcml2YXRlIHNjcm9sbFNwZWVkID0gMTQwO1xuXG4gIC8vIElucHV0IHN0YXRlXG4gIHByaXZhdGUgY3Vyc29ycz86IFBoYXNlci5UeXBlcy5JbnB1dC5LZXlib2FyZC5DdXJzb3JLZXlzO1xuICBwcml2YXRlIGtleXM/OiB7XG4gICAgVzogUGhhc2VyLklucHV0LktleWJvYXJkLktleTtcbiAgICBBOiBQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuS2V5O1xuICAgIFM6IFBoYXNlci5JbnB1dC5LZXlib2FyZC5LZXk7XG4gICAgRDogUGhhc2VyLklucHV0LktleWJvYXJkLktleTtcbiAgICBTUEFDRTogUGhhc2VyLklucHV0LktleWJvYXJkLktleTtcbiAgICBTSElGVDogUGhhc2VyLklucHV0LktleWJvYXJkLktleTtcbiAgICBFTlRFUjogUGhhc2VyLklucHV0LktleWJvYXJkLktleTtcbiAgICBNOiBQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuS2V5O1xuICB9O1xuICBwcml2YXRlIHBvaW50ZXJUYXJnZXQ6IHsgeDogbnVtYmVyOyB5OiBudW1iZXI7IGFjdGl2ZTogYm9vbGVhbiB9ID0geyB4OiAwLCB5OiAwLCBhY3RpdmU6IGZhbHNlIH07XG4gIHByaXZhdGUgZ2FtZXBhZFNoaWVsZFdhc0Rvd24gPSBmYWxzZTtcbiAgcHJpdmF0ZSBwbGF5VG9wWSA9IDExMjtcbiAgcHJpdmF0ZSByZXNpemVIYW5kbGVyPzogKCkgPT4gdm9pZDtcblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICBzdXBlcih7IGtleTogJ0dhbWVTY2VuZScgfSk7XG4gIH1cblxuICBpbml0KCk6IHZvaWQge1xuICAgIHRoaXMuYXVkaW8gPSB0aGlzLnJlZ2lzdHJ5LmdldCgnYXVkaW8nKSBhcyBHYW1lQXVkaW87XG4gICAgdGhpcy51aSA9IHRoaXMucmVnaXN0cnkuZ2V0KCd1aScpIGFzIEdhbWVVSTtcblxuICAgIHRoaXMuc2t5U3BhcmtsZXMgPSBbXTtcbiAgICB0aGlzLnNub3dGbGFrZXMgPSBbXTtcbiAgICB0aGlzLmhlbHBlcnMgPSBbXTtcbiAgICB0aGlzLnN0YXJzID0gW107XG4gICAgdGhpcy5wb3dlclVwcyA9IFtdO1xuICAgIHRoaXMud2FsbHMgPSBbXTtcbiAgICB0aGlzLnZvcnRleGVzID0gW107XG5cbiAgICB0aGlzLnNjcmVlbiA9ICd0aXRsZSc7XG4gICAgdGhpcy5zY29yZSA9IDA7XG4gICAgdGhpcy5kYXlzRmlsbGVkID0gMDtcbiAgICB0aGlzLnRpbWVMZWZ0ID0gUlVOX0RVUkFUSU9OO1xuICAgIHRoaXMuYnVkZ2V0ID0gMTAwO1xuICAgIHRoaXMuY29tYm8gPSAwO1xuICAgIHRoaXMuY29tYm9UaW1lciA9IDA7XG4gICAgdGhpcy5oZWxpdW1UaW1lID0gMDtcbiAgICB0aGlzLnNoaWVsZFRpbWUgPSAwO1xuICAgIHRoaXMucXVlZW5IdXJ0VGltZXIgPSAwO1xuICAgIHRoaXMucXVlZW5JbnZ1bG5UaW1lciA9IDA7XG4gICAgdGhpcy5nYW1lT3ZlclJlYXNvbiA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLnJhbmsgPSAnJztcbiAgICB0aGlzLmVsYXBzZWQgPSAwO1xuICAgIHRoaXMucG9pbnRlclRhcmdldCA9IHsgeDogMCwgeTogMCwgYWN0aXZlOiBmYWxzZSB9O1xuICB9XG5cbiAgY3JlYXRlKCk6IHZvaWQge1xuICAgIHRoaXMucXVlZW5IYXNBbmltID0gdGhpcy5hbmltcy5leGlzdHMoJ3F1ZWVuX2ZseScpO1xuICAgIHRoaXMucXVlZW5IdXJ0QW5pbSA9IHRoaXMuYW5pbXMuZXhpc3RzKCdxdWVlbl9odXJ0Jyk7XG4gICAgdGhpcy5oZWxwZXJIYXNBbmltID0gdGhpcy5hbmltcy5leGlzdHMoJ2hlbHBlcl9mbHknKTtcbiAgICB0aGlzLnZvcnRleEhhc0FuaW0gPSB0aGlzLmFuaW1zLmV4aXN0cygndm9ydGV4X3NwaW4nKTtcblxuICAgIGNvbnN0IHsgd2lkdGgsIGhlaWdodCB9ID0gdGhpcy5zY2FsZTtcblxuICAgIC8vIFNlYW1sZXNzIHdpbnRlciBuaWdodCBza3kgYmFja2dyb3VuZFxuICAgIHRoaXMuYmdUaWxlID0gdGhpcy5hZGQudGlsZVNwcml0ZSgwLCAwLCB3aWR0aCwgaGVpZ2h0LCAnd2ludGVyX3NreScpLnNldE9yaWdpbigwLCAwKS5zZXREZXB0aCgwKTtcbiAgICB0aGlzLnVwZGF0ZUJnU2NhbGUoKTtcblxuICAgIC8vIFR3aW5rbGluZyB1cHBlciBuaWdodCBza3kgc3BhcmtsZXMgJiBhdXJvcmEgc3RhcmxpZ2h0XG4gICAgdGhpcy5jcmVhdGVTa3lTcGFya2xlcygpO1xuXG4gICAgLy8gR2VudGxlIHNub3cgbGF5ZXJcbiAgICB0aGlzLmNyZWF0ZVNub3dMYXllcigpO1xuXG4gICAgLy8gUXVlZW4gQmVlICsgQXVyYVxuICAgIHRoaXMucXVlZW5BdXJhID0gdGhpcy5hZGQuZ3JhcGhpY3MoKS5zZXREZXB0aCg5KTtcbiAgICB0aGlzLnF1ZWVuID0gdGhpcy5jcmVhdGVRdWVlblNwcml0ZSh3aWR0aCAqIDAuMjQsIGhlaWdodCAqIDAuNTQpO1xuICAgIHRoaXMucXVlZW4uc2V0RGVwdGgoMTApO1xuXG4gICAgLy8gU3Bhd24gMiBpbml0aWFsIGhlbHBlciB3b3JrZXIgYmVlc1xuICAgIHRoaXMuc3Bhd25IZWxwZXJCZWVzKDIpO1xuXG4gICAgLy8gSW5wdXQgc2V0dXBcbiAgICB0aGlzLnNldHVwSW5wdXQoKTtcblxuICAgIC8vIFJlc3BvbnNpdmUgbGF5b3V0IGhhbmRsZXJcbiAgICB0aGlzLnVwZGF0ZUxheW91dCgpO1xuICAgIHRoaXMucmVzaXplSGFuZGxlciA9ICgpID0+IHRoaXMudXBkYXRlTGF5b3V0KCk7XG4gICAgdGhpcy5zY2FsZS5vbigncmVzaXplJywgdGhpcy5yZXNpemVIYW5kbGVyKTtcbiAgICB0aGlzLmV2ZW50cy5vbmNlKCdzaHV0ZG93bicsICgpID0+IHtcbiAgICAgIGlmICh0aGlzLnJlc2l6ZUhhbmRsZXIpIHtcbiAgICAgICAgdGhpcy5zY2FsZS5vZmYoJ3Jlc2l6ZScsIHRoaXMucmVzaXplSGFuZGxlcik7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAvLyBFeHBvc2UgbGl2ZSBob29rcyBmb3IgbWFpbi50cyAvIHdpbmRvdy5nYW1lXG4gICAgdGhpcy5yZWdpc3RyeS5zZXQoJ2FjdGl2ZUdhbWVTY2VuZScsIHRoaXMpO1xuICAgIGlmICh0aGlzLnJlZ2lzdHJ5LmdldCgncGVuZGluZ1N0YXJ0JykpIHtcbiAgICAgIHRoaXMucmVnaXN0cnkuc2V0KCdwZW5kaW5nU3RhcnQnLCBmYWxzZSk7XG4gICAgICB0aGlzLnN0YXJ0UnVuKCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuc3luY1VJKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBnZXRBbmltT3JpZ2luKGFuaW1LZXk6IHN0cmluZyk6IFtudW1iZXIsIG51bWJlcl0ge1xuICAgIGNvbnN0IG1ldGEgPSB0aGlzLmNhY2hlLmpzb24uZ2V0KGAke2FuaW1LZXl9X19hbmltc2ApIGFzIEFuaW1NZXRhIHwgdW5kZWZpbmVkO1xuICAgIGlmIChtZXRhPy5vcmlnaW4gJiYgbWV0YS5vcmlnaW4ubGVuZ3RoID09PSAyKSB7XG4gICAgICByZXR1cm4gW21ldGEub3JpZ2luWzBdLCBtZXRhLm9yaWdpblsxXV07XG4gICAgfVxuICAgIHJldHVybiBbMC41LCAwLjVdO1xuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVRdWVlblNwcml0ZSh4OiBudW1iZXIsIHk6IG51bWJlcik6IFBoYXNlci5HYW1lT2JqZWN0cy5TcHJpdGUge1xuICAgIGlmICh0aGlzLnF1ZWVuSGFzQW5pbSkge1xuICAgICAgY29uc3QgcyA9IHRoaXMuYWRkLnNwcml0ZSh4LCB5LCAncXVlZW5fZmx5X19mMDAwJyk7XG4gICAgICBjb25zdCBbb3gsIG95XSA9IHRoaXMuZ2V0QW5pbU9yaWdpbigncXVlZW5fZmx5Jyk7XG4gICAgICBzLnNldE9yaWdpbihveCwgb3kpO1xuICAgICAgcy5wbGF5KCdxdWVlbl9mbHknKTtcbiAgICAgIHJldHVybiBzO1xuICAgIH1cbiAgICBjb25zdCBzID0gdGhpcy5hZGQuc3ByaXRlKHgsIHksICdxdWVlbl9iZWVfc3RhdGljJyk7XG4gICAgcy5zZXRPcmlnaW4oMC41LCAwLjUpO1xuICAgIHMuc2V0U2NhbGUoNzYgLyA1MTIpO1xuICAgIHJldHVybiBzO1xuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVIZWxwZXJTcHJpdGUoeDogbnVtYmVyLCB5OiBudW1iZXIpOiBQaGFzZXIuR2FtZU9iamVjdHMuU3ByaXRlIHtcbiAgICBpZiAodGhpcy5oZWxwZXJIYXNBbmltKSB7XG4gICAgICBjb25zdCBzID0gdGhpcy5hZGQuc3ByaXRlKHgsIHksICdoZWxwZXJfZmx5X19mMDAwJyk7XG4gICAgICBjb25zdCBbb3gsIG95XSA9IHRoaXMuZ2V0QW5pbU9yaWdpbignaGVscGVyX2ZseScpO1xuICAgICAgcy5zZXRPcmlnaW4ob3gsIG95KTtcbiAgICAgIHMucGxheSgnaGVscGVyX2ZseScpO1xuICAgICAgcmV0dXJuIHM7XG4gICAgfVxuICAgIGNvbnN0IHMgPSB0aGlzLmFkZC5zcHJpdGUoeCwgeSwgJ2hlbHBlcl9iZWVfc3RhdGljJyk7XG4gICAgcy5zZXRPcmlnaW4oMC41LCAwLjUpO1xuICAgIHMuc2V0U2NhbGUoNDQgLyAyNTYpO1xuICAgIHJldHVybiBzO1xuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVTa3lTcGFya2xlcygpOiB2b2lkIHtcbiAgICBjb25zdCB7IHdpZHRoLCBoZWlnaHQgfSA9IHRoaXMuc2NhbGU7XG4gICAgY29uc3QgY29vbFBhbGV0dGUgPSBbMHhmNWZhZmYsIDB4ZGJlZWZmLCAweGMyZDhmZiwgMHg5YmY2ZTgsIDB4YjhmMmU2LCAweGQ2Y2NmZl07XG4gICAgY29uc3Qgd2FybVBhbGV0dGUgPSBbMHhmZmY2ZDYsIDB4ZmZlOWE4LCAweGZkZjJkMF07XG5cbiAgICBjb25zdCBhZGRTcGFya2xlID0gKFxuICAgICAgdGV4dHVyZTogc3RyaW5nLFxuICAgICAgbng6IG51bWJlcixcbiAgICAgIG55OiBudW1iZXIsXG4gICAgICB0aW50OiBudW1iZXIsXG4gICAgICBiYXNlU2NhbGU6IG51bWJlcixcbiAgICAgIG1pbkFscGhhOiBudW1iZXIsXG4gICAgICBtYXhBbHBoYTogbnVtYmVyLFxuICAgICAgdHdpbmtsZVNwZWVkOiBudW1iZXIsXG4gICAgICBzaGFycG5lc3M6IG51bWJlcixcbiAgICAgIHBhcmFsbGF4OiBudW1iZXIsXG4gICAgICBmbG9hdEFtcDogbnVtYmVyLFxuICAgICAgZmxvYXRTcGVlZDogbnVtYmVyLFxuICAgICAgcm90U3BlZWQ6IG51bWJlcixcbiAgICApID0+IHtcbiAgICAgIGNvbnN0IHNwcml0ZSA9IHRoaXMuYWRkXG4gICAgICAgIC5pbWFnZShueCAqIHdpZHRoLCBueSAqIGhlaWdodCwgdGV4dHVyZSlcbiAgICAgICAgLnNldERlcHRoKDEpXG4gICAgICAgIC5zZXRCbGVuZE1vZGUoUGhhc2VyLkJsZW5kTW9kZXMuQUREKVxuICAgICAgICAuc2V0VGludCh0aW50KVxuICAgICAgICAuc2V0U2NhbGUoYmFzZVNjYWxlKVxuICAgICAgICAuc2V0QWxwaGEobWF4QWxwaGEpO1xuICAgICAgdGhpcy5za3lTcGFya2xlcy5wdXNoKHtcbiAgICAgICAgc3ByaXRlLFxuICAgICAgICBueCxcbiAgICAgICAgbnksXG4gICAgICAgIHBhcmFsbGF4LFxuICAgICAgICBiYXNlU2NhbGUsXG4gICAgICAgIG1pbkFscGhhLFxuICAgICAgICBtYXhBbHBoYSxcbiAgICAgICAgdHdpbmtsZVNwZWVkLFxuICAgICAgICB0d2lua2xlUGhhc2U6IFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigwLCBNYXRoLlBJICogMiksXG4gICAgICAgIHNoYXJwbmVzcyxcbiAgICAgICAgZmxvYXRBbXAsXG4gICAgICAgIGZsb2F0U3BlZWQsXG4gICAgICAgIHJvdFNwZWVkLFxuICAgICAgfSk7XG4gICAgfTtcblxuICAgIC8vIDEuIERlbGljYXRlIDQtcG9pbnQgZGlhbW9uZCBjcm9zcy1zcGFya2xlcyBhY3Jvc3MgdGhlIHVwcGVyIG5pZ2h0IHNreSAmIGF1cm9yYVxuICAgIGNvbnN0IGNyb3NzQ291bnQgPSAzODtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGNyb3NzQ291bnQ7IGkrKykge1xuICAgICAgY29uc3QgbnggPSAoaSArIFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigwLjA4LCAwLjkyKSkgLyBjcm9zc0NvdW50O1xuICAgICAgY29uc3QgaW5VcHBlckJhbmQgPSBpICUgNiAhPT0gMDtcbiAgICAgIGNvbnN0IG55ID0gaW5VcHBlckJhbmRcbiAgICAgICAgPyBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC4wNCwgMC4zNSlcbiAgICAgICAgOiBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC4zNSwgMC40OCk7XG4gICAgICBjb25zdCB1c2VXYXJtID0gTWF0aC5yYW5kb20oKSA8IDAuMzU7XG4gICAgICBjb25zdCBwYWxldHRlID0gdXNlV2FybSA/IHdhcm1QYWxldHRlIDogY29vbFBhbGV0dGU7XG4gICAgICBjb25zdCB0aW50ID0gcGFsZXR0ZVtQaGFzZXIuTWF0aC5CZXR3ZWVuKDAsIHBhbGV0dGUubGVuZ3RoIC0gMSldO1xuICAgICAgYWRkU3BhcmtsZShcbiAgICAgICAgJ3B0X3NreV9zcGFya2xlJyxcbiAgICAgICAgbngsXG4gICAgICAgIG55LFxuICAgICAgICB0aW50LFxuICAgICAgICBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC40NSwgMC45MiksXG4gICAgICAgIFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigwLjI4LCAwLjQ2KSxcbiAgICAgICAgUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDAuODIsIDEuMCksXG4gICAgICAgIFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigxLjYsIDMuNCksXG4gICAgICAgIFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigxLjIsIDIuMCksXG4gICAgICAgIFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigwLjEyLCAwLjI2KSxcbiAgICAgICAgUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDEuMCwgMy41KSxcbiAgICAgICAgUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDAuNywgMS40KSxcbiAgICAgICAgUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKC0wLjIyLCAwLjIyKSxcbiAgICAgICk7XG4gICAgfVxuXG4gICAgLy8gMi4gQ3Jpc3AgdHdpbmtsaW5nIHBpbnBvaW50IHN0YXIgZ2xpbnRzIGZpbGxpbmcgb3V0IHRoZSB1cHBlciBzdGFyZmllbGRcbiAgICBjb25zdCBnbGludENvdW50ID0gNDI7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBnbGludENvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IG54ID0gKGkgKyBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC4wNSwgMC45NSkpIC8gZ2xpbnRDb3VudDtcbiAgICAgIGNvbnN0IGluVXBwZXJCYW5kID0gaSAlIDUgIT09IDA7XG4gICAgICBjb25zdCBueSA9IGluVXBwZXJCYW5kXG4gICAgICAgID8gUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDAuMDMsIDAuMzcpXG4gICAgICAgIDogUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDAuMzcsIDAuNTIpO1xuICAgICAgY29uc3QgdXNlV2FybSA9IE1hdGgucmFuZG9tKCkgPCAwLjM7XG4gICAgICBjb25zdCBwYWxldHRlID0gdXNlV2FybSA/IHdhcm1QYWxldHRlIDogY29vbFBhbGV0dGU7XG4gICAgICBjb25zdCB0aW50ID0gcGFsZXR0ZVtQaGFzZXIuTWF0aC5CZXR3ZWVuKDAsIHBhbGV0dGUubGVuZ3RoIC0gMSldO1xuICAgICAgYWRkU3BhcmtsZShcbiAgICAgICAgJ3B0X3NreV9nbGludCcsXG4gICAgICAgIG54LFxuICAgICAgICBueSxcbiAgICAgICAgdGludCxcbiAgICAgICAgUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDAuNDIsIDAuODgpLFxuICAgICAgICBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC4yNCwgMC40MiksXG4gICAgICAgIFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigwLjc0LCAwLjk4KSxcbiAgICAgICAgUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDIuMCwgNC4yKSxcbiAgICAgICAgUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDEuMSwgMS45KSxcbiAgICAgICAgUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDAuMDgsIDAuMTgpLFxuICAgICAgICAwLFxuICAgICAgICAwLFxuICAgICAgICAwLFxuICAgICAgKTtcbiAgICB9XG5cbiAgICAvLyAzLiBTb2Z0IGdsb3dpbmcgc3RhcmxpZ2h0IG1vdGVzIGRyaWZ0aW5nIGFsb25nIHRoZSBhdXJvcmEgYmFuZFxuICAgIGNvbnN0IG1vdGVDb3VudCA9IDI4O1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbW90ZUNvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IG54ID0gKGkgKyBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC4wOCwgMC45MikpIC8gbW90ZUNvdW50O1xuICAgICAgY29uc3QgbnkgPSBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC4wNywgMC4zNSk7XG4gICAgICBjb25zdCB0aW50ID0gY29vbFBhbGV0dGVbUGhhc2VyLk1hdGguQmV0d2VlbigwLCBjb29sUGFsZXR0ZS5sZW5ndGggLSAxKV07XG4gICAgICBhZGRTcGFya2xlKFxuICAgICAgICAncHRfc2t5X21vdGUnLFxuICAgICAgICBueCxcbiAgICAgICAgbnksXG4gICAgICAgIHRpbnQsXG4gICAgICAgIFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigwLjQ4LCAwLjk4KSxcbiAgICAgICAgUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDAuMiwgMC4zNiksXG4gICAgICAgIFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigwLjU4LCAwLjg1KSxcbiAgICAgICAgUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDEuMSwgMi4zKSxcbiAgICAgICAgMS4xLFxuICAgICAgICBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC4xOCwgMC4zMiksXG4gICAgICAgIFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigzLjAsIDcuNSksXG4gICAgICAgIFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigwLjYsIDEuMyksXG4gICAgICAgIDAsXG4gICAgICApO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgY3JlYXRlU25vd0xheWVyKCk6IHZvaWQge1xuICAgIGNvbnN0IHsgd2lkdGgsIGhlaWdodCB9ID0gdGhpcy5zY2FsZTtcbiAgICBjb25zdCBjb3VudCA9IDM2O1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgY291bnQ7IGkrKykge1xuICAgICAgY29uc3QgaW1nID0gdGhpcy5hZGRcbiAgICAgICAgLmltYWdlKFBoYXNlci5NYXRoLkJldHdlZW4oMCwgd2lkdGgpLCBQaGFzZXIuTWF0aC5CZXR3ZWVuKDAsIGhlaWdodCksICdwdF9zbm93JylcbiAgICAgICAgLnNldERlcHRoKDIpXG4gICAgICAgIC5zZXRBbHBoYShQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC4yNSwgMC43MikpXG4gICAgICAgIC5zZXRTY2FsZShQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC4zNSwgMC45NSkpO1xuICAgICAgdGhpcy5zbm93Rmxha2VzLnB1c2goe1xuICAgICAgICBzcHJpdGU6IGltZyxcbiAgICAgICAgdng6IFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigtNDUsIC0xOCksXG4gICAgICAgIHZ5OiBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMjIsIDU2KSxcbiAgICAgICAgc3dheVBoYXNlOiBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMCwgTWF0aC5QSSAqIDIpLFxuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzZXR1cElucHV0KCk6IHZvaWQge1xuICAgIGlmICh0aGlzLmlucHV0LmtleWJvYXJkKSB7XG4gICAgICB0aGlzLmN1cnNvcnMgPSB0aGlzLmlucHV0LmtleWJvYXJkLmNyZWF0ZUN1cnNvcktleXMoKTtcbiAgICAgIHRoaXMua2V5cyA9IHtcbiAgICAgICAgVzogdGhpcy5pbnB1dC5rZXlib2FyZC5hZGRLZXkoUGhhc2VyLklucHV0LktleWJvYXJkLktleUNvZGVzLlcpLFxuICAgICAgICBBOiB0aGlzLmlucHV0LmtleWJvYXJkLmFkZEtleShQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuS2V5Q29kZXMuQSksXG4gICAgICAgIFM6IHRoaXMuaW5wdXQua2V5Ym9hcmQuYWRkS2V5KFBoYXNlci5JbnB1dC5LZXlib2FyZC5LZXlDb2Rlcy5TKSxcbiAgICAgICAgRDogdGhpcy5pbnB1dC5rZXlib2FyZC5hZGRLZXkoUGhhc2VyLklucHV0LktleWJvYXJkLktleUNvZGVzLkQpLFxuICAgICAgICBTUEFDRTogdGhpcy5pbnB1dC5rZXlib2FyZC5hZGRLZXkoUGhhc2VyLklucHV0LktleWJvYXJkLktleUNvZGVzLlNQQUNFKSxcbiAgICAgICAgU0hJRlQ6IHRoaXMuaW5wdXQua2V5Ym9hcmQuYWRkS2V5KFBoYXNlci5JbnB1dC5LZXlib2FyZC5LZXlDb2Rlcy5TSElGVCksXG4gICAgICAgIEVOVEVSOiB0aGlzLmlucHV0LmtleWJvYXJkLmFkZEtleShQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuS2V5Q29kZXMuRU5URVIpLFxuICAgICAgICBNOiB0aGlzLmlucHV0LmtleWJvYXJkLmFkZEtleShQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuS2V5Q29kZXMuTSksXG4gICAgICB9O1xuXG4gICAgICB0aGlzLmtleXMuU1BBQ0Uub24oJ2Rvd24nLCAoKSA9PiB7XG4gICAgICAgIGlmICh0aGlzLnNjcmVlbiA9PT0gJ3BsYXlpbmcnKSB7XG4gICAgICAgICAgdGhpcy50cmlnZ2VyU3dhcm1TaGllbGQoKTtcbiAgICAgICAgfSBlbHNlIGlmICh0aGlzLnNjcmVlbiA9PT0gJ3RpdGxlJyB8fCB0aGlzLnNjcmVlbiA9PT0gJ3ZpY3RvcnknIHx8IHRoaXMuc2NyZWVuID09PSAnZ2FtZW92ZXInKSB7XG4gICAgICAgICAgdGhpcy5zdGFydFJ1bigpO1xuICAgICAgICB9XG4gICAgICB9KTtcblxuICAgICAgdGhpcy5rZXlzLlNISUZULm9uKCdkb3duJywgKCkgPT4ge1xuICAgICAgICBpZiAodGhpcy5zY3JlZW4gPT09ICdwbGF5aW5nJykge1xuICAgICAgICAgIHRoaXMudHJpZ2dlclN3YXJtU2hpZWxkKCk7XG4gICAgICAgIH1cbiAgICAgIH0pO1xuXG4gICAgICB0aGlzLmtleXMuRU5URVIub24oJ2Rvd24nLCAoKSA9PiB7XG4gICAgICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnKSB7XG4gICAgICAgICAgdGhpcy5zdGFydFJ1bigpO1xuICAgICAgICB9XG4gICAgICB9KTtcblxuICAgICAgdGhpcy5rZXlzLk0ub24oJ2Rvd24nLCAoKSA9PiB7XG4gICAgICAgIGNvbnN0IG11dGVkID0gdGhpcy5hdWRpby50b2dnbGVNdXRlKCk7XG4gICAgICAgIHRoaXMudWkuc2V0TXV0ZUxhYmVsKG11dGVkKTtcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIC8vIE1vdXNlICYgVG91Y2ggZm9sbG93IHBvaW50ZXIgc21vb3RobHlcbiAgICB0aGlzLmlucHV0Lm9uKCdwb2ludGVyZG93bicsIChwb2ludGVyOiBQaGFzZXIuSW5wdXQuUG9pbnRlcikgPT4ge1xuICAgICAgaWYgKHRoaXMuc2NyZWVuID09PSAncGxheWluZycpIHtcbiAgICAgICAgdGhpcy5hdWRpby51bmxvY2tBbmRTdGFydEJnbSgpO1xuICAgICAgICB0aGlzLnBvaW50ZXJUYXJnZXQueCA9IHBvaW50ZXIueDtcbiAgICAgICAgdGhpcy5wb2ludGVyVGFyZ2V0LnkgPSBwb2ludGVyLnk7XG4gICAgICAgIHRoaXMucG9pbnRlclRhcmdldC5hY3RpdmUgPSB0cnVlO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdGhpcy5pbnB1dC5vbigncG9pbnRlcm1vdmUnLCAocG9pbnRlcjogUGhhc2VyLklucHV0LlBvaW50ZXIpID0+IHtcbiAgICAgIGlmICh0aGlzLnNjcmVlbiA9PT0gJ3BsYXlpbmcnICYmIChwb2ludGVyLmlzRG93biB8fCAhcG9pbnRlci53YXNUb3VjaCkpIHtcbiAgICAgICAgdGhpcy5wb2ludGVyVGFyZ2V0LnggPSBwb2ludGVyLng7XG4gICAgICAgIHRoaXMucG9pbnRlclRhcmdldC55ID0gcG9pbnRlci55O1xuICAgICAgICB0aGlzLnBvaW50ZXJUYXJnZXQuYWN0aXZlID0gdHJ1ZTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHRoaXMuaW5wdXQub24oJ3BvaW50ZXJ1cCcsIChwb2ludGVyOiBQaGFzZXIuSW5wdXQuUG9pbnRlcikgPT4ge1xuICAgICAgaWYgKHBvaW50ZXIud2FzVG91Y2gpIHtcbiAgICAgICAgdGhpcy5wb2ludGVyVGFyZ2V0LmFjdGl2ZSA9IGZhbHNlO1xuICAgICAgfVxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSB1cGRhdGVCZ1NjYWxlKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5iZ1RpbGUpIHJldHVybjtcbiAgICBjb25zdCB7IHdpZHRoLCBoZWlnaHQgfSA9IHRoaXMuc2NhbGU7XG4gICAgdGhpcy5iZ1RpbGUuc2V0U2l6ZSh3aWR0aCwgaGVpZ2h0KTtcbiAgICBjb25zdCB0ZXhIID0gMTAyNDtcbiAgICBjb25zdCBzY2FsZVkgPSBoZWlnaHQgLyB0ZXhIO1xuICAgIHRoaXMuYmdUaWxlLnNldFRpbGVTY2FsZShzY2FsZVksIHNjYWxlWSk7XG4gIH1cblxuICBwcml2YXRlIHVwZGF0ZUxheW91dCgpOiB2b2lkIHtcbiAgICB0aGlzLnVwZGF0ZUJnU2NhbGUoKTtcbiAgICBjb25zdCB7IHdpZHRoLCBoZWlnaHQgfSA9IHRoaXMuc2NhbGU7XG4gICAgZm9yIChjb25zdCBzcCBvZiB0aGlzLnNreVNwYXJrbGVzKSB7XG4gICAgICBzcC5zcHJpdGUuc2V0UG9zaXRpb24oc3AubnggKiB3aWR0aCwgc3AubnkgKiBoZWlnaHQpO1xuICAgIH1cbiAgICB0aGlzLnBsYXlUb3BZID0gTWF0aC5taW4oaGVpZ2h0ICogMC4zNCwgTWF0aC5tYXgoOTYsIHRoaXMudWkuZ2V0SHVkVG9wQ2xlYXJhbmNlKCkpKTtcbiAgICBpZiAodGhpcy5xdWVlbikge1xuICAgICAgdGhpcy5xdWVlbi54ID0gUGhhc2VyLk1hdGguQ2xhbXAodGhpcy5xdWVlbi54LCA0Miwgd2lkdGggLSA0Mik7XG4gICAgICB0aGlzLnF1ZWVuLnkgPSBQaGFzZXIuTWF0aC5DbGFtcCh0aGlzLnF1ZWVuLnksIHRoaXMucGxheVRvcFkgKyAyNCwgaGVpZ2h0IC0gNDApO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBzdGFydFJ1bigpOiB2b2lkIHtcbiAgICB0aGlzLmF1ZGlvLnVubG9ja0FuZFN0YXJ0QmdtKCk7XG4gICAgdGhpcy5hdWRpby5wbGF5U2Z4KCdjbGljaycsIHsgdm9sdW1lOiAwLjcgfSk7XG5cbiAgICAvLyBDbGVhciBleGlzdGluZyBlbnRpdGllc1xuICAgIHRoaXMuY2xlYXJQbGF5ZmllbGQoKTtcblxuICAgIC8vIFJlc2V0IHN0YXRlXG4gICAgdGhpcy5zY3JlZW4gPSAncGxheWluZyc7XG4gICAgdGhpcy5zY29yZSA9IDA7XG4gICAgdGhpcy5kYXlzRmlsbGVkID0gMDtcbiAgICB0aGlzLnRpbWVMZWZ0ID0gUlVOX0RVUkFUSU9OO1xuICAgIHRoaXMuYnVkZ2V0ID0gMTAwO1xuICAgIHRoaXMuY29tYm8gPSAwO1xuICAgIHRoaXMuY29tYm9UaW1lciA9IDA7XG4gICAgdGhpcy5oZWxpdW1UaW1lID0gMDtcbiAgICB0aGlzLnNoaWVsZFRpbWUgPSAwO1xuICAgIHRoaXMucXVlZW5IdXJ0VGltZXIgPSAwO1xuICAgIHRoaXMucXVlZW5JbnZ1bG5UaW1lciA9IDAuODtcbiAgICB0aGlzLmdhbWVPdmVyUmVhc29uID0gdW5kZWZpbmVkO1xuICAgIHRoaXMucmFuayA9ICcnO1xuXG4gICAgdGhpcy5zdGFyU3Bhd25UaW1lciA9IDAuMzU7XG4gICAgdGhpcy53YWxsU3Bhd25UaW1lciA9IDIuMDtcbiAgICB0aGlzLnZvcnRleFNwYXduVGltZXIgPSAyLjg7XG4gICAgdGhpcy5wb3dlclVwU3Bhd25UaW1lciA9IDQuNTtcblxuICAgIGNvbnN0IHsgd2lkdGgsIGhlaWdodCB9ID0gdGhpcy5zY2FsZTtcbiAgICB0aGlzLnF1ZWVuLnNldFBvc2l0aW9uKHdpZHRoICogMC4yMiwgTWF0aC5tYXgodGhpcy5wbGF5VG9wWSArIDYwLCBoZWlnaHQgKiAwLjU2KSk7XG4gICAgdGhpcy5xdWVlbi5jbGVhclRpbnQoKS5zZXRUaW50TW9kZShQaGFzZXIuVGludE1vZGVzLk1VTFRJUExZKTtcbiAgICB0aGlzLnF1ZWVuLnNldEFscGhhKDEpO1xuICAgIGlmICh0aGlzLnF1ZWVuSGFzQW5pbSkge1xuICAgICAgY29uc3QgW294LCBveV0gPSB0aGlzLmdldEFuaW1PcmlnaW4oJ3F1ZWVuX2ZseScpO1xuICAgICAgdGhpcy5xdWVlbi5zZXRPcmlnaW4ob3gsIG95KTtcbiAgICAgIHRoaXMucXVlZW4ucGxheSgncXVlZW5fZmx5JywgdHJ1ZSk7XG4gICAgfVxuXG4gICAgdGhpcy5zcGF3bkhlbHBlckJlZXMoMik7XG4gICAgdGhpcy5zeW5jVUkoKTtcbiAgICB0aGlzLnVwZGF0ZUxheW91dCgpO1xuXG4gICAgLy8gU3Bhd24gYSB3ZWxjb21pbmcgdHJpbyBvZiBEcmFmdCBTdGFycyByaWdodCBhd2F5IHNvIGFjdGlvbiBzdGFydHMgaW1tZWRpYXRlbHkhXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCAzOyBpKyspIHtcbiAgICAgIHRoaXMuc3Bhd25EcmFmdFN0YXIod2lkdGggKiAoMC42OCArIGkgKiAwLjEyKSwgUGhhc2VyLk1hdGguQmV0d2Vlbih0aGlzLnBsYXlUb3BZICsgNTAsIGhlaWdodCAtIDgwKSwgZmFsc2UpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgY2xlYXJQbGF5ZmllbGQoKTogdm9pZCB7XG4gICAgZm9yIChjb25zdCBoIG9mIHRoaXMuaGVscGVycykgaC5zcHJpdGUuZGVzdHJveSgpO1xuICAgIHRoaXMuaGVscGVycyA9IFtdO1xuXG4gICAgZm9yIChjb25zdCBzIG9mIHRoaXMuc3RhcnMpIHtcbiAgICAgIHMuc3ByaXRlLmRlc3Ryb3koKTtcbiAgICAgIHMuZ2xvdy5kZXN0cm95KCk7XG4gICAgfVxuICAgIHRoaXMuc3RhcnMgPSBbXTtcblxuICAgIGZvciAoY29uc3QgcCBvZiB0aGlzLnBvd2VyVXBzKSB7XG4gICAgICBwLnNwcml0ZS5kZXN0cm95KCk7XG4gICAgICBwLmhhbG8uZGVzdHJveSgpO1xuICAgICAgcC5sYWJlbC5kZXN0cm95KCk7XG4gICAgfVxuICAgIHRoaXMucG93ZXJVcHMgPSBbXTtcblxuICAgIGZvciAoY29uc3QgdyBvZiB0aGlzLndhbGxzKSB7XG4gICAgICB3LnNwcml0ZS5kZXN0cm95KCk7XG4gICAgICB3LmJhZGdlLmRlc3Ryb3koKTtcbiAgICB9XG4gICAgdGhpcy53YWxscyA9IFtdO1xuXG4gICAgZm9yIChjb25zdCB2IG9mIHRoaXMudm9ydGV4ZXMpIHtcbiAgICAgIHYuc3ByaXRlLmRlc3Ryb3koKTtcbiAgICAgIHYuYXVyYS5kZXN0cm95KCk7XG4gICAgfVxuICAgIHRoaXMudm9ydGV4ZXMgPSBbXTtcbiAgfVxuXG4gIHByaXZhdGUgc3Bhd25IZWxwZXJCZWVzKGNvdW50OiBudW1iZXIpOiB2b2lkIHtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGNvdW50OyBpKyspIHtcbiAgICAgIGlmICh0aGlzLmhlbHBlcnMubGVuZ3RoID49IE1BWF9IRUxQRVJTKSBicmVhaztcbiAgICAgIGNvbnN0IGlkeCA9IHRoaXMuaGVscGVycy5sZW5ndGg7XG4gICAgICBjb25zdCBoeCA9IHRoaXMucXVlZW4ueCAtIDQ0IC0gaWR4ICogMTg7XG4gICAgICBjb25zdCBoeSA9IHRoaXMucXVlZW4ueSArIChpZHggJSAyID09PSAwID8gLTI0IDogMjQpO1xuICAgICAgY29uc3Qgc3ByaXRlID0gdGhpcy5jcmVhdGVIZWxwZXJTcHJpdGUoaHgsIGh5KS5zZXREZXB0aCg5KTtcbiAgICAgIHRoaXMuaGVscGVycy5wdXNoKHtcbiAgICAgICAgc3ByaXRlLFxuICAgICAgICBvcmJpdEFuZ2xlOiBpZHggKiAxLjE1LFxuICAgICAgICBzbG90SW5kZXg6IGlkeCxcbiAgICAgICAgdGFyZ2V0U3RhcjogbnVsbCxcbiAgICAgIH0pO1xuICAgICAgdGhpcy5idXJzdFNwYXJrbGVzKGh4LCBoeSwgMHhmZmQxNjYsIDgpO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyB0cmlnZ2VyU3dhcm1TaGllbGQoKTogYm9vbGVhbiB7XG4gICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGxheWluZycgfHwgdGhpcy5oZWxwZXJzLmxlbmd0aCA8PSAwKSByZXR1cm4gZmFsc2U7XG5cbiAgICAvLyBTYWNyaWZpY2UgdGhlIGxhc3QgaGVscGVyIGJlZVxuICAgIGNvbnN0IHNhY3JpZmljZWQgPSB0aGlzLmhlbHBlcnMucG9wKCkhO1xuICAgIGNvbnN0IHN4ID0gdGhpcy5xdWVlbi54O1xuICAgIGNvbnN0IHN5ID0gdGhpcy5xdWVlbi55O1xuICAgIHNhY3JpZmljZWQuc3ByaXRlLmRlc3Ryb3koKTtcblxuICAgIHRoaXMuYXVkaW8ucGxheVNmeCgnc2hpZWxkJywgeyB2b2x1bWU6IDAuODUgfSk7XG4gICAgbmF2aWdhdG9yLnZpYnJhdGU/LigyNSk7XG5cbiAgICAvLyBFeHBhbmRpbmcgZ29sZGVuIGhvbmV5Y29tYiBzaG9ja3dhdmVcbiAgICBjb25zdCByaW5nID0gdGhpcy5hZGQuY2lyY2xlKHN4LCBzeSwgMjgsIDB4ZmZkMTY2LCAwLjI4KS5zZXREZXB0aCgxNSk7XG4gICAgcmluZy5zZXRTdHJva2VTdHlsZSg1LCAweGZmZjRjMiwgMSk7XG4gICAgdGhpcy50d2VlbnMuYWRkKHtcbiAgICAgIHRhcmdldHM6IHJpbmcsXG4gICAgICBzY2FsZTogMTIsXG4gICAgICBhbHBoYTogMCxcbiAgICAgIGR1cmF0aW9uOiA0MjAsXG4gICAgICBlYXNlOiAnQ3ViaWMuZWFzZU91dCcsXG4gICAgICBvbkNvbXBsZXRlOiAoKSA9PiByaW5nLmRlc3Ryb3koKSxcbiAgICB9KTtcblxuICAgIHRoaXMuYnVyc3RTcGFya2xlcyhzeCwgc3ksIDB4ZmZlMDdkLCAyMik7XG4gICAgdGhpcy5jYW1lcmFzLm1haW4uc2hha2UoMTQwLCAwLjAwNik7XG5cbiAgICAvLyBDbGVhciBhbGwgUnVuYXdheSBTdHVkaW8gdm9ydGV4ZXMgd2l0aGluIDM4MHB4XG4gICAgY29uc3QgY2xlYXJSYWRpdXMgPSAzODA7XG4gICAgbGV0IGNsZWFyZWQgPSAwO1xuICAgIGZvciAobGV0IGkgPSB0aGlzLnZvcnRleGVzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCB2ID0gdGhpcy52b3J0ZXhlc1tpXTtcbiAgICAgIGNvbnN0IGRpc3QgPSBQaGFzZXIuTWF0aC5EaXN0YW5jZS5CZXR3ZWVuKHN4LCBzeSwgdi5zcHJpdGUueCwgdi5zcHJpdGUueSk7XG4gICAgICBpZiAoZGlzdCA8PSBjbGVhclJhZGl1cykge1xuICAgICAgICB0aGlzLmJ1cnN0U3BhcmtsZXModi5zcHJpdGUueCwgdi5zcHJpdGUueSwgMHhjNzdkZmYsIDE2KTtcbiAgICAgICAgdGhpcy5zcGF3bkZsb2F0aW5nVGV4dCh2LnNwcml0ZS54LCB2LnNwcml0ZS55IC0gMTYsICdWT1JURVggQ0xFQVJFRCEgKzE1MCcsICcjN2VmMmQ0Jyk7XG4gICAgICAgIHYuc3ByaXRlLmRlc3Ryb3koKTtcbiAgICAgICAgdi5hdXJhLmRlc3Ryb3koKTtcbiAgICAgICAgdGhpcy52b3J0ZXhlcy5zcGxpY2UoaSwgMSk7XG4gICAgICAgIGNsZWFyZWQrKztcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoY2xlYXJlZCA+IDApIHtcbiAgICAgIGNvbnN0IG11bHQgPSB0aGlzLmhlbGl1bVRpbWUgPiAwID8gMiA6IDE7XG4gICAgICB0aGlzLnNjb3JlICs9IGNsZWFyZWQgKiAxNTAgKiBtdWx0O1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLnNwYXduRmxvYXRpbmdUZXh0KHN4LCBzeSAtIDM4LCAnU1dBUk0gU0hJRUxEIScsICcjZmZmMWE4Jyk7XG4gICAgfVxuXG4gICAgLy8gR3JhbnQgYnJpZWYgcHJvdGVjdGl2ZSBpbnZ1bG5lcmFiaWxpdHlcbiAgICB0aGlzLnF1ZWVuSW52dWxuVGltZXIgPSBNYXRoLm1heCh0aGlzLnF1ZWVuSW52dWxuVGltZXIsIDEuMCk7XG4gICAgdGhpcy5zeW5jVUkoKTtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRTbmFwc2hvdCgpOiBHYW1lU25hcHNob3Qge1xuICAgIHJldHVybiB7XG4gICAgICBzY3JlZW46IHRoaXMuc2NyZWVuLFxuICAgICAgc2NvcmU6IE1hdGguZmxvb3IodGhpcy5zY29yZSksXG4gICAgICBoaWdoU2NvcmU6IE1hdGgubWF4KGdldFJlY29yZHMoKS5oaWdoU2NvcmUsIE1hdGguZmxvb3IodGhpcy5zY29yZSkpLFxuICAgICAgZGF5c0ZpbGxlZDogdGhpcy5kYXlzRmlsbGVkLFxuICAgICAgdG90YWxEYXlzOiBUT1RBTF9EQVlTLFxuICAgICAgdGltZUxlZnQ6IE1hdGgucm91bmQodGhpcy50aW1lTGVmdCAqIDEwKSAvIDEwLFxuICAgICAgYnVkZ2V0OiBNYXRoLnJvdW5kKHRoaXMuYnVkZ2V0KSxcbiAgICAgIGNvbWJvOiB0aGlzLmNvbWJvLFxuICAgICAgc3dhcm1Db3VudDogdGhpcy5oZWxwZXJzLmxlbmd0aCxcbiAgICAgIGhlbGl1bVRpbWU6IE1hdGgucm91bmQodGhpcy5oZWxpdW1UaW1lICogMTApIC8gMTAsXG4gICAgICBzaGllbGRUaW1lOiBNYXRoLnJvdW5kKHRoaXMuc2hpZWxkVGltZSAqIDEwKSAvIDEwLFxuICAgICAgbGl2ZXM6IE1hdGgubWF4KDAsIE1hdGguY2VpbCh0aGlzLmJ1ZGdldCAvIDI1KSksXG4gICAgICBwbGF5ZXI6IHtcbiAgICAgICAgeDogTWF0aC5yb3VuZCh0aGlzLnF1ZWVuPy54ID8/IDApLFxuICAgICAgICB5OiBNYXRoLnJvdW5kKHRoaXMucXVlZW4/LnkgPz8gMCksXG4gICAgICB9LFxuICAgICAgZ2FtZU92ZXJSZWFzb246IHRoaXMuZ2FtZU92ZXJSZWFzb24sXG4gICAgICByYW5rOiB0aGlzLnJhbmssXG4gICAgfTtcbiAgfVxuXG4gIHVwZGF0ZShfdGltZTogbnVtYmVyLCBkZWx0YU1zOiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBkdCA9IE1hdGgubWluKDAuMDUsIGRlbHRhTXMgLyAxMDAwKTtcbiAgICB0aGlzLmVsYXBzZWQgKz0gZHQ7XG5cbiAgICAvLyBTY3JvbGwgY296eSB3aW50ZXIgbmlnaHQgc2t5XG4gICAgY29uc3Qgc3BlZWRGYWN0b3IgPSB0aGlzLnNjcmVlbiA9PT0gJ3BsYXlpbmcnID8gKHRoaXMuaGVsaXVtVGltZSA+IDAgPyAxLjU1IDogMS4wKSA6IDAuNDU7XG4gICAgdGhpcy5iZ1RpbGUudGlsZVBvc2l0aW9uWCArPSB0aGlzLnNjcm9sbFNwZWVkICogc3BlZWRGYWN0b3IgKiBkdDtcblxuICAgIC8vIFVwZGF0ZSB0d2lua2xpbmcgdXBwZXIgc2t5IHNwYXJrbGVzICYgZ2VudGxlIHNub3dmYWxsXG4gICAgdGhpcy51cGRhdGVTa3lTcGFya2xlcyhkdCwgc3BlZWRGYWN0b3IpO1xuICAgIHRoaXMudXBkYXRlU25vdyhkdCk7XG5cbiAgICBpZiAodGhpcy5zY3JlZW4gPT09ICd0aXRsZScpIHtcbiAgICAgIC8vIExpdmVseSBpZGxlIGZsaWdodCBwcmV2aWV3IG9uIHRpdGxlIHNjcmVlblxuICAgICAgY29uc3QgeyB3aWR0aCwgaGVpZ2h0IH0gPSB0aGlzLnNjYWxlO1xuICAgICAgY29uc3QgZGVtb1ggPSB3aWR0aCAqIDAuMjIgKyBNYXRoLnNpbih0aGlzLmVsYXBzZWQgKiAxLjEpICogMzI7XG4gICAgICBjb25zdCBkZW1vWSA9IGhlaWdodCAqIDAuNTYgKyBNYXRoLnNpbih0aGlzLmVsYXBzZWQgKiAyLjMpICogMjY7XG4gICAgICB0aGlzLnF1ZWVuLnNldFBvc2l0aW9uKGRlbW9YLCBkZW1vWSk7XG4gICAgICB0aGlzLnF1ZWVuLnNldFJvdGF0aW9uKE1hdGguY29zKHRoaXMuZWxhcHNlZCAqIDIuMykgKiAwLjA4KTtcbiAgICAgIHRoaXMudXBkYXRlSGVscGVycyhkdCwgZmFsc2UpO1xuICAgICAgdGhpcy5kcmF3UXVlZW5BdXJhKCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuc2NyZWVuID09PSAndmljdG9yeScpIHtcbiAgICAgIC8vIENlbGVicmF0b3J5IFF1ZWVuIEJlZSBsb29wICsgY29udGludW91cyBmaXJld29ya3MhXG4gICAgICBjb25zdCB7IHdpZHRoLCBoZWlnaHQgfSA9IHRoaXMuc2NhbGU7XG4gICAgICBjb25zdCBjeCA9IHdpZHRoICogMC41ICsgTWF0aC5jb3ModGhpcy5lbGFwc2VkICogMS41KSAqIE1hdGgubWluKDIwMCwgd2lkdGggKiAwLjI0KTtcbiAgICAgIGNvbnN0IGN5ID0gaGVpZ2h0ICogMC41MiArIE1hdGguc2luKHRoaXMuZWxhcHNlZCAqIDMuMCkgKiA0ODtcbiAgICAgIHRoaXMucXVlZW4uc2V0UG9zaXRpb24oY3gsIGN5KTtcbiAgICAgIHRoaXMucXVlZW4uc2V0Um90YXRpb24oTWF0aC5jb3ModGhpcy5lbGFwc2VkICogMy4wKSAqIDAuMTQpO1xuICAgICAgdGhpcy51cGRhdGVIZWxwZXJzKGR0LCBmYWxzZSk7XG4gICAgICB0aGlzLmRyYXdRdWVlbkF1cmEoKTtcblxuICAgICAgdGhpcy5maXJld29ya1RpbWVyIC09IGR0O1xuICAgICAgaWYgKHRoaXMuZmlyZXdvcmtUaW1lciA8PSAwKSB7XG4gICAgICAgIHRoaXMuZmlyZXdvcmtUaW1lciA9IFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigwLjM1LCAwLjc1KTtcbiAgICAgICAgdGhpcy5sYXVuY2hGaXJld29yaygpO1xuICAgICAgfVxuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICh0aGlzLnNjcmVlbiA9PT0gJ2dhbWVvdmVyJykge1xuICAgICAgdGhpcy51cGRhdGVIZWxwZXJzKGR0LCBmYWxzZSk7XG4gICAgICB0aGlzLmRyYXdRdWVlbkF1cmEoKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyA9PT0gUExBWUlORyBTVEFURSA9PT1cbiAgICB0aGlzLnRpbWVMZWZ0ID0gTWF0aC5tYXgoMCwgdGhpcy50aW1lTGVmdCAtIGR0KTtcbiAgICBpZiAodGhpcy5jb21ib1RpbWVyID4gMCkge1xuICAgICAgdGhpcy5jb21ib1RpbWVyIC09IGR0O1xuICAgICAgaWYgKHRoaXMuY29tYm9UaW1lciA8PSAwKSB0aGlzLmNvbWJvID0gMDtcbiAgICB9XG4gICAgaWYgKHRoaXMuaGVsaXVtVGltZSA+IDApIHRoaXMuaGVsaXVtVGltZSA9IE1hdGgubWF4KDAsIHRoaXMuaGVsaXVtVGltZSAtIGR0KTtcbiAgICBpZiAodGhpcy5zaGllbGRUaW1lID4gMCkgdGhpcy5zaGllbGRUaW1lID0gTWF0aC5tYXgoMCwgdGhpcy5zaGllbGRUaW1lIC0gZHQpO1xuICAgIGlmICh0aGlzLnF1ZWVuSHVydFRpbWVyID4gMCkgdGhpcy5xdWVlbkh1cnRUaW1lciA9IE1hdGgubWF4KDAsIHRoaXMucXVlZW5IdXJ0VGltZXIgLSBkdCk7XG4gICAgaWYgKHRoaXMucXVlZW5JbnZ1bG5UaW1lciA+IDApIHRoaXMucXVlZW5JbnZ1bG5UaW1lciA9IE1hdGgubWF4KDAsIHRoaXMucXVlZW5JbnZ1bG5UaW1lciAtIGR0KTtcbiAgICBpZiAodGhpcy52b3J0ZXhTZnhDb29sZG93biA+IDApIHRoaXMudm9ydGV4U2Z4Q29vbGRvd24gLT0gZHQ7XG5cbiAgICB0aGlzLnVwZGF0ZVF1ZWVuTW92ZW1lbnQoZHQpO1xuICAgIHRoaXMudXBkYXRlSGVscGVycyhkdCwgdHJ1ZSk7XG4gICAgdGhpcy5kcmF3UXVlZW5BdXJhKCk7XG5cbiAgICB0aGlzLnVwZGF0ZVNwYXduZXJzKGR0KTtcbiAgICB0aGlzLnVwZGF0ZVN0YXJzKGR0KTtcbiAgICB0aGlzLnVwZGF0ZVBvd2VyVXBzKGR0KTtcbiAgICB0aGlzLnVwZGF0ZVdhbGxzKGR0KTtcbiAgICB0aGlzLnVwZGF0ZVZvcnRleGVzKGR0KTtcblxuICAgIC8vIENoZWNrIGVuZCBjb25kaXRpb25zXG4gICAgaWYgKHRoaXMuYnVkZ2V0IDw9IDApIHtcbiAgICAgIHRoaXMuZmluaXNoUnVuKGZhbHNlLCAnYnVkZ2V0Jyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGlmICh0aGlzLnRpbWVMZWZ0IDw9IDAgJiYgdGhpcy5kYXlzRmlsbGVkIDwgVE9UQUxfREFZUykge1xuICAgICAgdGhpcy5maW5pc2hSdW4oZmFsc2UsICd0aW1lJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5zeW5jVUkoKTtcbiAgfVxuXG4gIHByaXZhdGUgdXBkYXRlU2t5U3BhcmtsZXMoZHQ6IG51bWJlciwgc3BlZWRGYWN0b3I6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IHsgd2lkdGgsIGhlaWdodCB9ID0gdGhpcy5zY2FsZTtcbiAgICBjb25zdCBpbnZXID0gd2lkdGggPiAwID8gMSAvIHdpZHRoIDogMDtcbiAgICBjb25zdCBiYXNlRHJpZnQgPSB0aGlzLnNjcm9sbFNwZWVkICogc3BlZWRGYWN0b3IgKiBkdDtcblxuICAgIGZvciAoY29uc3Qgc3Agb2YgdGhpcy5za3lTcGFya2xlcykge1xuICAgICAgc3AubnggLT0gYmFzZURyaWZ0ICogc3AucGFyYWxsYXggKiBpbnZXO1xuICAgICAgaWYgKHNwLm54IDwgLTAuMDIpIHtcbiAgICAgICAgc3AubnggKz0gMS4wNDtcbiAgICAgIH1cblxuICAgICAgY29uc3QgcmF3V2F2ZSA9IDAuNSArIDAuNSAqIE1hdGguc2luKHRoaXMuZWxhcHNlZCAqIHNwLnR3aW5rbGVTcGVlZCArIHNwLnR3aW5rbGVQaGFzZSk7XG4gICAgICBjb25zdCB0d2lua2xlID0gTWF0aC5wb3cocmF3V2F2ZSwgc3Auc2hhcnBuZXNzKTtcbiAgICAgIGNvbnN0IGFscGhhID0gc3AubWluQWxwaGEgKyAoc3AubWF4QWxwaGEgLSBzcC5taW5BbHBoYSkgKiB0d2lua2xlO1xuICAgICAgY29uc3Qgc2NhbGUgPSBzcC5iYXNlU2NhbGUgKiAoMC42OCArIDAuNTIgKiB0d2lua2xlKTtcbiAgICAgIGNvbnN0IHlPZmZzZXQgPSBzcC5mbG9hdEFtcCA+IDAgPyBNYXRoLnNpbih0aGlzLmVsYXBzZWQgKiBzcC5mbG9hdFNwZWVkICsgc3AudHdpbmtsZVBoYXNlKSAqIHNwLmZsb2F0QW1wIDogMDtcblxuICAgICAgc3Auc3ByaXRlLnNldFBvc2l0aW9uKHNwLm54ICogd2lkdGgsIHNwLm55ICogaGVpZ2h0ICsgeU9mZnNldCk7XG4gICAgICBzcC5zcHJpdGUuc2V0QWxwaGEoYWxwaGEpO1xuICAgICAgc3Auc3ByaXRlLnNldFNjYWxlKHNjYWxlKTtcbiAgICAgIGlmIChzcC5yb3RTcGVlZCAhPT0gMCkge1xuICAgICAgICBzcC5zcHJpdGUucm90YXRpb24gKz0gc3Aucm90U3BlZWQgKiBkdDtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHVwZGF0ZVNub3coZHQ6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IHsgd2lkdGgsIGhlaWdodCB9ID0gdGhpcy5zY2FsZTtcbiAgICBmb3IgKGNvbnN0IHMgb2YgdGhpcy5zbm93Rmxha2VzKSB7XG4gICAgICBzLnNwcml0ZS54ICs9IChzLnZ4ICsgTWF0aC5zaW4odGhpcy5lbGFwc2VkICogMS40ICsgcy5zd2F5UGhhc2UpICogMTQpICogZHQ7XG4gICAgICBzLnNwcml0ZS55ICs9IHMudnkgKiBkdDtcbiAgICAgIGlmIChzLnNwcml0ZS55ID4gaGVpZ2h0ICsgMTYpIHtcbiAgICAgICAgcy5zcHJpdGUueSA9IC0xMjtcbiAgICAgICAgcy5zcHJpdGUueCA9IFBoYXNlci5NYXRoLkJldHdlZW4oMCwgd2lkdGgpO1xuICAgICAgfVxuICAgICAgaWYgKHMuc3ByaXRlLnggPCAtMTYpIHtcbiAgICAgICAgcy5zcHJpdGUueCA9IHdpZHRoICsgMTI7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSB1cGRhdGVRdWVlbk1vdmVtZW50KGR0OiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCB7IHdpZHRoLCBoZWlnaHQgfSA9IHRoaXMuc2NhbGU7XG4gICAgY29uc3QgYmFzZVNwZWVkID0gdGhpcy5oZWxpdW1UaW1lID4gMCA/IDUyMCA6IDM2NTtcbiAgICBsZXQgaXggPSAwO1xuICAgIGxldCBpeSA9IDA7XG5cbiAgICAvLyBLZXlib2FyZCBpbnB1dFxuICAgIGlmICh0aGlzLmN1cnNvcnMgJiYgdGhpcy5rZXlzKSB7XG4gICAgICBpZiAodGhpcy5jdXJzb3JzLmxlZnQuaXNEb3duIHx8IHRoaXMua2V5cy5BLmlzRG93bikgaXggLT0gMTtcbiAgICAgIGlmICh0aGlzLmN1cnNvcnMucmlnaHQuaXNEb3duIHx8IHRoaXMua2V5cy5ELmlzRG93bikgaXggKz0gMTtcbiAgICAgIGlmICh0aGlzLmN1cnNvcnMudXAuaXNEb3duIHx8IHRoaXMua2V5cy5XLmlzRG93bikgaXkgLT0gMTtcbiAgICAgIGlmICh0aGlzLmN1cnNvcnMuZG93bi5pc0Rvd24gfHwgdGhpcy5rZXlzLlMuaXNEb3duKSBpeSArPSAxO1xuICAgIH1cblxuICAgIC8vIEhhcmR3YXJlIEdhbWVwYWQgaW5wdXRcbiAgICBjb25zdCBwYWRzID0gbmF2aWdhdG9yLmdldEdhbWVwYWRzID8gbmF2aWdhdG9yLmdldEdhbWVwYWRzKCkgOiBbXTtcbiAgICBjb25zdCBwYWQgPSBwYWRzPy5bMF07XG4gICAgaWYgKHBhZCkge1xuICAgICAgY29uc3QgYXggPSBNYXRoLmFicyhwYWQuYXhlc1swXSB8fCAwKSA+IDAuMiA/IHBhZC5heGVzWzBdIDogMDtcbiAgICAgIGNvbnN0IGF5ID0gTWF0aC5hYnMocGFkLmF4ZXNbMV0gfHwgMCkgPiAwLjIgPyBwYWQuYXhlc1sxXSA6IDA7XG4gICAgICBpZiAoYXggIT09IDAgfHwgYXkgIT09IDApIHtcbiAgICAgICAgaXggPSBheDtcbiAgICAgICAgaXkgPSBheTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHNoaWVsZEJ0biA9IEJvb2xlYW4ocGFkLmJ1dHRvbnNbMF0/LnByZXNzZWQgfHwgcGFkLmJ1dHRvbnNbMV0/LnByZXNzZWQgfHwgcGFkLmJ1dHRvbnNbNV0/LnByZXNzZWQpO1xuICAgICAgaWYgKHNoaWVsZEJ0biAmJiAhdGhpcy5nYW1lcGFkU2hpZWxkV2FzRG93bikge1xuICAgICAgICB0aGlzLnRyaWdnZXJTd2FybVNoaWVsZCgpO1xuICAgICAgfVxuICAgICAgdGhpcy5nYW1lcGFkU2hpZWxkV2FzRG93biA9IHNoaWVsZEJ0bjtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5xdWVlbkh1cnRUaW1lciA+IDApIHtcbiAgICAgIC8vIEJyaWVmIGtub2NrYmFjayByZWNvdmVyeVxuICAgICAgdGhpcy5xdWVlbi54ICs9IHRoaXMucXVlZW5WZWwueCAqIGR0O1xuICAgICAgdGhpcy5xdWVlbi55ICs9IHRoaXMucXVlZW5WZWwueSAqIGR0O1xuICAgICAgdGhpcy5xdWVlblZlbC54ICo9IE1hdGgucG93KDAuMDgsIGR0KTtcbiAgICAgIHRoaXMucXVlZW5WZWwueSAqPSBNYXRoLnBvdygwLjA4LCBkdCk7XG4gICAgfSBlbHNlIGlmIChpeCAhPT0gMCB8fCBpeSAhPT0gMCkge1xuICAgICAgLy8gS2V5Ym9hcmQgLyBHYW1lcGFkIG92ZXJyaWRlcyBwb2ludGVyIGZvbGxvd1xuICAgICAgdGhpcy5wb2ludGVyVGFyZ2V0LmFjdGl2ZSA9IGZhbHNlO1xuICAgICAgY29uc3QgbGVuID0gTWF0aC5oeXBvdChpeCwgaXkpIHx8IDE7XG4gICAgICBjb25zdCB0eCA9IChpeCAvIGxlbikgKiBiYXNlU3BlZWQ7XG4gICAgICBjb25zdCB0eSA9IChpeSAvIGxlbikgKiBiYXNlU3BlZWQ7XG4gICAgICBjb25zdCBibGVuZCA9IDEgLSBNYXRoLmV4cCgtMTQgKiBkdCk7XG4gICAgICB0aGlzLnF1ZWVuVmVsLnggPSBQaGFzZXIuTWF0aC5MaW5lYXIodGhpcy5xdWVlblZlbC54LCB0eCwgYmxlbmQpO1xuICAgICAgdGhpcy5xdWVlblZlbC55ID0gUGhhc2VyLk1hdGguTGluZWFyKHRoaXMucXVlZW5WZWwueSwgdHksIGJsZW5kKTtcbiAgICAgIHRoaXMucXVlZW4ueCArPSB0aGlzLnF1ZWVuVmVsLnggKiBkdDtcbiAgICAgIHRoaXMucXVlZW4ueSArPSB0aGlzLnF1ZWVuVmVsLnkgKiBkdDtcbiAgICB9IGVsc2UgaWYgKHRoaXMucG9pbnRlclRhcmdldC5hY3RpdmUpIHtcbiAgICAgIC8vIFNtb290aCBtb3VzZS90b3VjaCBmb2xsb3dcbiAgICAgIGNvbnN0IGR4ID0gdGhpcy5wb2ludGVyVGFyZ2V0LnggLSB0aGlzLnF1ZWVuLng7XG4gICAgICBjb25zdCBkeSA9IHRoaXMucG9pbnRlclRhcmdldC55IC0gdGhpcy5xdWVlbi55O1xuICAgICAgY29uc3QgZGlzdCA9IE1hdGguaHlwb3QoZHgsIGR5KTtcbiAgICAgIGlmIChkaXN0ID4gNCkge1xuICAgICAgICBjb25zdCBtb3ZlU3BlZWQgPSBNYXRoLm1pbihiYXNlU3BlZWQgKiAxLjE4LCBkaXN0ICogNy41KTtcbiAgICAgICAgdGhpcy5xdWVlblZlbC54ID0gKGR4IC8gZGlzdCkgKiBtb3ZlU3BlZWQ7XG4gICAgICAgIHRoaXMucXVlZW5WZWwueSA9IChkeSAvIGRpc3QpICogbW92ZVNwZWVkO1xuICAgICAgICB0aGlzLnF1ZWVuLnggKz0gdGhpcy5xdWVlblZlbC54ICogZHQ7XG4gICAgICAgIHRoaXMucXVlZW4ueSArPSB0aGlzLnF1ZWVuVmVsLnkgKiBkdDtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMucXVlZW5WZWwueCAqPSAwLjg7XG4gICAgICAgIHRoaXMucXVlZW5WZWwueSAqPSAwLjg7XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIEdlbnRsZSBob3ZlciBkYW1waW5nXG4gICAgICBjb25zdCBkYW1wID0gTWF0aC5leHAoLTggKiBkdCk7XG4gICAgICB0aGlzLnF1ZWVuVmVsLnggKj0gZGFtcDtcbiAgICAgIHRoaXMucXVlZW5WZWwueSAqPSBkYW1wO1xuICAgICAgdGhpcy5xdWVlbi54ICs9IHRoaXMucXVlZW5WZWwueCAqIGR0O1xuICAgICAgdGhpcy5xdWVlbi55ICs9ICh0aGlzLnF1ZWVuVmVsLnkgKyBNYXRoLnNpbih0aGlzLmVsYXBzZWQgKiA0LjUpICogMTgpICogZHQ7XG4gICAgfVxuXG4gICAgLy8gQ2xhbXAgdG8gcGxheWZpZWxkIGJvdW5kcyAoYmVsb3cgQWR2ZW50IENhbGVuZGFyIEhVRClcbiAgICB0aGlzLnF1ZWVuLnggPSBQaGFzZXIuTWF0aC5DbGFtcCh0aGlzLnF1ZWVuLngsIDQyLCB3aWR0aCAtIDQyKTtcbiAgICB0aGlzLnF1ZWVuLnkgPSBQaGFzZXIuTWF0aC5DbGFtcCh0aGlzLnF1ZWVuLnksIHRoaXMucGxheVRvcFkgKyAyNiwgaGVpZ2h0IC0gMzgpO1xuXG4gICAgLy8gU3VidGxlIHBpdGNoIHRpbHQgYmFzZWQgb24gdmVydGljYWwgc3BlZWRcbiAgICBjb25zdCB0YXJnZXRSb3QgPSBQaGFzZXIuTWF0aC5DbGFtcCh0aGlzLnF1ZWVuVmVsLnkgLyA5MDAsIC0wLjI0LCAwLjI0KTtcbiAgICB0aGlzLnF1ZWVuLnJvdGF0aW9uID0gUGhhc2VyLk1hdGguTGluZWFyKHRoaXMucXVlZW4ucm90YXRpb24sIHRhcmdldFJvdCwgMSAtIE1hdGguZXhwKC0xMiAqIGR0KSk7XG5cbiAgICAvLyBJbnZ1bG5lcmFiaWxpdHkgYmxpbmsgZmVlZGJhY2tcbiAgICBpZiAodGhpcy5xdWVlbkludnVsblRpbWVyID4gMCAmJiB0aGlzLnNoaWVsZFRpbWUgPD0gMCkge1xuICAgICAgdGhpcy5xdWVlbi5zZXRBbHBoYShNYXRoLnNpbih0aGlzLmVsYXBzZWQgKiAzMikgPiAwID8gMSA6IDAuNTUpO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLnF1ZWVuLnNldEFscGhhKDEpO1xuICAgIH1cblxuICAgIC8vIEhlbGl1bSBzcGVlZCB0cmFpbCBzcGFya2xlc1xuICAgIGlmICh0aGlzLmhlbGl1bVRpbWUgPiAwICYmIE1hdGgucmFuZG9tKCkgPCAwLjQ1KSB7XG4gICAgICB0aGlzLmJ1cnN0U3BhcmtsZXModGhpcy5xdWVlbi54IC0gMjQsIHRoaXMucXVlZW4ueSArIFBoYXNlci5NYXRoLkJldHdlZW4oLTEwLCAxMCksIDB4N2VmMmQ0LCAxKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGdldFF1ZWVuQ2VudGVyWSgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLnF1ZWVuSGFzQW5pbSA/IHRoaXMucXVlZW4ueSAtIDM2IDogdGhpcy5xdWVlbi55O1xuICB9XG5cbiAgcHJpdmF0ZSBkcmF3UXVlZW5BdXJhKCk6IHZvaWQge1xuICAgIHRoaXMucXVlZW5BdXJhLmNsZWFyKCk7XG4gICAgaWYgKCF0aGlzLnF1ZWVuKSByZXR1cm47XG4gICAgY29uc3QgeCA9IHRoaXMucXVlZW4ueDtcbiAgICBjb25zdCB5ID0gdGhpcy5nZXRRdWVlbkNlbnRlclkoKTtcblxuICAgIGlmICh0aGlzLnNoaWVsZFRpbWUgPiAwKSB7XG4gICAgICBjb25zdCBwdWxzZSA9IDQ2ICsgTWF0aC5zaW4odGhpcy5lbGFwc2VkICogMTApICogNDtcbiAgICAgIHRoaXMucXVlZW5BdXJhLmZpbGxTdHlsZSgweGZmZDE2NiwgMC4yMik7XG4gICAgICB0aGlzLnF1ZWVuQXVyYS5maWxsQ2lyY2xlKHgsIHksIHB1bHNlKTtcbiAgICAgIHRoaXMucXVlZW5BdXJhLmxpbmVTdHlsZSgzLCAweGZmZjFhOCwgMC45KTtcbiAgICAgIHRoaXMucXVlZW5BdXJhLnN0cm9rZUNpcmNsZSh4LCB5LCBwdWxzZSk7XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuaGVsaXVtVGltZSA+IDApIHtcbiAgICAgIGNvbnN0IHB1bHNlID0gMzggKyBNYXRoLmNvcyh0aGlzLmVsYXBzZWQgKiAxMikgKiAzO1xuICAgICAgdGhpcy5xdWVlbkF1cmEubGluZVN0eWxlKDIuNSwgMHg3ZWYyZDQsIDAuODUpO1xuICAgICAgdGhpcy5xdWVlbkF1cmEuc3Ryb2tlQ2lyY2xlKHgsIHksIHB1bHNlKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHVwZGF0ZUhlbHBlcnMoZHQ6IG51bWJlciwgY2FuQXV0b0NvbGxlY3Q6IGJvb2xlYW4pOiB2b2lkIHtcbiAgICBjb25zdCBzZWVrUmFkaXVzID0gMTk1O1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5oZWxwZXJzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBoID0gdGhpcy5oZWxwZXJzW2ldO1xuICAgICAgaC5vcmJpdEFuZ2xlICs9IGR0ICogMy4yO1xuXG4gICAgICAvLyBEZWZhdWx0IHRyYWlsaW5nIHN3YXJtIHNsb3QgYmVoaW5kIFF1ZWVuIEJlZVxuICAgICAgY29uc3Qgcm93ID0gTWF0aC5mbG9vcihpIC8gMik7XG4gICAgICBjb25zdCBzaWRlID0gaSAlIDIgPT09IDAgPyAtMSA6IDE7XG4gICAgICBsZXQgdGFyZ2V0WCA9IHRoaXMucXVlZW4ueCAtIDUyIC0gcm93ICogMzQgKyBNYXRoLmNvcyhoLm9yYml0QW5nbGUpICogMTA7XG4gICAgICBsZXQgdGFyZ2V0WSA9IHRoaXMucXVlZW4ueSArIHNpZGUgKiAoMjggKyByb3cgKiAxMikgKyBNYXRoLnNpbihoLm9yYml0QW5nbGUgKiAxLjMpICogMTQ7XG5cbiAgICAgIGlmIChjYW5BdXRvQ29sbGVjdCkge1xuICAgICAgICAvLyBWYWxpZGF0ZSBleGlzdGluZyB0YXJnZXRcbiAgICAgICAgaWYgKGgudGFyZ2V0U3RhciAmJiAoaC50YXJnZXRTdGFyLmNvbGxlY3RlZCB8fCAhaC50YXJnZXRTdGFyLnNwcml0ZS5hY3RpdmUpKSB7XG4gICAgICAgICAgaC50YXJnZXRTdGFyID0gbnVsbDtcbiAgICAgICAgfVxuICAgICAgICAvLyBTZWVrIG5lYXJlc3QgdW5jbGFpbWVkIHN0YXIgd2l0aGluIHJhbmdlXG4gICAgICAgIGlmICghaC50YXJnZXRTdGFyKSB7XG4gICAgICAgICAgbGV0IGJlc3REaXN0ID0gc2Vla1JhZGl1cztcbiAgICAgICAgICBsZXQgYmVzdDogU3Rhckl0ZW0gfCBudWxsID0gbnVsbDtcbiAgICAgICAgICBmb3IgKGNvbnN0IHN0IG9mIHRoaXMuc3RhcnMpIHtcbiAgICAgICAgICAgIGlmIChzdC5jb2xsZWN0ZWQpIGNvbnRpbnVlO1xuICAgICAgICAgICAgY29uc3QgZCA9IFBoYXNlci5NYXRoLkRpc3RhbmNlLkJldHdlZW4odGhpcy5xdWVlbi54LCB0aGlzLnF1ZWVuLnksIHN0LnNwcml0ZS54LCBzdC5zcHJpdGUueSk7XG4gICAgICAgICAgICBpZiAoZCA8IGJlc3REaXN0KSB7XG4gICAgICAgICAgICAgIGJlc3REaXN0ID0gZDtcbiAgICAgICAgICAgICAgYmVzdCA9IHN0O1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgICBoLnRhcmdldFN0YXIgPSBiZXN0O1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKGgudGFyZ2V0U3Rhcikge1xuICAgICAgICAgIHRhcmdldFggPSBoLnRhcmdldFN0YXIuc3ByaXRlLng7XG4gICAgICAgICAgdGFyZ2V0WSA9IGgudGFyZ2V0U3Rhci5zcHJpdGUueTtcbiAgICAgICAgICBjb25zdCBkaXN0VG9TdGFyID0gUGhhc2VyLk1hdGguRGlzdGFuY2UuQmV0d2VlbihoLnNwcml0ZS54LCBoLnNwcml0ZS55LCB0YXJnZXRYLCB0YXJnZXRZKTtcbiAgICAgICAgICBpZiAoZGlzdFRvU3RhciA8IDMwKSB7XG4gICAgICAgICAgICB0aGlzLmNvbGxlY3RTdGFyKGgudGFyZ2V0U3RhciwgdHJ1ZSk7XG4gICAgICAgICAgICBoLnRhcmdldFN0YXIgPSBudWxsO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBjb25zdCBzcGVlZCA9IGgudGFyZ2V0U3RhciA/IDkuNSA6IDUuODtcbiAgICAgIGNvbnN0IGJsZW5kID0gMSAtIE1hdGguZXhwKC1zcGVlZCAqIGR0KTtcbiAgICAgIGguc3ByaXRlLnggPSBQaGFzZXIuTWF0aC5MaW5lYXIoaC5zcHJpdGUueCwgdGFyZ2V0WCwgYmxlbmQpO1xuICAgICAgaC5zcHJpdGUueSA9IFBoYXNlci5NYXRoLkxpbmVhcihoLnNwcml0ZS55LCB0YXJnZXRZLCBibGVuZCk7XG4gICAgICBoLnNwcml0ZS55ID0gUGhhc2VyLk1hdGguQ2xhbXAoaC5zcHJpdGUueSwgdGhpcy5wbGF5VG9wWSArIDE0LCB0aGlzLnNjYWxlLmhlaWdodCAtIDIwKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHVwZGF0ZVNwYXduZXJzKGR0OiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCB7IHdpZHRoLCBoZWlnaHQgfSA9IHRoaXMuc2NhbGU7XG4gICAgY29uc3QgbWluWSA9IHRoaXMucGxheVRvcFkgKyA0MjtcbiAgICBjb25zdCBtYXhZID0gTWF0aC5tYXgobWluWSArIDYwLCBoZWlnaHQgLSA1Nik7XG4gICAgY29uc3QgZGlmZmljdWx0eSA9IDEgKyAodGhpcy5kYXlzRmlsbGVkIC8gVE9UQUxfREFZUykgKiAwLjU1O1xuXG4gICAgLy8gRHJhZnQgU3RhcnNcbiAgICB0aGlzLnN0YXJTcGF3blRpbWVyIC09IGR0O1xuICAgIGlmICh0aGlzLnN0YXJTcGF3blRpbWVyIDw9IDApIHtcbiAgICAgIHRoaXMuc3RhclNwYXduVGltZXIgPSBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC43NSwgMS4yNSkgLyAoMC44NSArIGRpZmZpY3VsdHkgKiAwLjE1KTtcbiAgICAgIGNvbnN0IHkgPSBQaGFzZXIuTWF0aC5CZXR3ZWVuKG1pblksIG1heFkpO1xuICAgICAgdGhpcy5zcGF3bkRyYWZ0U3Rhcih3aWR0aCArIDM2LCB5LCBmYWxzZSk7XG4gICAgfVxuXG4gICAgLy8gUG93ZXItdXBzIChIZWxpdW0gQmFsbG9vbiwgU3dhcm0gQmVsbCwgSG9uZXkgU2hpZWxkLCBTdGFyIEJ1cnN0KVxuICAgIHRoaXMucG93ZXJVcFNwYXduVGltZXIgLT0gZHQ7XG4gICAgaWYgKHRoaXMucG93ZXJVcFNwYXduVGltZXIgPD0gMCkge1xuICAgICAgdGhpcy5wb3dlclVwU3Bhd25UaW1lciA9IFBoYXNlci5NYXRoLkZsb2F0QmV0d2Vlbig2LjAsIDguOCk7XG4gICAgICBjb25zdCByb2xsID0gTWF0aC5yYW5kb20oKTtcbiAgICAgIGxldCB0eXBlOiBQb3dlclVwVHlwZSA9ICdoZWxpdW0nO1xuICAgICAgaWYgKHJvbGwgPCAwLjM0KSB0eXBlID0gJ2hlbGl1bSc7XG4gICAgICBlbHNlIGlmIChyb2xsIDwgMC42NikgdHlwZSA9ICdzd2FybV9iZWxsJztcbiAgICAgIGVsc2UgaWYgKHJvbGwgPCAwLjgzKSB0eXBlID0gJ2hvbmV5X3NoaWVsZCc7XG4gICAgICBlbHNlIHR5cGUgPSAnc3Rhcl9idXJzdCc7XG4gICAgICB0aGlzLnNwYXduUG93ZXJVcCh0eXBlLCB3aWR0aCArIDQ0LCBQaGFzZXIuTWF0aC5CZXR3ZWVuKG1pblkgKyAxMiwgbWF4WSAtIDEyKSk7XG4gICAgfVxuXG4gICAgLy8gNDI5IFJhdGUgTGltaXQgQnJpY2sgV2FsbHNcbiAgICB0aGlzLndhbGxTcGF3blRpbWVyIC09IGR0O1xuICAgIGlmICh0aGlzLndhbGxTcGF3blRpbWVyIDw9IDApIHtcbiAgICAgIHRoaXMud2FsbFNwYXduVGltZXIgPSBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMi4zLCAzLjYpIC8gZGlmZmljdWx0eTtcbiAgICAgIHRoaXMuc3Bhd25SYXRlTGltaXRXYWxsKHdpZHRoICsgNjQsIG1pblksIG1heFksIGRpZmZpY3VsdHkpO1xuICAgIH1cblxuICAgIC8vIFJ1bmF3YXkgU3R1ZGlvIFZvcnRleGVzXG4gICAgdGhpcy52b3J0ZXhTcGF3blRpbWVyIC09IGR0O1xuICAgIGlmICh0aGlzLnZvcnRleFNwYXduVGltZXIgPD0gMCkge1xuICAgICAgdGhpcy52b3J0ZXhTcGF3blRpbWVyID0gUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDIuOCwgNC4zKSAvIGRpZmZpY3VsdHk7XG4gICAgICB0aGlzLnNwYXduU3R1ZGlvVm9ydGV4KHdpZHRoICsgNTQsIFBoYXNlci5NYXRoLkJldHdlZW4obWluWSArIDI0LCBtYXhZIC0gMjQpLCBkaWZmaWN1bHR5KTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHNwYXduRHJhZnRTdGFyKHg6IG51bWJlciwgeTogbnVtYmVyLCBpc01pbmk6IGJvb2xlYW4sIHZ4T3ZlcnJpZGU/OiBudW1iZXIsIHZ5T3ZlcnJpZGU/OiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBzY2FsZSA9IGlzTWluaSA/IDMyIC8gMjU2IDogNDQgLyAyNTY7XG4gICAgY29uc3QgZ2xvdyA9IHRoaXMuYWRkLmltYWdlKHgsIHksICdwdF9nbG93Jykuc2V0RGVwdGgoNSkuc2V0U2NhbGUoaXNNaW5pID8gMC42NSA6IDAuOTUpLnNldEFscGhhKDAuNzUpO1xuICAgIGNvbnN0IHNwcml0ZSA9IHRoaXMuYWRkLnNwcml0ZSh4LCB5LCAnZHJhZnRfc3RhcicpLnNldERlcHRoKDYpLnNldFNjYWxlKHNjYWxlKTtcbiAgICB0aGlzLnN0YXJzLnB1c2goe1xuICAgICAgc3ByaXRlLFxuICAgICAgZ2xvdyxcbiAgICAgIHZ4OiB2eE92ZXJyaWRlID8/IC1QaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMTc1LCAyNDUpLFxuICAgICAgdnk6IHZ5T3ZlcnJpZGUgPz8gMCxcbiAgICAgIGJvYlBoYXNlOiBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMCwgTWF0aC5QSSAqIDIpLFxuICAgICAgYmFzZVk6IHksXG4gICAgICBpc01pbmksXG4gICAgICBjb2xsZWN0ZWQ6IGZhbHNlLFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBzcGF3blBvd2VyVXAodHlwZTogUG93ZXJVcFR5cGUsIHg6IG51bWJlciwgeTogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgdGV4dHVyZU1hcDogUmVjb3JkPFBvd2VyVXBUeXBlLCBzdHJpbmc+ID0ge1xuICAgICAgaGVsaXVtOiAnaGVsaXVtX2JhbGxvb24nLFxuICAgICAgc3dhcm1fYmVsbDogJ3N3YXJtX2JlbGwnLFxuICAgICAgaG9uZXlfc2hpZWxkOiAnaG9uZXlfc2hpZWxkJyxcbiAgICAgIHN0YXJfYnVyc3Q6ICdzdGFyX2J1cnN0JyxcbiAgICB9O1xuICAgIGNvbnN0IGxhYmVsTWFwOiBSZWNvcmQ8UG93ZXJVcFR5cGUsIHN0cmluZz4gPSB7XG4gICAgICBoZWxpdW06ICdIRUxJVU0gLTQwJScsXG4gICAgICBzd2FybV9iZWxsOiAnU1dBUk0gQkVMTCcsXG4gICAgICBob25leV9zaGllbGQ6ICdIT05FWSBTSElFTEQnLFxuICAgICAgc3Rhcl9idXJzdDogJ1NUQVIgQlVSU1QnLFxuICAgIH07XG4gICAgY29uc3QgaGFsbyA9IHRoaXMuYWRkLmltYWdlKHgsIHksICdwdF9nbG93Jykuc2V0RGVwdGgoNSkuc2V0U2NhbGUoMS4xNSkuc2V0QWxwaGEoMC44KTtcbiAgICBpZiAodHlwZSA9PT0gJ2hlbGl1bScpIGhhbG8uc2V0VGludCgweDdlZjJkNCk7XG4gICAgZWxzZSBpZiAodHlwZSA9PT0gJ3N3YXJtX2JlbGwnKSBoYWxvLnNldFRpbnQoMHhmZmQxNjYpO1xuICAgIGVsc2UgaWYgKHR5cGUgPT09ICdob25leV9zaGllbGQnKSBoYWxvLnNldFRpbnQoMHhmZmI3MDMpO1xuICAgIGVsc2UgaGFsby5zZXRUaW50KDB4ZmY2YjZiKTtcblxuICAgIGNvbnN0IHNwcml0ZSA9IHRoaXMuYWRkLnNwcml0ZSh4LCB5LCB0ZXh0dXJlTWFwW3R5cGVdKS5zZXREZXB0aCg2KS5zZXRTY2FsZSg1NCAvIDI1Nik7XG4gICAgY29uc3QgbGFiZWwgPSB0aGlzLmFkZFxuICAgICAgLnRleHQoeCwgeSArIDM2LCBsYWJlbE1hcFt0eXBlXSwge1xuICAgICAgICBmb250RmFtaWx5OiAnU2lsa3NjcmVlbiwgbW9ub3NwYWNlJyxcbiAgICAgICAgZm9udFNpemU6ICcxMXB4JyxcbiAgICAgICAgY29sb3I6ICcjZmZmOGU3JyxcbiAgICAgICAgc3Ryb2tlOiAnIzEyMTYzNCcsXG4gICAgICAgIHN0cm9rZVRoaWNrbmVzczogNCxcbiAgICAgIH0pXG4gICAgICAuc2V0T3JpZ2luKDAuNSwgMC41KVxuICAgICAgLnNldERlcHRoKDcpO1xuXG4gICAgdGhpcy5wb3dlclVwcy5wdXNoKHtcbiAgICAgIHNwcml0ZSxcbiAgICAgIGhhbG8sXG4gICAgICBsYWJlbCxcbiAgICAgIHR5cGUsXG4gICAgICB2eDogLTE2NSxcbiAgICAgIGJvYlBoYXNlOiBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMCwgTWF0aC5QSSAqIDIpLFxuICAgICAgYmFzZVk6IHksXG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHNwYXduUmF0ZUxpbWl0V2FsbCh4OiBudW1iZXIsIG1pblk6IG51bWJlciwgbWF4WTogbnVtYmVyLCBkaWZmaWN1bHR5OiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBwbGF5SCA9IE1hdGgubWF4KDE4MCwgbWF4WSAtIG1pblkpO1xuICAgIGNvbnN0IHdhbGxIID0gUGhhc2VyLk1hdGguQ2xhbXAocGxheUggKiBQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC4zMiwgMC40NCksIDExNSwgMTk1KTtcbiAgICBjb25zdCBzY2FsZSA9IHdhbGxIIC8gMzg0OyAvLyBib2R5IGhlaWdodCBpbiByYXRlX2xpbWl0X3dhbGwucG5nIGlzIDM4NHB4XG4gICAgY29uc3QgeSA9IFBoYXNlci5NYXRoLkJldHdlZW4oTWF0aC5yb3VuZChtaW5ZICsgd2FsbEggKiAwLjQ1KSwgTWF0aC5yb3VuZChtYXhZIC0gd2FsbEggKiAwLjQ1KSk7XG5cbiAgICBjb25zdCBzcHJpdGUgPSB0aGlzLmFkZC5pbWFnZSh4LCB5LCAncmF0ZV9saW1pdF93YWxsJykuc2V0RGVwdGgoNykuc2V0U2NhbGUoc2NhbGUpO1xuICAgIGNvbnN0IGJhZGdlID0gdGhpcy5hZGRcbiAgICAgIC50ZXh0KHgsIHkgKyB3YWxsSCAqIDAuMDQsICc0MjlcXG5MSU1JVCcsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ1NpbGtzY3JlZW4sIG1vbm9zcGFjZScsXG4gICAgICAgIGZvbnRTaXplOiAnMTNweCcsXG4gICAgICAgIGFsaWduOiAnY2VudGVyJyxcbiAgICAgICAgY29sb3I6ICcjZmZmN2Q2JyxcbiAgICAgICAgYmFja2dyb3VuZENvbG9yOiAnIzhkMTQyMicsXG4gICAgICAgIHBhZGRpbmc6IHsgeDogNSwgeTogMyB9LFxuICAgICAgfSlcbiAgICAgIC5zZXRPcmlnaW4oMC41LCAwLjUpXG4gICAgICAuc2V0RGVwdGgoOCk7XG5cbiAgICB0aGlzLndhbGxzLnB1c2goe1xuICAgICAgc3ByaXRlLFxuICAgICAgYmFkZ2UsXG4gICAgICB2eDogLVBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigxOTUsIDI1NSkgKiBNYXRoLm1pbigxLjM1LCBkaWZmaWN1bHR5KSxcbiAgICAgIGhpdENvb2xkb3duOiAwLFxuICAgICAgaGFsZlc6ICgxNzYgKiBzY2FsZSkgKiAwLjQ0LFxuICAgICAgaGFsZkg6ICgzNzAgKiBzY2FsZSkgKiAwLjQ0LFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBzcGF3blN0dWRpb1ZvcnRleCh4OiBudW1iZXIsIHk6IG51bWJlciwgZGlmZmljdWx0eTogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgYXVyYSA9IHRoaXMuYWRkLmltYWdlKHgsIHksICdwdF9nbG93Jykuc2V0RGVwdGgoNikuc2V0VGludCgweGI1MTc5ZSkuc2V0U2NhbGUoMS40NSkuc2V0QWxwaGEoMC41NSk7XG4gICAgbGV0IHNwcml0ZTogUGhhc2VyLkdhbWVPYmplY3RzLlNwcml0ZTtcbiAgICBpZiAodGhpcy52b3J0ZXhIYXNBbmltKSB7XG4gICAgICBzcHJpdGUgPSB0aGlzLmFkZC5zcHJpdGUoeCwgeSwgJ3ZvcnRleF9zcGluX19mMDAwJykuc2V0RGVwdGgoNyk7XG4gICAgICBjb25zdCBbb3gsIG95XSA9IHRoaXMuZ2V0QW5pbU9yaWdpbigndm9ydGV4X3NwaW4nKTtcbiAgICAgIHNwcml0ZS5zZXRPcmlnaW4ob3gsIG95KTtcbiAgICAgIHNwcml0ZS5wbGF5KCd2b3J0ZXhfc3BpbicpO1xuICAgIH0gZWxzZSB7XG4gICAgICBzcHJpdGUgPSB0aGlzLmFkZC5zcHJpdGUoeCwgeSwgJ3N0dWRpb192b3J0ZXhfc3RhdGljJykuc2V0RGVwdGgoNykuc2V0U2NhbGUoNzggLyAyNTYpO1xuICAgIH1cblxuICAgIHRoaXMudm9ydGV4ZXMucHVzaCh7XG4gICAgICBzcHJpdGUsXG4gICAgICBhdXJhLFxuICAgICAgdng6IC1QaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMTQ1LCAyMTApICogTWF0aC5taW4oMS4zLCBkaWZmaWN1bHR5KSxcbiAgICAgIGJhc2VZOiB5LFxuICAgICAgd2F2ZUFtcDogUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKDI0LCA1OCksXG4gICAgICB3YXZlU3BlZWQ6IFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigxLjgsIDMuMCksXG4gICAgICB3YXZlUGhhc2U6IFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigwLCBNYXRoLlBJICogMiksXG4gICAgICByYWRpdXM6IDM0LFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSB1cGRhdGVTdGFycyhkdDogbnVtYmVyKTogdm9pZCB7XG4gICAgZm9yIChsZXQgaSA9IHRoaXMuc3RhcnMubGVuZ3RoIC0gMTsgaSA+PSAwOyBpLS0pIHtcbiAgICAgIGNvbnN0IHN0ID0gdGhpcy5zdGFyc1tpXTtcbiAgICAgIGlmIChzdC5jb2xsZWN0ZWQpIHtcbiAgICAgICAgdGhpcy5zdGFycy5zcGxpY2UoaSwgMSk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBzdC5zcHJpdGUueCArPSBzdC52eCAqIGR0O1xuICAgICAgaWYgKHN0LmlzTWluaSkge1xuICAgICAgICBzdC5iYXNlWSArPSBzdC52eSAqIGR0O1xuICAgICAgICBzdC52eSAqPSBNYXRoLnBvdygwLjI1LCBkdCk7XG4gICAgICAgIHN0LmJhc2VZID0gUGhhc2VyLk1hdGguQ2xhbXAoc3QuYmFzZVksIHRoaXMucGxheVRvcFkgKyAyNCwgdGhpcy5zY2FsZS5oZWlnaHQgLSAzNCk7XG4gICAgICB9XG4gICAgICBzdC5zcHJpdGUueSA9IHN0LmJhc2VZICsgTWF0aC5zaW4odGhpcy5lbGFwc2VkICogNC41ICsgc3QuYm9iUGhhc2UpICogOTtcbiAgICAgIHN0Lmdsb3cuc2V0UG9zaXRpb24oc3Quc3ByaXRlLngsIHN0LnNwcml0ZS55KTtcbiAgICAgIHN0Lmdsb3cuc2V0QWxwaGEoMC41NSArIE1hdGguc2luKHRoaXMuZWxhcHNlZCAqIDcgKyBzdC5ib2JQaGFzZSkgKiAwLjI1KTtcblxuICAgICAgLy8gR2VudGxlIG1hZ25ldGljIHB1bGwgd2hlbiBRdWVlbiBCZWUgaXMgY2xvc2VcbiAgICAgIGNvbnN0IHF5ID0gdGhpcy5nZXRRdWVlbkNlbnRlclkoKTtcbiAgICAgIGNvbnN0IGRpc3QgPSBQaGFzZXIuTWF0aC5EaXN0YW5jZS5CZXR3ZWVuKHRoaXMucXVlZW4ueCwgcXksIHN0LnNwcml0ZS54LCBzdC5zcHJpdGUueSk7XG4gICAgICBpZiAoZGlzdCA8IDExNSkge1xuICAgICAgICBzdC5zcHJpdGUueCA9IFBoYXNlci5NYXRoLkxpbmVhcihzdC5zcHJpdGUueCwgdGhpcy5xdWVlbi54LCAxIC0gTWF0aC5leHAoLTggKiBkdCkpO1xuICAgICAgICBzdC5iYXNlWSA9IFBoYXNlci5NYXRoLkxpbmVhcihzdC5iYXNlWSwgcXksIDEgLSBNYXRoLmV4cCgtOCAqIGR0KSk7XG4gICAgICB9XG5cbiAgICAgIGlmIChkaXN0IDwgNDYpIHtcbiAgICAgICAgdGhpcy5jb2xsZWN0U3RhcihzdCwgZmFsc2UpO1xuICAgICAgICB0aGlzLnN0YXJzLnNwbGljZShpLCAxKTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIGlmIChzdC5zcHJpdGUueCA8IC02MCkge1xuICAgICAgICBzdC5zcHJpdGUuZGVzdHJveSgpO1xuICAgICAgICBzdC5nbG93LmRlc3Ryb3koKTtcbiAgICAgICAgdGhpcy5zdGFycy5zcGxpY2UoaSwgMSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBjb2xsZWN0U3RhcihzdDogU3Rhckl0ZW0sIGJ5SGVscGVyOiBib29sZWFuKTogdm9pZCB7XG4gICAgaWYgKHN0LmNvbGxlY3RlZCkgcmV0dXJuO1xuICAgIHN0LmNvbGxlY3RlZCA9IHRydWU7XG4gICAgY29uc3Qgc3ggPSBzdC5zcHJpdGUueDtcbiAgICBjb25zdCBzeSA9IHN0LnNwcml0ZS55O1xuICAgIHN0LnNwcml0ZS5kZXN0cm95KCk7XG4gICAgc3QuZ2xvdy5kZXN0cm95KCk7XG5cbiAgICB0aGlzLmNvbWJvID0gTWF0aC5taW4oOCwgdGhpcy5jb21ibyArIDEpO1xuICAgIHRoaXMuY29tYm9UaW1lciA9IDMuMjtcblxuICAgIGNvbnN0IGhlbGl1bU11bHQgPSB0aGlzLmhlbGl1bVRpbWUgPiAwID8gMiA6IDE7XG4gICAgY29uc3QgYmFzZVB0cyA9IHN0LmlzTWluaSA/IDc1IDogMTAwO1xuICAgIGNvbnN0IGVhcm5lZCA9IGJhc2VQdHMgKiBNYXRoLm1heCgxLCB0aGlzLmNvbWJvKSAqIGhlbGl1bU11bHQ7XG4gICAgdGhpcy5zY29yZSArPSBlYXJuZWQ7XG5cbiAgICB0aGlzLmJ1cnN0U3BhcmtsZXMoc3gsIHN5LCAweGZmZDE2NiwgMTApO1xuICAgIHRoaXMuYXVkaW8ucGxheVNmeCgnc3RhcicsIHsgcmF0ZTogMSArIE1hdGgubWluKDAuNCwgdGhpcy5jb21ibyAqIDAuMDQ1KSwgdm9sdW1lOiAwLjYgfSk7XG4gICAgbmF2aWdhdG9yLnZpYnJhdGU/LigxMCk7XG5cbiAgICBjb25zdCB0YWcgPSBoZWxpdW1NdWx0ID4gMSA/IGArJHtlYXJuZWR9ICgyWCEpYCA6IGJ5SGVscGVyID8gYCske2Vhcm5lZH0gU1dBUk0hYCA6IGArJHtlYXJuZWR9YDtcbiAgICB0aGlzLnNwYXduRmxvYXRpbmdUZXh0KHN4LCBzeSAtIDE2LCB0YWcsIGhlbGl1bU11bHQgPiAxID8gJyM3ZWYyZDQnIDogJyNmZmYxYTgnKTtcblxuICAgIC8vIERlbGl2ZXIgc3RhciB0byBuZXh0IEFkdmVudCBDYWxlbmRhciBkYXkhXG4gICAgaWYgKHRoaXMuZGF5c0ZpbGxlZCA8IFRPVEFMX0RBWVMpIHtcbiAgICAgIGNvbnN0IGRheUlkeCA9IHRoaXMuZGF5c0ZpbGxlZDtcbiAgICAgIHRoaXMuZGF5c0ZpbGxlZCsrO1xuICAgICAgdGhpcy5hdWRpby5wbGF5U2Z4KCdkYXknLCB7IHZvbHVtZTogMC41MiwgcmF0ZTogMC45NSArIChkYXlJZHggLyBUT1RBTF9EQVlTKSAqIDAuMjUgfSk7XG4gICAgICB0aGlzLmFuaW1hdGVTdGFyRGVsaXZlcnkoc3gsIHN5LCBkYXlJZHgpO1xuXG4gICAgICBpZiAodGhpcy5kYXlzRmlsbGVkID49IFRPVEFMX0RBWVMpIHtcbiAgICAgICAgdGhpcy5maW5pc2hSdW4odHJ1ZSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhbmltYXRlU3RhckRlbGl2ZXJ5KGZyb21YOiBudW1iZXIsIGZyb21ZOiBudW1iZXIsIGRheUluZGV4WmVyb0Jhc2VkOiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCB0YXJnZXQgPSB0aGlzLnVpLmdldENhbGVuZGFyQ2VsbENlbnRlcihkYXlJbmRleFplcm9CYXNlZCk7XG4gICAgY29uc3Qgb3JiID0gdGhpcy5hZGQuaW1hZ2UoZnJvbVgsIGZyb21ZLCAnZHJhZnRfc3RhcicpLnNldERlcHRoKDI1KS5zZXRTY2FsZSgyNiAvIDI1Nik7XG4gICAgdGhpcy50d2VlbnMuYWRkKHtcbiAgICAgIHRhcmdldHM6IG9yYixcbiAgICAgIHg6IHRhcmdldC54LFxuICAgICAgeTogdGFyZ2V0LnksXG4gICAgICBzY2FsZTogMC4wNCxcbiAgICAgIGFscGhhOiAwLjIsXG4gICAgICBkdXJhdGlvbjogMzYwLFxuICAgICAgZWFzZTogJ0N1YmljLmVhc2VJbicsXG4gICAgICBvbkNvbXBsZXRlOiAoKSA9PiBvcmIuZGVzdHJveSgpLFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSB1cGRhdGVQb3dlclVwcyhkdDogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgcXkgPSB0aGlzLmdldFF1ZWVuQ2VudGVyWSgpO1xuICAgIGZvciAobGV0IGkgPSB0aGlzLnBvd2VyVXBzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCBwID0gdGhpcy5wb3dlclVwc1tpXTtcbiAgICAgIHAuc3ByaXRlLnggKz0gcC52eCAqIGR0O1xuICAgICAgcC5zcHJpdGUueSA9IHAuYmFzZVkgKyBNYXRoLnNpbih0aGlzLmVsYXBzZWQgKiAzLjggKyBwLmJvYlBoYXNlKSAqIDExO1xuICAgICAgcC5oYWxvLnNldFBvc2l0aW9uKHAuc3ByaXRlLngsIHAuc3ByaXRlLnkpO1xuICAgICAgcC5sYWJlbC5zZXRQb3NpdGlvbihwLnNwcml0ZS54LCBwLnNwcml0ZS55ICsgMzQpO1xuXG4gICAgICBjb25zdCBkaXN0ID0gUGhhc2VyLk1hdGguRGlzdGFuY2UuQmV0d2Vlbih0aGlzLnF1ZWVuLngsIHF5LCBwLnNwcml0ZS54LCBwLnNwcml0ZS55KTtcbiAgICAgIGlmIChkaXN0IDwgNTApIHtcbiAgICAgICAgdGhpcy5hcHBseVBvd2VyVXAocCk7XG4gICAgICAgIHAuc3ByaXRlLmRlc3Ryb3koKTtcbiAgICAgICAgcC5oYWxvLmRlc3Ryb3koKTtcbiAgICAgICAgcC5sYWJlbC5kZXN0cm95KCk7XG4gICAgICAgIHRoaXMucG93ZXJVcHMuc3BsaWNlKGksIDEpO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgaWYgKHAuc3ByaXRlLnggPCAtODApIHtcbiAgICAgICAgcC5zcHJpdGUuZGVzdHJveSgpO1xuICAgICAgICBwLmhhbG8uZGVzdHJveSgpO1xuICAgICAgICBwLmxhYmVsLmRlc3Ryb3koKTtcbiAgICAgICAgdGhpcy5wb3dlclVwcy5zcGxpY2UoaSwgMSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhcHBseVBvd2VyVXAocDogUG93ZXJVcEl0ZW0pOiB2b2lkIHtcbiAgICBjb25zdCBweCA9IHAuc3ByaXRlLng7XG4gICAgY29uc3QgcHkgPSBwLnNwcml0ZS55O1xuICAgIHRoaXMuYXVkaW8ucGxheVNmeCgncG93ZXJ1cCcsIHsgdm9sdW1lOiAwLjc1IH0pO1xuICAgIG5hdmlnYXRvci52aWJyYXRlPy4oMTgpO1xuICAgIHRoaXMuc2NvcmUgKz0gMTUwO1xuXG4gICAgaWYgKHAudHlwZSA9PT0gJ2hlbGl1bScpIHtcbiAgICAgIHRoaXMuaGVsaXVtVGltZSA9IDUuMDtcbiAgICAgIHRoaXMuYnVyc3RTcGFya2xlcyhweCwgcHksIDB4N2VmMmQ0LCAxNik7XG4gICAgICB0aGlzLnNwYXduRmxvYXRpbmdUZXh0KHB4LCBweSAtIDI0LCAnSEVMSVVNIEJPT1NUISAyWCBTQ09SRSEnLCAnIzdlZjJkNCcpO1xuICAgIH0gZWxzZSBpZiAocC50eXBlID09PSAnc3dhcm1fYmVsbCcpIHtcbiAgICAgIHRoaXMuc3Bhd25IZWxwZXJCZWVzKDMpO1xuICAgICAgdGhpcy5idXJzdFNwYXJrbGVzKHB4LCBweSwgMHhmZmQxNjYsIDE4KTtcbiAgICAgIHRoaXMuc3Bhd25GbG9hdGluZ1RleHQocHgsIHB5IC0gMjQsICcrMyBIRUxQRVIgQkVFUyEnLCAnI2ZmZjFhOCcpO1xuICAgIH0gZWxzZSBpZiAocC50eXBlID09PSAnaG9uZXlfc2hpZWxkJykge1xuICAgICAgdGhpcy5zaGllbGRUaW1lID0gNi4wO1xuICAgICAgdGhpcy5idXJzdFNwYXJrbGVzKHB4LCBweSwgMHhmZmI3MDMsIDE4KTtcbiAgICAgIHRoaXMuc3Bhd25GbG9hdGluZ1RleHQocHgsIHB5IC0gMjQsICdIT05FWSBTSElFTEQgQVVSQSEnLCAnI2ZmZDE2NicpO1xuICAgIH0gZWxzZSBpZiAocC50eXBlID09PSAnc3Rhcl9idXJzdCcpIHtcbiAgICAgIHRoaXMuYnVyc3RTcGFya2xlcyhweCwgcHksIDB4ZmY5ZjFjLCAyMCk7XG4gICAgICB0aGlzLnNwYXduRmxvYXRpbmdUZXh0KHB4LCBweSAtIDI0LCAnU1RBUiBCVVJTVCEgKzYgU1RBUlMhJywgJyNmZmJlNzYnKTtcbiAgICAgIGZvciAobGV0IGsgPSAwOyBrIDwgNjsgaysrKSB7XG4gICAgICAgIGNvbnN0IGFuZ2xlID0gUGhhc2VyLk1hdGguRGVnVG9SYWQoLTU1ICsgayAqIDIyKTtcbiAgICAgICAgY29uc3QgdnggPSBNYXRoLmNvcyhhbmdsZSkgKiAxNDAgLSA5NTtcbiAgICAgICAgY29uc3QgdnkgPSBNYXRoLnNpbihhbmdsZSkgKiAyNjA7XG4gICAgICAgIHRoaXMuc3Bhd25EcmFmdFN0YXIocHggKyAyMCwgcHksIHRydWUsIHZ4LCB2eSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSB1cGRhdGVXYWxscyhkdDogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgcXkgPSB0aGlzLmdldFF1ZWVuQ2VudGVyWSgpO1xuICAgIGZvciAobGV0IGkgPSB0aGlzLndhbGxzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCB3ID0gdGhpcy53YWxsc1tpXTtcbiAgICAgIHcuc3ByaXRlLnggKz0gdy52eCAqIGR0O1xuICAgICAgdy5iYWRnZS54ID0gdy5zcHJpdGUueDtcbiAgICAgIGlmICh3LmhpdENvb2xkb3duID4gMCkgdy5oaXRDb29sZG93biAtPSBkdDtcblxuICAgICAgLy8gQUFCQiBjb2xsaXNpb24gY2hlY2sgYWdhaW5zdCBRdWVlbiBCZWUgY29yZVxuICAgICAgY29uc3QgZHggPSBNYXRoLmFicyh0aGlzLnF1ZWVuLnggLSB3LnNwcml0ZS54KTtcbiAgICAgIGNvbnN0IGR5ID0gTWF0aC5hYnMocXkgLSB3LnNwcml0ZS55KTtcbiAgICAgIGlmIChkeCA8IHcuaGFsZlcgKyAyMiAmJiBkeSA8IHcuaGFsZkggKyAxOCAmJiB3LmhpdENvb2xkb3duIDw9IDApIHtcbiAgICAgICAgdy5oaXRDb29sZG93biA9IDAuNztcbiAgICAgICAgaWYgKHRoaXMuc2hpZWxkVGltZSA+IDApIHtcbiAgICAgICAgICAvLyBIb25leSBTaGllbGQgc2hhdHRlcnMgdGhlIHdhbGwgaGFybWxlc3NseSFcbiAgICAgICAgICB0aGlzLmJ1cnN0U3BhcmtsZXMody5zcHJpdGUueCwgdy5zcHJpdGUueSwgMHhmZmQxNjYsIDE2KTtcbiAgICAgICAgICB0aGlzLnNwYXduRmxvYXRpbmdUZXh0KHcuc3ByaXRlLngsIHcuc3ByaXRlLnkgLSAyNCwgJ0JMT0NLRUQhICsxMDAnLCAnI2ZmZDE2NicpO1xuICAgICAgICAgIHRoaXMuc2NvcmUgKz0gMTAwO1xuICAgICAgICAgIHRoaXMuYXVkaW8ucGxheVNmeCgnc2hpZWxkJywgeyB2b2x1bWU6IDAuNTUsIHJhdGU6IDEuMjUgfSk7XG4gICAgICAgICAgdy5zcHJpdGUuZGVzdHJveSgpO1xuICAgICAgICAgIHcuYmFkZ2UuZGVzdHJveSgpO1xuICAgICAgICAgIHRoaXMud2FsbHMuc3BsaWNlKGksIDEpO1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9IGVsc2UgaWYgKHRoaXMucXVlZW5JbnZ1bG5UaW1lciA8PSAwKSB7XG4gICAgICAgICAgdGhpcy5vbkhpdFJhdGVMaW1pdFdhbGwodyk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgaWYgKHcuc3ByaXRlLnggPCAtMTIwKSB7XG4gICAgICAgIHcuc3ByaXRlLmRlc3Ryb3koKTtcbiAgICAgICAgdy5iYWRnZS5kZXN0cm95KCk7XG4gICAgICAgIHRoaXMud2FsbHMuc3BsaWNlKGksIDEpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgb25IaXRSYXRlTGltaXRXYWxsKHc6IFdhbGxPYnN0YWNsZSk6IHZvaWQge1xuICAgIHRoaXMuYXVkaW8ucGxheVNmeCgnd2FsbCcsIHsgdm9sdW1lOiAwLjggfSk7XG4gICAgbmF2aWdhdG9yLnZpYnJhdGU/LigzMCk7XG4gICAgdGhpcy5jYW1lcmFzLm1haW4uc2hha2UoMTcwLCAwLjAwOSk7XG5cbiAgICB0aGlzLmNvbWJvID0gMDtcbiAgICB0aGlzLnRpbWVMZWZ0ID0gTWF0aC5tYXgoMCwgdGhpcy50aW1lTGVmdCAtIDMuMCk7XG4gICAgdGhpcy5xdWVlbkh1cnRUaW1lciA9IDAuMzg7XG4gICAgdGhpcy5xdWVlbkludnVsblRpbWVyID0gMS4xO1xuICAgIHRoaXMucXVlZW5WZWwueCA9IC0yOTA7XG4gICAgdGhpcy5xdWVlblZlbC55ID0gdGhpcy5nZXRRdWVlbkNlbnRlclkoKSA8IHcuc3ByaXRlLnkgPyAtMTUwIDogMTUwO1xuXG4gICAgLy8gUGhhc2VyIDQgZmlsbCB0aW50IGZsYXNoXG4gICAgdGhpcy5xdWVlbi5zZXRUaW50KDB4ZmY2YjZiKS5zZXRUaW50TW9kZShQaGFzZXIuVGludE1vZGVzLkZJTEwpO1xuICAgIHRoaXMudGltZS5kZWxheWVkQ2FsbCgxNTAsICgpID0+IHtcbiAgICAgIGlmICh0aGlzLnF1ZWVuPy5hY3RpdmUpIHtcbiAgICAgICAgdGhpcy5xdWVlbi5jbGVhclRpbnQoKS5zZXRUaW50TW9kZShQaGFzZXIuVGludE1vZGVzLk1VTFRJUExZKTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIGlmICh0aGlzLnF1ZWVuSHVydEFuaW0pIHtcbiAgICAgIGNvbnN0IFtveCwgb3ldID0gdGhpcy5nZXRBbmltT3JpZ2luKCdxdWVlbl9odXJ0Jyk7XG4gICAgICB0aGlzLnF1ZWVuLnNldE9yaWdpbihveCwgb3kpO1xuICAgICAgdGhpcy5xdWVlbi5wbGF5KCdxdWVlbl9odXJ0JywgdHJ1ZSk7XG4gICAgICB0aGlzLnF1ZWVuLm9uY2UoUGhhc2VyLkFuaW1hdGlvbnMuRXZlbnRzLkFOSU1BVElPTl9DT01QTEVURSwgKCkgPT4ge1xuICAgICAgICBpZiAodGhpcy5xdWVlbj8uYWN0aXZlICYmIHRoaXMucXVlZW5IYXNBbmltKSB7XG4gICAgICAgICAgY29uc3QgW2ZveCwgZm95XSA9IHRoaXMuZ2V0QW5pbU9yaWdpbigncXVlZW5fZmx5Jyk7XG4gICAgICAgICAgdGhpcy5xdWVlbi5zZXRPcmlnaW4oZm94LCBmb3kpO1xuICAgICAgICAgIHRoaXMucXVlZW4ucGxheSgncXVlZW5fZmx5JywgdHJ1ZSk7XG4gICAgICAgIH1cbiAgICAgIH0pO1xuICAgIH1cblxuICAgIHRoaXMuYnVyc3RTcGFya2xlcyh0aGlzLnF1ZWVuLngsIHRoaXMuZ2V0UXVlZW5DZW50ZXJZKCksIDB4ZTYzOTQ2LCAxMik7XG4gICAgdGhpcy5zcGF3bkZsb2F0aW5nVGV4dCh0aGlzLnF1ZWVuLngsIHRoaXMuZ2V0UXVlZW5DZW50ZXJZKCkgLSAzNCwgJzQyOSBMSU1JVCEgLTMuMHMnLCAnI2ZmNmI2YicpO1xuICB9XG5cbiAgcHJpdmF0ZSB1cGRhdGVWb3J0ZXhlcyhkdDogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgcXkgPSB0aGlzLmdldFF1ZWVuQ2VudGVyWSgpO1xuICAgIGZvciAobGV0IGkgPSB0aGlzLnZvcnRleGVzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCB2ID0gdGhpcy52b3J0ZXhlc1tpXTtcbiAgICAgIHYuc3ByaXRlLnggKz0gdi52eCAqIGR0O1xuICAgICAgY29uc3QgeSA9IHYuYmFzZVkgKyBNYXRoLnNpbih0aGlzLmVsYXBzZWQgKiB2LndhdmVTcGVlZCArIHYud2F2ZVBoYXNlKSAqIHYud2F2ZUFtcDtcbiAgICAgIHYuc3ByaXRlLnkgPSBQaGFzZXIuTWF0aC5DbGFtcCh5LCB0aGlzLnBsYXlUb3BZICsgNTYsIHRoaXMuc2NhbGUuaGVpZ2h0IC0gMjApO1xuICAgICAgY29uc3QgdnkgPSB0aGlzLnZvcnRleEhhc0FuaW0gPyB2LnNwcml0ZS55IC0gMzggOiB2LnNwcml0ZS55O1xuICAgICAgdi5hdXJhLnNldFBvc2l0aW9uKHYuc3ByaXRlLngsIHZ5KTtcbiAgICAgIGlmICghdGhpcy52b3J0ZXhIYXNBbmltKSB7XG4gICAgICAgIHYuc3ByaXRlLnJvdGF0aW9uIC09IGR0ICogMy4yO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBkaXN0ID0gUGhhc2VyLk1hdGguRGlzdGFuY2UuQmV0d2Vlbih0aGlzLnF1ZWVuLngsIHF5LCB2LnNwcml0ZS54LCB2eSk7XG4gICAgICBpZiAoZGlzdCA8IHYucmFkaXVzICsgMjYpIHtcbiAgICAgICAgaWYgKHRoaXMuc2hpZWxkVGltZSA+IDApIHtcbiAgICAgICAgICAvLyBIb25leSBTaGllbGQgdmFwb3JpemVzIHZvcnRleCFcbiAgICAgICAgICB0aGlzLmJ1cnN0U3BhcmtsZXModi5zcHJpdGUueCwgdnksIDB4Yzc3ZGZmLCAxNik7XG4gICAgICAgICAgdGhpcy5zcGF3bkZsb2F0aW5nVGV4dCh2LnNwcml0ZS54LCB2eSAtIDE4LCAnVk9SVEVYIFpBUFBFRCEgKzE1MCcsICcjN2VmMmQ0Jyk7XG4gICAgICAgICAgdGhpcy5zY29yZSArPSAxNTA7XG4gICAgICAgICAgdGhpcy5hdWRpby5wbGF5U2Z4KCdzaGllbGQnLCB7IHZvbHVtZTogMC41NSwgcmF0ZTogMS4zIH0pO1xuICAgICAgICAgIHYuc3ByaXRlLmRlc3Ryb3koKTtcbiAgICAgICAgICB2LmF1cmEuZGVzdHJveSgpO1xuICAgICAgICAgIHRoaXMudm9ydGV4ZXMuc3BsaWNlKGksIDEpO1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9IGVsc2UgaWYgKHRoaXMucXVlZW5JbnZ1bG5UaW1lciA8PSAwKSB7XG4gICAgICAgICAgLy8gRHJhaW4gYnVkZ2V0ICgtNDAlIGxlc3MgZHJhaW4gd2hlbiBIZWxpdW0gQmFsbG9vbiBpcyBhY3RpdmUhKVxuICAgICAgICAgIGNvbnN0IGRyYWluUmF0ZSA9IHRoaXMuaGVsaXVtVGltZSA+IDAgPyAxOCA6IDMwO1xuICAgICAgICAgIHRoaXMuYnVkZ2V0ID0gTWF0aC5tYXgoMCwgdGhpcy5idWRnZXQgLSBkcmFpblJhdGUgKiBkdCk7XG4gICAgICAgICAgdGhpcy5jb21ibyA9IDA7XG5cbiAgICAgICAgICAvLyBTdWJ0bGUgcHVycGxlIHZvcnRleCBwdWxsXG4gICAgICAgICAgdGhpcy5xdWVlbi54ID0gUGhhc2VyLk1hdGguTGluZWFyKHRoaXMucXVlZW4ueCwgdi5zcHJpdGUueCwgMS40ICogZHQpO1xuICAgICAgICAgIHRoaXMucXVlZW4ueSA9IFBoYXNlci5NYXRoLkxpbmVhcih0aGlzLnF1ZWVuLnksIHZ5ICsgKHRoaXMucXVlZW5IYXNBbmltID8gMzYgOiAwKSwgMS40ICogZHQpO1xuXG4gICAgICAgICAgaWYgKHRoaXMudm9ydGV4U2Z4Q29vbGRvd24gPD0gMCkge1xuICAgICAgICAgICAgdGhpcy52b3J0ZXhTZnhDb29sZG93biA9IDAuMjg7XG4gICAgICAgICAgICB0aGlzLmF1ZGlvLnBsYXlTZngoJ3ZvcnRleCcsIHsgdm9sdW1lOiAwLjYgfSk7XG4gICAgICAgICAgICB0aGlzLmJ1cnN0U3BhcmtsZXModGhpcy5xdWVlbi54LCBxeSwgMHhjNzdkZmYsIDUpO1xuICAgICAgICAgICAgdGhpcy5zcGF3bkZsb2F0aW5nVGV4dCh0aGlzLnF1ZWVuLngsIHF5IC0gMzIsICdCVURHRVQgRFJBSU4hJywgJyNlMGFhZmYnKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgaWYgKHYuc3ByaXRlLnggPCAtODApIHtcbiAgICAgICAgdi5zcHJpdGUuZGVzdHJveSgpO1xuICAgICAgICB2LmF1cmEuZGVzdHJveSgpO1xuICAgICAgICB0aGlzLnZvcnRleGVzLnNwbGljZShpLCAxKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGZpbmlzaFJ1bih2aWN0b3J5OiBib29sZWFuLCByZWFzb24/OiAndGltZScgfCAnYnVkZ2V0Jyk6IHZvaWQge1xuICAgIHRoaXMuc2NyZWVuID0gdmljdG9yeSA/ICd2aWN0b3J5JyA6ICdnYW1lb3Zlcic7XG4gICAgdGhpcy5nYW1lT3ZlclJlYXNvbiA9IHJlYXNvbjtcblxuICAgIGlmICh2aWN0b3J5KSB7XG4gICAgICAvLyBCb251cyBwb2ludHMgZm9yIHRpbWUgbGVmdCArIGJ1ZGdldCByZW1haW5pbmdcbiAgICAgIGNvbnN0IHRpbWVCb251cyA9IE1hdGgucm91bmQodGhpcy50aW1lTGVmdCAqIDMwKTtcbiAgICAgIGNvbnN0IGJ1ZGdldEJvbnVzID0gTWF0aC5yb3VuZCh0aGlzLmJ1ZGdldCAqIDEwKTtcbiAgICAgIHRoaXMuc2NvcmUgKz0gdGltZUJvbnVzICsgYnVkZ2V0Qm9udXM7XG4gICAgICB0aGlzLnJhbmsgPSB0aGlzLmNvbXB1dGVSYW5rKHRoaXMuc2NvcmUpO1xuICAgICAgdGhpcy5hdWRpby5wbGF5U2Z4KCd2aWN0b3J5JywgeyB2b2x1bWU6IDAuODUgfSk7XG4gICAgICB0aGlzLmNsZWFyUGxheWZpZWxkKCk7XG4gICAgICB0aGlzLnNwYXduSGVscGVyQmVlcyg0KTtcbiAgICAgIHRoaXMubGF1bmNoRmlyZXdvcmsoKTtcbiAgICAgIHRoaXMubGF1bmNoRmlyZXdvcmsoKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5hdWRpby5wbGF5U2Z4KCdnYW1lb3ZlcicsIHsgdm9sdW1lOiAwLjc1IH0pO1xuICAgIH1cblxuICAgIHZvaWQgcmVjb3JkUnVuUmVzdWx0KHRoaXMuc2NvcmUsIHZpY3RvcnksIHRoaXMudGltZUxlZnQsIHRoaXMucmFuaykudGhlbigoKSA9PiB7XG4gICAgICB0aGlzLnN5bmNVSSgpO1xuICAgIH0pO1xuICAgIHRoaXMuc3luY1VJKCk7XG4gIH1cblxuICBwcml2YXRlIGNvbXB1dGVSYW5rKHNjb3JlOiBudW1iZXIpOiBzdHJpbmcge1xuICAgIGlmIChzY29yZSA+PSAxNjAwMCkgcmV0dXJuICdSQU5LIFMrIFx1MDBCNyBGRVNUSVZFIExFR0VORCc7XG4gICAgaWYgKHNjb3JlID49IDEyMDAwKSByZXR1cm4gJ1JBTksgUyBcdTAwQjcgR09MREVOIFFVRUVOJztcbiAgICBpZiAoc2NvcmUgPj0gOTAwMCkgcmV0dXJuICdSQU5LIEErIFx1MDBCNyBTVEFSIFNQUklOVEVSJztcbiAgICBpZiAoc2NvcmUgPj0gNjUwMCkgcmV0dXJuICdSQU5LIEEgXHUwMEI3IEhPTElEQVkgSEVSTyc7XG4gICAgcmV0dXJuICdSQU5LIEIgXHUwMEI3IENPWlkgRkxZRVInO1xuICB9XG5cbiAgcHJpdmF0ZSBsYXVuY2hGaXJld29yaygpOiB2b2lkIHtcbiAgICBjb25zdCB7IHdpZHRoLCBoZWlnaHQgfSA9IHRoaXMuc2NhbGU7XG4gICAgY29uc3QgZnggPSBQaGFzZXIuTWF0aC5CZXR3ZWVuKE1hdGgucm91bmQod2lkdGggKiAwLjE0KSwgTWF0aC5yb3VuZCh3aWR0aCAqIDAuODYpKTtcbiAgICBjb25zdCBmeSA9IFBoYXNlci5NYXRoLkJldHdlZW4oTWF0aC5yb3VuZChoZWlnaHQgKiAwLjE1KSwgTWF0aC5yb3VuZChoZWlnaHQgKiAwLjYyKSk7XG4gICAgY29uc3QgcGFsZXR0ZSA9IFsweGZmZDE2NiwgMHhmZjU5NjQsIDB4N2VmMmQ0LCAweGM3N2RmZiwgMHhmZmYxYTgsIDB4ZmY5ZjFjXTtcbiAgICBjb25zdCBjb2xvciA9IHBhbGV0dGVbUGhhc2VyLk1hdGguQmV0d2VlbigwLCBwYWxldHRlLmxlbmd0aCAtIDEpXTtcbiAgICB0aGlzLmJ1cnN0U3BhcmtsZXMoZngsIGZ5LCBjb2xvciwgMjYsIDE5MCk7XG4gIH1cblxuICBwcml2YXRlIGJ1cnN0U3BhcmtsZXMoeDogbnVtYmVyLCB5OiBudW1iZXIsIHRpbnQ6IG51bWJlciwgY291bnQ6IG51bWJlciwgbWF4U3BlZWQgPSAxMjApOiB2b2lkIHtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGNvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IGFuZ2xlID0gKE1hdGguUEkgKiAyICogaSkgLyBjb3VudCArIFBoYXNlci5NYXRoLkZsb2F0QmV0d2VlbigtMC4yNSwgMC4yNSk7XG4gICAgICBjb25zdCBkaXN0ID0gUGhhc2VyLk1hdGguRmxvYXRCZXR3ZWVuKG1heFNwZWVkICogMC4zNSwgbWF4U3BlZWQpO1xuICAgICAgY29uc3QgcHQgPSB0aGlzLmFkZFxuICAgICAgICAuaW1hZ2UoeCwgeSwgJ3B0X3NwYXJrbGUnKVxuICAgICAgICAuc2V0RGVwdGgoMTYpXG4gICAgICAgIC5zZXRUaW50KHRpbnQpXG4gICAgICAgIC5zZXRTY2FsZShQaGFzZXIuTWF0aC5GbG9hdEJldHdlZW4oMC41LCAxLjE1KSk7XG4gICAgICB0aGlzLnR3ZWVucy5hZGQoe1xuICAgICAgICB0YXJnZXRzOiBwdCxcbiAgICAgICAgeDogeCArIE1hdGguY29zKGFuZ2xlKSAqIGRpc3QsXG4gICAgICAgIHk6IHkgKyBNYXRoLnNpbihhbmdsZSkgKiBkaXN0LFxuICAgICAgICBhbHBoYTogMCxcbiAgICAgICAgc2NhbGU6IDAuMSxcbiAgICAgICAgZHVyYXRpb246IFBoYXNlci5NYXRoLkJldHdlZW4oMzIwLCA2MjApLFxuICAgICAgICBlYXNlOiAnQ3ViaWMuZWFzZU91dCcsXG4gICAgICAgIG9uQ29tcGxldGU6ICgpID0+IHB0LmRlc3Ryb3koKSxcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3Bhd25GbG9hdGluZ1RleHQoeDogbnVtYmVyLCB5OiBudW1iZXIsIHRleHQ6IHN0cmluZywgY29sb3I6IHN0cmluZyk6IHZvaWQge1xuICAgIGNvbnN0IHQgPSB0aGlzLmFkZFxuICAgICAgLnRleHQoeCwgeSwgdGV4dCwge1xuICAgICAgICBmb250RmFtaWx5OiAnU2lsa3NjcmVlbiwgbW9ub3NwYWNlJyxcbiAgICAgICAgZm9udFNpemU6ICcxNHB4JyxcbiAgICAgICAgY29sb3IsXG4gICAgICAgIHN0cm9rZTogJyMxMjE2MzQnLFxuICAgICAgICBzdHJva2VUaGlja25lc3M6IDQsXG4gICAgICB9KVxuICAgICAgLnNldE9yaWdpbigwLjUsIDAuNSlcbiAgICAgIC5zZXREZXB0aCgyMik7XG5cbiAgICB0aGlzLnR3ZWVucy5hZGQoe1xuICAgICAgdGFyZ2V0czogdCxcbiAgICAgIHk6IHkgLSA0MixcbiAgICAgIGFscGhhOiAwLFxuICAgICAgZHVyYXRpb246IDc1MCxcbiAgICAgIGVhc2U6ICdDdWJpYy5lYXNlT3V0JyxcbiAgICAgIG9uQ29tcGxldGU6ICgpID0+IHQuZGVzdHJveSgpLFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBzeW5jVUkoKTogdm9pZCB7XG4gICAgdGhpcy51aS5zeW5jKHRoaXMuZ2V0U25hcHNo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VSxDQUFDLGVBQTRCO0FBQ3JDLHlDQUErQixVQUFVO0FBQ3pDLHFCQUFXLE9BQU8saUJBQWlCLG9CQUFvQixDQUFDLE1BQU07QUFDNUQsY0FBRSxlQUFlO0FBQUEsVUFDbkIsQ0FBQztBQUFBLFFBQ0g7QUFBQSxNQUNGO0FBQUEsTUFDQSxPQUFPLENBQUMsV0FBVyxTQUFTO0FBQUEsSUFDOUI7QUFFQSxXQUFPLElBQUksZUFBQUEsUUFBTyxLQUFLLE1BQU07QUFDN0IsU0FBSyxTQUFTLElBQUksU0FBUyxLQUFLO0FBQ2hDLFNBQUssU0FBUyxJQUFJLE1BQU0sRUFBRTtBQUMxQixTQUFLLFNBQVMsSUFBSSxnQkFBZ0IsS0FBSztBQUV2QyxVQUFNLGdCQUE4QjtBQUFBLE1BQ2xDLFFBQVE7QUFBQSxNQUNSLE9BQU87QUFBQSxNQUNQLFdBQVc7QUFBQSxNQUNYLFlBQVk7QUFBQSxNQUNaLFdBQVc7QUFBQSxNQUNYLFVBQVU7QUFBQSxNQUNWLFFBQVE7QUFBQSxNQUNSLE9BQU87QUFBQSxNQUNQLFlBQVk7QUFBQSxNQUNaLFlBQVk7QUFBQSxNQUNaLFlBQVk7QUFBQSxNQUNaLE9BQU87QUFBQSxNQUNQLFFBQVEsRUFBRSxHQUFHLEdBQUcsR0FBRyxFQUFFO0FBQUEsSUFDdkI7QUFFQSxXQUFPLE9BQU87QUFBQSxNQUNaLElBQUksUUFBc0I7QUFDeEIsZUFBTyxTQUFTLEdBQUcsWUFBWSxLQUFLLEVBQUUsR0FBRyxlQUFlLFdBQVcsZ0JBQWdCO0FBQUEsTUFDckY7QUFBQSxNQUNBLElBQUksU0FBdUI7QUFDekIsWUFBSSxDQUFDLEtBQU07QUFDWCxjQUFNLFFBQVEsS0FBSyxJQUFJLEdBQUcsS0FBSyxNQUFNLFVBQVUsRUFBRSxDQUFDO0FBQ2xELGNBQU0sS0FBSyxNQUFPO0FBQ2xCLFlBQUksTUFBTSxZQUFZLElBQUk7QUFDMUIsaUJBQVMsSUFBSSxHQUFHLElBQUksT0FBTyxLQUFLO0FBQzlCLGlCQUFPO0FBQ1AsZUFBSyxLQUFLLEtBQUssRUFBRTtBQUFBLFFBQ25CO0FBQUEsTUFDRjtBQUFBLE1BQ0EsUUFBYztBQUNaLHFCQUFhO0FBQUEsTUFDZjtBQUFBLE1BQ0EsUUFBYztBQUNaLGNBQU0sS0FBSyxNQUFNO0FBQUEsTUFDbkI7QUFBQSxNQUNBLFNBQWU7QUFDYixjQUFNLEtBQUssS0FBSztBQUFBLE1BQ2xCO0FBQUEsTUFDQSxxQkFBOEI7QUFDNUIsZUFBTyxTQUFTLEdBQUcsbUJBQW1CLEtBQUs7QUFBQSxNQUM3QztBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBRUEsWUFBVTsiLAogICJuYW1lcyI6IFsiaW1wb3J0X3BoYXNlciIsICJQaGFzZXIiLCAiaW1wb3J0X3BoYXNlciIsICJQaGFzZXIiLCAicyIsICJQaGFzZXIiXQp9Cg==
