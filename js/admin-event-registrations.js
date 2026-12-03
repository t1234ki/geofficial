async function toggleEventRegistrations(eventId) {
  const panel = document.getElementById(`event-registrations-${eventId}`);
  if (!panel) return;
  const button = document.querySelector(`[data-event-registrations="${eventId}"]`);
  const opening = panel.hidden;
  panel.hidden = !opening;
  if (button) button.setAttribute('aria-expanded', String(opening));
  if (opening) await loadEventAdminRegistrations(eventId);
}

async function loadEventAdminRegistrations(eventId) {
  const panel = document.getElementById(`event-registrations-${eventId}`);
  if (!panel) return;
  panel.innerHTML = '<p class="p-4 text-sm text-gray-400">Loading registrations…</p>';
  const { data, error } = await sb.from('event_registrations')
    .select('id,email,status,attended_at,created_at')
    .eq('event_id', eventId)
    .order('created_at', { ascending: true });
  if (error) {
    panel.innerHTML = `<p class="p-4 text-sm text-red-700">Registrations could not be loaded: ${eventAdminEscape(error.message)}. Apply student-services-migration.sql.</p>`;
    return;
  }
  if (!data?.length) {
    panel.innerHTML = '<p class="p-4 text-sm text-gray-500">No registrations yet.</p>';
    return;
  }
  const canCheckIn = ['main_admin', 'content_admin'].includes(currentAdminRole);
  panel.innerHTML = `<div class="divide-y divide-gray-100">${data.map(registration => `
    <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div>
        <div class="text-sm font-semibold text-gray-800">${eventAdminEscape(registration.email)}</div>
        <div class="mt-1 text-xs text-gray-500">${eventAdminEscape(registration.status)}${registration.attended_at ? ' · checked in' : ''}</div>
      </div>
      ${canCheckIn && registration.status === 'confirmed'
        ? `<button type="button" onclick="setEventAttendance('${registration.id}',${!registration.attended_at},'${eventId}')"
            class="rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-forest-700">${registration.attended_at ? 'Undo check-in' : 'Check in'}</button>`
        : ''}
    </div>`).join('')}</div>`;
}

async function setEventAttendance(registrationId, attended, eventId) {
  const { error } = await sb.rpc('set_event_attendance', {
    p_registration_id: registrationId,
    p_attended: attended
  });
  if (error) {
    alert(`Attendance could not be updated: ${error.message}`);
    return;
  }
  await loadEventAdminRegistrations(eventId);
}

function eventAdminEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}
