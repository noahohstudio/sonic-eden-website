/*
  Unmute: the sound.

  Plays the producer's track (track/, set in index.html) on a loop, and listens to it.

  - Loading: the file is downloaded and decoded as soon as the page opens, so a click doesn't wait on the network.
  - Where: given the track's grid (its tempo, where its beats fall, where to land and what to loop, all measured
    once, offline: index.html), it lands on the drop and loops whole bars. Without one, it measures the tempo and
    beats itself, from the lows, and plays the whole track from the top.
  - Levels: while it plays, levels() says how loud its lows, middles and highs are right now, from the sound itself.

  Sound(url, grid) makes it; ready resolves once the track is decoded (and measured); start() fades it in LEAD from
  now, returning when it lands; stop() fades it out; beat() says how many beats into the track it is.
*/
(function () {
  "use strict";

  const LOUD = 0.9; // the level once it's on
  const LEAD = 0.08; // s from a click to the track starting, to schedule it cleanly

  const LOW_RATE = 11025;

  // The track's lows on their own (below 150 Hz), rendered offline at a low rate: the kick and the bass
  async function lowsOf(buffer) {
    const offline = new OfflineAudioContext(1, Math.ceil(buffer.duration * LOW_RATE), LOW_RATE);
    const source = offline.createBufferSource();
    source.buffer = buffer;
    const low = offline.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 150;
    source.connect(low);
    low.connect(offline.destination);
    source.start();
    return (await offline.startRendering()).getChannelData(0);
  }

  // The track on its own at a low rate, whole or through a filter (for its dips, below)
  async function bandOf(buffer, type = null, hz = 0) {
    const offline = new OfflineAudioContext(1, Math.ceil(buffer.duration * LOW_RATE), LOW_RATE);
    const source = offline.createBufferSource();
    source.buffer = buffer;
    let into = offline.destination;
    if (type) {
      const f = offline.createBiquadFilter();
      f.type = type;
      f.frequency.value = hz;
      f.connect(offline.destination);
      into = f;
    }
    source.connect(into);
    source.start();
    return (await offline.startRendering()).getChannelData(0);
  }

  // The track's quick dips inside its sections (Noah, Nov 17: "subtle moments when the music fades very slightly, very
  // quickly, and then drops one more time ... When the chorus is playing, sometimes it'll quickly swipe out and then
  // come back in"), sixteenth by sixteenth against the two beats before: a cut, where the whole mix falls below 62% for
  // a moment, and a swipe, where its top end falls below half for at least three sixteenths (a filter sweeping it away)
  // and no more than two beats. Each: where it starts and where the music comes back, in beats, and how deep it went.
  function dipsOf(whole, high, tempo) {
    const step = tempo.beat / 4;
    const count = Math.floor((whole.length / LOW_RATE - tempo.phase) / step);
    const energy = (data) => {
      const e = new Float32Array(count);
      for (let q = 0; q < count; q++) {
        const from = Math.round((tempo.phase + q * step) * LOW_RATE), to = Math.round((tempo.phase + (q + 1) * step) * LOW_RATE);
        let sum = 0;
        for (let i = from; i < to; i++) sum += data[i] * data[i];
        e[q] = Math.sqrt(sum / Math.max(1, to - from));
      }
      return e;
    };
    const ew = energy(whole), eh = energy(high);
    const peak = Math.max(...ew);
    const found = [];
    const scan = (e, under, back, least, most, weight) => {
      for (let q = 8; q < count - 1; q++) {
        let ref = 0;
        for (let k = q - 8; k < q; k++) ref += e[k];
        ref /= 8;
        let wref = 0;
        for (let k = q - 8; k < q; k++) wref += ew[k];
        if (wref / 8 < 0.2 * peak || !(e[q] < under * ref && e[q - 1] >= under * ref)) continue;
        let r = q, low = 1;
        while (r < count && e[r] < back * ref && r - q < most) low = Math.min(low, e[r++] / ref);
        if (r - q >= least && r - q < most && r < count) found.push({ at: q / 4, back: r / 4, depth: (1 - low) * weight });
      }
    };
    scan(ew, 0.62, 0.8, 1, 8, 1);
    scan(eh, 0.5, 0.75, 3, 9, 0.7);
    found.sort((a, b) => a.at - b.at);
    // Overlapping ones are one
    const dips = [];
    for (const d of found) {
      const last = dips[dips.length - 1];
      if (last && d.at <= last.back) {
        last.back = Math.max(last.back, d.back);
        last.depth = Math.max(last.depth, d.depth);
      } else dips.push({ ...d });
    }
    return dips;
  }

  // How hard each beat of the track hits, 0 (its quietest stretches) to 1 (its drops), from the loudness of its lows
  // over the beat. Rises at once when a drop lands, and falls away over a couple of beats.
  function liftOf(data, tempo) {
    const loud = [];
    for (let b = 0; ; b++) {
      const from = Math.round((tempo.phase + b * tempo.beat) * LOW_RATE);
      const to = Math.round((tempo.phase + (b + 1) * tempo.beat) * LOW_RATE);
      if (to > data.length) break;
      let sum = 0;
      for (let i = from; i < to; i++) sum += data[i] * data[i];
      loud.push(Math.sqrt(sum / (to - from)));
    }
    const sorted = [...loud].sort((x, y) => x - y);
    const quiet = sorted[Math.floor(sorted.length * 0.2)];
    const full = sorted[Math.floor(sorted.length * 0.9)];
    const lift = new Float32Array(loud.length);
    const hit = new Float32Array(loud.length); // the same, beat by beat, without the hold
    let held = 0;
    loud.forEach((v, b) => {
      const now = Math.min(1, Math.max(0, (v - quiet) / Math.max(1e-6, full - quiet)));
      held = now > held ? now : held + (now - held) * 0.4;
      lift[b] = held;
      hit[b] = now;
    });
    return { lift, hit };
  }

  // The track's tempo and its first beat, from how its lows rise and fall. Dance music keeps its kick steady, so the
  // strongest repeat between 90 and 180 beats a minute is the tempo, and the phase where the low peaks line up best
  // with it is where the beats fall.
  function measure(data) {
    const rate = LOW_RATE;

    // Loudness every 10 ms, then how much it rises (onsets)
    const hop = Math.round(rate * 0.01);
    const env = [];
    for (let i = 0; i + hop <= data.length; i += hop) {
      let sum = 0;
      for (let j = i; j < i + hop; j++) sum += data[j] * data[j];
      env.push(Math.sqrt(sum / hop));
    }
    const onset = env.map((v, i) => Math.max(0, v - (env[i - 1] ?? v)));

    // Tempo: the lag (in 10 ms frames) where onsets line up with themselves best
    let best = { bpm: 120, score: -1 };
    for (let bpm = 90; bpm <= 180; bpm += 0.25) {
      const lag = 6000 / bpm; // frames per beat
      let score = 0;
      for (let i = 0; i + lag * 4 < onset.length; i++) {
        const j = i + lag;
        const a = Math.floor(j), f = j - a;
        score += onset[i] * (onset[a] * (1 - f) + (onset[a + 1] ?? 0) * f);
      }
      if (score > best.score) best = { bpm, score };
    }
    // Prefer the dance-floor reading of an ambiguous tempo (62 is more likely 124)
    let bpm = best.bpm;
    if (bpm < 100) bpm *= 2;

    // Phase: where in the beat the onsets pile up
    const lag = 6000 / bpm;
    const slots = Math.round(lag);
    const pile = new Array(slots).fill(0);
    onset.forEach((v, i) => (pile[Math.round(i % lag) % slots] += v));
    const phase = (pile.indexOf(Math.max(...pile)) * 0.01) % (60 / bpm);
    return { bpm: Math.round(bpm * 10) / 10, beat: 60 / bpm, phase };
  }

  // The effects, between the track and the master: placeholders for the producer's own plugins (Noah: "The VST's
  // directly effect the audio you are hearing, but not in an overpowering way - they should have guardrails that dont
  // completely destroy the audio"). Every control runs 0 to 1, starts where it does nothing, and keeps to a range that
  // colors the music without wrecking it; each change glides, so nothing clicks; a limiter after them catches peaks.
  // - Grain: drive (a saturated copy, mixed in parallel), grain (a coarse, quantized copy, mixed in low), punch (a hard
  //   compressed copy, mixed in parallel, for density and hit). The level they add is trimmed back.
  // - Ether: a long, soft reverb, its lows kept out and its tail soft-clipped: size (how long), tone (how bright), clip
  //   (how hard the tail is clipped), mix (how much of it).
  function Effects(ctx) {
    const input = ctx.createGain(), output = ctx.createGain();
    const glide = (param, v) => param.setTargetAtTime(v, ctx.currentTime, 0.04);
    const curve = (f) => {
      const c = new Float32Array(2048);
      for (let i = 0; i < c.length; i++) c[i] = f((i / (c.length - 1)) * 2 - 1);
      return c;
    };

    // Grain
    const grainSum = ctx.createGain();
    const dry = ctx.createGain();
    input.connect(dry).connect(grainSum);
    const drivePre = ctx.createGain(), saturate = ctx.createWaveShaper(), driveWet = ctx.createGain();
    saturate.curve = curve((x) => Math.tanh(4 * x));
    saturate.oversample = "4x";
    input.connect(drivePre).connect(saturate).connect(driveWet).connect(grainSum);
    const crush = ctx.createWaveShaper(), crushWet = ctx.createGain();
    input.connect(crush).connect(crushWet).connect(grainSum);
    const squash = ctx.createDynamicsCompressor(), squashWet = ctx.createGain();
    squash.threshold.value = -32;
    squash.knee.value = 6;
    squash.ratio.value = 8;
    squash.attack.value = 0.004;
    squash.release.value = 0.14;
    input.connect(squash).connect(squashWet).connect(grainSum);
    const trim = ctx.createGain();
    grainSum.connect(trim);

    // Ether
    const etherSum = ctx.createGain(), etherDry = ctx.createGain();
    trim.connect(etherDry).connect(etherSum);
    const pre = ctx.createDelay(0.1);
    pre.delayTime.value = 0.028;
    const lowCut = ctx.createBiquadFilter();
    lowCut.type = "highpass";
    lowCut.frequency.value = 220;
    const bright = ctx.createBiquadFilter();
    bright.type = "lowpass";
    bright.Q.value = 0.5;
    const room = ctx.createConvolver();
    const clipPre = ctx.createGain(), clip = ctx.createWaveShaper(), clipPost = ctx.createGain();
    clip.curve = curve((x) => Math.tanh(3 * x) / Math.tanh(3));
    clip.oversample = "2x";
    const wet = ctx.createGain();
    trim.connect(pre).connect(lowCut).connect(room).connect(bright).connect(clipPre).connect(clip).connect(clipPost).connect(wet).connect(etherSum);
    etherSum.connect(output);

    // A reverb's tail: noise, two channels apart, swelling in and dying away over `seconds`, in one of three spaces:
    // a spring (a metallic flutter running through it), a plate (dense and bright), a hall (longer, slower to swell,
    // darker)
    const SPACES = ["spring", "plate", "hall"];
    const tail = (seconds, space) => {
      const hall = space === "hall", spring = space === "spring";
      const long = hall ? seconds * 1.35 : seconds;
      const rate = ctx.sampleRate, n = Math.floor(rate * long);
      const swell = hall ? 0.09 : 0.04, smooth = hall ? 6 : spring ? 3 : 1, flutter = Math.round(0.031 * rate);
      const ir = ctx.createBuffer(2, n, rate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < n; i++) {
          const t = i / rate;
          d[i] = (Math.random() * 2 - 1) * Math.exp((-6.9 * t) / long) * Math.min(1, t / swell);
        }
        if (spring) for (let i = flutter; i < n; i++) d[i] += 0.45 * d[i - flutter];
        if (smooth > 1) for (let i = n - 1; i >= smooth; i--) {
          let sum = 0;
          for (let j = 0; j < smooth; j++) sum += d[i - j];
          d[i] = sum / smooth;
        }
      }
      return ir;
    };
    // And the saturator's three shapes: soft (a smooth curve), hard (clipped flat), fold (folded back on itself)
    const SHAPES = {
      soft: (x) => Math.tanh(4 * x),
      hard: (x) => 0.9 * Math.max(-1, Math.min(1, 3 * x)),
      fold: (x) => 0.9 * Math.sin(4.2 * x),
    };

    const state = { drive: 0, grain: 0, punch: 0, size: 0.5, tone: 0.5, clip: 0.3, mix: 0 };
    const modes = { shape: "soft", space: "spring" };
    let levels = 0; // the grain's steps, as last drawn
    let roomSize = null, resizing = 0, swapping = 0; // (swapping: the timer swapping the tail in, while the wet is ducked)
    function apply() {
      const s = state;
      glide(drivePre.gain, 0.3 + 1.5 * s.drive); // into tanh(4x): warm, up to well saturated
      glide(driveWet.gain, 0.45 * s.drive);
      glide(crushWet.gain, 0.28 * s.grain);
      glide(squashWet.gain, 0.9 * s.punch);
      glide(trim.gain, 1 / (1 + 0.25 * s.drive + 0.12 * s.grain + 0.35 * s.punch));
      glide(bright.frequency, 2200 * Math.pow(6, s.tone)); // 2.2 to 13 kHz
      // (round 62: up to 6 times into the clip, from 3: a reverb's tail at music's level hardly reached the curve, so the
      // knob was barely heard; the level after it is held so the tail gets rougher, not louder)
      glide(clipPre.gain, 0.6 + 5.4 * s.clip);
      glide(clipPost.gain, 1 / Math.pow(0.6 + 5.4 * s.clip, 0.75));
      if (!swapping) glide(wet.gain, 0.42 * s.mix); // (mid-swap, the swap brings it back up)
      glide(etherDry.gain, 1 - 0.15 * s.mix);
      const steps = Math.round(48 - 40 * s.grain); // 48 levels, down to 8
      if (steps !== levels) {
        levels = steps;
        crush.curve = curve((x) => Math.round(x * steps) / steps);
      }
      // A new size needs a new tail: drawn once the knob rests, the reverb ducked while it's swapped
      const seconds = 1.4 + 4.2 * s.size; // 1.4 to 5.6 s
      if (roomSize === null) {
        room.buffer = tail(seconds, modes.space);
        roomSize = seconds;
      } else if (Math.abs(seconds - roomSize) > 0.05) retail(seconds);
    }
    function retail(seconds) {
      clearTimeout(resizing);
      clearTimeout(swapping);
      resizing = setTimeout(() => {
        wet.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
        swapping = setTimeout(() => {
          room.buffer = tail(seconds, modes.space);
          roomSize = seconds;
          swapping = 0;
          glide(wet.gain, 0.42 * state.mix);
        }, 90);
      }, 160);
    }
    apply();

    return {
      input,
      output,
      set(name, v) {
        if (!(name in state)) return;
        state[name] = Math.min(1, Math.max(0, v));
        apply();
      },
      get: (name) => state[name],
      // The panels' modes: the saturator's shape (soft, hard, fold) and the reverb's space (spring, plate, hall)
      mode(name, value) {
        if (name === "shape" && SHAPES[value]) {
          modes.shape = value;
          saturate.curve = curve(SHAPES[value]);
        } else if (name === "space" && SPACES.includes(value)) {
          modes.space = value;
          retail(1.4 + 4.2 * state.size);
        }
      },
    };
  }

  // `heard`: false plays it silently, everything still listening to it (the show, the levels, the beat), nothing out
  // of the speakers
  function Sound(url, grid = null, { heard = true } = {}) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    // Held still until the music is asked for: a running context sends silence through the device all the while, even
    // never played (round 56: lighter at rest); start() resumes it, stop() suspends it again once faded
    if (ctx.state === "running") ctx.suspend();
    // Play through a phone's speaker even when it's switched to silent, as a video would
    try {
      if (navigator.audioSession) navigator.audioSession.type = "playback";
    } catch {}

    // Before the effects, a low-pass that opens as the music builds into the drop, and stays open after
    const sweep = ctx.createBiquadFilter();
    sweep.type = "lowpass";
    sweep.frequency.value = 20000;
    sweep.Q.value = 0.9;

    const master = ctx.createGain();
    master.gain.value = 0;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.5;
    // Headroom: a track mastered loud fills the default range edge to edge, and every band reads full
    analyser.minDecibels = -85;
    analyser.maxDecibels = -12;
    // The effects feed the master; a limiter after it catches what they add
    const fx = Effects(ctx);
    sweep.connect(fx.input);
    fx.output.connect(master);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 4;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    master.connect(limiter);
    limiter.connect(analyser);
    const out = ctx.createGain();
    out.gain.value = heard ? 1 : 0;
    analyser.connect(out).connect(ctx.destination);

    let buffer = null;
    let tempo = null;
    let lift = null; // how hard each beat hits
    let hit = null;
    let dips = []; // its quick dips: { at, back, depth }
    let source = null;
    let started = 0; // ctx time it last landed
    let playing = false;
    let suspending = 0; // the timer that suspends the context once a stop has faded

    const ready = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`No track at ${url}`))))
      .then((bytes) => new Promise((resolve, reject) => ctx.decodeAudioData(bytes, resolve, reject)))
      .then(async (decoded) => {
        buffer = decoded;
        const lows = await lowsOf(decoded);
        tempo = grid ? { bpm: grid.bpm, beat: 60 / grid.bpm, phase: grid.phase } : measure(lows);
        ({ lift, hit } = liftOf(lows, tempo));
        dips = dipsOf(await bandOf(decoded), await bandOf(decoded, "highpass", 2500), tempo);
        return tempo;
      });

    // Levels from the sound: lows, middles, highs, each 0 to 1, rising fast and falling slowly. Each band is read
    // against its own recent average and peak, so what shows is the music moving (a kick, a clap, the hats) rather
    // than how loud it was mastered; it settles to any track within a few seconds.
    const bins = new Uint8Array(analyser.frequencyBinCount);
    const level = { low: 0, mid: 0, high: 0 };
    const usual = { low: 0.3, mid: 0.3, high: 0.2 };
    const peak = { low: 0.5, mid: 0.5, high: 0.4 };
    const band = (fromHz, toHz) => {
      const per = ctx.sampleRate / analyser.fftSize;
      const a = Math.max(1, Math.floor(fromHz / per));
      const b = Math.min(bins.length - 1, Math.ceil(toHz / per));
      let sum = 0;
      for (let i = a; i <= b; i++) sum += bins[i];
      return sum / ((b - a + 1) * 255);
    };
    function levels() {
      analyser.getByteFrequencyData(bins);
      const now = { low: band(30, 150), mid: band(250, 2000), high: band(4500, 12000) };
      for (const k of ["low", "mid", "high"]) {
        usual[k] += (now[k] - usual[k]) * 0.015;
        peak[k] = Math.max(now[k], peak[k] * 0.998, usual[k] + 0.05);
        const floor = usual[k] * 0.88;
        const v = Math.min(1, Math.max(0, (now[k] - floor) / (peak[k] - floor)));
        level[k] += (v - level[k]) * (v > level[k] ? 0.6 : 0.2); // up at once, down quickly: it follows the music closely
      }
      return level;
    }

    return {
      ctx,
      ready,
      fx,
      analyser, // what's heard, after the effects and the limiter

      LEAD,
      get tempo() {
        return tempo;
      },
      get playing() {
        return playing;
      },
      // Starts it LEAD from now. With a grid that has a drop, it starts a little before the drop and fades in from
      // silence so it arrives at full level exactly on the drop (Noah, Nov 16: "the music fades in before a big drop");
      // otherwise it comes straight in. Returns { at, drop }: when it starts and when the drop lands, in ctx time
      async start() {
        clearTimeout(suspending); // (a stop still fading mustn't suspend the context under this start)
        await ctx.resume();
        await ready;
        const now = ctx.currentTime, at = now + LEAD;
        // whatever is still sounding (a stop's fade) goes in 30 ms, not at once: no click (round 62)
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(master.gain.value, now);
        master.gain.linearRampToValueAtTime(0.0001, now + 0.03);
        source?.stop(now + 0.03);
        source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = grid?.loopStart ?? 0;
        source.loopEnd = grid?.loopEnd ?? buffer.duration;
        source.connect(sweep);
        source.start(at, grid?.start ?? 0);
        started = at;
        const drop = grid?.drop ? at + (grid.drop - grid.start) : at;
        sweep.frequency.cancelScheduledValues(ctx.currentTime);
        sweep.frequency.setValueAtTime(20000, ctx.currentTime);
        if (drop > at + 0.1) {
          // The build (Noah: "the intro could be slightly longer, with a more coherent and audible build up"): heard
          // from the start, 14 dB down after a quarter second's fade in, rising evenly to the ear (even in dB) to full
          // on the drop; and the low-pass opening from muffled, slowly and then faster, wide open as the drop lands
          const span = drop - at, N = 128;
          const level = new Float32Array(N), open = new Float32Array(N);
          for (let i = 0; i < N; i++) {
            const k = i / (N - 1);
            const fadeIn = Math.min(1, (k * span) / 0.25);
            level[i] = Math.max(0.0001, LOUD * Math.pow(10, (-14 * Math.pow(1 - k, 1.25)) / 20) * fadeIn);
            open[i] = 450 * Math.pow(20000 / 450, Math.pow(k, 1.6));
          }
          master.gain.setValueCurveAtTime(level, at, span);
          sweep.frequency.setValueCurveAtTime(open, at, span);
        } else {
          master.gain.setValueAtTime(0.0001, at);
          master.gain.linearRampToValueAtTime(LOUD, at + 0.03);
        }
        playing = true;
        return { at, drop };
      },
      stop() {
        if (!playing) return;
        playing = false;
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(master.gain.value, now);
        master.gain.linearRampToValueAtTime(0.0001, now + 0.6);
        const ending = source;
        clearTimeout(suspending);
        suspending = setTimeout(() => {
          if (playing) return;
          ending?.stop();
          ctx.suspend();
        }, 700);
      },
      // How long after the context plays a sound it's heard: its own processing and the device's output
      get latency() {
        return (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
      },
      // Where it is in the track, in beats from its first (whole and part), as it's heard, so the kicks, the show and
      // the camera land on the sound itself; null before it lands
      beat() {
        if (!tempo || !playing) return null;
        const t = ctx.currentTime - (ctx.baseLatency || 0) - (ctx.outputLatency || 0) - started;
        if (t < 0) return null;
        const from = grid?.start ?? 0;
        const a = grid?.loopStart ?? 0;
        const b = grid?.loopEnd ?? buffer.duration;
        let at = from + t;
        if (at >= b) at = a + ((at - b) % (b - a));
        return (at - tempo.phase) / tempo.beat;
      },
      levels,
      // Every beat's loudness (0 to 1), for looking ahead
      get dips() {
        return dips;
      },
      get hits() {
        return hit;
      },
      // How hard the music is hitting right now, 0 to 1: low in the grooves, high in the drops
      lift() {
        const b = this.beat();
        if (b === null || !lift) return 0;
        const i = Math.max(0, Math.min(lift.length - 1, Math.floor(b)));
        const f = b - Math.floor(b);
        return lift[i] + ((lift[Math.min(lift.length - 1, i + 1)] ?? lift[i]) - lift[i]) * f * f;
      },
    };
  }

  window.UnmuteSound = { Sound };
})();
