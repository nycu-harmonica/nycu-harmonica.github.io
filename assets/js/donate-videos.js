(() => {
  const track = document.querySelector("[data-video-track]");
  const toggle = document.querySelector("[data-video-motion]");
  const dialog = document.querySelector("[data-video-dialog]");
  if (!track || !toggle || !dialog || track.children.length < 2) return;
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

  toggle.hidden = false;
  toggle.addEventListener("click", () => setMoving(request === undefined));
  track.addEventListener("focusin", () => setMoving(false));
  motion.addEventListener("change", () => {
    if (motion.matches) setMoving(false);
  });
  window.addEventListener("resize", measure);
  setMoving(!motion.matches);

  dialog.addEventListener("close", () => {
    player.replaceChildren();
    opener?.focus({ preventScroll: true });
    opener = undefined;
  });

  track.addEventListener("click", (event) => {
    const preview = event.target.closest("[data-video-id]");
    if (!preview) return;
    const id = preview.dataset.videoId;
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;

    setMoving(false);
    const watchUrl = "https://www.youtube.com/watch?v=" + id;
    if (typeof dialog.showModal !== "function") {
      window.open(watchUrl, "_blank", "noopener");
      return;
    }

    opener = preview.parentElement.hasAttribute("aria-hidden") ? toggle : preview;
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
