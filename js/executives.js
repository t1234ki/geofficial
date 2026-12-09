document.addEventListener('DOMContentLoaded', () => {
  loadLecturers();
  loadExecutives();
});

async function loadLecturers() {
  const cardGrid = document.getElementById('lecturers-grid');
  if (!cardGrid) return;
  let lecturerResult = await sb
    .from('lecturers')
    .select('full_name,academic_title,staff_role,specialization,photo_url,bio,contact_email')
    .eq('is_active', true)
    .order('order_index', { ascending: true });

  if (lecturerResult.error?.message.includes('column lecturers.staff_role does not exist')) {
    console.warn('Department role migration is not applied; showing existing lecturer profiles as lecturers.');
    lecturerResult = await sb
      .from('lecturers')
      .select('full_name,academic_title,specialization,photo_url,bio,contact_email')
      .eq('is_active', true)
      .order('order_index', { ascending: true });
    if (!lecturerResult.error) {
      lecturerResult.data = lecturerResult.data.map(lecturer => ({ ...lecturer, staff_role: 'lecturer' }));
    }
  }

  const { data: lecturers, error } = lecturerResult;
  if (error) {
    cardGrid.innerHTML = '<p class="py-10 text-center text-red-500 text-sm">Department profiles could not be loaded. Please try again later.</p>';
    console.error('Failed to load department lecturers:', error.message);
    return;
  }
  const groups = [
    ['dean', 'Dean'],
    ['hod', 'Head of Department (HOD)'],
    ['patron', 'Department Patron'],
    ['lecturer', 'Lecturers'],
    ['staff', 'Department Staff'],
  ];
  cardGrid.innerHTML = groups.map(([role, heading]) => {
    const members = lecturers.filter(lecturer => lecturer.staff_role === role);
    return `
    <section aria-label="${heading}">
      <h3 class="text-xl font-black text-forest-900 mb-5">${heading}</h3>
      ${members.length ? `
      <div class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
      ${members.map(lecturer => `
    <article class="card-lift bg-cream rounded-2xl overflow-hidden text-center">
      <div class="h-72 sm:h-80 flex items-center justify-center overflow-hidden"
           style="background:linear-gradient(135deg,#2563eb,#172554)">
        ${lecturer.photo_url
          ? `<img src="${escHtml(lecturer.photo_url)}" alt="${escHtml(lecturer.full_name)}"
                  class="w-full h-full object-cover object-center">`
          : `<div class="w-32 h-32 rounded-full bg-white/20 flex items-center justify-center text-white" aria-hidden="true">${window.geosocIcon ? window.geosocIcon('graduation', 'h-16 w-16') : ''}</div>`
        }
      </div>
      <div class="p-5">
        <h3 class="font-extrabold text-forest-900 text-base">${escHtml(lecturer.full_name)}</h3>
        <p class="text-forest-700 text-sm font-semibold mt-1">${escHtml(lecturer.academic_title)}</p>
        ${lecturer.specialization ? `<p class="text-gold-600 text-xs font-semibold mt-2">${escHtml(lecturer.specialization)}</p>` : ''}
        ${lecturer.bio ? `<p class="text-gray-500 text-sm leading-relaxed mt-4">${escHtml(lecturer.bio)}</p>` : ''}
        ${lecturer.contact_email ? `<a class="inline-block mt-4 text-sm font-semibold text-forest-700 hover:text-gold-600" href="mailto:${encodeURIComponent(lecturer.contact_email)}">Contact</a>` : ''}
      </div>
    </article>`).join('')}
      </div>
      ` : '<p class="py-5 text-gray-400 text-sm">Profile details will be added soon.</p>'}
    </section>`;
  }).join('');
}

async function loadExecutives() {
  const cardGrid = document.getElementById('executives-grid');
  if (!cardGrid) return;
  cardGrid.innerHTML = '<p class="col-span-full py-10 text-center text-gray-400 text-sm">Loading the current portfolio holders…</p>';

  const { data: executives, error } = await sb
    .from('executives')
    .select('full_name,role,level,programme,photo_url,bio,contact_email')
    .eq('is_active', true)
    .order('order_index', { ascending: true });

  if (error) {
    cardGrid.innerHTML = '<p class="col-span-full py-10 text-center text-red-500 text-sm">GEOSOC executives could not be loaded. Please try again later.</p>';
    console.error('Failed to load GEOSOC executives:', error.message);
    return;
  }
  if (!executives.length) {
    cardGrid.innerHTML = '<p class="col-span-full py-10 text-center text-gray-400 text-sm">GEOSOC executive profiles will be added soon.</p>';
    return;
  }

  cardGrid.innerHTML = executives.map(executive => `
    <article class="card-lift bg-cream rounded-2xl overflow-hidden text-center">
      <div class="h-72 sm:h-80 flex items-center justify-center overflow-hidden"
           style="background:linear-gradient(135deg,#2563eb,#172554)">
        ${executive.photo_url
          ? `<img src="${escHtml(executive.photo_url)}" alt="${escHtml(executive.full_name)}"
                  class="w-full h-full object-cover object-center">`
          : `<div class="w-32 h-32 rounded-full bg-white/20 flex items-center justify-center text-white" aria-hidden="true">${window.geosocIcon ? window.geosocIcon('user', 'h-16 w-16') : ''}</div>`
        }
      </div>
      <div class="p-5">
        <h2 class="font-extrabold text-forest-900 text-base">${escHtml(executive.role)}</h2>
        <p class="text-gold-600 text-sm font-semibold mt-1">${executive.full_name === '— Update me —' ? 'Executive details coming soon' : escHtml(executive.full_name)}</p>
        <p class="text-gray-400 text-xs mt-2">Level ${executive.level || '—'} · ${escHtml(executive.programme || 'Geography')}</p>
        ${executive.bio ? `<p class="text-gray-500 text-sm leading-relaxed mt-4">${escHtml(executive.bio)}</p>` : ''}
        ${executive.contact_email ? `<a class="inline-block mt-4 text-sm font-semibold text-forest-700 hover:text-gold-600" href="mailto:${encodeURIComponent(executive.contact_email)}">Contact portfolio holder</a>` : ''}
      </div>
    </article>`
  ).join('');
}

function escHtml(value) {
  return String(value || '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}
