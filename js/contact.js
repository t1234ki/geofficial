// ─── contact.js — GEOSOC UCC ──────────────────────────────────────────────────
// Add these 3 lines before </body> in contact.html:
//   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
//   <script src="../js/supabase.js"></script>
//   <script src="../js/contact.js"></script>
// Then REMOVE the old inline submitContact() and submitJoin() functions.
// ─────────────────────────────────────────────────────────────────────────────

// ── Contact form ──────────────────────────────────────────────────────────────
async function submitContact(evt) {
  const btn = evt && evt.currentTarget ? evt.currentTarget : document.querySelector('[onclick*="submitContact"]');
  const fields = {
    first_name: document.getElementById('fname')?.value.trim(),
    last_name:  document.getElementById('lname')?.value.trim(),
    email:      document.getElementById('email')?.value.trim(),
    subject:    document.getElementById('subject')?.value.trim(),
    message:    document.getElementById('message')?.value.trim(),
  };

  if (Object.values(fields).some(v => !v)) {
    showAlert('contact-error', 'Please fill in all fields.'); return;
  }
  if (!validEmail(fields.email)) {
    showAlert('contact-error', 'Please enter a valid email address.'); return;
  }

  setLoading(btn, true);

  const { error } = await sb.from('messages').insert([fields]);

  setLoading(btn, false);

  if (error) {
    showAlert('contact-error', 'Something went wrong. Please try again.'); return;
  }

  document.getElementById('success-msg').style.display = 'block';
  document.getElementById('success-msg').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  Object.keys(fields).forEach(k => {
    const el = document.getElementById(k === 'first_name' ? 'fname' : k === 'last_name' ? 'lname' : k);
    if (el) el.value = '';
  });
}

// ── Membership / Join form ─────────────────────────────────────────────────────
async function submitJoin(evt) {
  const btn = evt && evt.currentTarget ? evt.currentTarget : document.querySelector('[onclick*="submitJoin"]');
  const fields = {
    full_name:  document.getElementById('join-name')?.value.trim(),
    student_id: document.getElementById('join-id')?.value.trim(),
    email:      document.getElementById('join-email')?.value.trim(),
    level:      parseInt(document.getElementById('join-level')?.value) || null,
    programme:  document.getElementById('join-programme')?.value.trim(),
  };

  if (!fields.full_name || !fields.student_id || !fields.email || !fields.level || !fields.programme) {
    showAlert('join-error', 'Please fill in all fields.'); return;
  }
  if (!validEmail(fields.email)) {
    showAlert('join-error', 'Please enter a valid email address.'); return;
  }

  setLoading(btn, true);

  const { error } = await sb.from('members').insert([fields]);

  setLoading(btn, false);

  if (error) {
    if (error.code === '23505') { // unique violation
      showAlert('join-error', 'This student ID or email is already registered.'); return;
    }
    showAlert('join-error', 'Something went wrong. Please try again.'); return;
  }

  const successEl = document.getElementById('join-success');
  if (successEl) {
    successEl.classList.remove('hidden');
    successEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  ['join-name','join-id','join-email','join-level','join-programme'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function showAlert(id, msg) {
  const el = document.getElementById(id);
  if (!el) { alert(msg); return; }
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 5000);
}

function setLoading(btn, loading) {
  if (!btn) return;
  btn.disabled = loading;
  btn.textContent = loading ? 'Sending…' : btn.dataset.originalText || 'Send';
  if (!btn.dataset.originalText) btn.dataset.originalText = btn.textContent;
}
