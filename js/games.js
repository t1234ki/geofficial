const scrambleWords = [
  { word: 'watershed', clue: 'An area of land that drains water into a common river or outlet.' },
  { word: 'erosion', clue: 'The wearing away and movement of soil or rock.' },
  { word: 'latitude', clue: 'A position measured north or south of the Equator.' },
  { word: 'savanna', clue: 'A tropical grassland with scattered trees.' },
  { word: 'delta', clue: 'A landform created where a river deposits sediment at its mouth.' },
  { word: 'glacier', clue: 'A large, slowly moving body of ice on land.' },
  { word: 'monsoon', clue: 'A seasonal wind pattern often associated with heavy rain.' },
  { word: 'contour', clue: 'A line on a map joining places of equal elevation.' },
  { word: 'estuary', clue: 'A coastal area where river freshwater mixes with seawater.' },
  { word: 'plateau', clue: 'An elevated area of relatively level land.' },
  { word: 'isotherm', clue: 'A map line connecting places with the same temperature.' },
  { word: 'equator', clue: 'The imaginary line at zero degrees latitude.' },
  { word: 'aquifer', clue: 'Permeable rock or sediment that stores groundwater.' }
];

let scrambleDeck = [];
let scrambleIndex = 0;
let scrambleScore = 0;
let scrambleAnswered = false;
let gameUser = null;
let activeQuiz = null;
let activeQuestions = [];

document.addEventListener('DOMContentLoaded', async () => {
  setupScramble();
  document.getElementById('scramble-form').addEventListener('submit', checkScrambleAnswer);
  document.getElementById('scramble-next').addEventListener('click', showNextScramble);
  document.getElementById('game-login-form').addEventListener('submit', requestGameSignIn);

  const { data, error } = await sb.auth.getSession();
  if (error) {
    showGameAccountMessage(`Could not check sign-in status: ${error.message}`, false);
  } else {
    gameUser = data.session?.user || null;
  }
  renderGameAccount();
  await loadCourseQuizzes();

  sb.auth.onAuthStateChange((_event, session) => {
    gameUser = session?.user || null;
    renderGameAccount();
  });
});

function setupScramble() {
  scrambleDeck = [...scrambleWords].sort(() => Math.random() - 0.5).slice(0, 10);
  scrambleIndex = 0;
  scrambleScore = 0;
  renderScramble();
}

function renderScramble() {
  const letters = document.getElementById('scramble-letters');
  const clue = document.getElementById('scramble-clue');
  const answer = document.getElementById('scramble-answer');
  const checkButton = document.getElementById('scramble-check');
  const nextButton = document.getElementById('scramble-next');
  const message = document.getElementById('scramble-message');
  const progress = document.getElementById('scramble-progress');

  message.textContent = '';
  answer.value = '';
  answer.disabled = false;
  checkButton.disabled = false;
  checkButton.classList.remove('hidden');
  nextButton.classList.add('hidden');
  scrambleAnswered = false;

  if (scrambleIndex >= scrambleDeck.length) {
    progress.textContent = 'Round complete';
    letters.textContent = `${scrambleScore} / ${scrambleDeck.length}`;
    clue.textContent = 'Your final score';
    answer.classList.add('hidden');
    checkButton.classList.add('hidden');
    nextButton.textContent = 'Play again';
    nextButton.classList.remove('hidden');
    message.textContent = 'Nice work! Start another round whenever you are ready.';
    return;
  }

  answer.classList.remove('hidden');
  progress.textContent = `Round ${scrambleIndex + 1} of ${scrambleDeck.length}`;
  const current = scrambleDeck[scrambleIndex];
  letters.textContent = shuffleWord(current.word).toUpperCase();
  clue.textContent = current.clue;
  nextButton.textContent = 'Next term';
}

function shuffleWord(word) {
  const letters = word.split('');
  for (let index = letters.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [letters[index], letters[swapIndex]] = [letters[swapIndex], letters[index]];
  }
  const result = letters.join('');
  return result === word ? shuffleWord(word) : result;
}

function normalizeWord(value) {
  return value.toLocaleLowerCase().replace(/[^a-z]/g, '');
}

function checkScrambleAnswer(event) {
  event.preventDefault();
  if (scrambleAnswered || scrambleIndex >= scrambleDeck.length) return;
  const answer = document.getElementById('scramble-answer');
  const correctWord = scrambleDeck[scrambleIndex].word;
  const message = document.getElementById('scramble-message');
  scrambleAnswered = true;
  answer.disabled = true;
  document.getElementById('scramble-check').classList.add('hidden');
  document.getElementById('scramble-next').classList.remove('hidden');
  if (normalizeWord(answer.value) === correctWord) {
    scrambleScore++;
    message.textContent = 'Correct! You got it.';
    message.className = 'mt-3 min-h-6 text-sm font-semibold text-green-700';
    return;
  }
  message.textContent = `Not quite. The answer was ${correctWord}.`;
  message.className = 'mt-3 min-h-6 text-sm font-semibold text-red-700';
}

function showNextScramble() {
  if (scrambleIndex >= scrambleDeck.length) {
    setupScramble();
    return;
  }
  scrambleIndex++;
  renderScramble();
}

async function requestGameSignIn(event) {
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
    showGameAccountMessage(`Could not send sign-in link: ${error.message}`, false);
    return;
  }
  showGameAccountMessage('Check your email and open the sign-in link to continue.', true);
}

function renderGameAccount() {
  const account = document.getElementById('game-account');
  if (gameUser) {
    account.innerHTML = `
      <div class="flex flex-wrap items-center gap-3">
        <p class="text-sm text-gray-600">Signed in as <span class="font-semibold">${gamesEscape(gameUser.email)}</span></p>
        <button id="game-sign-out" type="button" class="rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-forest-800 hover:bg-gray-50">Sign out</button>
      </div>
      <p id="game-account-message" class="mt-2 text-xs text-gray-500" role="status"></p>`;
    account.querySelector('#game-sign-out').addEventListener('click', async () => {
      const { error } = await sb.auth.signOut();
      if (error) showGameAccountMessage(`Could not sign out: ${error.message}`, false);
    });
    return;
  }
  account.innerHTML = `
    <form id="game-login-form" class="flex flex-col gap-2 sm:flex-row">
      <label for="game-email" class="sr-only">Email address</label>
      <input id="game-email" name="email" type="email" required autocomplete="email" class="game-focus rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm" placeholder="Your email">
      <button type="submit" class="game-focus rounded-xl bg-forest-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-forest-800">Email me a sign-in link</button>
    </form>
    <p id="game-account-message" class="mt-2 text-xs text-gray-500" role="status"></p>`;
  account.querySelector('#game-login-form').addEventListener('submit', requestGameSignIn);
}

function showGameAccountMessage(message, success) {
  const target = document.getElementById('game-account-message');
  if (!target) return;
  target.textContent = message;
  target.className = `mt-2 text-xs ${success ? 'text-green-700' : 'text-red-700'}`;
}

async function loadCourseQuizzes() {
  const target = document.getElementById('course-quiz-list');
  const { data, error } = await sb.rpc('list_published_course_quizzes');
  if (error) {
    target.innerHTML = `<p class="col-span-full rounded-xl bg-amber-50 p-5 text-sm text-amber-900">Course quizzes are not available yet. An administrator must apply <strong>games-migration.sql</strong> in Supabase before quizzes can be published. Details: ${gamesEscape(error.message)}</p>`;
    return;
  }
  if (!data?.length) {
    target.innerHTML = '<p class="col-span-full rounded-xl bg-white p-5 text-sm text-gray-500">There are no published course quizzes yet. Check back after an administrator uploads one.</p>';
    return;
  }
  target.innerHTML = data.map(quiz => `
    <article class="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <p class="text-xs font-bold uppercase tracking-widest text-gold-600">${gamesEscape(quiz.course_code)}${quiz.level ? ` · Level ${gamesEscape(quiz.level)}` : ''}</p>
      <h3 class="mt-2 text-lg font-black text-forest-900">${gamesEscape(quiz.title)}</h3>
      <p class="mt-1 text-sm text-gray-500">${gamesEscape(quiz.course_title)}</p>
      <p class="mt-3 text-xs text-gray-400">${gamesEscape(quiz.question_count)} questions</p>
      <button type="button" class="mt-4 rounded-xl bg-forest-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-forest-800" data-quiz-id="${gamesEscape(quiz.quiz_id)}">Open quiz</button>
    </article>`).join('');
  target.querySelectorAll('[data-quiz-id]').forEach(button => {
    button.addEventListener('click', () => startCourseQuiz(button.dataset.quizId));
  });
}

async function startCourseQuiz(quizId) {
  const target = document.getElementById('course-quiz-play');
  const board = document.getElementById('course-quiz-leaderboard');
  board.classList.add('hidden');
  if (!gameUser) {
    showGameAccountMessage('Sign in with email before starting a course quiz.', false);
    document.getElementById('game-email')?.focus();
    return;
  }
  target.innerHTML = '<p class="rounded-xl bg-white p-5 text-sm text-gray-500">Loading quiz questions…</p>';
  const { data, error } = await sb.rpc('get_course_game_questions', { p_quiz_id: quizId });
  if (error) {
    target.innerHTML = `<p class="rounded-xl bg-red-50 p-5 text-sm text-red-700">Could not load this quiz: ${gamesEscape(error.message)}</p>`;
    return;
  }
  if (!data?.length) {
    target.innerHTML = '<p class="rounded-xl bg-amber-50 p-5 text-sm text-amber-900">This quiz currently has no questions.</p>';
    return;
  }
  activeQuiz = quizId;
  activeQuestions = data;
  target.innerHTML = `
    <form id="course-quiz-form" class="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 md:p-7">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div><p class="text-xs font-bold uppercase tracking-widest text-gold-600">Course quiz</p><h3 class="mt-1 text-xl font-black text-forest-900">Answer every question</h3></div>
        <span class="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-forest-800">${data.length} questions</span>
      </div>
      ${data.map((question, index) => `
        <fieldset class="rounded-xl border border-gray-100 p-4">
          <legend class="px-1 text-sm font-bold text-gray-900">${index + 1}. ${gamesEscape(question.question_text)}</legend>
          <div class="mt-3 grid gap-2 sm:grid-cols-2">
            ${['a', 'b', 'c', 'd'].map(letter => `
              <label class="flex cursor-pointer items-start gap-2 rounded-lg bg-gray-50 p-3 text-sm hover:bg-blue-50">
                <input class="mt-0.5 accent-blue-900" type="radio" name="answer-${index}" value="${letter.toUpperCase()}" required>
                <span><strong>${letter.toUpperCase()}.</strong> ${gamesEscape(question[`option_${letter}`])}</span>
              </label>`).join('')}
          </div>
        </fieldset>`).join('')}
      <button type="submit" class="rounded-xl bg-gold-500 px-5 py-3 text-sm font-bold text-white hover:bg-gold-400">Submit answers</button>
      <p id="course-quiz-message" class="text-sm" role="status" aria-live="polite"></p>
    </form>`;
  target.querySelector('#course-quiz-form').addEventListener('submit', submitCourseQuiz);
}

async function submitCourseQuiz(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const answers = activeQuestions.map((question, index) => ({
    question_id: question.question_id,
    selected_option: form.querySelector(`input[name="answer-${index}"]:checked`)?.value
  }));
  button.disabled = true;
  const { data, error } = await sb.rpc('submit_course_game_attempt', {
    p_quiz_id: activeQuiz,
    p_answers: answers
  });
  button.disabled = false;
  const message = document.getElementById('course-quiz-message');
  if (error) {
    message.textContent = `Your attempt could not be saved: ${error.message}`;
    message.className = 'text-sm text-red-700';
    return;
  }
  const score = data?.score;
  const total = data?.total;
  const percentage = data?.percentage;
  form.querySelectorAll('input,button[type="submit"]').forEach(control => { control.disabled = true; });
  message.textContent = `Your score: ${score} / ${total} (${percentage}%). Your result has been saved.`;
  message.className = 'text-sm font-bold text-green-700';
  await loadCourseLeaderboard(activeQuiz);
}

async function loadCourseLeaderboard(quizId) {
  const section = document.getElementById('course-quiz-leaderboard');
  const content = document.getElementById('leaderboard-content');
  section.classList.remove('hidden');
  content.innerHTML = '<p class="text-sm text-gray-500">Loading leaderboard…</p>';
  const { data, error } = await sb.rpc('get_course_game_leaderboard', {
    p_quiz_id: quizId,
    p_limit: 10
  });
  if (error) {
    content.innerHTML = `<p class="text-sm text-red-700">Leaderboard could not be loaded: ${gamesEscape(error.message)}</p>`;
    return;
  }
  if (!data?.length) {
    content.innerHTML = '<p class="text-sm text-gray-500">No scores have been recorded yet.</p>';
    return;
  }
  content.innerHTML = `
    <div class="overflow-x-auto">
      <table class="w-full min-w-[32rem] text-left text-sm">
        <thead><tr class="border-b border-gray-100 text-xs uppercase tracking-wider text-gray-400"><th class="py-3 pr-4">Rank</th><th class="py-3 pr-4">Player</th><th class="py-3 pr-4">Best score</th><th class="py-3">Completed</th></tr></thead>
        <tbody>${data.map(row => `<tr class="border-b border-gray-50"><td class="py-3 pr-4 font-bold text-forest-900">${gamesEscape(row.place)}</td><td class="py-3 pr-4">${gamesEscape(row.display_name)}</td><td class="py-3 pr-4">${gamesEscape(row.score)} / ${gamesEscape(row.total)}</td><td class="py-3 text-gray-500">${gamesEscape(new Date(row.completed_at).toLocaleDateString())}</td></tr>`).join('')}</tbody>
      </table>
    </div>`;
}

function gamesEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}
