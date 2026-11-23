(() => {
  const {
    studentProfile,
    SUBJECT_TEMPLATES,
    subjectColors,
    escapeHtml,
    normalize,
  } = window.DEMO;
  const STORE = window.APP_STORE;
  let storeState = STORE.get();

  const TYPE_LABELS = {
    SINGLE_CHOICE: "单选",
    MULTIPLE_CHOICE: "多选",
    TRUE_FALSE: "判断",
    FILL_BLANK: "填空",
  };
  const BLANK_RE = /_{4}|\{\{[\d]+\}\}/g;

  // ── 跨端统一状态代理（teacher <-> admin <-> student 共享 localStorage） ──
  const state = {
    get exams() { return storeState.studentExams; },
    set exams(v) { storeState.studentExams = v; },
    get practiceMeta() { return storeState.studentPracticeMeta; },
    get wrongGroups() { return storeState.wrongGroups; },
    set wrongGroups(v) { storeState.wrongGroups = v; },
    get attempts() { return storeState.studentAttempts; },
  };
  function saveState() {
    STORE.save();
  }
  function resetState() {
    storeState = STORE.reset();
  }

  function toast(msg) {
    document.querySelector(".stu-toast")?.remove();
    const el = document.createElement("div");
    el.className = "stu-toast";
    el.textContent = msg;
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 2200);
  }

  function initRoleSwitchButton() {
    const btn = document.getElementById("openRoleSwitchBtn");
    if (!btn) return;
    btn.addEventListener("click", () => {
      let dlg = document.getElementById("stuRoleSwitchDialog");
      if (!dlg) {
        dlg = document.createElement("dialog");
        dlg.className = "sheet-dialog";
        dlg.id = "stuRoleSwitchDialog";
        dlg.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
            <strong style="font-size:16px">切换演示视角</strong>
            <button class="stu-icon-back" type="button" id="closeRoleSwitchDlg" style="width:30px;height:30px">✕</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            <a class="stu-btn outline" href="./teacher-dashboard.html">进入教师端工作台（陈瑜）</a>
            <a class="stu-btn outline" href="./exam-management.html">查看教师端考试与成绩统计</a>
            <a class="stu-btn outline" href="./admin-dashboard.html">进入超管控制台</a>
            <a class="stu-btn outline" href="./index.html" style="color:var(--stu-muted)">返回入口总览页</a>
          </div>
        `;
        document.body.appendChild(dlg);
        document.getElementById("closeRoleSwitchDlg").addEventListener("click", () => dlg.close());
        dlg.addEventListener("click", (ev) => { if (ev.target === dlg) dlg.close(); });
      }
      dlg.showModal();
    });
  }
  initRoleSwitchButton();

  // ── Shared Icons（1:1 复刻 src/components/student/*） ──
  const ICONS = {
    q: '<svg width="13" height="13" fill="currentColor" viewBox="0 0 16 16"><path d="M2.5 3a.5.5 0 0 0 0 1h11a.5.5 0 0 0 0-1h-11zm0 4a.5.5 0 0 0 0 1h11a.5.5 0 0 0 0-1h-11zm0 4a.5.5 0 0 0 0 1h6a.5.5 0 0 0 0-1h-6z"/></svg>',
    cal: '<svg width="13" height="13" fill="currentColor" viewBox="0 0 16 16"><path d="M3.5 0a.5.5 0 0 1 .5.5V1h8V.5a.5.5 0 0 1 1 0V1h1a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2h1V.5a.5.5 0 0 1 .5-.5zM1 4v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V4H1z"/></svg>',
    timer: '<svg width="13" height="13" fill="currentColor" viewBox="0 0 16 16"><path d="M8 3.5a.5.5 0 0 0-1 0V9a.5.5 0 0 0 .252.434l3.5 2a.5.5 0 0 0 .496-.868L8 8.71V3.5z"/><path d="M8 16A8 8 0 1 0 8 0a8 8 0 0 0 0 16zm7-8A7 7 0 1 1 1 8a7 7 0 0 1 14 0z"/></svg>',
    check: '<svg width="13" height="13" fill="currentColor" viewBox="0 0 16 16"><path d="M8 15A7 7 0 1 0 8 1a7 7 0 0 0 0 14zm0 1A8 8 0 1 1 8 0a8 8 0 0 1 0 16z"/><path d="M10.97 4.97a.235.235 0 0 1 .02-.022c.183-.183.5-.03.457.212a.234.234 0 0 1-.06.114l-3.71 5.19a.5.5 0 0 1-.723.024L5.169 8.616a.5.5 0 0 1 .707-.707l1.586 1.586 3.508-4.525z"/></svg>',
    repeat: '<svg width="13" height="13" fill="currentColor" viewBox="0 0 16 16"><path d="M11.534 7h3.932a.25.25 0 0 1 .192.41l-1.966 2.36a.25.25 0 0 1-.384 0l-1.966-2.36a.25.25 0 0 1 .192-.41zm-11 2h3.932a.25.25 0 0 0 .192-.41L2.692 6.23a.25.25 0 0 0-.384 0L.342 8.59A.25.25 0 0 0 .534 9z"/><path fill-rule="evenodd" d="M8 3c-1.552 0-2.94.707-3.857 1.818a.5.5 0 1 1-.771-.636A6.002 6.002 0 0 1 13.917 7H12.9A5.002 5.002 0 0 0 8 3zM3.1 9a5.002 5.002 0 0 0 8.757 2.182.5.5 0 1 1 .771.636A6.002 6.002 0 0 1 2.083 9H3.1z"/></svg>',
    search: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#717786" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
    chevRight: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#c1c6d7" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
    chevDown: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
    tick: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  };

  // ── 复用自定义下拉组件（替代原生 <select>） ──
  let activeSelectCtrl = null;

  function renderStuSelectTrigger({ id, label, valueText }) {
    return `
      <button class="stu-select-trigger" type="button" id="${escapeHtml(id)}" aria-haspopup="listbox" aria-expanded="false" aria-label="${escapeHtml(label)}">
        <span class="stu-select-value">${escapeHtml(valueText)}</span>
        ${ICONS.chevDown}
      </button>
    `;
  }

  function closeStuSelectPopover() {
    const pop = document.getElementById("stuSelectPopover");
    if (pop) pop.hidden = true;
    if (activeSelectCtrl?.trigger) {
      activeSelectCtrl.trigger.setAttribute("aria-expanded", "false");
    }
    activeSelectCtrl = null;
  }

  function openStuSelectPopover(triggerEl, options, currentValue, onSelect) {
    const pop = document.getElementById("stuSelectPopover");
    if (!pop || !triggerEl) return;
    if (activeSelectCtrl && activeSelectCtrl.trigger === triggerEl && !pop.hidden) {
      closeStuSelectPopover();
      return;
    }
    closeStuSelectPopover();

    activeSelectCtrl = { trigger: triggerEl, onSelect };
    triggerEl.setAttribute("aria-expanded", "true");
    pop.innerHTML = options.map((opt) => {
      const selected = String(opt.value) === String(currentValue);
      return `
        <button class="stu-select-option${selected ? " active" : ""}" type="button" role="option" aria-selected="${selected}" data-stu-opt-val="${escapeHtml(opt.value)}">
          <span class="stu-select-opt-label">${escapeHtml(opt.label)}</span>
          ${opt.meta != null ? `<span class="stu-select-opt-meta">${escapeHtml(String(opt.meta))}</span>` : ""}
          ${selected ? `<span class="stu-select-check">${ICONS.tick}</span>` : ""}
        </button>
      `;
    }).join("");

    const rect = triggerEl.getBoundingClientRect();
    const width = Math.min(window.innerWidth - 24, Math.max(rect.width, 180));
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    pop.style.width = `${width}px`;
    pop.style.left = `${left}px`;
    pop.hidden = false;

    const popH = Math.min(pop.scrollHeight, 300);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const top = spaceBelow >= Math.min(popH, 160) || spaceBelow >= rect.top - 12
      ? Math.min(window.innerHeight - popH - 12, rect.bottom + 6)
      : Math.max(12, rect.top - popH - 6);
    pop.style.top = `${Math.max(12, top)}px`;
  }

  document.addEventListener("click", (e) => {
    const pop = document.getElementById("stuSelectPopover");
    if (!pop || pop.hidden || !activeSelectCtrl) return;
    const optBtn = e.target.closest("[data-stu-opt-val]");
    if (optBtn && pop.contains(optBtn)) {
      const val = optBtn.dataset.stuOptVal;
      const cb = activeSelectCtrl.onSelect;
      closeStuSelectPopover();
      cb?.(val);
      return;
    }
    if (activeSelectCtrl.trigger.contains(e.target) || pop.contains(e.target)) return;
    closeStuSelectPopover();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeStuSelectPopover();
  });
  window.addEventListener("resize", closeStuSelectPopover);

  function tabIcon(type, active) {
    const color = active ? "#007aff" : "#6b7280";
    if (type === "practice") {
      return active
        ? `<svg width="22" height="22" viewBox="0 0 24 24" fill="${color}"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>`
        : `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`;
    }
    if (type === "bookmark") {
      return `<svg width="22" height="22" viewBox="0 0 24 24" fill="${active ? color : "none"}" stroke="${active ? "none" : color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`;
    }
    return `<svg width="22" height="22" viewBox="0 0 24 24" fill="${active ? color : "none"}" stroke="${active ? "none" : color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
  }

  function renderTabBar(activeKey) {
    const bar = document.getElementById("stuTabBar");
    if (!bar) return;
    const tabs = [
      { key: "home", label: "练习", href: "./student-home.html", icon: "practice" },
      { key: "wrong", label: "错题本", href: "./student-wrong.html", icon: "bookmark" },
      { key: "me", label: "我的", href: "./student-me.html", icon: "person" },
    ];
    bar.innerHTML = tabs.map((t) => {
      const act = t.key === activeKey;
      return `
        <a class="stu-tab-link${act ? " active" : ""}" href="${t.href}">
          ${tabIcon(t.icon, act)}
          <span>${t.label}</span>
        </a>
      `;
    }).join("");
  }

  // ── Shared Exam/Question Grading & Formatting Helpers ──
  function countBlanks(stem) {
    return (String(stem).match(BLANK_RE) || []).length;
  }

  function hasValidAnswer(q, chosen) {
    if (!Array.isArray(chosen) || chosen.length === 0) return false;
    if (q.type === "FILL_BLANK") return chosen.some((v) => String(v || "").trim() !== "");
    return true;
  }

  function gradeQuestion(q, chosen) {
    if (!Array.isArray(chosen) || !chosen.length) return false;
    if (q.type === "FILL_BLANK") {
      const blanks = Array.isArray(q.answer) ? q.answer : [];
      if (blanks.length === 0) return false;
      return blanks.every((aliases, idx) => {
        const userVal = normalize(chosen[idx] || "");
        if (!userVal) return false;
        return aliases.some((a) => normalize(a) === userVal);
      });
    }
    const ansSet = new Set((q.answer || []).map((x) => String(x).toUpperCase()));
    const chSet = new Set(chosen.map((x) => String(x).toUpperCase()));
    return ansSet.size === chSet.size && [...ansSet].every((x) => chSet.has(x));
  }

  function formatAnswerText(q) {
    if (q.type === "FILL_BLANK") {
      return (q.answer || []).map((a, i) => `空${i + 1}: ${a[0]}`).join("，");
    }
    if (q.type === "TRUE_FALSE") {
      return q.answer?.[0] === "T" ? "正确" : "错误";
    }
    return (q.answer || []).join("、");
  }

  function formatChosenText(q, chosen) {
    if (!hasValidAnswer(q, chosen)) return "未作答";
    if (q.type === "FILL_BLANK") {
      return chosen.map((s, i) => `空${i + 1}: ${s || "（未填）"}`).join("，");
    }
    if (q.type === "TRUE_FALSE") {
      return chosen[0] === "T" ? "正确" : "错误";
    }
    return chosen.join("、");
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function formatElapsedShort(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m${String(s).padStart(2, "0")}s`;
  }

  // 生成历史已交卷考试的成绩与逐题明细，确保点击任意“查看成绩”有完整结果页
  function ensureAttemptResult(exam) {
    if (state.attempts[exam.id]) return state.attempts[exam.id];
    const qs = STORE.getExamQuestionsForStudent(exam);
    const targetCorrectCount = exam.score != null
      ? Math.max(1, Math.min(qs.length, Math.round((exam.score / (exam.totalScore || qs.length * 2)) * qs.length)))
      : qs.length - 1;
    let earned = 0;
    const rows = qs.map((q, idx) => {
      const ok = idx < targetCorrectCount;
      let chosen;
      if (ok) {
        chosen = q.type === "FILL_BLANK" ? q.answer.map((a) => a[0]) : [...q.answer];
        earned += q.score;
      } else if (q.type === "FILL_BLANK") {
        chosen = q.answer.map(() => "错误答案");
      } else if (q.type === "TRUE_FALSE") {
        chosen = [q.answer[0] === "T" ? "F" : "T"];
      } else {
        const wrongKey = (q.options || []).find((o) => !q.answer.includes(o.key))?.key || "D";
        chosen = [wrongKey];
      }
      return { ...q, chosen, isCorrect: ok, scoreGot: ok ? q.score : 0 };
    });
    const maxScore = qs.reduce((s, q) => s + q.score, 0);
    const data = {
      examId: exam.id,
      examName: exam.name,
      subject: exam.subject,
      examType: exam.type,
      score: exam.score != null ? Math.min(maxScore, exam.score) : earned,
      maxScore,
      elapsedSec: exam.elapsedSec || 180,
      submittedAt: exam.completedAt || "近期",
      questions: rows,
    };
    state.attempts[exam.id] = data;
    saveState();
    return data;
  }

  // ── 1:1 真实风格 ExamCard 渲染 ──
  function renderRealExamCard(exam, { showSubject = false, returnSubject = "" } = {}) {
    const isPractice = exam.type === "PRACTICE";
    const isMissed = exam.status === "EXPIRED_MISSED";
    const isExpiredDone = exam.status === "EXPIRED_SUBMITTED";
    const isDone = exam.status === "SUBMITTED" || isExpiredDone;
    const canRepeat = isDone && exam.allowRepeat && !isExpiredDone && (exam.remaining == null || exam.remaining > 0);

    const statusBadge = exam.status === "IN_PROGRESS"
      ? { label: "进行中", cls: "inprog" }
      : isDone
        ? { label: isExpiredDone ? "已截止 · 已完成" : "已完成", cls: "done" }
        : isMissed
          ? { label: "已截止", cls: "expired" }
          : { label: "未开始", cls: "notstarted" };

    const btnText = exam.status === "IN_PROGRESS"
      ? "继续作答"
      : canRepeat
        ? "重新作答"
        : isDone
          ? "查看成绩"
          : isMissed
            ? "已截止"
            : (isPractice ? "开始练习" : "开始考试");

    const col = subjectColors[exam.subject] || { bg: "#eef0f5", fg: "#414755" };
    const backQs = returnSubject ? `&fromSub=${encodeURIComponent(returnSubject)}` : "";
    const targetHref = (isDone && !canRepeat)
      ? `./student-result.html?id=${exam.id}${backQs}`
      : `./student-exam.html?id=${exam.id}${backQs}`;

    return `
      <article class="real-exam-card">
        <div class="rec-top">
          <div style="min-width:0;flex:1">
            <div class="rec-badges">
              <span class="stu-badge ${isPractice ? "practice" : "exam"}">${isPractice ? "练习" : "考试"}</span>
              <span class="stu-badge ${statusBadge.cls}">${statusBadge.label}</span>
              ${showSubject ? `<span class="stu-badge" style="background:${col.bg};color:${col.fg}">${escapeHtml(exam.subject)}</span>` : ""}
            </div>
            <h3 class="rec-title">${escapeHtml(exam.name)}</h3>
          </div>
          ${isDone && exam.score != null ? `
            <div class="rec-score">
              <strong>${Number(exam.score).toFixed(1)}</strong>
              <span>分</span>
            </div>
          ` : ""}
        </div>

        <div class="rec-meta">
          <span class="rec-meta-item">${ICONS.q}${exam.questionCount} 题</span>
          ${isDone && exam.completedAt
            ? `<span class="rec-meta-item">${ICONS.check}${escapeHtml(exam.completedAt)} 完成</span>`
            : `
              ${exam.deadlineText && exam.deadlineText !== "不限截止"
                ? `<span class="rec-meta-item${exam.urgent ? " urgent" : ""}">${ICONS.cal}${escapeHtml(exam.deadlineText)}</span>`
                : `<span class="rec-meta-item">${ICONS.cal}不限截止</span>`}
              ${exam.timeLimitMin ? `<span class="rec-meta-item">${ICONS.timer}${exam.timeLimitMin} 分钟</span>` : ""}
            `}
          ${exam.allowRepeat && exam.remaining != null ? `<span class="rec-meta-item">${ICONS.repeat}剩余 ${exam.remaining} 次</span>` : ""}
        </div>

        <div class="rec-footer">
          ${isDone && exam.attemptCount > 0 ? `<span style="font-size:12px;color:var(--stu-muted)">已完成 ${exam.attemptCount} 次</span>` : ""}
          ${isDone && canRepeat ? `<a href="./student-result.html?id=${exam.id}${backQs}" style="font-size:12.5px;font-weight:600;color:var(--stu-primary)">查看上次成绩</a>` : ""}
          ${isMissed
            ? '<button class="rec-cta" type="button" disabled>已截止</button>'
            : `<a class="rec-cta" style="display:inline-flex;align-items:center;justify-content:center" href="${targetHref}">${btnText}</a>`}
        </div>
      </article>
    `;
  }

  // ── 共用交互题干 & 选项渲染器（刷题/作答/重做 共用） ──
  function renderStemMarkup(q, chosen, { editable = true, dataAttr = "data-blank-idx" } = {}) {
    if (q.type !== "FILL_BLANK") {
      return `<p class="exam-q-stem">${escapeHtml(q.stem)}</p>`;
    }
    const vals = Array.isArray(chosen) ? chosen : [];
    let bi = 0;
    const html = escapeHtml(q.stem).replace(/_{4}|\{\{[\d]+\}\}/g, () => {
      const idx = bi++;
      const cur = escapeHtml(vals[idx] || "");
      return editable
        ? `<input class="fill-blank-inline" type="text" ${dataAttr}="${idx}" value="${cur}" placeholder="空${idx + 1}" aria-label="第${idx + 1}空">`
        : `<span class="fill-blank-inline" style="background:rgba(0,122,255,.08)">${cur || "____"}</span>`;
    });
    return `<p class="exam-q-stem">${html}</p>`;
  }

  function renderQuestionOptionsHtml(q, chosen, { submitted = false, optAttr = "data-opt-key" } = {}) {
    if (q.type === "FILL_BLANK") return "";
    const chSet = new Set(Array.isArray(chosen) ? chosen : []);
    const ansSet = new Set(Array.isArray(q.answer) ? q.answer : []);
    const opts = q.type === "TRUE_FALSE"
      ? [{ key: "T", text: "正确" }, { key: "F", text: "错误" }]
      : (q.options || []);
    const isMulti = q.type === "MULTIPLE_CHOICE";

    return `
      <div class="opt-list">
        ${opts.map((o) => {
          const picked = chSet.has(o.key);
          const isAns = ansSet.has(o.key);
          const cls = submitted
            ? (isAns ? "correct" : (picked ? "wrong" : ""))
            : (picked ? "selected" : "");
          return `
            <button class="opt-card ${cls}" type="button" ${optAttr}="${escapeHtml(o.key)}" ${submitted ? "disabled" : ""}>
              <span class="opt-key${isMulti ? " multi" : ""}">${escapeHtml(o.key === "T" ? "✓" : (o.key === "F" ? "✕" : o.key))}</span>
              <span style="flex:1">${escapeHtml(o.text)}</span>
            </button>
          `;
        }).join("")}
      </div>
    `;
  }

  const page = document.body.dataset.studentPage;

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. 学生首页（student-home.html）
  // ═══════════════════════════════════════════════════════════════════════════
  if (page === "home") {
    renderTabBar("home");
    document.getElementById("stuNameHead").textContent = `你好，${studentProfile.name}`;
    document.getElementById("homeAllBadge").textContent = String(state.exams.length);

    let homeView = new URLSearchParams(window.location.search).get("view") || "subjects"; // subjects | all
    let allTypeTab = "all"; // all | exam | practice
    let allSearch = "";
    let showAllLimit = 10;

    function renderHome() {
      document.querySelectorAll("[data-home-view]").forEach((b) => {
        b.classList.toggle("active", b.dataset.homeView === homeView);
      });
      const main = document.getElementById("homeMain");

      if (homeView === "subjects") {
        const urgentExams = state.exams.filter((e) => e.urgent && (e.status === "IN_PROGRESS" || e.status === "NOT_STARTED"));
        const subjectNames = [...new Set([
          ...state.exams.map((e) => e.subject),
          ...Object.keys(state.practiceMeta),
        ])];

        main.innerHTML = `
          ${urgentExams.length ? `
            <section class="urgent-banner" aria-label="即将截止提醒">
              <div class="urgent-head">
                <span>⏰ 即将截止（${urgentExams.length} 项待完成）</span>
                <span style="font-size:11px;font-weight:500;color:var(--stu-muted)">直达作答</span>
              </div>
              ${urgentExams.map((e) => `
                <a class="urgent-item" href="./student-exam.html?id=${e.id}">
                  <div style="min-width:0;flex:1">
                    <strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(e.name)}</strong>
                    <span>${escapeHtml(e.subject)} · ${escapeHtml(e.deadlineText)}</span>
                  </div>
                  <span class="stu-badge inprog">${e.status === "IN_PROGRESS" ? "继续" : "作答"}</span>
                </a>
              `).join("")}
            </section>
          ` : ""}

          <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 2px 0">
            <span style="font-size:14px;font-weight:650;color:var(--stu-text)">我的学习科目</span>
            <span style="font-size:12px;color:var(--stu-muted)">${subjectNames.length} 门科目 · ${state.exams.length} 项任务</span>
          </div>

          <section style="display:flex;flex-direction:column;gap:12px">
            ${subjectNames.map((sub) => {
              const list = state.exams.filter((e) => e.subject === sub);
              const todoCount = list.filter((e) => e.status === "IN_PROGRESS" || e.status === "NOT_STARTED").length;
              const doneCount = list.filter((e) => e.status === "SUBMITTED" || e.status === "EXPIRED_SUBMITTED").length;
              const meta = state.practiceMeta[sub] || { totalQuestions: 0, mastered: 0, openBanks: [] };
              const pct = meta.totalQuestions ? Math.round((meta.mastered / meta.totalQuestions) * 100) : 0;
              const col = subjectColors[sub] || { bg: "#eef0f5", fg: "#414755" };
              return `
                <a class="glass-card subject-card" href="./student-subject.html?subject=${encodeURIComponent(sub)}">
                  <div class="subject-card-top">
                    <div style="display:flex;align-items:center;gap:12px;min-width:0">
                      <div class="subject-icon-box" style="background:${col.bg};color:${col.fg}">${escapeHtml(sub.slice(0, 1))}</div>
                      <div style="min-width:0">
                        <h2 class="subject-card-title">${escapeHtml(sub)}</h2>
                        <div class="subject-card-sub">共 ${list.length} 项（待完成 ${todoCount} · 已完成 ${doneCount}）</div>
                      </div>
                    </div>
                    <span class="todo-pill ${todoCount > 0 ? "pending" : "done"}">
                      ${todoCount > 0 ? `${todoCount} 项待办` : "已清零"}
                    </span>
                  </div>
                  ${meta.totalQuestions > 0 ? `
                    <div class="progress-row">
                      <div class="progress-labels">
                        <span>自主刷题掌握（开放 ${meta.openBanks.length} 个题库）</span>
                        <span><strong style="color:var(--stu-text)">${meta.mastered}</strong> / ${meta.totalQuestions} (${pct}%)</span>
                      </div>
                      <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${col.fg}"></div></div>
                    </div>
                  ` : `
                    <div style="font-size:12px;color:var(--stu-muted)">公共专项测验（点击进入历史与待办列表）</div>
                  `}
                </a>
              `;
            }).join("")}
          </section>
        `;
        return;
      }

      // “全部任务” 1:1 真实版本清单（带搜索 + 类型过滤 + 分批展示）
      const nq = normalize(allSearch);
      const filtered = state.exams.filter((e) => {
        if (allTypeTab === "exam" && e.type !== "EXAM") return false;
        if (allTypeTab === "practice" && e.type !== "PRACTICE") return false;
        return !nq || normalize(`${e.name} ${e.subject}`).includes(nq);
      });
      // 待完成排在前面
      const ordered = [...filtered].sort((a, b) => {
        const aTodo = (a.status === "IN_PROGRESS" || a.status === "NOT_STARTED") ? 0 : 1;
        const bTodo = (b.status === "IN_PROGRESS" || b.status === "NOT_STARTED") ? 0 : 1;
        return aTodo - bTodo;
      });
      const shown = ordered.slice(0, showAllLimit);

      main.innerHTML = `
        <div class="chip-scroll">
          <button class="stu-chip${allTypeTab === "all" ? " active" : ""}" type="button" data-all-tab="all">全部 (${state.exams.length})</button>
          <button class="stu-chip${allTypeTab === "exam" ? " active" : ""}" type="button" data-all-tab="exam">考试 (${state.exams.filter((e) => e.type === "EXAM").length})</button>
          <button class="stu-chip${allTypeTab === "practice" ? " active" : ""}" type="button" data-all-tab="practice">练习 (${state.exams.filter((e) => e.type === "PRACTICE").length})</button>
        </div>
        <label class="stu-search">
          ${ICONS.search}
          <input id="homeAllSearch" type="search" value="${escapeHtml(allSearch)}" placeholder="检索 ${state.exams.length} 场考试/练习或科目名称">
        </label>
        ${shown.length ? shown.map((e) => renderRealExamCard(e, { showSubject: true })).join("") : '<div class="glass-card" style="padding:40px;text-align:center;color:var(--stu-muted)">暂无匹配的任务</div>'}
        ${ordered.length > shown.length ? `
          <button class="stu-btn outline" type="button" id="loadMoreAllBtn" style="width:100%">展开剩余 ${ordered.length - shown.length} 条记录（共 ${ordered.length} 项）</button>
        ` : ""}
      `;
    }

    document.getElementById("homeViewTabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-home-view]");
      if (btn) { homeView = btn.dataset.homeView; showAllLimit = 10; renderHome(); }
    });
    document.getElementById("homeMain").addEventListener("click", (e) => {
      const t = e.target.closest("[data-all-tab]");
      if (t) { allTypeTab = t.dataset.allTab; showAllLimit = 10; renderHome(); return; }
      if (e.target.id === "loadMoreAllBtn") { showAllLimit += 15; renderHome(); }
    });
    document.getElementById("homeMain").addEventListener("input", (e) => {
      if (e.target.id === "homeAllSearch") {
        allSearch = e.target.value;
        renderHome();
        const inp = document.getElementById("homeAllSearch");
        inp?.focus();
        inp?.setSelectionRange(inp.value.length, inp.value.length);
      }
    });

    renderHome();
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. 科目详情页（student-subject.html）
  // ═══════════════════════════════════════════════════════════════════════════
  if (page === "subject") {
    renderTabBar("home");
    const params = new URLSearchParams(window.location.search);
    let currentSubject = params.get("subject") || "面点技艺";
    document.getElementById("subjectTitle").textContent = currentSubject;

    let mainTab = params.get("tab") === "practice" ? "practice" : "tasks";
    let taskState = "todo"; // todo | done | all
    let taskType = ""; // "" | EXAM | PRACTICE
    let taskQuery = "";
    let showAllDone = false;

    let practiceView = "chapters"; // chapters | session
    let selectedBankId = "";
    let practiceRange = "all"; // all | unseen | wrong
    let selectedChapter = ""; // "" = 全部章节
    let practiceIdx = 0;
    const pracDraftAnswers = {};
    const pracRevealed = new Set();

    function getPracticeSubjects() {
      const names = new Set([
        ...Object.keys(state.practiceMeta || {}),
        ...state.exams.map((e) => e.subject),
      ]);
      return [...names].filter((n) => (state.practiceMeta?.[n]?.totalQuestions || 0) > 0 || n === currentSubject);
    }

    function getFilteredPool() {
      const pool = STORE.getPracticeQuestionsForSubject(currentSubject, selectedBankId);
      const records = storeState.studentPracticeRecords || {};
      return pool.filter((q) => {
        const rec = records[q.id];
        if (practiceRange === "unseen") return !rec || rec.status === "unseen";
        if (practiceRange === "wrong") return rec?.status === "wrong";
        return true;
      });
    }

    function getChapterGroups(pool) {
      const records = storeState.studentPracticeRecords || {};
      const map = new Map();
      pool.forEach((q) => {
        const unit = q.unit || "综合单元";
        if (!map.has(unit)) map.set(unit, []);
        map.get(unit).push(q);
      });
      return [...map.entries()].map(([name, items]) => {
        const masteredCount = items.filter((q) => records[q.id]?.status === "correct").length;
        const wrongCount = items.filter((q) => records[q.id]?.status === "wrong").length;
        return {
          name,
          items,
          total: items.length,
          masteredCount,
          wrongCount,
          unseenCount: items.length - masteredCount - wrongCount,
        };
      });
    }

    function getSessionQuestions() {
      const pool = getFilteredPool();
      if (!selectedChapter) return pool;
      return pool.filter((q) => (q.unit || "综合单元") === selectedChapter);
    }

    function enterPracticeSession(chapterName) {
      selectedChapter = chapterName || "";
      const qs = getSessionQuestions();
      if (!qs.length) {
        toast("当前筛选条件下暂无可刷题目");
        return;
      }
      const records = storeState.studentPracticeRecords || {};
      const firstUnseen = qs.findIndex((q) => records[q.id]?.status !== "correct");
      practiceIdx = firstUnseen >= 0 ? firstUnseen : 0;
      practiceView = "session";
      renderSubjectPage();
    }

    function renderTasks() {
      const list = state.exams.filter((e) => e.subject === currentSubject);
      const todoList = list.filter((e) => e.status === "IN_PROGRESS" || e.status === "NOT_STARTED");
      const doneList = list.filter((e) => e.status === "SUBMITTED" || e.status === "EXPIRED_SUBMITTED" || e.status === "EXPIRED_MISSED");
      const base = taskState === "todo" ? todoList : (taskState === "done" ? doneList : list);
      const qn = normalize(taskQuery);
      const filtered = base.filter((e) => {
        if (taskType && e.type !== taskType) return false;
        return !qn || normalize(e.name).includes(qn);
      });
      const visible = (!showAllDone && filtered.length > 5 && taskState !== "todo")
        ? filtered.slice(0, 5)
        : filtered;

      return `
        <div class="chip-scroll">
          <button class="stu-chip${taskState === "todo" ? " active" : ""}" type="button" data-task-state="todo">待完成 (${todoList.length})</button>
          <button class="stu-chip${taskState === "done" ? " active" : ""}" type="button" data-task-state="done">已完成 / 历史 (${doneList.length})</button>
          <button class="stu-chip${taskType === "EXAM" ? " active" : ""}" type="button" data-task-type="EXAM">仅考试</button>
          <button class="stu-chip${taskType === "PRACTICE" ? " active" : ""}" type="button" data-task-type="PRACTICE">仅练习</button>
        </div>
        <label class="stu-search">
          ${ICONS.search}
          <input id="stuTaskSearch" type="search" value="${escapeHtml(taskQuery)}" placeholder="搜索「${escapeHtml(currentSubject)}」考试或练习">
        </label>
        ${visible.length
          ? visible.map((e) => renderRealExamCard(e, { returnSubject: currentSubject })).join("")
          : '<div class="glass-card" style="padding:36px;text-align:center;color:var(--stu-muted);font-size:14px">当前分类下暂无任务</div>'}
        ${filtered.length > visible.length ? `
          <button class="stu-btn outline" type="button" id="expandSubjectHistory" style="width:100%">展开其余 ${filtered.length - visible.length} 条历史记录</button>
        ` : ""}
      `;
    }

    function renderChaptersView() {
      const meta = state.practiceMeta[currentSubject] || { totalQuestions: 0, mastered: 0, attempted: 0, openBanks: [] };
      const pool = getFilteredPool();
      const groups = getChapterGroups(pool);
      const rangeLabels = { all: "全部题目", unseen: "仅未刷过", wrong: "仅历史做错" };
      const bankObj = meta.openBanks.find((b) => String(b.id) === String(selectedBankId));
      const bankLabel = bankObj ? bankObj.name : `全部题库 (${meta.openBanks.length})`;
      const pct = meta.totalQuestions ? Math.round((meta.mastered / meta.totalQuestions) * 100) : 0;

      return `
        <div class="glass-card" style="padding:16px">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px">
            <strong>刷题掌握度</strong>
            <span style="color:var(--stu-primary);font-weight:700">${meta.totalQuestions ? `${meta.mastered} / ${meta.totalQuestions} 题 (${pct}%)` : "暂无开放题库"}</span>
          </div>
          <div class="progress-track" style="margin-top:8px"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div class="prac-filter-grid">
            ${renderStuSelectTrigger({ id: "pracSubjectTrigger", label: "选择科目", valueText: currentSubject })}
            ${renderStuSelectTrigger({ id: "pracRangeTrigger", label: "题目范围", valueText: rangeLabels[practiceRange] })}
            <div class="prac-filter-span2">
              ${renderStuSelectTrigger({ id: "pracBankTrigger", label: "选择题库", valueText: meta.openBanks.length ? bankLabel : "暂无开放题库" })}
            </div>
          </div>
          ${pool.length ? `
            <button class="stu-btn primary" type="button" id="startAllPracticeBtn" style="width:100%;margin-top:12px">顺序刷当前题组 (${pool.length} 题)</button>
          ` : ""}
        </div>

        ${!meta.totalQuestions ? `
          <div class="glass-card" style="padding:36px;text-align:center;color:var(--stu-muted);font-size:14px">
            「${escapeHtml(currentSubject)}」暂无开放自主刷题的题库，请在上方下拉切换其他科目
          </div>
        ` : (!groups.length ? `
          <div class="glass-card" style="padding:36px;text-align:center;color:var(--stu-muted);font-size:14px">
            当前筛选条件下暂无题目，可切换范围或题库
          </div>
        ` : `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 2px 0">
            <span style="font-size:14px;font-weight:650;color:var(--stu-text)">按章节刷题</span>
            <span style="font-size:12px;color:var(--stu-muted)">${groups.length} 个章节 · ${pool.length} 题</span>
          </div>
          <div class="chapter-list">
            ${groups.map((g, idx) => {
              const chPct = g.total ? Math.round((g.masteredCount / g.total) * 100) : 0;
              return `
                <button class="chapter-card" type="button" data-prac-chapter="${escapeHtml(g.name)}">
                  <div class="chapter-top">
                    <span class="chapter-idx">${String(idx + 1).padStart(2, "0")}</span>
                    <div class="chapter-info">
                      <h3 class="chapter-title">${escapeHtml(g.name)}</h3>
                      <div class="chapter-meta-row">
                        <span>${g.total} 题</span>
                        <span>· 已掌握 ${g.masteredCount}</span>
                        ${g.wrongCount ? `<span style="color:#ff3b30">· 错题 ${g.wrongCount}</span>` : ""}
                      </div>
                    </div>
                    ${ICONS.chevRight}
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${chPct}%"></div></div>
                </button>
              `;
            }).join("")}
          </div>
        `)}
      `;
    }

    function renderPracticeSession(sessionQs) {
      if (practiceIdx >= sessionQs.length) practiceIdx = Math.max(0, sessionQs.length - 1);
      const q = sessionQs[practiceIdx];
      const records = storeState.studentPracticeRecords || {};
      const rec = records[q.id];
      const revealed = pracRevealed.has(q.id);
      const chosen = pracDraftAnswers[q.id]
        ?? (revealed && rec?.chosen ? rec.chosen : null)
        ?? (q.type === "FILL_BLANK" ? Array(countBlanks(q.stem)).fill("") : []);
      if (q.type === "FILL_BLANK" && !Array.isArray(pracDraftAnswers[q.id]) && !revealed) {
        pracDraftAnswers[q.id] = Array(countBlanks(q.stem)).fill("");
      }
      const isOk = revealed ? gradeQuestion(q, chosen) : false;
      const isFlagged = Boolean(rec?.flagged);
      const chapterLabel = selectedChapter || "全部章节";

      return `
        <div class="prac-session-bar">
          <button class="prac-back-pill" type="button" id="pracBackToChaptersBtn">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            章节
          </button>
          <div style="flex:1;min-width:0">
            ${renderStuSelectTrigger({ id: "pracSessionChapterTrigger", label: "切换章节", valueText: chapterLabel })}
          </div>
          <span class="prac-counter">${practiceIdx + 1} / ${sessionQs.length}</span>
        </div>

        <div class="progress-track" style="height:4px">
          <div class="progress-fill" style="width:${((practiceIdx + 1) / sessionQs.length) * 100}%"></div>
        </div>

        <article class="exam-q-card">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:14px">
            <span class="stu-badge inprog">${TYPE_LABELS[q.type]}</span>
            <span class="stu-badge practice">${escapeHtml(q.unit)} · ${escapeHtml(q.knowledgePoint || q.kp || "")}</span>
            ${rec?.status === "correct" && !revealed ? '<span class="stu-badge done">已掌握</span>' : ""}
            ${rec?.status === "wrong" && !revealed ? '<span class="stu-badge expired">曾做错</span>' : ""}
            <button class="flag-btn${isFlagged ? " flagged" : ""}" id="pracFlagBtn" type="button" style="margin-left:auto">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
              <span>${isFlagged ? "已标记" : "标记"}</span>
            </button>
          </div>
          ${renderStemMarkup(q, chosen, { editable: !revealed, dataAttr: "data-prac-blank" })}
          ${renderQuestionOptionsHtml(q, chosen, { submitted: revealed, optAttr: "data-prac-opt" })}
          ${revealed ? `
            <div style="margin-top:16px;border-radius:16px;padding:13px 14px;font-size:13.5px;line-height:1.55;background:${isOk ? "rgba(52,199,89,.12)" : "rgba(255,59,48,.10)"};color:${isOk ? "#18794e" : "#c62828"}">
              <strong>${isOk ? "✓ 回答正确，已记录掌握" : `✗ 回答错误 · 正确答案：${escapeHtml(formatAnswerText(q))}`}</strong>
              <div style="margin-top:6px;color:var(--stu-text)">解析：${escapeHtml(q.analysis || "按课程教学标准掌握核心考点。")}</div>
            </div>
          ` : ""}
          ${!revealed ? `
            <div style="display:flex;justify-content:flex-end;margin-top:16px">
              <button class="stu-btn primary" type="button" id="submitPracBtn" ${hasValidAnswer(q, chosen) ? "" : "disabled"}>提交本题并看解析</button>
            </div>
          ` : (practiceIdx === sessionQs.length - 1 ? `
            <div style="display:flex;justify-content:flex-end;margin-top:16px">
              <button class="stu-btn primary" type="button" id="finishPracChapterBtn">完成本章 · 返回章节列表</button>
            </div>
          ` : "")}
        </article>
      `;
    }

    function openPracticeGrid(sessionQs) {
      const matrix = document.getElementById("pracGridMatrix");
      const records = storeState.studentPracticeRecords || {};
      matrix.innerHTML = sessionQs.map((item, i) => {
        const rec = records[item.id];
        const statusCls = rec?.status === "correct" ? " correct" : (rec?.status === "wrong" ? " wrong" : "");
        const curCls = i === practiceIdx ? " current" : "";
        return `
          <button class="q-grid-tile${statusCls}${curCls}" type="button" data-prac-jump="${i}">
            ${i + 1}
            ${rec?.flagged ? '<span class="flag-dot"></span>' : ""}
          </button>
        `;
      }).join("");
      document.getElementById("pracGridDialog").showModal();
    }

    function renderSubjectPage() {
      closeStuSelectPopover();
      document.getElementById("subjectTitle").textContent = currentSubject;
      document.querySelectorAll("[data-main-tab]").forEach((b) => b.classList.toggle("active", b.dataset.mainTab === mainTab));

      const tabBar = document.getElementById("stuTabBar");
      const pracNav = document.getElementById("pracBottomNav");
      const body = document.getElementById("subjectBody");

      if (mainTab === "tasks") {
        tabBar.hidden = false;
        pracNav.hidden = true;
        body.style.paddingBottom = "";
        body.innerHTML = renderTasks();
        return;
      }

      const sessionQs = practiceView === "session" ? getSessionQuestions() : [];
      if (practiceView === "session" && sessionQs.length) {
        tabBar.hidden = true;
        pracNav.hidden = false;
        body.style.paddingBottom = "108px";
        body.innerHTML = renderPracticeSession(sessionQs);
        document.getElementById("pracPrevBtn").disabled = practiceIdx === 0;
        document.getElementById("pracNextNavBtn").disabled = practiceIdx >= sessionQs.length - 1;
        document.getElementById("pracGridBadge").textContent = `${practiceIdx + 1} / ${sessionQs.length}`;
      } else {
        practiceView = "chapters";
        tabBar.hidden = false;
        pracNav.hidden = true;
        body.style.paddingBottom = "";
        body.innerHTML = renderChaptersView();
      }
    }

    document.getElementById("subjectTabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-main-tab]");
      if (!btn) return;
      mainTab = btn.dataset.mainTab;
      if (mainTab === "tasks") practiceView = "chapters";
      renderSubjectPage();
    });

    document.getElementById("subjectBody").addEventListener("input", (e) => {
      if (e.target.id === "stuTaskSearch") {
        taskQuery = e.target.value;
        renderSubjectPage();
        const inp = document.getElementById("stuTaskSearch");
        inp?.focus();
        inp?.setSelectionRange(inp.value.length, inp.value.length);
        return;
      }
      const blankInp = e.target.closest("[data-prac-blank]");
      if (blankInp) {
        const qs = getSessionQuestions();
        const q = qs[practiceIdx];
        if (!q || pracRevealed.has(q.id)) return;
        const cur = Array.isArray(pracDraftAnswers[q.id]) ? [...pracDraftAnswers[q.id]] : Array(countBlanks(q.stem)).fill("");
        cur[Number(blankInp.dataset.pracBlank)] = blankInp.value;
        pracDraftAnswers[q.id] = cur;
        const subBtn = document.getElementById("submitPracBtn");
        if (subBtn) subBtn.disabled = !hasValidAnswer(q, cur);
      }
    });

    document.getElementById("subjectBody").addEventListener("click", (e) => {
      const stBtn = e.target.closest("[data-task-state]");
      if (stBtn) { taskState = stBtn.dataset.taskState; showAllDone = false; renderSubjectPage(); return; }
      const tpBtn = e.target.closest("[data-task-type]");
      if (tpBtn) {
        const val = tpBtn.dataset.taskType;
        taskType = taskType === val ? "" : val;
        renderSubjectPage();
        return;
      }
      if (e.target.id === "expandSubjectHistory") { showAllDone = true; renderSubjectPage(); return; }

      // 自定义下拉触发器（科目 / 范围 / 题库 / 章节）
      const subTrig = e.target.closest("#pracSubjectTrigger");
      if (subTrig) {
        const opts = getPracticeSubjects().map((s) => ({
          value: s,
          label: s,
          meta: `${state.practiceMeta[s]?.totalQuestions || 0}题`,
        }));
        openStuSelectPopover(subTrig, opts, currentSubject, (val) => {
          currentSubject = val;
          selectedBankId = "";
          selectedChapter = "";
          practiceIdx = 0;
          if (window.history?.replaceState) {
            window.history.replaceState(null, "", `./student-subject.html?subject=${encodeURIComponent(val)}&tab=practice`);
          }
          renderSubjectPage();
        });
        return;
      }

      const rangeTrig = e.target.closest("#pracRangeTrigger");
      if (rangeTrig) {
        const allPool = STORE.getPracticeQuestionsForSubject(currentSubject, selectedBankId);
        const recs = storeState.studentPracticeRecords || {};
        const unseenCnt = allPool.filter((q) => !recs[q.id] || recs[q.id].status === "unseen").length;
        const wrongCnt = allPool.filter((q) => recs[q.id]?.status === "wrong").length;
        const opts = [
          { value: "all", label: "全部题目", meta: `${allPool.length}` },
          { value: "unseen", label: "仅未刷过", meta: `${unseenCnt}` },
          { value: "wrong", label: "仅历史做错", meta: `${wrongCnt}` },
        ];
        openStuSelectPopover(rangeTrig, opts, practiceRange, (val) => {
          practiceRange = val;
          selectedChapter = "";
          practiceIdx = 0;
          renderSubjectPage();
        });
        return;
      }

      const bankTrig = e.target.closest("#pracBankTrigger");
      if (bankTrig) {
        const meta = state.practiceMeta[currentSubject] || { openBanks: [] };
        const opts = [
          { value: "", label: "全部开放题库", meta: `${meta.openBanks.length}个` },
          ...meta.openBanks.map((b) => ({ value: String(b.id), label: b.name, meta: `${b.count}题` })),
        ];
        openStuSelectPopover(bankTrig, opts, selectedBankId, (val) => {
          selectedBankId = val;
          selectedChapter = "";
          practiceIdx = 0;
          renderSubjectPage();
        });
        return;
      }

      const sesChTrig = e.target.closest("#pracSessionChapterTrigger");
      if (sesChTrig) {
        const pool = getFilteredPool();
        const groups = getChapterGroups(pool);
        const opts = [
          { value: "", label: "全部章节", meta: `${pool.length}题` },
          ...groups.map((g) => ({ value: g.name, label: g.name, meta: `${g.masteredCount}/${g.total}` })),
        ];
        openStuSelectPopover(sesChTrig, opts, selectedChapter, (val) => {
          enterPracticeSession(val);
        });
        return;
      }

      const chCard = e.target.closest("[data-prac-chapter]");
      if (chCard) {
        enterPracticeSession(chCard.dataset.pracChapter);
        return;
      }
      if (e.target.id === "startAllPracticeBtn") {
        enterPracticeSession("");
        return;
      }
      if (e.target.closest("#pracBackToChaptersBtn") || e.target.id === "finishPracChapterBtn") {
        practiceView = "chapters";
        renderSubjectPage();
        return;
      }

      if (e.target.closest("#pracFlagBtn")) {
        const qs = getSessionQuestions();
        const q = qs[practiceIdx];
        if (q) {
          STORE.togglePracticeFlag(q.id);
          renderSubjectPage();
        }
        return;
      }

      const opt = e.target.closest("[data-prac-opt]");
      if (opt) {
        const qs = getSessionQuestions();
        const q = qs[practiceIdx];
        if (!q || pracRevealed.has(q.id)) return;
        const k = opt.dataset.pracOpt;
        const prev = pracDraftAnswers[q.id] || [];
        if (q.type === "MULTIPLE_CHOICE") {
          const cur = new Set(prev);
          if (cur.has(k)) cur.delete(k); else cur.add(k);
          pracDraftAnswers[q.id] = [...cur].sort();
        } else {
          pracDraftAnswers[q.id] = [k];
        }
        renderSubjectPage();
        return;
      }

      if (e.target.id === "submitPracBtn") {
        const qs = getSessionQuestions();
        const q = qs[practiceIdx];
        if (!q) return;
        const ch = pracDraftAnswers[q.id] || [];
        const ok = gradeQuestion(q, ch);
        pracRevealed.add(q.id);
        STORE.recordPracticeAnswer({
          subjectName: currentSubject,
          questionId: q.id,
          isCorrect: ok,
          chosen: ch,
        });
        toast(ok ? "回答正确，已记录掌握" : "已记录本题错题状态");
        renderSubjectPage();
        return;
      }

      if (e.target.id === "nextPracBtn") {
        const qs = getSessionQuestions();
        if (practiceIdx < qs.length - 1) {
          practiceIdx += 1;
          renderSubjectPage();
        }
      }
    });

    document.getElementById("pracPrevBtn").addEventListener("click", () => {
      if (practiceIdx > 0) { practiceIdx -= 1; renderSubjectPage(); }
    });
    document.getElementById("pracNextNavBtn").addEventListener("click", () => {
      const qs = getSessionQuestions();
      if (practiceIdx < qs.length - 1) { practiceIdx += 1; renderSubjectPage(); }
    });
    document.getElementById("pracGridBtn").addEventListener("click", () => {
      openPracticeGrid(getSessionQuestions());
    });
    document.getElementById("closePracGridDlg").addEventListener("click", () => {
      document.getElementById("pracGridDialog").close();
    });
    document.getElementById("pracGridDialog").addEventListener("click", (e) => {
      if (e.target.id === "pracGridDialog") e.target.close();
    });
    document.getElementById("pracGridMatrix").addEventListener("click", (e) => {
      const tile = e.target.closest("[data-prac-jump]");
      if (!tile) return;
      practiceIdx = Number(tile.dataset.pracJump);
      document.getElementById("pracGridDialog").close();
      renderSubjectPage();
    });

    renderSubjectPage();
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. 在线作答页（student-exam.html —— 1:1 还原 ExamClient）
  // ═══════════════════════════════════════════════════════════════════════════
  if (page === "exam") {
    const params = new URLSearchParams(window.location.search);
    const examId = Number(params.get("id")) || state.exams[0].id;
    const fromSub = params.get("fromSub") || "";
    const exam = state.exams.find((e) => e.id === examId) || state.exams[0];
    const questions = STORE.getExamQuestionsForStudent(exam);

    let idx = 0;
    const answers = {};
    if (exam.draftAnswers) {
      Object.entries(exam.draftAnswers).forEach(([k, v]) => { answers[Number(k)] = v; });
    }
    questions.forEach((q) => {
      if (q.type === "FILL_BLANK" && !answers[q.id]) {
        answers[q.id] = Array(countBlanks(q.stem)).fill("");
      }
    });

    const flagged = new Set();
    let elapsed = exam.elapsedSec || 0;
    const isCountdown = Boolean(exam.timeLimitMin);
    const limitSec = (exam.timeLimitMin || 0) * 60;

    document.title = `${exam.name} · 在线作答`;
    document.getElementById("examPlayTitle").textContent = exam.name;
    document.getElementById("qNumTot").textContent = String(questions.length);

    function syncTimer() {
      const rem = isCountdown ? Math.max(0, limitSec - elapsed) : elapsed;
      const urgent = isCountdown && rem <= 300;
      const tEl = document.getElementById("examTimerText");
      tEl.style.color = urgent ? "#ff3b30" : "var(--stu-muted)";
      tEl.innerHTML = `${ICONS.timer}<span>${formatClock(rem)}</span>`;
    }

    const timer = window.setInterval(() => {
      elapsed += 1;
      exam.elapsedSec = elapsed;
      syncTimer();
    }, 1000);
    window.addEventListener("pagehide", () => window.clearInterval(timer));

    function renderQuestionView() {
      const q = questions[idx];
      const answeredCount = questions.filter((item) => hasValidAnswer(item, answers[item.id])).length;
      document.getElementById("qNumCur").textContent = String(idx + 1);
      document.getElementById("examProgressBar").style.width = `${((idx + 1) / questions.length) * 100}%`;
      document.getElementById("examGridBadge").textContent = `${answeredCount} / ${questions.length}`;

      document.getElementById("examQuestionCard").innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:16px">
          <span class="stu-badge inprog">${TYPE_LABELS[q.type]}</span>
          <span style="font-size:13px;font-weight:500;color:var(--stu-muted)">${q.score} 分</span>
          ${q.type === "MULTIPLE_CHOICE" ? '<span style="font-size:12px;color:var(--stu-primary)">可多选</span>' : ""}
        </div>
        ${renderStemMarkup(q, answers[q.id], { editable: true, dataAttr: "data-exam-blank" })}
        ${renderQuestionOptionsHtml(q, answers[q.id], { submitted: false, optAttr: "data-exam-opt" })}
      `;

      const isFlagged = flagged.has(q.id);
      const flagBtn = document.getElementById("examFlagBtn");
      flagBtn.classList.toggle("flagged", isFlagged);
      document.getElementById("examFlagLabel").textContent = isFlagged ? "已标记" : "标记";

      document.getElementById("examPrevBtn").disabled = idx === 0;
      const isLast = idx === questions.length - 1;
      document.getElementById("examNextBtn").hidden = isLast;
      document.getElementById("examSubmitOpenBtn").hidden = !isLast;
      syncTimer();
    }

    function openGrid() {
      const m = document.getElementById("qGridMatrix");
      m.innerHTML = questions.map((q, i) => {
        const done = hasValidAnswer(q, answers[q.id]);
        const cur = i === idx;
        return `
          <button class="q-grid-tile${done ? " answered" : ""}${cur ? " current" : ""}" type="button" data-jump-q="${i}">
            ${i + 1}
            ${flagged.has(q.id) ? '<span class="flag-dot"></span>' : ""}
          </button>
        `;
      }).join("");
      document.getElementById("qGridDialog").showModal();
    }

    document.getElementById("examQuestionCard").addEventListener("click", (e) => {
      const opt = e.target.closest("[data-exam-opt]");
      if (!opt) return;
      const q = questions[idx];
      const key = opt.dataset.examOpt;
      if (q.type === "MULTIPLE_CHOICE") {
        const cur = new Set(Array.isArray(answers[q.id]) ? answers[q.id] : []);
        if (cur.has(key)) cur.delete(key); else cur.add(key);
        answers[q.id] = [...cur].sort();
      } else {
        answers[q.id] = [key];
      }
      exam.status = "IN_PROGRESS";
      exam.draftAnswers = answers;
      saveState();
      renderQuestionView();
    });

    document.getElementById("examQuestionCard").addEventListener("input", (e) => {
      const inp = e.target.closest("[data-exam-blank]");
      if (!inp) return;
      const q = questions[idx];
      const cur = Array.isArray(answers[q.id]) ? [...answers[q.id]] : Array(countBlanks(q.stem)).fill("");
      cur[Number(inp.dataset.examBlank)] = inp.value;
      answers[q.id] = cur;
      exam.status = "IN_PROGRESS";
      exam.draftAnswers = answers;
      saveState();
      const answeredCount = questions.filter((item) => hasValidAnswer(item, answers[item.id])).length;
      document.getElementById("examGridBadge").textContent = `${answeredCount} / ${questions.length}`;
    });

    document.getElementById("examFlagBtn").addEventListener("click", () => {
      const q = questions[idx];
      if (flagged.has(q.id)) flagged.delete(q.id); else flagged.add(q.id);
      renderQuestionView();
    });
    document.getElementById("examPrevBtn").addEventListener("click", () => { if (idx > 0) { idx -= 1; renderQuestionView(); } });
    document.getElementById("examNextBtn").addEventListener("click", () => { if (idx < questions.length - 1) { idx += 1; renderQuestionView(); } });
    document.getElementById("examGridBtn").addEventListener("click", openGrid);
    document.getElementById("closeGridDlg").addEventListener("click", () => document.getElementById("qGridDialog").close());
    document.getElementById("qGridMatrix").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-jump-q]");
      if (!btn) return;
      idx = Number(btn.dataset.jumpQ);
      document.getElementById("qGridDialog").close();
      renderQuestionView();
    });

    document.getElementById("examBackBtn").addEventListener("click", () => {
      exam.status = "IN_PROGRESS";
      exam.draftAnswers = answers;
      saveState();
      const back = fromSub ? `./student-subject.html?subject=${encodeURIComponent(fromSub)}` : "./student-home.html";
      window.location.href = back;
    });

    document.getElementById("examSubmitOpenBtn").addEventListener("click", () => {
      const answeredCount = questions.filter((item) => hasValidAnswer(item, answers[item.id])).length;
      const missing = questions.length - answeredCount;
      document.getElementById("submitConfirmDesc").textContent = missing > 0
        ? `当前已作答 ${answeredCount} / ${questions.length} 题，还有 ${missing} 题未填写。确认交卷并由服务端统一判分吗？`
        : `已完成全部 ${questions.length} 道题目！确认交卷并查看解析与成绩？`;
      document.getElementById("submitConfirmDialog").showModal();
    });
    document.getElementById("cancelSubmitBtn").addEventListener("click", () => document.getElementById("submitConfirmDialog").close());

    document.getElementById("confirmSubmitBtn").addEventListener("click", () => {
      window.clearInterval(timer);
      let score = 0;
      let maxScore = 0;
      const wrongAdded = [];
      const resRows = questions.map((q) => {
        maxScore += q.score;
        const ch = answers[q.id] || [];
        const ok = gradeQuestion(q, ch);
        const got = ok ? q.score : 0;
        score += got;
        if (!ok) {
          wrongAdded.push({
            id: Date.now() + q.id,
            type: q.type,
            stem: q.stem,
            options: q.options,
            answer: q.answer,
            myChosen: ch,
            analysis: q.analysis,
            mastered: false,
            redoCount: 0,
          });
        }
        return { ...q, chosen: ch, isCorrect: ok, scoreGot: got };
      });

      STORE.recordStudentExamSubmit({
        examId: exam.id,
        score,
        maxScore,
        elapsedSec: elapsed,
        questions: resRows,
        wrongAdded,
      });

      const backQs = fromSub ? `&fromSub=${encodeURIComponent(fromSub)}` : "";
      window.location.href = `./student-result.html?id=${exam.id}${backQs}`;
    });

    renderQuestionView();
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. 作答结果页（student-result.html —— 1:1 还原 ResultPage）
  // ═══════════════════════════════════════════════════════════════════════════
  if (page === "result") {
    const params = new URLSearchParams(window.location.search);
    const examId = Number(params.get("id")) || state.exams.find((e) => e.status === "SUBMITTED")?.id || state.exams[0].id;
    const fromSub = params.get("fromSub") || "";
    const exam = state.exams.find((e) => e.id === examId) || state.exams[0];
    const data = ensureAttemptResult(exam);

    const backHref = fromSub
      ? `./student-subject.html?subject=${encodeURIComponent(fromSub)}`
      : `./student-subject.html?subject=${encodeURIComponent(exam.subject)}`;
    document.getElementById("resultBackLink").href = backHref;

    const pct = data.maxScore > 0 ? Math.round((data.score / data.maxScore) * 100) : 0;
    const correctCount = data.questions.filter((q) => q.isCorrect).length;
    const wrongCount = data.questions.length - correctCount;
    const circ = 2 * Math.PI * 52;
    const dashOff = circ * (1 - pct / 100);
    const canRepeat = exam.allowRepeat && exam.status !== "EXPIRED_SUBMITTED" && (exam.remaining == null || exam.remaining > 0);
    let expandedIdx = data.questions.findIndex((q) => !q.isCorrect);
    if (expandedIdx < 0) expandedIdx = 0;

    function renderResult() {
      document.getElementById("resultMain").innerHTML = `
        <div class="glass-card" style="padding:24px 20px;text-align:center">
          <p style="margin:0 0 10px;font-size:13px;font-weight:500;color:var(--stu-muted)">${escapeHtml(data.examName)}</p>
          <div style="position:relative;width:128px;height:128px;margin:0 auto 16px;display:flex;align-items:center;justify-content:center">
            <svg style="position:absolute;inset:0;transform:rotate(-90deg)" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(193,198,215,0.3)" stroke-width="8"/>
              <circle cx="60" cy="60" r="52" fill="none" stroke="#007aff" stroke-width="8" stroke-linecap="round"
                stroke-dasharray="${circ}" stroke-dashoffset="${dashOff}" style="transition:stroke-dashoffset 0.9s ease-out"/>
            </svg>
            <div class="score-pop" style="display:flex;flex-direction:column;align-items:center">
              <span style="font-size:36px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums">${data.score}</span>
              <span style="font-size:12px;color:var(--stu-muted);margin-top:3px">/ ${data.maxScore} 分</span>
            </div>
          </div>
          <div style="display:flex;border-top:1px solid rgba(193,198,215,.25);padding-top:14px">
            <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;border-right:1px solid rgba(193,198,215,.25)">
              <strong style="font-size:20px;color:#34c759">${correctCount}</strong>
              <span style="font-size:11px;color:var(--stu-muted)">正确</span>
            </div>
            <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;border-right:1px solid rgba(193,198,215,.25)">
              <strong style="font-size:20px;color:#ff3b30">${wrongCount}</strong>
              <span style="font-size:11px;color:var(--stu-muted)">错误</span>
            </div>
            <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:2px">
              <strong style="font-size:20px;color:var(--stu-muted)">${formatElapsedShort(data.elapsedSec)}</strong>
              <span style="font-size:11px;color:var(--stu-muted)">用时</span>
            </div>
          </div>
        </div>

        <div style="display:flex;gap:10px">
          <a class="stu-btn outline" href="${backHref}" style="flex:1">返回科目列表</a>
          ${canRepeat ? `<a class="stu-btn primary" href="./student-exam.html?id=${exam.id}&fromSub=${encodeURIComponent(exam.subject)}" style="flex:1">再次作答</a>` : ""}
        </div>

        <div>
          <h2 style="margin:6px 4px 10px;font-size:15px;font-weight:650">逐题详情（点击展开答案与解析）</h2>
          <div style="display:flex;flex-direction:column;gap:10px">
            ${data.questions.map((q, i) => {
              const exp = expandedIdx === i;
              return `
                <div class="res-q-card ${q.isCorrect ? "correct" : "wrong"}">
                  <button class="res-q-btn" type="button" data-res-toggle="${i}">
                    <span class="res-q-icon">${q.isCorrect ? "✓" : "✗"}</span>
                    <div style="min-width:0;flex:1">
                      <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
                        <span style="font-size:11px;font-weight:600;color:var(--stu-muted)">${i + 1}. ${TYPE_LABELS[q.type]}</span>
                        <span style="margin-left:auto;font-size:11px;font-weight:600;color:${q.isCorrect ? "#34c759" : "#ff3b30"}">${q.isCorrect ? `+${q.scoreGot}` : `0/${q.score}`} 分</span>
                      </div>
                      <div style="font-size:14px;line-height:1.45;color:var(--stu-text)">${escapeHtml(String(q.stem || "").replace(BLANK_RE, "____"))}</div>
                    </div>
                    <span style="color:var(--stu-muted);transform:${exp ? "rotate(90deg)" : "rotate(0deg)"};transition:transform .2s">${ICONS.chevRight}</span>
                  </button>
                  ${exp ? `
                    <div style="padding:0 15px 15px 51px;font-size:13px;line-height:1.6">
                      <div style="display:flex;flex-wrap:wrap;gap:6px 16px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.78);margin-bottom:8px">
                        <span>你的作答：<strong style="color:${q.isCorrect ? "#18794e" : "#ff3b30"}">${escapeHtml(formatChosenText(q, q.chosen))}</strong></span>
                        ${q.isCorrect ? "" : `<span>正确答案：<strong style="color:#18794e">${escapeHtml(formatAnswerText(q))}</strong></span>`}
                      </div>
                      ${q.analysis ? `<div style="color:var(--stu-muted)">解析：${escapeHtml(q.analysis)}</div>` : ""}
                    </div>
                  ` : ""}
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
    }

    document.getElementById("resultMain").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-res-toggle]");
      if (btn) {
        const idx = Number(btn.dataset.resToggle);
        expandedIdx = expandedIdx === idx ? -1 : idx;
        renderResult();
      }
    });

    renderResult();
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. 错题本列表页（student-wrong.html —— 1:1 ExamGroupCard + 科目/状态筛选）
  // ═══════════════════════════════════════════════════════════════════════════
  if (page === "wrong") {
    renderTabBar("wrong");
    let subFilter = "";
    let statusFilter = "all"; // all | unmastered | mastered
    const subjects = [...new Set(state.wrongGroups.map((g) => g.subject))];

    function renderWrong() {
      const allItems = state.wrongGroups.flatMap((g) => g.items);
      const unmasteredTotal = allItems.filter((i) => !i.mastered).length;
      document.getElementById("wrongTotalBadge").textContent = `${unmasteredTotal} 道待巩固`;

      document.getElementById("wrongSubjectChips").innerHTML = `
        <button class="stu-chip${!subFilter ? " active" : ""}" type="button" data-w-sub="">全部科目</button>
        ${subjects.map((s) => `<button class="stu-chip${subFilter === s ? " active" : ""}" type="button" data-w-sub="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join("")}
      `;
      document.querySelectorAll("[data-w-status]").forEach((b) => b.classList.toggle("active", b.dataset.wStatus === statusFilter));

      const groups = state.wrongGroups
        .filter((g) => !subFilter || g.subject === subFilter)
        .map((g) => ({
          ...g,
          visibleCount: g.items.filter((i) => {
            if (statusFilter === "unmastered") return !i.mastered;
            if (statusFilter === "mastered") return i.mastered;
            return true;
          }).length,
        }))
        .filter((g) => g.visibleCount > 0);

      document.getElementById("wrongGroupList").innerHTML = groups.length
        ? groups.map((g) => {
            const col = subjectColors[g.subject] || { bg: "#eef0f5", fg: "#414755" };
            const mastered = g.items.filter((i) => i.mastered).length;
            return `
              <a class="wrong-group-card" href="./student-wrong-detail.html?examId=${g.examId}">
                <div style="min-width:0;flex:1">
                  <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px">
                    <span class="stu-badge" style="background:${col.bg};color:${col.fg}">${escapeHtml(g.subject)}</span>
                  </div>
                  <div style="font-size:16px;font-weight:600;color:var(--stu-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(g.examName)}</div>
                  <div style="margin-top:3px;font-size:12px;color:var(--stu-muted)">
                    ${g.visibleCount} 道错题
                    ${mastered > 0 ? `<span style="margin-left:6px;color:#34c759">· 已掌握 ${mastered}</span>` : ""}
                  </div>
                </div>
                ${ICONS.chevRight}
              </a>
            `;
          }).join("")
        : '<div class="glass-card" style="padding:36px;text-align:center;color:var(--stu-muted)">当前筛选下暂无错题</div>';
    }

    document.getElementById("wrongSubjectChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-w-sub]");
      if (btn) { subFilter = btn.dataset.wSub; renderWrong(); }
    });
    document.getElementById("wrongStatusSeg").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-w-status]");
      if (btn) { statusFilter = btn.dataset.wStatus; renderWrong(); }
    });

    renderWrong();
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. 错题记忆与重做页（student-wrong-detail.html —— 1:1 wrong/[examId]）
  // ═══════════════════════════════════════════════════════════════════════════
  if (page === "wrong-detail") {
    const params = new URLSearchParams(window.location.search);
    const examId = Number(params.get("examId")) || state.wrongGroups[0].examId;
    const group = state.wrongGroups.find((g) => g.examId === examId) || state.wrongGroups[0];
    let mode = "memory"; // memory | redo
    let redoIdx = 0;
    const redoChosenMap = {};
    const redoResultMap = {};

    document.getElementById("wdTitle").textContent = group.examName;
    document.getElementById("wdCountBadge").textContent = `${group.items.length} 道`;

    function renderWrongDetail() {
      document.querySelectorAll("[data-wd-mode]").forEach((b) => b.classList.toggle("active", b.dataset.wdMode === mode));
      const main = document.getElementById("wdMain");
      const nav = document.getElementById("wdRedoNav");

      if (mode === "memory") {
        nav.hidden = true;
        main.style.paddingBottom = "44px";
        main.innerHTML = group.items.map((it, i) => `
          <article class="exam-q-card" style="padding:18px">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
              <span class="stu-badge inprog">${i + 1}. ${TYPE_LABELS[it.type]}</span>
              <span class="stu-badge ${it.mastered ? "done" : "expired"}">${it.mastered ? "已掌握" : `重做 ${it.redoCount} 次`}</span>
            </div>
            <p style="margin:0 0 12px;font-size:16px;font-weight:600;line-height:1.55">${escapeHtml(it.stem)}</p>
            <div style="padding:10px 12px;border-radius:12px;background:rgba(52,199,89,.08);font-size:13px;line-height:1.55">
              <div>上次作答：<strong style="color:#ff3b30">${escapeHtml(formatChosenText(it, it.myChosen))}</strong></div>
              <div>正确答案：<strong style="color:#18794e">${escapeHtml(formatAnswerText(it))}</strong></div>
              ${it.analysis ? `<div style="margin-top:6px;color:var(--stu-muted)">解析：${escapeHtml(it.analysis)}</div>` : ""}
            </div>
          </article>
        `).join("");
        return;
      }

      // 重做模式
      nav.hidden = false;
      main.style.paddingBottom = "108px";
      const it = group.items[redoIdx];
      const chosen = redoChosenMap[it.id] || (it.type === "FILL_BLANK" ? Array(countBlanks(it.stem)).fill("") : []);
      const res = redoResultMap[it.id] || null;
      document.getElementById("wdProgressText").textContent = `${redoIdx + 1} / ${group.items.length}`;
      document.getElementById("wdPrevBtn").disabled = redoIdx === 0;
      document.getElementById("wdNextBtn").disabled = redoIdx === group.items.length - 1;

      main.innerHTML = `
        <article class="exam-q-card">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px">
            <span class="stu-badge inprog">${TYPE_LABELS[it.type]}</span>
            <span class="stu-badge ${it.mastered ? "done" : "expired"}">${it.mastered ? "已掌握" : "待巩固"}</span>
          </div>
          ${renderStemMarkup(it, chosen, { editable: !res, dataAttr: "data-wd-blank" })}
          ${renderQuestionOptionsHtml(it, chosen, { submitted: Boolean(res), optAttr: "data-wd-opt" })}
          ${res ? `
            <div style="margin-top:16px;border-radius:16px;padding:13px 14px;font-size:13.5px;line-height:1.55;background:${res.ok ? "rgba(52,199,89,.12)" : "rgba(255,59,48,.10)"};color:${res.ok ? "#18794e" : "#c62828"}">
              <strong>${res.ok ? "✓ 答对了！已自动标记为「已掌握」" : `✗ 仍未答对 · 正确答案：${escapeHtml(formatAnswerText(it))}`}</strong>
              ${it.analysis ? `<div style="margin-top:6px;color:var(--stu-text)">解析：${escapeHtml(it.analysis)}</div>` : ""}
            </div>
          ` : `
            <div style="display:flex;justify-content:flex-end;margin-top:16px">
              <button class="stu-btn primary" type="button" id="wdCheckBtn" ${hasValidAnswer(it, chosen) ? "" : "disabled"}>提交检查</button>
            </div>
          `}
        </article>
      `;
    }

    document.getElementById("wdModeSeg").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-wd-mode]");
      if (btn) { mode = btn.dataset.wdMode; renderWrongDetail(); }
    });
    document.getElementById("wdMain").addEventListener("click", (e) => {
      const opt = e.target.closest("[data-wd-opt]");
      if (opt) {
        const it = group.items[redoIdx];
        if (redoResultMap[it.id]) return;
        const k = opt.dataset.wdOpt;
        if (it.type === "MULTIPLE_CHOICE") {
          const cur = new Set(redoChosenMap[it.id] || []);
          if (cur.has(k)) cur.delete(k); else cur.add(k);
          redoChosenMap[it.id] = [...cur].sort();
        } else {
          redoChosenMap[it.id] = [k];
        }
        renderWrongDetail();
        return;
      }
      if (e.target.id === "wdCheckBtn") {
        const it = group.items[redoIdx];
        const ok = gradeQuestion(it, redoChosenMap[it.id]);
        it.redoCount = (it.redoCount || 0) + 1;
        if (ok) it.mastered = true;
        redoResultMap[it.id] = { ok };
        saveState();
        toast(ok ? "答对了！已标记为已掌握" : "已记录重做次数");
        renderWrongDetail();
      }
    });
    document.getElementById("wdMain").addEventListener("input", (e) => {
      const inp = e.target.closest("[data-wd-blank]");
      if (!inp) return;
      const it = group.items[redoIdx];
      const cur = Array.isArray(redoChosenMap[it.id]) ? [...redoChosenMap[it.id]] : Array(countBlanks(it.stem)).fill("");
      cur[Number(inp.dataset.wdBlank)] = inp.value;
      redoChosenMap[it.id] = cur;
      const btn = document.getElementById("wdCheckBtn");
      if (btn) btn.disabled = !hasValidAnswer(it, cur);
    });
    document.getElementById("wdPrevBtn").addEventListener("click", () => { if (redoIdx > 0) { redoIdx -= 1; renderWrongDetail(); } });
    document.getElementById("wdNextBtn").addEventListener("click", () => { if (redoIdx < group.items.length - 1) { redoIdx += 1; renderWrongDetail(); } });

    renderWrongDetail();
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. 学生个人中心（student-me.html —— 1:1 还原 StudentMePage）
  // ═══════════════════════════════════════════════════════════════════════════
  if (page === "me") {
    renderTabBar("me");

    function renderMe() {
      const doneExamsCount = state.exams.filter((e) => e.status === "SUBMITTED" || e.status === "EXPIRED_SUBMITTED").length;
      const totalWrong = state.wrongGroups.flatMap((g) => g.items).filter((i) => !i.mastered).length;
      document.getElementById("meAvatar").textContent = studentProfile.name.slice(0, 1);
      document.getElementById("meName").textContent = studentProfile.name;
      document.getElementById("meMeta").textContent = `学号 ${studentProfile.studentNo} · ${studentProfile.className}`;
      document.getElementById("meStatsGrid").innerHTML = `
        <div class="glass-card" style="padding:20px;border-radius:18px;display:flex;flex-direction:column;align-items:center;gap:4px">
          <span style="font-size:32px;font-weight:700;line-height:1;color:#007aff;font-variant-numeric:tabular-nums">${doneExamsCount}</span>
          <span style="font-size:12px;color:var(--stu-muted)">完成考试 / 练习</span>
        </div>
        <div class="glass-card" style="padding:20px;border-radius:18px;display:flex;flex-direction:column;align-items:center;gap:4px">
          <span style="font-size:32px;font-weight:700;line-height:1;color:#ff3b30;font-variant-numeric:tabular-nums">${totalWrong}</span>
          <span style="font-size:12px;color:var(--stu-muted)">待巩固错题</span>
        </div>
      `;
    }

    document.getElementById("mePwdBtn").addEventListener("click", () => {
      document.getElementById("stuPwdForm").reset();
      document.getElementById("stuPwdErr").hidden = true;
      document.getElementById("stuPwdDialog").showModal();
    });
    document.getElementById("stuPwdCancel").addEventListener("click", () => document.getElementById("stuPwdDialog").close());
    document.getElementById("stuPwdForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const p1 = document.getElementById("stuNewPwd").value;
      const p2 = document.getElementById("stuConfPwd").value;
      const err = document.getElementById("stuPwdErr");
      if (p1 !== p2) {
        err.textContent = "两次输入的新密码不一致";
        err.hidden = false;
        return;
      }
      document.getElementById("stuPwdDialog").close();
      toast("密码已修改（演示状态已保存）");
    });
    document.getElementById("resetDemoStateBtn").addEventListener("click", () => {
      resetState();
      renderMe();
      toast("已重置全部学生端演示数据与作答记录");
    });

    renderMe();
  }
})();
