/*
  Unmute: the effects' knobs.

  Each knob (.knob, data-fx naming its effect, data-value where it starts) turns by dragging up and down (finer with
  shift), with the wheel, or with the arrow keys, Home and End; a double-click sets it back to where it started. It
  shows its value as --v (0 to 1), which turns its dimple, and tells `set(name, value)`.

  It turns with some resistance, like a pot with a little grease in it (Noah, round 60: "add slightly more resistance
  to the knobs ... How they turn"): a full sweep takes 340 px of drag (1400 with shift, and of the wheel), and the knob
  follows the hand with a little weight, easing after it over a few hundredths of a second rather than jumping.
*/
(function () {
  "use strict";

  function Knobs(root, set) {
    for (const el of root.querySelectorAll(".knob")) {
      const name = el.dataset.fx;
      const start = Number(el.dataset.value) || 0;
      let v = start, aim = start, raf = 0, last = 0;
      const show = () => el.style.setProperty("--v", v.toFixed(4));
      // (its value, for a screen reader, is where it's set, at once)
      const tell = () => el.setAttribute("aria-valuenow", String(Math.round(aim * 100)));
      // Where the hand puts it is `aim`; the knob itself eases there (a time constant of about 40 ms)
      const follow = (now) => {
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); // (a frame can be stamped before the input that started it)
        last = now;
        v += (aim - v) * (1 - Math.exp(-dt * 25));
        if (Math.abs(aim - v) < 0.0005) v = aim;
        show();
        set(name, v);
        raf = v === aim ? 0 : requestAnimationFrame(follow);
      };
      const to = (next) => {
        aim = Math.min(1, Math.max(0, next));
        tell();
        if (aim === v || raf) return;
        last = performance.now();
        raf = requestAnimationFrame(follow);
      };
      show();
      tell();

      let from = null;
      // Pressed or dragged, it takes the focus (so the keys turn it next) but doesn't show the keyboard's ring round it
      // (Noah, round 34: "whenever I click or drag on a knob, a thin black circle outlines it"); a key brings it back
      const byPointer = (on) => el.classList.toggle("by-pointer", on);
      el.addEventListener("blur", () => byPointer(false));
      // (no pointer lock: Nov 28, it held the pointer on the knob as it turned, but the browser announces every lock,
      // "Your cursor is hidden. Press esc to show cursor", and no page can hide that; the pointer's word follows the hand,
      // held back, instead: index.html)
      el.addEventListener("pointerdown", (e) => {
        byPointer(true);
        from = { y: e.clientY, v: aim, fine: e.shiftKey };
        try {
          el.setPointerCapture(e.pointerId);
        } catch {} // a pointer already gone: the drag still turns it while it's over the knob
        el.focus({ preventScroll: true });
        e.preventDefault();
      });
      el.addEventListener("pointermove", (e) => {
        if (!from) return;
        // shift pressed or let go mid-drag: carry on from here at the new rate, rather than jumping (round 62)
        if (e.shiftKey !== from.fine) from = { y: e.clientY, v: aim, fine: e.shiftKey };
        to(from.v + (from.y - e.clientY) / (from.fine ? 1400 : 340));
      });
      const end = () => (from = null);
      el.addEventListener("pointerup", end);
      el.addEventListener("pointercancel", end);
      el.addEventListener("wheel", (e) => {
        e.preventDefault();
        to(aim - e.deltaY / 1400);
      }, { passive: false });
      el.addEventListener("keydown", (e) => {
        byPointer(false);
        const step = e.shiftKey ? 0.01 : 0.05;
        const moves = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: 0.2, PageDown: -0.2 };
        if (e.key in moves) to(aim + moves[e.key]);
        else if (e.key === "Home") to(0);
        else if (e.key === "End") to(1);
        else return;
        e.preventDefault();
      });
      el.addEventListener("dblclick", () => to(start));
    }
  }

  window.UnmuteVST = { Knobs };
})();
