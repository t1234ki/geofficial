document.addEventListener('DOMContentLoaded', () => {
  loadHomepageStats();
  loadHomepageEvents();
  loadHomepageGallery();
});

async function loadHomepageStats() {
  const requests = [
    ['stat-announcements', sb.from('announcements').select('id', { count: 'exact', head: true }).eq('status', 'published')],
    ['stat-executives', sb.from('executives').select('id', { count: 'exact', head: true }).eq('is_active', true)],
    ['stat-events', sb.from('events').select('id', { count: 'exact', head: true })],
    ['stat-resources', sb.from('resources').select('id', { count: 'exact', head: true })]
  ];
  const results = await Promise.all(requests.map(([, request]) => request));
  results.forEach((result, index) => {
    const element = document.getElementById(requests[index][0]);
    if (result.error) {
      element.textContent = '—';
      console.error(`Could not load ${requests[index][0]} statistic:`, result.error.message);
      return;
    }
    element.textContent = result.count ?? 0;
  });
}

async function loadHomepageGallery() {
  const grid = document.getElementById('homepage-gallery');
  const { data, error } = await sb
    .from('gallery')
    .select('title,image_url')
    .order('created_at', { ascending: false })
    .limit(5);
  if (error) {
    grid.innerHTML = '<p class="col-span-full py-8 text-center text-sm text-red-600">Gallery photos could not be loaded.</p>';
    console.error('Failed to load homepage gallery:', error.message);
    return;
  }
  if (!data.length) {
    grid.innerHTML = '<p class="col-span-full py-8 text-center text-sm text-gray-500">No gallery photos have been published yet.</p>';
    return;
  }
  grid.innerHTML = data.map(item => `
    <a href="gallery.html" class="gallery-cell block h-56 rounded-2xl overflow-hidden bg-forest-900" aria-label="View gallery: ${escapeHtml(item.title)}">
      <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" class="inner w-full h-full object-cover" loading="lazy">
    </a>`).join('');
}

async function loadHomepageEvents() {
  const grid = document.getElementById('homepage-events');
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await sb
    .from('events')
    .select('title,description,category,event_date,location')
    .gte('event_date', today)
    .order('event_date', { ascending: true })
    .limit(3);

  if (error) {
    grid.innerHTML = '<p class="col-span-full py-12 text-center text-sm text-red-600">Upcoming events could not be loaded.</p>';
    console.error('Failed to load homepage events:', error.message);
    return;
  }
  if (!data.length) {
    grid.innerHTML = '<p class="col-span-full py-12 text-center text-sm text-gray-500">No upcoming events are scheduled at this time.</p>';
    return;
  }

  grid.innerHTML = data.map(item => {
    const date = new Date(`${item.event_date}T00:00:00`);
    return `
      <article class="card-lift bg-white rounded-2xl overflow-hidden shadow-sm">
        <div class="h-1.5 bg-gold-500"></div>
        <div class="p-6">
          <div class="flex items-start gap-4 mb-4">
            <div class="bg-forest-900 text-white rounded-xl w-14 shrink-0 py-2.5 text-center">
              <div class="text-2xl font-black leading-none">${date.getDate()}</div>
              <div class="text-[10px] font-semibold text-white/50 uppercase tracking-wider mt-0.5">${date.toLocaleString('en', { month: 'short' })}</div>
            </div>
            <div>
              <span class="text-[10px] font-bold text-gold-600 uppercase tracking-widest">${escapeHtml(item.category)}</span>
              <h3 class="font-extrabold text-forest-900 text-base leading-snug mt-0.5">${escapeHtml(item.title)}</h3>
            </div>
          </div>
          <p class="text-gray-400 text-sm leading-relaxed mb-5">${escapeHtml(item.description || '')}</p>
          <div class="flex items-center justify-between gap-3">
            <span class="text-xs text-gray-400">${escapeHtml(item.location || 'Location to be announced')}</span>
            <a href="events.html" class="text-xs font-bold text-forest-700 hover:text-gold-600">All events →</a>
          </div>
        </div>
      </article>`;
  }).join('');
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}
