(() => {
  const icons = {
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9S14.5 18.5 12 21c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3Z"/>',
    community: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    library: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/><path d="M8 7h8M8 11h8"/>',
    leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 4.4 19 5 20 5c0 1-.6 4.5-2.3 10.2A7 7 0 0 1 11 20Z"/><path d="M2 21c4-4 7.5-7 12-10"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
    ballot: '<path d="M5 22h14M5 18h14M7 18V9l5-5 5 5v9"/><path d="m9 13 2 2 4-5"/>',
    graduation: '<path d="m2 10 10-5 10 5-10 5Z"/><path d="M6 12v5c3 2 9 2 12 0v-5M22 10v6"/>',
    puzzle: '<path d="M19.5 12.5a2.5 2.5 0 1 0 0-5H21V4h-3.5a2.5 2.5 0 1 0-5 0V5.5H9V3H5v3.5a2.5 2.5 0 1 0 0 5H3.5V15H7a2.5 2.5 0 1 1 0 5H3v1h16v-3.5a2.5 2.5 0 1 1 2.5-5Z"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5Z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z"/><path d="M9 3v15M15 6v15"/>',
    computer: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    celebration: '<path d="M3 21 21 3M7 17l-2-2M10 14l-2-2M14 10l-2-2M17 7l-2-2"/><path d="M4 4v3M2 5.5h4M20 17v3M18 18.5h4"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
    wallet: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M16 9h6v6h-6a3 3 0 0 1 0-6Z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 1.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-2.6V20a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L7.6 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 6.4 14h-.2v-2.6h.2A1.7 1.7 0 0 0 8 10.4a1.7 1.7 0 0 0-.3-1.9L7.6 8l1.8-1.8.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 12.4 5V4.8H15V5a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 8l-.1.1a1.7 1.7 0 0 0-.3 1.9A1.7 1.7 0 0 0 21 11h.2v2.6H21a1.7 1.7 0 0 0-1.6 1.4Z"/>',
    chart: '<path d="M3 3v18h18M7 16v-5M12 16V7M17 16v-8"/>',
    building: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M9 17h1M14 17h1"/>',
    camera: '<path d="M14.5 4 16 7h4a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h4l1.5-3Z"/><circle cx="12" cy="13" r="4"/>',
    announcement: '<path d="M3 11v2a2 2 0 0 0 2 2h3l8 4V5l-8 4H5a2 2 0 0 0-2 2Z"/><path d="M8 15v4h3l-1 2H7l-1-6M19 8a5 5 0 0 1 0 8"/>',
    droplet: '<path d="M12 3S5 10.2 5 15a7 7 0 0 0 14 0c0-4.8-7-12-7-12Z"/><path d="M9 17a3 3 0 0 0 3 3"/>',
    city: '<path d="M3 21V9l6-3v15M9 21V3l6 3v15M15 21V8l6 3v10M1 21h22M6 12v2M6 16v2M12 7v2M12 11v2M18 12v2M18 16v2"/>',
    satellite: '<rect x="7" y="7" width="10" height="10" rx="2" transform="rotate(45 12 12)"/><path d="M3 3l6 6M21 3l-6 6M3 21l6-6M21 21l-6-6"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2"/>'
  };

  window.geosocIcon = function (name, className = 'w-5 h-5') {
    return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.globe}</svg>`;
  };

  function renderIconElements(root = document) {
    root.querySelectorAll('[data-icon]').forEach(element => {
      const name = element.dataset.icon;
      const className = element.dataset.iconClass || 'w-5 h-5';
      element.innerHTML = window.geosocIcon(name, className);
    });
  }

  document.addEventListener('DOMContentLoaded', () => renderIconElements());
})();
