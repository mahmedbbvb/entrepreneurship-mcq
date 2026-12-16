(function () {
  'use strict';

  var SECS = window.APP_DATA.sections;
  var KEY = 'entrepreneurship-mcq-v1';
  var INTRO_KEY = 'entrepreneurship-mcq-intro-v1';

  var state = {
    view: 'home',
    sec: null,
    lastSec: null,
    answers: {},   // { secId: { questionIndex: chosenOptionIndex } }
    cur: {},       // { secId: questionIndex }
    filter: 'all'
  };

  // Per page load: shuffled question order inside each part, and shuffled
  // option order inside each question. Answers are stored against the original
  // indexes, so reshuffling never moves an answer to another question.
  var viewOrder = {};
  var optOrder = {};

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function buildShuffles() {
    SECS.forEach(function (s) {
      var idx = [];
      for (var i = 0; i < s.q.length; i++) idx.push(i);
      viewOrder[s.id] = shuffle(idx);
      s.q.forEach(function (q, qi) {
        var oi = [];
        for (var k = 0; k < q.o.length; k++) oi.push(k);
        optOrder[s.id + ':' + qi] = shuffle(oi);
      });
    });
  }

  var el = {
    tabHome: document.getElementById('tabHome'),
    tabQuiz: document.getElementById('tabQuiz'),
    tabMistakes: document.getElementById('tabMistakes'),
    badge: document.getElementById('mistakeBadge'),
    counter: document.getElementById('counter'),
    answered: document.getElementById('answeredCount'),
    progress: document.getElementById('progressFill'),
    homeView: document.getElementById('homeView'),
    homeSummary: document.getElementById('homeSummary'),
    lectureList: document.getElementById('lectureList'),
    quizView: document.getElementById('quizView'),
    qChip: document.getElementById('qChip'),
    qLec: document.getElementById('qLec'),
    qPos: document.getElementById('qPos'),
    qText: document.getElementById('qText'),
    options: document.getElementById('options'),
    feedback: document.getElementById('feedback'),
    qEx: document.getElementById('qEx'),
    mistakesView: document.getElementById('mistakesView'),
    mistakesSummary: document.getElementById('mistakesSummary'),
    mistakeFilters: document.getElementById('mistakeFilters'),
    mistakesList: document.getElementById('mistakesList'),
    navbar: document.getElementById('navbar'),
    prev: document.getElementById('prevBtn'),
    next: document.getElementById('nextBtn'),
    aboutBtn: document.getElementById('aboutBtn'),
    aboutBtnHome: document.getElementById('aboutBtnHome'),
    clearBtn: document.getElementById('clearBtn'),
    clearBtnHome: document.getElementById('clearBtnHome'),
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

  function shortName(sec) { return 'P' + sec.num; }

  function label(i) { return 'abcd'.charAt(i) + ')'; }

  function ansOf(sec) { return state.answers[sec.id] || {}; }

  function posOf(sec, qi) {
    var o = viewOrder[sec.id];
    for (var i = 0; i < o.length; i++) { if (o[i] === qi) return i; }
    return 0;
  }

  function answeredCount(sec) {
    var a = ansOf(sec), n = 0, k;
    for (k in a) { if (Object.prototype.hasOwnProperty.call(a, k)) n++; }
    return n;
  }

  function correctCount(sec) {
    var a = ansOf(sec), n = 0, k;
    for (k in a) {
      if (!Object.prototype.hasOwnProperty.call(a, k)) continue;
      var q = sec.q[+k];
      if (q && a[k] === q.a) n++;
    }
    return n;
  }

  function wrongItems(sec) {
    var a = ansOf(sec), out = [];
    sec.q.forEach(function (q, i) {
      var chosen = a[i];
      if (chosen !== undefined && chosen !== null && chosen !== q.a) {
        out.push({ sec: sec, idx: i, q: q, chosen: chosen });
      }
    });
    return out;
  }

  function totalQuestions() {
    var n = 0;
    SECS.forEach(function (s) { n += s.q.length; });
    return n;
  }

  function totalAnswered() {
    var n = 0;
    SECS.forEach(function (s) { n += answeredCount(s); });
    return n;
  }

  function totalCorrect() {
    var n = 0;
    SECS.forEach(function (s) { n += correctCount(s); });
    return n;
  }

  function totalWrong() {
    var n = 0;
    SECS.forEach(function (s) { n += wrongItems(s).length; });
    return n;
  }

  /* ---------------- storage ---------------- */

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        v: 1, answers: state.answers, cur: state.cur, lastSec: state.lastSec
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

    if (p.cur && typeof p.cur === 'object') {
      SECS.forEach(function (sec) {
        var c = p.cur[sec.id];
        if (typeof c === 'number' && isFinite(c)) {
          state.cur[sec.id] = clamp(Math.floor(c), 0, sec.q.length - 1);
        }
      });
    }

    if (typeof p.lastSec === 'string' && byId(p.lastSec)) state.lastSec = p.lastSec;
  }

  /* ---------------- shared bits ---------------- */

  var toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2200);
  }

  function lockScroll(on) { document.body.classList.toggle('is-locked', on); }

  function updateBadge() {
    var n = totalWrong();
    el.badge.textContent = String(n);
    el.badge.style.display = n ? '' : 'none';
  }

  function setTabs(active) {
    el.tabHome.classList.toggle('is-active', active === 'home');
    el.tabQuiz.classList.toggle('is-active', active === 'quiz');
    el.tabMistakes.classList.toggle('is-active', active === 'mistakes');
  }

  /* ---------------- home ---------------- */

  function renderHome() {
    state.view = 'home';
    el.homeView.hidden = false;
    el.quizView.hidden = true;
    el.mistakesView.hidden = true;
    el.navbar.style.display = 'none';
    setTabs('home');

    var total = totalQuestions();
    var ans = totalAnswered();
    var corr = totalCorrect();
    el.counter.textContent = SECS.length + ' أجزاء · ' + total + ' سؤال';
    el.answered.textContent = ans + ' مُجاب · ' + corr + ' صح';
    el.progress.style.width = (total ? (ans / total) * 100 : 0) + '%';
    el.homeSummary.textContent = ans
      ? 'كمّلت ' + ans + ' من ' + total + ' سؤال. اضغط على أي جزء تكملها.'
      : 'اختار جزء وابدأ. الترتيب بيتغيّر كل مرة، وإجاباتك بتتحفظ لوحدها على الجهاز.';

    el.lectureList.innerHTML = '';
    SECS.forEach(function (sec) {
      var n = sec.q.length;
      var a = answeredCount(sec);
      var w = wrongItems(sec).length;
      var cur = state.cur[sec.id] || 0;

      var card = document.createElement('div');
      card.className = 'lec';

      var main = document.createElement('button');
      main.type = 'button';
      main.className = 'lec-main';

      var top = document.createElement('span');
      top.className = 'lec-top';
      var title = document.createElement('span');
      title.className = 'lec-title';
      title.appendChild(document.createTextNode('الجزء '));
      var num = document.createElement('bdi');
      num.setAttribute('dir', 'ltr');
      num.textContent = sec.num;
      title.appendChild(num);
      title.appendChild(document.createTextNode(': ' + sec.name));
      var count = document.createElement('span');
      count.className = 'lec-count';
      count.textContent = n + ' سؤال';
      top.appendChild(title);
      top.appendChild(count);
      main.appendChild(top);

      var sub = document.createElement('span');
      sub.className = 'lec-sub';
      sub.textContent = sec.sub;
      main.appendChild(sub);

      var bar = document.createElement('span');
      bar.className = 'lec-bar';
      var fill = document.createElement('i');
      fill.style.width = ((a / n) * 100) + '%';
      bar.appendChild(fill);
      main.appendChild(bar);

      var foot = document.createElement('span');
      foot.className = 'lec-foot';
      var prog = document.createElement('span');
      prog.className = 'lec-progress';
      prog.textContent = a + ' من ' + n + ' مُجاب' + (w ? ' · ' + w + ' خطأ' : '');
      var go = document.createElement('span');
      go.className = 'lec-go';
      go.textContent = a === 0 ? 'ابدأ' : (a === n ? 'راجع من الأول' : 'كمّل من سؤال ' + (posOf(sec, cur) + 1));
      foot.appendChild(prog);
      foot.appendChild(go);
      main.appendChild(foot);

      main.addEventListener('click', function () { openSection(sec.id); });
      card.appendChild(main);
      el.lectureList.appendChild(card);
    });

    updateBadge();
    window.scrollTo(0, 0);
  }

  /* ---------------- quiz ---------------- */

  function openSection(id, qi) {
    var sec = byId(id);
    if (!sec) return;
    state.sec = sec.id;
    state.lastSec = sec.id;
    if (typeof qi === 'number') {
      state.cur[sec.id] = clamp(qi, 0, sec.q.length - 1);
    } else if (typeof state.cur[sec.id] !== 'number') {
      state.cur[sec.id] = 0;
    }
    save();
    renderQuiz();
  }

  function renderQuiz() {
    var sec = byId(state.sec);
    if (!sec) { renderHome(); return; }
    state.view = 'quiz';
    el.homeView.hidden = true;
    el.quizView.hidden = false;
    el.mistakesView.hidden = true;
    el.navbar.style.display = '';
    setTabs('quiz');

    var qi = clamp(state.cur[sec.id] || 0, 0, sec.q.length - 1);
    state.cur[sec.id] = qi;
    var q = sec.q[qi];
    var a = ansOf(sec)[qi];
    var pos = posOf(sec, qi);

    el.qChip.textContent = 'Q' + q.n;
    el.qLec.textContent = shortName(sec);
    el.qPos.textContent = (pos + 1) + ' / ' + sec.q.length;

    el.qText.innerHTML = q.q;

    el.counter.textContent = 'السؤال ' + (pos + 1) + ' من ' + sec.q.length;
    el.answered.textContent = answeredCount(sec) + ' مُجاب · ' + correctCount(sec) + ' صح';
    el.progress.style.width = (((pos + 1) / sec.q.length) * 100) + '%';

    el.options.innerHTML = '';
    var ord = optOrder[sec.id + ':' + qi] || q.o.map(function (_, k) { return k; });
    ord.forEach(function (k) {
      var text = q.o[k];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt';
      var ol = document.createElement('span');
      ol.className = 'ol';
      ol.textContent = label(k);
      var ot = document.createElement('span');
      ot.className = 'ot';
      ot.innerHTML = text;
      b.appendChild(ol);
      b.appendChild(ot);
      if (a !== undefined && a !== null) {
        b.disabled = true;
        if (k === q.a) b.classList.add('correct');
        if (k === a && a !== q.a) b.classList.add('wrong');
      } else {
        b.addEventListener('click', function () { choose(k); });
      }
      el.options.appendChild(b);
    });

    if (a === undefined || a === null) {
      el.feedback.textContent = 'اختر الإجابة الصحيحة';
      el.feedback.className = 'feedback muted';
    } else if (a === q.a) {
      el.feedback.textContent = 'إجابة صحيحة ✓';
      el.feedback.className = 'feedback ok';
    } else {
      el.feedback.className = 'feedback no';
      el.feedback.innerHTML = 'إجابة خاطئة · الصح <span class="en">' +
        label(q.a) + ' ' + q.o[q.a] + '</span>';
    }

    if (q.ex) {
      el.qEx.hidden = false;
      el.qEx.textContent = q.ex;
    } else {
      el.qEx.hidden = true;
      el.qEx.textContent = '';
    }

    el.prev.disabled = pos === 0;
    el.next.disabled = pos === sec.q.length - 1;
    el.next.textContent = pos === sec.q.length - 1 ? 'آخر سؤال' : 'التالي';

    updateBadge();
  }

  function choose(k) {
    var sec = byId(state.sec);
    if (!sec) return;
    var qi = state.cur[sec.id] || 0;
    if (ansOf(sec)[qi] !== undefined) return;
    if (!state.answers[sec.id]) state.answers[sec.id] = {};
    state.answers[sec.id][qi] = k;
    save();
    renderQuiz();
  }

  function step(delta) {
    var sec = byId(state.sec);
    if (!sec) return;
    var qi = state.cur[sec.id] || 0;
    var pos = clamp(posOf(sec, qi) + delta, 0, sec.q.length - 1);
    state.cur[sec.id] = viewOrder[sec.id][pos];
    save();
    renderQuiz();
    window.scrollTo(0, 0);
  }

  /* ---------------- mistakes ---------------- */

  function renderMistakes() {
    state.view = 'mistakes';
    el.homeView.hidden = true;
    el.quizView.hidden = true;
    el.mistakesView.hidden = false;
    el.navbar.style.display = 'none';
    setTabs('mistakes');

    var scope = state.filter === 'all' ? SECS : [byId(state.filter)].filter(Boolean);
    if (!scope.length) { state.filter = 'all'; scope = SECS; }

    el.mistakeFilters.innerHTML = '';
    var allChip = document.createElement('button');
    allChip.type = 'button';
    allChip.className = 'chip' + (state.filter === 'all' ? ' is-active' : '');
    allChip.textContent = 'الكل (' + totalWrong() + ')';
    allChip.addEventListener('click', function () { state.filter = 'all'; renderMistakes(); });
    el.mistakeFilters.appendChild(allChip);

    SECS.forEach(function (sec) {
      var c = document.createElement('button');
      c.type = 'button';
      c.className = 'chip' + (state.filter === sec.id ? ' is-active' : '');
      c.textContent = shortName(sec) + ' (' + wrongItems(sec).length + ')';
      c.addEventListener('click', function () { state.filter = sec.id; renderMistakes(); });
      el.mistakeFilters.appendChild(c);
    });

    var items = [];
    scope.forEach(function (sec) {
      wrongItems(sec).forEach(function (it) { items.push(it); });
    });

    var scopeQuestions = 0;
    var scopeAnswered = 0;
    scope.forEach(function (sec) { scopeQuestions += sec.q.length; scopeAnswered += answeredCount(sec); });
    el.progress.style.width = (scopeQuestions ? (scopeAnswered / scopeQuestions) * 100 : 0) + '%';

    el.counter.textContent = 'الأخطاء: ' + items.length;
    el.answered.textContent = state.filter === 'all'
      ? 'كل الأجزاء'
      : 'الجزء ' + byId(state.filter).num + ' · ' + byId(state.filter).name;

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
      window.scrollTo(0, 0);
      return;
    }

    var lastGroup = null;
    items.forEach(function (it) {
      if (state.filter === 'all' && lastGroup !== it.sec.id) {
        var g = document.createElement('div');
        g.className = 'm-group';
        var gt = document.createElement('strong');
        gt.textContent = 'الجزء ' + it.sec.num + ': ' + it.sec.name;
        var gn = document.createElement('span');
        gn.textContent = wrongItems(it.sec).length + ' خطأ من ' + it.sec.q.length;
        g.appendChild(gt);
        g.appendChild(gn);
        el.mistakesList.appendChild(g);
        lastGroup = it.sec.id;
      }

      var card = document.createElement('div');
      card.className = 'm-card';
      var body = document.createElement('div');
      body.className = 'm-body';

      var t = document.createElement('div');
      t.className = 'm-title';
      t.appendChild(document.createTextNode('سؤال ' + (it.idx + 1) + ' من ' + it.sec.q.length + ' · '));
      var src = document.createElement('bdi');
      src.setAttribute('dir', 'ltr');
      src.textContent = 'Q' + it.q.n + ' · ' + shortName(it.sec);
      t.appendChild(src);

      var qt = document.createElement('p');
      qt.className = 'm-q';
      qt.innerHTML = it.q.q;

      var c = document.createElement('div');
      c.className = 'm-chosen';
      c.innerHTML = 'اخترت <span class="en">' + label(it.chosen) + ' ' +
        it.q.o[it.chosen] + '</span>';

      var r = document.createElement('div');
      r.className = 'm-right';
      r.innerHTML = 'الصح <span class="en">' + label(it.q.a) + ' ' +
        it.q.o[it.q.a] + '</span>';

      body.appendChild(t);
      body.appendChild(qt);
      body.appendChild(c);
      body.appendChild(r);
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
      btn.addEventListener('click', function () { openSection(it.sec.id, it.idx); });
      body.appendChild(btn);

      card.appendChild(body);
      el.mistakesList.appendChild(card);
    });

    updateBadge();
    window.scrollTo(0, 0);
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
    state.cur = {};
    state.lastSec = null;
    state.sec = null;
    state.filter = 'all';
    closeModal();
    renderHome();
    toast('تم مسح كل البيانات');
  }

  /* ---------------- wiring ---------------- */

  el.prev.addEventListener('click', function () { step(-1); });
  el.next.addEventListener('click', function () { step(1); });

  el.tabHome.addEventListener('click', function () { renderHome(); });
  el.tabQuiz.addEventListener('click', function () {
    if (state.view === 'quiz' && state.sec) renderQuiz();
    else openSection(state.lastSec || SECS[0].id);
  });
  el.tabMistakes.addEventListener('click', function () {
    state.filter = (state.view === 'quiz' && state.sec) ? state.sec : 'all';
    renderMistakes();
  });

  el.clearBtn.addEventListener('click', openModal);
  el.clearBtnHome.addEventListener('click', openModal);
  el.cancelClear.addEventListener('click', closeModal);
  el.confirmClear.addEventListener('click', clearAll);
  el.modal.addEventListener('click', function (e) { if (e.target === el.modal) closeModal(); });

  el.aboutBtn.addEventListener('click', openAbout);
  el.aboutBtnHome.addEventListener('click', openAbout);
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
    if (e.key === 'ArrowLeft') el.next.click();
    if (e.key === 'ArrowRight') el.prev.click();
  });

  buildShuffles();
  load();
  if (state.lastSec) openSection(state.lastSec);
  else renderHome();
  if (!introSeen()) openIntro();
})();
