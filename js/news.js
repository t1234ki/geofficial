document.addEventListener('DOMContentLoaded', loadAnnouncements);

async function loadAnnouncements() {
  const list = document.getElementById('announcements-list');
  const homeList = document.getElementById('homepage-announcements');
  if (!list && !homeList) return;

  let query = sb
    .from('announcements')
    .select('title,slug,summary,content,category,featured_image_url,published_at')
    .eq('status', 'published')
    .order('published_at', { ascending: false });
  if (!list) query = query.limit(3);
  const { data, error } = await query;

  if (error) {
    if (list) list.innerHTML = '<div class="col-span-full py-12 text-center text-red-600">Announcements could not be loaded. Please try again later.</div>';
    if (homeList) homeList.innerHTML = '<p class="col-span-full text-center text-sm text-gray-500">Announcements are temporarily unavailable.</p>';
    console.error('Failed to load announcements:', error.message);
    return;
  }

  if (!data.length) {
    if (list) list.innerHTML = '<div class="col-span-full py-12 text-center text-gray-500">There are no published announcements yet.</div>';
    if (homeList) homeList.innerHTML = '<p class="col-span-full text-center text-sm text-gray-500">No announcements have been published yet.</p>';
    return;
  }

  const cards = data.map(item => `
    <article class="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100">
      ${item.featured_image_url ? `<img src="${escapeHtml(item.featured_image_url)}" alt="" class="w-full h-56 object-cover" loading="lazy">` : ''}
      <div class="p-6">
        <p class="text-xs font-bold uppercase tracking-widest text-gold-600">${escapeHtml(item.category)}</p>
        <h2 class="mt-2 text-xl font-extrabold text-forest-900">${escapeHtml(item.title)}</h2>
        <p class="mt-2 text-xs text-gray-400">${item.published_at ? new Date(item.published_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}</p>
        <p class="mt-4 text-sm leading-relaxed text-gray-600 whitespace-pre-line">${escapeHtml(item.summary || item.content)}</p>
        ${list && item.summary && item.content !== item.summary ? `<details class="mt-4"><summary class="cursor-pointer text-sm font-bold text-forest-700">Read announcement</summary><p class="mt-3 text-sm leading-relaxed text-gray-600 whitespace-pre-line">${escapeHtml(item.content)}</p></details>` : ''}
      </div>
    </article>`).join('');
  if (list) list.innerHTML = cards;
  if (homeList) homeList.innerHTML = cards;
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}
