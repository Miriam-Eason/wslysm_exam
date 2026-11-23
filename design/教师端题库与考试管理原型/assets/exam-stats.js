(() => {
  const { subjectColors, escapeHtml, icon, normalize } = window.DEMO;
  const STORE = window.APP_STORE;
  const storeState = STORE ? STORE.get() : null;
  const exams = storeState ? storeState.exams : window.EXAM_DEMO.exams;
  const classes = storeState ? storeState.classes : window.EXAM_DEMO.classes;
  function classNames(ex) {
    return ex.classIds.map((id) => classes.find((c) => c.id === id)?.name).filter(Boolean);
  }

  document.querySelectorAll("[data-icon]").forEach((node) => {
    node.innerHTML = icon(node.dataset.icon, 16);
  });

  const params = new URLSearchParams(window.location.search);
  const requestedId = Number(params.get("id"));
  const exam = exams.find((item) => item.id === requestedId)
    || exams.find((item) => !item.archived && item.attemptCount > 0)
    || exams[0];

  // 演示多班级切换：若原考试单班，也补充显示 2 个演示班级方便教师检验多班分班统计能力
  const examClasses = classNames(exam).length >= 2
    ? classNames(exam)
    : [...new Set([...classNames(exam), "25普职融通4班"])];

  document.getElementById("statsDetailLink").href = `./exam-detail.html?id=${exam.id}`;
  document.getElementById("mobileDetailLink").href = `./exam-detail.html?id=${exam.id}`;

  const classSelect = document.getElementById("statsClassFilter");
  classSelect.innerHTML = '<option value="">全部参与班级（汇总）</option>' + examClasses.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");

  const maxScore = exam.questionCount;
  const subjectColor = (subjectColors[exam.subject] || {}).fg || "#536176";
  const familyNames = ["王", "李", "张", "陈", "刘", "周", "吴", "徐", "孙", "马", "朱", "胡", "郭", "何", "高", "林", "罗", "郑"];
  const givenNames = ["雨桐", "欣怡", "思远", "梓涵", "子轩", "若琳", "嘉诚", "心怡", "明轩", "语桐", "俊杰", "佳宁", "宇航", "梦瑶", "文博", "安然", "书涵", "晨阳"];
  const percentPattern = [94, 88, 91, 76, 84, 63, 71, 57, 82, 67, 96, 74, 52, 86, 61, 78, 43, 89, 69, 97, 55, 80, 64, 90, 72, 58, 85, 68, 48, 92];

  const liveStuSub = storeState?.studentSubmissionsByExam?.[exam.id] || null;
  const allStudents = Array.from({ length: 42 }, (_, index) => {
    if (index === 0 && liveStuSub) {
      return {
        index,
        name: liveStuSub.name,
        studentNo: liveStuSub.studentNo,
        className: liveStuSub.className,
        submitted: true,
        percent: liveStuSub.percent,
        score: liveStuSub.score,
        maxOverride: liveStuSub.maxScore,
        attemptCount: liveStuSub.attemptCount,
        submittedAt: liveStuSub.submittedAt,
        liveQuestions: liveStuSub.questions,
      };
    }
    const className = examClasses[index % examClasses.length];
    const submitted = index < 34;
    const basePct = percentPattern[index % percentPattern.length];
    const percent = submitted ? Math.max(35, Math.min(99, basePct - (className === examClasses[1] ? 4 : 0))) : 0;
    const score = submitted ? Math.round((maxScore * percent) / 100) : null;
    return {
      index,
      name: `${familyNames[index % familyNames.length]}${givenNames[(index * 5) % givenNames.length]}`,
      studentNo: `2025${String(1400 + index * 7).padStart(4, "0")}`,
      className,
      submitted,
      percent,
      score,
      attemptCount: submitted ? 1 + (index % 3) : 0,
      submittedAt: submitted ? new Date(new Date(exam.createdAt).getTime() + (index + 1) * 36e5).toISOString() : null,
    };
  });

  const questionSeeds = [
    {
      type: "单选",
      stem: "食品留样应在冷藏条件下保存多长时间？",
      baseAcc: 92,
      answer: "C. 48 小时",
      options: [
        { key: "A", text: "12 小时", rate: 3, correct: false },
        { key: "B", text: "24 小时", rate: 4, correct: false },
        { key: "C", text: "48 小时", rate: 92, correct: true },
        { key: "D", text: "72 小时", rate: 1, correct: false },
      ],
    },
    {
      type: "单选",
      stem: "下列哪种做法最符合食品原料离地存放要求？",
      baseAcc: 86,
      answer: "B. 离地 10 cm、离墙 10 cm",
      options: [
        { key: "A", text: "离地 5 cm、离墙 5 cm", rate: 9, correct: false },
        { key: "B", text: "离地 10 cm、离墙 10 cm", rate: 86, correct: true },
        { key: "C", text: "紧贴墙面堆放防潮", rate: 3, correct: false },
        { key: "D", text: "直接放在地砖上", rate: 2, correct: false },
      ],
    },
    { type: "判断", stem: "留样容器可以直接使用未消毒的普通餐盒。", baseAcc: 78, answer: "错误", options: null },
    {
      type: "多选",
      stem: "食品留样记录应包含哪些信息？",
      baseAcc: 71,
      answer: "A/B/C 留样时间、留样人、餐次、品名、数量",
      options: [
        { key: "A", text: "品名与餐次", rate: 95, correct: true },
        { key: "B", text: "留样时间与日期", rate: 88, correct: true },
        { key: "C", text: "留样人姓名", rate: 81, correct: true },
        { key: "D", text: "采购单价", rate: 12, correct: false },
      ],
    },
    { type: "填空", stem: "每份留样食品的净含量应不少于____克。", baseAcc: 64, answer: "125 克", options: null },
    {
      type: "单选",
      stem: "冷藏留样食品的存放温度应控制在？",
      baseAcc: 58,
      answer: "B. 0–4 ℃",
      options: [
        { key: "A", text: "-18 ℃ 以下", rate: 24, correct: false },
        { key: "B", text: "0–4 ℃", rate: 58, correct: true },
        { key: "C", text: "8–12 ℃", rate: 15, correct: false },
        { key: "D", text: "常温即可", rate: 3, correct: false },
      ],
    },
    { type: "判断", stem: "留样食品到期后可以作为员工餐继续使用。", baseAcc: 51, answer: "错误", options: null },
    {
      type: "多选",
      stem: "发现留样异常时，正确的处理方式包括？",
      baseAcc: 43,
      answer: "A/B/C 立即封存、上报、配合复检",
      options: [
        { key: "A", text: "立即封存留样柜", rate: 82, correct: true },
        { key: "B", text: "第一时间上报负责人", rate: 76, correct: true },
        { key: "C", text: "配合留样复检溯源", rate: 61, correct: true },
        { key: "D", text: "自行销毁避免追责", rate: 14, correct: false },
      ],
    },
  ];

  let selectedClass = "";
  let studentStatusFilter = "all";
  let studentQuery = "";
  const expandedQuestionIndices = new Set([6]);

  function fmtScore(value) {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
  }
  function toneClass(value) {
    return value >= 80 ? "high" : value >= 60 ? "mid" : "low";
  }
  function fmtTime(value) {
    return new Date(value).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function showToast(msg) {
    const node = document.createElement("div");
    node.className = "toast success";
    node.innerHTML = `${icon("check", 16)}<span>${escapeHtml(msg)}</span>`;
    document.getElementById("toastRegion").appendChild(node);
    window.setTimeout(() => node.remove(), 2500);
  }

  function scopedStudents() {
    return allStudents
      .filter((s) => !selectedClass || s.className === selectedClass)
      .sort((a, b) => (a.submitted !== b.submitted ? (a.submitted ? -1 : 1) : (b.percent - a.percent) || (a.index - b.index)));
  }

  function renderAll() {
    const classStudents = scopedStudents();
    const submittedStudents = classStudents.filter((s) => s.submitted);
    const totalStudents = classStudents.length;
    const submittedCount = submittedStudents.length;
    const percentages = submittedStudents.map((s) => s.percent);
    const averagePct = Math.round(percentages.reduce((s, v) => s + v, 0) / Math.max(1, percentages.length));
    const averageScore = Math.round((submittedStudents.reduce((s, st) => s + (st.score || 0), 0) / Math.max(1, submittedCount)) * 10) / 10;
    const passRate = Math.round((percentages.filter((v) => v >= 60).length / Math.max(1, percentages.length)) * 100);
    const highScore = submittedCount ? Math.max(...submittedStudents.map((s) => s.score || 0)) : 0;
    const lowScore = submittedCount ? Math.min(...submittedStudents.map((s) => s.score || 0)) : 0;

    // Header
    document.title = `${exam.name} · 成绩统计`;
    document.getElementById("examTitle").textContent = exam.name;
    const chips = [
      `<span class="subject-chip" style="background:${(subjectColors[exam.subject] || {}).bg || "#eef0f5"};color:${subjectColor}">${escapeHtml(exam.subject || "未归类")}</span>`,
      ...(selectedClass ? [`<span>当前班级：<strong>${escapeHtml(selectedClass)}</strong></span>`] : examClasses.map((name) => `<span>${escapeHtml(name)}</span>`)),
      `<span class="dot"></span><span>${exam.questionCount} 题</span>`,
      `<span class="dot"></span><span>${submittedCount}/${totalStudents} 人已交</span>`,
    ];
    document.getElementById("examMeta").innerHTML = chips.join("");

    // KPI
    const kpis = [
      { label: "提交人数", value: String(submittedCount), sub: `${selectedClass || "全部班级"}共 ${totalStudents} 人`, icon: "users" },
      { label: "平均得分", value: fmtScore(averageScore), sub: `满分 ${maxScore} 分（${averagePct}%）`, icon: "trendUp" },
      { label: "及格率", value: `${passRate}%`, sub: "≥ 60% 满分", icon: "target" },
      { label: "最高 / 最低", value: `${highScore} / ${lowScore}`, sub: "已提交作答", icon: "award" },
    ];
    document.getElementById("overview").innerHTML = kpis.map((item) => `
      <div class="kpi-card">
        <div class="kpi-top"><span>${item.label}</span><span class="kpi-icon">${icon(item.icon, 15)}</span></div>
        <div class="kpi-value">${item.value}</div>
        <div class="kpi-sub">${item.sub}</div>
      </div>
    `).join("");

    // Buckets
    const bucketDefs = [
      { range: "90–100", min: 90, upper: 101, tone: "#34c759" },
      { range: "80–89", min: 80, upper: 90, tone: "#69bf63" },
      { range: "70–79", min: 70, upper: 80, tone: "#f2bd4b" },
      { range: "60–69", min: 60, upper: 70, tone: "#f09a42" },
      { range: "0–59", min: 0, upper: 60, tone: "#e05b52" },
    ];
    const buckets = bucketDefs.map((b) => ({
      ...b,
      count: percentages.filter((v) => v >= b.min && v < b.upper).length,
    }));
    const maxBucket = Math.max(1, ...buckets.map((b) => b.count));
    document.getElementById("scoreBuckets").innerHTML = `
      <div class="bucket-list">
        ${buckets.map((bucket) => `
          <div class="bucket-row">
            <span class="bucket-range">${bucket.range}</span>
            <div class="bucket-track"><div class="bucket-fill" style="width:${bucket.count ? Math.max(2, (bucket.count / maxBucket) * 100) : 0}%;background:${bucket.tone}"></div></div>
            <span class="bucket-count">${bucket.count}</span>
          </div>
        `).join("")}
      </div>
      <div class="bucket-legend">
        <span>平均得分率 <strong>${averagePct}%</strong></span>
        <span>及格率 <strong>${passRate}%</strong></span>
        <span>样本 <strong>${submittedCount} 份</strong></span>
      </div>
    `;

    // Questions with expandable optionRates
    const classShift = selectedClass === examClasses[1] ? -4 : (selectedClass === examClasses[0] ? 3 : 0);
    document.getElementById("questionStats").innerHTML = questionSeeds.map((q, i) => {
      const idx = i + 1;
      const acc = Math.max(25, Math.min(98, q.baseAcc + classShift));
      const correctCount = Math.round((acc / 100) * submittedCount);
      const isExpanded = expandedQuestionIndices.has(idx);
      const hasOptions = Array.isArray(q.options);
      return `
        <article class="question-stat">
          <div class="question-stat-row">
            <span class="question-index">${idx}</span>
            <div class="question-main">
              <div class="question-label-line">
                <span class="qtype">${q.type}</span>
                <span class="qscore">${idx <= 2 ? 1 : 2} 分</span>
              </div>
              <p class="question-stem">${escapeHtml(q.stem)}</p>
            </div>
            <div class="question-accuracy">
              <div class="accuracy-number ${toneClass(acc)}">${acc}%</div>
              <div class="accuracy-sub">${correctCount}/${submittedCount} 人对</div>
            </div>
          </div>
          <div class="accuracy-track">
            <div class="accuracy-fill" style="width:${Math.max(2, acc)}%;background:${acc >= 80 ? "#34c759" : acc >= 60 ? "#f3a52d" : "#e05b52"}"></div>
          </div>
          ${hasOptions ? `
            <button class="q-expand-toggle" type="button" data-toggle-qopt="${idx}">
              ${isExpanded ? "收起选项分布 ▲" : "查看选项选择率分布 ▼"}
            </button>
            ${isExpanded ? `
              <div class="option-rates-box">
                ${q.options.map((opt) => {
                  const rate = opt.correct ? acc : opt.rate;
                  return `
                    <div class="option-rate-row">
                      <span class="option-key-dot${opt.correct ? " correct" : ""}">${opt.key}</span>
                      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:${opt.correct ? "var(--text)" : "var(--muted)"};font-weight:${opt.correct ? 650 : 400}">${escapeHtml(opt.text)}</span>
                      <div class="option-rate-bar"><div class="option-rate-fill${opt.correct ? " correct" : ""}" style="width:${Math.max(2, rate)}%"></div></div>
                      <span style="text-align:right;font-variant-numeric:tabular-nums;color:var(--muted)">${rate}%</span>
                    </div>
                  `;
                }).join("")}
              </div>
            ` : ""}
          ` : ""}
        </article>
      `;
    }).join("");

    // Students filtered
    const qNorm = normalize(studentQuery);
    const visibleStudents = classStudents.filter((s) => {
      if (studentStatusFilter === "submitted" && !s.submitted) return false;
      if (studentStatusFilter === "unsubmitted" && s.submitted) return false;
      if (studentStatusFilter === "failed" && (!s.submitted || s.percent >= 60)) return false;
      if (qNorm && !normalize(`${s.name} ${s.studentNo} ${s.className}`).includes(qNorm)) return false;
      return true;
    });

    document.getElementById("studentSummary").textContent = `共 ${totalStudents} 人，已交卷 ${submittedCount} 人，未交卷 ${totalStudents - submittedCount} 人`;
    document.getElementById("studentCountLabel").innerHTML = `当前显示 <strong>${visibleStudents.length}</strong> 人`;
    document.getElementById("studentList").innerHTML = visibleStudents.length
      ? visibleStudents.map((student, rank) => `
          <button class="student-row${student.submitted ? "" : " unsubmitted"}" type="button" ${student.submitted ? `data-student-index="${student.index}"` : "disabled"}>
            <span class="student-rank">${student.submitted ? rank + 1 : "—"}</span>
            <span class="student-name">
              ${escapeHtml(student.name)}
              <span class="student-number">${student.studentNo}</span>
              <span class="student-submit-mobile">${escapeHtml(student.className)}${student.submitted ? ` · ${fmtTime(student.submittedAt)}` : " · 未交卷"}</span>
            </span>
            <span class="student-class">${escapeHtml(student.className)}</span>
            <span class="student-score">${student.submitted ? `${student.score}<small> / ${maxScore}</small>` : "未交卷"}</span>
            <span class="student-count">${student.attemptCount || "—"} 次</span>
            <span class="student-time">${student.submitted ? fmtTime(student.submittedAt) : "—"}</span>
            <span class="chevron">${student.submitted ? icon("chevronRight", 15) : ""}</span>
          </button>
        `).join("")
      : '<div style="padding:24px;text-align:center;color:var(--muted);font-size:13px">当前条件下无匹配学生</div>';
  }

  function openStudentDetail(student) {
    const scoreCap = student.maxOverride || maxScore;
    document.getElementById("studentDetailTitle").textContent = student.name;
    document.getElementById("studentDetailSub").textContent = `${student.studentNo} · ${student.className}`;
    const hasLive = Array.isArray(student.liveQuestions) && student.liveQuestions.length > 0;
    const drillList = hasLive ? student.liveQuestions : questionSeeds.slice(0, 4);
    document.getElementById("studentDetailBody").innerHTML = `
      <div class="student-score-summary">
        <strong>${student.score} / ${scoreCap} 分</strong>
        <span>·</span><span>第 ${student.attemptCount} 次作答</span>
        <span>·</span><span>${fmtTime(student.submittedAt)}</span>
      </div>
      <div class="detail-questions">
        ${drillList.map((question, index) => {
          const correct = hasLive ? question.isCorrect : ((index + student.index) % 3 !== 0);
          const qType = hasLive ? ({ SINGLE_CHOICE: "单选", MULTIPLE_CHOICE: "多选", TRUE_FALSE: "判断", FILL_BLANK: "填空" }[question.type] || "单选") : question.type;
          const qScore = hasLive ? question.score : (index < 2 ? 1 : 2);
          const ansText = hasLive ? (Array.isArray(question.answer) ? (question.type === "FILL_BLANK" ? question.answer.map((a) => a[0]).join("；") : question.answer.join("、")) : String(question.answer || "")) : question.answer;
          const chText = hasLive ? (Array.isArray(question.chosen) && question.chosen.length ? question.chosen.join("、") : "未填") : (correct ? "回答正确" : "回答错误");
          return `
            <article class="wrong-card ${correct ? "correct" : "wrong"}">
              <div class="wrong-head">${icon(correct ? "check" : "x", 14)}<strong>第 ${index + 1} 题</strong><span>${qType} · ${qScore} 分</span></div>
              <p class="wrong-stem">${escapeHtml(question.stem)}</p>
              <p class="answer-line">该生答案：<strong class="${correct ? "answer-ok" : "answer-bad"}">${escapeHtml(chText)}</strong></p>
              ${correct ? "" : `<p class="answer-line">正确答案：<strong class="answer-ok">${escapeHtml(ansText)}</strong></p>`}
            </article>
          `;
        }).join("")}
      </div>
    `;
    const dialog = document.getElementById("studentDetail");
    dialog.showModal();
    document.body.classList.add("modal-open");
  }

  classSelect.addEventListener("change", () => {
    selectedClass = classSelect.value;
    renderAll();
  });
  document.getElementById("exportStatsBtn").addEventListener("click", () => {
    const scopeText = selectedClass || "全部班级";
    const scoped = scopedStudents();
    const rows = [
      ["学号", "姓名", "班级", "状态", "得分", "得分率", "作答次数", "提交时间"],
      ...scoped.map((s) => [
        s.studentNo,
        s.name,
        s.className,
        s.submitted ? "已交卷" : "未交卷",
        s.submitted ? s.score : "",
        s.submitted ? `${s.percent}%` : "",
        s.attemptCount || 0,
        s.submitted ? fmtTime(s.submittedAt) : "",
      ]),
    ];
    const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${exam.name}_${scopeText}_成绩单.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    showToast(`已导出《${exam.name}_${scopeText}_成绩单.csv》（Excel 可直接打开）`);
  });
  document.getElementById("questionStats").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-toggle-qopt]");
    if (!btn) return;
    const idx = Number(btn.dataset.toggleQopt);
    if (expandedQuestionIndices.has(idx)) expandedQuestionIndices.delete(idx);
    else expandedQuestionIndices.add(idx);
    renderAll();
  });
  document.getElementById("studentFilterTabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-stu-filter]");
    if (!btn) return;
    studentStatusFilter = btn.dataset.stuFilter;
    document.querySelectorAll("[data-stu-filter]").forEach((b) => b.classList.toggle("active", b === btn));
    renderAll();
  });
  document.getElementById("studentSearchInput").addEventListener("input", (e) => {
    studentQuery = e.target.value.trim();
    renderAll();
  });
  document.getElementById("studentList").addEventListener("click", (e) => {
    const row = e.target.closest("[data-student-index]");
    if (!row) return;
    const student = allStudents.find((item) => item.index === Number(row.dataset.studentIndex));
    if (student) openStudentDetail(student);
  });

  const detail = document.getElementById("studentDetail");
  document.getElementById("closeStudentDetail").addEventListener("click", () => detail.close());
  detail.addEventListener("close", () => document.body.classList.remove("modal-open"));

  document.addEventListener("click", (event) => {
    const toastTrigger = event.target.closest("[data-toast]");
    if (toastTrigger) showToast(toastTrigger.dataset.toast);
  });

  renderAll();
})();
