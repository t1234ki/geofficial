(() => {
  const storageKey = 'geosoc:birthday-special:last-shown';
  let shownDateInMemory = '';
  let birthdays = [];
  let currentIndex = 0;

  function localDateParts(date) {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Africa/Accra',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric'
    }).formatToParts(date);
    return {
      year: Number(parts.find(part => part.type === 'year').value),
      month: Number(parts.find(part => part.type === 'month').value),
      day: Number(parts.find(part => part.type === 'day').value)
    };
  }

  function getShownDate() {
    try {
      return localStorage.getItem(storageKey) || shownDateInMemory;
    } catch (error) {
      console.error('Could not read the birthday popup preference:', error);
      return shownDateInMemory;
    }
  }

  function markShown(dateKey) {
    shownDateInMemory = dateKey;
    try {
      localStorage.setItem(storageKey, dateKey);
    } catch (error) {
      console.error('Could not save the birthday popup preference:', error);
    }
  }

  function closePopup() {
    document.getElementById('birthday-special').classList.add('hidden');
  }

  function showBirthday(index) {
    currentIndex = index;
    const birthday = birthdays[currentIndex];
    const dialog = document.getElementById('birthday-special');
    const photo = document.getElementById('birthday-special-photo');
    document.getElementById('birthday-special-name').textContent = birthday.full_name;
    document.getElementById('birthday-special-count').textContent = `${currentIndex + 1} of ${birthdays.length}`;
    photo.src = birthday.image_url;
    photo.alt = `Photo of ${birthday.full_name}`;
    const nextButton = document.getElementById('birthday-special-next');
    nextButton.textContent = currentIndex + 1 < birthdays.length ? 'Next birthday' : 'Close';
    nextButton.onclick = () => {
      if (currentIndex + 1 < birthdays.length) showBirthday(currentIndex + 1);
      else closePopup();
    };
    dialog.classList.remove('hidden');
    document.getElementById('birthday-special-close').focus();
  }

  async function loadTodaysBirthdays() {
    if (typeof sb === 'undefined') return;

    const today = localDateParts(new Date());
    const dateKey = `${today.year}-${String(today.month).padStart(2, '0')}-${String(today.day).padStart(2, '0')}`;
    if (getShownDate() === dateKey) return;

    const { data, error } = await sb.from('birthdays')
      .select('full_name,image_url')
      .eq('is_active', true)
      .eq('birth_month', today.month)
      .eq('birth_day', today.day)
      .order('full_name');
    if (error) {
      console.error('Could not load today’s birthday announcements:', error.message);
      return;
    }

    birthdays = data || [];
    if (!birthdays.length || getShownDate() === dateKey) return;

    markShown(dateKey);
    showBirthday(0);
  }

  function initializeBirthdaySpecial() {
    if (document.getElementById('birthday-special')) return;
    const dialog = document.createElement('div');
    dialog.id = 'birthday-special';
    dialog.className = 'hidden fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-4';
    dialog.setAttribute('role', 'presentation');
    dialog.innerHTML = `
      <section role="dialog" aria-modal="true" aria-labelledby="birthday-special-title" class="relative w-full max-w-md overflow-hidden rounded-3xl bg-white text-center shadow-2xl">
        <button id="birthday-special-close" type="button" aria-label="Close birthday announcement" class="absolute right-3 top-3 z-10 rounded-full bg-white/90 p-2 text-2xl leading-none text-gray-600 shadow hover:bg-white">&times;</button>
        <div class="bg-forest-900 px-6 pb-5 pt-8 text-white">
          <p class="text-xs font-bold uppercase tracking-[.2em] text-gold-300">Today we celebrate</p>
          <h2 id="birthday-special-title" class="mt-2 text-2xl font-black">Happy Birthday!</h2>
        </div>
        <div class="p-6">
          <img id="birthday-special-photo" alt="" class="mx-auto h-44 w-44 rounded-full border-4 border-gold-300 object-cover shadow-lg">
          <h3 id="birthday-special-name" class="mt-5 text-2xl font-black text-forest-900"></h3>
          <p class="mt-2 text-sm text-gray-600">Wishing you a wonderful birthday from everyone at GEOSOC UCC!</p>
          <div class="mt-6 flex items-center justify-between gap-4">
            <span id="birthday-special-count" class="text-xs font-semibold text-gray-400"></span>
            <button id="birthday-special-next" type="button" class="rounded-xl bg-gold-500 px-5 py-3 text-sm font-bold text-white hover:bg-gold-400"></button>
          </div>
        </div>
      </section>`;
    dialog.addEventListener('click', event => {
      if (event.target === dialog || event.target.closest('#birthday-special-close')) closePopup();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !dialog.classList.contains('hidden')) closePopup();
    });
    document.body.appendChild(dialog);
    loadTodaysBirthdays();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeBirthdaySpecial, { once: true });
  } else {
    initializeBirthdaySpecial();
  }
})();
