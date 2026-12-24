const card = document.querySelector('[data-discord-card]');

if (card) {
  const online = card.querySelector('[data-discord-online]');
  const members = card.querySelector('[data-discord-members]');
  const status = card.querySelector('[data-discord-status]');
  const name = card.querySelector('[data-discord-name]');
  const description = card.querySelector('[data-discord-description]');
  const copyButton = card.querySelector('[data-copy-invite]');
  const retry = card.querySelector('[data-discord-retry]');
  const copyStatus = card.querySelector('[data-copy-status]');
  const copyURL = card.querySelector('.discord-copy-url');
  let copyTimer;

  const setText = (element, value) => {
    if (element && typeof value === 'string' && value.trim()) element.textContent = value.trim();
  };

  const loadDiscord = async () => {
    card.dataset.live = 'loading';
    retry.hidden = true;
    setText(status, '正在取得 Discord 人數…');
    let timeout;
    try {
      const controller = new AbortController();
      timeout = window.setTimeout(() => controller.abort(), 6000);
      const response = await fetch(card.dataset.apiUrl, {
        headers: { Accept: 'application/json' },
        mode: 'cors',
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Discord API ${response.status}`);

      const invite = await response.json();
      setText(name, invite.guild?.name);
      // 伺服器描述常帶官網網址；這頁本來就在官網上，只留說明文字。
      const details = String(invite.guild?.description || '').replace(/\s*https?:\/\/\S+/g, '').replace(/\s*@\s*/g, '，').trim();
      if (details) {
        // 說明和建置時相同就保留頁面上較明確的時段，只有社團改了內容才換掉。
        if (!description || description.dataset.known !== details.replace(/:/, '：')) setText(description, details);
        setText(card.querySelector('[data-discord-notice]'), '異動以 Discord 公告為準。');
      }
      const onlineCount = Number(invite.approximate_presence_count);
      const memberCount = Number(invite.approximate_member_count);
      if (!(memberCount > 0)) {
        // 拿到 0 或缺值時不顯示人數，避免看起來像沒有人。
        card.dataset.live = 'empty';
        setText(status, '未提供人數，仍可接受邀請。');
        return;
      }
      setText(online, String(Number.isFinite(onlineCount) ? onlineCount : 0));
      setText(members, String(memberCount));
      setText(status, '人數為 Discord 即時估算。');
      card.dataset.live = 'true';
    } catch (error) {
      setText(status, '暫時無法取得人數，仍可接受邀請。');
      card.dataset.live = 'false';
      retry.hidden = false;
    } finally {
      window.clearTimeout(timeout);
    }
  };

  retry.addEventListener('click', () => {
    // 按鈕會先收起來，焦點改到狀態文字，讀螢幕軟體能接著聽到結果。
    status.tabIndex = -1;
    status.focus();
    loadDiscord();
  });

  copyButton.hidden = false;
  copyButton.addEventListener('click', async () => {
    window.clearTimeout(copyTimer);
    copyStatus.classList.remove('sr-only');
    copyStatus.textContent = '';
    copyButton.classList.remove('is-copied');
    copyURL.hidden = true;
    try {
      await navigator.clipboard.writeText(copyButton.dataset.inviteUrl);
      copyStatus.classList.add('sr-only');
      copyStatus.textContent = '已複製邀請連結';
      copyButton.classList.add('is-copied');
      copyTimer = window.setTimeout(() => {
        copyStatus.textContent = '';
        copyButton.classList.remove('is-copied');
      }, 4000);
    } catch {
      copyStatus.textContent = '無法自動複製，請手動複製下方連結。';
      copyURL.hidden = false;
      copyURL.select();
    }
  });

  card.dataset.ready = '';
  loadDiscord();
}
