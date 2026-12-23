(() => {
  const strips = new WeakMap();
  window.ThumbnailStrips = strips;

  function setupStrip(track) {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let playback = false;
    let stopped = true; // 預設靜止，訪客按播放才自動捲動
    const controls = document.querySelector(`[data-strip-controls="${track.id}"]`);
    const toggle = controls?.querySelector("[data-strip-toggle]");
    let first;
    let repeated;
    let request;
    let position;
    let lastTime;
    let cycleWidth;
    let touching = false;
    let gestureTimer;

    function measure() {
      cycleWidth = repeated ? repeated.offsetLeft - first.offsetLeft : 0;
    }

    function advance(time) {
      const elapsed = lastTime === undefined ? 0 : Math.min(time - lastTime, 50);
      lastTime = time;
      if (cycleWidth > 0) {
        position = (position + elapsed * 0.035) % cycleWidth;
        track.scrollLeft = position;
      }
      request = requestAnimationFrame(advance);
    }

    function setMoving(moving) {
      if (request !== undefined) cancelAnimationFrame(request);
      request = undefined;
      measure();
      moving = moving && !playback && !stopped && cycleWidth > 0;
      track.classList.toggle("is-moving", moving);
      if (moving) {
        position = track.scrollLeft;
        lastTime = undefined;
        request = requestAnimationFrame(advance);
      }
    }

    function resumeAfterGesture() {
      clearTimeout(gestureTimer);
      gestureTimer = setTimeout(() => {
        gestureTimer = undefined;
        if (!playback && !touching) setMoving(!motion.matches);
      }, 900);
    }

    // 訪客可以停下自動捲動，或用前後鈕一次看一頁；按過前後鈕就不再自動捲動。
    function setStopped(value) {
      stopped = value;
      toggle.setAttribute("aria-label", stopped ? "開始自動捲動" : "暫停自動捲動");
      toggle.querySelector("[data-strip-pause]").hidden = stopped;
      toggle.querySelector("[data-strip-play]").hidden = !stopped;
      setMoving(!motion.matches);
    }
    if (controls) {
      controls.hidden = false;
      setStopped(true);
      toggle.hidden = motion.matches;
      toggle.addEventListener("click", () => setStopped(!stopped));
      controls.querySelectorAll("[data-strip-step]").forEach((button) => {
        button.addEventListener("click", () => {
          setStopped(true);
          // 以整張卡片為單位翻頁，停下來時第一張一定完整對齊標題。
          const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
          const card = first ? first.getBoundingClientRect().width + gap : track.clientWidth;
          const edge = parseFloat(getComputedStyle(track).scrollPaddingInlineStart) || 0;
          const page = Math.max(1, Math.floor((track.clientWidth - 2 * edge + gap) / card));
          const index = Math.round(track.scrollLeft / card);
          const step = (index + Number(button.dataset.stripStep) * page) * card - track.scrollLeft;
          // 內容首尾相接：先移到等價位置，再平滑捲動，兩個方向都不會碰到盡頭。
          if (cycleWidth > 0 && track.scrollLeft + step < 0) track.scrollLeft += cycleWidth;
          else if (cycleWidth > 0 && track.scrollLeft >= cycleWidth) track.scrollLeft -= cycleWidth;
          track.scrollBy({ left: step, behavior: motion.matches ? "auto" : "smooth" });
        });
      });
    }

    track.addEventListener("touchstart", () => {
      touching = true;
      clearTimeout(gestureTimer);
      gestureTimer = undefined;
      setMoving(false);
    }, { passive: true });
    function finishTouch(event) {
      if (!touching || event.touches.length) return;
      touching = false;
      resumeAfterGesture();
    }
    window.addEventListener("touchend", finishTouch, { passive: true });
    window.addEventListener("touchcancel", finishTouch, { passive: true });
    track.addEventListener("wheel", (event) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) && !(event.shiftKey && event.deltaY)) return;
      if (request !== undefined) setMoving(false);
      resumeAfterGesture();
    }, { passive: true });
    track.addEventListener("scroll", () => {
      if (gestureTimer !== undefined) resumeAfterGesture();
    }, { passive: true });

    track.addEventListener("focusin", () => setMoving(false));
    track.addEventListener("focusout", (event) => {
      if (!playback && !touching && gestureTimer === undefined && !track.contains(event.relatedTarget)) {
        setMoving(!motion.matches);
      }
    });
    motion.addEventListener("change", () => {
      if (toggle) toggle.hidden = motion.matches;
      if (motion.matches) setMoving(false);
    });
    window.addEventListener("resize", measure);
    track.addEventListener("load", measure, true);
    const observer = new MutationObserver(rebuild);

    function rebuild() {
      observer.disconnect();
      const items = Array.from(track.children).filter((item) => {
        if (!item.hasAttribute("data-strip-copy")) return true;
        item.remove();
        return false;
      });
      first = items[0];
      repeated = undefined;
      if (items.length > 1) {
        do {
          for (const item of items) {
            const copy = item.cloneNode(true);
            copy.setAttribute("data-strip-copy", "");
            copy.setAttribute("aria-hidden", "true");
            copy.querySelector("a, button").tabIndex = -1;
            track.append(copy);
            repeated ??= copy;
          }
          measure();
        } while (cycleWidth > 0 && track.scrollWidth - track.clientWidth < cycleWidth);
      }
      observer.observe(track, { childList: true });
      track.scrollLeft = 0;
      setMoving(!motion.matches);
    }

    strips.set(track, {
      pause() {
        playback = true;
        clearTimeout(gestureTimer);
        gestureTimer = undefined;
        setMoving(false);
      },
      resume() {
        playback = false;
        setMoving(!motion.matches);
      }
    });
    rebuild();
  }

  document.querySelectorAll("[data-thumbnail-strip]").forEach(setupStrip);
})();
