let eventRegistrationUser = null;

document.addEventListener('DOMContentLoaded', async () => {
  const { data, error } = await sb.auth.getSession();
  if (!error) eventRegistrationUser = data.session?.user || null;
  renderEventAuth();
  if (error) showEventAuthMessage(`Could not check your sign-in status: ${error.message}`, false);
  sb.auth.onAuthStateChange((_event, session) => {
    eventRegistrationUser = session?.user || null;
    renderEventAuth();
    window.loadEvents?.();
  });

  document.getElementById('events-grid')?.addEventListener('click', handleEventRegistration);
});

function renderEventAuth() {
  const panel = document.getElementById('events-auth-state');
  if (!panel) return;
  if (!eventRegistrationUser) {
    panel.innerHTML = `
      <form id="events-login-form" class="space-y-3">
        <label for="events-email" class="block text-xs font-bold uppercase tracking-wider text-gray-500">Email address</label>
        <input id="events-email" name="email" type="email" autocomplete="email" required
          class="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="you@ucc.edu.gh">
        <button type="submit" class="w-full rounded-xl bg-forest-900 px-4 py-3 text-sm font-bold text-white">Email me a sign-in link</button>
        <p id="events-auth-message" class="hidden text-sm" role="status"></p>
      </form>`;
    panel.querySelector('#events-login-form').addEventListener('submit', requestEventSignIn);
    return;
  }
  panel.innerHTML = `
    <p class="text-sm text-gray-700">Signed in as <span class="font-semibold">${eventRegistrationEscape(eventRegistrationUser.email)}</span></p>
    <button id="events-sign-out" type="button" class="mt-2 text-sm font-bold text-forest-700 hover:text-gold-600">Sign out</button>
    <p id="events-auth-message" class="mt-2 hidden text-sm" role="status"></p>`;
  panel.querySelector('#events-sign-out').addEventListener('click', signOutEventUser);
}

async function requestEventSignIn(event) {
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
    showEventAuthMessage(`Could not send sign-in link: ${error.message}`, false);
    return;
  }
  showEventAuthMessage('Check your email and open the sign-in link to continue.', true);
}

async function signOutEventUser() {
  const { error } = await sb.auth.signOut();
  if (error) {
    showEventAuthMessage(`Could not sign out: ${error.message}`, false);
    return;
  }
  eventRegistrationUser = null;
  renderEventAuth();
  await window.loadEvents?.();
}

function showEventAuthMessage(message, success) {
  const element = document.getElementById('events-auth-message');
  if (!element) return;
  element.textContent = message;
  element.className = `text-sm ${success ? 'text-green-700' : 'text-red-600'}`;
}

async function loadEventRegistrationData(eventIds) {
  if (!eventIds.length) return { summaries: {}, own: {}, error: null };
  const { data: summaries, error: summaryError } = await sb.rpc(
    'get_event_registration_summary',
    { p_event_ids: eventIds }
  );
  if (summaryError) {
    return {
      summaries: {},
      own: {},
      error: `RSVP is temporarily unavailable. The site administrator must apply student-services-migration.sql.`
    };
  }

  const own = {};
  if (eventRegistrationUser) {
    const { data, error } = await sb
      .from('event_registrations')
      .select('event_id,status')
      .in('event_id', eventIds)
      .eq('user_id', eventRegistrationUser.id);
    if (error) {
      return { summaries: {}, own: {}, error: `Your RSVP status could not be loaded: ${error.message}` };
    }
    data.forEach(registration => { own[registration.event_id] = registration.status; });
  }
  return {
    summaries: Object.fromEntries((summaries || []).map(summary => [summary.event_id, summary])),
    own,
    error: null
  };
}

async function handleEventRegistration(event) {
  const button = event.target.closest('[data-event-registration]');
  if (!button) return;
  if (!eventRegistrationUser) {
    document.getElementById('events-member-access')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('events-email')?.focus({ preventScroll: true });
    return;
  }

  const eventId = button.dataset.eventRegistration;
  const { data: existing, error: lookupError } = await sb
    .from('event_registrations')
    .select('status')
    .eq('event_id', eventId)
    .eq('user_id', eventRegistrationUser.id)
    .maybeSingle();
  if (lookupError) {
    showEventAuthMessage(`Your RSVP could not be checked: ${lookupError.message}`, false);
    return;
  }

  button.disabled = true;
  const { data, error } = existing && existing.status !== 'cancelled'
    ? await sb.rpc('cancel_event_registration', { p_event_id: eventId })
    : await sb.rpc('register_for_event', { p_event_id: eventId });
  button.disabled = false;
  if (error) {
    showEventAuthMessage(`Registration could not be updated: ${error.message}`, false);
    return;
  }
  const status = data?.status;
  showEventAuthMessage(
    status === 'waitlisted' ? 'The event is full. You have been added to the waitlist.'
      : status === 'confirmed' ? 'Your place is confirmed.'
        : 'Your RSVP was cancelled. If you held a place, the next person on the waitlist was promoted.',
    true
  );
  await window.loadEvents?.();
}

function eventRegistrationEscape(value) {
  return String(value || '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

window.loadEventRegistrationData = loadEventRegistrationData;
