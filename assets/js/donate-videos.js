(() => {
  const track = document.querySelector("[data-video-track]");
  const dialog = document.querySelector("[data-video-dialog]");
  if (!track || !dialog || !track.children.length) return;
  const player = dialog.querySelector("[data-video-player]");
  const title = dialog.querySelector("[data-video-playing]");
  const fallback = dialog.querySelector("[data-video-external]");

  const strip = window.ThumbnailStrips?.get(track);
  let opener;

  dialog.addEventListener("close", () => {
    player.replaceChildren();
    opener?.focus({ preventScroll: true });
    opener = undefined;
    strip?.resume();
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

    strip?.pause();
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
