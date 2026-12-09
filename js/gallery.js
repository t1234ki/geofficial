// ─── gallery.js — GEOSOC UCC ──────────────────────────────────────────────────
// Add these 3 lines before </body> in gallery.html:
//   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
//   <script src="../js/supabase.js"></script>
//   <script src="../js/gallery.js"></script>
// ─────────────────────────────────────────────────────────────────────────────

let allPhotos = [];
let activeGalleryFilter = 'all';

document.addEventListener('DOMContentLoaded', loadGallery);

async function loadGallery() {
  const grid = document.getElementById('gallery-grid');
  if (!grid) return;

  grid.innerHTML = `
    <div class="text-center py-20 col-span-4">
      <div class="inline-block w-8 h-8 border-2 border-white/20 border-t-white rounded-full animate-spin mb-4"></div>
      <p class="text-white/40 text-sm">Loading gallery…</p>
    </div>`;

  const { data, error } = await sb
    .from('gallery')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    grid.innerHTML = `<div class="text-center py-20 text-red-400 text-sm">Failed to load: ${error.message}</div>`;
    return;
  }

  allPhotos = data || [];

  if (!allPhotos.length) {
    grid.innerHTML = `
      <div class="text-center py-24">
        <div class="mb-4">${window.geosocIcon ? window.geosocIcon('camera', 'h-12 w-12 mx-auto text-white') : ''}</div>
        <h3 class="font-extrabold text-white text-lg mb-2">No photos yet</h3>
        <p class="text-white/40 text-sm">Upload photos via the Admin panel.</p>
      </div>`;
    return;
  }

  renderGallery();
  initGalleryFilters();
}

function renderGallery() {
  const grid = document.getElementById('gallery-grid');
  const filtered = allPhotos.filter(p =>
    activeGalleryFilter === 'all' || p.category === activeGalleryFilter
  );

  if (!filtered.length) {
    grid.innerHTML = `<div class="text-center py-20 text-white/40 text-sm">No photos in this category.</div>`;
    return;
  }

  // Random heights for a masonry feel
  const heights = ['h-40', 'h-48', 'h-52', 'h-56', 'h-64'];
  grid.innerHTML = filtered.map((p, i) => {
    const h = heights[i % heights.length];
    return `
    <div class="gallery-card break-inside-avoid mb-3" data-cat="${escHtml(p.category)}">
      <div class="gallery-item ${h} rounded-2xl overflow-hidden cursor-pointer relative"
           onclick="openLightbox('${escHtml(p.image_url)}', '${escHtml(p.title)}')">
        <img src="${escHtml(p.image_url)}" alt="${escHtml(p.title)}"
             class="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
             loading="lazy">
        <div class="overlay absolute inset-0 bg-black/40 opacity-0 hover:opacity-100 transition-opacity rounded-2xl flex items-center justify-center">
          <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zm-7-4v8m-4-4h8"/>
          </svg>
        </div>
        <div class="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/60 to-transparent rounded-b-2xl">
          <span class="text-white/80 text-xs font-semibold">${escHtml(p.title)}</span>
        </div>
      </div>
    </div>`;
  }).join('');
}

function initGalleryFilters() {
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeGalleryFilter = btn.dataset.filter;
      renderGallery();
    });
  });
}

function escHtml(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
