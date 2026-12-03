(() => {
  const track = document.querySelector("[data-video-track]");
  if (!track) return;

  let active;
  let drag;
  let suppressClick = false;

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
    if (!preview) return;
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
