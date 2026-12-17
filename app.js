(function () {
  'use strict';

  var SECS = window.APP_DATA.sections;
  var KEY = 'entrepreneurship-mcq-v1';
  var INTRO_KEY = 'entrepreneurship-mcq-intro-v1';

  var state = {
    view: 'quiz',
    scope: 'all',      // 'all' or a section id
    answers: {},       // { secId: { questionIndex: chosenOptionIndex } }
    anchor: null,      // { s: secId, qi: questionIndex } current question
    mFilter: 'all'     // mistakes filter
  };

  // Per page load: one continuous shuffled order across all 350 questions,
  // and shuffled options inside every question. Answers are stored against the
  // original indexes, so reshuffling never moves an answer to another question.
  var globalSeq = [];
  var optOrder = {};
  var currentOpts = [];

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function buildShuffles() {
    globalSeq = [];
    SECS.forEach(function (sec) {
      var idx = [];
      for (var i = 0; i < sec.q.length; i++) idx.push(i);
      shuffle(idx);
      idx.forEach(function (qi) { globalSeq.push({ s: sec.id, qi: qi }); });
      sec.q.forEach(function (q, qi) {
        var oi = [];
        for (var k = 0; k < q.o.length; k++) oi.push(k);
        optOrder[sec.id + ':' + qi] = shuffle(oi);
      });
    });
  }

  var el = {
    tabQuiz: document.getElementById('tabQuiz'),
    tabMistakes: document.getElementById('tabMistakes'),
    badge: document.getElementById('mistakeBadge'),
    scopeBar: document.getElementById('scopeBar'),
    counter: document.getElementById('counter'),
    answered: document.getElementById('answeredCount'),
    progressBar: document.getElementById('progressBar'),
    progress: document.getElementById('progressFill'),
    quizView: document.getElementById('quizView'),
    qChip: document.getElementById('qChip'),
    qLec: document.getElementById('qLec'),
    qPos: document.getElementById('qPos'),
    qCard: document.getElementById('qCard'),
    qText: document.getElementById('qText'),
    options: document.getElementById('options'),
    feedback: document.getElementById('feedback'),
    qEx: document.getElementById('qEx'),
    qDup: document.getElementById('qDup'),
    study: document.getElementById('studyBlock'),
    terms: document.getElementById('termsList'),
    explain: document.getElementById('explainText'),
    mistakesView: document.getElementById('mistakesView'),
    mistakesSummary: document.getElementById('mistakesSummary'),
    mistakeFilters: document.getElementById('mistakeFilters'),
    mistakesList: document.getElementById('mistakesList'),
    navbar: document.getElementById('navbar'),
    prev: document.getElementById('prevBtn'),
    next: document.getElementById('nextBtn'),
    aboutBtn: document.getElementById('aboutBtn'),
    aboutBtnMistakes: document.getElementById('aboutBtnMistakes'),
    clearBtn: document.getElementById('clearBtn'),
    clearBtnMistakes: document.getElementById('clearBtnMistakes'),
    modal: document.getElementById('clearModal'),
    cancelClear: document.getElementById('cancelClear'),
    confirmClear: document.getElementById('confirmClear'),
    toast: document.getElementById('toast'),
    intro: document.getElementById('introModal'),
    introOk: document.getElementById('introOk'),
    about: document.getElementById('aboutModal'),
    aboutClose: document.getElementById('aboutClose'),
    aboutShowIntro: document.getElementById('aboutShowIntro')
  };

  function clamp(n, lo, hi) { return Math.min(Math.max(n, lo), hi); }

  function byId(id) {
    for (var i = 0; i < SECS.length; i++) { if (SECS[i].id === id) return SECS[i]; }
    return null;
  }

  function label(i) { return 'ABCDEFGH'.charAt(i) + ')'; }

  function ansOf(secId) { return state.answers[secId] || {}; }

  function chosenOf(it) {
    var a = state.answers[it.s];
    if (!a) return undefined;
    var v = a[it.qi];
    return (v === undefined || v === null) ? undefined : v;
  }

  function isAnswered(it) { return chosenOf(it) !== undefined; }

  function isCorrect(it) {
    var v = chosenOf(it);
    if (v === undefined) return false;
    var sec = byId(it.s);
    return sec && v === sec.q[it.qi].a;
  }

  function seqFor(scope) {
    if (scope === 'all') return globalSeq;
    return globalSeq.filter(function (it) { return it.s === scope; });
  }

  function statsFor(scope) {
    var arr = seqFor(scope), ans = 0, corr = 0;
    arr.forEach(function (it) {
      if (isAnswered(it)) { ans++; if (isCorrect(it)) corr++; }
    });
    return { total: arr.length, ans: ans, corr: corr };
  }

  function allStats() { return statsFor('all'); }

  function wrongItems(scope) {
    var arr = scope === 'all' ? globalSeq : seqFor(scope);
    var out = [];
    arr.forEach(function (it) {
      var v = chosenOf(it);
      if (v === undefined) return;
      var sec = byId(it.s), q = sec.q[it.qi];
      if (v !== q.a) out.push({ s: it.s, qi: it.qi, sec: sec, q: q, chosen: v });
    });
    return out;
  }

  function totalWrong() { return wrongItems('all').length; }

  function firstUnanswered(scope) {
    var arr = seqFor(scope);
    for (var i = 0; i < arr.length; i++) { if (!isAnswered(arr[i])) return arr[i]; }
    return arr.length ? arr[0] : null;
  }

  function idxOfAnchor(arr) {
    if (!state.anchor) return -1;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].s === state.anchor.s && arr[i].qi === state.anchor.qi) return i;
    }
    return -1;
  }

  /* ---------------- storage ---------------- */

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        v: 2,
        scope: state.scope,
        anchor: state.anchor,
        answers: state.answers
      }));
    } catch (e) { /* storage blocked: the app still works for this session */ }
  }

  function load() {
    var raw;
    try { raw = localStorage.getItem(KEY); } catch (e) { return; }
    if (!raw) return;
    var p;
    try { p = JSON.parse(raw); } catch (e) { return; }
    if (!p || typeof p !== 'object') return;

    if (p.answers && typeof p.answers === 'object') {
      SECS.forEach(function (sec) {
        var src = p.answers[sec.id];
        if (!src || typeof src !== 'object') return;
        var dst = {};
        Object.keys(src).forEach(function (k) {
          var i = parseInt(k, 10), v = src[k];
          if (isFinite(i) && i >= 0 && i < sec.q.length &&
              typeof v === 'number' && v >= 0 && v < sec.q[i].o.length) {
            dst[i] = v;
          }
        });
        state.answers[sec.id] = dst;
      });
    }

    if (typeof p.scope === 'string' && (p.scope === 'all' || byId(p.scope))) {
      state.scope = p.scope;
    }

    if (p.anchor && typeof p.anchor === 'object' &&
        byId(p.anchor.s) && typeof p.anchor.qi === 'number' &&
        p.anchor.qi >= 0 && p.anchor.qi < byId(p.anchor.s).q.length) {
      state.anchor = { s: p.anchor.s, qi: Math.floor(p.anchor.qi) };
    } else if (typeof p.lastSec === 'string' && byId(p.lastSec)) {
      // v1 saved progress: reopen where the user left off
      var cur = (p.cur && typeof p.cur[p.lastSec] === 'number') ? p.cur[p.lastSec] : 0;
      state.anchor = { s: p.lastSec, qi: clamp(Math.floor(cur), 0, byId(p.lastSec).q.length - 1) };
    }
  }

  /* ---------------- shared bits ---------------- */

  var toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2400);
  }

  function lockScroll(on) { document.body.classList.toggle('is-locked', on); }

  function updateBadge() {
    var n = totalWrong();
    el.badge.textContent = String(n);
    el.badge.style.display = n ? '' : 'none';
  }

  function setTabs(active) {
    el.tabQuiz.classList.toggle('is-active', active === 'quiz');
    el.tabMistakes.classList.toggle('is-active', active === 'mistakes');
    el.tabQuiz.setAttribute('aria-pressed', active === 'quiz' ? 'true' : 'false');
    el.tabMistakes.setAttribute('aria-pressed', active === 'mistakes' ? 'true' : 'false');
  }

  function setProgress(done, total) {
    var pct = total ? Math.round((done / total) * 100) : 0;
    el.progress.style.width = pct + '%';
    el.progressBar.setAttribute('aria-valuenow', String(pct));
  }

  /* ---------------- scope filter ---------------- */

  function chip(text, active, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (active ? ' is-active' : '');
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
    b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
  }

  function renderScopeBar() {
    el.scopeBar.innerHTML = '';
    var all = allStats();
    el.scopeBar.appendChild(chip('كل الأسئلة (' + all.total + ')', state.scope === 'all', function () {
      setScope('all');
    }));
    SECS.forEach(function (sec) {
      el.scopeBar.appendChild(chip('الجزء ' + sec.num + ' (' + sec.q.length + ')', state.scope === sec.id, function () {
        setScope(sec.id);
      }));
    });
    var active = el.scopeBar.querySelector('.is-active');
    if (active && active.scrollIntoView) {
      active.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }

  function setScope(scope) {
    if (scope !== 'all' && !byId(scope)) scope = 'all';
    var arr = seqFor(scope);
    if (!arr.length) return;
    var keep = state.scope === scope ? idxOfAnchor(arr) : -1;
    state.scope = scope;
    if (keep >= 0) {
      // staying in the same scope: keep the current question
    } else if (state.anchor && idxOfAnchor(arr) >= 0) {
      // switching scope but the current question is inside it: keep it
    } else {
      state.anchor = firstUnanswered(scope) || arr[0];
    }
    save();
    renderScopeBar();
    renderQuiz(true);
  }

  /* ---------------- quiz ---------------- */

  function renderStudy(q, chosen) {
    if (chosen === undefined) {
      el.study.hidden = true;
      el.terms.innerHTML = '';
      el.explain.textContent = '';
      return;
    }
    el.terms.innerHTML = '';
    (q.terms || []).forEach(function (pair) {
      var li = document.createElement('li');
      var en = document.createElement('span');
      en.className = 'term-en';
      en.dir = 'ltr';
      en.textContent = pair[0];
      var eq = document.createElement('span');
      eq.className = 'term-eq';
      eq.textContent = '=';
      var ar = document.createElement('span');
      ar.className = 'term-ar';
      ar.textContent = pair[1];
      li.appendChild(en);
      li.appendChild(eq);
      li.appendChild(ar);
      el.terms.appendChild(li);
    });
    el.explain.textContent = q.explain || '';
    el.study.hidden = !(q.terms && q.terms.length) && !q.explain;
  }

  function renderQuiz(scrollTop) {
    state.view = 'quiz';
    el.quizView.hidden = false;
    el.mistakesView.hidden = true;
    el.navbar.style.display = '';
    el.scopeBar.hidden = false;
    setTabs('quiz');

    var arr = seqFor(state.scope);
    if (!arr.length) { state.scope = 'all'; arr = seqFor('all'); }

    var idx = idxOfAnchor(arr);
    if (idx < 0) { state.anchor = firstUnanswered(state.scope) || arr[0]; idx = idxOfAnchor(arr); }
    if (idx < 0) idx = 0;

    var it = arr[idx];
    var sec = byId(it.s);
    var q = sec.q[it.qi];
    var chosen = chosenOf(it);
    var st = statsFor(state.scope);

    el.qChip.textContent = 'Q' + q.n;
    el.qLec.textContent = 'الجزء ' + sec.num;
    el.qPos.textContent = (idx + 1) + ' / ' + arr.length;

    el.qText.innerHTML = q.q;

    el.counter.textContent = 'سؤال ' + (idx + 1) + ' من ' + arr.length;
    el.answered.textContent = st.ans + ' مُجاب · ' + st.corr + ' صح';
    setProgress(st.ans, st.total);

    el.options.innerHTML = '';
    currentOpts = [];
    var ord = optOrder[it.s + ':' + it.qi] || q.o.map(function (_, k) { return k; });
    var correctPos = ord.indexOf(q.a);
    if (correctPos < 0) correctPos = q.a;

    ord.forEach(function (k, pos) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt';

      var ol = document.createElement('span');
      ol.className = 'ol';
      ol.textContent = label(pos);

      var ot = document.createElement('span');
      ot.className = 'ot';
      ot.innerHTML = q.o[k];

      var mark = document.createElement('span');
      mark.className = 'mark';
      mark.setAttribute('aria-hidden', 'true');

      b.appendChild(ol);
      b.appendChild(ot);
      b.appendChild(mark);

      if (chosen === undefined) {
        b.addEventListener('click', function () { choose(k); });
      } else {
        b.disabled = true;
        if (k === q.a) { b.classList.add('correct'); mark.textContent = '✓'; }
        if (k === chosen && chosen !== q.a) { b.classList.add('wrong'); mark.textContent = '✕'; }
      }

      currentOpts.push({ btn: b, k: k, mark: mark, isCorrect: k === q.a });
      el.options.appendChild(b);
    });

    paintFeedback(q, chosen, correctPos);

    if (q.ex) {
      el.qEx.hidden = false;
      el.qEx.textContent = q.ex;
    } else {
      el.qEx.hidden = true;
      el.qEx.textContent = '';
    }

    if (q.dup) {
      el.qDup.hidden = false;
      el.qDup.textContent = 'سؤال مكرر في البنك الأصلي — زي Q' + q.dup;
    } else {
      el.qDup.hidden = true;
      el.qDup.textContent = '';
    }

    renderStudy(q, chosen);

    var last = idx === arr.length - 1;
    el.prev.disabled = idx === 0;
    el.next.disabled = false;
    el.next.textContent = last ? 'راجع أخطاءك' : 'التالي';
    el.next.classList.toggle('is-finish', last && chosen !== undefined);

    // re-run the entry animation so every new question slides in
    el.qCard.classList.remove('is-enter');
    el.options.classList.remove('is-enter');
    void el.qCard.offsetWidth;
    el.qCard.classList.add('is-enter');
    el.options.classList.add('is-enter');

    updateBadge();
    if (scrollTop) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function paintFeedback(q, chosen, correctPos) {
    if (chosen === undefined) {
      el.feedback.textContent = 'اختر الإجابة الصحيحة';
      el.feedback.className = 'feedback muted';
    } else if (chosen === q.a) {
      el.feedback.textContent = 'إجابة صحيحة ✓';
      el.feedback.className = 'feedback ok';
    } else {
      el.feedback.className = 'feedback no';
      el.feedback.innerHTML = 'إجابة خاطئة · الصح <span class="en">' +
        label(correctPos) + ' ' + q.o[q.a] + '</span>';
    }
  }

  function choose(k) {
    var arr = seqFor(state.scope);
    var idx = idxOfAnchor(arr);
    if (idx < 0) return;
    var it = arr[idx];
    if (isAnswered(it)) return;

    if (!state.answers[it.s]) state.answers[it.s] = {};
    state.answers[it.s][it.qi] = k;
    save();

    var sec = byId(it.s), q = sec.q[it.qi];
    var ord = optOrder[it.s + ':' + it.qi] || q.o.map(function (_, oi) { return oi; });
    var correctPos = ord.indexOf(q.a);
    if (correctPos < 0) correctPos = q.a;

    currentOpts.forEach(function (o) {
      o.btn.disabled = true;
      o.btn.classList.remove('correct', 'wrong');
      if (o.isCorrect) { o.btn.classList.add('correct'); o.mark.textContent = '✓'; }
      if (o.k === k && k !== q.a) { o.btn.classList.add('wrong'); o.mark.textContent = '✕'; }
    });

    paintFeedback(q, k, correctPos);
    renderStudy(q, k);

    var st = statsFor(state.scope);
    el.answered.textContent = st.ans + ' مُجاب · ' + st.corr + ' صح';
    setProgress(st.ans, st.total);

    var last = idx === arr.length - 1;
    el.next.classList.toggle('is-finish', last);
    if (last && st.ans === st.total) toast('خلصت كل الأسئلة في النطاق ده · راجع أخطاءك');

    updateBadge();
  }

  function step(delta) {
    var arr = seqFor(state.scope);
    var idx = idxOfAnchor(arr);
    if (idx < 0) idx = 0;
    var next = clamp(idx + delta, 0, arr.length - 1);
    if (next === idx) return;
    state.anchor = { s: arr[next].s, qi: arr[next].qi };
    save();
    renderQuiz(true);
  }

  function nextAction() {
    var arr = seqFor(state.scope);
    var idx = idxOfAnchor(arr);
    if (idx === arr.length - 1) { renderMistakes(); return; }
    step(1);
  }

  /* ---------------- mistakes ---------------- */

  function renderMistakes() {
    state.view = 'mistakes';
    el.quizView.hidden = true;
    el.mistakesView.hidden = false;
    el.navbar.style.display = 'none';
    el.scopeBar.hidden = true;
    setTabs('mistakes');

    var all = allStats();
    el.counter.textContent = 'الأخطاء: ' + totalWrong();
    el.answered.textContent = all.ans + ' مُجاب · ' + all.corr + ' صح';
    setProgress(all.ans, all.total);

    el.mistakeFilters.innerHTML = '';
    el.mistakeFilters.appendChild(chip('الكل (' + totalWrong() + ')', state.mFilter === 'all', function () {
      state.mFilter = 'all'; renderMistakes();
    }));
    SECS.forEach(function (sec) {
      var n = wrongItems(sec.id).length;
      el.mistakeFilters.appendChild(chip('الجزء ' + sec.num + ' (' + n + ')', state.mFilter === sec.id, function () {
        state.mFilter = sec.id; renderMistakes();
      }));
    });

    var items = wrongItems(state.mFilter === 'all' ? 'all' : state.mFilter);
    el.mistakesSummary.textContent = items.length
      ? 'أخطأت في ' + items.length + ' سؤال. اضغط على أي سؤال ترجع له.'
      : 'مفيش أخطاء لحد الآن.';

    el.mistakesList.innerHTML = '';

    if (!items.length) {
      var p = document.createElement('p');
      p.className = 'empty';
      p.textContent = 'أكمل الأسئلة، وكل سؤال تخطئ فيه هيظهر هنا مع إجابتك والإجابة الصحيحة.';
      el.mistakesList.appendChild(p);
      updateBadge();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    var lastGroup = null;
    items.forEach(function (it) {
      if (state.mFilter === 'all' && lastGroup !== it.s) {
        var g = document.createElement('div');
        g.className = 'm-group';
        var gt = document.createElement('strong');
        gt.textContent = 'الجزء ' + it.sec.num;
        var gn = document.createElement('span');
        gn.textContent = wrongItems(it.s).length + ' خطأ من ' + it.sec.q.length;
        g.appendChild(gt);
        g.appendChild(gn);
        el.mistakesList.appendChild(g);
        lastGroup = it.s;
      }

      var card = document.createElement('div');
      card.className = 'm-card';
      var body = document.createElement('div');
      body.className = 'm-body';

      var t = document.createElement('div');
      t.className = 'm-title';
      var src = document.createElement('bdi');
      src.setAttribute('dir', 'ltr');
      src.textContent = 'Q' + it.q.n + ' · الجزء ' + it.sec.num;
      t.appendChild(src);

      var qt = document.createElement('p');
      qt.className = 'm-q';
      qt.innerHTML = it.q.q;

      var c = document.createElement('div');
      c.className = 'm-chosen';
      c.innerHTML = 'اخترت <span class="en">' + it.q.o[it.chosen] + '</span>';

      var r = document.createElement('div');
      r.className = 'm-right';
      r.innerHTML = 'الصح <span class="en">' + it.q.o[it.q.a] + '</span>';

      body.appendChild(t);
      body.appendChild(qt);
      body.appendChild(c);
      body.appendChild(r);
      if (it.q.dup) {
        var du = document.createElement('div');
        du.className = 'm-dup';
        du.textContent = 'سؤال مكرر في البنك الأصلي — زي Q' + it.q.dup;
        body.appendChild(du);
      }
      if (it.q.terms && it.q.terms.length) {
        var mt = document.createElement('div');
        mt.className = 'm-terms';
        mt.textContent = it.q.terms.map(function (p) { return p[0] + ' = ' + p[1]; }).join(' · ');
        body.appendChild(mt);
      }
      if (it.q.explain) {
        var mex = document.createElement('div');
        mex.className = 'm-explain';
        mex.textContent = it.q.explain;
        body.appendChild(mex);
      }
      if (it.q.ex) {
        var ex = document.createElement('div');
        ex.className = 'm-ex';
        ex.textContent = it.q.ex;
        body.appendChild(ex);
      }

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'm-jump';
      btn.textContent = 'اذهب إلى السؤال';
      btn.addEventListener('click', function () { jumpTo(it.s, it.qi); });
      body.appendChild(btn);

      card.appendChild(body);
      el.mistakesList.appendChild(card);
    });

    updateBadge();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function jumpTo(secId, qi) {
    state.anchor = { s: secId, qi: qi };
    save();
    renderQuiz(true);
  }

  /* ---------------- modals ---------------- */

  function openModal() { el.modal.hidden = false; lockScroll(true); }
  function closeModal() { el.modal.hidden = true; lockScroll(false); }

  function introSeen() {
    try { return localStorage.getItem(INTRO_KEY) === '1'; } catch (e) { return false; }
  }

  function openIntro() {
    el.intro.hidden = false;
    lockScroll(true);
    if (el.introOk && el.introOk.focus) el.introOk.focus();
  }

  function closeIntro() {
    el.intro.hidden = true;
    lockScroll(false);
    try { localStorage.setItem(INTRO_KEY, '1'); } catch (e) {}
  }

  function openAbout() { el.about.hidden = false; lockScroll(true); }
  function closeAbout() { el.about.hidden = true; lockScroll(false); }

  function clearAll() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    state.answers = {};
    state.anchor = null;
    state.scope = 'all';
    state.mFilter = 'all';
    closeModal();
    renderScopeBar();
    renderQuiz(true);
    toast('تم مسح كل البيانات');
  }

  /* ---------------- wiring ---------------- */

  el.prev.addEventListener('click', function () { step(-1); });
  el.next.addEventListener('click', nextAction);

  el.tabQuiz.addEventListener('click', function () {
    renderQuiz(true);
  });
  el.tabMistakes.addEventListener('click', function () {
    renderMistakes();
  });

  el.clearBtn.addEventListener('click', openModal);
  el.clearBtnMistakes.addEventListener('click', openModal);
  el.cancelClear.addEventListener('click', closeModal);
  el.confirmClear.addEventListener('click', clearAll);
  el.modal.addEventListener('click', function (e) { if (e.target === el.modal) closeModal(); });

  el.aboutBtn.addEventListener('click', openAbout);
  el.aboutBtnMistakes.addEventListener('click', openAbout);
  el.aboutClose.addEventListener('click', closeAbout);
  el.about.addEventListener('click', function (e) { if (e.target === el.about) closeAbout(); });
  el.aboutShowIntro.addEventListener('click', function () { closeAbout(); openIntro(); });

  el.introOk.addEventListener('click', closeIntro);
  el.intro.addEventListener('click', function (e) { if (e.target === el.intro) closeIntro(); });

  document.addEventListener('keydown', function (e) {
    if (!el.intro.hidden) { if (e.key === 'Escape') closeIntro(); return; }
    if (!el.about.hidden) { if (e.key === 'Escape') closeAbout(); return; }
    if (!el.modal.hidden) { if (e.key === 'Escape') closeModal(); return; }
    if (state.view !== 'quiz') return;
    if (e.key === 'ArrowLeft') nextAction();
    if (e.key === 'ArrowRight') step(-1);
  });

  buildShuffles();
  load();
  renderScopeBar();
  renderQuiz(false);
  if (!introSeen()) openIntro();
})();
