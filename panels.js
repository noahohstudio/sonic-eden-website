/*
  Panel modules: what's under the two effect panels' plastic, drafted for the Unmute piece (Noah, Nov 17: "The effect
  of the plastic should be extended to the panels - they should have their own modules underneathe them. Lets draft
  them in the child session").

  In the same language as the Unmute's module (../unmute/glow.js, moduleMasks): fine, flat lines, depth only through
  opacity, every part stopping its own share of the light, nothing chunky and no one part louder than the rest. Each
  part is drawn as it looks in an x-ray of the real thing: a pot's track and wiper inside its can, an op-amp's die and
  bond wires through its package, a glass diode's die and band, an electrolytic's rolled foil, a spring's coils.

  - Grain (280 × 380): a drive and clipping circuit. Its pots sit under the knobs: drive (140, 150) Ø88, grain
    (80, 246) Ø56, punch (200, 246) Ø56. An op-amp between the two small pots, the drive pot's lugs straight down into
    it; a pair of clipping diodes, resistors, a film cap, an LED, the jacks in and out and the power jack.
  - Ether (420 × 400): a spring reverb. A spring tank across its top, three springs between two transducers, cables
    from its RCA jacks down past the big pots; pots under size (110, 150) Ø92, mix (310, 150) Ø92, tone (150, 262) Ø56
    and clip (270, 262) Ø56; a driver and a recovery stage between the big pots (an op-amp, a transistor), a clipping
    stage between the small ones, the jacks, and the traces.
  - Re-laid Nov 19 for the Unmute's new panels (knobs moved; a window imprinted along the bottom of each, x 28, y 320,
    224 × 32 on Grain and x 28, y 340, 364 × 32 on Ether, empty, the board seen faintly through it, so kept calm
    there). The knobs' caps are as clear as the panel's sheet, so each shows exactly what's under it: each pot only its
    can's outline, one small gear round the shaft and the hub, no louder than a trace (Noah: "lets make the knobs just
    as transparent as the modules. Lets make the components within them much simpler, and subtler like the other
    modules"; earlier: "The knob should be coherent even when the transparency is strong").

  All in panel px, y down. Each panel has fixed(k) and moving(k): what's still, and what could move or light up with
  the music (Ether's springs; Grain's diodes and LED). k is a kit of drawing helpers on a 2D context (Kit(g)), in the
  Unmute's way: white at the opacity of the light each part stops.

  masks(name, scale) renders a panel to the Unmute's three channels: r, the fixed parts sharp; g, everything spread
  as light spreads through plastic; b, the moving parts sharp. Each is drawn sharp, then blurred once as a whole.
*/
// Blur that works in every browser, and the rounded rectangle older ones lack (Nov 30: "mobile still doesn't look like
// desktop - its not as ethereal/glowy, and looks pretty stock or plain. The plastic illusion isn't really present, and
// things don't have the blur we engineered for distance"; and "Apparently, mobile view might be down"). The masks
// beneath the plastic (here, and glow.js) are drawn sharp and then blurred through a 2D canvas's filter: the light
// spreading through the plastic, the parts set back in it, the engraved icon's rounded wall. Safari, on the iPhone,
// ignores that filter, so there they all came out sharp: no glow through the plastic, no depth, a plain picture.
// Where the filter doesn't blur, the same blur is done here instead: a gaussian of the same size, as three box blurs
// each way, on the masks' alpha. And iOS 15 and older have no roundRect, which the masks are drawn with: without it
// the drawing stopped and the page stayed on its loader
(function () {
  // whether this browser's canvas filter blurs (Chrome's and Firefox's do; Safari's does nothing)
  const native = (() => {
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 9;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.filter = "blur(2px)";
      g.fillRect(4, 4, 1, 1);
      return g.getImageData(2, 4, 1, 1).data[3] > 0;
    } catch {
      return false;
    }
  })();
  // the three boxes' half-widths for a gaussian of `sigma` px
  const boxes = (sigma) => {
    let wl = Math.floor(Math.sqrt(4 * sigma * sigma + 1));
    if (wl % 2 === 0) wl--;
    const m = Math.round((12 * sigma * sigma - 3 * wl * wl - 12 * wl - 9) / (-4 * wl - 4));
    return [0, 1, 2].map((i) => ((i < m ? wl : wl + 2) - 1) / 2);
  };
  // one box blur, along rows (step 1) or columns (step w), transparent past the edges as the canvas's is
  const box = (src, dst, w, h, r, across) => {
    const n = 2 * r + 1, lines = across ? h : w, len = across ? w : h, step = across ? 1 : w, next = across ? w : 1;
    for (let l = 0; l < lines; l++) {
      const o = l * next;
      let sum = 0;
      for (let k = 0; k < Math.min(r, len); k++) sum += src[o + k * step];
      for (let k = 0; k < len; k++) {
        if (k + r < len) sum += src[o + (k + r) * step];
        if (k - r - 1 >= 0) sum -= src[o + (k - r - 1) * step];
        dst[o + k * step] = sum / n;
      }
    }
  };
  // an RGBA image's alpha, blurred as blur(sigma px) would: 0 to 255 for each pixel
  function alpha(rgba, w, h, sigma) {
    let a = new Float32Array(w * h), b = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) a[i] = rgba[i * 4 + 3];
    if (sigma >= 0.3) {
      for (const r of boxes(sigma)) {
        if (r < 1) continue;
        box(a, b, w, h, r, true);
        box(b, a, w, h, r, false);
      }
    }
    const out = new Uint8ClampedArray(w * h);
    for (let i = 0; i < w * h; i++) out[i] = a[i] + 0.5;
    return out;
  }
  window.SoftBlur = { native, alpha };

  const C = window.CanvasRenderingContext2D;
  if (C && !C.prototype.roundRect) {
    C.prototype.roundRect = function (x, y, w, h, radii = 0) {
      const r = Math.max(0, Math.min(Array.isArray(radii) ? radii[0] || 0 : radii, Math.abs(w) / 2, Math.abs(h) / 2));
      this.moveTo(x + r, y);
      this.arcTo(x + w, y, x + w, y + h, r);
      this.arcTo(x + w, y + h, x, y + h, r);
      this.arcTo(x, y + h, x, y, r);
      this.arcTo(x, y, x + w, y, r);
      this.closePath();
    };
  }
})();

(function () {
  "use strict";

  const TAU = Math.PI * 2;

  function Kit(g) {
    const shade = (a) => `rgba(255,255,255,${a})`;
    const circle = (x, y, r) => {
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
    };
    const fillCircle = (x, y, r, a) => {
      circle(x, y, r);
      g.fillStyle = shade(a);
      g.fill();
    };
    const ring = (x, y, r, w, a) => {
      circle(x, y, r);
      g.lineWidth = w;
      g.strokeStyle = shade(a);
      g.stroke();
    };
    const rr = (x, y, w, h, r, a) => {
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      g.fillStyle = shade(a);
      g.fill();
    };
    const outline = (x, y, w, h, r, lw, a) => {
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      g.lineWidth = lw;
      g.strokeStyle = shade(a);
      g.stroke();
    };
    const line = (points, w, a) => {
      g.beginPath();
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.lineWidth = w;
      g.strokeStyle = shade(a);
      g.lineCap = g.lineJoin = "round";
      g.stroke();
    };
    const cut = (draw) => {
      g.save();
      g.globalCompositeOperation = "destination-out";
      draw();
      g.restore();
    };
    // Draws `draw` at (x, y), turned by a (radians)
    const at = (x, y, a, draw) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      draw();
      g.restore();
    };

    const k = {
      g,
      shade,
      // One of the main module's own parts (MainKit, in button radii), drawn at (x, y) at u px to a radius
      main(x, y, u, draw) {
        g.save();
        g.translate(x, y);
        g.scale(u, u);
        draw(MainKit(g));
        g.restore();
      },
      circle,
      ring,
      rr,
      line,
      cut,
      at,
      // The board: thin, with a fine edge
      board(x, y, w, h) {
        rr(x, y, w, h, 14, 0.11);
        outline(x, y, w, h, 14, 1, 0.3);
      },
      // A traces' run: fine copper, 45° corners
      trace(points, a = 0.36) {
        line(points, 1.3, a);
      },
      via(x, y) {
        ring(x, y, 2.4, 1, 0.45);
      },
      // A screw: its head, a cross cut in it, and the thin wall of the post it sits in (the Unmute's, in px)
      screw(x, y, r = 6.5, a = 0.7) {
        ring(x, y, r * 1.55, 1, a * 0.45);
        fillCircle(x, y, r, a);
        cut(() => {
          line([[x - r * 0.55, y], [x + r * 0.55, y]], r * 0.22, 1);
          line([[x, y - r * 0.55], [x, y + r * 0.55]], r * 0.22, 1);
        });
      },
      // A potentiometer from above, as it sits under a knob as clear as the panel's sheet, which shows exactly what's
      // under it: only its can's outline, one small gear round the shaft, and the shaft's hub, all centred, so it
      // reads as one thing; no louder than the quietest parts round it, the traces and 0402s (Noah: "lets make the
      // knobs just as transparent as the modules. Lets make the components within them much simpler, and subtler like
      // the other modules"). The tab that stops it turning, and three solder lugs on the side its legs come out
      // (`legs`: 1 below, -1 above)
      pot(x, y, r, legs = 1) {
        fillCircle(x, y, r, 0.05);
        ring(x, y, r, 1, 0.3);
        k.gear(x, y, r * 0.34, 12, r * 0.05, 0.6, 0.2);
        fillCircle(x, y, r * 0.12, 0.28);
        rr(x - r * 0.08, y - legs * r - legs * r * 0.14 - r * 0.07, r * 0.16, r * 0.14, 1.5, 0.3);
        for (const e of [-1, 0, 1]) {
          const lx = x + e * r * 0.48, ly = y + legs * (r + r * 0.08);
          const h = Math.max(7, r * 0.34);
          rr(lx - r * 0.07, legs > 0 ? ly : ly - h, r * 0.14, h, 1.5, 0.36);
        }
      },
      // A gear's outline: `teeth` flat-topped teeth `depth` out from radius `rad` (in, for a ring gear, when depth < 0),
      // in a fine line
      gear(x, y, rad, teeth, depth, w, a) {
        const step = TAU / teeth;
        g.beginPath();
        for (let t = 0; t < teeth; t++) {
          const a0 = t * step - Math.PI / 2;
          const pts = [[rad, a0], [rad + depth, a0 + step * 0.16], [rad + depth, a0 + step * 0.44], [rad, a0 + step * 0.6]];
          pts.forEach(([pr, pa], i) => {
            const px = x + Math.cos(pa) * pr, py = y + Math.sin(pa) * pr;
            t === 0 && i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
          });
        }
        g.closePath();
        g.lineWidth = w;
        g.strokeStyle = shade(a);
        g.lineJoin = "round";
        g.stroke();
      },
      // A DIP chip: its body, the notch at pin 1, the pins along its long sides, and through the package (as an x-ray
      // shows it) the die and the hair-fine bond wires from it to each pin's lead
      dip(x, y, w, h, pins) {
        const x0 = x - w / 2, y0 = y - h / 2;
        const per = pins / 2;
        for (let i = 0; i < per; i++) {
          const px = x0 + (w * (i + 0.5)) / per;
          rr(px - 1.6, y0 - 6, 3.2, 7, 0.8, 0.55);
          rr(px - 1.6, y0 + h - 1, 3.2, 7, 0.8, 0.55);
        }
        // The body, its pin-1 notch drawn into its outline (not cut through: the board shows under it, as in an x-ray)
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x0 + w, y0);
        g.lineTo(x0 + w, y0 + h);
        g.lineTo(x0, y0 + h);
        g.lineTo(x0, y + 3.6);
        g.arc(x0, y, 3.6, Math.PI / 2, -Math.PI / 2, true);
        g.closePath();
        g.fillStyle = shade(0.38);
        g.fill();
        const d = Math.min(w, h) * 0.32;
        rr(x - d / 2, y - d / 2, d, d, 1, 0.62);
        for (let i = 0; i < per; i++) {
          const px = x0 + (w * (i + 0.5)) / per;
          const sx = x - d / 2 + (d * (i + 0.5)) / per;
          line([[sx, y - d / 2], [px, y0 + 4]], 0.5, 0.42);
          line([[sx, y + d / 2], [px, y0 + h - 4]], 0.5, 0.42);
        }
        fillCircle(x0 + 5, y0 + h - 5, 1.6, 0.6);
      },
      // An axial resistor: its body, the color bands as denser stripes, and its two leads
      resistor(x, y, a = 0, len = 20) {
        at(x, y, a, () => {
          line([[-len / 2 - 6, 0], [len / 2 + 6, 0]], 0.9, 0.42);
          rr(-len / 2, -3, len, 6, 3, 0.3);
          for (const f of [-0.28, -0.1, 0.08, 0.3]) rr(f * len - 0.9, -3, 1.8, 6, 0.4, 0.45);
        });
      },
      // A glass signal diode: the clear body, the small die inside and the band at its cathode, its leads
      diode(x, y, a = 0) {
        at(x, y, a, () => {
          line([[-14, 0], [14, 0]], 0.9, 0.42);
          rr(-8, -3, 16, 6, 3, 0.2);
          rr(-1.6, -1.3, 3.2, 2.6, 0.5, 0.62);
          rr(4.4, -3, 1.8, 6, 0.5, 0.55);
        });
      },
      // A box film capacitor: its case, and the wound film inside as a few fine lines along it
      film(x, y, w, h, a = 0) {
        at(x, y, a, () => {
          rr(-w / 2, -h / 2, w, h, 2, 0.28);
          for (let i = 1; i < 4; i++) line([[-w / 2 + 2.5, -h / 2 + (h * i) / 4], [w / 2 - 2.5, -h / 2 + (h * i) / 4]], 0.5, 0.4);
          for (const e of [-1, 1]) line([[e * w * 0.3, h / 2], [e * w * 0.3, h / 2 + 5]], 0.9, 0.45);
        });
      },
      // An electrolytic capacitor from above: its can, the rolled foil inside as faint rings, the scored vent, and
      // the stripe marking its minus side
      electro(x, y, r) {
        fillCircle(x, y, r, 0.22);
        ring(x, y, r, 1, 0.45);
        for (const f of [0.38, 0.58, 0.78]) ring(x, y, r * f, 0.6, 0.32);
        // The vent scored into its top: folded metal, a little denser
        line([[x - r * 0.45, y], [x + r * 0.45, y]], 0.8, 0.5);
        line([[x, y - r * 0.45], [x, y + r * 0.45]], 0.8, 0.5);
        g.beginPath();
        g.arc(x, y, r - 1.2, Math.PI * 0.75, Math.PI * 1.25);
        g.lineWidth = 2;
        g.strokeStyle = shade(0.5);
        g.stroke();
      },
      // A ceramic disc capacitor: the disc, the plate inside, two legs
      ceramic(x, y, r = 4) {
        fillCircle(x, y, r, 0.3);
        fillCircle(x, y, r * 0.55, 0.42);
        line([[x - r * 0.4, y + r], [x - r * 0.4, y + r + 4]], 0.8, 0.45);
        line([[x + r * 0.4, y + r], [x + r * 0.4, y + r + 4]], 0.8, 0.45);
      },
      // A transistor in a TO-92 case from above: the half-round body, the die inside, three legs
      transistor(x, y, a = 0) {
        at(x, y, a, () => {
          g.beginPath();
          g.moveTo(-6, 0);
          g.arc(0, 0, 6, Math.PI, 0);
          g.closePath();
          g.fillStyle = shade(0.36);
          g.fill();
          rr(-1.4, -3.4, 2.8, 2.6, 0.5, 0.62);
          for (const e of [-1, 0, 1]) line([[e * 3.2, 0], [e * 3.2, 7]], 0.9, 0.5);
        });
      },
      // A 5 mm LED from above: its lens, the die and its cup, the flat that marks the cathode, two legs
      led(x, y) {
        // The lens, its flat (the cathode side) drawn into its outline
        const flat = Math.acos(4.4 / 5.2);
        g.beginPath();
        g.arc(x, y, 5.2, flat, Math.PI * 2 - flat);
        g.closePath();
        g.fillStyle = shade(0.2);
        g.fill();
        g.lineWidth = 0.8;
        g.strokeStyle = shade(0.4);
        g.stroke();
        rr(x - 1.3, y - 1.3, 2.6, 2.6, 0.5, 0.65);
        ring(x, y, 2.6, 0.7, 0.45);
        line([[x - 1.8, y + 5.2], [x - 1.8, y + 10]], 0.8, 0.45);
        line([[x + 1.8, y + 5.2], [x + 1.8, y + 10]], 0.8, 0.45);
      },
      // A 1/4" jack at the board's edge, its opening facing out (side: -1 left, 1 right): the body, the barrel's
      // ring, the tip and sleeve contacts as springs of metal
      jack(x, y, side) {
        const w = 26, h = 24, x0 = side < 0 ? x : x - w;
        rr(x0, y - h / 2, w, h, 3, 0.26);
        const bx = side < 0 ? x0 + 8 : x0 + w - 8;
        ring(bx, y, 7, 1.4, 0.45);
        fillCircle(bx, y, 2.4, 0.5);
        line([[bx - side * 4, y - 6], [bx - side * 14, y - 3], [bx - side * 18, y - 6]], 1, 0.5);
        line([[bx - side * 4, y + 6], [bx - side * 15, y + 7]], 1, 0.5);
      },
      // A DC power jack: its housing, the center pin and its spring contact
      dc(x, y) {
        rr(x, y, 26, 20, 3, 0.26);
        ring(x + 9, y + 10, 5, 1.2, 0.45);
        fillCircle(x + 9, y + 10, 1.6, 0.6);
        line([[x + 15, y + 6], [x + 22, y + 10], [x + 15, y + 14]], 0.9, 0.5);
      },
      // An RCA jack from above: its collar, the center pin
      rca(x, y) {
        fillCircle(x, y, 6, 0.28);
        ring(x, y, 6, 1, 0.45);
        fillCircle(x, y, 2, 0.6);
      },
      // A spring, from (x0, y) to (x1, y): its coils seen from the side, as loops
      spring(x0, x1, y, turns, amp = 4.2, a = 0.36) {
        g.beginPath();
        const n = turns * 24;
        for (let i = 0; i <= n; i++) {
          const t = i / n, th = TAU * turns * t;
          const px = x0 + (x1 - x0) * t + 2.4 * Math.cos(th), py = y + amp * Math.sin(th);
          i ? g.lineTo(px, py) : g.moveTo(px, py);
        }
        g.lineWidth = 0.85;
        g.strokeStyle = shade(a);
        g.stroke();
      },
      // A transducer at one end of a spring tank: its bracket, the coil wound on its bobbin (fine turns across), and
      // the small magnet the springs hang from
      transducer(x, y, w, h) {
        rr(x, y, w, h, 3, 0.16);
        outline(x, y, w, h, 3, 0.8, 0.32);
        rr(x + 5, y + 10, w - 10, h - 20, 2, 0.24);
        for (let i = 0; i < 9; i++) line([[x + 6, y + 13 + ((h - 26) * i) / 8], [x + w - 6, y + 13 + ((h - 26) * i) / 8]], 0.5, 0.48);
        rr(x + w / 2 - 4, y + h / 2 - 5, 8, 10, 1.5, 0.58);
      },
      // A rubber grommet holding the tank's insides off its pan
      grommet(x, y) {
        ring(x, y, 4.5, 1.6, 0.36);
        fillCircle(x, y, 1.4, 0.45);
      },
    };
    return k;
  }


  // The main module's own parts (../unmute/glow.js, moduleMasks, as of Nov 16, 22:23), copied as they are, in button
  // radii. Drawn through k.main(x, y, u, draw), which places them at (x, y) at u px to a radius: about 170 on a
  // desktop screen for the views (the main module's own size), half that inside the panels, which are smaller things.
  function MainKit(g) {
    const shade = (a) => `rgba(255,255,255,${a})`;
    const circle = (x, y, r) => {
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
    };
    const line = (points, w, a) => {
      g.beginPath();
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.lineWidth = w;
      g.strokeStyle = shade(a);
      g.lineCap = g.lineJoin = "round";
      g.stroke();
    };
    const m = {
      line,
      screw(x, y, r, a) {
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
      },
      connector(x, y, w, h, pins, a) {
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
      },
      chip(x, y, w, h, a) {
        g.beginPath();
        g.roundRect(x, y, w, h, 0.04);
        g.fillStyle = shade(a);
        g.fill();
        for (let i = 0; i < 5; i++) {
          const px = x + (w * (i + 0.5)) / 5;
          line([[px, y - 0.08], [px, y]], 0.03, 0.5);
          line([[px, y + h], [px, y + h + 0.08]], 0.03, 0.5);
        }
      },
      via(x, y) {
        circle(x, y, 0.035);
        g.lineWidth = 0.014;
        g.strokeStyle = shade(0.45);
        g.stroke();
      },
      shieldCan(x, y) {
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
        m.bga(x, y, 0.56, 6);
      },
      bga(x, y, s, n) {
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
      },
      qfn(x, y) {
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
      },
      cap0402(x, y, upright) {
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
      },
      inductor(x, y) {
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
      },
      crystal(x, y) {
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
      },
      tantalum(x, y) {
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
      },
      fiducial(x, y) {
        circle(x, y, 0.03);
        g.fillStyle = shade(0.62);
        g.fill();
        circle(x, y, 0.075);
        g.lineWidth = 0.01;
        g.strokeStyle = shade(0.26);
        g.stroke();
      },
      // The board itself, as the main module draws its own
      board(x, y, w, h) {
        g.beginPath();
        g.roundRect(x, y, w, h, 0.35);
        g.fillStyle = shade(0.13);
        g.fill();
        g.lineWidth = 0.03;
        g.strokeStyle = shade(0.3);
        g.stroke();
      },
      // A run of traces (the main module's: 0.025 wide at 0.38), and a bus of them (0.022 at 0.35)
      trace(points) {
        line(points, 0.025, 0.38);
      },
      // A matched pair: two traces side by side, with a serpentine evening out their lengths where it runs straight
      pair(points, loops = 0, at = 0.5, a = 0.4) {
        for (const off of [-0.026, 0.026]) {
          const pts = [];
          points.forEach(([x, y], i) => {
            const [nx, ny] = points[Math.min(points.length - 1, i + 1)];
            const [px, py] = points[Math.max(0, i - 1)];
            const dx = nx - px, dy = ny - py, l = Math.hypot(dx, dy) || 1;
            pts.push([x - (dy / l) * off, y + (dx / l) * off]);
          });
          if (loops) {
            // The serpentine, on the longest straight run, from `at` along it
            let best = 0, bl = 0;
            for (let i = 0; i < pts.length - 1; i++) {
              const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
              if (l > bl) (bl = l), (best = i);
            }
            const [ax, ay] = pts[best], [bx, by] = pts[best + 1];
            const ux = (bx - ax) / bl, uy = (by - ay) / bl;
            const s0 = bl * at - loops * 0.085;
            const wig = [];
            let s = s0;
            wig.push([ax + ux * s, ay + uy * s]);
            for (let i = 0; i < loops * 2; i++) {
              const up = i % 2 ? 0 : -0.13;
              const p0 = [ax + ux * s + uy * up * -1, ay + uy * s + ux * up];
              wig.push(p0);
              s += 0.085;
              wig.push([ax + ux * s + uy * up * -1, ay + uy * s + ux * up]);
              wig.push([ax + ux * s, ay + uy * s]);
            }
            pts.splice(best + 1, 0, ...wig);
          }
          line(pts, 0.016, a);
        }
      },
      // A flex cable: its polyimide band and the fine traces along it, following a path
      flex(points, width, traces, a = 0.35, band = 0.12) {
        line(points, width, band);
        for (let t = 0; t < traces; t++) {
          const off = (t - (traces - 1) / 2) * (width / (traces + 1));
          const pts = points.map(([x, y], i) => {
            const [nx, ny] = points[Math.min(points.length - 1, i + 1)];
            const [px, py] = points[Math.max(0, i - 1)];
            const dx = nx - px, dy = ny - py, l = Math.hypot(dx, dy) || 1;
            return [x - (dy / l) * off, y + (dx / l) * off];
          });
          line(pts, 0.012, a);
        }
      },
    };
    return m;
  }

  const PANELS = {
    grain: {
      width: 280,
      height: 380,
      knobs: [["drive", 140, 150, 88], ["grain", 80, 246, 56], ["punch", 200, 246, 56]],
      window: [28, 320, 224, 32], // the Unmute's window imprinted near the bottom (x, y, w, h): empty, the board seen faintly through it, so kept calm there
      fixed(k) {
        k.board(14, 14, 252, 352);
        for (const [x, y] of [[30, 30], [250, 30], [30, 350], [250, 350]]) k.screw(x, y);
        // The traces, under everything
        const T = k.trace;
        // Power: the jack at the top → its filter cap; the LED and its resistor off it; and down the right side, past
        // the drive pot, to the op-amp's supply, with its 0402s beside the run
        T([[215, 32], [232, 32], [232, 61]]);
        T([[140, 88], [140, 98], [172, 98], [172, 81]]);
        T([[186, 78], [214, 78], [223, 70]]);
        T([[232, 79], [232, 120], [196, 156], [196, 196], [180, 212], [168, 212], [158, 222], [158, 229]]);
        T([[196, 176], [206, 176]]);
        // In: the jack at the left → its resistor → the op-amp's input; a film cap from there to ground
        T([[40, 190], [46, 190]]);
        T([[78, 190], [96, 190], [110, 204], [110, 217], [122, 229]]);
        T([[66, 160], [66, 182], [74, 190]]);
        T([[54, 160], [54, 170]]);
        // The drive pot is the op-amp's feedback: its outer lugs straight down into it, its middle one to ground
        T([[124, 197], [124, 214], [134, 224], [134, 229]]);
        T([[156, 197], [156, 214], [146, 224], [146, 229]]);
        T([[140, 197], [140, 206]]);
        // The op-amp's output → the clipping diodes, back to back to ground → the grain pot → under the window to the
        // punch pot → up the right side to the out jack
        T([[122, 265], [122, 278], [114, 286], [114, 310], [126, 310]]);
        T([[114, 296], [126, 296]]);
        T([[154, 296], [166, 296], [166, 310], [154, 310]]);
        T([[114, 303], [100, 303], [90, 293], [90, 276]]);
        T([[70, 276], [70, 288]]);
        T([[80, 276], [80, 312], [94, 326], [186, 326], [200, 312], [200, 276]]);
        T([[190, 276], [190, 288]]);
        T([[210, 276], [210, 284], [226, 284], [236, 274], [236, 214], [248, 202]]);
        T([[87, 357], [72, 357]]);
        T([[193, 357], [208, 357]]);
        for (const [x, y] of [[140, 98], [196, 156], [54, 170], [140, 206], [166, 303], [70, 288], [190, 288], [236, 274], [72, 357], [208, 357], [100, 303]]) k.via(x, y);
        // The pots, under the knobs
        k.pot(140, 150, 33);
        k.pot(80, 246, 21);
        k.pot(200, 246, 21);
        // The op-amp between the small pots, and around it
        k.dip(140, 247, 48, 24, 8);
        k.resistor(62, 190, 0, 20);
        k.resistor(172, 78, 0, 16);
        k.film(60, 150, 18, 9);
        k.electro(232, 70, 9);
        k.jack(14, 190, -1);
        k.jack(266, 190, 1);
        k.dc(196, 22);
        // From the main module, at half its size: the fine connector it plugs into the backplane by, 0402s by the
        // op-amp's supply, fiducials, and stitching vias up its edges
        const U = 85;
        k.main(140, 356, U, (m) => m.connector(-0.62, -0.08, 1.24, 0.16, 12, 0.5));
        k.main(208, 176, U, (m) => m.cap0402(0, 0, true));
        k.main(216, 176, U, (m) => m.cap0402(0, 0, true));
        k.main(48, 32, U, (m) => m.fiducial(0, 0));
        k.main(250, 58, U, (m) => m.fiducial(0, 0));
        for (let y = 74; y <= 166; y += 14) k.main(21, y, U, (m) => m.via(0, 0));
        for (let y = 98; y <= 166; y += 14) k.main(259, y, U, (m) => m.via(0, 0));
      },
      moving(k) {
        // The clipping diodes, back to back, and the LED: what lights with the drive
        k.diode(140, 296, 0);
        k.diode(140, 310, Math.PI);
        k.led(140, 80);
      },
    },

    ether: {
      width: 420,
      height: 400,
      knobs: [["size", 110, 150, 92], ["mix", 310, 150, 92], ["tone", 150, 262, 56], ["clip", 270, 262, 56]],
      window: [28, 340, 364, 32],
      fixed(k) {
        k.board(14, 14, 392, 372);
        for (const [x, y] of [[30, 30], [390, 30], [30, 370], [390, 370]]) k.screw(x, y);
        const T = k.trace;
        // In and out at the sides, through their coupling caps to the tone and clip stages
        T([[40, 150], [46, 150], [46, 236], [60, 250], [60, 253]]);
        T([[380, 150], [374, 150], [374, 236], [360, 250], [360, 253]]);
        T([[69, 262], [97, 262]]);
        T([[351, 262], [323, 262]]);
        // The big pots: size into the driver, mix out of the recovery stage, their middles down to the small stages,
        // and each to its cable from the tank
        T([[127, 200], [127, 214], [158, 214], [165, 206]]);
        T([[175, 205], [183, 205], [192, 196], [192, 168]]);
        T([[293, 200], [293, 214], [262, 214], [255, 206]]);
        T([[245, 205], [237, 205], [228, 196], [228, 168]]);
        T([[93, 200], [93, 208], [78, 208], [68, 198]]);
        T([[327, 200], [327, 208], [342, 208], [352, 198]]);
        T([[110, 200], [110, 230], [100, 240], [100, 247]]);
        T([[310, 200], [310, 230], [320, 240], [320, 247]]);
        // The driver and recovery stages between the big pots
        T([[168, 135], [168, 124], [192, 124], [192, 132]]);
        T([[252, 135], [252, 124], [228, 124], [228, 132]]);
        T([[184, 120], [184, 124]]);
        T([[236, 120], [236, 124]]);
        T([[210, 105], [210, 98]]);
        T([[210, 216], [210, 222]]);
        // The clipping stage between the small pots: its diodes into the chip, the pots' lugs into the diodes and their
        // resistors
        T([[196, 232], [194, 234], [194, 245]]);
        T([[224, 232], [226, 234], [226, 245]]);
        T([[196, 292], [194, 290], [194, 279]]);
        T([[224, 292], [226, 290], [226, 279]]);
        T([[160, 292], [160, 300], [188, 300], [196, 292]]);
        T([[260, 292], [260, 300], [232, 300], [224, 292]]);
        T([[140, 292], [140, 306], [100, 306], [100, 277]]);
        T([[280, 292], [280, 306], [320, 306], [320, 277]]);
        T([[150, 292], [150, 314]]);
        T([[270, 292], [270, 314]]);
        // Power, from the connector (the backplane's) up to the inductor and the tantalum, and on into the board
        T([[157, 377], [140, 377], [124, 361], [74, 361], [60, 347], [60, 336]]);
        T([[263, 377], [280, 377], [296, 361], [346, 361], [362, 345], [362, 326]]);
        T([[60, 300], [60, 288]]);
        T([[362, 310], [362, 288]]);
        for (const [x, y] of [[210, 98], [210, 222], [150, 314], [270, 314], [60, 288], [362, 288], [140, 306], [280, 306]]) k.via(x, y);
        // The pots
        k.pot(110, 150, 35);
        k.pot(310, 150, 35);
        k.pot(150, 262, 21);
        k.pot(270, 262, 21);
        // The driver and recovery stages
        k.dip(210, 150, 48, 24, 8);
        k.transistor(210, 112, Math.PI);
        k.resistor(168, 150, Math.PI / 2, 18);
        k.resistor(252, 150, Math.PI / 2, 18);
        k.ceramic(184, 112);
        k.ceramic(236, 112);
        k.film(170, 196, 18, 9);
        k.film(250, 196, 18, 9);
        k.led(210, 206);
        // The clipping stage
        k.dip(210, 262, 44, 22, 8);
        k.diode(210, 232, 0);
        k.diode(210, 292, Math.PI);
        k.resistor(100, 262, Math.PI / 2, 18);
        k.resistor(320, 262, Math.PI / 2, 18);
        k.electro(60, 262, 9);
        k.electro(360, 262, 9);
        k.jack(14, 150, -1);
        k.jack(406, 150, 1);
        // The spring tank across the top: its pan, its lip, the grommets, the transducers at each end, the RCA jacks
        // under them and the cables from them down past the big pots
        k.rr(46, 22, 328, 68, 6, 0.07);
        k.g.beginPath();
        k.g.roundRect(46, 22, 328, 68, 6);
        k.g.lineWidth = 1.2;
        k.g.strokeStyle = k.shade(0.32);
        k.g.stroke();
        k.g.beginPath();
        k.g.roundRect(50, 26, 320, 60, 4);
        k.g.lineWidth = 0.7;
        k.g.strokeStyle = k.shade(0.2);
        k.g.stroke();
        for (const [x, y] of [[54, 30], [366, 30], [54, 82], [366, 82]]) k.grommet(x, y);
        k.transducer(60, 34, 24, 44);
        k.transducer(336, 34, 24, 44);
        k.rca(72, 100);
        k.rca(348, 100);
        for (const [sx, c1x, c2x, ex] of [[72, 62, 60, 66], [348, 358, 360, 354]]) {
          k.g.beginPath();
          k.g.moveTo(sx, 106);
          k.g.bezierCurveTo(c1x, 130, c2x, 170, ex, 192);
          k.g.lineWidth = 1.6;
          k.g.strokeStyle = k.shade(0.32);
          k.g.lineCap = "round";
          k.g.stroke();
          k.ring(ex, 194, 2.6, 1.2, 0.5);
        }
        // From the main module, at half its size: the connector it plugs into the backplane by, its power section's
        // inductor and tantalum, fiducials, stitching vias up its edges
        const U = 85;
        k.main(210, 377, U, (m) => m.connector(-0.62, -0.08, 1.24, 0.16, 12, 0.5));
        k.main(60, 318, U, (m) => m.inductor(0, 0));
        k.main(362, 318, U, (m) => m.tantalum(0, 0));
        k.main(30, 330, U, (m) => m.fiducial(0, 0));
        k.main(390, 330, U, (m) => m.fiducial(0, 0));
        k.main(210, 318, U, (m) => m.fiducial(0, 0));
        for (const x of [21, 399]) for (let y = 176; y <= 232; y += 14) k.main(x, y, U, (m) => m.via(0, 0));
      },
      moving(k) {
        // Three springs between the transducers, hung from their magnets by small hooks: what rings with the reverb
        for (const y of [46, 56, 66]) {
          k.line([[72, 56], [86, y]], 0.8, 0.4);
          k.line([[348, 56], [334, y]], 0.8, 0.4);
          k.spring(86, 334, y, 40, 3.6);
        }
      },
    },
  };


  /*
    The modules behind the views (Noah, Nov 17: "Lets also design the module behind the VST's themselves (they should
    layer) and the module behind the about screen"). Each is drawn around the middle of its view, in px, at the main
    module's own size (U = 170 px to a button radius, as on a desktop screen), and seen through the screen's plastic
    as the main module is.
    - effects: a backplane the two panels mount on. Standoffs at each panel's corners; under each panel's own
      connector, the receptacle it plugs into; a flex carrying the signal from Grain to Ether under the gap between
      them; a DSP under its shield can with its crystal at the left, the power section at the right (an inductor, a
      regulator, tantalums), a matched pair and the supply along the top to a connector in its middle, whose flex
      runs up off the board toward the button's view (centred under the button). The panels' rects are those of the
      Unmute's rack side by side. The DSP's trace runs into Grain's receptacle, the supply into Ether's.
    - effectsStacked: the same backplane for a narrow screen, where the panels stack (same API, its own slots).
    - Each has `size` (its board, w × h px) and `flexTo` (where its flex toward the button ends, px from the middle).
    - about: a quieter board behind the words: a battery behind the text (just its outline, the faintest thing here),
      its tabs to a protection board and its connector at the top; a USB-C port at the left with its controller and
      crystal; a radio under its shield can at the right with its antenna meandering down the edge; a flex off the
      bottom edge toward the button's view below.
  */
  const U = 170;
  // A board's mounts for the panels: standoffs under each panel's four corner screws, and under each panel's own
  // connector the receptacle it plugs into (at the panels' own scale, as wide as the connector it takes: two rows of pins)
  function mounts(k, V) {
    for (const [x, y, w, h] of Object.values(V.slots))
      for (const [sx, sy] of [[x + 24, y + 24], [x + w - 24, y + 24], [x + 24, y + h - 24], [x + w - 24, y + h - 24]])
        k.main(sx, sy, U, (m) => m.screw(0, 0, 0.09, 0.75));
    for (const [x, y] of Object.values(V.connectors))
      k.main(x, y, 85, (m) => {
        m.connector(-0.68, -0.13, 1.36, 0.13, 14, 0.5);
        m.connector(-0.68, 0.0, 1.36, 0.13, 14, 0.5);
      });
  }
  const VIEWS = {
    effects: {
      size: [1120, 660], // the board, around the view's middle
      // The panels as the Unmute's rack sets them side by side, around its middle
      slots: { grain: [-368, -190, 280, 380], ether: [-52, -200, 420, 400] },
      connectors: { grain: [-228, 166], ether: [158, 177] }, // where each panel's own connector sits
      // The flex up toward the button's view, centred under the button (x = 0): its connector on the board's top
      // edge (102 × 27 px, x -51..51, y -322..-295), the flex 85 px wide with 8 traces, running up to flexTo (px from
      // the middle, negative is up). The Unmute's cables from the button meet it there; set flexTo to move its end.
      flexTo: -600,
      fixed(k) {
        const M = (x, y, draw) => k.main(x, y, U, draw);
        const [W, H] = this.size;
        M(0, 0, (m) => m.board(-W / 2 / U, -H / 2 / U, W / U, H / U));
        for (const [x, y] of [[-512, -282], [512, -282], [-512, 282], [512, 282]]) M(x, y, (m) => m.screw(0, 0, 0.13, 0.7));
        mounts(k, this);
        // The flex from Grain's receptacle to Ether's, under the gap and below the panels: its band
        k.line(this.bridge(0), 26, 0.12);
        // The DSP at the left: its shield can, crystal, capacitors, and its trace into Grain's receptacle, from below
        M(-462, -70, (m) => m.shieldCan(0, 0));
        M(-462, 96, (m) => m.crystal(0, 0));
        for (const [x, y] of [[-500, -160], [-470, -160], [-500, 22], [-470, 22]]) M(x, y, (m) => m.cap0402(0, 0, false));
        M(0, 0, (m) => {
          m.trace([[-462 / U, 113 / U], [-462 / U, 200 / U], [-436 / U, 226 / U], [-296 / U, 226 / U], [-270 / U, 200 / U], [-270 / U, 172 / U]]);
        });
        // The power section at the right: inductor, regulator, tantalums, capacitors, and its supply into Ether's
        // receptacle, from below
        M(464, -150, (m) => m.inductor(0, 0));
        M(464, -40, (m) => m.qfn(0, 0));
        M(464, 70, (m) => m.tantalum(0, 0));
        M(464, 124, (m) => m.tantalum(0, 0));
        for (const [x, y] of [[404, -40], [524, -40], [404, -18], [524, -18]]) M(x, y, (m) => m.cap0402(0, 0, false));
        M(0, 0, (m) => {
          m.trace([[464 / U, -114 / U], [464 / U, -80 / U]]);
          m.trace([[464 / U, 0 / U], [464 / U, 52 / U]]);
          m.trace([[464 / U, 85 / U], [464 / U, 109 / U]]);
          m.trace([[464 / U, 140 / U], [464 / U, 220 / U], [422 / U, 262 / U], [226 / U, 262 / U], [200 / U, 236 / U], [200 / U, 183 / U]]);
        });
        // A connector in the middle of the top edge, its flex up off the board toward the button; into it from the left
        // a matched pair from the DSP, and from the right the power section's supply
        M(0, 0, (m) => {
          m.pair([[-462 / U, -142 / U], [-462 / U, -238 / U], [-420 / U, -266 / U], [-64 / U, -266 / U], [-40 / U, -290 / U]], 6, 0.5);
          m.trace([[464 / U, -186 / U], [464 / U, -238 / U], [436 / U, -266 / U], [64 / U, -266 / U], [40 / U, -290 / U]]);
          m.connector(-51 / U, -322 / U, 0.6, 0.16, 8, 0.55);
          m.flex([[0, -322 / U], [0, this.flexTo / U]], 0.5, 8, 0.35, 0.14);
        });
        // Stitching vias along the edges, fiducials in three corners
        M(0, 0, (m) => {
          for (let x = -440; x <= 440; x += 27) if (Math.abs(x) > 76) m.via(x / U, -312 / U);
          for (let x = -440; x <= 440; x += 27) m.via(x / U, 312 / U);
          for (let y = -230; y <= 230; y += 27) {
            if (y < -160 || y > 20) m.via(-542 / U, y / U);
            m.via(542 / U, y / U);
          }
          for (const [x, y] of [[-470, -290], [470, 290], [-470, 290]]) m.fiducial(x / U, y / U);
        });
      },
      // The bridge's path, offset by o px across it (inside its corners for o > 0)
      bridge(o) {
        const [gx, gy] = this.connectors.grain, [ex, ey] = this.connectors.ether;
        return [[gx + o, gy + 12], [gx + o, 262 - o], [ex - o, 262 - o], [ex - o, ey + 12]];
      },
      moving(k) {
        // The signal on the flex between the panels: its fine traces, side by side round its corners
        for (let t = -3; t <= 3; t++) k.line(this.bridge(t * 3.2), 1.6, 0.4);
      },
    },

    // The same backplane on a narrow screen, where the Unmute stacks the panels (its fit(): under 680 px wide, Grain
    // above Ether, 36 px apart, centred, the column scaled down to fit). The same parts, moved round the column: the DSP
    // at Grain's left, the power section at its right, the connector up toward the button above Grain, and the flex
    // from Grain to Ether out through the gap between them, down Ether's right side and in under it. 680 × 1000: on a
    // phone (the column at about 0.8) the screen shows it to about 234 px either side of the middle, so the panels'
    // own sides and the flex's run down the right, and the rest further out on a wider window.
    effectsStacked: {
      size: [680, 1000],
      slots: { grain: [-140, -408, 280, 380], ether: [-210, 8, 420, 400] },
      connectors: { grain: [0, -52], ether: [0, 385] },
      // The flex up toward the button's view, centred: its connector on the board's top edge (102 × 27 px,
      // x -51..51, y -478..-451), the flex 85 px wide with 8 traces, running up to flexTo
      flexTo: -760,
      fixed(k) {
        const M = (x, y, draw) => k.main(x, y, U, draw);
        const [W, H] = this.size;
        M(0, 0, (m) => m.board(-W / 2 / U, -H / 2 / U, W / U, H / U));
        for (const [x, y] of [[-292, -452], [292, -452], [-292, 452], [292, 452]]) M(x, y, (m) => m.screw(0, 0, 0.13, 0.7));
        mounts(k, this);
        // The flex from Grain's receptacle to Ether's: its band
        k.line(this.bridge(0), 26, 0.12);
        // The DSP at Grain's left (its shield can a little smaller than on the wide board, to fit beside the panel), its
        // capacitors and crystal, and its trace into Grain's receptacle from below, through the gap
        k.main(-226, -300, 140, (m) => m.shieldCan(0, 0));
        for (const [x, y] of [[-262, -376], [-240, -376], [-188, -222], [-166, -222]]) M(x, y, (m) => m.cap0402(0, 0, false));
        M(-226, -170, (m) => m.crystal(0, 0));
        M(0, 0, (m) => {
          m.trace([[-226 / U, -241 / U], [-226 / U, -187 / U]]);
          m.trace([[-226 / U, -153 / U], [-226 / U, -56 / U], [-190 / U, -20 / U], [-44 / U, -20 / U], [-30 / U, -34 / U], [-30 / U, -44 / U]]);
        });
        // The power section at Grain's right: inductor, regulator, tantalums, capacitors, and its supply into Grain's
        // receptacle from above (Grain passes it on to Ether through the flex)
        M(232, -340, (m) => m.inductor(0, 0));
        M(232, -236, (m) => m.qfn(0, 0));
        M(232, -150, (m) => m.tantalum(0, 0));
        M(232, -96, (m) => m.tantalum(0, 0));
        for (const [x, y] of [[172, -236], [292, -236], [172, -214], [292, -214]]) M(x, y, (m) => m.cap0402(0, 0, false));
        M(0, 0, (m) => {
          m.trace([[232 / U, -305 / U], [232 / U, -275 / U]]);
          m.trace([[232 / U, -197 / U], [232 / U, -165 / U]]);
          m.trace([[232 / U, -135 / U], [232 / U, -111 / U]]);
          m.trace([[205 / U, -96 / U], [84 / U, -96 / U], [50 / U, -62 / U]]);
        });
        // The connector up toward the button, above Grain: into it from the left a matched pair from the DSP, from the
        // right the supply; its flex up off the board
        M(0, 0, (m) => {
          m.pair([[-212 / U, -359 / U], [-212 / U, -410 / U], [-188 / U, -434 / U], [-64 / U, -434 / U], [-40 / U, -458 / U]], 3, 0.5);
          m.trace([[232 / U, -376 / U], [232 / U, -410 / U], [208 / U, -434 / U], [64 / U, -434 / U], [40 / U, -458 / U]]);
          m.connector(-51 / U, -478 / U, 0.6, 0.16, 8, 0.55);
          m.flex([[0, -478 / U], [0, this.flexTo / U]], 0.5, 8, 0.35, 0.14);
        });
        // Stitching vias along the edges, fiducials in three corners
        M(0, 0, (m) => {
          for (let x = -260; x <= 260; x += 26) {
            if (Math.abs(x) > 76) m.via(x / U, -482 / U);
            m.via(x / U, 482 / U);
          }
          for (let y = -400; y <= 400; y += 26) {
            m.via(-322 / U, y / U);
            m.via(322 / U, y / U);
          }
          for (const [x, y] of [[-292, -392], [292, 392], [-292, 392]]) m.fiducial(x / U, y / U);
        });
      },
      // The flex's path, offset by o px across it: down from Grain's receptacle into the gap, out to the right, down
      // past Ether's side, under it and up into Ether's receptacle
      bridge(o) {
        const [gx, gy] = this.connectors.grain, [ex, ey] = this.connectors.ether;
        const mid = -10, right = 232, low = 432;
        return [[gx + o, gy + 12], [gx + o, mid - o], [right + o, mid - o], [right + o, low + o], [ex - o, low + o], [ex - o, ey + 12]];
      },
      moving(k) {
        for (let t = -3; t <= 3; t++) k.line(this.bridge(t * 3.2), 1.6, 0.4);
      },
    },

    about: {
      // The flex off the bottom edge toward the button's view below: its connector centred at (0, 300) (136 × 27 px),
      // the flex 99 px wide (10 traces) down the middle, ending flexTo px below the view's middle
      flexTo: 600,
      size: [1240, 760],
      fixed(k) {
        const M = (x, y, draw) => k.main(x, y, U, draw);
        const W = 1240, H = 760;
        M(0, 0, (m) => m.board(-W / 2 / U, -H / 2 / U, W / U, H / U));
        for (const [x, y] of [[-572, -332], [572, -332], [-572, 332], [572, 332]]) M(x, y, (m) => m.screw(0, 0, 0.13, 0.7));
        // The battery behind the words: just its pouch's outline and seal, very faint, its two tabs up to the
        // protection board, the protection IC and its capacitors, and its connector
        const g = k.g;
        g.beginPath();
        g.roundRect(-270, -200, 540, 430, 28);
        g.fillStyle = k.shade(0.045);
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = k.shade(0.16);
        g.stroke();
        g.beginPath();
        g.roundRect(-258, -188, 516, 406, 20);
        g.lineWidth = 1.5;
        g.strokeStyle = k.shade(0.1);
        g.stroke();
        for (const x of [-44, 44]) {
          g.beginPath();
          g.roundRect(x - 9, -246, 18, 52, 3);
          g.fillStyle = k.shade(0.3);
          g.fill();
        }
        g.beginPath();
        g.roundRect(-120, -300, 240, 56, 10);
        g.fillStyle = k.shade(0.14);
        g.fill();
        M(-70, -272, (m) => m.qfn(0, 0));
        for (const [x, y] of [[-18, -284], [-18, -260], [20, -284], [20, -260]]) M(x, y, (m) => m.cap0402(0, 0, false));
        M(74, -272, (m) => m.connector(-0.22, -0.1, 0.44, 0.2, 4, 0.55));
        // A USB-C port at the left edge: its shell, the tongue inside, its two rows of pins; its controller and crystal
        g.beginPath();
        g.roundRect(-620, -26, 84, 52, 26);
        g.fillStyle = k.shade(0.2);
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = k.shade(0.46);
        g.stroke();
        g.beginPath();
        g.roundRect(-604, -8, 56, 16, 3);
        g.fillStyle = k.shade(0.42);
        g.fill();
        for (let i = 0; i < 12; i++) for (const y of [-14, 14]) k.line([[-538 + i * 5.2, y - 3], [-538 + i * 5.2, y + 3]], 1.4, 0.5);
        M(-450, -40, (m) => m.qfn(0, 0));
        M(-450, 96, (m) => m.crystal(0, 0));
        for (const [x, y] of [[-372, -64], [-372, -16], [-528, 54], [-500, 54]]) M(x, y, (m) => m.cap0402(0, 0, true));
        M(0, 0, (m) => {
          m.pair([[-536 / U, 0], [-490 / U, 0], [-480 / U, -40 / U]], 0);
          m.trace([[-450 / U, 0], [-450 / U, 62 / U]]);
          m.trace([[-450 / U, -79 / U], [-450 / U, -272 / U], [-118 / U, -272 / U]]);
        });
        // A radio at the right, under its shield can, and a matched pair from it to the battery's board
        M(452, -110, (m) => m.shieldCan(0, 0));
        for (const [x, y] of [[410, -204], [440, -204]]) M(x, y, (m) => m.cap0402(0, 0, false));
        for (const [x, y] of [[478, -6], [478, 18]]) M(x, y, (m) => m.cap0402(0, 0, true));
        M(0, 0, (m) => m.pair([[372 / U, -150 / U], [196 / U, -150 / U], [150 / U, -196 / U], [150 / U, -272 / U], [118 / U, -272 / U]], 3, 0.45));
        // A flex off the bottom edge, toward the button's view below
        M(0, 300, (m) => m.connector(-0.4, -0.08, 0.8, 0.16, 10, 0.55));
        M(0, 0, (m) => m.flex([[0, 314 / U], [0, this.flexTo / U]], 0.58, 10, 0.35, 0.14));
        // Stitching vias, fiducials
        M(0, 0, (m) => {
          for (let x = -500; x <= 500; x += 27) if (Math.abs(x) > 90) m.via(x / U, 352 / U);
          for (let x = -500; x <= 500; x += 27) if (Math.abs(x) > 140) m.via(x / U, -352 / U);
          for (let y = -280; y <= 280; y += 27) if (Math.abs(y) > 40) m.via(-602 / U, y / U);
          for (const [x, y] of [[-520, -330], [520, 330], [-520, 330]]) m.fiducial(x / U, y / U);
        });
      },
      moving(k) {
        // The radio's antenna, meandering down the right edge: what could send with the music
        const pts = [[504, -38]];
        let x = 504;
        for (let i = 0; i < 18; i++) {
          const y = -20 + i * 16;
          pts.push([x, y]);
          x = x === 504 ? 592 : 504;
          pts.push([x, y]);
        }
        pts.push([x, 268]);
        k.line(pts, 3, 0.36);
      },
    },
  };

  // The three channels, as the Unmute's module renders: r the fixed parts sharp, g everything spread, b the moving
  // parts sharp. `sharp` and `spread` are blurs in px. Each channel is drawn sharp, then blurred once as a whole.
  // origin: where (0, 0) of the drawing lands, in px (the panels draw from their top left, the views from their middle)
  // crisp: put the whole drawing, unblurred, in alpha too (for seeing the parts without the plastic); else alpha is 255
  function render(width, height, fixed, moving, scale = 2, { sharp = 0.9, spread = 10, origin = [0, 0], crisp = false } = {}) {
    const W = Math.round(width * scale), H = Math.round(height * scale);
    const layer = (draw) => {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const g = c.getContext("2d");
      g.setTransform(scale, 0, 0, scale, origin[0] * scale, origin[1] * scale);
      draw(Kit(g));
      return c;
    };
    const f = layer(fixed), mv = layer(moving);
    const blurred = (layers, px) => {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.filter = `blur(${(px * scale).toFixed(2)}px)`;
      for (const l of layers) g.drawImage(l, 0, 0);
      const d = g.getImageData(0, 0, W, H).data;
      // (where the canvas's filter doesn't blur: the same blur, by hand; see SoftBlur above)
      if (!window.SoftBlur.native && px * scale > 0) {
        const a = window.SoftBlur.alpha(d, W, H, px * scale);
        for (let i = 0; i < W * H; i++) d[i * 4 + 3] = a[i];
      }
      return d;
    };
    const r = blurred([f], sharp), gg = blurred([f, mv], spread), b = blurred([mv], sharp);
    const all = crisp ? blurred([f, mv], 0) : null;
    const out = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      out[i * 4] = r[i * 4 + 3];
      out[i * 4 + 1] = gg[i * 4 + 3];
      out[i * 4 + 2] = b[i * 4 + 3];
      out[i * 4 + 3] = all ? all[i * 4 + 3] : 255;
    }
    return { data: out, width: W, height: H, scale };
  }
  // A panel's masks, its whole area
  function masks(name, scale = 2, opts) {
    const P = PANELS[name];
    return render(P.width, P.height, (k) => P.fixed(k), (k) => P.moving(k), scale, opts);
  }
  // A view's masks, at a given size (its middle at the middle); the spread as the main module's (0.084 radii)
  // A backplane with the panels standing on it, as one drawing (Noah, Nov 17: the panels "should be just as transparent
  // as the button, as everything else, so that they fall under the effect as well"): the backplane, and over it each
  // panel's own module in its slot, the backplane under the panel's board cleared by 40% first, so it reads one layer
  // back (1 - (1 - own)(1 - 0.6 under), as the panels' own shader had it). The same fixed(k) / moving(k) as a view
  function layered(V) {
    const draw = (part) => (k) => {
      V[part](k);
      for (const [name, [x, y, w, h]] of Object.entries(V.slots)) {
        const g = k.g;
        g.save();
        g.globalCompositeOperation = "destination-out";
        g.beginPath();
        g.roundRect(x + 14, y + 14, w - 28, h - 28, 14); // the panel's board (both panels draw it 14 px in)
        g.fillStyle = "rgba(0, 0, 0, 0.4)";
        g.fill();
        g.restore();
        g.save();
        g.translate(x, y);
        PANELS[name][part](k);
        g.restore();
      }
    };
    return { fixed: draw("fixed"), moving: draw("moving") };
  }
  // The three channels for a backplane with its panels on it, as viewMasks
  function layeredMasks(name, width, height, scale = 1, opts = {}) {
    const L = layered(VIEWS[name]);
    return render(width, height, L.fixed, L.moving, scale, { sharp: 1.2, spread: 0.084 * U, origin: [width / 2, height / 2], ...opts });
  }

  function viewMasks(name, width, height, scale = 1, opts = {}) {
    const V = VIEWS[name];
    return render(width, height, (k) => V.fixed(k), (k) => V.moving(k), scale, { sharp: 1.2, spread: 0.084 * U, origin: [width / 2, height / 2], ...opts });
  }

  window.PanelModules = { PANELS, VIEWS, Kit, MainKit, U, render, masks, viewMasks, layered, layeredMasks };
})();
