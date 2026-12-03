(() => {
  const gallery = document.querySelector("[data-donate-videos]");
  if (!gallery) return;

  const track = gallery.querySelector("[data-video-track]");
  const controls = gallery.querySelector("[data-video-controls]");
  const prev = gallery.querySelector("[data-video-prev]");
  const next = gallery.querySelector("[data-video-next]");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let active;
  let drag;
  let suppressClick = false;

  function updateControls() {
    const end = track.scrollWidth - track.clientWidth;
    controls.hidden = end <= 1;
    prev.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft >= end - 1;
  }

  function scrollByCard(direction) {
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const width = track.firstElementChild.getBoundingClientRect().width;
    track.scrollBy({ left: direction * (width + gap), behavior: motion.matches ? "instant" : "smooth" });
  }

  prev.addEventListener("click", () => scrollByCard(-1));
  next.addEventListener("click", () => scrollByCard(1));
  track.addEventListener("scroll", updateControls, { passive: true });
  window.addEventListener("resize", updateControls);
  updateControls();

  track.addEventListener("pointerdown", (event) => {
    suppressClick = false;
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    drag = { id: event.pointerId, start: event.clientX, left: track.scrollLeft };
  });
  track.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const distance = event.clientX - drag.start;
    if (!suppressClick) {
      if (Math.abs(distance) < 6) return;
      suppressClick = true;
      track.setPointerCapture(event.pointerId);
      track.classList.add("is-dragging");
    }
    track.scrollLeft = drag.left - distance;
  });
  function stopDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    track.classList.remove("is-dragging");
  }
  track.addEventListener("pointerup", stopDrag);
  track.addEventListener("pointercancel", stopDrag);
  track.addEventListener("pointerleave", (event) => {
    if (!suppressClick) stopDrag(event);
  });
  track.addEventListener("lostpointercapture", stopDrag);
  track.addEventListener("dragstart", (event) => event.preventDefault());

  track.addEventListener("click", (event) => {
    if (suppressClick && event.detail > 0) {
      suppressClick = false;
      event.preventDefault();
      return;
    }
    const preview = event.target.closest("[data-video-id]");
    if (!preview || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const id = preview.dataset.videoId;
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;

    event.preventDefault();
    if (active) active.frame.replaceWith(active.preview);
    const frame = document.createElement("iframe");
    frame.title = preview.dataset.videoTitle;
    frame.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&playsinline=1";
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    preview.replaceWith(frame);
    active = { frame, preview };
    frame.focus({ preventScroll: true });
  });
})();
