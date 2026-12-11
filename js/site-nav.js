(() => {
  const links = [
    { href: 'index.html', label: 'Home', page: 'index.html' },
    { href: 'student-hub.html', label: 'Student Hub', page: 'student-hub.html', primary: true },
    { href: 'news.html', label: 'News', page: 'news.html' },
    { href: 'events.html', label: 'Events', page: 'events.html' },
    { href: 'elections.html', label: 'Elections', page: 'elections.html' },
    { href: 'portfolios.html', label: 'People', page: 'portfolios.html' },
    { href: 'contact.html', label: 'Contact', page: 'contact.html' }
  ];
  const mobileLinks = [
    ...links,
    { href: 'academics.html', label: 'Academic Hub', page: 'academics.html' },
    { href: 'games.html', label: 'Geography Games', page: 'games.html' },
    { href: 'member-portal.html', label: 'Member Portal', page: 'member-portal.html' },
    { href: 'programs.html', label: 'Programmes', page: 'programs.html' },
    { href: 'resources.html', label: 'Resources', page: 'resources.html' },
    { href: 'committees.html', label: 'Committees', page: 'committees.html' },
    { href: 'gallery.html', label: 'Gallery', page: 'gallery.html' },
    { href: 'lecturer-dashboard.html', label: 'Lecturer Portal', page: 'lecturer-dashboard.html' }
  ];

  function renderLink(link, currentPage, mobile) {
    const active = link.page === currentPage;
    const classes = mobile
      ? `block rounded-lg px-3 py-2.5 text-sm font-semibold ${active ? 'bg-white/10 text-gold-300' : 'text-white/80 hover:bg-white/10 hover:text-white'}`
      : `whitespace-nowrap text-sm font-semibold transition-colors ${active ? 'text-gold-300' : link.primary ? 'text-white' : 'text-white/75 hover:text-white'}`;
    return `<a href="${link.href}" class="${classes}"${active ? ' aria-current="page"' : ''}>${link.label}</a>`;
  }

  function initializeSiteNav() {
    const previousNav = document.querySelector('body > nav');
    if (!previousNav) return;
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    const nav = document.createElement('nav');
    nav.id = 'navbar';
    nav.className = 'relative z-50 bg-forest-900 text-white shadow-sm';
    nav.setAttribute('aria-label', 'Main navigation');
    nav.innerHTML = `
      <div class="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5 sm:px-6">
        <a href="index.html" class="flex shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-300">
          <img src="/icons/geosoc-192.png" alt="" class="h-9 w-9 rounded-xl bg-white object-contain">
          <span class="font-extrabold tracking-tight">GEOSOC <span class="text-gold-300">UCC</span></span>
        </a>
        <div class="hidden items-center gap-5 lg:flex" aria-label="Primary">
          ${links.map(link => renderLink(link, currentPage, false)).join('')}
        </div>
        <a href="contact.html#join" class="hidden shrink-0 rounded-full bg-gold-500 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-gold-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-300 lg:inline-flex">Join GEOSOC</a>
        <button id="menu-btn" type="button" class="inline-flex h-10 w-10 items-center justify-center rounded-lg text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-300 lg:hidden" aria-label="Open navigation menu" aria-controls="mobile-menu" aria-expanded="false">
          <svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path id="menu-icon" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/>
          </svg>
        </button>
      </div>
      <div id="mobile-menu" class="border-t border-white/10 bg-forest-900 px-4 pb-4 pt-2 lg:hidden" style="display:none">
        <div class="mx-auto grid max-w-7xl gap-1 sm:grid-cols-2">${mobileLinks.map(link => renderLink(link, currentPage, true)).join('')}
          <a href="contact.html#join" class="mt-2 block rounded-lg bg-gold-500 px-3 py-2.5 text-center text-sm font-bold text-white hover:bg-gold-400 sm:col-span-2">Join GEOSOC</a>
        </div>
      </div>`;
    previousNav.replaceWith(nav);

    if (typeof sb !== 'undefined') {
      const birthdayScript = document.createElement('script');
      birthdayScript.src = '/js/birthdays.js';
      birthdayScript.onerror = () => console.error('Could not load the birthday announcements.');
      document.body.appendChild(birthdayScript);
    }
  }

  document.addEventListener('click', event => {
    const menuButton = event.target.closest('#menu-btn');
    const mobileMenu = document.getElementById('mobile-menu');
    if (!mobileMenu) return;

    if (menuButton) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const open = mobileMenu.style.display !== 'block';
      mobileMenu.style.display = open ? 'block' : 'none';
      menuButton.setAttribute('aria-expanded', String(open));
      menuButton.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
      const icon = menuButton.querySelector('#menu-icon');
      if (icon) icon.setAttribute('d', open
        ? 'M6 18L18 6M6 6l12 12'
        : 'M4 6h16M4 12h16M4 18h16');
      return;
    }

    if (event.target.closest('#mobile-menu a')) {
      mobileMenu.style.display = 'none';
      const button = document.getElementById('menu-btn');
      if (button) {
        button.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-label', 'Open navigation menu');
        const icon = button.querySelector('#menu-icon');
        if (icon) icon.setAttribute('d', 'M4 6h16M4 12h16M4 18h16');
      }
    }
  }, true);

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const mobileMenu = document.getElementById('mobile-menu');
    const button = document.getElementById('menu-btn');
    if (!mobileMenu || mobileMenu.style.display !== 'block') return;
    mobileMenu.style.display = 'none';
    button?.setAttribute('aria-expanded', 'false');
    button?.setAttribute('aria-label', 'Open navigation menu');
    const icon = button?.querySelector('#menu-icon');
    if (icon) icon.setAttribute('d', 'M4 6h16M4 12h16M4 18h16');
    button?.focus();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeSiteNav, { once: true });
  } else {
    initializeSiteNav();
  }

})();
