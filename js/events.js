// ─── events.js — GEOSOC UCC ───────────────────────────────────────────────────
// Add these 3 lines before </body> in events.html:
//   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
//   <script src="../js/supabase.js"></script>
//   <script src="../js/events.js"></script>
// ─────────────────────────────────────────────────────────────────────────────

const ACCENT = {
  'field-trip': { bar: '#eab308', label: '#a16207' },
  'workshop':   { bar: '#2563eb', label: '#2563eb' },
  'annual':     { bar: '#64748b', label: '#64748b' },
  'seminar':    { bar: '#3b82f6', label: '#2563eb' },
  'cultural':   { bar: '#8b5cf6', label: '#7c3aed' },
};

document.addEventListener('DOMContentLoaded', loadEvents);

async function loadEvents() {
  const grid = document.getElementById('events-grid');
  if (!grid) return;

  // Loading state
  grid.innerHTML = `
    <div class="col-span-3 text-center py-20">
      <div class="inline-block w-8 h-8 border-2 border-forest-900/20 border-t-forest-900 rounded-full animate-spin mb-4"></div>
      <p class="text-gray-400 text-sm">Loading events…</p>
    </div>`;

  const { data: events, error } = await sb
    .from('events')
    .select('*')
    .order('event_date', { ascending: true });

  if (error) {
    document.getElementById('featured')?.setAttribute('hidden', '');
    grid.innerHTML = `<div class="col-span-3 text-center py-20 text-red-400 text-sm">Failed to load events: ${escHtml(error.message)}</div>`;
    return;
  }

  if (!events || events.length === 0) {
    document.getElementById('featured')?.setAttribute('hidden', '');
    grid.innerHTML = `
      <div class="col-span-3 text-center py-20">
        <div class="mb-4">${window.geosocIcon ? window.geosocIcon('calendar', 'h-12 w-12 mx-auto text-forest-700') : ''}</div>
        <h3 class="font-extrabold text-forest-900 text-lg mb-2">No events yet</h3>
        <p class="text-gray-400 text-sm">Check back soon for upcoming events.</p>
      </div>`;
    return;
  }

  const registrations = window.loadEventRegistrationData
    ? await window.loadEventRegistrationData(events.map(event => event.id))
    : { summaries: {}, own: {}, error: null };
  grid.innerHTML = events.map(event => renderCard(event, registrations)).join('');
  initFilters();

  // Featured event
  const featured = events.find(e => e.featured);
  if (featured) updateFeatured(featured);
  else document.getElementById('featured')?.setAttribute('hidden', '');
}

function renderCard(e, registrations) {
  const eventTime = (e.event_time || '09:00').slice(0, 5);
  const date   = new Date(`${e.event_date}T${eventTime}:00Z`);
  const isPast = date < new Date();
  const day    = date.getDate().toString().padStart(2, '0');
  const mon    = date.toLocaleString('default', { month: 'short' }).toUpperCase();
  const ac     = ACCENT[e.category] || { bar: '#1d4ed8', label: '#1d4ed8' };
  const category = String(e.category || 'event');
  const cats   = `${isPast ? 'past' : 'upcoming'} ${category}`;
  const summary = registrations.summaries[e.id];
  const ownStatus = registrations.own[e.id];
  const capacityText = summary
    ? (summary.capacity === null
      ? `${summary.confirmed_count} registered`
      : `${summary.confirmed_count} / ${summary.capacity} places · ${summary.waitlist_count} waitlisted`)
    : '';
  const actionText = ownStatus === 'confirmed' ? 'Cancel RSVP'
    : ownStatus === 'waitlisted' ? 'Leave waitlist'
      : summary && summary.capacity !== null && summary.confirmed_count >= summary.capacity
        ? 'Join waitlist' : 'RSVP';

  return `
  <div class="event-card card-lift bg-white rounded-2xl overflow-hidden shadow-sm${isPast ? ' opacity-70' : ''}"
       data-category="${escHtml(cats)}">
    <div class="h-1.5" style="background:${ac.bar}"></div>
    <div class="p-6">
      <div class="flex items-start gap-4 mb-4">
        <div class="${isPast ? 'bg-gray-200 text-gray-500' : 'bg-forest-900 text-white'} rounded-xl w-14 shrink-0 py-2.5 text-center">
          <div class="text-2xl font-black leading-none">${day}</div>
          <div class="text-[10px] font-semibold ${isPast ? 'text-gray-400' : 'text-white/50'} uppercase tracking-wider mt-0.5">${mon}</div>
        </div>
        <div>
          <span class="text-[10px] font-bold uppercase tracking-widest" style="color:${ac.label}">${escHtml(category.replace('-', ' '))}</span>
          <h3 class="font-extrabold text-forest-900 text-base leading-snug mt-0.5">${escHtml(e.title)}</h3>
        </div>
      </div>
      <p class="text-gray-400 text-sm leading-relaxed mb-4">${escHtml(e.description || '')}</p>
      <div class="flex items-center justify-between gap-3 mb-4 text-xs text-gray-500">
        <span>${escHtml(eventTime)}${e.event_time ? ' · Ghana time' : ' · default Ghana time'}</span>
        <span>${capacityText ? escHtml(capacityText) : ''}</span>
      </div>
      <div class="flex items-center justify-between pt-3 border-t border-gray-100">
        <span class="inline-block ${isPast ? 'bg-gray-100 text-gray-500' : 'bg-green-50 text-green-700'} text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">
          ${isPast ? 'Past' : 'Upcoming'}
        </span>
        ${e.location ? `<span class="text-xs text-gray-400 flex items-center gap-1">
          <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
              d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/>
          </svg>${escHtml(e.location)}</span>` : ''}
      </div>
      ${registrations.error
        ? `<p class="mt-4 text-xs text-amber-700">${escHtml(registrations.error)}</p>`
        : `<button type="button" data-event-registration="${escHtml(e.id)}"
            class="mt-4 w-full rounded-xl ${isPast ? 'bg-gray-100 text-gray-400' : 'bg-forest-900 text-white hover:bg-forest-800'} px-4 py-2.5 text-sm font-bold"
            ${isPast ? 'disabled' : ''}>${isPast ? 'Registration closed' : escHtml(actionText)}</button>`}
    </div>
  </div>`;
}

function updateFeatured(e) {
  const section = document.getElementById('featured');
  if (!section) return;
  section.removeAttribute('hidden');
  const titleEl = section.querySelector('h2');
  const descEl  = section.querySelector('p.text-white\\/60');
  const dateEl  = section.querySelectorAll('.flex.items-center.gap-2')[0];
  const locEl   = section.querySelectorAll('.flex.items-center.gap-2')[1];
  if (titleEl) titleEl.textContent = e.title;
  if (descEl)  descEl.textContent  = e.description || '';
  if (dateEl && e.event_date) {
    const d = new Date(e.event_date);
    dateEl.querySelector('span') && (dateEl.querySelector('span').textContent =
      d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }));
  }
  if (locEl && e.location) {
    locEl.querySelector('span') && (locEl.querySelector('span').textContent = e.location);
  }
}

function initFilters() {
  const btns  = document.querySelectorAll('.filter-btn');
  const cards = () => document.querySelectorAll('.event-card');
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      btns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const f = btn.dataset.filter;
      cards().forEach(c => {
        c.style.display = (f === 'all' || (c.dataset.category || '').includes(f)) ? '' : 'none';
      });
    });
  });
}

function escHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
