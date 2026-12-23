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

  const count = dialog.querySelector("[data-video-count]");
  const watchUrl = (id) => "https://www.youtube.com/watch?v=" + id;
  // 縮圖列會複製卡片做循環捲動，清單只取原本那一組。
  const videos = [...track.querySelectorAll("li:not([aria-hidden]) [data-video-id]")]
    .map((preview) => ({ id: preview.dataset.videoId, title: preview.dataset.videoTitle }))
    .filter((video) => /^[A-Za-z0-9_-]{11}$/.test(video.id));
  const loading = dialog.querySelector("[data-video-loading]");
  const steps = [...dialog.querySelectorAll("[data-video-step]")];
  let current = 0;

  function show(index) {
    current = index;
    steps.forEach((button) => { button.disabled = !videos[current + Number(button.dataset.videoStep)]; });
    const video = videos[current];
    title.textContent = video.title;
    fallback.href = watchUrl(video.id);
    count.textContent = `${current + 1}／${videos.length}`;
    const frame = document.createElement("iframe");
    frame.title = video.title;
    frame.src = "https://www.youtube.com/embed/" + video.id + "?autoplay=1&playsinline=1";
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    loading.textContent = "正在載入影片…";
    frame.addEventListener("load", () => {
      if (frame.parentNode !== player) return;
      loading.textContent = "";
      frame.classList.add("is-ready");
    });
    player.replaceChildren(frame);
  }

  steps.forEach((button) => {
    button.hidden = videos.length < 2;
    button.addEventListener("click", () => {
      show(current + Number(button.dataset.videoStep));
      // 到頭尾時按鈕會停用，把焦點交給另一顆，鍵盤操作不會掉出視窗。
      if (button.disabled) steps.find((other) => !other.disabled)?.focus();
    });
  });

  track.addEventListener("click", (event) => {
    const preview = event.target.closest("[data-video-id]");
    const index = preview ? videos.findIndex((video) => video.id === preview.dataset.videoId) : -1;
    if (index < 0) return;
    if (typeof dialog.showModal !== "function") {
      window.open(watchUrl(videos[index].id), "_blank", "noopener");
      return;
    }
    strip?.pause();
    opener = preview.parentElement.hasAttribute("aria-hidden") ? track : preview;
    dialog.showModal();
    show(index);
  });
})();
