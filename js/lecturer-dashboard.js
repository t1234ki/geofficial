let lecturerPortalUser = null;
let lecturerPortalProfile = null;
let lecturerSubmissions = [];

document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('lecturer-login-form').addEventListener('submit', requestLecturerSignIn);
  document.getElementById('lecturer-update-form').addEventListener('submit', saveLecturerUpdate);
  document.getElementById('lecturer-form-reset').addEventListener('click', resetLecturerUpdateForm);
  document.getElementById('lecturer-sign-out').addEventListener('click', signOutLecturer);
  document.getElementById('lecturer-sign-out-unlinked').addEventListener('click', signOutLecturer);

  const { data, error } = await sb.auth.getSession();
  if (error) {
    showLecturerPortalMessage(`Could not check your sign-in status: ${error.message}`, false);
    return;
  }
  lecturerPortalUser = data.session?.user || null;
  await renderLecturerPortal();

  sb.auth.onAuthStateChange((_event, session) => {
    lecturerPortalUser = session?.user || null;
    renderLecturerPortal();
  });
});

async function requestLecturerSignIn(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const email = form.elements.email.value.trim().toLowerCase();
  button.disabled = true;
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: getSupabaseAuthRedirectUrl(), shouldCreateUser: true }
  });
  button.disabled = false;
  if (error) {
    showLecturerPortalMessage(`Could not send sign-in link: ${error.message}`, false);
    return;
  }
  showLecturerPortalMessage('Check your email and open the sign-in link. A main administrator must link your verified account to your lecturer profile before you can submit updates.', true);
}

async function signOutLecturer() {
  const { error } = await sb.auth.signOut();
  if (error) {
    showLecturerPortalMessage(`Could not sign out: ${error.message}`, false);
    return;
  }
  lecturerPortalUser = null;
  lecturerPortalProfile = null;
  lecturerSubmissions = [];
  await renderLecturerPortal();
}

async function renderLecturerPortal() {
  const login = document.getElementById('lecturer-login');
  const notLinked = document.getElementById('lecturer-not-linked');
  const workspace = document.getElementById('lecturer-workspace');
  login.classList.toggle('hidden', Boolean(lecturerPortalUser));
  notLinked.classList.add('hidden');
  workspace.classList.add('hidden');
  if (!lecturerPortalUser) return;

  const { data: access, error: accessError } = await sb.from('lecturer_portal_access')
    .select('lecturer_id')
    .eq('user_id', lecturerPortalUser.id)
    .maybeSingle();
  if (accessError) {
    showLecturerPortalMessage(`Lecturer access could not be checked: ${accessError.message}. Apply lecturer-portal-migration.sql.`, false);
    return;
  }
  if (!access) {
    notLinked.classList.remove('hidden');
    return;
  }

  const { data: profile, error: profileError } = await sb.from('lecturers')
    .select('id,full_name,academic_title,is_active,staff_role')
    .eq('id', access.lecturer_id)
    .maybeSingle();
  if (profileError) {
    showLecturerPortalMessage(`Your lecturer profile could not be loaded: ${profileError.message}`, false);
    return;
  }
  if (!profile || !profile.is_active || profile.staff_role !== 'lecturer') {
    showLecturerPortalMessage('Your linked lecturer profile is inactive or unavailable. Contact the main administrator.', false);
    return;
  }

  lecturerPortalProfile = profile;
  workspace.classList.remove('hidden');
  document.getElementById('lecturer-profile-name').textContent =
    `${profile.academic_title ? `${profile.academic_title} ` : ''}${profile.full_name}`;
  document.getElementById('lecturer-profile-email').textContent = lecturerPortalUser.email || '';
  await loadLecturerSubmissions();
}

async function loadLecturerSubmissions() {
  const target = document.getElementById('lecturer-submissions-list');
  target.innerHTML = '<p class="p-5 text-sm text-gray-400">Loading submissions…</p>';
  const { data, error } = await sb.from('academic_items')
    .select('id,item_type,title,description,course_code,level,schedule_day,starts_at,ends_at,location,link_url,is_published,approval_status,updated_at')
    .order('updated_at', { ascending: false });
  if (error) {
    target.innerHTML = `<p class="p-5 text-sm text-red-700">Submissions could not be loaded: ${lecturerPortalEscape(error.message)}</p>`;
    return;
  }
  lecturerSubmissions = data || [];
  if (!lecturerSubmissions.length) {
    target.innerHTML = '<p class="p-5 text-sm text-gray-500">You have not submitted any updates yet.</p>';
    return;
  }
  const statusLabels = {
    pending: ['Pending administrator review', 'bg-amber-50 text-amber-800'],
    approved: ['Published on Academic Hub', 'bg-green-50 text-green-800'],
    rejected: ['Changes requested', 'bg-red-50 text-red-700'],
    draft: ['Draft', 'bg-gray-100 text-gray-700']
  };
  target.innerHTML = lecturerSubmissions.map(item => {
    const [label, style] = statusLabels[item.approval_status] || statusLabels.draft;
    const canEdit = ['pending', 'rejected'].includes(item.approval_status);
    return `<article class="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
      <div class="min-w-0">
        <span class="inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${style}">${label}</span>
        <h3 class="mt-2 font-bold text-forest-900">${lecturerPortalEscape(item.title)}</h3>
        <p class="mt-1 text-xs capitalize text-gray-500">${lecturerPortalEscape(String(item.item_type).replace('_', ' '))}${item.course_code ? ` · ${lecturerPortalEscape(item.course_code)}` : ''}${item.level ? ` · Level ${lecturerPortalEscape(item.level)}` : ''}</p>
        <p class="mt-1 text-xs text-gray-400">Updated ${lecturerPortalEscape(new Date(item.updated_at).toLocaleString())}</p>
      </div>
      ${canEdit ? `<button type="button" class="shrink-0 text-xs font-bold text-forest-700 hover:underline" data-edit-lecturer-item="${item.id}">Edit and resubmit</button>` : ''}
    </article>`;
  }).join('');
  target.querySelectorAll('[data-edit-lecturer-item]').forEach(button => {
    button.addEventListener('click', () => editLecturerUpdate(button.dataset.editLecturerItem));
  });
}

function editLecturerUpdate(id) {
  const item = lecturerSubmissions.find(record => record.id === id);
  if (!item) return;
  const form = document.getElementById('lecturer-update-form');
  form.elements.item_type.value = item.item_type || 'course';
  form.elements.title.value = item.title || '';
  form.elements.description.value = item.description || '';
  form.elements.course_code.value = item.course_code || '';
  form.elements.level.value = item.level || '';
  form.elements.schedule_day.value = item.schedule_day || '';
  form.elements.location.value = item.location || '';
  form.elements.starts_at.value = item.starts_at || '';
  form.elements.ends_at.value = item.ends_at || '';
  form.elements.link_url.value = item.link_url || '';
  form.dataset.editingId = item.id;
  document.getElementById('lecturer-form-heading').textContent = 'Revise update';
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetLecturerUpdateForm() {
  const form = document.getElementById('lecturer-update-form');
  form.reset();
  delete form.dataset.editingId;
  document.getElementById('lecturer-form-heading').textContent = 'Submit an update';
}

async function saveLecturerUpdate(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!lecturerPortalUser || !lecturerPortalProfile) return;
  const record = {
    item_type: form.elements.item_type.value,
    title: form.elements.title.value.trim(),
    description: form.elements.description.value.trim() || null,
    course_code: form.elements.course_code.value.trim() || null,
    level: form.elements.level.value ? Number(form.elements.level.value) : null,
    schedule_day: form.elements.schedule_day.value || null,
    starts_at: form.elements.starts_at.value || null,
    ends_at: form.elements.ends_at.value || null,
    location: form.elements.location.value.trim() || null,
    link_url: form.elements.link_url.value.trim() || null,
    is_published: false,
    approval_status: 'pending'
  };
  if (record.link_url && !isLecturerHttpUrl(record.link_url)) {
    showLecturerPortalMessage('Resource URL must start with http:// or https://.', false);
    return;
  }
  if (record.item_type === 'resource' && !record.link_url) {
    showLecturerPortalMessage('Study resource updates need a resource URL.', false);
    return;
  }
  if (record.starts_at && record.ends_at && record.starts_at >= record.ends_at) {
    showLecturerPortalMessage('End time must be later than start time.', false);
    return;
  }
  if (['timetable', 'office_hours'].includes(record.item_type)
    && (!record.schedule_day || !record.starts_at || !record.ends_at)) {
    showLecturerPortalMessage('Timetable entries and office hours need a day, start time, and end time.', false);
    return;
  }

  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  const editingId = form.dataset.editingId;
  const result = editingId
    ? await sb.from('academic_items').update(record).eq('id', editingId)
    : await sb.from('academic_items').insert([record]);
  button.disabled = false;
  if (result.error) {
    showLecturerPortalMessage(`Update could not be submitted: ${result.error.message}`, false);
    return;
  }
  resetLecturerUpdateForm();
  showLecturerPortalMessage('Your update was sent for administrator review. It will appear in the Academic Hub after approval.', true);
  await loadLecturerSubmissions();
}

function showLecturerPortalMessage(message, success) {
  const target = document.getElementById('lecturer-portal-message');
  target.textContent = message;
  target.className = `rounded-xl p-4 text-sm ${success ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`;
  target.classList.remove('hidden');
}

function isLecturerHttpUrl(value) {
  try {
    return ['https:', 'http:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function lecturerPortalEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}
