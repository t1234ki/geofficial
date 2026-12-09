let portalUser = null;
let portalMember = null;

document.addEventListener('DOMContentLoaded', async () => {
  const { data, error } = await sb.auth.getSession();
  if (!error) portalUser = data.session?.user || null;
  await renderPortal();
  if (error) showPortalMessage(`Could not check your sign-in status: ${error.message}`, false);
  sb.auth.onAuthStateChange((_event, session) => {
    portalUser = session?.user || null;
    renderPortal();
  });
});

async function requestPortalSignIn(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const email = form.querySelector('[name="email"]').value.trim().toLowerCase();
  button.disabled = true;
  button.textContent = 'Sending sign-in link…';
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: getSupabaseAuthRedirectUrl(), shouldCreateUser: true }
  });
  button.disabled = false;
  button.textContent = 'Email me a sign-in link';
  if (error) {
    showPortalMessage(`Could not send sign-in link: ${error.message}`, false);
    return;
  }
  showPortalMessage('Check your email and open the sign-in link to continue.', true);
}

async function signOutPortal() {
  const { error } = await sb.auth.signOut();
  if (error) {
    showPortalMessage(`Could not sign out: ${error.message}`, false);
    return;
  }
  portalUser = null;
  portalMember = null;
  await renderPortal();
}

async function renderPortal() {
  const access = document.getElementById('portal-access');
  const content = document.getElementById('portal-content');
  if (!access || !content) return;
  if (!portalUser) {
    access.innerHTML = `
      <form id="portal-login-form" class="space-y-3">
        <label for="portal-email" class="block text-xs font-bold uppercase tracking-wider text-gray-500">Email registered with GEOSOC</label>
        <input id="portal-email" name="email" type="email" autocomplete="email" required
          class="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="you@ucc.edu.gh">
        <button type="submit" class="w-full rounded-xl bg-forest-900 px-4 py-3 text-sm font-bold text-white">Email me a sign-in link</button>
        <p id="portal-message" class="hidden text-sm" role="status"></p>
      </form>`;
    access.querySelector('#portal-login-form').addEventListener('submit', requestPortalSignIn);
    content.innerHTML = '<p class="rounded-xl bg-blue-50 p-5 text-sm text-blue-900">Sign in with the email address on your GEOSOC membership record to view your portal.</p>';
    return;
  }

  access.innerHTML = `
    <p class="text-sm text-gray-700">Signed in as <span class="font-semibold">${portalEscape(portalUser.email)}</span></p>
    <button id="portal-sign-out" type="button" class="mt-2 text-sm font-bold text-forest-700 hover:text-gold-600">Sign out</button>
    <p id="portal-message" class="mt-2 hidden text-sm" role="status"></p>`;
  access.querySelector('#portal-sign-out').addEventListener('click', signOutPortal);

  const { data: members, error } = await sb.from('members')
    .select('id,full_name,student_id,email,level,programme,status,phone')
    .ilike('email', portalUser.email || '');
  if (error) {
    content.innerHTML = `<p class="rounded-xl bg-red-50 p-5 text-sm text-red-700">Membership details could not be loaded: ${portalEscape(error.message)}. Apply student-services-migration.sql if this is a new installation.</p>`;
    return;
  }
  portalMember = members?.[0] || null;
  if (!portalMember) {
    content.innerHTML = `<p class="rounded-xl bg-amber-50 p-5 text-sm text-amber-900">No GEOSOC membership record matches this email. Use the email on your membership application, or <a class="font-bold underline" href="contact.html#join">apply for membership</a>.</p>`;
    return;
  }

  const statusStyles = {
    active: 'bg-green-50 text-green-800',
    pending: 'bg-amber-50 text-amber-800',
    inactive: 'bg-gray-100 text-gray-700'
  };
  content.innerHTML = `
    <section class="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm" aria-labelledby="membership-heading">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div><p class="text-xs font-bold uppercase tracking-widest text-gold-600">Membership profile</p>
          <h2 id="membership-heading" class="mt-1 text-2xl font-black text-forest-900">${portalEscape(portalMember.full_name)}</h2></div>
        <span class="rounded-full px-3 py-1 text-xs font-bold uppercase ${statusStyles[portalMember.status] || statusStyles.inactive}">${portalEscape(portalMember.status)}</span>
      </div>
      <dl class="mt-5 grid gap-4 text-sm sm:grid-cols-2">
        <div><dt class="text-xs font-bold uppercase text-gray-400">Student ID</dt><dd class="mt-1 text-gray-800">${portalEscape(portalMember.student_id)}</dd></div>
        <div><dt class="text-xs font-bold uppercase text-gray-400">Registered email</dt><dd class="mt-1 text-gray-800">${portalEscape(portalMember.email)}</dd></div>
        <div><dt class="text-xs font-bold uppercase text-gray-400">Programme</dt><dd class="mt-1 text-gray-800">${portalEscape(portalMember.programme || 'Not provided')}</dd></div>
        <div><dt class="text-xs font-bold uppercase text-gray-400">Level</dt><dd class="mt-1 text-gray-800">${portalEscape(portalMember.level || 'Not provided')}</dd></div>
      </dl>
      <form id="portal-contact-form" class="mt-6 border-t border-gray-100 pt-5">
        <label for="portal-phone" class="mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-500">Contact phone</label>
        <div class="flex flex-col gap-3 sm:flex-row">
          <input id="portal-phone" name="phone" type="tel" autocomplete="tel" maxlength="40"
            value="${portalEscape(portalMember.phone || '')}" class="form-input flex-1" placeholder="+233 …">
          <button type="submit" class="rounded-xl bg-forest-900 px-5 py-3 text-sm font-bold text-white">Save phone</button>
        </div>
        <p class="mt-2 text-xs text-gray-400">Your student ID, name, email, programme, level, and approval status can only be changed by an administrator.</p>
      </form>
    </section>
    <div class="mt-8 grid gap-8 lg:grid-cols-2">
      <section class="rounded-2xl border border-gray-100 bg-white p-6" aria-labelledby="portal-events-heading">
        <div class="mb-4 flex items-center justify-between gap-3">
          <h2 id="portal-events-heading" class="text-lg font-black text-forest-900">Upcoming events</h2>
          <a href="events.html" class="text-xs font-bold text-forest-700">RSVP →</a>
        </div>
        <div id="portal-events" class="space-y-3"><p class="text-sm text-gray-400">Loading events…</p></div>
      </section>
      <section class="rounded-2xl border border-gray-100 bg-white p-6" aria-labelledby="portal-announcements-heading">
        <h2 id="portal-announcements-heading" class="mb-4 text-lg font-black text-forest-900">Announcements</h2>
        <div id="portal-announcements" class="space-y-3"><p class="text-sm text-gray-400">Loading announcements…</p></div>
      </section>
    </div>`;
  content.querySelector('#portal-contact-form').addEventListener('submit', savePortalPhone);
  await Promise.all([loadPortalEvents(), loadPortalAnnouncements()]);
}

async function savePortalPhone(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const phone = form.elements.phone.value.trim();
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  const { error } = await sb.from('members').update({ phone })
    .eq('id', portalMember.id);
  button.disabled = false;
  if (error) {
    showPortalMessage(`Contact phone could not be saved: ${error.message}`, false);
    return;
  }
  portalMember.phone = phone;
  showPortalMessage('Contact phone saved.', true);
}

async function loadPortalEvents() {
  const target = document.getElementById('portal-events');
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await sb.from('events')
    .select('id,title,event_date,event_time,location')
    .gte('event_date', today)
    .order('event_date', { ascending: true })
    .limit(5);
  if (error) {
    target.innerHTML = `<p class="text-sm text-red-700">Events could not be loaded: ${portalEscape(error.message)}</p>`;
    return;
  }
  target.innerHTML = data?.length
    ? data.map(item => `<a href="events.html" class="block rounded-xl bg-gray-50 p-4 hover:bg-blue-50">
        <span class="block font-bold text-forest-900">${portalEscape(item.title)}</span>
        <span class="mt-1 block text-xs text-gray-500">${portalEscape(item.event_date)} · ${portalEscape(item.event_time ? item.event_time.slice(0, 5) : '09:00')} Ghana time${item.location ? ` · ${portalEscape(item.location)}` : ''}</span>
      </a>`).join('')
    : '<p class="text-sm text-gray-500">No upcoming events listed yet.</p>';
}

async function loadPortalAnnouncements() {
  const target = document.getElementById('portal-announcements');
  const { data, error } = await sb.from('announcements')
    .select('title,summary,published_at')
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .limit(5);
  if (error) {
    target.innerHTML = `<p class="text-sm text-red-700">Announcements could not be loaded: ${portalEscape(error.message)}</p>`;
    return;
  }
  target.innerHTML = data?.length
    ? data.map(item => `<a href="news.html" class="block rounded-xl bg-gray-50 p-4 hover:bg-blue-50">
        <span class="block font-bold text-forest-900">${portalEscape(item.title)}</span>
        <span class="mt-1 block text-sm text-gray-500">${portalEscape(item.summary || '')}</span>
      </a>`).join('')
    : '<p class="text-sm text-gray-500">No announcements at this time.</p>';
}

function showPortalMessage(message, success) {
  const element = document.getElementById('portal-message');
  if (!element) return;
  element.textContent = message;
  element.className = `mt-2 text-sm ${success ? 'text-green-700' : 'text-red-600'}`;
}

function portalEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}
