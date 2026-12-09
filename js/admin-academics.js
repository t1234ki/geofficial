let adminAcademicItems = [];

async function loadAcademicItems() {
  const list = document.getElementById('academic-items-list');
  if (!list) return;
  const { data, error } = await sb.from('academic_items')
    .select('*')
    .order('item_type')
    .order('level')
    .order('schedule_day');
  if (error) {
    list.innerHTML = `<p class="p-6 text-sm text-red-700">Academic items could not be loaded: ${adminAcademicEscape(error.message)}. Apply student-services-migration.sql.</p>`;
    return;
  }
  adminAcademicItems = data || [];
  if (!adminAcademicItems.length) {
    list.innerHTML = '<p class="p-6 text-center text-sm text-gray-400">No academic items yet.</p>';
    return;
  }
  list.innerHTML = adminAcademicItems.map(item => `
    <article class="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
      <div class="min-w-0">
        <div class="font-bold text-forest-900">${adminAcademicEscape(item.title)}</div>
        <div class="mt-1 text-xs text-gray-500">${adminAcademicEscape(item.item_type.replace('_', ' '))}${item.course_code ? ` · ${adminAcademicEscape(item.course_code)}` : ''}${item.level ? ` · Level ${item.level}` : ''} · ${adminAcademicEscape(item.approval_status || (item.is_published ? 'approved' : 'draft'))}${item.lecturer_name ? ` · Submitted by ${adminAcademicEscape(item.lecturer_name)}` : ''}</div>
      </div>
      <div class="flex gap-3">
        ${item.approval_status === 'pending' && ['main_admin', 'content_admin', 'portfolio_manager'].includes(currentAdminRole)
          ? `<button type="button" onclick="reviewAcademicItem('${item.id}', 'approved')" class="text-xs font-bold text-green-700 hover:underline">Approve</button>
             <button type="button" onclick="reviewAcademicItem('${item.id}', 'rejected')" class="text-xs font-bold text-red-600 hover:underline">Request changes</button>`
          : ''}
        <button type="button" onclick="editAcademicItem('${item.id}')" class="text-xs font-bold text-forest-700">Edit</button>
        <button type="button" onclick="deleteAcademicItem('${item.id}')" class="text-xs font-bold text-red-500">Delete</button>
      </div>
    </article>`).join('');
}

async function reviewAcademicItem(id, status) {
  if (!['approved', 'rejected'].includes(status)) return;
  const prompt = status === 'approved'
    ? 'Approve this update and publish it on the Academic Hub?'
    : 'Request changes and return this update to the lecturer?';
  if (!confirm(prompt)) return;

  const { error } = await sb.from('academic_items')
    .update({ approval_status: status, is_published: status === 'approved' })
    .eq('id', id);
  if (error) {
    showAcademicAdminMessage(`Academic update could not be reviewed: ${error.message}`, false);
    return;
  }
  showAcademicAdminMessage(status === 'approved'
    ? 'Update approved and published on the Academic Hub.'
    : 'Update returned to the lecturer for changes.', true);
  await loadAcademicItems();
}

function editAcademicItem(id) {
  const item = adminAcademicItems.find(record => record.id === id);
  if (!item) return;
  document.getElementById('academic-id').value = item.id;
  document.getElementById('academic-type').value = item.item_type;
  document.getElementById('academic-title').value = item.title || '';
  document.getElementById('academic-description').value = item.description || '';
  document.getElementById('academic-course-code').value = item.course_code || '';
  document.getElementById('academic-level').value = item.level || '';
  document.getElementById('academic-day').value = item.schedule_day || '';
  document.getElementById('academic-lecturer').value = item.lecturer_name || '';
  document.getElementById('academic-starts').value = item.starts_at || '';
  document.getElementById('academic-ends').value = item.ends_at || '';
  document.getElementById('academic-location').value = item.location || '';
  document.getElementById('academic-link').value = item.link_url || '';
  document.getElementById('academic-published').checked = item.is_published;
  document.getElementById('academic-form-heading').textContent = 'Edit academic item';
  document.getElementById('academic-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetAcademicForm() {
  document.getElementById('academic-form').reset();
  document.getElementById('academic-id').value = '';
  document.getElementById('academic-published').checked = true;
  document.getElementById('academic-form-heading').textContent = 'Add academic item';
  showAcademicAdminMessage('', true);
}

async function saveAcademicItem(event) {
  event.preventDefault();
  const id = document.getElementById('academic-id').value;
  const linkUrl = document.getElementById('academic-link').value.trim();
  if (linkUrl && !isHttpAcademicUrl(linkUrl)) {
    showAcademicAdminMessage('Use a valid http or https resource URL.', false);
    return;
  }
  const startsAt = document.getElementById('academic-starts').value || null;
  const endsAt = document.getElementById('academic-ends').value || null;
  const itemType = document.getElementById('academic-type').value;
  if (itemType === 'resource' && !linkUrl) {
    showAcademicAdminMessage('Study resource links need a resource URL.', false);
    return;
  }
  if (startsAt && endsAt && startsAt >= endsAt) {
    showAcademicAdminMessage('End time must be later than start time.', false);
    return;
  }
  if (['timetable', 'office_hours'].includes(itemType)
    && (!document.getElementById('academic-day').value || !startsAt || !endsAt)) {
    showAcademicAdminMessage('Timetable entries and office hours need a day, start time, and end time.', false);
    return;
  }
  const levelValue = document.getElementById('academic-level').value;
  const record = {
    item_type: itemType,
    title: document.getElementById('academic-title').value.trim(),
    description: document.getElementById('academic-description').value.trim() || null,
    course_code: document.getElementById('academic-course-code').value.trim() || null,
    level: levelValue ? Number(levelValue) : null,
    schedule_day: document.getElementById('academic-day').value || null,
    lecturer_name: document.getElementById('academic-lecturer').value.trim() || null,
    starts_at: startsAt,
    ends_at: endsAt,
    location: document.getElementById('academic-location').value.trim() || null,
    link_url: linkUrl || null,
    is_published: document.getElementById('academic-published').checked,
    updated_at: new Date().toISOString()
  };
  const result = id
    ? await sb.from('academic_items').update(record).eq('id', id)
    : await sb.from('academic_items').insert([record]);
  if (result.error) {
    showAcademicAdminMessage(`Academic item could not be saved: ${result.error.message}`, false);
    return;
  }
  resetAcademicForm();
  showAcademicAdminMessage('Academic item saved.', true);
  await loadAcademicItems();
}

async function deleteAcademicItem(id) {
  if (!confirm('Delete this academic item?')) return;
  const { error } = await sb.from('academic_items').delete().eq('id', id);
  if (error) {
    showAcademicAdminMessage(`Academic item could not be deleted: ${error.message}`, false);
    return;
  }
  await loadAcademicItems();
}

function showAcademicAdminMessage(message, success) {
  const element = document.getElementById('academic-admin-message');
  if (!element) return;
  element.textContent = message;
  element.className = `mb-4 rounded-xl p-3 text-sm ${success ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`;
  if (!message) element.classList.add('hidden');
}

function isHttpAcademicUrl(value) {
  try {
    return ['https:', 'http:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function adminAcademicEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}
