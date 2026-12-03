let parsedGameQuestions = [];
let parsedGameSourceSignature = '';

function showGameAdminMessage(message, success) {
  const target = document.getElementById('game-admin-message');
  target.textContent = message;
  target.className = `mb-4 rounded-xl p-3 text-sm ${success ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`;
}

async function previewGameDocument(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const file = form.elements['game-source-file'].files[0];
  if (!file) {
    showGameAdminMessage('Choose a PDF or DOCX question document first.', false);
    return;
  }
  const extension = file.name.split('.').pop().toLowerCase();
  if (!['pdf', 'docx'].includes(extension)) {
    showGameAdminMessage('Only text-based PDF and DOCX files are supported. Legacy .doc and scanned/image-only PDFs are not supported.', false);
    return;
  }
  if (file.size > 15 * 1024 * 1024) {
    showGameAdminMessage('The source document must be 15 MB or smaller.', false);
    return;
  }
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Reading document…';
  document.getElementById('game-question-preview').innerHTML = '';
  parsedGameQuestions = [];
  parsedGameSourceSignature = '';
  try {
    const text = extension === 'pdf'
      ? await extractQuizPdfText(file)
      : await extractQuizDocxText(file);
    parsedGameQuestions = parseQuizTemplate(text);
    parsedGameSourceSignature = gameSourceSignature(file);
    renderGameQuestionPreview();
    showGameAdminMessage(`${parsedGameQuestions.length} questions parsed. Review and correct every item and answer before saving the draft.`, true);
  } catch (error) {
    showGameAdminMessage(error.message || 'The document could not be parsed. Check the template and try again.', false);
  } finally {
    button.disabled = false;
    button.textContent = 'Parse and preview';
  }
}

async function extractQuizDocxText(file) {
  if (!window.mammoth) throw new Error('The DOCX reader did not load. Refresh the page and try again.');
  const result = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  if (!result.value.trim()) throw new Error('No readable text was found in the DOCX document.');
  return result.value;
}

async function extractQuizPdfText(file) {
  if (!window.pdfjsLib) throw new Error('The PDF reader did not load. Refresh the page and try again.');
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const document = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    const items = content.items
      .filter(item => item.str && item.transform)
      .map(item => ({ text: item.str, x: item.transform[4], y: item.transform[5] }))
      .sort((left, right) => right.y - left.y || left.x - right.x);
    const lines = [];
    items.forEach(item => {
      let line = lines[lines.length - 1];
      if (!line || Math.abs(line.y - item.y) > 3) {
        line = null;
      }
      if (!line) {
        line = { y: item.y, items: [] };
        lines.push(line);
      }
      line.items.push(item);
    });
    pages.push(lines.sort((left, right) => right.y - left.y).map(line => {
      line.items.sort((left, right) => left.x - right.x);
      return line.items.map(item => item.text).join(' ').replace(/\s+/g, ' ').trim();
    }).join('\n'));
  }
  const text = pages.join('\n');
  if (!text.trim()) throw new Error('No selectable text was found. Scanned/image-only PDFs are not supported.');
  return text;
}

function parseQuizTemplate(sourceText) {
  const questions = [];
  const lines = sourceText.replace(/\u00a0/g, ' ').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  let current = null;
  let lastField = null;

  function finishQuestion(lineNumber) {
    if (!current) return;
    if (!current.question.trim()) throw new Error(`Question ${current.number} has no question text (near line ${lineNumber}).`);
    const missingOptions = ['A', 'B', 'C', 'D'].filter(letter => !current.options[letter]?.trim());
    if (missingOptions.length) throw new Error(`Question ${current.number} is missing option${missingOptions.length > 1 ? 's' : ''} ${missingOptions.join(', ')}.`);
    if (!current.answer) throw new Error(`Question ${current.number} is missing an "Answer: A" line.`);
    questions.push({
      question_text: current.question.trim(),
      option_a: current.options.A.trim(),
      option_b: current.options.B.trim(),
      option_c: current.options.C.trim(),
      option_d: current.options.D.trim(),
      correct_option: current.answer
    });
  }

  lines.forEach((line, index) => {
    const questionMatch = line.match(/^(\d{1,3})[.)]\s+(.+)$/);
    if (questionMatch) {
      finishQuestion(index + 1);
      const expectedNumber = questions.length + 1;
      const questionNumber = Number(questionMatch[1]);
      if (questionNumber !== expectedNumber) {
        throw new Error(`Expected question ${expectedNumber}, but found ${questionNumber} near line ${index + 1}.`);
      }
      current = { number: questionNumber, question: questionMatch[2], options: {}, answer: '' };
      lastField = 'question';
      return;
    }

    if (!current) {
      throw new Error(`Expected a numbered question such as "1. Question text" near line ${index + 1}.`);
    }
    const optionMatch = line.match(/^([A-D])[.)]\s*(.+)$/i);
    if (optionMatch) {
      const letter = optionMatch[1].toUpperCase();
      if (current.options[letter]) throw new Error(`Question ${current.number} contains option ${letter} more than once.`);
      current.options[letter] = optionMatch[2];
      lastField = letter;
      return;
    }
    const answerMatch = line.match(/^(?:correct\s+)?answer\s*:\s*([A-D])$/i);
    if (answerMatch) {
      if (current.answer) throw new Error(`Question ${current.number} contains more than one answer line.`);
      current.answer = answerMatch[1].toUpperCase();
      lastField = 'answer';
      return;
    }
    if (lastField === 'question') current.question += ` ${line}`;
    else if (['A', 'B', 'C', 'D'].includes(lastField)) current.options[lastField] += ` ${line}`;
    else throw new Error(`Unexpected text near line ${index + 1}; each question needs a number, options A-D, and one Answer line.`);
  });

  finishQuestion(lines.length + 1);
  if (!questions.length) {
    throw new Error('No questions were found. Use the numbered-question template shown above.');
  }
  return questions;
}

function renderGameQuestionPreview() {
  const target = document.getElementById('game-question-preview');
  target.innerHTML = parsedGameQuestions.map((question, index) => `
    <article class="rounded-xl border border-gray-100 p-4" data-question-index="${index}">
      <div class="mb-3 flex items-start justify-between gap-3">
        <h3 class="font-bold text-forest-900">Question ${index + 1}</h3>
        <button type="button" class="text-xs font-bold text-red-700 hover:underline" data-remove-question="${index}">Remove</button>
      </div>
      <label class="sr-only" for="game-question-${index}">Question ${index + 1} text</label>
      <textarea id="game-question-${index}" data-question-field="question_text" rows="2" maxlength="1000" required class="form-input resize-y">${adminGameEscape(question.question_text)}</textarea>
      <div class="mt-3 grid gap-2 sm:grid-cols-2">
        ${['a', 'b', 'c', 'd'].map(letter => `
          <label class="flex items-start gap-2 text-sm text-gray-700">
            <span class="pt-2 font-bold">${letter.toUpperCase()}.</span>
            <input data-option-field="option_${letter}" type="text" maxlength="500" required class="form-input" value="${adminGameEscape(question[`option_${letter}`])}" aria-label="Question ${index + 1}, option ${letter.toUpperCase()}">
          </label>`).join('')}
      </div>
      <label class="mt-3 block text-xs font-bold uppercase tracking-wider text-gray-500" for="game-answer-${index}">Correct answer</label>
      <select id="game-answer-${index}" data-answer-field class="form-input mt-1 max-w-xs">
        ${['A', 'B', 'C', 'D'].map(letter => `<option value="${letter}" ${question.correct_option === letter ? 'selected' : ''}>${letter}</option>`).join('')}
      </select>
    </article>`).join('');

  target.oninput = event => {
    const article = event.target.closest('[data-question-index]');
    if (!article) return;
    const question = parsedGameQuestions[Number(article.dataset.questionIndex)];
    if (event.target.dataset.questionField) question[event.target.dataset.questionField] = event.target.value;
    if (event.target.dataset.optionField) question[event.target.dataset.optionField] = event.target.value;
  };
  target.onchange = event => {
    const article = event.target.closest('[data-question-index]');
    if (article && event.target.hasAttribute('data-answer-field')) {
      parsedGameQuestions[Number(article.dataset.questionIndex)].correct_option = event.target.value;
    }
  };
  target.onclick = event => {
    const button = event.target.closest('[data-remove-question]');
    if (!button) return;
    parsedGameQuestions.splice(Number(button.dataset.removeQuestion), 1);
    renderGameQuestionPreview();
    showGameAdminMessage(`${parsedGameQuestions.length} questions remain in the preview.`, true);
  };
}

async function saveGameQuizDraft() {
  const form = document.getElementById('game-import-form');
  if (!form.reportValidity()) return;
  if (!parsedGameQuestions.length) {
    showGameAdminMessage('Parse and review at least one question before saving a draft.', false);
    return;
  }
  const invalidQuestion = parsedGameQuestions.findIndex(question =>
    !question.question_text.trim()
    || !question.option_a.trim()
    || !question.option_b.trim()
    || !question.option_c.trim()
    || !question.option_d.trim()
    || !['A', 'B', 'C', 'D'].includes(question.correct_option)
  );
  if (invalidQuestion !== -1) {
    showGameAdminMessage(`Complete the question text, all four options, and correct answer for question ${invalidQuestion + 1}.`, false);
    return;
  }
  const file = form.elements['game-source-file'].files[0];
  if (!file) {
    showGameAdminMessage('Choose the source document again before saving this draft.', false);
    return;
  }
  if (gameSourceSignature(file) !== parsedGameSourceSignature) {
    showGameAdminMessage('The selected source file changed after preview. Parse and review the current file before saving.', false);
    return;
  }
  const button = form.querySelector('button[type="button"]');
  button.disabled = true;
  button.textContent = 'Saving draft…';
  let sourcePath = '';
  let quizId = '';
  try {
    const extension = file.name.split('.').pop().toLowerCase();
    sourcePath = `${currentAdmin.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await sb.storage.from('quiz-sources').upload(sourcePath, file, {
      contentType: file.type || (extension === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
      upsert: false
    });
    if (uploadError) throw new Error(`Could not upload the private source document: ${uploadError.message}`);

    const { data: quiz, error: quizError } = await sb.from('course_game_quizzes').insert({
      title: form.elements['game-quiz-title'].value.trim(),
      course_code: form.elements['game-course-code'].value.trim().toUpperCase(),
      course_title: form.elements['game-course-title'].value.trim(),
      level: form.elements['game-course-level'].value
        ? Number(form.elements['game-course-level'].value)
        : null,
      source_path: sourcePath,
      status: 'draft',
      created_by: currentAdmin.id
    }).select('id').single();
    if (quizError) throw new Error(`Could not save quiz details: ${quizError.message}`);
    quizId = quiz.id;

    const rows = parsedGameQuestions.map((question, index) => ({
      quiz_id: quizId,
      order_index: index + 1,
      ...question
    }));
    const { error: questionsError } = await sb.from('course_game_questions').insert(rows);
    if (questionsError) throw new Error(`Quiz draft was created, but its questions could not be saved: ${questionsError.message}`);

    form.reset();
    parsedGameQuestions = [];
    parsedGameSourceSignature = '';
    document.getElementById('game-question-preview').innerHTML = '';
    showGameAdminMessage('Quiz saved as a draft. Review it, then use Publish when it is ready for students.', true);
    await loadAdminGameQuizzes();
  } catch (error) {
    if (quizId) {
      const { error: cleanupError } = await sb.from('course_game_quizzes').delete().eq('id', quizId);
      if (cleanupError) console.error('Could not remove incomplete quiz draft:', cleanupError.message);
    }
    if (sourcePath) {
      const { error: cleanupError } = await sb.storage.from('quiz-sources').remove([sourcePath]);
      if (cleanupError) console.error('Could not remove incomplete quiz source:', cleanupError.message);
    }
    showGameAdminMessage(error.message, false);
  } finally {
    button.disabled = false;
    button.textContent = 'Save reviewed quiz as draft';
  }
}

async function loadAdminGameQuizzes() {
  const target = document.getElementById('admin-game-quizzes');
  target.innerHTML = '<p class="p-5 text-sm text-gray-400">Loading quizzes…</p>';
  const { data, error } = await sb.from('course_game_quizzes')
    .select('id,title,course_code,course_title,level,status,source_path,created_at')
    .order('created_at', { ascending: false });
  if (error) {
    target.innerHTML = `<p class="p-5 text-sm text-red-700">Could not load course quizzes: ${adminGameEscape(error.message)}. Confirm that games-migration.sql was applied.</p>`;
    return;
  }
  if (!data?.length) {
    target.innerHTML = '<p class="p-5 text-sm text-gray-500">No course quiz imports yet.</p>';
    return;
  }
  target.innerHTML = data.map(quiz => `
    <article class="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div class="min-w-0">
        <p class="text-xs font-bold uppercase tracking-widest text-gold-600">${adminGameEscape(quiz.course_code)}${quiz.level ? ` · Level ${quiz.level}` : ''} · ${adminGameEscape(quiz.status)}</p>
        <h3 class="mt-1 font-bold text-forest-900">${adminGameEscape(quiz.title)}</h3>
        <p class="mt-1 text-xs text-gray-500">${adminGameEscape(quiz.course_title)}</p>
        <a href="#" class="mt-2 inline-flex text-xs font-bold text-forest-700 hover:underline" data-source-path="${adminGameEscape(quiz.source_path)}">View source document</a>
      </div>
      <div class="flex shrink-0 flex-wrap gap-2">
        ${quiz.status === 'draft' ? `<button type="button" data-publish-quiz="${quiz.id}" class="rounded-lg bg-forest-900 px-3 py-2 text-xs font-bold text-white">Publish</button><button type="button" data-delete-quiz="${quiz.id}" data-source-path="${adminGameEscape(quiz.source_path)}" class="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">Delete draft</button>` : ''}
        ${quiz.status === 'published' ? `<button type="button" data-archive-quiz="${quiz.id}" class="rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700">Archive</button>` : ''}
      </div>
    </article>`).join('');

  target.querySelectorAll('[data-source-path]').forEach(link => {
    if (link.tagName !== 'A') return;
    link.addEventListener('click', async event => {
      event.preventDefault();
      if (link.dataset.signedUrl) {
        window.open(link.dataset.signedUrl, '_blank', 'noopener');
        return;
      }
      link.textContent = 'Creating secure link…';
      const { data: signed, error: signedError } = await sb.storage.from('quiz-sources')
        .createSignedUrl(link.dataset.sourcePath, 15 * 60);
      if (signedError) {
        link.textContent = `Could not create source link: ${signedError.message}`;
        return;
      }
      link.dataset.signedUrl = signed.signedUrl;
      link.textContent = 'Open private source document';
    });
  });
  target.querySelectorAll('[data-publish-quiz]').forEach(button => {
    button.addEventListener('click', () => publishAdminGameQuiz(button.dataset.publishQuiz));
  });
  target.querySelectorAll('[data-archive-quiz]').forEach(button => {
    button.addEventListener('click', () => archiveAdminGameQuiz(button.dataset.archiveQuiz));
  });
  target.querySelectorAll('[data-delete-quiz]').forEach(button => {
    button.addEventListener('click', () => deleteAdminGameQuiz(button.dataset.deleteQuiz, button.dataset.sourcePath));
  });
}

async function publishAdminGameQuiz(quizId) {
  if (!window.confirm('Publish this quiz for students? Published questions and answers cannot be edited.')) return;
  const { error } = await sb.from('course_game_quizzes').update({ status: 'published' }).eq('id', quizId);
  if (error) {
    showGameAdminMessage(`Quiz could not be published: ${error.message}`, false);
    return;
  }
  showGameAdminMessage('Quiz published for students.', true);
  await loadAdminGameQuizzes();
}

async function archiveAdminGameQuiz(quizId) {
  if (!window.confirm('Archive this quiz? Students will no longer be able to start it.')) return;
  const { error } = await sb.from('course_game_quizzes').update({ status: 'archived' }).eq('id', quizId);
  if (error) {
    showGameAdminMessage(`Quiz could not be archived: ${error.message}`, false);
    return;
  }
  showGameAdminMessage('Quiz archived.', true);
  await loadAdminGameQuizzes();
}

async function deleteAdminGameQuiz(quizId, sourcePath) {
  if (!window.confirm('Permanently delete this draft quiz, its questions, and its source document?')) return;
  const { error } = await sb.from('course_game_quizzes').delete().eq('id', quizId);
  if (error) {
    showGameAdminMessage(`Draft could not be deleted: ${error.message}`, false);
    return;
  }
  const { error: storageError } = await sb.storage.from('quiz-sources').remove([sourcePath]);
  if (storageError) {
    showGameAdminMessage(`Draft deleted, but its source file could not be removed: ${storageError.message}`, false);
    await loadAdminGameQuizzes();
    return;
  }
  showGameAdminMessage('Draft and source document deleted.', true);
  await loadAdminGameQuizzes();
}

function adminGameEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function gameSourceSignature(file) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}
