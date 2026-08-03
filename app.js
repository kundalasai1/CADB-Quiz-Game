(() => {
  'use strict';

  const BANK = Array.isArray(window.QUIZ_QUESTIONS) ? window.QUIZ_QUESTIONS : [];
  const TOTAL = BANK.length;
  const LETTERS = 'ABCDEFG'.split('');
  const STORAGE_STATS = 'cadbQuest.stats.v1';
  const STORAGE_SESSION = 'cadbQuest.session.v1';
  const STORAGE_THEME = 'cadbQuest.theme.v1';

  const $ = (id) => document.getElementById(id);
  const screens = {
    home: $('homeScreen'),
    quiz: $('quizScreen'),
    result: $('resultScreen')
  };

  const els = {
    modeGrid: $('modeGrid'), reviewModeBtn: $('reviewModeBtn'), countSelect: $('countSelect'),
    shuffleToggle: $('shuffleToggle'), timerToggle: $('timerToggle'), launchBtn: $('launchBtn'),
    startNowBtn: $('startNowBtn'), resumeBtn: $('resumeBtn'), resetStatsBtn: $('resetStatsBtn'),
    statSessions: $('statSessions'), statAccuracy: $('statAccuracy'), statSeen: $('statSeen'),
    statMistakes: $('statMistakes'), coverageText: $('coverageText'), coverageBar: $('coverageBar'), heroMastery: $('heroMastery'),
    questionImage: $('questionImage'), zoomImage: $('zoomImage'), zoomTitle: $('zoomTitle'), questionNumber: $('questionNumber'),
    progressText: $('progressText'), scoreText: $('scoreText'), streakText: $('streakText'), livesMetric: $('livesMetric'),
    livesText: $('livesText'), timerMetric: $('timerMetric'), timerText: $('timerText'), quizProgressBar: $('quizProgressBar'),
    answerButtons: $('answerButtons'), answerPrompt: $('answerPrompt'), answerHelp: $('answerHelp'), selectionCount: $('selectionCount'),
    feedbackBox: $('feedbackBox'), submitBtn: $('submitBtn'), nextBtn: $('nextBtn'), prevBtn: $('prevBtn'), skipBtn: $('skipBtn'),
    exitQuizBtn: $('exitQuizBtn'), paletteBtn: $('paletteBtn'), zoomBtn: $('zoomBtn'), modeLabel: $('modeLabel'),
    paletteDialog: $('paletteDialog'), paletteGrid: $('paletteGrid'), zoomDialog: $('zoomDialog'), toast: $('toast'),
    resultBadge: $('resultBadge'), resultTitle: $('resultTitle'), resultSubtitle: $('resultSubtitle'), scoreRing: $('scoreRing'),
    resultPercent: $('resultPercent'), resultCorrect: $('resultCorrect'), resultWrong: $('resultWrong'), resultSkipped: $('resultSkipped'),
    resultXp: $('resultXp'), reviewResultBtn: $('reviewResultBtn'), retryBtn: $('retryBtn'), homeBtn: $('homeBtn'),
    brandHome: $('brandHome'), themeBtn: $('themeBtn'), installBtn: $('installBtn'),
    creatorIntro: $('creatorIntro'), continueQuizBtn: $('continueQuizBtn'), followInstagramBtn: $('followInstagramBtn')
  };

  const defaultStats = () => ({
    sessions: 0,
    totalAnswered: 0,
    totalCorrect: 0,
    seen: {},
    history: {},
    mistakes: [],
    bestScore: 0,
    totalXp: 0
  });

  let stats = loadJson(STORAGE_STATS, defaultStats());
  let selectedMode = 'practice';
  let session = null;
  let timerHandle = null;
  let deferredInstall = null;
  let lastResultIds = [];

  function loadJson(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value && typeof value === 'object' ? value : fallback;
    } catch (_) { return fallback; }
  }

  function saveJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
  }

  function shuffle(array) {
    const a = [...array];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    const aa = [...a].sort();
    const bb = [...b].sort();
    return aa.every((v, i) => v === bb[i]);
  }

  function showScreen(name) {
    Object.entries(screens).forEach(([key, node]) => node.classList.toggle('active', key === name));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  let toastTimer;
  function toast(message) {
    clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add('show');
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
  }

  function setMode(mode) {
    selectedMode = mode;
    document.querySelectorAll('.mode-card').forEach(btn => btn.classList.toggle('selected', btn.dataset.mode === mode));
    const isChallenge = mode === 'challenge';
    const isReview = mode === 'review';
    els.timerToggle.disabled = isChallenge;
    els.timerToggle.checked = isChallenge ? true : els.timerToggle.checked;
    els.countSelect.disabled = isReview;
    if (isReview) {
      const count = stats.mistakes.length;
      els.countSelect.innerHTML = `<option value="${count}">${count || 0} mistake${count === 1 ? '' : 's'}</option>`;
    } else {
      restoreCountOptions();
    }
  }

  function restoreCountOptions() {
    const current = els.countSelect.value || '20';
    els.countSelect.innerHTML = `
      <option value="10">10</option><option value="20">20</option><option value="50">50</option>
      <option value="100">100</option><option value="292">All 292</option>`;
    els.countSelect.value = ['10','20','50','100','292'].includes(current) ? current : '20';
  }

  function updateHomeStats() {
    const seenCount = Object.keys(stats.seen || {}).length;
    const accuracy = stats.totalAnswered ? Math.round((stats.totalCorrect / stats.totalAnswered) * 100) : 0;
    const coverage = TOTAL ? Math.round((seenCount / TOTAL) * 100) : 0;
    els.statSessions.textContent = stats.sessions || 0;
    els.statAccuracy.textContent = `${accuracy}%`;
    els.statSeen.textContent = seenCount;
    els.statMistakes.textContent = stats.mistakes.length;
    els.coverageText.textContent = `${seenCount} / ${TOTAL}`;
    els.coverageBar.style.width = `${coverage}%`;
    els.heroMastery.textContent = `${coverage}%`;
    els.reviewModeBtn.disabled = stats.mistakes.length === 0;
    els.reviewModeBtn.title = stats.mistakes.length ? '' : 'Complete a session to build your mistake bank.';
    const saved = loadJson(STORAGE_SESSION, null);
    els.resumeBtn.hidden = !(saved && saved.active && Array.isArray(saved.ids) && saved.ids.length);
  }

  function chooseQuestionIds(mode, count, customIds) {
    if (Array.isArray(customIds) && customIds.length) return [...customIds];
    if (mode === 'review') return [...stats.mistakes];
    let ids = BANK.map(q => q.id);
    if (els.shuffleToggle.checked) ids = shuffle(ids);
    return ids.slice(0, Math.min(count, ids.length));
  }

  function startSession(options = {}) {
    const mode = options.mode || selectedMode;
    const count = Number(options.count || els.countSelect.value || 20);
    const ids = chooseQuestionIds(mode, count, options.ids);
    if (!ids.length) {
      toast(mode === 'review' ? 'Your mistake bank is empty. Nice work.' : 'No questions available.');
      return;
    }
    session = {
      active: true,
      mode,
      ids,
      originalIds: [...ids],
      index: 0,
      responses: {},
      score: 0,
      xp: 0,
      streak: 0,
      bestStreak: 0,
      lives: mode === 'challenge' ? 3 : null,
      timerEnabled: mode === 'challenge' || els.timerToggle.checked,
      timeLeft: mode === 'challenge' ? 30 : 45,
      startedAt: Date.now(),
      finished: false
    };
    saveSession();
    showScreen('quiz');
    renderQuestion();
  }

  function resumeSession() {
    const saved = loadJson(STORAGE_SESSION, null);
    if (!saved || !saved.active || !Array.isArray(saved.ids)) return;
    session = saved;
    showScreen('quiz');
    renderQuestion();
  }

  function saveSession() {
    if (session) saveJson(STORAGE_SESSION, session);
  }

  function currentQuestion() {
    if (!session) return null;
    return BANK.find(q => q.id === session.ids[session.index]);
  }

  function responseFor(id) {
    if (!session.responses[id]) {
      session.responses[id] = { selected: [], submitted: false, correct: false, skipped: false };
    }
    return session.responses[id];
  }

  function renderQuestion() {
    stopTimer();
    const q = currentQuestion();
    if (!q) return finishSession();
    const response = responseFor(q.id);
    const total = session.ids.length;
    const modeNames = { practice: 'Practice mode', mock: 'Mock exam', challenge: 'Challenge mode', review: 'Mistake review' };

    els.modeLabel.textContent = modeNames[session.mode] || 'Quiz';
    els.questionNumber.textContent = `Question ${q.id}`;
    els.progressText.textContent = `${session.index + 1} / ${total}`;
    els.quizProgressBar.style.width = `${((session.index + 1) / total) * 100}%`;
    els.scoreText.textContent = session.score;
    els.streakText.textContent = session.streak;
    els.livesMetric.hidden = session.mode !== 'challenge';
    els.livesText.textContent = session.mode === 'challenge' ? '♥'.repeat(Math.max(session.lives, 0)) + '♡'.repeat(Math.max(3 - session.lives, 0)) : '';
    els.timerMetric.hidden = !session.timerEnabled;
    els.questionImage.src = q.image;
    els.questionImage.alt = `Question ${q.id} from the CADB source bank`;
    els.zoomImage.src = q.image;
    els.zoomTitle.textContent = `Question ${q.id}`;

    els.answerPrompt.textContent = q.multiSelect ? 'Select all correct answers' : 'Choose one answer';
    els.answerHelp.textContent = q.multiSelect ? 'Multiple selections are allowed. Submit when ready.' : 'Select an option, then submit.';
    renderAnswerButtons(q, response);
    renderFeedback(q, response);

    const reveal = response.submitted && session.mode !== 'mock';
    els.submitBtn.hidden = response.submitted;
    els.nextBtn.hidden = !response.submitted;
    els.nextBtn.textContent = session.index === total - 1 ? 'Finish session' : 'Next question';
    els.prevBtn.disabled = session.index === 0;
    els.skipBtn.disabled = response.submitted;
    els.selectionCount.textContent = `${response.selected.length} selected`;

    renderPalette();
    saveSession();
    if (session.timerEnabled && !response.submitted) {
      session.timeLeft = session.mode === 'challenge' ? 30 : 45;
      startTimer();
    } else if (session.timerEnabled) {
      updateTimerText();
    }
  }

  function renderAnswerButtons(q, response) {
    els.answerButtons.innerHTML = '';
    const reveal = response.submitted && session.mode !== 'mock';
    for (let i = 0; i < q.optionCount; i++) {
      const letter = LETTERS[i];
      const btn = document.createElement('button');
      btn.className = 'answer-btn';
      btn.textContent = letter;
      btn.setAttribute('aria-label', `Option ${letter}`);
      if (response.selected.includes(letter)) btn.classList.add('selected');
      if (reveal && q.correctAnswers.includes(letter)) btn.classList.add('correct');
      if (reveal && response.selected.includes(letter) && !q.correctAnswers.includes(letter)) btn.classList.add('wrong');
      btn.disabled = response.submitted;
      btn.addEventListener('click', () => selectAnswer(letter));
      els.answerButtons.appendChild(btn);
    }
  }

  function selectAnswer(letter) {
    const q = currentQuestion();
    const response = responseFor(q.id);
    if (response.submitted) return;
    if (q.multiSelect) {
      response.selected = response.selected.includes(letter)
        ? response.selected.filter(x => x !== letter)
        : [...response.selected, letter];
    } else {
      response.selected = [letter];
    }
    els.selectionCount.textContent = `${response.selected.length} selected`;
    renderAnswerButtons(q, response);
    saveSession();
  }

  function submitCurrent({ skipped = false, fromTimer = false } = {}) {
    const q = currentQuestion();
    const response = responseFor(q.id);
    if (response.submitted) return;
    if (!skipped && response.selected.length === 0) {
      toast('Choose an answer first.');
      return;
    }
    stopTimer();
    response.submitted = true;
    response.skipped = skipped;
    response.correct = !skipped && sameSet(response.selected, q.correctAnswers);

    if (response.correct) {
      session.score += 1;
      session.streak += 1;
      session.bestStreak = Math.max(session.bestStreak, session.streak);
      session.xp += 10 + Math.min(session.streak, 10);
    } else {
      session.streak = 0;
      if (session.mode === 'challenge') session.lives -= 1;
    }

    if (session.mode === 'mock') {
      if (session.index === session.ids.length - 1) finishSession();
      else goToIndex(session.index + 1);
      return;
    }

    renderQuestion();
    if (fromTimer) toast('Time is up.');
    if (session.mode === 'challenge' && session.lives <= 0) {
      setTimeout(() => finishSession(), 700);
    }
  }

  function renderFeedback(q, response) {
    if (!response.submitted || session.mode === 'mock') {
      els.feedbackBox.hidden = true;
      els.feedbackBox.className = 'feedback';
      return;
    }
    els.feedbackBox.hidden = false;
    if (response.correct) {
      els.feedbackBox.className = 'feedback good';
      els.feedbackBox.innerHTML = `<strong>Correct.</strong> Clean hit — keep the streak alive.`;
    } else if (response.skipped) {
      els.feedbackBox.className = 'feedback bad';
      els.feedbackBox.innerHTML = `<strong>Skipped.</strong> Correct answer: ${q.correctAnswers.join(', ')}.`;
    } else {
      els.feedbackBox.className = 'feedback bad';
      els.feedbackBox.innerHTML = `<strong>Not quite.</strong> Correct answer: ${q.correctAnswers.join(', ')}.`;
    }
  }

  function goToIndex(index) {
    if (!session) return;
    if (index < 0 || index >= session.ids.length) return;
    session.index = index;
    renderQuestion();
  }

  function nextQuestion() {
    if (session.index >= session.ids.length - 1) finishSession();
    else goToIndex(session.index + 1);
  }

  function skipQuestion() {
    submitCurrent({ skipped: true });
  }

  function renderPalette() {
    if (!session) return;
    els.paletteGrid.innerHTML = '';
    session.ids.forEach((id, idx) => {
      const r = session.responses[id];
      const btn = document.createElement('button');
      btn.className = 'palette-item';
      btn.textContent = idx + 1;
      if (idx === session.index) btn.classList.add('current');
      if (r?.submitted && !r.skipped) btn.classList.add('answered');
      if (r?.skipped) btn.classList.add('skipped');
      btn.addEventListener('click', () => { els.paletteDialog.close(); goToIndex(idx); });
      els.paletteGrid.appendChild(btn);
    });
  }

  function startTimer() {
    updateTimerText();
    timerHandle = setInterval(() => {
      if (!session) return stopTimer();
      session.timeLeft -= 1;
      updateTimerText();
      if (session.timeLeft <= 0) {
        stopTimer();
        submitCurrent({ skipped: true, fromTimer: true });
      }
    }, 1000);
  }

  function stopTimer() {
    if (timerHandle) clearInterval(timerHandle);
    timerHandle = null;
  }

  function updateTimerText() {
    const seconds = Math.max(0, session?.timeLeft ?? 0);
    els.timerText.textContent = `00:${String(seconds).padStart(2, '0')}`;
    els.timerText.style.color = seconds <= 10 ? 'var(--danger)' : '';
  }

  function finishSession() {
    if (!session || session.finished) return;
    stopTimer();
    session.finished = true;
    session.active = false;

    const results = session.ids.map(id => {
      const q = BANK.find(x => x.id === id);
      const r = session.responses[id] || { selected: [], submitted: false, skipped: true, correct: false };
      if (!r.submitted) { r.submitted = true; r.skipped = true; r.correct = false; session.responses[id] = r; }
      return { id, q, r };
    });
    const correct = results.filter(x => x.r.correct).length;
    const skipped = results.filter(x => x.r.skipped).length;
    const wrong = results.length - correct - skipped;
    const percent = Math.round((correct / results.length) * 100);
    const wrongIds = results.filter(x => !x.r.correct).map(x => x.id);
    lastResultIds = wrongIds;

    stats.sessions += 1;
    stats.totalAnswered += results.length - skipped;
    stats.totalCorrect += correct;
    stats.totalXp += session.xp;
    stats.bestScore = Math.max(stats.bestScore || 0, percent);
    const mistakeSet = new Set(stats.mistakes || []);
    results.forEach(({ id, r }) => {
      stats.seen[id] = (stats.seen[id] || 0) + 1;
      stats.history[id] = stats.history[id] || { correct: 0, wrong: 0 };
      if (r.correct) {
        stats.history[id].correct += 1;
        mistakeSet.delete(id);
      } else {
        stats.history[id].wrong += 1;
        mistakeSet.add(id);
      }
    });
    stats.mistakes = [...mistakeSet].sort((a, b) => a - b);
    saveJson(STORAGE_STATS, stats);
    localStorage.removeItem(STORAGE_SESSION);

    els.resultPercent.textContent = `${percent}%`;
    els.resultCorrect.textContent = correct;
    els.resultWrong.textContent = wrong;
    els.resultSkipped.textContent = skipped;
    els.resultXp.textContent = session.xp;
    els.scoreRing.style.background = `conic-gradient(var(--accent) ${percent * 3.6}deg, rgba(255,255,255,.08) 0deg)`;

    if (percent >= 90) {
      els.resultBadge.textContent = 'Elite run';
      els.resultTitle.textContent = 'You cooked.';
      els.resultSubtitle.textContent = `Best-in-class performance across ${results.length} questions.`;
    } else if (percent >= 75) {
      els.resultBadge.textContent = 'Strong run';
      els.resultTitle.textContent = 'Solid exam momentum.';
      els.resultSubtitle.textContent = 'Review the misses and convert them into easy marks.';
    } else if (percent >= 50) {
      els.resultBadge.textContent = 'Good foundation';
      els.resultTitle.textContent = 'The base is there.';
      els.resultSubtitle.textContent = 'A focused mistake review will move the needle fast.';
    } else {
      els.resultBadge.textContent = 'Training run';
      els.resultTitle.textContent = 'Now we know the gaps.';
      els.resultSubtitle.textContent = 'No drama — review, retry, and stack the reps.';
    }
    els.reviewResultBtn.disabled = wrongIds.length === 0;
    showScreen('result');
    updateHomeStats();
  }

  function reviewLastResult() {
    if (!lastResultIds.length) return toast('No mistakes to review.');
    startSession({ mode: 'practice', ids: lastResultIds, count: lastResultIds.length });
  }

  function retrySession() {
    if (!session?.originalIds?.length) return;
    startSession({ mode: session.mode === 'review' ? 'practice' : session.mode, ids: session.originalIds, count: session.originalIds.length });
  }

  function goHome(confirmExit = false) {
    if (confirmExit && session?.active) {
      const ok = window.confirm('Exit this session? Your progress is saved and can be resumed.');
      if (!ok) return;
    }
    stopTimer();
    showScreen('home');
    updateHomeStats();
  }

  function resetStats() {
    const ok = window.confirm('Reset all quiz progress, scores, and mistake history?');
    if (!ok) return;
    stats = defaultStats();
    saveJson(STORAGE_STATS, stats);
    localStorage.removeItem(STORAGE_SESSION);
    setMode('practice');
    updateHomeStats();
    toast('Progress reset.');
  }

  function applyTheme(theme) {
    document.documentElement.classList.toggle('light', theme === 'light');
    els.themeBtn.textContent = theme === 'light' ? '☀' : '☾';
    localStorage.setItem(STORAGE_THEME, theme);
  }

  function initTheme() {
    const saved = localStorage.getItem(STORAGE_THEME);
    const theme = saved || (window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
    applyTheme(theme);
  }

  function registerPwa() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault(); deferredInstall = event; els.installBtn.hidden = false;
    });
    els.installBtn.addEventListener('click', async () => {
      if (!deferredInstall) return;
      deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; els.installBtn.hidden = true;
    });
  }

  function closeCreatorIntro() {
    if (!els.creatorIntro) return;
    els.creatorIntro.classList.add('is-closing');
    document.body.classList.remove('intro-open');
    window.setTimeout(() => els.creatorIntro.remove(), 380);
  }

  // Event wiring
  document.body.classList.add('intro-open');
  els.continueQuizBtn?.addEventListener('click', closeCreatorIntro);
  els.followInstagramBtn?.addEventListener('click', () => {
    els.continueQuizBtn.textContent = 'Continue to Quiz →';
  });

  els.modeGrid.addEventListener('click', e => {
    const card = e.target.closest('.mode-card');
    if (!card || card.disabled) return;
    setMode(card.dataset.mode);
  });
  els.launchBtn.addEventListener('click', () => startSession());
  els.startNowBtn.addEventListener('click', () => { setMode('practice'); startSession(); });
  els.resumeBtn.addEventListener('click', resumeSession);
  els.resetStatsBtn.addEventListener('click', resetStats);
  els.submitBtn.addEventListener('click', () => submitCurrent());
  els.nextBtn.addEventListener('click', nextQuestion);
  els.prevBtn.addEventListener('click', () => goToIndex(session.index - 1));
  els.skipBtn.addEventListener('click', skipQuestion);
  els.exitQuizBtn.addEventListener('click', () => goHome(true));
  els.paletteBtn.addEventListener('click', () => { renderPalette(); els.paletteDialog.showModal(); });
  els.zoomBtn.addEventListener('click', () => els.zoomDialog.showModal());
  els.questionImage.addEventListener('click', () => els.zoomDialog.showModal());
  els.reviewResultBtn.addEventListener('click', reviewLastResult);
  els.retryBtn.addEventListener('click', retrySession);
  els.homeBtn.addEventListener('click', () => goHome(false));
  els.brandHome.addEventListener('click', () => goHome(session?.active));
  els.themeBtn.addEventListener('click', () => applyTheme(document.documentElement.classList.contains('light') ? 'dark' : 'light'));

  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => $(btn.dataset.close).close());
  });
  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.addEventListener('click', e => {
      const rect = dialog.getBoundingClientRect();
      const outside = e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
      if (outside) dialog.close();
    });
  });

  window.addEventListener('keydown', e => {
    if (!screens.quiz.classList.contains('active') || !session) return;
    const key = e.key.toUpperCase();
    const q = currentQuestion();
    if (LETTERS.slice(0, q.optionCount).includes(key)) selectAnswer(key);
    if (e.key === 'Enter') {
      const r = responseFor(q.id);
      r.submitted ? nextQuestion() : submitCurrent();
    }
    if (e.key === 'ArrowRight') nextQuestion();
    if (e.key === 'ArrowLeft') goToIndex(session.index - 1);
  });

  // Init
  initTheme();
  updateHomeStats();
  setMode('practice');
  registerPwa();
  if (!TOTAL) toast('Question bank failed to load.');
})();
