document.addEventListener('DOMContentLoaded', () => {
  /* 1. Mobile Navigation Toggle */
  const menuBtn = document.getElementById('mobile-menu-btn');
  const mobileNav = document.getElementById('mobile-nav');
  const mobileLinks = document.querySelectorAll('.mobile-nav-link');

  if (menuBtn && mobileNav) {
    const closeMenu = () => {
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn.setAttribute('aria-label', '메뉴 열기');
      mobileNav.hidden = true;
    };

    menuBtn.addEventListener('click', () => {
      const isExpanded = menuBtn.getAttribute('aria-expanded') === 'true';
      menuBtn.setAttribute('aria-expanded', String(!isExpanded));
      menuBtn.setAttribute('aria-label', isExpanded ? '메뉴 열기' : '메뉴 닫기');
      mobileNav.hidden = isExpanded;
    });

    mobileLinks.forEach((link) => {
      link.addEventListener('click', closeMenu);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !mobileNav.hidden) {
        closeMenu();
        menuBtn.focus();
      }
    });
  }

  /* 2. Active Navigation Highlight on Scroll */
  const sections = document.querySelectorAll('main section[id]');
  const navLinks = document.querySelectorAll('.nav-link, .mobile-nav-link');

  if ('IntersectionObserver' in window && sections.length > 0) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute('id');
            navLinks.forEach((link) => {
              const isMatch = link.getAttribute('href') === `#${id}`;
              link.classList.toggle('is-active', isMatch);
            });
          }
        });
      },
      {
        rootMargin: '-35% 0px -55% 0px',
        threshold: 0,
      }
    );

    sections.forEach((section) => observer.observe(section));
  }

  /* 3. Worship Schedule Filter */
  const filterButtons = document.querySelectorAll('.filter-btn');
  const worshipCards = document.querySelectorAll('.worship-card');

  filterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const filter = button.dataset.filter;

      filterButtons.forEach((btn) => {
        const active = btn === button;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });

      worshipCards.forEach((card) => {
        const matches = filter === 'all' || card.dataset.category === filter;
        card.hidden = !matches;
      });
    });
  });

  /* 4. Sermon Card Switcher & Dynamic YouTube Feed Loader */
  const sermonItemsContainer = document.getElementById('sermon-items') || document.querySelector('.sermon-items');
  const shortsGrid = document.getElementById('shorts-grid');
  const activeThumbLink = document.getElementById('active-sermon-thumb-link');
  const activeThumbnail = document.getElementById('active-sermon-thumbnail');
  const activeBadge = document.getElementById('active-sermon-badge');
  const activeDate = document.getElementById('active-sermon-date');
  const activeTitle = document.getElementById('active-sermon-title');
  const activeScripture = document.getElementById('active-sermon-scripture');
  const activeLink = document.getElementById('active-sermon-link');

  const fallbackThumbnail = () => {
    if (!activeThumbnail) return;
    const videoId = activeThumbnail.dataset.videoId;
    if (!videoId || activeThumbnail.dataset.fallbackTried === 'true') return;
    activeThumbnail.dataset.fallbackTried = 'true';
    activeThumbnail.src = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
  };

  if (activeThumbnail) {
    const initialItem = document.querySelector('.sermon-item');
    activeThumbnail.dataset.videoId = initialItem?.dataset.videoId || '5VlmOxDDUgY';
    activeThumbnail.addEventListener('error', fallbackThumbnail);
    activeThumbnail.addEventListener('load', () => {
      if (activeThumbnail.naturalWidth <= 120) {
        fallbackThumbnail();
      }
    });
    if (activeThumbnail.complete && activeThumbnail.naturalWidth <= 120) {
      fallbackThumbnail();
    }
  }

  const selectSermonItem = (item) => {
    if (!item) return;
    const { videoId, badge, title, scripture, date, url } = item.dataset;
    const targetUrl =
      url || (videoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}` : '');

    document.querySelectorAll('.sermon-item').forEach((el) => {
      el.classList.toggle('is-selected', el === item);
    });

    if (activeThumbnail && videoId) {
      if (activeThumbnail.dataset.videoId !== videoId) {
        activeThumbnail.dataset.videoId = videoId;
        activeThumbnail.dataset.fallbackTried = 'false';
        activeThumbnail.src = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/maxresdefault.jpg`;
      }
      if (title) activeThumbnail.alt = `${title} 설교 썸네일`;
    }
    if (activeThumbLink && targetUrl) {
      activeThumbLink.href = targetUrl;
      if (title) activeThumbLink.setAttribute('aria-label', `${title} 유튜브에서 바로 보기`);
    }
    if (activeBadge && badge) activeBadge.textContent = badge;
    if (activeDate && date) activeDate.textContent = date;
    if (activeTitle && title) activeTitle.textContent = title;
    if (activeScripture && scripture) activeScripture.textContent = `본문 말씀: ${scripture}`;
    if (activeLink && targetUrl) activeLink.href = targetUrl;
  };

  const bindSermonListeners = () => {
    document.querySelectorAll('.sermon-item').forEach((item) => {
      item.addEventListener('click', () => selectSermonItem(item));
    });
  };

  const renderSermons = (videos) => {
    if (!sermonItemsContainer || !Array.isArray(videos) || videos.length === 0) return;

    const latestVideos = videos.slice(0, 3);
    sermonItemsContainer.textContent = '';

    latestVideos.forEach((video, index) => {
      const videoId = video.id || '';
      const title = video.title || '153교회 말씀';
      const scripture = video.scripture || '153교회 말씀';
      const speaker = video.speaker || '안이삭 목사';
      const dateOnly = video.date || '';
      const metaDate = dateOnly ? `${dateOnly} · ${speaker}` : speaker;
      const badge = index === 0 ? '대표 주일설교' : '주일 설교';
      const url = video.url || `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;

      const button = document.createElement('button');
      button.type = 'button';
      button.className = index === 0 ? 'sermon-item is-selected' : 'sermon-item';
      button.dataset.videoId = videoId;
      button.dataset.badge = badge;
      button.dataset.title = title;
      button.dataset.scripture = scripture;
      button.dataset.date = metaDate;
      button.dataset.url = url;

      const dateSpan = document.createElement('span');
      dateSpan.className = 'sermon-item-date';
      dateSpan.textContent = dateOnly;

      const titleSpan = document.createElement('span');
      titleSpan.className = 'sermon-item-title serif';
      titleSpan.textContent = title;

      const refSpan = document.createElement('span');
      refSpan.className = 'sermon-item-ref';
      refSpan.textContent = `${scripture} · ${speaker}`;

      button.append(dateSpan, titleSpan, refSpan);
      sermonItemsContainer.appendChild(button);
    });

    bindSermonListeners();
    selectSermonItem(sermonItemsContainer.querySelector('.sermon-item'));
  };

  const renderShorts = (shorts) => {
    if (!shortsGrid || !Array.isArray(shorts) || shorts.length === 0) return;

    const latestShorts = shorts.slice(0, 6);
    shortsGrid.textContent = '';

    latestShorts.forEach((shortItem) => {
      const videoId = shortItem.id || '';
      const title = shortItem.title || '153교회 쇼츠 말씀';
      const dateOnly = shortItem.date || '';
      const url = shortItem.url || `https://www.youtube.com/shorts/${encodeURIComponent(videoId)}`;
      const primaryThumb = shortItem.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/oar2.jpg`;
      const fallbackThumb = shortItem.thumbnail_hq || `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;

      const card = document.createElement('a');
      card.className = 'short-card';
      card.href = url;
      card.target = '_blank';
      card.rel = 'noopener noreferrer';

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'short-thumb-wrap';

      const img = document.createElement('img');
      img.className = 'short-thumb';
      img.src = primaryThumb;
      img.alt = title;
      img.loading = 'lazy';
      img.addEventListener('error', () => {
        if (img.dataset.fallbackTried === 'true') return;
        img.dataset.fallbackTried = 'true';
        img.src = fallbackThumb;
      });

      const playBadge = document.createElement('span');
      playBadge.className = 'short-play-badge';
      playBadge.setAttribute('aria-hidden', 'true');
      playBadge.innerHTML =
        '<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M8 5.14v14l11-7-11-7z" /></svg>';

      thumbWrap.append(img, playBadge);

      const body = document.createElement('div');
      body.className = 'short-body';

      const dateSpan = document.createElement('span');
      dateSpan.className = 'short-date';
      dateSpan.textContent = dateOnly;

      const titleHeading = document.createElement('h4');
      titleHeading.className = 'short-title';
      titleHeading.textContent = title;

      body.append(dateSpan, titleHeading);
      card.append(thumbWrap, body);
      shortsGrid.appendChild(card);
    });
  };

  bindSermonListeners();

  fetch('videos.json', { cache: 'no-store' })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((data) => {
      if (data?.videos) renderSermons(data.videos);
      if (data?.shorts) renderShorts(data.shorts);
    })
    .catch(() => {
      // Keep static fallback markup when opened directly via file:// or offline.
    });

  /* 5. Copy Address Button + Toast */
  const copyBtn = document.getElementById('copy-address-btn');
  const toast = document.getElementById('toast');
  let toastTimer = null;

  const showToast = (message) => {
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2600);
  };

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const address = copyBtn.dataset.address || '서울시 관악구 신사로56';
      try {
        await navigator.clipboard.writeText(address);
        showToast(`주소가 복사되었습니다: ${address}`);
      } catch {
        const tempInput = document.createElement('textarea');
        tempInput.value = address;
        tempInput.setAttribute('readonly', '');
        tempInput.style.position = 'absolute';
        tempInput.style.left = '-9999px';
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
        showToast(`주소가 복사되었습니다: ${address}`);
      }
    });
  }
});
