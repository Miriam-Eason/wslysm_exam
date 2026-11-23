(() => {
  const STORE_KEY = "wslysm_unified_demo_v2";
  const STORE_VERSION = "20261118-5";

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function buildPracticePoolForSubject(s, subjectName, bankId = "") {
    const meta = s.studentPracticeMeta?.[subjectName];
    if (!meta || !Array.isArray(meta.openBanks) || !meta.openBanks.length) return [];
    const D = window.DEMO || {};
    const targetBanks = bankId
      ? meta.openBanks.filter((b) => String(b.id) === String(bankId))
      : meta.openBanks;
    const pool = [];
    targetBanks.forEach((b) => {
      const storedQs = s.bankQuestions?.[b.id];
      let qs;
      if (Array.isArray(storedQs) && storedQs.length && storedQs[0].subject === subjectName) {
        qs = storedQs.slice(0, 18);
      } else {
        const cap = Math.min(Number(b.count) || 12, 12);
        qs = typeof D.generateBankQuestions === "function"
          ? D.generateBankQuestions({ id: b.id, name: b.name, subject: subjectName, questionCount: cap })
          : [];
      }
      qs.forEach((q, idx) => {
        pool.push({
          ...q,
          id: q.id || (b.id * 1000 + idx + 1),
          bankId: b.id,
          bankName: b.name,
          unit: q.unit || "综合单元",
          knowledgePoint: q.knowledgePoint || q.kp || "核心考点",
        });
      });
    });
    return pool;
  }

  function seedPracticeRecordsIfMissing(s) {
    if (s.studentPracticeRecords && Object.keys(s.studentPracticeRecords).length > 0) return false;
    const records = {};
    const subjects = Object.keys(s.studentPracticeMeta || {});
    subjects.forEach((sub) => {
      const qs = buildPracticePoolForSubject(s, sub);
      qs.forEach((q, idx) => {
        const mod = idx % 10;
        if (mod < 4) {
          const ans = Array.isArray(q.answer)
            ? (q.type === "FILL_BLANK" ? q.answer.map((a) => (Array.isArray(a) ? a[0] : a)) : [...q.answer])
            : ["A"];
          records[q.id] = { status: "correct", chosen: ans, flagged: false };
        } else if (mod === 4 || mod === 5) {
          let wrongAns;
          if (q.type === "FILL_BLANK") wrongAns = (q.answer || [["参数"]]).map(() => "待巩固");
          else if (q.type === "TRUE_FALSE") wrongAns = [q.answer?.[0] === "T" ? "F" : "T"];
          else wrongAns = [(q.options || []).find((o) => !(q.answer || []).includes(o.key))?.key || "D"];
          records[q.id] = { status: "wrong", chosen: wrongAns, flagged: idx === 5 };
        }
      });
    });
    s.studentPracticeRecords = records;
    return true;
  }

  function createSeedState() {
    const D = window.DEMO || {};
    const E = window.EXAM_DEMO || { exams: [], classes: [] };
    const classes = deepClone(D.teacherClasses || []);
    const rosters = {};
    const flatStudents = [];
    classes.forEach((cls) => {
      const rows = typeof D.generateClassRoster === "function" ? D.generateClassRoster(cls) : [];
      rosters[cls.id] = rows;
      flatStudents.push(...rows);
    });

    const sharedBanks = deepClone(D.sharedBanks || []);
    const sharedPapers = deepClone(D.sharedPapers || []);

    const seed = {
      version: STORE_VERSION,
      ownBanks: deepClone(D.banks || []),
      sharedBanks,
      savedBankIds: sharedBanks.filter((b) => b.saved).map((b) => b.id),
      copiedBankIds: [],
      savedBankPinnedIds: [],
      bankQuestions: {},

      ownPapers: deepClone(D.papers || []),
      sharedPapers,
      savedPaperIds: sharedPapers.filter((p) => p.saved).map((p) => p.id),
      savedPaperPinnedIds: [],
      paperQuestions: {},

      classes,
      rosters,
      students: flatStudents,

      departments: deepClone(D.departments || []),
      adminSubjects: deepClone(D.adminSubjects || []),
      teachers: deepClone(D.adminTeachers || []),

      exams: deepClone(E.exams || []),
      examSnapshots: {},
      studentSubmissionsByExam: {},

      studentExams: deepClone(D.studentExams || []),
      studentAttempts: {},
      studentPracticeMeta: deepClone(D.studentSelfPracticeMeta || {}),
      studentPracticeRecords: {},
      wrongGroups: deepClone(D.studentWrongGroups || []),
      mergedOutSubjects: [],
    };
    seedPracticeRecordsIfMissing(seed);
    return seed;
  }

  function isValidState(s) {
    return Boolean(
      s &&
      s.version === STORE_VERSION &&
      Array.isArray(s.ownBanks) && s.ownBanks.length > 0 &&
      Array.isArray(s.exams) && s.exams.length > 0 &&
      Array.isArray(s.studentExams) && s.studentExams.length > 0 &&
      s.studentPracticeMeta && Object.keys(s.studentPracticeMeta).length > 0 &&
      Array.isArray(s.classes) && s.classes.length > 0
    );
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isValidState(parsed)) {
          seedPracticeRecordsIfMissing(parsed);
          return parsed;
        }
      }
    } catch {}
    try {
      if (window.name && window.name.startsWith("WSLYSM_STORE:")) {
        const parsed = JSON.parse(window.name.slice("WSLYSM_STORE:".length));
        if (isValidState(parsed)) {
          seedPracticeRecordsIfMissing(parsed);
          return parsed;
        }
      }
    } catch {}
    return createSeedState();
  }

  let state = loadState();

  function save() {
    const serialized = JSON.stringify(state);
    try {
      window.localStorage.setItem(STORE_KEY, serialized);
    } catch {}
    try {
      if (serialized.length < 1800000) {
        window.name = `WSLYSM_STORE:${serialized}`;
      }
    } catch {}
  }

  // 初次写入确保跨页即刻可用
  save();

  function reset() {
    state = createSeedState();
    save();
    return state;
  }

  function ensureBankQuestions(bankId) {
    if (Array.isArray(state.bankQuestions[bankId])) {
      return state.bankQuestions[bankId];
    }
    const all = [...state.ownBanks, ...state.sharedBanks];
    const bank = all.find((b) => b.id === Number(bankId)) || all[0];
    if (!bank) return [];
    const list = window.DEMO.generateBankQuestions(bank);
    state.bankQuestions[bank.id] = list;
    save();
    return list;
  }

  function syncBankCount(bankId) {
    const qs = state.bankQuestions[bankId];
    if (!Array.isArray(qs)) return;
    const target = state.ownBanks.find((b) => b.id === Number(bankId));
    if (target) target.questionCount = qs.length;
    save();
  }

  function ensurePaperQuestions(paper) {
    if (!paper) return [];
    if (Array.isArray(state.paperQuestions[paper.id])) {
      return state.paperQuestions[paper.id];
    }
    const tpl = window.DEMO.SUBJECT_TEMPLATES[paper.subject] || window.DEMO.SUBJECT_TEMPLATES.烹饪科目组;
    const count = Math.min(paper.questionCount || 8, 12);
    const list = Array.from({ length: count }, (_, idx) => {
      const base = tpl[idx % tpl.length];
      return {
        uid: paper.id * 100 + idx + 1,
        type: base.type,
        stem: idx >= tpl.length ? `${base.stem}（抽选变式 ${idx + 1}）` : base.stem,
        options: base.options ? deepClone(base.options) : null,
        answer: base.answer ? deepClone(base.answer) : ["A"],
        analysis: base.analysis || "按课程教学标准判分。",
        unit: base.unit,
        knowledgePoint: base.kp,
        sourceBankName: paper.blueprint?.bankNames?.[idx % (paper.blueprint?.bankNames?.length || 1)] || `${paper.subject} · 章节题库`,
        score: base.type === "MULTIPLE_CHOICE" ? 3 : 2,
      };
    });
    state.paperQuestions[paper.id] = list;
    save();
    return list;
  }

  function getKnownSubjects() {
    const mergedOut = new Set(state.mergedOutSubjects || []);
    const names = new Set([
      ...(window.DEMO?.subjects || []),
      ...state.adminSubjects.map((s) => s.name),
      ...state.ownBanks.map((b) => b.subject).filter(Boolean),
    ]);
    return [...names].filter((n) => !mergedOut.has(n));
  }

  function getRoster(classId) {
    if (!Array.isArray(state.rosters[classId])) {
      const cls = state.classes.find((c) => c.id === Number(classId));
      state.rosters[classId] = cls ? window.DEMO.generateClassRoster(cls) : [];
    }
    return state.rosters[classId];
  }

  function getExamQuestionsForStudent(exam) {
    if (Array.isArray(state.examSnapshots[exam.id]) && state.examSnapshots[exam.id].length) {
      return state.examSnapshots[exam.id];
    }
    return window.DEMO.getStudentExamQuestions(exam);
  }

  function formatDeadlineSummary(iso) {
    if (!iso) return "不限截止";
    const d = new Date(iso);
    const diffHours = Math.round((d.getTime() - Date.now()) / 36e5);
    if (diffHours <= 0) return `${d.getMonth() + 1}月${d.getDate()}日 截止`;
    if (diffHours < 48) return `${diffHours} 小时后截止`;
    return `${Math.ceil(diffHours / 24)} 天后截止`;
  }

  function createExamFromWizard({ form, questions, totalScore, primarySubject, bankNames }) {
    const newId = Math.max(1000, ...state.exams.map((e) => e.id), ...state.studentExams.map((e) => e.id)) + 1;
    const deadlineIso = form.deadlineAt ? new Date(form.deadlineAt).toISOString() : null;
    const teacherExam = {
      id: newId,
      name: form.name.trim(),
      type: form.type,
      subject: primarySubject || "烹饪科目组",
      classIds: [...form.classIds],
      questionCount: questions.length,
      attemptCount: 0,
      deadline: deadlineIso,
      createdAt: new Date().toISOString(),
      allowRepeat: Boolean(form.allowRepeat),
      repeatLimit: form.allowRepeat && form.repeatLimit ? Number(form.repeatLimit) : null,
      timeLimitMin: form.type === "EXAM" && form.timeLimitMin ? Number(form.timeLimitMin) : null,
      archived: false,
      deletedAt: null,
      sourcePaperId: form.sourceTrack === "PAPER" ? form.paperId : null,
    };
    state.exams.unshift(teacherExam);

    // 快照题干与完整选项，供考试详情与学生作答复用（无题干时按科目+题型模板补齐）
    const tplPool = (window.DEMO?.SUBJECT_TEMPLATES?.[primarySubject])
      || window.DEMO?.SUBJECT_TEMPLATES?.["烹饪科目组"]
      || [];
    const normalizedSnap = questions.map((q, idx) => {
      const sameType = tplPool.filter((item) => item.type === q.type);
      const fallbackTpl = sameType.length
        ? sameType[idx % sameType.length]
        : tplPool[idx % Math.max(1, tplPool.length)];
      const qType = q.type || fallbackTpl?.type || "SINGLE_CHOICE";
      const stemBase = q.stem || fallbackTpl?.stem || `${primarySubject}知识点考核第 ${idx + 1} 题`;
      const variant = !q.stem && idx >= Math.max(1, sameType.length) ? `（综合拓展 ${idx + 1}）` : "";
      const options = q.options
        ? deepClone(q.options)
        : (fallbackTpl?.options ? deepClone(fallbackTpl.options) : (
            qType === "SINGLE_CHOICE" || qType === "MULTIPLE_CHOICE"
              ? [{ key: "A", text: "符合操作规范要求" }, { key: "B", text: "常见协同控制要点" }, { key: "C", text: "不规范干扰做法" }, { key: "D", text: "违规风险操作" }]
              : null
          ));
      const answer = q.answer
        ? deepClone(q.answer)
        : (fallbackTpl?.answer ? deepClone(fallbackTpl.answer) : (
            qType === "TRUE_FALSE" ? ["T"] : qType === "FILL_BLANK" ? [["标准参数"]] : qType === "MULTIPLE_CHOICE" ? ["A", "B"] : ["A"]
          ));
      return {
        id: idx + 1,
        order: idx + 1,
        type: qType,
        stem: `${stemBase}${variant}`,
        options,
        answer,
        analysis: q.analysis || fallbackTpl?.analysis || "按课程教学标准进行作答判分。",
        score: Number(q.score || form.defaultScore || 2),
        sourceBankName: q.bankName || q.sourceBankName || `${primarySubject}精选库`,
      };
    });
    state.examSnapshots[newId] = normalizedSnap;

    if (form.sourceTrack === "PAPER" && form.paperId) {
      const p = [...state.ownPapers, ...state.sharedPapers].find((x) => x.id === form.paperId);
      if (p) p.publishedCount = (p.publishedCount || 0) + 1;
    }

    if (form.sourceTrack === "BANKS" && form.saveAsPaper) {
      const newPid = Math.max(700, ...state.ownPapers.map((p) => p.id)) + 1;
      state.ownPapers.unshift({
        id: newPid,
        name: `${form.name.trim()} · 沉淀试卷`,
        description: "从新建考试向导同步保存为可复用标准试卷。",
        subject: primarySubject || "烹饪科目组",
        department: "酒店管理系",
        ownerName: "陈瑜",
        origin: "own",
        visibility: "DEPARTMENT",
        pinned: false,
        questionCount: normalizedSnap.length,
        totalScore,
        publishedCount: 1,
        createdAt: new Date().toISOString().slice(0, 10),
        updatedAt: new Date().toISOString().slice(0, 10),
        blueprint: { mode: form.composeMode, bankNames: bankNames || [] },
      });
      state.paperQuestions[newPid] = normalizedSnap.map((q, i) => ({
        uid: newPid * 100 + i + 1,
        type: q.type,
        stem: q.stem,
        unit: "核心单元",
        knowledgePoint: "重点考点",
        sourceBankName: q.sourceBankName,
        score: q.score,
      }));
    }

    // 如果包含 24普5（林雨桐所在班 id=1），同步派发到学生端首页与科目列表！
    if (form.classIds.includes(1)) {
      state.studentExams.unshift({
        id: newId,
        subject: primarySubject || "烹饪科目组",
        name: form.name.trim(),
        type: form.type,
        status: "NOT_STARTED",
        questionCount: normalizedSnap.length,
        totalScore,
        deadline: deadlineIso,
        deadlineText: formatDeadlineSummary(deadlineIso),
        urgent: Boolean(deadlineIso),
        timeLimitMin: form.type === "EXAM" && form.timeLimitMin ? Number(form.timeLimitMin) : null,
        allowRepeat: Boolean(form.allowRepeat),
        remaining: form.allowRepeat && form.repeatLimit ? Number(form.repeatLimit) : null,
        score: null,
        completedAt: null,
        attemptCount: 0,
      });
    }

    save();
    return teacherExam;
  }

  function recordStudentExamSubmit({ examId, score, maxScore, elapsedSec, questions, wrongAdded }) {
    const stuExam = state.studentExams.find((e) => e.id === Number(examId));
    if (stuExam) {
      stuExam.status = "SUBMITTED";
      stuExam.score = score;
      stuExam.totalScore = maxScore;
      stuExam.completedAt = "刚刚";
      stuExam.attemptCount = (stuExam.attemptCount || 0) + 1;
      if (stuExam.remaining != null && stuExam.remaining > 0) stuExam.remaining -= 1;
      stuExam.urgent = false;
      delete stuExam.draftAnswers;
    }

    state.studentAttempts[examId] = {
      examId: Number(examId),
      examName: stuExam?.name || "在线测评",
      subject: stuExam?.subject || "烹饪科目组",
      examType: stuExam?.type || "EXAM",
      score,
      maxScore,
      elapsedSec,
      submittedAt: "刚刚",
      questions,
    };

    if (wrongAdded && wrongAdded.length) {
      const existingGroup = state.wrongGroups.find((g) => g.examId === Number(examId));
      if (existingGroup) existingGroup.items = wrongAdded;
      else state.wrongGroups.unshift({ examId: Number(examId), examName: stuExam?.name || "错题集", subject: stuExam?.subject || "烹饪科目组", items: wrongAdded });
    }

    // 同步回流到教师端统计（林雨桐提交状态）
    const tExam = state.exams.find((e) => e.id === Number(examId));
    if (tExam) {
      tExam.attemptCount = (tExam.attemptCount || 0) + 1;
    }
    state.studentSubmissionsByExam[examId] = {
      studentNo: "202405001",
      name: "林雨桐",
      className: "24普5",
      score,
      maxScore,
      percent: maxScore > 0 ? Math.round((score / maxScore) * 100) : 0,
      attemptCount: stuExam?.attemptCount || 1,
      submittedAt: new Date().toISOString(),
      questions,
    };

    save();
  }

  function mergeSubjects(sourceIds, targetId) {
    const target = state.adminSubjects.find((s) => s.id === Number(targetId));
    if (!target) return 0;
    const sources = state.adminSubjects.filter((s) => sourceIds.includes(s.id) && s.id !== target.id);
    if (!sources.length) return 0;
    const srcNames = new Set(sources.map((s) => s.name));

    [...state.ownBanks, ...state.sharedBanks].forEach((b) => { if (srcNames.has(b.subject)) b.subject = target.name; });
    [...state.ownPapers, ...state.sharedPapers].forEach((p) => { if (srcNames.has(p.subject)) p.subject = target.name; });
    state.exams.forEach((e) => { if (srcNames.has(e.subject)) e.subject = target.name; });
    state.studentExams.forEach((e) => { if (srcNames.has(e.subject)) e.subject = target.name; });
    state.wrongGroups.forEach((g) => { if (srcNames.has(g.subject)) g.subject = target.name; });
    srcNames.forEach((srcName) => {
      const m = state.studentPracticeMeta[srcName];
      if (!m) return;
      if (!state.studentPracticeMeta[target.name]) {
        state.studentPracticeMeta[target.name] = deepClone(m);
      } else {
        const tm = state.studentPracticeMeta[target.name];
        tm.totalQuestions = (tm.totalQuestions || 0) + (m.totalQuestions || 0);
        tm.mastered = (tm.mastered || 0) + (m.mastered || 0);
        tm.attempted = (tm.attempted || 0) + (m.attempted || 0);
        const existingIds = new Set((tm.openBanks || []).map((b) => b.id));
        (m.openBanks || []).forEach((b) => { if (!existingIds.has(b.id)) tm.openBanks.push(b); });
      }
      delete state.studentPracticeMeta[srcName];
    });

    sources.forEach((s) => {
      target.bankCount += s.bankCount || 0;
      target.paperCount += s.paperCount || 0;
      target.examCount += s.examCount || 0;
    });
    delete target.duplicateHint;
    state.mergedOutSubjects = [...new Set([...(state.mergedOutSubjects || []), ...srcNames])];
    state.adminSubjects = state.adminSubjects.filter((s) => !sourceIds.includes(s.id) || s.id === target.id);
    save();
    return sources.length;
  }

  function getPracticeQuestionsForSubject(subjectName, bankId = "") {
    return buildPracticePoolForSubject(state, subjectName, bankId);
  }

  function recordPracticeAnswer({ subjectName, questionId, isCorrect, chosen }) {
    state.studentPracticeRecords = state.studentPracticeRecords || {};
    const prev = state.studentPracticeRecords[questionId];
    const wasCorrect = prev && prev.status === "correct";
    state.studentPracticeRecords[questionId] = {
      status: isCorrect ? "correct" : "wrong",
      chosen: Array.isArray(chosen) ? [...chosen] : [],
      flagged: Boolean(prev && prev.flagged),
    };
    if (isCorrect && !wasCorrect && state.studentPracticeMeta?.[subjectName]) {
      const meta = state.studentPracticeMeta[subjectName];
      meta.mastered = Math.min(meta.totalQuestions || 0, (meta.mastered || 0) + 1);
    }
    save();
    return state.studentPracticeRecords[questionId];
  }

  function togglePracticeFlag(questionId) {
    state.studentPracticeRecords = state.studentPracticeRecords || {};
    const prev = state.studentPracticeRecords[questionId] || { status: "unseen", chosen: [], flagged: false };
    state.studentPracticeRecords[questionId] = { ...prev, flagged: !prev.flagged };
    save();
    return state.studentPracticeRecords[questionId].flagged;
  }

  window.APP_STORE = {
    version: STORE_VERSION,
    get: () => state,
    save,
    reset,
    ensureBankQuestions,
    syncBankCount,
    ensurePaperQuestions,
    getKnownSubjects,
    getRoster,
    getExamQuestionsForStudent,
    getPracticeQuestionsForSubject,
    recordPracticeAnswer,
    togglePracticeFlag,
    createExamFromWizard,
    recordStudentExamSubmit,
    mergeSubjects,
  };
})();
