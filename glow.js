/*
  Unmute: the picture.

  The screen is thin plastic over a simple speaker module, lit from beneath, and the button is embossed into it
  (Noah, Nov 16: "an emboss thats built into the screen"; then "mimicking the effect where light shines through thin
  plastic ... Maybe the module of the screen is revealed? I've seen x-rays of iphones, and its cool seeing all the
  parts through, with different opacities ... simpler").

  - The surface is a height map, lit from the top left: a raised disc with a soft bevel and a shallow crown, catching a
    soft sheen on its upper edge, dark where it meets the surface, casting a shadow down and to the right that shortens
    as it's pressed. A simple speaker is engraved into it, shaded inside. Only a faint grain: enough to read as a
    material. This sheet is always in front (Noah: "The sheet infront of everything is crucial").
  - Beneath it, a simple speaker module, kept fine and flat: a speaker under the button (its basket, surround, magnet,
    voice coil and dust cap), four mounting tabs with screws in their posts, and a circuit board round it with a cutout
    for the speaker, two chips, small parts, traces and vias, two fine connectors, a flex cable off one edge and corner
    screws. Each part stops a different share of the light; the speaker no more than the rest.
  - Muted, the sheet looks solid. On, three colored lights wander beneath it (the page moves them; pink with the lows,
    orange with the middles, yellow with the highs), and a fourth, under the button, flashes on each kick. Wherever
    light reaches, it comes through the sheet as a tint and the module shows as soft silhouettes. The speaker's cone
    moves with the page's spring. The engraved icon glows with the heat.
  - Stage light, as a festival stage uses it (Noah: "flicker from the sides inwards through the transparent plastic and
    the components within, from the middle directly through the plastic to us"): beams from the left and right edges,
    sliding along them, each part throwing a short shadow away from them; a blinder of warm white from behind the
    button straight through to us; a strobe; and a blackout. The page decides when (index.html, the show).
  - The camera shakes, only just: the page says how far.

  heat(t) is the palette, shared with the page so its words take the same color.
*/
(function () {
  "use strict";

  // Rounded rectangles on a canvas, for browsers without them (before Safari 16, Firefox 112): the masks use them
  // throughout (round 62)
  if (typeof CanvasRenderingContext2D !== "undefined" && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r = 0) {
      r = Math.max(0, Math.min(Array.isArray(r) ? r[0] || 0 : r, Math.abs(w) / 2, Math.abs(h) / 2));
      this.moveTo(x + r, y);
      this.arcTo(x + w, y, x + w, y + h, r);
      this.arcTo(x + w, y + h, x, y + h, r);
      this.arcTo(x, y + h, x, y, r);
      this.arcTo(x, y, x + w, y, r);
      this.closePath();
    };
  }

  // The palette, round and round: pink, orange, yellow, amber, back to pink
  const STOPS = [
    [1.0, 0.24, 0.56], // pink
    [1.0, 0.42, 0.17], // orange
    [1.0, 0.85, 0.29], // yellow
    [1.0, 0.62, 0.11], // amber
  ];
  function heat(t) {
    const s = (((t % 1) + 1) % 1) * 4;
    const i = Math.floor(s);
    const f = s - i;
    const e = f * f * (3 - 2 * f);
    const a = STOPS[i], b = STOPS[(i + 1) % 4];
    return a.map((v, k) => v + (b[k] - v) * e);
  }

  // The speaker, simplified, as masks to engrave: a solid body (r), and its two sound waves (g, b), shown when it's on
  const BODY = "M3.6 9.6c0-.6.45-1.05 1.05-1.05h2.6l4.3-3.5c.7-.55 1.65-.06 1.65.82v12.26c0 .88-.95 1.37-1.65.82l-4.3-3.5h-2.6c-.6 0-1.05-.45-1.05-1.05z";
  const WAVES = ["M16 9.4a3.8 3.8 0 0 1 0 5.2", "M18.6 6.8a7.6 7.6 0 0 1 0 10.4"];
  function iconMasks(size) {
    const out = new Uint8Array(size * size * 4);
    const layer = document.createElement("canvas");
    layer.width = layer.height = size;
    const g = layer.getContext("2d", { willReadFrequently: true });
    const draw = (channel, paint) => {
      g.clearRect(0, 0, size, size);
      g.save();
      g.filter = `blur(${size * 0.0085}px)`; // a rounded wall to the cut, a little softer, nearer the button's own emboss
      // Centered on what shows when it's on: the body and its waves together
      g.translate(size / 2, size / 2);
      g.scale(size / 24, size / 24);
      g.translate(-11.4, -12);
      g.fillStyle = g.strokeStyle = "#fff";
      g.lineWidth = 2.1;
      g.lineCap = g.lineJoin = "round";
      paint(g);
      g.restore();
      const a = g.getImageData(0, 0, size, size).data;
      // (where the canvas's filter doesn't blur, Safari's: the same blur by hand, panels.js SoftBlur)
      const soft = SoftBlur.native ? null : SoftBlur.alpha(a, size, size, size * 0.0085);
      for (let i = 0; i < size * size; i++) out[i * 4 + channel] = soft ? soft[i] : a[i * 4 + 3];
    };
    draw(0, (g) => g.fill(new Path2D(BODY)));
    draw(1, (g) => g.stroke(new Path2D(WAVES[0])));
    draw(2, (g) => g.stroke(new Path2D(WAVES[1])));
    return out;
  }

  // The module beneath, as masks: how much each point stops the light, sharp (r) and spread as light spreads through
  // plastic (g), and the speaker's moving parts on their own (b), so the cone can move. The square spans 7 button radii,
  // centered on the button; drawn in button radii. Kept fine and flat (Noah, round 5: "too blocky or chunky ... too
  // much depth of field, and putting too much focus on the speaker"): depth only in how much each part stops, the
  // board and its copper faintest, the screws and their posts most; the speaker no stronger than the rest.
  const MODULE = 7;
  const SoftBlur = window.SoftBlur || { native: true, alpha: null }; // (panels.js; the canvas filter's blur, everywhere)
  const NO_TAPS = new Float32Array(16); // (no presses yet)
  let quality = 1; // how finely every canvas is drawn, 1 at first; the page lowers it if this device can't keep up
  // `plan` (with the views above and below): how far below the button the effects' middle is and how far above the
  // words' middle is, where the panels sit, in radii, how many radii to a px of the views' own drawings (px), and
  // whether the views' own modules fit (views: not on a narrow screen, where the panels stack). The masks then run up and
  // down past the button's square to cover them: 7 radii wide; `top` radii above the button's middle and `bottom` below.
  function moduleMasks(size, plan = null) {
    const R = size / MODULE;
    const VIEWS = plan && window.PanelModules ? window.PanelModules.VIEWS : null;
    // The backplane: side by side, or for the panels stacked on a narrow screen
    const backplane = VIEWS && (plan.stacked ? VIEWS.effectsStacked : VIEWS.effects);
    const top = plan && VIEWS ? Math.max(MODULE / 2, plan.above + (VIEWS.about.size[1] / 2 + 20) * plan.px) : MODULE / 2;
    const bottom = plan ? Math.max(MODULE / 2, plan.below + (backplane ? (backplane.size[1] / 2 + 30) * plan.px : MODULE / 2)) : MODULE / 2;
    const tall = Math.round(R * (top + bottom));
    const out = new Uint8Array(size * tall * 4);
    const layer = document.createElement("canvas");
    layer.width = size;
    layer.height = tall;
    const g = layer.getContext("2d");
    const shade = (a) => `rgba(255,255,255,${a})`;
    const circle = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); };
    const line = (points, w, a) => {
      g.beginPath();
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.lineWidth = w;
      g.strokeStyle = shade(a);
      g.stroke();
    };
    // A screw: its head, a cross cut in it, and the thin wall of the post it sits in
    const screw = (x, y, r, a) => {
      circle(x, y, r * 1.55);
      g.lineWidth = 0.016;
      g.strokeStyle = shade(a * 0.45);
      g.stroke();
      circle(x, y, r);
      g.fillStyle = shade(a);
      g.fill();
      g.save();
      g.globalCompositeOperation = "destination-out";
      line([[x - r * 0.55, y], [x + r * 0.55, y]], r * 0.22, 1);
      line([[x, y - r * 0.55], [x, y + r * 0.55]], r * 0.22, 1);
      g.restore();
    };
    // A connector: a thin housing and a row of fine pins along it
    const connector = (x, y, w, h, pins, a) => {
      g.beginPath();
      g.roundRect(x, y, w, h, 0.02);
      g.fillStyle = shade(a * 0.35);
      g.fill();
      g.lineWidth = 0.014;
      g.strokeStyle = shade(a);
      g.stroke();
      const along = w > h;
      for (let i = 0; i < pins; i++) {
        const f = (i + 0.5) / pins;
        if (along) line([[x + w * f, y + h * 0.28], [x + w * f, y + h * 0.72]], 0.016, a);
        else line([[x + w * 0.28, y + h * f], [x + w * 0.72, y + h * f]], 0.016, a);
      }
    };

    const via = (x, y) => {
      circle(x, y, 0.035);
      g.lineWidth = 0.014;
      g.strokeStyle = shade(0.45);
      g.stroke();
    };

    // More parts in the board's free space (Noah, Nov 16, on the components page: "Keep them all"), drawn the same
    // way: fine lines, each part stopping its own share of the light.
    // A shield can: a thin metal lid with a grid of small vents, its folded wall denser, a clip at each corner; under
    // it, seen through it, the chip it shields
    const shieldCan = (x, y) => {
      const w = 0.95, h = 0.84, x0 = x - w / 2, y0 = y - h / 2;
      g.beginPath();
      g.roundRect(x0, y0, w, h, 0.05);
      g.fillStyle = shade(0.14);
      g.fill();
      g.save();
      g.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) {
        circle(x0 + 0.105 + i * 0.123, y0 + 0.11 + j * 0.124, 0.02);
        g.fill();
      }
      g.restore();
      g.beginPath();
      g.roundRect(x0, y0, w, h, 0.05);
      g.lineWidth = 0.022;
      g.strokeStyle = shade(0.5);
      g.stroke();
      for (const [cx, cy] of [[x0, y0], [x0 + w, y0], [x0, y0 + h], [x0 + w, y0 + h]]) {
        g.beginPath();
        g.roundRect(cx - 0.04, cy - 0.04, 0.08, 0.08, 0.015);
        g.fillStyle = shade(0.42);
        g.fill();
      }
      bga(x, y, 0.56, 6);
    };
    // A ball grid array: the package, and the grid of solder balls under it (what an x-ray shows best), pin 1 marked
    const bga = (x, y, s, n) => {
      g.beginPath();
      g.roundRect(x - s / 2, y - s / 2, s, s, 0.03);
      g.fillStyle = shade(0.2);
      g.fill();
      const step = s / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        circle(x - s / 2 + step * (i + 0.5), y - s / 2 + step * (j + 0.5), step * 0.26);
        g.fillStyle = shade(0.55);
        g.fill();
      }
      g.save();
      g.globalCompositeOperation = "destination-out";
      g.beginPath();
      g.moveTo(x - s / 2, y - s / 2 + 0.09);
      g.lineTo(x - s / 2, y - s / 2);
      g.lineTo(x - s / 2 + 0.09, y - s / 2);
      g.closePath();
      g.fill();
      g.restore();
    };
    // A QFN: a square body, pads along all four sides and a large pad under its middle, a dot at pin 1
    const qfn = (x, y) => {
      const s = 0.46, x0 = x - s / 2, y0 = y - s / 2;
      g.beginPath();
      g.roundRect(x0, y0, s, s, 0.025);
      g.fillStyle = shade(0.36);
      g.fill();
      g.beginPath();
      g.roundRect(x - 0.12, y - 0.12, 0.24, 0.24, 0.015);
      g.fillStyle = shade(0.6);
      g.fill();
      for (let i = 0; i < 6; i++) {
        const f = -0.15 + i * 0.06;
        for (const [px, py, w, h] of [
          [x + f - 0.016, y0 - 0.02, 0.032, 0.07],
          [x + f - 0.016, y0 + s - 0.05, 0.032, 0.07],
          [x0 - 0.02, y + f - 0.016, 0.07, 0.032],
          [x0 + s - 0.05, y + f - 0.016, 0.07, 0.032],
        ]) {
          g.beginPath();
          g.roundRect(px, py, w, h, 0.008);
          g.fillStyle = shade(0.62);
          g.fill();
        }
      }
      g.save();
      g.globalCompositeOperation = "destination-out";
      circle(x0 + 0.07, y0 + 0.07, 0.022);
      g.fill();
      g.restore();
    };
    // A 0402 capacitor: a tiny body between two metal ends
    const cap0402 = (x, y, upright) => {
      const [w, h] = upright ? [0.05, 0.1] : [0.1, 0.05];
      g.beginPath();
      g.roundRect(x - w / 2, y - h / 2, w, h, 0.008);
      g.fillStyle = shade(0.3);
      g.fill();
      for (const e of [-1, 1]) {
        g.beginPath();
        if (upright) g.roundRect(x - w / 2, y + e * (h / 2 - 0.013) - 0.013, w, 0.026, 0.006);
        else g.roundRect(x + e * (w / 2 - 0.013) - 0.013, y - h / 2, 0.026, h, 0.006);
        g.fillStyle = shade(0.62);
        g.fill();
      }
    };
    // A power inductor: a square body, the copper winding inside it showing as a dense ring round its core, a terminal
    // at each end
    const inductor = (x, y) => {
      const s = 0.42;
      g.beginPath();
      g.roundRect(x - s / 2, y - s / 2, s, s, 0.07);
      g.fillStyle = shade(0.22);
      g.fill();
      circle(x, y, 0.13);
      g.lineWidth = 0.06;
      g.strokeStyle = shade(0.5);
      g.stroke();
      circle(x, y, 0.13);
      g.lineWidth = 0.008;
      g.strokeStyle = shade(0.7);
      g.stroke();
      circle(x, y, 0.05);
      g.fillStyle = shade(0.32);
      g.fill();
      for (const e of [-1, 1]) {
        g.beginPath();
        g.roundRect(x - 0.15, y + e * (s / 2 - 0.035) - 0.035, 0.3, 0.07, 0.015);
        g.fillStyle = shade(0.58);
        g.fill();
      }
    };
    // A crystal: a sealed can between two pads, the quartz blank inside it
    const crystal = (x, y) => {
      const w = 0.42, h = 0.2;
      g.beginPath();
      g.roundRect(x - w / 2, y - h / 2, w, h, 0.045);
      g.fillStyle = shade(0.26);
      g.fill();
      g.lineWidth = 0.012;
      g.strokeStyle = shade(0.42);
      g.stroke();
      g.beginPath();
      g.ellipse(x, y, 0.11, 0.055, 0, 0, Math.PI * 2);
      g.fillStyle = shade(0.42);
      g.fill();
      for (const e of [-1, 1]) {
        g.beginPath();
        g.roundRect(x + e * (w / 2 - 0.045) - 0.045, y - 0.075, 0.09, 0.15, 0.015);
        g.fillStyle = shade(0.6);
        g.fill();
      }
    };
    // A tantalum capacitor: a molded body, a metal end at each side, and the band that marks its plus end
    const tantalum = (x, y) => {
      const w = 0.32, h = 0.18;
      g.beginPath();
      g.roundRect(x - w / 2, y - h / 2, w, h, 0.03);
      g.fillStyle = shade(0.4);
      g.fill();
      for (const e of [-1, 1]) {
        g.beginPath();
        g.roundRect(x + e * (w / 2 - 0.03) - 0.03, y - h / 2 + 0.02, 0.06, h - 0.04, 0.01);
        g.fillStyle = shade(0.62);
        g.fill();
      }
      g.beginPath();
      g.roundRect(x - w / 2 + 0.08, y - h / 2, 0.035, h, 0.008);
      g.fillStyle = shade(0.6);
      g.fill();
    };
    // The speaker's two solder tabs on its basket, the two wires from them, sagging a little, and the 2-pin connector
    // they run to
    const speakerWires = () => {
      g.lineCap = "round";
      const pins = [[2.0, -0.055], [2.0, 0.055]];
      [-1, 1].forEach((e, i) => {
        const a = e * 0.12;
        g.save();
        g.rotate(a);
        g.beginPath();
        g.roundRect(1.16, -0.03, 0.2, 0.06, 0.015);
        g.fillStyle = shade(0.6);
        g.fill();
        g.restore();
        const sx = Math.cos(a) * 1.34, sy = Math.sin(a) * 1.34;
        g.beginPath();
        g.moveTo(sx, sy);
        g.bezierCurveTo(sx + 0.2, sy + e * 0.16, pins[i][0] - 0.28, pins[i][1] + e * 0.1, pins[i][0], pins[i][1]);
        g.lineWidth = 0.022;
        g.strokeStyle = shade(0.42);
        g.stroke();
      });
      g.beginPath();
      g.roundRect(1.94, -0.14, 0.26, 0.28, 0.03);
      g.fillStyle = shade(0.3);
      g.fill();
      g.lineWidth = 0.012;
      g.strokeStyle = shade(0.5);
      g.stroke();
      for (const [px, py] of pins) {
        g.beginPath();
        g.roundRect(px + 0.03, py - 0.022, 0.14, 0.044, 0.01);
        g.fillStyle = shade(0.6);
        g.fill();
      }
    };
    // A matched pair: two traces side by side from the shield can to the chip, one serpentine where they run along the
    // top, evening out their lengths, as fast signals need
    const pair = () => {
      g.lineCap = g.lineJoin = "round";
      for (const off of [-0.026, 0.026]) {
        const pts = [[-1.62, -1.42 + off], [-1.36, -1.75 + off]];
        let x = -0.55;
        pts.push([x, -1.75 + off]);
        for (let i = 0; i < 6; i++) {
          const up = i % 2 ? 0 : -0.13;
          pts.push([x, -1.75 + up + off], [x + 0.085, -1.75 + up + off]);
          x += 0.085;
          pts.push([x, -1.75 + off]);
        }
        pts.push([1.22, -1.75 + off], [1.5, -1.5 + off]);
        line(pts, 0.016, 0.4);
      }
    };
    // A fiducial: a small bare dot with a clear ring round it, for the machines that place the parts
    const fiducial = (x, y) => {
      circle(x, y, 0.03);
      g.fillStyle = shade(0.62);
      g.fill();
      circle(x, y, 0.075);
      g.lineWidth = 0.01;
      g.strokeStyle = shade(0.26);
      g.stroke();
    };

    // The board and what's on it
    function board() {
      g.lineCap = g.lineJoin = "round";
      g.beginPath();
      g.roundRect(-3.1, -2.2, 6.2, 4.4, 0.35);
      g.fillStyle = shade(0.13);
      g.fill();
      g.lineWidth = 0.03;
      g.strokeStyle = shade(0.3);
      g.stroke();
      g.save();
      g.globalCompositeOperation = "destination-out";
      circle(0, 0, 1.32);
      g.fill();
      g.restore();
      // Four mounting tabs, each with a screw
      for (const a of [45, 135, 225, 315]) {
        g.save();
        g.rotate((a * Math.PI) / 180);
        g.beginPath();
        g.roundRect(1.12, -0.17, 0.5, 0.34, 0.12);
        g.fillStyle = shade(0.42);
        g.fill();
        g.restore();
        const t = (a * Math.PI) / 180;
        screw(Math.cos(t) * 1.45, Math.sin(t) * 1.45, 0.09, 0.75);
      }
      // Two chips, with their pins
      const chip = (x, y, w, h, a) => {
        g.beginPath();
        g.roundRect(x, y, w, h, 0.04);
        g.fillStyle = shade(a);
        g.fill();
        for (let i = 0; i < 5; i++) {
          const px = x + (w * (i + 0.5)) / 5;
          line([[px, y - 0.08], [px, y]], 0.03, 0.5);
          line([[px, y + h], [px, y + h + 0.08]], 0.03, 0.5);
        }
      };
      chip(1.55, -1.92, 0.82, 0.55, 0.6);
      chip(-2.6, 0.62, 0.56, 0.56, 0.52);
      // Small parts
      for (const [x, y] of [[2.05, 0.55], [2.38, 0.55], [1.62, 1.62], [-1.5, 1.75]]) {
        circle(x, y, 0.11);
        g.fillStyle = shade(0.48);
        g.fill();
      }
      for (const [x, y] of [[2.0, 1.05], [2.0, 1.25], [-2.2, -0.5], [-2.2, -0.3], [0.9, 1.85]]) {
        g.beginPath();
        g.roundRect(x, y, 0.18, 0.09, 0.02);
        g.fillStyle = shade(0.45);
        g.fill();
      }
      // Traces, and a few vias where they pass through the board
      line([[1.03, -1.03], [1.35, -1.03], [1.65, -1.36]], 0.025, 0.38);
      line([[1.03, 1.03], [1.62, 1.03], [1.62, 1.5]], 0.025, 0.38);
      line([[-1.03, 1.03], [-1.03, 1.4], [-2.05, 1.4], [-2.32, 1.18]], 0.025, 0.38);
      line([[-1.03, -1.03], [-1.6, -1.6], [-1.85, -1.5]], 0.025, 0.38);
      for (let i = 0; i < 4; i++) line([[2.37, -1.82 + i * 0.1], [3.1, -1.82 + i * 0.1]], 0.022, 0.35);
      for (let i = 0; i < 3; i++) line([[-2.6, 0.75 + i * 0.12], [-3.1, 0.75 + i * 0.12]], 0.022, 0.35);
      for (const [x, y] of [[1.35, -1.03], [1.62, 1.03], [-2.05, 1.4], [-1.6, -1.6]]) via(x, y);
      // The flex cable off the right edge, from a fine connector; and one along the bottom
      connector(2.86, -1.98, 0.16, 0.56, 6, 0.55);
      g.beginPath();
      g.roundRect(3.0, -1.93, 0.6, 0.48, 0.05);
      g.fillStyle = shade(0.28);
      g.fill();
      connector(-0.62, 1.74, 1.24, 0.16, 12, 0.5);
      // Corner screws
      for (const [x, y] of [[-2.82, -1.92], [2.82, -1.92], [-2.82, 1.92], [2.82, 1.92]]) screw(x, y, 0.13, 0.7);
      // And the parts in the free space: a shield can over a processor, the matched pair from it, a QFN with its
      // capacitors, an inductor, a crystal, a tantalum capacitor, the speaker's wires to their connector, fiducials,
      // and stitching vias along the edges
      shieldCan(-2.08, -1.2);
      pair();
      qfn(1.95, -0.82);
      for (const y of [-1.0, -0.82, -0.64]) cap0402(2.33, y, true);
      cap0402(1.95, -0.47, false);
      inductor(2.62, -0.82);
      crystal(-2.62, -0.52);
      cap0402(-2.62, -0.33, false);
      tantalum(-1.95, 1.72);
      speakerWires();
      for (const [x, y] of [[-2.4, -1.98], [2.42, 1.98], [-2.45, 1.98]]) fiducial(x, y);
      for (let x = -1.3; x <= 1.31; x += 0.16) via(x, -2.08);
      for (let x = -1.35; x <= 2.3; x += 0.16) if (x < -0.7 || x > 0.7) via(x, 2.08);
      for (let y = -1.4; y <= 0.6; y += 0.16) via(-2.98, y);
      for (let y = -1.25; y <= 1.6; y += 0.16) via(2.98, y);
    }

    // The speaker: basket, surround, magnet, voice coil, dust cap; no stronger than the rest
    function speaker() {
      g.lineCap = "round";
      circle(0, 0, 1.22);
      g.lineWidth = 0.07;
      g.strokeStyle = shade(0.45);
      g.stroke();
      circle(0, 0, 1.05);
      g.lineWidth = 0.04;
      g.strokeStyle = shade(0.26);
      g.stroke();
      circle(0, 0, 0.6);
      g.fillStyle = shade(0.32);
      g.fill();
      circle(0, 0, 0.38);
      g.lineWidth = 0.05;
      g.strokeStyle = shade(0.5);
      g.stroke();
      circle(0, 0, 0.2);
      g.fillStyle = shade(0.22);
      g.fill();
      // Eight faint ribs across the cone
      for (let i = 0; i < 8; i++) {
        const t = (i * Math.PI) / 4 + Math.PI / 8;
        line([[Math.cos(t) * 0.64, Math.sin(t) * 0.64], [Math.cos(t) * 1.02, Math.sin(t) * 1.02]], 0.02, 0.12);
      }
    }

    // The platform under the effects (Noah, round 19: "The entire platform under the VST's, the gray screen, should
    // also have continuing modules from the initial button screen - wires should connect them together, but should be
    // slightly different designed modules"): a screen below, a wider board the two panels plug into, its corners cut
    // rather than rounded, with sections of its own (power at the left, a processor and a port at the right, a heatsink
    // along the bottom), and cables running up to the button's board
    const edges = (p) => {
      const panels = p.panels;
      return {
        L: Math.max(-3.4, Math.min(...panels.map((q) => q.x)) - 0.6),
        Rt: Math.min(3.4, Math.max(...panels.map((q) => q.x + q.w)) + 0.6),
        T: Math.min(...panels.map((q) => q.y)) - 0.75,
        Bm: Math.min(3.4, Math.max(...panels.map((q) => q.y + q.h)) + 0.6),
      };
    };
    function platform() {
      if (!plan) return;
      const { L, Rt, T, Bm } = edges(plan);
      const panels = plan.panels;
      g.save();
      g.translate(0, plan.below);
      g.lineCap = g.lineJoin = "round";
      const c = 0.22;
      g.beginPath();
      g.moveTo(L + c, T); g.lineTo(Rt - c, T); g.lineTo(Rt, T + c); g.lineTo(Rt, Bm - c);
      g.lineTo(Rt - c, Bm); g.lineTo(L + c, Bm); g.lineTo(L, Bm - c); g.lineTo(L, T + c); g.closePath();
      g.fillStyle = shade(0.15);
      g.fill();
      g.lineWidth = 0.03;
      g.strokeStyle = shade(0.32);
      g.stroke();
      // Mounting holes along its long edges
      for (let i = 0; i <= 4; i++) {
        const x = L + 0.3 + ((Rt - L - 0.6) * i) / 4;
        screw(x, T + 0.22, 0.085, 0.65);
        screw(x, Bm - 0.22, 0.085, 0.65);
      }
      // Where each panel sits: a printed outline, a standoff at each corner, the header it plugs into
      for (const p of panels) {
        g.beginPath();
        g.roundRect(p.x - 0.05, p.y - 0.05, p.w + 0.1, p.h + 0.1, 0.18);
        g.lineWidth = 0.014;
        g.strokeStyle = shade(0.34);
        g.stroke();
        for (const [x, y] of [[p.x + 0.18, p.y + 0.18], [p.x + p.w - 0.18, p.y + 0.18], [p.x + 0.18, p.y + p.h - 0.18], [p.x + p.w - 0.18, p.y + p.h - 0.18]]) screw(x, y, 0.07, 0.6);
        connector(p.x + p.w / 2 - 0.5, p.y + p.h - 0.45, 1.0, 0.14, 12, 0.5);
      }
      // The cables' connector at the top middle, and a bus from it along the top to each panel
      connector(-0.55, T + 0.1, 1.1, 0.16, 14, 0.58);
      for (let i = 0; i < 5; i++) {
        const y = T + 0.42 + i * 0.055, x0 = -0.3 + i * 0.15;
        for (const p of panels) {
          const x = p.x + p.w / 2 + (i - 2) * 0.06;
          line([[x0, T + 0.26], [x0, y], [x, y], [x, p.y]], 0.018, 0.36);
        }
        via(x0, y);
      }
      const my = (T + Bm) / 2;
      const left = Math.min(...panels.map((q) => q.x)), right = Math.max(...panels.map((q) => q.x + q.w));
      // Power, at the left: a jack at the edge, a regulator, two capacitors
      if (left - L > 0.35) {
        const x = (L + left) / 2;
        g.beginPath();
        g.roundRect(L - 0.04, my - 0.24, 0.36, 0.48, 0.05);
        g.fillStyle = shade(0.4);
        g.fill();
        circle(L + 0.16, my, 0.08);
        g.lineWidth = 0.02;
        g.strokeStyle = shade(0.6);
        g.stroke();
        for (const y of [my - 0.72, my + 0.72]) {
          circle(x, y, 0.13);
          g.fillStyle = shade(0.32);
          g.fill();
          circle(x, y, 0.13);
          g.lineWidth = 0.016;
          g.strokeStyle = shade(0.55);
          g.stroke();
        }
        g.beginPath();
        g.roundRect(x - 0.13, my - 1.22, 0.26, 0.2, 0.02);
        g.fillStyle = shade(0.45);
        g.fill();
        line([[L + 0.32, my], [x, my], [x, my - 0.59]], 0.022, 0.38);
        line([[x, my + 0.59], [x, my + 0.3], [left, my + 0.3]], 0.022, 0.38);
      }
      // At the right: a processor, its crystal, a port at the edge
      if (Rt - right > 0.35) {
        const x = (right + Rt) / 2;
        qfn(x, my - 0.65);
        crystal(x, my + 0.1);
        g.beginPath();
        g.roundRect(Rt - 0.3, my + 0.55, 0.34, 0.2, 0.09);
        g.fillStyle = shade(0.45);
        g.fill();
        line([[x, my - 0.4], [x, my - 0.1]], 0.02, 0.36);
        line([[right, my - 0.65], [x - 0.25, my - 0.65]], 0.02, 0.36);
        line([[Rt - 0.3, my + 0.65], [right, my + 0.65]], 0.02, 0.36);
      }
      // Along the bottom: a heatsink, its fins
      const bottom = Math.max(...panels.map((q) => q.y + q.h));
      if (Bm - bottom > 0.45) {
        const y = bottom + 0.08, h = Bm - bottom - 0.42;
        g.beginPath();
        g.roundRect(-0.9, y, 1.8, h, 0.03);
        g.lineWidth = 0.018;
        g.strokeStyle = shade(0.42);
        g.stroke();
        for (let x = -0.84; x <= 0.85; x += 0.085) line([[x, y + 0.03], [x, y + h - 0.03]], 0.012, 0.3);
      }
      g.restore();
    }
    // The cables from the button's board, off its lower edge, down to the platform's connector: a flat ribbon, and
    // three round wires sagging a little
    function cables() {
      if (!plan) return;
      const { T } = edges(plan);
      const end = plan.below + T + 0.18, top = 1.9, mid = (top + end) / 2;
      g.lineCap = "round";
      const ribbon = new Path2D();
      ribbon.moveTo(-0.32, top);
      ribbon.bezierCurveTo(-0.32, mid, -0.45, mid, -0.45, end);
      ribbon.lineTo(0.45, end);
      ribbon.bezierCurveTo(0.45, mid, 0.32, mid, 0.32, top);
      ribbon.closePath();
      g.fillStyle = shade(0.16);
      g.fill(ribbon);
      for (let i = 0; i < 8; i++) {
        const f = (i + 0.5) / 8, a = -0.32 + 0.64 * f, b = -0.45 + 0.9 * f;
        g.beginPath();
        g.moveTo(a, top);
        g.bezierCurveTo(a, mid, b, mid, b, end);
        g.lineWidth = 0.012;
        g.strokeStyle = shade(0.32);
        g.stroke();
      }
      for (const [x0, x1, sag] of [[-1.25, -0.52, -0.7], [-1.1, -0.5, -0.45], [1.2, 0.5, 0.6]]) {
        g.beginPath();
        g.moveTo(x0, 2.2);
        g.bezierCurveTo(x0 + sag, mid, x1 + sag * 0.4, end - 0.6, x1, end);
        g.lineWidth = 0.045;
        g.strokeStyle = shade(0.42);
        g.stroke();
      }
    }

    // The views' own modules (Noah asked the 3D session for them; panels.js, VIEWS): the backplane behind the effects a
    // screen below, which the panels stand on, and a quieter board behind the words a screen above, each drawn round its
    // view's middle at the panels' own scale, their flexes run on to the button's board. Without them, or on a narrow
    // screen, the stand-in platform below, and cables up to it
    function views() {
      if (!plan) return;
      if (!backplane) {
        cables();
        platform();
        return;
      }
      const kit = window.PanelModules.Kit;
      // `drawing` is drawn round the view's middle; `V` holds the flex's end
      const at = (dy, V, flexTo, drawing = V) => {
        g.save();
        g.translate(0, dy);
        g.scale(plan.px, plan.px);
        const was = V.flexTo;
        V.flexTo = flexTo;
        drawing.fixed(kit(g));
        drawing.moving(kit(g));
        V.flexTo = was;
        g.restore();
      };
      // The backplane with the panels' own boards standing on it, in their slots (Noah: the panels "should be just as
      // transparent as the button, as everything else, so that they fall under the effect as well"), so the light
      // beneath reads through them as it does everywhere else; its flex up into the button board's lower connector
      const layered = window.PanelModules.layered ? window.PanelModules.layered(backplane) : backplane;
      at(plan.below, backplane, (1.92 - plan.below) / plan.px, layered);
      at(-plan.above, VIEWS.about, (plan.above - 2.1) / plan.px); // and the words' down to its upper edge
      // and the boards joined across the gaps between the screens
      bridge(2.2, plan.below - (backplane.size[1] / 2) * plan.px, 1);
      bridge(-2.2, -plan.above + (VIEWS.about.size[1] / 2) * plan.px, 0.6);
    }

    // The boards joined across the gaps between the screens, more than by the one flex (Noah, round 51: "when the glow
    // is doing its thing, and I scroll across pages, theres almost a disconnect. I think its because of the modules
    // disconnecting underneath. Can we add more wires and whatnot that connect each together?"): a second ribbon with
    // its connectors, round wires sagging a little (one through a ferrite bead), and a cable tie (the twisted pair went
    // in round 55: "remove the chain component between modules - it doesnlt look right"), each
    // running a little onto both boards as if plugged in, so the module carries on unbroken from one screen to the next.
    // From the button's board's edge `from` to the other board's edge `to` (radii, y down); `much`, how many of them
    function bridge(from, to, much) {
      const dir = Math.sign(to - from) || 1;
      const y0 = from - 0.3 * dir, y1 = to + 0.3 * dir, mid = (y0 + y1) / 2;
      g.lineCap = g.lineJoin = "round";
      const run = (x0, x1, bow = 0) => {
        g.beginPath();
        g.moveTo(x0, y0);
        g.bezierCurveTo(x0 + bow, mid - 0.2 * dir, x1 + bow, mid + 0.2 * dir, x1, y1);
      };
      // a ribbon left of the middle: its body, its traces, a connector at each end, and a tie across it
      const ribbon = (x0, x1, w, n) => {
        const p = new Path2D();
        p.moveTo(x0 - w / 2, y0);
        p.bezierCurveTo(x0 - w / 2, mid, x1 - w / 2, mid, x1 - w / 2, y1);
        p.lineTo(x1 + w / 2, y1);
        p.bezierCurveTo(x1 + w / 2, mid, x0 + w / 2, mid, x0 + w / 2, y0);
        p.closePath();
        g.fillStyle = shade(0.22);
        g.fill(p);
        for (let i = 0; i < n; i++) {
          const f = ((i + 0.5) / n - 0.5) * w;
          g.beginPath();
          g.moveTo(x0 + f, y0);
          g.bezierCurveTo(x0 + f, mid, x1 + f, mid, x1 + f, y1);
          g.lineWidth = 0.016;
          g.strokeStyle = shade(0.42);
          g.stroke();
        }
        for (const [x, y] of [[x0, y0], [x1, y1]]) {
          g.beginPath();
          g.roundRect(x - w / 2 - 0.05, y - 0.07, w + 0.1, 0.14, 0.03);
          g.fillStyle = shade(0.58);
          g.fill();
        }
        const tx = (x0 + x1) / 2;
        g.beginPath();
        g.roundRect(tx - w / 2 - 0.06, mid - 0.03, w + 0.12, 0.06, 0.02);
        g.fillStyle = shade(0.55);
        g.fill();
      };
      ribbon(-1.85, -2.15, 0.5, 8);
      if (much > 0.8) ribbon(1.05, 1.25, 0.3, 5);
      // round wires
      for (const [x0, x1, bow] of [[-2.75, -2.6, -0.35], [2.2, 2.5, 0.3], [2.55, 2.85, 0.45]].slice(0, much > 0.8 ? 3 : 2)) {
        run(x0, x1, bow);
        g.lineWidth = 0.06;
        g.strokeStyle = shade(0.56);
        g.stroke();
      }
      // a ferrite bead on the first right-hand wire, halfway
      g.beginPath();
      g.roundRect(2.35 + 0.3 * 0.5 - 0.09, mid - 0.16, 0.18, 0.32, 0.06);
      g.fillStyle = shade(0.62);
      g.fill();
    }

    // Each channel is drawn sharp, then blurred once as a whole (blurring every shape as it's drawn took seconds)
    const soft = document.createElement("canvas");
    soft.width = size;
    soft.height = tall;
    const sg = soft.getContext("2d", { willReadFrequently: true });
    const paint = (channel, draw, blur) => {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, size, tall);
      g.setTransform(R, 0, 0, R, size / 2, R * top);
      draw();
      sg.clearRect(0, 0, size, tall);
      sg.filter = blur ? `blur(${blur}px)` : "none";
      sg.drawImage(layer, 0, 0);
      sg.filter = "none";
      const a = sg.getImageData(0, 0, size, tall).data;
      // (where the canvas's filter doesn't blur, Safari's: the same blur by hand, panels.js SoftBlur; without it the
      // plastic's spread and the parts' softness were lost on the iPhone, its picture plain and sharp)
      const soft = !SoftBlur.native && blur ? SoftBlur.alpha(a, size, tall, blur) : null;
      for (let i = 0; i < size * tall; i++) out[i * 4 + channel] = soft ? soft[i] : a[i * 4 + 3];
    };
    paint(0, () => { board(); views(); }, size * 0.0012);
    paint(1, () => { board(); speaker(); views(); }, size * 0.012);
    paint(2, speaker, size * 0.0015);
    return { data: out, width: size, height: tall, top };
  }

  // The masks are drawn once and shared by every canvas that shows them (three: the screen, and the sharp ones over the
  // button and the panels), not drawn again by each; each took about a tenth of a second (round 54: "Is the site
  // heavy? ... as lightweight as posisble")
  const drawn = { icon: {}, module: { key: null, masks: null } };
  const iconOnce = (size) => (drawn.icon[size] ||= iconMasks(size));
  const moduleOnce = (size, plan, key) => {
    if (drawn.module.key !== key) drawn.module = { key, masks: moduleMasks(size, plan) };
    return drawn.module.masks;
  };

  const VERTEX = `
    attribute vec2 p;
    void main() { gl_Position = vec4(p, 0.0, 1.0); }
  `;

  const FRAGMENT = `
    #ifdef DERIVATIVES
    #extension GL_OES_standard_derivatives : enable
    #endif
    precision highp float;
    uniform vec2 uC;
    uniform float uTime, uR, uIconS, uDpr, uDome, uDome0, uDeep, uGlow, uIconOn, uIconGlow, uLift, uLow, uMid, uHigh;
    uniform float uModS, uModH, uModTop, uCone, uCore; // the module's masks: wide, tall, and their top above the button's middle, device px
    uniform float uBelow;     // where the second set of lights is: under the effects below (+) or the words above (-), device px
    uniform float uDown, uUp; // where the effects' middle is below the button's, and the words' above it, device px (round 51)
    uniform vec3 uLights;     // how bright the pink, orange and yellow lights beneath are
    uniform vec2 uWash[3];    // and where they are, in radii from the button's middle
    uniform vec4 uSpark[10];   // small flickers beneath: where (radii), how strong, what color (along the palette)
    uniform vec4 uTap[4];      // and the hand's own, where it pressed: the same, but once, where it was (not under every screen)
    uniform vec2 uSide;       // the side beams, left and right
    uniform vec4 uSideAim;    // where each sits on its edge and where it aims, in radii up from the middle (left, right)
    uniform vec3 uSideHue;    // their color
    uniform float uBlind, uStrobe, uBlack, uW; // a blinder, a strobe, the blackout, the canvas width
    uniform vec2 uShake;      // the camera's shake, device px
    uniform vec2 uOffset;     // where this canvas sits on the screen, device px from the bottom left
    uniform vec4 uSkip;       // a part of this canvas another covers, left to it (device px: left, bottom, right, top)
    uniform vec4 uSkip2;      // and a second (the panels' sharp canvas)
    uniform sampler2D uIcon, uModule;
    // The effects' panels and their knobs, raised from the sheet as the button is (round 32): each panel's middle (from
    // the button's, device px, y up) and half its width and height; each knob's middle, radius, and how far it's turned
    // (radians, clockwise from the top); the panels' scale on the screen, device px to their px; and a box round them
    // all, past which there's nothing raised to work out
    uniform vec4 uPanel[2];
    uniform vec4 uKnob[8];
    uniform float uUnit;
    uniform vec4 uRaisedBox;
    uniform float uKnobGlow;  // and the light under each knob, as under the button
    uniform float uPanelGlow; // and the light inside each panel, as in the button (round 36)
    uniform float uPanelCore; // and the one under each panel's middle that flashes on the kick, as the button's (round 37)

    const vec3 LIGHT = vec3(-0.45, 0.55, 0.70); // from the top left (y is up here)
    const float MODULE = ${MODULE.toFixed(1)};

    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec3 heat(float t) {
      vec3 pink = vec3(1.0, 0.24, 0.56), orange = vec3(1.0, 0.42, 0.17);
      vec3 yellow = vec3(1.0, 0.85, 0.29), amber = vec3(1.0, 0.62, 0.11);
      float s = fract(t) * 4.0;
      if (s < 1.0) return mix(pink, orange, smoothstep(0.0, 1.0, s));
      if (s < 2.0) return mix(orange, yellow, smoothstep(0.0, 1.0, s - 1.0));
      if (s < 3.0) return mix(yellow, amber, smoothstep(0.0, 1.0, s - 2.0));
      return mix(amber, pink, smoothstep(0.0, 1.0, s - 3.0));
    }
    // Colored light through the plastic tints it (added light would only wash out to white)
    vec3 tint(vec3 col, vec3 hue, float amount) {
      return mix(col, col * mix(vec3(1.0), hue, 0.72) + hue * 0.05, clamp(amount, 0.0, 1.0));
    }

    // The disc's profile by distance from its middle: a plateau, a soft bevel, a shallow crown. (Round 11 tried a
    // steep molded side; its dark edge killed the effect: Noah, "assisting our prior design, not revamping it")
    float plateau(float r) { return 1.0 - smoothstep(uR * 0.84, uR * 1.03, r); }
    float disc(float r) { return plateau(r) * (1.0 + 0.08 * (1.0 - min(1.0, r * r / (uR * uR)))); }

    // The panels and knobs: the same plastic pushed up (Noah, round 32: "The embossing of the VSTs should look more like
    // the button itself ... a soft plastic look that is illuminated by the glow ... depth to them, just like the
    // modules"). A panel is a plateau with rounded corners and a short bevel all round, crisper and taller than the
    // button's soft one (Noah, round 33: "the emboss of the VSTs could be sharper than the smooth emboss of the button -
    // it needs to feel like it stands a little taller"), so the light from the top left catches its upper left face
    // and leaves its lower right one in shade; a knob is a cap standing on it, taller and with a steeper side than the
    // button's soft profile (Noah, round 34: "the knobs could be sharper too. They need to feel like they are on a
    // swivel"), a fine gap round its foot where it turns in the panel, and its dimple pressed in where it's turned. Returns the height (device px), how much thicker the plastic is here (it lets less
    // of the light through), and how near the foot of a rise this is (dark where it meets the surface)
    const float PANEL_TALL = 12.0; // the panels' px
    float box(vec2 q, vec2 half_, float round_) {
      vec2 a = abs(q) - half_ + round_;
      return length(max(a, 0.0)) + min(max(a.x, a.y), 0.0) - round_;
    }
    // (round 35: every knob as tall as the others, with the same bevel and the same size of dimple, whatever its size,
    // and a thinner gap round its foot: Noah, "The bottom knobs could look as tall as the top ones, and have similar
    // indent sizes"; "The swivel effect is nice, but a little too strong right now. It could be thinner")
    const float KNOB_TALL = 8.0; // the panels' px
    // The panels alone, for their shadow: how high they stand at d
    float panels(vec2 d) {
      float h = 0.0;
      for (int i = 0; i < 2; i++) {
        vec4 P = uPanel[i];
        if (P.z < 1.0) continue;
        h = max(h, PANEL_TALL * uUnit * (1.0 - smoothstep(-13.0 * uUnit, 2.0 * uUnit, box(d - P.xy, P.zw, 30.0 * uUnit))));
      }
      return h;
    }
    vec4 relief(vec2 d) {
      float h = 0.0, thick = 0.0, foot = 0.0, panel = 0.0;
      for (int i = 0; i < 2; i++) {
        vec4 P = uPanel[i];
        if (P.z < 1.0) continue;
        float sd = box(d - P.xy, P.zw, 30.0 * uUnit);
        float up = 1.0 - smoothstep(-13.0 * uUnit, 2.0 * uUnit, sd);
        panel = max(panel, PANEL_TALL * uUnit * up);
        // jelly: at its edges it lets the light through nearly as the bare sheet does (round 36); toward its middle the
        // plastic is much denser, milkier, holding the light back as the button's disc does, so the glow lives round its
        // edges and comes through the middle only when the core flashes (round 37: "a little more subtance to their
        // centers"; round 39: "the glow being everywhere on the VSTs is a little harsh ... reintroducing substance and
        // resistance to glows in certain areas")
        // (round 40: "The denseness could be stronger"; round 41: "the transition from denser material to more
        // transparent material is ugly ... much subtler and smoother"): by distance from its middle, measured as a
        // rounded square (a superellipse), not from its nearest edge, whose bands met in creases running in from the
        // corners; densest at the middle and thinning smoothly over the whole panel to nothing at its edge, a cushion
        vec2 q = abs(d - P.xy) / P.zw;
        float fromMiddle = pow(pow(q.x, 3.0) + pow(q.y, 3.0), 1.0 / 3.0);
        thick = max(thick, up * (0.06 + 0.38 * (1.0 - smoothstep(0.0, 1.0, fromMiddle)))); // (round 42: "loosen it up just a little")
      }
      h = panel;
      for (int i = 0; i < 8; i++) {
        vec4 K = uKnob[i];
        if (K.z < 1.0) continue;
        vec2 q = d - K.xy;
        float r = length(q);
        if (r > K.z + 6.0 * uUnit) continue;
        float up = (1.0 - smoothstep(K.z - 6.0 * uUnit, K.z + 0.5 * uUnit, r)) * (1.0 + 0.03 * (1.0 - min(1.0, r * r / (K.z * K.z))));
        vec2 at = K.xy + K.z * 0.61 * vec2(sin(K.w), cos(K.w));
        float dimple = 1.0 - smoothstep(2.2 * uUnit, 4.8 * uUnit, length(d - at));
        float gap = exp(-pow((r - K.z - 1.6 * uUnit) / (0.9 * uUnit), 2.0)); // where it turns: a fine gap round its foot
        h += uUnit * (KNOB_TALL * up - 2.6 * dimple - 0.9 * gap);
        // a knob is thicker plastic, densest at its middle (round 39: "the center of the knobs should have slightly more
        // resistance")
        thick = max(thick, (0.22 + 0.36 * (1.0 - smoothstep(0.0, K.z * 0.95, r))) * min(up, 1.0)); // (round 60: a hint denser)
        foot = max(foot, 0.6 * gap);
      }
      return vec4(h, thick, foot, panel);
    }

    // How much of the light the module stops at d: the board and its parts, and the speaker, its cone pushed out by
    // uCone, sharp and spread as light spreads through the sheet
    float module(vec2 d) {
      vec2 uv = vec2(d.x / uModS + 0.5, (uModTop - d.y) / uModH);
      float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
      vec4 m = texture2D(uModule, uv);
      vec2 cd = d / (1.0 + uCone * 0.05);
      float moving = texture2D(uModule, vec2(cd.x / uModS + 0.5, (uModTop - cd.y) / uModH)).b;
      return clamp(mix(m.r, m.g, 0.55) + mix(moving, m.g, 0.4), 0.0, 1.0) * inside;
    }

    // The same, crisper and firmer: mostly its sharp layer. The panels hold their boards right under the plastic, so
    // their parts stand out against the light in them, as the speaker does in the button (round 36)
    float moduleNear(vec2 d) {
      vec2 uv = vec2(d.x / uModS + 0.5, (uModTop - d.y) / uModH);
      float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
      vec4 m = texture2D(uModule, uv);
      // (round 46: firmer, so the parts read; then a little further off, softer, as the module under the button is: Noah,
      // Nov 28, "make the vst modules feel a little more blurred/distant? Like the other modules. Just slightly": more
      // of its soft layer, and a touch less firm)
      return clamp((mix(m.r, m.g, 0.3) + mix(m.b, m.g, 0.2)) * 1.8, 0.0, 1.0) * inside;
    }

    // Muted, the body sits in the middle; as its waves come in, it slides left to make room for them
    vec2 iconAt() { return uC + vec2((1.0 - uIconOn) * 0.117 * uIconS, 0.0); }

    // The engraving: the body, and the waves once it's on, deeper with the music
    float icon(vec2 p) {
      vec2 uv = (p - iconAt()) / uIconS + 0.5;
      vec4 m = texture2D(uIcon, vec2(uv.x, 1.0 - uv.y));
      return min(1.0, m.r + (m.g * (0.75 + 0.25 * uMid) + m.b * (0.75 + 0.25 * uHigh)) * uIconOn);
    }

    void main() {
      if ((gl_FragCoord.x > uSkip.x && gl_FragCoord.x < uSkip.z && gl_FragCoord.y > uSkip.y && gl_FragCoord.y < uSkip.w) ||
          (gl_FragCoord.x > uSkip2.x && gl_FragCoord.x < uSkip2.z && gl_FragCoord.y > uSkip2.y && gl_FragCoord.y < uSkip2.w)) {
        gl_FragColor = vec4(0.925, 0.925, 0.925, 1.0);
        return;
      }
      vec2 screen = gl_FragCoord.xy + uOffset; // on the whole screen, whichever canvas this is
      vec2 p = screen - uShake; // everything moves with the camera
      vec2 d = p - uC;
      float r = max(length(d), 0.001), a = atan(d.y, d.x);
      vec2 outward = d / r; // from the middle outward
      float B = uModS / MODULE; // the button's radius at rest, which the module is drawn in
      float e = uDpr;
      vec3 light = normalize(LIGHT);
      float top = plateau(r);

      // The slope of the surface: the disc, worked out along the radius, and the engraving, only in its square
      vec2 slope = uDome * (disc(r + e) - disc(r - e)) / (2.0 * e) * outward;
      vec2 iv = abs(p - iconAt()) / uIconS;
      float carved = 0.0;
      if (iv.x < 0.5 && iv.y < 0.5) {
        carved = icon(p);
        slope -= uDeep * top * vec2(icon(p + vec2(e, 0.0)) - carved, icon(p + vec2(0.0, e)) - carved) / e;
        carved *= top;
      }
      vec3 h = normalize(light + vec3(0.0, 0.0, 1.0));
      // the button's fine sheen, from its own surface only: on the panels' long edges it read as a hard white line
      // (Noah, round 32: "remove any harsh white lines, they take me out of the experience")
      float sheen = max(0.0, pow(max(dot(normalize(vec3(-slope, 1.0)), h), 0.0), 70.0) - pow(h.z, 70.0));

      // The panels and knobs, worked out only near them: their slope (across a device px each way), how much thicker
      // the plastic is, the dark at their feet, and their shadow, cast down and to the right as the button's is, and
      // stronger (Noah, round 33: "Can we use our light source from the top left to our advantage? The shadow bottom
      // right should be stronger for the VSTs"): how much higher the surface stands at four points toward the light,
      // out to about twice the panel's height, so it's deepest at the foot and fades out softly
      // (the slope from the screen's own neighbouring pixels where it can, which costs nothing more; so the relief is
      // worked out everywhere, cheaply, and only the shadow near the panels)
      vec4 rel = relief(d);
      #ifdef DERIVATIVES
      vec2 rs = vec2(dFdx(rel.x), dFdy(rel.x)), rp = vec2(dFdx(rel.w), dFdy(rel.w));
      #else
      vec4 rx = (relief(d + vec2(e, 0.0)) - relief(d - vec2(e, 0.0))) / (2.0 * e);
      vec4 ry = (relief(d + vec2(0.0, e)) - relief(d - vec2(0.0, e))) / (2.0 * e);
      vec2 rs = vec2(rx.x, ry.x), rp = vec2(rx.w, ry.w);
      #endif
      slope += rs;
      float inPanel = clamp(rel.w / (PANEL_TALL * uUnit), 0.0, 1.0); // how far up onto a panel
      // and the band inside a panel's edge, where light gathers as it does round the button's (round 37)
      float pSd = 1e5, nearCorner = 0.0;
      for (int i = 0; i < 2; i++) {
        vec4 P = uPanel[i];
        if (P.z < 1.0) continue;
        float sdi = box(d - P.xy, P.zw, 30.0 * uUnit);
        if (sdi < pSd) {
          pSd = sdi;
          // how near its top left corner, where the light from the top left of the screen falls hardest (round 58)
          nearCorner = exp(-length(d - P.xy - vec2(-P.z, P.w)) / (0.5 * (P.z + P.w)));
        }
      }
      // (round 45: "make the glows on the sides of the VSTs a little wider? Like how the unmute captures it in a larger
      // area": the band reaches about 55 px in, from 30)
      float panelRim = smoothstep(-56.0 * uUnit, -12.0 * uUnit, pSd) * (1.0 - smoothstep(-1.0 * uUnit, 3.0 * uUnit, pSd));
      // which way is out from the nearest edge, so a side beam can light the whole band on the side it comes from
      #ifdef DERIVATIVES
      vec2 pOut = vec2(dFdx(pSd), dFdy(pSd));
      #else
      vec2 pOut = d - uPanel[0].xy;
      #endif
      pOut /= max(length(pOut), 1e-5);
      vec2 toLight = normalize(light.xy);
      float rBevel = clamp(length(rs) / 0.3, 0.0, 1.0);
      // The panels' faces toward the light, whiter, as the button's upper edge is (Noah, round 35: "make the top
      // leftmost of the VSTs like the button? Making it a little whiter to really drive home the idea of a light source
      // top left")
      // The faces toward the light catch it, as the button's rim does (Noah, round 58: "the light on the top left of the
      // button is very powerful, and I like the effect. Can we try translating that to the vsts too? A similar amount
      // for the rectangles themselves, and maybe a little for the knobs?"): a soft bright arc, brightest where a panel's
      // rounded top left corner faces the light and fading along its top and left edges as they turn from it, spread
      // across the bevel rather than drawn as a line; and a little on each knob's rim. (Round 35's whitening here took
      // the slope the wrong way round, and lit the faces turned from the light.)
      vec2 kSlope = rs - rp;
      float pFace = pow(max(dot(-rp / max(length(rp), 1e-5), toLight), 0.0), 3.0) * smoothstep(0.05, 0.8, length(rp)) * nearCorner;
      float kFace = pow(max(dot(-kSlope / max(length(kSlope), 1e-5), toLight), 0.0), 6.0) * smoothstep(0.1, 1.1, length(kSlope));
      // Their shadows. A panel's falls only where the panel stands between here and the light, so only down and to its
      // right (Noah, round 36: "The shadow should only be apparent bottom right of the VSTs"; the soft outline of round
      // 35 grayed it all round): how much higher it stands at four points toward the light, deepest at its foot. A
      // knob's is one soft, focused shape on the panel round it (round 35: "make them subtler so they seem like one")
      float pShadow = 0.0, kShadow = 0.0;
      if (d.x > uRaisedBox.x && d.x < uRaisedBox.z && d.y > uRaisedBox.y && d.y < uRaisedBox.w) {
        float sh = 0.0;
        sh += max(0.0, panels(d + toLight * 5.0 * uUnit) - rel.w);
        sh += max(0.0, panels(d + toLight * 12.0 * uUnit) - rel.w);
        sh += max(0.0, panels(d + toLight * 20.0 * uUnit) - rel.w);
        sh += max(0.0, panels(d + toLight * 30.0 * uUnit) - rel.w);
        pShadow = clamp(sh / (3.2 * PANEL_TALL * uUnit), 0.0, 1.0);
        for (int i = 0; i < 8; i++) {
          vec4 K = uKnob[i];
          if (K.z < 1.0) continue;
          float r = length(d - K.xy);
          if (r > K.z + 18.0 * uUnit) continue;
          float falls = 1.0 - smoothstep(K.z - 3.0 * uUnit, K.z + 9.0 * uUnit, length(d - K.xy + toLight * 5.0 * uUnit));
          kShadow = max(kShadow, falls * smoothstep(K.z - 4.0 * uUnit, K.z + 1.0 * uUnit, r));
        }
      }
      vec3 n = normalize(vec3(-slope, 1.0));

      // Light: diffuse, a soft sheen, the faintest broad highlight where the bevel turns to the light, the disc's shadow
      // (longer the higher it stands), dark where it meets the surface and down inside the cut, and a faint grain
      float lit = dot(n, light) / light.z; // 1 on the flat
      float broad = max(0.0, pow(max(dot(n, h), 0.0), 9.0) - pow(h.z, 9.0));
      float stand = clamp(uDome / max(uDome0, 0.001), 0.0, 1.5);
      // Its shadow, cast down and to the right, away from the light at the top left (Noah: "A subtle one, that isnt
      // that dark, just to show that a lightsource is present top left"), gathered there rather than round the sides.
      // It follows the disc's height only a little, so a press or a kick doesn't make it flicker (Noah: "the shadows
      // flicker too much when its clicked")
      float steady = 0.75 + 0.25 * stand;
      float caster = 1.0 - smoothstep(uR * 0.84, uR * 1.24, length(d + normalize(light.xy) * uR * 0.15 * steady));
      float shadow = caster * (1.0 - top) * steady;
      float contact = exp(-max(r - uR, 0.0) / (uR * 0.035)) * smoothstep(uR * 0.92, uR * 1.0, r) * steady;
      // The surface's form is kept apart from the light, to sit on top of it: how much the bevel turning away, the
      // shadows and the cut darken it, and how much the bevel turning to the light and the sheens brighten it
      float form = 0.925 * 0.16 * (lit - 1.0);
      float dark = max(0.0, -form) + 0.07 * shadow + 0.045 * contact + 0.03 * carved;
      // the panels' and knobs' shadows, apart (round 47): the panels' cast shadows, and the knobs' with the dark at their feet
      float pDark = 0.17 * pShadow, kDark = 0.2 * kShadow + 0.035 * rel.z;
      float bright = max(0.0, form) + 0.3 * sheen + 0.025 * broad + 0.22 * pFace + 0.06 * kFace;
      vec3 col = vec3(0.925) + (hash(floor(screen / e)) - 0.5) * 0.006; // the surface, and a faint grain fixed to the screen

      // Beneath: the module, seen through the sheet, which is always in front. The lights beneath wander (the page moves
      // them); through the sheet they come as a tint, less through the thicker disc, and the module stops some of
      // each, so its parts show as soft silhouettes wherever the light reaches. One more, under the button, flashes on
      // the kick
      float block = module(d);
      if (inPanel > 0.001) block = mix(block, moduleNear(d), inPanel);
      float through = max(0.1, 1.0 - 0.42 * top - rel.y); // the disc lets a little more through (Noah, round 14: "a tad bit more transparent")
      // and the panels, which stand in front of the module, take less of every light than it does (Noah, round 42: "why
      // are the VSTs receiving so much more glow than the background/module is? ... the glow comes from behind, so the
      // module should be receiving the most"; "lower the glow on the VSTs only")
      through *= 1.0 - 0.28 * inPanel; // (round 45: "the VSTs can actually receive a little more glow")
      vec3 hues[3];
      hues[0] = vec3(1.0, 0.24, 0.56); hues[1] = vec3(1.0, 0.45, 0.16); hues[2] = vec3(1.0, 0.82, 0.3);
      float reach = uR * (0.6 + 0.6 * uLift);
      // On the panels each light falls in a pool that still reads where it hits (Noah, round 43: "only the area/region
      // that is closest to the glow should react at that strength"), spread a little by the plastic, wider and a touch
      // weaker, as light through plastic is (round 45: "When a glow passes through the VST, can we make expand it a
      // little? So that the glow is bigger, but slightly weaker")
      float focus = 1.0 - 0.12 * inPanel, pool = 1.0 + 0.3 * inPanel;
      // and in the panels the parts stand in the way of nearly all of it, so they read against the light (round 46: "make
      // pieces inside the VST module a little more noticeable - currently its hard to really distinguish the pieces")
      float stops = mix(0.8, 0.88, inPanel); // (round 50: near the board's own 0.8)
      float shown = 0.0;
      vec3 hueSum = vec3(0.0); // the light's color here, weighted by how much of each
      // The same lights wander under the effects a screen below and the words a screen above, always, both sets (not
      // one swapped for the other as a scroll starts), and up and down far enough to reach into the gaps between the
      // screens, so the glow at a screen's edge is there before a scroll and stays as it goes, the module lit unbroken
      // from one screen to the next (Noah, round 51: "make sure the glow that happens on the edge of our viewports are
      // shown and continued when we scroll")
      for (int k = 0; k < 3; k++) {
        float off = k == 0 ? 0.0 : k == 1 ? uDown : -uUp;
        if (k > 0 && abs(off) < 1.0) continue;
        vec2 dk = d + vec2(0.0, off);
        // (beneath the words, spread wider and further out, to reach their board and the gap; beneath the effects,
        // nearly as close as beneath the button, so they fall in distinct, saturated pools rather than a pale, even
        // wash: Noah, round 57, "Why do how the colors show feel different between these two screens and modules?")
        vec2 out_k = k == 0 ? vec2(1.0) : k == 1 ? vec2(1.15, 1.35) : vec2(1.6, 2.3);
        float reach_k = reach * (k == 2 ? 1.3 : 1.0);
        for (int i = 0; i < 3; i++) {
          float amount = uLights[i] * uBlack * exp(-length(dk - uWash[i] * B * out_k) / (reach_k * focus)) * through * pool;
          col = tint(col, hues[i], amount * (1.0 - stops * block));
          shown += amount;
          hueSum += hues[i] * amount;
        }
        for (int i = 0; i < 10; i++) {
          vec4 sp = uSpark[i];
          if (sp.z < 0.003) continue;
          float amount = sp.z * uBlack * exp(-length(dk - sp.xy * B) / (B * 0.32 * focus)) * through * pool;
          vec3 hue = heat(sp.w);
          col = tint(col, hue, amount * (1.0 - stops * block));
          shown += amount;
          hueSum += hue * amount;
        }
        // A press anywhere lights the sheet under it (Nov 28: "clicking anywhere on the screen causes a small, punchy
        // glow that fades slow"): as small as a flicker, never put out by the blackout, only where it was pressed
        if (k == 0) {
          for (int i = 0; i < 4; i++) {
            vec4 tp = uTap[i];
            if (tp.z < 0.003) continue;
            float amount = tp.z * exp(-length(d - tp.xy * B) / (B * 0.32 * focus)) * through * pool;
            vec3 hue = heat(tp.w);
            col = tint(col, hue, amount * (1.0 - stops * block));
            shown += amount;
            hueSum += hue * amount;
          }
        }
      }
      float core = uCore * uBlack * exp(-r / (uR * 0.95)) * through;
      vec3 coreHue = heat(uTime * 0.04 + 0.1);
      col = tint(col, coreHue, core * (1.0 - 0.8 * block));
      shown += core;
      hueSum += coreHue * core;
      // And the effects' own, under the middle of their rack, flashing on the kick as the button's does, and swelling in
      // the show's centre looks; wide, as the rack is (round 57). The panels take less of it, as of everything
      if (abs(uDown) > 1.0) {
        float ecore = 0.85 * uCore * uBlack * exp(-length((d + vec2(0.0, uDown)) * vec2(0.55, 1.0)) / (B * 1.6)) * through;
        col = tint(col, coreHue, ecore * (1.0 - 0.8 * block));
        shown += ecore;
        hueSum += coreHue * ecore;
      }
      // And one under each knob, as under the button: it rises with the music and the kick, and the pot beneath stands
      // in its way, so its parts show in the knob whenever it lights (Noah, round 32: "none of its components showing
      // when the glows hit them")
      if (uKnobGlow > 0.003 && d.x > uRaisedBox.x && d.x < uRaisedBox.z && d.y > uRaisedBox.y && d.y < uRaisedBox.w) {
        for (int i = 0; i < 8; i++) {
          vec4 K = uKnob[i];
          if (K.z < 1.0) continue;
          // (only as much as light is reaching the knob there: the knobs near a glow light, the rest stay calm; round 43)
          float reaching = clamp(shown * 3.0, 0.0, 1.0);
          float amount = uKnobGlow * uBlack * reaching * (0.8 + 0.2 * sin(uTime * 0.6 + float(i) * 1.7)) * exp(-length(d - K.xy) / (K.z * 0.75)) * through;
          vec3 hue = heat(uTime * 0.04 + float(i) * 0.11);
          col = tint(col, hue, amount * (1.0 - 0.9 * block));
          shown += amount;
          hueSum += hue * amount;
        }
      }
      // And one inside each panel, as in the button (Noah, round 36: "The vsts should give the same vibe as the button
      // ... its transparent, but doesn't let everything but what it holds underneathe through ... why dont they hold
      // any modules underneath that are noticeable"): it fills the panel to its edges, brightest toward its middle,
      // and rises with the music; the board beneath stands in its way, so its parts show in it
      if (uPanelGlow + uPanelCore > 0.003 && inPanel > 0.001) {
        for (int i = 0; i < 2; i++) {
          vec4 P = uPanel[i];
          if (P.z < 1.0) continue;
          float inside = 1.0 - smoothstep(-34.0 * uUnit, 2.0 * uUnit, box(d - P.xy, P.zw, 30.0 * uUnit));
          if (inside < 0.001) continue;
          float amount = uPanelGlow * uBlack * inside * through;
          vec3 hue = heat(uTime * 0.035 + float(i) * 0.31);
          col = tint(col, hue, amount * (1.0 - 0.92 * block));
          shown += amount;
          hueSum += hue * amount;
          // under its middle, a light that flashes on the kick, strongest in the show's centre looks, showing the
          // board through the denser middle for a moment (round 37: "moments where the center glows heavily, revealing
          // the modules")
          // (right under the plastic, it pushes through the dense middle half again as well as the light round it)
          float core = uPanelCore * uBlack * inside * exp(-length((d - P.xy) / P.zw) * 1.7) * mix(through, 1.0, 0.5);
          vec3 coreHue = heat(uTime * 0.04 + 0.1 + float(i) * 0.2);
          col = tint(col, coreHue, core * (1.0 - 0.92 * block));
          shown += core;
          hueSum += coreHue * core;
        }
      }
      // Where it's lit, the parts read a touch darker, like an x-ray. In the panels too, the same as the board behind,
      // so they read the same pale color against the tint as its parts do (Noah, round 49: "Why are the VST modules
      // darker than the ones in the background? They appear to be white"; round 50: "they look brighter than the
      // backgrounds modules now. Can we match?")
      col *= 1.0 - 0.08 * block * clamp(shown, 0.0, 1.0);
      float bathed = shown; // all the light here, the beams' too

      // Side beams: from the left and right edges, sliding along them, through the sheet and the parts, each part
      // throwing a short shadow away from the light that reaches it
      for (int j = 0; j < 4; j++) {
        int i = j - (j / 2) * 2; // left, right; and again for the platform below
        float strength = i == 0 ? uSide.x : uSide.y;
        if (strength < 0.003) continue;
        if (j >= 2 && abs(uBelow) < 1.0) break;
        vec2 c = uC - vec2(0.0, j >= 2 ? uBelow : 0.0);
        float sits = i == 0 ? uSideAim.x : uSideAim.z;
        float aims = i == 0 ? uSideAim.y : uSideAim.w;
        vec2 o = vec2(i == 0 ? -B * 0.2 : uW + B * 0.2, c.y + sits * B);
        vec2 dir = normalize(c + vec2(0.0, aims * B) - o);
        vec2 v = p - o;
        float along = dot(v, dir);
        float across = length(v - dir * along);
        float beam = exp(-pow(across / (B * 0.3 + max(along, 0.0) * 0.22), 2.0)) * exp(-along / (length(c - o) * 1.5));
        float behind = module(d - dir * B * 0.06);
        float amount = strength * beam * through;
        col = tint(col, uSideHue, amount * (1.0 - 0.85 * max(block, behind)));
        // and on the panels and knobs, the faces turned toward the beam catch it, so a flash from one side lights their
        // edges on that side (Noah, round 37: "the button seems to catch more glow on the sides of it, as if the glow is
        // flashing on it from the sides")
        float faces = rBevel * clamp(dot(rs / max(length(rs), 1e-4), dir), 0.0, 1.0);
        // and across the panels' whole edge band on that side, not only their narrow bevel (round 45)
        float side = panelRim * clamp(dot(pOut, -dir), 0.0, 1.0);
        col = mix(col, mix(uSideHue, vec3(1.0), 0.35), clamp(amount * max(faces, 0.75 * side) * 0.8, 0.0, 0.7));
        bathed += amount;
        hueSum += uSideHue * amount;
      }

      // The surface's form, on top of the light (Noah: "the edges ... becomes muddied and gray ... How can we keep it
      // realistic but pretty?"): its shadows darken the color that's there rather than graying it, and the light coming
      // through the plastic fills them a little; its highlights sit on the surface, white. And light gathers in the
      // bevel, as it does at the edge of lit plastic, so the edge reads bright, in the light's own color
      float seen = clamp(bathed, 0.0, 1.0);
      col *= 1.0 - (dark / 0.925) * (1.0 - 0.55 * seen);
      col += bright * (1.0 - 0.25 * seen);
      vec3 lightHue = hueSum / max(bathed, 0.001);
      // The panels' and knobs' shadows: in silence, a soft gray; lit, the light's own color, as the button's shadow takes
      // the glow's hue (Noah, round 47: "The shadows actually are hues of the glow with the unmute button - maybe we try
      // that for the vsts too? ... not even darker, just the colors"): the hue of the light there, at the surface's own
      // brightness, so the shadow reads as color rather than as gray
      // (round 48: "shadows becoming hues are too strong right now, lets dial back on the effect ... The knobs could be
      // tweaked though. Maybe when it gets brighter, we even lose some shadows too? Showing how the light bounces around
      // the vst"): the brighter it is round them, the more the light bouncing about fills them, down to 0.4; lit, they
      // keep a little of their dark, as the button's shadow does; and their color is gentler, the knobs' gentlest
      float fill = 1.0 - 0.6 * seen;
      pDark *= fill;
      kDark *= 1.0 - 0.75 * seen; // the knobs' softer still in the glow (round 51: "Make the knob shadows a little softer too, when the glow is around them")
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 hued = lightHue * lum / max(dot(lightHue, vec3(0.299, 0.587, 0.114)), 0.2);
      col *= 1.0 - ((pDark + kDark) / 0.925) * (1.0 - 0.55 * seen);
      col = mix(col, hued, (clamp(pDark * 2.4, 0.0, 0.4) + clamp(kDark * 1.2, 0.0, 0.2)) * seen);
      float bevel = smoothstep(uR * 0.8, uR * 0.93, r) * (1.0 - smoothstep(uR * 0.99, uR * 1.06, r));
      col = mix(col, mix(lightHue, vec3(1.0), 0.3), max(bevel, 0.85 * rBevel) * seen * 0.3);
      col = mix(col, mix(lightHue, vec3(1.0), 0.3), panelRim * seen * 0.2);

      // A blinder: warm white from directly behind the button, through the plastic toward us, the module against it
      float blind = uBlind * exp(-r / (uR * 1.7)) * (1.0 - 0.3 * top);
      col = mix(col, vec3(1.0, 0.965, 0.9), clamp(blind, 0.0, 1.0) * (1.0 - 0.75 * block));
      // A strobe: white through everything
      col = mix(col, vec3(1.0), uStrobe * 0.5 * (1.0 - 0.7 * block));

      // A faint warmth seeping from under the disc's edge, kept subtle (Noah, round 8), and still: its color shifts in
      // place, slowly, rather than travelling round (Noah, round 10: "the motion of it circling is so noticeable")
      float rim = exp(-max(r - uR, 0.0) / (uR * 0.06)) * smoothstep(uR * 0.86, uR * 1.0, r);
      col = tint(col, heat(0.06 + 0.05 * sin(a) + uTime * 0.012), rim * uGlow * uBlack * 0.18);
      // And in the engraving
      col = mix(col, heat(uTime * 0.05 + d.y / uR * 0.15 + uLow * 0.08), carved * uIconGlow);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  // `sharp`: draw at the screen's full sharpness, for the canvas over the button. Otherwise one device px per CSS px,
  // for the whole screen: soft light, which needs no more (Noah, round 11: "Its kind of blurry right now")
  // `under`: another canvas lying over part of this one, whose part this one leaves to it
  // `scrolls`: this canvas stays put on the screen while the world slides, showing the part of it that's in view
  // A canvas's picture, or null if it can't be made (no WebGL, or its shader won't compile here): the page goes on
  // without that canvas rather than stopping (round 62)
  function Glow(canvas, options) {
    try {
      return makeGlow(canvas, options);
    } catch (err) {
      console.warn("Unmute: the picture couldn't start on this canvas", err);
      return null;
    }
  }
  function makeGlow(canvas, { sharp = false, under = null, scrolls = false } = {}) {
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false });
    if (!gl) return null;
    const shader = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
    const derivatives = !!gl.getExtension("OES_standard_derivatives");
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, (derivatives ? "#define DERIVATIVES\n" : "") + FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);

    // The icon's masks, once
    const SIZE = 512;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, iconOnce(SIZE));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // And the module's, on the second unit: the button's, and the platform's below once there's a plan for it
    const MOD_SIZE = 1024;
    gl.activeTexture(gl.TEXTURE1);
    const modTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, modTexture);
    let modTall = 1, modTop = MODULE / 2, planned = null; // the masks' height over their width, their top (radii); their plan
    const upload = (plan, key) => {
      const m = moduleOnce(MOD_SIZE, plan, key);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, modTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, m.width, m.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, m.data);
      gl.activeTexture(gl.TEXTURE0);
      modTall = m.height / m.width;
      modTop = m.top;
    };
    // (nothing drawn into it until there's a plan, which the page gives straight away: drawing the button's module
    // alone first only to draw it again with the views was wasted)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.activeTexture(gl.TEXTURE1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);

    const names = ["uC", "uTime", "uR", "uIconS", "uDpr", "uDome", "uDome0", "uDeep", "uGlow", "uIconOn", "uIconGlow", "uLift", "uLow", "uMid", "uHigh", "uModS", "uCone", "uCore", "uLights", "uWash", "uSpark", "uTap", "uIcon", "uModule", "uSide", "uSideAim", "uSideHue", "uBlind", "uStrobe", "uBlack", "uW", "uShake", "uOffset", "uSkip", "uModH", "uModTop", "uBelow", "uPanel", "uKnob", "uUnit", "uRaisedBox", "uKnobGlow", "uSkip2", "uPanelGlow", "uPanelCore", "uDown", "uUp"];
    const u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)]));
    gl.uniform1i(u.uIcon, 0);
    gl.uniform1i(u.uModule, 1);

    let dpr = 1, left = 0, top = 0, skips = [];
    const panelData = new Float32Array(8), knobData = new Float32Array(32);
    function resize() {
      // Up to 2 device px per CSS px for the button, 1 for the rest, and never more than about five million pixels.
      // The rest, though, as finely for the module as on a laptop (Nov 30: "the mobile view works really well, but ...
      // how the glows kind of reflect the components looks a little different"): the module is drawn in the button's
      // radii, and a phone's button is about half a laptop's (90 CSS px against 170), so at 1 px per CSS px its parts
      // got half the pixels and their fine lines blurred away, the lights showing as plain pools. So: as many device px
      // per button radius as a laptop gives it, about 170, up to 2 per CSS px (the button's radius as the page sets
      // it, --d: clamp(180px, 42vmin, 340px))
      const radius = Math.min(170, Math.max(90, 0.21 * Math.min(innerWidth, innerHeight)));
      // (times the page's quality: lower if this device can't keep up, index.html, keepUp)
      const fine = (sharp ? 2 : Math.min(2, Math.max(1, 170 / radius))) * quality;
      dpr = Math.min(fine, window.devicePixelRatio || 1, Math.sqrt(5e6 / Math.max(1, canvas.clientWidth * canvas.clientHeight)));
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      // Where it sits in what holds it (which slides as a whole, so this doesn't change as it does)
      const box = canvas.getBoundingClientRect();
      const frame = canvas.parentElement.getBoundingClientRect();
      left = box.left - frame.left;
      top = box.top - frame.top;
      // What the canvases over this one cover, in the world they slide with (CSS px), a couple of px in from their
      // edges; each by the name the page uses to say it's drawn there (`s.covered`)
      skips = (under || []).filter((c) => c && c.el).map(({ el, name }) => {
        const o = el.getBoundingClientRect(), w = el.parentElement.getBoundingClientRect();
        return { name, left: o.left - w.left + 2, right: o.right - w.left - 2, top: o.top - w.top + 2, bottom: o.bottom - w.top - 2 };
      });
    }
    // Draws the platform's module too, below the button (see moduleMasks); redrawn only when its plan changes
    function plan(p) {
      const key = JSON.stringify(p, (k, v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v));
      if (key === planned) return;
      planned = key;
      upload(p, key);
    }

    // `s`: the button's middle and radius in CSS px from the top left (`base`, its radius at rest, sets the module's
    // size, which doesn't move when the button does), its relief in CSS px, and everything else that moves it
    function draw(s) {
      // Everything is placed in the world, so the canvas over the button and the one behind it agree; a canvas that
      // stays put shows the part of the world scrolled into view (s.scroll, CSS px down)
      const H = innerHeight * dpr;
      const scroll = scrolls ? (s.scroll || 0) : 0;
      gl.uniform2f(u.uOffset, left * dpr, H - (top * dpr + canvas.height) - scroll * dpr);
      [u.uSkip, u.uSkip2].forEach((loc, i) => {
        const k = skips[i];
        if (k && s.covered?.[k.name]) gl.uniform4f(loc, k.left * dpr, canvas.height - (k.bottom - scroll) * dpr, k.right * dpr, canvas.height - (k.top - scroll) * dpr);
        else gl.uniform4f(loc, 0, 0, 0, 0);
      });
      gl.uniform2f(u.uC, s.x * dpr, H - s.y * dpr);
      gl.uniform1f(u.uR, s.r * dpr);
      gl.uniform1f(u.uIconS, s.icon * dpr);
      gl.uniform1f(u.uDpr, dpr);
      gl.uniform1f(u.uDome, s.dome * dpr);
      gl.uniform1f(u.uDome0, s.dome0 * dpr);
      gl.uniform1f(u.uDeep, s.deep * dpr);
      gl.uniform1f(u.uModS, s.base * MODULE * dpr);
      gl.uniform1f(u.uModH, s.base * MODULE * dpr * modTall);
      gl.uniform1f(u.uModTop, s.base * dpr * modTop);
      gl.uniform1f(u.uBelow, (s.second || 0) * s.base * dpr);
      gl.uniform1f(u.uDown, (s.down || 0) * s.base * dpr);
      gl.uniform1f(u.uUp, (s.up || 0) * s.base * dpr);
      gl.uniform3f(u.uLights, ...s.lights);
      gl.uniform2fv(u.uWash, s.wash);
      gl.uniform4fv(u.uSpark, s.sparks);
      gl.uniform4fv(u.uTap, s.taps || NO_TAPS);
      gl.uniform2f(u.uSide, ...s.side);
      gl.uniform4f(u.uSideAim, ...s.sideAim);
      gl.uniform3f(u.uSideHue, ...s.sideHue);
      gl.uniform1f(u.uW, innerWidth * dpr);
      gl.uniform2f(u.uShake, s.shake[0] * dpr, -s.shake[1] * dpr); // CSS px, y down
      // The raised panels and knobs (CSS px from the button's middle, y down, in `s.raised`), to device px, y up
      const R = s.raised;
      if (R) {
        for (let i = 0; i < 2; i++) {
          const p = R.panels[i];
          panelData.set(p ? [p.x * dpr, -p.y * dpr, p.w * dpr, p.h * dpr] : [0, 0, 0, 0], i * 4);
        }
        for (let i = 0; i < 8; i++) {
          const k = R.knobs[i];
          knobData.set(k ? [k.x * dpr, -k.y * dpr, k.r * dpr, k.turn] : [0, 0, 0, 0], i * 4);
        }
        const b = R.box;
        gl.uniform4f(u.uRaisedBox, b.left * dpr, -b.bottom * dpr, b.right * dpr, -b.top * dpr);
        gl.uniform1f(u.uUnit, R.unit * dpr);
      } else {
        panelData.fill(0);
        knobData.fill(0);
        gl.uniform4f(u.uRaisedBox, 0, 0, 0, 0);
        gl.uniform1f(u.uUnit, 1);
      }
      gl.uniform1f(u.uKnobGlow, s.knobGlow || 0);
      gl.uniform1f(u.uPanelGlow, s.panelGlow || 0);
      gl.uniform1f(u.uPanelCore, s.panelCore || 0);
      gl.uniform4fv(u.uPanel, panelData);
      gl.uniform4fv(u.uKnob, knobData);
      for (const [k, v] of [["uTime", s.time], ["uGlow", s.glow], ["uIconOn", s.iconOn], ["uIconGlow", s.iconGlow], ["uLift", s.lift], ["uLow", s.low], ["uMid", s.mid], ["uHigh", s.high], ["uCone", s.cone], ["uCore", s.core], ["uBlind", s.blind], ["uStrobe", s.strobe], ["uBlack", s.black]]) {
        gl.uniform1f(u[k], v);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    return { resize, draw, plan };
  }

  window.UnmuteGlow = { Glow, heat, setQuality: (q) => (quality = q) };
})();
