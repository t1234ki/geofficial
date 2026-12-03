// ─── resources.js — GEOSOC UCC ────────────────────────────────────────────────
// Add these 3 lines before </body> in resources.html:
//   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
//   <script src="../js/supabase.js"></script>
//   <script src="../js/resources.js"></script>
// ─────────────────────────────────────────────────────────────────────────────

const RES_ICONS = {
  'past-paper': { bg: 'bg-red-50',    icon: 'text-red-500',    label: 'text-red-500',    svg: `<path fill-rule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clip-rule="evenodd"/>` },
  'notes':      { bg: 'bg-blue-50',   icon: 'text-blue-500',   label: 'text-blue-500',   svg: `<path d="M9 4.804A7.968 7.968 0 005.5 4c-1.255 0-2.443.29-3.5.804v10A7.969 7.969 0 015.5 14c1.669 0 3.218.51 4.5 1.385A7.962 7.962 0 0114.5 14c1.255 0 2.443.29 3.5.804v-10A7.968 7.968 0 0014.5 4c-1.255 0-2.443.29-3.5.804V12a1 1 0 11-2 0V4.804z"/>` },
  'journal':    { bg: 'bg-purple-50', icon: 'text-purple-500', label: 'text-purple-500', svg: `<path d="M7 3a1 1 0 000 2h6a1 1 0 100-2H7zM4 7a1 1 0 011-1h10a1 1 0 110 2H5a1 1 0 01-1-1zM2 11a2 2 0 012-2h12a2 2 0 012 2v4a2 2 0 01-2 2H4a2 2 0 01-2-2v-4z"/>` },
  'report':     { bg: 'bg-green-50',  icon: 'text-green-600',  label: 'text-green-600',  svg: `<path fill-rule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clip-rule="evenodd"/>` },
  'link':       { bg: 'bg-orange-50', icon: 'text-orange-500', label: 'text-orange-500', svg: `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" fill="none" stroke="currentColor"/>` },
};

let allResources = [];
let activeFilter = 'all';

document.addEventListener('DOMContentLoaded', loadResources);

async function loadResources() {
  const grid = document.getElementById('resources-grid');
  if (!grid) return;

  grid.innerHTML = `
    <div class="col-span-4 text-center py-20">
      <div class="inline-block w-8 h-8 border-2 border-forest-900/20 border-t-forest-900 rounded-full animate-spin mb-4"></div>
      <p class="text-gray-400 text-sm">Loading resources…</p>
    </div>`;

  const { data, error } = await sb
    .from('resources')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    grid.innerHTML = `<div class="col-span-4 text-center py-20 text-red-400 text-sm">Failed to load: ${error.message}</div>`;
    return;
  }

  allResources = data || [];
  renderResources();
  initFilters();
  initSearch();
}

function renderResources() {
  const grid = document.getElementById('resources-grid');
  const query = (document.getElementById('search-input')?.value || '').toLowerCase();

  const filtered = allResources.filter(r => {
    const catMatch = activeFilter === 'all' || r.category === activeFilter;
    const searchMatch = !query ||
      r.title.toLowerCase().includes(query) ||
      (r.description || '').toLowerCase().includes(query);
    return catMatch && searchMatch;
  });

  const noResults = document.getElementById('no-results');

  if (!filtered.length) {
    grid.innerHTML = '';
    if (noResults) noResults.classList.remove('hidden');
    return;
  }
  if (noResults) noResults.classList.add('hidden');
  grid.innerHTML = filtered.map(renderCard).join('');
}

function renderCard(r) {
  const ic = RES_ICONS[r.category] || RES_ICONS['notes'];
  const isLink = r.category === 'link';
  const actionBtn = isLink
    ? `<a href="${escHtml(r.external_url || '#')}" target="_blank" rel="noopener" class="text-forest-700 hover:text-gold-600 transition-colors">
         <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
       </a>`
    : r.file_url
      ? `<a href="${escHtml(r.file_url)}" download class="text-forest-700 hover:text-gold-600 transition-colors">
           <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
         </a>`
      : `<span class="text-gray-300 text-xs">No file yet</span>`;

  return `
  <div class="resource-card card-lift bg-white rounded-2xl p-5 shadow-sm">
    <div class="w-11 h-11 ${ic.bg} rounded-xl flex items-center justify-center mb-4">
      <svg class="w-5 h-5 ${ic.icon}" fill="currentColor" viewBox="0 0 20 20">${ic.svg}</svg>
    </div>
    <span class="text-[10px] font-bold ${ic.label} uppercase tracking-widest">${r.category.replace('-', ' ')}</span>
    <h3 class="font-extrabold text-forest-900 text-sm mt-1 mb-2 leading-snug">${escHtml(r.title)}</h3>
    <p class="text-gray-400 text-xs leading-relaxed mb-4">${escHtml(r.description || '')}</p>
    <div class="flex items-center justify-between">
      <span class="text-xs text-gray-400">${isLink ? 'External Link' : (r.file_size ? 'PDF · ' + r.file_size : 'PDF')}</span>
      ${actionBtn}
    </div>
  </div>`;
}

function initFilters() {
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.dataset.filter;
      renderResources();
    });
  });
}

function initSearch() {
  document.getElementById('search-input')?.addEventListener('input', renderResources);
}

function escHtml(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
