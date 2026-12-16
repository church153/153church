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

  /* 4. Sermon Card Switcher */
  const sermonItems = document.querySelectorAll('.sermon-item');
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
    activeThumbnail.dataset.videoId =
      sermonItems[0]?.dataset.videoId || 'FApEtrT4iAM';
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

  sermonItems.forEach((item) => {
    item.addEventListener('click', () => {
      const { videoId, badge, title, scripture, date, url } = item.dataset;
      const targetUrl =
        url || (videoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}` : '');

      sermonItems.forEach((el) => el.classList.remove('is-selected'));
      item.classList.add('is-selected');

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
    });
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
