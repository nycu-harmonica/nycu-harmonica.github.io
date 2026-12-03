(() => {
  const track = document.querySelector("[data-video-track]");
  const toggle = document.querySelector("[data-video-motion]");
  if (!track || !toggle || track.children.length < 2) return;

  const first = track.firstElementChild;
  const repeated = Array.from(track.children).map((item) => {
    const copy = item.cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    copy.querySelector("button").tabIndex = -1;
    track.append(copy);
    return copy;
  })[0];
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let active;
  let request;
  let position;
  let lastTime;
  let cycleWidth;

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
    toggle.textContent = moving ? "暫停滑動" : "繼續滑動";
    if (moving) {
      measure();
      position = track.scrollLeft;
      lastTime = undefined;
      request = requestAnimationFrame(advance);
    }
  }

  function closePlayer() {
    if (!active) return;
    active.player.replaceWith(active.preview);
    if (active.isCopy) active.item.setAttribute("aria-hidden", "true");
    active = undefined;
  }

  toggle.hidden = false;
  toggle.addEventListener("click", () => {
    const resume = request === undefined;
    if (resume) closePlayer();
    setMoving(resume);
  });
  track.addEventListener("focusin", () => setMoving(false));
  motion.addEventListener("change", () => {
    if (motion.matches) setMoving(false);
  });
  window.addEventListener("resize", measure);
  setMoving(!motion.matches);

  track.addEventListener("click", (event) => {
    const preview = event.target.closest("[data-video-id]");
    if (!preview) return;
    const id = preview.dataset.videoId;
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;

    setMoving(false);
    closePlayer();
    const item = preview.parentElement;
    const isCopy = item.hasAttribute("aria-hidden");
    if (isCopy) item.removeAttribute("aria-hidden");

    const player = document.createElement("div");
    player.className = "donate-video-player";
    const frame = document.createElement("iframe");
    frame.title = preview.dataset.videoTitle;
    frame.src = "https://www.youtube.com/embed/" + id + "?autoplay=1&playsinline=1";
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";

    const fallback = document.createElement("a");
    fallback.href = "https://www.youtube.com/watch?v=" + id;
    fallback.target = "_blank";
    fallback.rel = "noopener";
    fallback.textContent = "在 YouTube 開啟 ↗";
    player.append(frame, fallback);
    preview.replaceWith(player);
    active = { player, preview, item, isCopy };
    item.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    // Keep focus on the new-tab option so keyboard users can reach it even if the player requires sign-in.
    fallback.focus({ preventScroll: true });
  });
})();
