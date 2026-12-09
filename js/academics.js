const ACADEMIC_SECTIONS = {
  courses: { type: 'course', title: 'Courses and programmes', target: 'academic-courses' },
  timetable: { type: 'timetable', title: 'Course timetable', target: 'academic-timetable' },
  research: { type: 'research', title: 'Research projects', target: 'academic-research' },
  office_hours: { type: 'office_hours', title: 'Lecturer office hours', target: 'academic-office-hours' }
};

document.addEventListener('DOMContentLoaded', () => {
  loadAcademicHub();
  loadAcademicResources();
});

async function loadAcademicHub() {
  const { data, error } = await sb.from('academic_items')
    .select('*')
    .eq('is_published', true)
    .order('level', { ascending: true })
    .order('schedule_day', { ascending: true })
    .order('starts_at', { ascending: true });

  if (error) {
    Object.values(ACADEMIC_SECTIONS).forEach(section => {
      const target = document.getElementById(section.target);
      if (target) target.innerHTML = `<p class="rounded-xl bg-red-50 p-4 text-sm text-red-700">Could not load content: ${academicEscape(error.message)}. The administrator must apply student-services-migration.sql.</p>`;
    });
    const updates = document.getElementById('academic-updates');
    if (updates) updates.innerHTML = `<p class="rounded-xl bg-red-50 p-4 text-sm text-red-700">Could not load recent updates: ${academicEscape(error.message)}</p>`;
    return;
  }

  const updates = document.getElementById('academic-updates');
  if (updates) {
    const recentItems = (data || [])
      .filter(item => item.is_published && (!item.approval_status || item.approval_status === 'approved'))
      .sort((left, right) => new Date(right.updated_at || right.created_at) - new Date(left.updated_at || left.created_at))
      .slice(0, 5);
    updates.innerHTML = recentItems.length
      ? recentItems.map(item => renderRecentAcademicUpdate(item)).join('')
      : '<p class="rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">There are no published academic updates yet.</p>';
  }

  Object.values(ACADEMIC_SECTIONS).forEach(section => {
    const target = document.getElementById(section.target);
    if (!target) return;
    const items = (data || []).filter(item => item.item_type === section.type);
    target.innerHTML = items.length
      ? items.map(renderAcademicItem).join('')
      : `<p class="rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">No ${academicEscape(section.title.toLowerCase())} have been published yet.</p>`;
  });
}

function renderRecentAcademicUpdate(item) {
  const updatedAt = item.updated_at || item.created_at;
  const details = [
    String(item.item_type || '').replace('_', ' '),
    item.course_code,
    item.level ? `Level ${item.level}` : ''
  ].filter(Boolean);
  return `<article class="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <h3 class="font-bold text-forest-900">${academicEscape(item.title)}</h3>
      ${updatedAt ? `<time class="text-xs text-gray-400" datetime="${academicEscape(updatedAt)}">${academicEscape(new Date(updatedAt).toLocaleDateString())}</time>` : ''}
    </div>
    <p class="mt-1 text-xs capitalize text-gray-500">${details.map(academicEscape).join(' · ')}</p>
    ${item.description ? `<p class="mt-2 line-clamp-2 text-sm text-gray-600">${academicEscape(item.description)}</p>` : ''}
  </article>`;
}

async function loadAcademicResources() {
  const target = document.getElementById('academic-resources');
  if (!target) return;
  const [libraryResult, academicResult] = await Promise.all([
    sb.from('resources')
      .select('title,description,category,file_url,external_url,file_size')
      .order('created_at', { ascending: false }),
    sb.from('academic_items')
      .select('*')
      .eq('item_type', 'resource')
      .eq('is_published', true)
      .order('updated_at', { ascending: false })
  ]);
  const errors = [libraryResult.error, academicResult.error].filter(Boolean);
  const libraryItems = libraryResult.data || [];
  const lecturerItems = academicResult.data || [];
  if (!libraryItems.length && !lecturerItems.length && !errors.length) {
    target.innerHTML = '<p class="rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">No learning resources have been published yet.</p>';
    return;
  }
  const libraryCards = libraryItems.map(item => {
    const external = item.category === 'link';
    const url = safeAcademicUrl(external ? item.external_url : item.file_url);
    return `<article class="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <p class="text-[10px] font-bold uppercase tracking-widest text-gold-600">${academicEscape(String(item.category || 'resource').replace('-', ' '))}</p>
      <h3 class="mt-1 font-extrabold text-forest-900">${academicEscape(item.title)}</h3>
      ${item.description ? `<p class="mt-2 text-sm leading-relaxed text-gray-600">${academicEscape(item.description)}</p>` : ''}
      <div class="mt-4 flex items-center justify-between gap-3">
        <span class="text-xs text-gray-400">${academicEscape(item.file_size || (external ? 'External link' : 'Download'))}</span>
        ${url ? `<a href="${academicEscape(url)}" ${external ? 'target="_blank" rel="noopener noreferrer"' : 'download'} class="text-sm font-bold text-forest-700 hover:text-gold-600">${external ? 'Open resource ↗' : 'Download ↓'}</a>` : '<span class="text-xs text-gray-400">No file available</span>'}
      </div>
    </article>`;
  });
  const notices = errors.map(error =>
    `<p class="col-span-full rounded-xl bg-red-50 p-4 text-sm text-red-700">Some resources could not be loaded: ${academicEscape(error.message)}</p>`
  );
  target.innerHTML = [...notices, ...lecturerItems.map(renderAcademicItem), ...libraryCards].join('');
}

function renderAcademicItem(item) {
  const time = item.starts_at && item.ends_at
    ? `${item.starts_at.slice(0, 5)}–${item.ends_at.slice(0, 5)}`
    : item.starts_at ? item.starts_at.slice(0, 5) : '';
  const details = [
    item.course_code,
    item.level ? `Level ${item.level}` : '',
    item.schedule_day,
    time,
    item.location,
    item.lecturer_name
  ].filter(Boolean);
  const link = safeAcademicUrl(item.link_url);

  return `<article class="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <h3 class="font-extrabold text-forest-900">${academicEscape(item.title)}</h3>
      ${item.level ? `<span class="rounded-full bg-blue-50 px-3 py-1 text-[10px] font-bold uppercase text-blue-700">Level ${academicEscape(item.level)}</span>` : ''}
    </div>
    ${details.length ? `<p class="mt-2 text-xs font-semibold text-gray-500">${details.map(academicEscape).join(' · ')}</p>` : ''}
    ${item.description ? `<p class="mt-3 whitespace-pre-line text-sm leading-relaxed text-gray-600">${academicEscape(item.description)}</p>` : ''}
    ${link ? `<a href="${academicEscape(link)}" target="_blank" rel="noopener noreferrer" class="mt-4 inline-flex text-sm font-bold text-forest-700 hover:text-gold-600">View resource ↗</a>` : ''}
  </article>`;
}

function safeAcademicUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value, window.location.href);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function academicEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}
