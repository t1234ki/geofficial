let electionAuthUser = null;
let selectedElectionId = null;
let adminElectionRecords = [];
let adminElectionPositions = [];
let adminElectionCandidates = [];

document.addEventListener('DOMContentLoaded', async () => {
  if (document.getElementById('elections-list')) {
    const { data, error } = await sb.auth.getSession();
    if (error) {
      showSignInMessage(`Could not check your sign-in status: ${error.message}`, false);
    } else {
      electionAuthUser = data.session?.user || null;
      renderElectionSession();
    }

    await loadPublicElections();
    sb.auth.onAuthStateChange((_event, session) => {
      electionAuthUser = session?.user || null;
      renderElectionSession();
      loadPublicElections();
    });
  }
});

function showSignInMessage(message, success) {
  const element = document.getElementById('election-signin-message');
  if (!element) return;
  element.textContent = message;
  element.className = `mt-2 text-sm ${success ? 'text-green-700' : 'text-red-600'}`;
  element.classList.remove('hidden');
}

function renderElectionSession() {
  const container = document.getElementById('election-session');
  if (!container) return;
  if (!electionAuthUser) {
    container.innerHTML = `
      <form id="election-login-form" onsubmit="requestElectionSignIn(event)" class="space-y-3">
        <label for="election-email" class="block text-xs font-bold text-gray-500 uppercase tracking-wider">Registered email</label>
        <input id="election-email" type="email" autocomplete="email" required class="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="you@ucc.edu.gh">
        <button type="submit" class="w-full bg-forest-900 hover:bg-forest-800 text-white font-bold text-sm py-3 rounded-xl">Email me a sign-in link</button>
        <p id="election-signin-message" class="hidden text-sm" role="status"></p>
      </form>`;
    return;
  }

  container.innerHTML = `
    <p class="text-sm text-gray-700">Signed in as <span class="font-semibold">${escapeElectionHtml(electionAuthUser.email)}</span></p>
    <button type="button" onclick="signOutElection()" class="mt-3 text-sm font-bold text-forest-700 hover:text-gold-600">Sign out</button>`;
}

async function requestElectionSignIn(event) {
  event.preventDefault();
  const email = document.getElementById('election-email').value.trim().toLowerCase();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Sending sign-in link…';
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: getSupabaseAuthRedirectUrl(), shouldCreateUser: true }
  });
  button.disabled = false;
  button.textContent = 'Email me a sign-in link';
  if (error) {
    showSignInMessage(`Could not send sign-in link: ${error.message}`, false);
    return;
  }
  showSignInMessage('Check your email and open the sign-in link on this device to continue.', true);
}

async function signOutElection() {
  const { error } = await sb.auth.signOut();
  if (error) {
    console.error('Election voter sign-out failed:', error.message);
    return;
  }
  electionAuthUser = null;
  renderElectionSession();
  await loadPublicElections();
}

async function loadPublicElections() {
  const list = document.getElementById('elections-list');
  if (!list) return;
  const { data: elections, error } = await sb
    .from('elections')
    .select('*')
    .in('status', ['published', 'closed'])
    .order('starts_at', { ascending: false });

  if (error) {
    list.innerHTML = '<p class="rounded-xl border border-red-100 bg-red-50 p-5 text-sm text-red-700">Election information could not be loaded. The administrator must apply elections-migration.sql in Supabase.</p>';
    console.error('Could not load elections:', error.message);
    return;
  }
  if (!elections.length) {
    list.innerHTML = '<p class="rounded-2xl bg-white border border-gray-100 p-8 text-center text-gray-500 text-sm">There are no published elections at this time.</p>';
    return;
  }

  const electionIds = elections.map(election => election.id);
  const [positionsResult, candidatesResult] = await Promise.all([
    sb.from('election_positions').select('*').in('election_id', electionIds).eq('is_active', true).order('order_index'),
    sb.from('election_candidates').select('*').in('election_id', electionIds).eq('is_active', true).order('order_index')
  ]);
  if (positionsResult.error || candidatesResult.error) {
    const error = positionsResult.error || candidatesResult.error;
    list.innerHTML = `<p class="rounded-xl border border-red-100 bg-red-50 p-5 text-sm text-red-700">Election details could not be loaded: ${escapeElectionHtml(error.message)}</p>`;
    console.error('Could not load election candidates or positions:', error.message);
    return;
  }

  const candidatesByPosition = new Map();
  for (const candidate of candidatesResult.data) {
    if (!candidatesByPosition.has(candidate.position_id)) candidatesByPosition.set(candidate.position_id, []);
    candidatesByPosition.get(candidate.position_id).push(candidate);
  }

  const cards = await Promise.all(elections.map(async election => {
    const positions = positionsResult.data.filter(position => position.election_id === election.id);
    const isOpen = election.status === 'published'
      && Date.now() >= Date.parse(election.starts_at)
      && Date.now() < Date.parse(election.ends_at);
    let voterStatus = null;
    if (isOpen && electionAuthUser) {
      const { data, error } = await sb.rpc('get_election_voter_status', { p_election_id: election.id });
      if (error) {
        console.error('Could not verify election voter access:', error.message);
        voterStatus = { error: error.message };
      } else {
        voterStatus = data;
      }
    }

    let results = null;
    if (election.status === 'closed' && election.results_published) {
      const { data, error } = await sb.rpc('get_published_election_results', { p_election_id: election.id });
      if (error) {
        console.error('Could not load published election results:', error.message);
        results = { error: error.message };
      } else {
        results = data || [];
      }
    }

    return renderElectionCard(election, positions, candidatesByPosition, isOpen, voterStatus, results);
  }));
  list.innerHTML = cards.join('');

  list.querySelectorAll('form[data-election-ballot]').forEach(form => {
    form.addEventListener('submit', event => submitElectionBallot(event, form.dataset.electionBallot));
  });
}

function renderElectionCard(election, positions, candidatesByPosition, isOpen, voterStatus, results) {
  const now = Date.now();
  const startsAt = Date.parse(election.starts_at);
  const endsAt = Date.parse(election.ends_at);
  const isClosed = election.status === 'closed' || now >= endsAt;
  const status = isOpen ? 'Voting is open'
    : isClosed ? (election.results_published ? 'Results published' : 'Voting closed')
      : `Opens ${formatElectionDate(election.starts_at)}`;
  const positionMarkup = positions.map(position => {
    const candidates = candidatesByPosition.get(position.id) || [];
    return `
      <fieldset data-ballot-position class="mb-6">
        <legend class="text-lg font-extrabold text-forest-900 mb-3">${escapeElectionHtml(position.title)}</legend>
        ${candidates.length ? candidates.map(candidate => `
          <label class="candidate-choice flex items-start gap-4 border border-gray-200 rounded-xl p-4 mb-3 cursor-pointer transition-colors">
            <input type="radio" name="position-${escapeElectionHtml(position.id)}" value="${escapeElectionHtml(candidate.id)}" required class="mt-1 accent-blue-700">
            ${candidate.photo_url ? `<img src="${escapeElectionHtml(candidate.photo_url)}" alt="" class="w-14 h-14 rounded-full object-cover shrink-0">` : ''}
            <span class="min-w-0">
              <span class="block font-bold text-gray-900">${escapeElectionHtml(candidate.full_name)}</span>
              ${candidate.manifesto ? `<span class="block text-sm leading-relaxed text-gray-500 mt-1 whitespace-pre-line">${escapeElectionHtml(candidate.manifesto)}</span>` : ''}
            </span>
          </label>`).join('') : '<p class="text-sm text-gray-400">Candidates will be announced soon.</p>'}
      </fieldset>`;
  }).join('');

  let ballotMarkup = '';
  if (isOpen) {
    if (!electionAuthUser) {
      ballotMarkup = '<p class="rounded-xl bg-blue-50 text-blue-900 p-4 text-sm">Sign in above with your registered email to check eligibility and vote.</p>';
    } else if (voterStatus?.error) {
      ballotMarkup = '<p class="rounded-xl bg-red-50 text-red-700 p-4 text-sm">Voting eligibility could not be checked. Please retry later.</p>';
    } else if (!voterStatus?.eligible) {
      ballotMarkup = '<p class="rounded-xl bg-amber-50 text-amber-900 p-4 text-sm">This account is not linked to an approved active member record.</p>';
    } else if (voterStatus.has_voted) {
      ballotMarkup = '<p class="rounded-xl bg-green-50 text-green-800 p-4 text-sm">Your ballot has been recorded. You cannot vote again in this election.</p>';
    } else if (!positions.length || positions.some(position => !(candidatesByPosition.get(position.id) || []).length)) {
      ballotMarkup = '<p class="rounded-xl bg-amber-50 text-amber-900 p-4 text-sm">Voting is temporarily unavailable while election officials finalize the ballot.</p>';
    } else {
      ballotMarkup = `
        <form data-election-ballot="${escapeElectionHtml(election.id)}" class="mt-5">
          ${positionMarkup}
          <p id="election-vote-msg-${escapeElectionHtml(election.id)}" class="hidden mb-3 text-sm" role="status"></p>
          <button type="submit" class="bg-forest-900 hover:bg-forest-800 text-white font-bold text-sm px-6 py-3 rounded-xl">Submit my ballot</button>
        </form>`;
    }
  } else if (isClosed) {
    ballotMarkup = election.results_published
      ? results?.error
        ? '<p class="rounded-xl bg-red-50 text-red-700 p-4 text-sm">Published results could not be loaded. Please try again later.</p>'
        : renderElectionResults(positions, results || [])
      : '<p class="rounded-xl bg-gray-50 text-gray-600 p-4 text-sm">Voting is closed. Results will be published by election officials.</p>';
  } else {
    ballotMarkup = `<p class="rounded-xl bg-gray-50 text-gray-600 p-4 text-sm">Voting opens ${formatElectionDate(election.starts_at)} and closes ${formatElectionDate(election.ends_at)}.</p>`;
  }

  return `
    <article class="bg-white rounded-2xl border border-gray-100 overflow-hidden">
      <div class="p-6 md:p-8 border-b border-gray-100">
        <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <h3 class="text-xl md:text-2xl font-black text-forest-900">${escapeElectionHtml(election.title)}</h3>
            ${election.description ? `<p class="mt-3 text-sm leading-relaxed text-gray-600 whitespace-pre-line">${escapeElectionHtml(election.description)}</p>` : ''}
          </div>
          <span class="inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-bold ${isOpen ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}">${status}</span>
        </div>
        <p class="mt-4 text-xs text-gray-400">Voting period: ${formatElectionDate(election.starts_at)} – ${formatElectionDate(election.ends_at)}</p>
      </div>
      <div class="p-6 md:p-8">${ballotMarkup}</div>
    </article>`;
}

function renderElectionResults(positions, results) {
  if (!results.length) return '<p class="rounded-xl bg-gray-50 text-gray-600 p-4 text-sm">No results are available for this election.</p>';
  const resultByPosition = new Map();
  for (const result of results) {
    if (!resultByPosition.has(result.position_id)) resultByPosition.set(result.position_id, []);
    resultByPosition.get(result.position_id).push(result);
  }
  return `<div class="space-y-6"><h4 class="text-lg font-black text-forest-900">Official results</h4>${positions.map(position => `
    <section>
      <h5 class="font-extrabold text-gray-800 mb-2">${escapeElectionHtml(position.title)}</h5>
      <ol class="space-y-2">${(resultByPosition.get(position.id) || []).map(result => `
        <li class="flex justify-between gap-4 rounded-lg bg-gray-50 px-4 py-3 text-sm">
          <span class="font-semibold">${escapeElectionHtml(result.candidate_name)}</span>
          <span class="text-gray-500">${Number(result.vote_count)} ${Number(result.vote_count) === 1 ? 'vote' : 'votes'}</span>
        </li>`).join('')}</ol>
    </section>`).join('')}</div>`;
}

function formatElectionDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'date to be announced'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

async function submitElectionBallot(event, electionId) {
  event.preventDefault();
  const form = event.currentTarget;
  const message = document.getElementById(`election-vote-msg-${electionId}`);
  const selections = Array.from(form.querySelectorAll('input[type="radio"]:checked')).map(input => ({
    position_id: input.name.slice('position-'.length),
    candidate_id: input.value
  }));
  const expectedPositions = form.querySelectorAll('[data-ballot-position]').length;
  if (selections.length !== expectedPositions) {
    message.textContent = 'Select one candidate for every position before submitting.';
    message.className = 'mb-3 text-sm text-red-600';
    return;
  }

  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Submitting ballot…';
  const { error } = await sb.rpc('submit_election_ballot', {
    p_election_id: electionId,
    p_selections: selections
  });
  if (error) {
    const text = error.code === '23505'
      ? 'A ballot has already been submitted for this election.'
      : `Your ballot could not be submitted: ${error.message}`;
    message.textContent = text;
    message.className = 'mb-3 text-sm text-red-600';
    button.disabled = false;
    button.textContent = 'Submit my ballot';
    return;
  }

  message.textContent = 'Your ballot was recorded successfully.';
  message.className = 'mb-3 text-sm text-green-700';
  await loadPublicElections();
}

async function loadElectionsAdmin() {
  const list = document.getElementById('elections-admin-list');
  if (!list) return;
  const { data, error } = await sb.from('elections').select('*').order('created_at', { ascending: false });
  if (error) {
    list.innerHTML = `<p class="p-5 text-sm text-red-600">Could not load elections: ${escapeElectionHtml(error.message)}. Apply elections-migration.sql in Supabase.</p>`;
    return;
  }
  adminElectionRecords = data || [];
  list.innerHTML = adminElectionRecords.length ? adminElectionRecords.map(election => `
    <article class="border-b border-gray-100 p-5 last:border-0">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 class="font-bold text-gray-900">${escapeElectionHtml(election.title)}</h3>
          <p class="mt-1 text-xs text-gray-500">${escapeElectionHtml(election.status)} · ${formatElectionDate(election.starts_at)}</p>
        </div>
        <button type="button" onclick="editElection('${escapeElectionHtml(election.id)}')" class="rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-forest-700">Edit / manage ballot</button>
      </div>
    </article>`).join('')
    : '<p class="p-8 text-center text-sm text-gray-400">No elections yet. Create a draft election to start setting up positions and candidates.</p>';

  if (selectedElectionId && adminElectionRecords.some(election => election.id === selectedElectionId)) {
    await loadElectionAdminDetails();
  } else if (!adminElectionRecords.length) {
    selectedElectionId = null;
    document.getElementById('election-admin-detail').classList.add('hidden');
  }
}

function clearElectionEditor() {
  document.getElementById('election-form').reset();
  document.getElementById('election-id').value = '';
  document.getElementById('election-status').value = 'draft';
  document.getElementById('election-results-published').checked = false;
  document.getElementById('election-results-published').disabled = true;
  ['election-title', 'election-description', 'election-starts-at', 'election-ends-at', 'election-status'].forEach(id => {
    document.getElementById(id).disabled = false;
  });
}

function newElection() {
  selectedElectionId = null;
  clearElectionEditor();
  document.getElementById('election-admin-detail').classList.add('hidden');
  showElectionAdminMessage('', true);
}

function editElection(id) {
  const election = adminElectionRecords.find(record => record.id === id);
  if (!election) return;
  selectedElectionId = id;
  document.getElementById('election-form').reset();
  document.getElementById('election-id').value = election.id;
  document.getElementById('election-title').value = election.title;
  document.getElementById('election-description').value = election.description || '';
  document.getElementById('election-starts-at').value = toLocalDateTime(election.starts_at);
  document.getElementById('election-ends-at').value = toLocalDateTime(election.ends_at);
  document.getElementById('election-status').value = election.status;
  document.getElementById('election-results-published').checked = election.results_published;
  document.getElementById('election-results-published').disabled = election.status !== 'closed' || election.results_published;
  const detailsLocked = election.status !== 'draft';
  ['election-title', 'election-description', 'election-starts-at', 'election-ends-at'].forEach(id => {
    document.getElementById(id).disabled = detailsLocked;
  });
  document.getElementById('election-status').disabled = election.status === 'closed';
  document.getElementById('election-position-form').reset();
  document.getElementById('election-position-id').value = '';
  document.getElementById('election-candidate-form').reset();
  document.getElementById('election-candidate-id').value = '';
  document.getElementById('election-admin-detail').classList.remove('hidden');
  showElectionAdminMessage('', true);
  loadElectionAdminDetails();
}

function toLocalDateTime(value) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function syncElectionResultsField() {
  const election = adminElectionRecords.find(record => record.id === selectedElectionId);
  const checkbox = document.getElementById('election-results-published');
  checkbox.disabled = document.getElementById('election-status').value !== 'closed' || !!election?.results_published;
}

async function saveElection(event) {
  event.preventDefault();
  const id = document.getElementById('election-id').value;
  const startsAt = new Date(document.getElementById('election-starts-at').value);
  const endsAt = new Date(document.getElementById('election-ends-at').value);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
    showElectionAdminMessage('Choose a valid voting start and end time; the end must be later than the start.', false);
    return;
  }

  const original = adminElectionRecords.find(election => election.id === id);
  const detailsLocked = !!original && original.status !== 'draft';
  const record = {
    title: document.getElementById('election-title').value.trim(),
    description: document.getElementById('election-description').value.trim() || null,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    status: document.getElementById('election-status').value,
    results_published: document.getElementById('election-results-published').checked
  };
  if (detailsLocked) {
    record.title = original.title;
    record.description = original.description;
    record.starts_at = original.starts_at;
    record.ends_at = original.ends_at;
  }
  const result = id
    ? await sb.from('elections').update(record).eq('id', id)
    : await sb.from('elections').insert([record]).select('id').single();
  if (result.error) {
    showElectionAdminMessage(`Election could not be saved: ${result.error.message}`, false);
    return;
  }

  if (!id) selectedElectionId = result.data.id;
  showElectionAdminMessage('Election saved.', true);
  await loadElectionsAdmin();
  if (selectedElectionId) editElection(selectedElectionId);
}

async function loadElectionAdminDetails() {
  const election = adminElectionRecords.find(record => record.id === selectedElectionId);
  if (!election) return;
  document.getElementById('election-admin-detail').classList.remove('hidden');
  document.getElementById('election-admin-detail-title').textContent = `Ballot setup: ${election.title}`;
  const [positionsResult, candidatesResult] = await Promise.all([
    sb.from('election_positions').select('*').eq('election_id', election.id).order('order_index'),
    sb.from('election_candidates').select('*').eq('election_id', election.id).order('order_index')
  ]);
  if (positionsResult.error || candidatesResult.error) {
    const error = positionsResult.error || candidatesResult.error;
    showElectionAdminMessage(`Ballot setup could not be loaded: ${error.message}`, false);
    return;
  }
  adminElectionPositions = positionsResult.data || [];
  adminElectionCandidates = candidatesResult.data || [];
  const editable = election.status === 'draft';
  document.getElementById('election-ballot-editors').classList.toggle('hidden', !editable);
  document.getElementById('election-positions-list').innerHTML = adminElectionPositions.length
    ? adminElectionPositions.map(position => `
      <div class="flex items-center justify-between gap-3 border-b border-gray-100 py-3">
        <span class="text-sm font-semibold">${escapeElectionHtml(position.title)}</span>
        ${editable ? `<div class="flex gap-3"><button type="button" onclick="editElectionPosition('${escapeElectionHtml(position.id)}')" class="text-xs font-bold text-forest-700">Edit</button><button type="button" onclick="deleteElectionPosition('${escapeElectionHtml(position.id)}')" class="text-xs font-bold text-red-600">Delete</button></div>` : ''}
      </div>`).join('')
    : '<p class="py-3 text-sm text-gray-400">Add at least one position to this draft ballot.</p>';

  const positionSelect = document.getElementById('candidate-position');
  positionSelect.innerHTML = adminElectionPositions.map(position =>
    `<option value="${escapeElectionHtml(position.id)}">${escapeElectionHtml(position.title)}</option>`
  ).join('');
  positionSelect.disabled = !editable || !adminElectionPositions.length;
  document.getElementById('candidate-save-button').disabled = !editable || !adminElectionPositions.length;
  document.getElementById('election-candidates-list').innerHTML = adminElectionCandidates.length
    ? adminElectionCandidates.map(candidate => {
      const position = adminElectionPositions.find(item => item.id === candidate.position_id);
      return `
        <article class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-gray-100 py-4">
          <div>
            <p class="font-bold text-gray-900">${escapeElectionHtml(candidate.full_name)}</p>
            <p class="text-xs font-semibold text-forest-700 mt-1">${escapeElectionHtml(position?.title || 'Position')}</p>
            ${candidate.manifesto ? `<p class="text-sm text-gray-500 mt-2 whitespace-pre-line">${escapeElectionHtml(candidate.manifesto)}</p>` : ''}
          </div>
          ${editable ? `<div class="flex gap-3"><button type="button" onclick="editElectionCandidate('${escapeElectionHtml(candidate.id)}')" class="text-xs font-bold text-forest-700">Edit</button><button type="button" onclick="deleteElectionCandidate('${escapeElectionHtml(candidate.id)}')" class="text-xs font-bold text-red-600">Delete</button></div>` : ''}
        </article>`;
    }).join('')
    : '<p class="py-3 text-sm text-gray-400">No candidates have been added to this ballot.</p>';
}

async function saveElectionPosition(event) {
  event.preventDefault();
  if (!selectedElectionId) return;
  const id = document.getElementById('election-position-id').value;
  const title = document.getElementById('election-position-title').value.trim();
  if (!title) return;
  const result = id
    ? await sb.from('election_positions').update({ title }).eq('id', id)
    : await sb.from('election_positions').insert([{
      election_id: selectedElectionId,
      title,
      order_index: adminElectionPositions.length
    }]);
  if (result.error) {
    showElectionAdminMessage(`Position could not be saved: ${result.error.message}`, false);
    return;
  }
  document.getElementById('election-position-form').reset();
  document.getElementById('election-position-id').value = '';
  await loadElectionAdminDetails();
}

function editElectionPosition(id) {
  const position = adminElectionPositions.find(record => record.id === id);
  if (!position) return;
  document.getElementById('election-position-id').value = position.id;
  document.getElementById('election-position-title').value = position.title;
}

async function deleteElectionPosition(id) {
  if (!confirm('Delete this position and its candidates from the draft ballot?')) return;
  const { error } = await sb.from('election_positions').delete().eq('id', id);
  if (error) {
    showElectionAdminMessage(`Position could not be deleted: ${error.message}`, false);
    return;
  }
  await loadElectionAdminDetails();
}

async function saveElectionCandidate(event) {
  event.preventDefault();
  if (!selectedElectionId) return;
  const id = document.getElementById('election-candidate-id').value;
  const full_name = document.getElementById('candidate-name').value.trim();
  const position_id = document.getElementById('candidate-position').value;
  const manifesto = document.getElementById('candidate-manifesto').value.trim() || null;
  const photo_url = document.getElementById('candidate-photo-url').value.trim() || null;
  if (!full_name || !position_id) return;
  const record = { full_name, position_id, manifesto, photo_url };
  const result = id
    ? await sb.from('election_candidates').update(record).eq('id', id)
    : await sb.from('election_candidates').insert([{
      ...record,
      election_id: selectedElectionId,
      order_index: adminElectionCandidates.length
    }]);
  if (result.error) {
    showElectionAdminMessage(`Candidate could not be saved: ${result.error.message}`, false);
    return;
  }
  document.getElementById('election-candidate-form').reset();
  document.getElementById('election-candidate-id').value = '';
  await loadElectionAdminDetails();
}

function editElectionCandidate(id) {
  const candidate = adminElectionCandidates.find(record => record.id === id);
  if (!candidate) return;
  document.getElementById('election-candidate-id').value = candidate.id;
  document.getElementById('candidate-name').value = candidate.full_name;
  document.getElementById('candidate-position').value = candidate.position_id;
  document.getElementById('candidate-manifesto').value = candidate.manifesto || '';
  document.getElementById('candidate-photo-url').value = candidate.photo_url || '';
}

async function deleteElectionCandidate(id) {
  if (!confirm('Remove this candidate from the draft ballot?')) return;
  const { error } = await sb.from('election_candidates').delete().eq('id', id);
  if (error) {
    showElectionAdminMessage(`Candidate could not be deleted: ${error.message}`, false);
    return;
  }
  await loadElectionAdminDetails();
}

function showElectionAdminMessage(message, success) {
  const element = document.getElementById('election-admin-message');
  if (!element) return;
  element.textContent = message;
  element.className = `mb-5 rounded-xl p-3 text-sm ${success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`;
  element.classList.toggle('hidden', !message);
}

function escapeElectionHtml(value) {
  return String(value || '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}
