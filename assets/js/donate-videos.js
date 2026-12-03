(() => {
  const track = document.querySelector("[data-video-track]");
  const dialog = document.querySelector("[data-video-dialog]");
  if (!track || !dialog || track.children.length < 2) return;
  const player = dialog.querySelector("[data-video-player]");
  const title = dialog.querySelector("[data-video-playing]");
  const fallback = dialog.querySelector("[data-video-external]");

  const first = track.firstElementChild;
  const repeated = Array.from(track.children).map((item) => {
    const copy = item.cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    copy.querySelector("button").tabIndex = -1;
    track.append(copy);
    return copy;
  })[0];
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let opener;
  let request;
  let position;
  let lastTime;
  let cycleWidth;
  let touching = false;
  let gestureTimer;

  function measure() {
    cycleWidth = repeated.offsetLeft - first.offsetLeft;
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
    track.classList.toggle("is-moving", moving);
    if (moving) {
      measure();
      position = track.scrollLeft;
      lastTime = undefined;
      request = requestAnimationFrame(advance);
    }
  }

  function resumeAfterGesture() {
    clearTimeout(gestureTimer);
    gestureTimer = setTimeout(() => {
      gestureTimer = undefined;
      if (!opener && !touching) setMoving(!motion.matches);
    }, 900);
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
    if (!opener && !touching && gestureTimer === undefined && !track.contains(event.relatedTarget)) {
      setMoving(!motion.matches);
    }
  });
  motion.addEventListener("change", () => {
    if (motion.matches) setMoving(false);
  });
  window.addEventListener("resize", measure);
  setMoving(!motion.matches);

  dialog.addEventListener("close", () => {
    player.replaceChildren();
    opener?.focus({ preventScroll: true });
    opener = undefined;
    setMoving(!motion.matches);
  });

  track.addEventListener("click", (event) => {
    const preview = event.target.closest("[data-video-id]");
    if (!preview) return;
    const id = preview.dataset.videoId;
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;

    const watchUrl = "https://www.youtube.com/watch?v=" + id;
    if (typeof dialog.showModal !== "function") {
      window.open(watchUrl, "_blank", "noopener");
      return;
    }

    setMoving(false);
    clearTimeout(gestureTimer);
    gestureTimer = undefined;
    opener = preview.parentElement.hasAttribute("aria-hidden") ? track : preview;
    title.textContent = preview.dataset.videoTitle;
    fallback.href = watchUrl;
    const frame = document.createElement("iframe");
    frame.title = preview.dataset.videoTitle;
    frame.src = "https://www.youtube.com/embed/" + id + "?autoplay=1&playsinline=1";
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";

    dialog.showModal();
    player.replaceChildren(frame);
  });
})();
