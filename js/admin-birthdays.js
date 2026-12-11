const BIRTHDAY_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
let adminBirthdays = [];

document.getElementById('birthday-month').addEventListener('change', () => updateBirthdayDayOptions());

async function loadBirthdays() {
  const list = document.getElementById('birthdays-list');
  list.innerHTML = '<p class="p-6 text-sm text-gray-400">Loading birthdays…</p>';
  const { data, error } = await sb.from('birthdays')
    .select('id,full_name,birth_month,birth_day,image_url,image_path,is_active')
    .order('birth_month')
    .order('birth_day')
    .order('full_name');
  if (error) {
    list.innerHTML = `<p class="p-6 text-sm text-red-700">Birthdays could not be loaded: ${birthdayAdminEscape(error.message)}</p>`;
    return;
  }

  adminBirthdays = data || [];
  if (!adminBirthdays.length) {
    list.innerHTML = '<p class="p-6 text-sm text-gray-500">No birthdays added yet.</p>';
    return;
  }

  list.innerHTML = adminBirthdays.map(birthday => `
    <article class="flex flex-wrap items-center gap-4 p-4 sm:px-6">
      <img src="${birthdayAdminEscape(birthday.image_url)}" alt="" class="h-14 w-14 rounded-full object-cover">
      <div class="min-w-0 flex-1">
        <h2 class="truncate font-bold text-forest-900">${birthdayAdminEscape(birthday.full_name)}</h2>
        <p class="text-sm text-gray-500">${BIRTHDAY_MONTHS[birthday.birth_month - 1]} ${birthday.birth_day} · ${birthday.is_active ? 'Public' : 'Hidden'}</p>
      </div>
      <div class="flex gap-2">
        <button type="button" data-birthday-edit="${birthdayAdminEscape(birthday.id)}" class="rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-forest-800">Edit</button>
        <button type="button" data-birthday-delete="${birthdayAdminEscape(birthday.id)}" class="rounded-lg border border-red-100 px-3 py-2 text-xs font-bold text-red-600">Delete</button>
      </div>
    </article>`).join('');

  list.querySelectorAll('[data-birthday-edit]').forEach(button => {
    button.addEventListener('click', () => openBirthdayModal(button.dataset.birthdayEdit));
  });
  list.querySelectorAll('[data-birthday-delete]').forEach(button => {
    button.addEventListener('click', () => deleteBirthday(button.dataset.birthdayDelete));
  });
}

function openBirthdayModal(id = '') {
  const birthday = adminBirthdays.find(item => item.id === id);
  document.getElementById('birthday-modal-title').textContent = birthday ? 'Edit Birthday' : 'Add Birthday';
  document.getElementById('birthday-id').value = birthday?.id || '';
  document.getElementById('birthday-name').value = birthday?.full_name || '';
  document.getElementById('birthday-month').value = birthday?.birth_month || '';
  updateBirthdayDayOptions(birthday?.birth_day || '');
  document.getElementById('birthday-active').checked = birthday?.is_active ?? true;
  document.getElementById('birthday-photo').value = '';
  document.getElementById('birthday-photo').required = !birthday;
  document.getElementById('birthday-save-button').disabled = false;
  document.getElementById('birthday-form-message').classList.add('hidden');
  openModal('birthday-modal');
}

function updateBirthdayDayOptions(selectedDay = '') {
  const month = Number(document.getElementById('birthday-month').value);
  const maximumDays = month === 2 ? 29 : [4, 6, 9, 11].includes(month) ? 30 : 31;
  const daySelect = document.getElementById('birthday-day');
  const previousDay = selectedDay || daySelect.value;
  daySelect.innerHTML = '<option value="">Select day</option>';
  for (let day = 1; day <= maximumDays; day++) {
    daySelect.add(new Option(String(day), String(day)));
  }
  if (Number(previousDay) <= maximumDays) daySelect.value = previousDay;
}

async function saveBirthday() {
  const id = document.getElementById('birthday-id').value;
  const existing = adminBirthdays.find(item => item.id === id);
  const fullName = document.getElementById('birthday-name').value.trim();
  const month = Number(document.getElementById('birthday-month').value);
  const day = Number(document.getElementById('birthday-day').value);
  const photo = document.getElementById('birthday-photo').files[0];
  const message = document.getElementById('birthday-form-message');
  const saveButton = document.getElementById('birthday-save-button');

  if (!fullName || !month || !day) {
    showBirthdayFormMessage('Enter a name and select a valid birthday.', false);
    return;
  }
  if (!existing && !photo) {
    showBirthdayFormMessage('Choose a photo for this birthday.', false);
    return;
  }
  if (photo && !['image/jpeg', 'image/png', 'image/webp'].includes(photo.type)) {
    showBirthdayFormMessage('Photo must be a JPG, PNG, or WebP image.', false);
    return;
  }
  if (photo && photo.size > 5 * 1024 * 1024) {
    showBirthdayFormMessage('Photo must be 5 MB or smaller.', false);
    return;
  }

  saveButton.disabled = true;
  message.classList.add('hidden');
  let uploadedPath = '';
  let imageUrl = existing?.image_url || '';
  let imagePath = existing?.image_path || '';

  if (photo) {
    const safeName = photo.name.replace(/[^a-zA-Z0-9._-]/g, '-') || 'birthday-photo';
    uploadedPath = `${crypto.randomUUID()}-${safeName}`;
    const { error: uploadError } = await sb.storage.from('birthday-photos').upload(uploadedPath, photo, {
      cacheControl: '3600',
      contentType: photo.type,
      upsert: false
    });
    if (uploadError) {
      saveButton.disabled = false;
      showBirthdayFormMessage(`Photo upload failed: ${uploadError.message}`, false);
      return;
    }
    imagePath = uploadedPath;
    imageUrl = sb.storage.from('birthday-photos').getPublicUrl(imagePath).data.publicUrl;
  }

  const record = {
    full_name: fullName,
    birth_month: month,
    birth_day: day,
    image_url: imageUrl,
    image_path: imagePath,
    is_active: document.getElementById('birthday-active').checked
  };
  const result = existing
    ? await sb.from('birthdays').update(record).eq('id', existing.id)
    : await sb.from('birthdays').insert([record]);
  if (result.error) {
    if (uploadedPath) {
      const { error: cleanupError } = await sb.storage.from('birthday-photos').remove([uploadedPath]);
      if (cleanupError) console.error('Could not remove the unused birthday photo:', cleanupError.message);
    }
    saveButton.disabled = false;
    showBirthdayFormMessage(`Birthday could not be saved: ${result.error.message}`, false);
    return;
  }

  closeModal('birthday-modal');
  await loadBirthdays();
  if (existing && uploadedPath && existing.image_path) {
    const { error: cleanupError } = await sb.storage.from('birthday-photos').remove([existing.image_path]);
    if (cleanupError) alert(`Birthday saved, but the previous photo could not be removed: ${cleanupError.message}`);
  }
}

async function deleteBirthday(id) {
  const birthday = adminBirthdays.find(item => item.id === id);
  if (!birthday || !confirm(`Delete the birthday announcement for ${birthday.full_name}?`)) return;

  const { error } = await sb.from('birthdays').delete().eq('id', id);
  if (error) {
    alert(`Birthday could not be deleted: ${error.message}`);
    return;
  }
  if (birthday.image_path) {
    const { error: cleanupError } = await sb.storage.from('birthday-photos').remove([birthday.image_path]);
    if (cleanupError) alert(`Birthday was deleted, but its photo could not be removed: ${cleanupError.message}`);
  }
  await loadBirthdays();
}

function showBirthdayFormMessage(text, success) {
  const message = document.getElementById('birthday-form-message');
  message.textContent = text;
  message.className = `rounded-xl p-3 text-sm ${success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`;
}

function birthdayAdminEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}
