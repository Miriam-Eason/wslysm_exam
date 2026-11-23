(() => {
  const {
    banks,
    sharedBanks,
    generateBankQuestions,
    pageItems,
    pageNumbers,
    escapeHtml,
    icon,
    normalize,
  } = window.DEMO;
  const { initShell, showToast, openModal, subjectChipHtml } = window.STAGE_SHELL;

  initShell();

  const STORE = window.APP_STORE;
  const storeState = STORE ? STORE.get() : null;
  const liveOwnBanks = storeState ? storeState.ownBanks : banks;
  const liveSharedBanks = storeState ? storeState.sharedBanks : sharedBanks;

  const params = new URLSearchParams(window.location.search);
  const reqId = Number(params.get("id"));
  const scopeParam = params.get("scope");

  const bank = (scopeParam === "shared" ? liveSharedBanks : [...liveOwnBanks, ...liveSharedBanks]).find((b) => b.id === reqId)
    || (scopeParam === "shared" ? liveSharedBanks[0] : liveOwnBanks[0]);
  const isReadonly = bank.origin === "shared" || scopeParam === "shared";

  let questions = STORE ? STORE.ensureBankQuestions(bank.id) : generateBankQuestions(bank);
  let savedShared = storeState ? storeState.savedBankIds.includes(bank.id) : Boolean(bank.saved);

  function saveBankQuestions() {
    if (!STORE || !storeState) return;
    storeState.bankQuestions[bank.id] = questions;
    STORE.syncBankCount(bank.id);
  }
  let query = "";
  let filterUnit = "";
  let filterKp = "";
  let filterType = "";
  let filterDiff = "";
  let page = 1;
  const pageSize = 15;
  const selectedIds = new Set();
  let editingId = null;

  const TYPE_LABELS = { SINGLE_CHOICE: "单选", MULTIPLE_CHOICE: "多选", TRUE_FALSE: "判断", FILL_BLANK: "填空" };
  const DIFF_LABELS = { EASY: "简单", MEDIUM: "中等", HARD: "困难" };
  const DIFF_CLASS = { EASY: "success", MEDIUM: "warn", HARD: "danger" };

  const els = {
    bankTitle: document.getElementById("bankTitle"),
    modeTag: document.getElementById("modeTag"),
    bankMetaStrip: document.getElementById("bankMetaStrip"),
    sharedBanner: document.getElementById("sharedBanner"),
    sharedOwnerName: document.getElementById("sharedOwnerName"),
    toggleSaveSharedBtn: document.getElementById("toggleSaveSharedBtn"),
    copyBankBtn: document.getElementById("copyBankBtn"),
    ownerActions: document.getElementById("ownerActions"),
    ownerBatchHeader: document.getElementById("ownerBatchHeader"),
    selectPageCheckbox: document.getElementById("selectPageCheckbox"),
    filteredSummary: document.getElementById("filteredSummary"),
    qSearchBox: document.getElementById("qSearchBox"),
    qSearchInput: document.getElementById("qSearchInput"),
    qSearchClear: document.getElementById("qSearchClear"),
    filterUnit: document.getElementById("filterUnit"),
    filterKp: document.getElementById("filterKp"),
    filterType: document.getElementById("filterType"),
    filterDiff: document.getElementById("filterDiff"),
    questionList: document.getElementById("questionList"),
    qEmptyState: document.getElementById("qEmptyState"),
    qPagination: document.getElementById("qPagination"),
    qPageSummary: document.getElementById("qPageSummary"),
    qPager: document.getElementById("qPager"),
    batchBar: document.getElementById("batchBar"),
    selectedCount: document.getElementById("selectedCount"),
  };

  function renderHeader() {
    document.title = `${bank.name} · 题库详情`;
    els.bankTitle.textContent = bank.name;
    els.modeTag.textContent = isReadonly ? "系部共享 · 只读预览" : "所有者 · 可编辑";
    els.bankMetaStrip.innerHTML = `
      ${subjectChipHtml(bank.subject)}
      <span>共 ${questions.length} 道题</span>
      <span class="pill-badge ${bank.visibility === "PRIVATE" ? "priv" : "dept"}">
        ${icon(bank.visibility === "PRIVATE" ? "lock" : "globe", 12)}
        ${bank.visibility === "PRIVATE" ? "仅自己私有" : "本系部共享"}
      </span>
      <span class="pill-badge ${bank.allowSelfPractice ? "primary" : "priv"}">
        ${bank.allowSelfPractice ? "已开放学生自主刷题" : "未开放自主刷题"}
      </span>
    `;

    if (isReadonly) {
      els.sharedBanner.hidden = false;
      els.sharedOwnerName.textContent = bank.ownerName || "同系部教师";
      els.ownerActions.style.display = "none";
      els.toggleSaveSharedBtn.innerHTML = savedShared
        ? `${icon("check", 14)}<span>已收藏引用</span>`
        : `${icon("bookmark", 14)}<span>收藏引用到我的题库</span>`;
    } else {
      els.sharedBanner.hidden = true;
      els.ownerActions.style.display = "";
      const composeBtn = document.getElementById("composeFromBankBtn");
      if (composeBtn) composeBtn.href = `./exam-create.html?bankId=${bank.id}`;
    }
  }

  function populateDimSelects() {
    const units = [...new Set(questions.map((q) => q.unit).filter(Boolean))];
    const kps = [...new Set(questions.map((q) => q.knowledgePoint).filter(Boolean))];
    const curUnit = filterUnit;
    const curKp = filterKp;
    els.filterUnit.innerHTML = '<option value="">全部单元</option>' + units.map((u) => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`).join("");
    els.filterKp.innerHTML = '<option value="">全部知识点</option>' + kps.map((k) => `<option value="${escapeHtml(k)}">${escapeHtml(k)}</option>`).join("");
    els.filterUnit.value = units.includes(curUnit) ? curUnit : "";
    els.filterKp.value = kps.includes(curKp) ? curKp : "";
  }

  function filteredQuestions() {
    const tokens = normalize(query).split(" ").filter(Boolean);
    return questions.filter((q) => {
      if (filterUnit && q.unit !== filterUnit) return false;
      if (filterKp && q.knowledgePoint !== filterKp) return false;
      if (filterType && q.type !== filterType) return false;
      if (filterDiff && q.difficulty !== filterDiff) return false;
      if (!tokens.length) return true;
      const optText = Array.isArray(q.options) ? q.options.map((o) => o.text).join(" ") : "";
      const hay = normalize(`${q.stem} ${optText} ${q.unit || ""} ${q.knowledgePoint || ""} ${q.analysis || ""}`);
      return tokens.every((t) => hay.includes(t));
    });
  }

  function highlightText(text) {
    let html = escapeHtml(text);
    if (!query.trim()) return html;
    for (const token of normalize(query).split(" ").filter(Boolean)) {
      const rx = new RegExp(`(${escapeHtml(token).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
      html = html.replace(rx, '<span class="match">$1</span>');
    }
    return html;
  }

  function formatAnswer(q) {
    if (q.type === "TRUE_FALSE") return q.answer[0] === "T" ? "正确" : "错误";
    if (q.type === "FILL_BLANK") {
      return q.answer.map((aliases, idx) => `空${idx + 1}：${aliases.join(" / ")}`).join("；");
    }
    return q.answer.join("、");
  }

  function syncSelectionUI(visible) {
    const allPageChecked = !isReadonly && visible.length > 0 && visible.every((q) => selectedIds.has(q.id));
    els.selectPageCheckbox.checked = allPageChecked;
    els.batchBar.hidden = isReadonly || selectedIds.size === 0;
    els.selectedCount.textContent = String(selectedIds.size);
  }

  function render() {
    renderHeader();
    const list = filteredQuestions();
    const paging = pageItems(list.length, page, pageSize);
    page = paging.current;
    const visible = list.slice(paging.start, paging.end);

    els.qSearchBox.classList.toggle("has-query", Boolean(query));
    els.filteredSummary.textContent = `筛选结果 ${list.length} / ${questions.length} 题`;
    els.ownerBatchHeader.querySelector(".q-select-all-label").style.display = isReadonly ? "none" : "inline-flex";

    els.qEmptyState.hidden = list.length !== 0;
    els.questionList.innerHTML = visible.map((q) => {
      const checked = selectedIds.has(q.id);
      const ansSet = new Set(Array.isArray(q.answer) ? q.answer : []);
      return `
        <article class="q-card${checked ? " selected" : ""}" data-qid="${q.id}">
          ${isReadonly ? "" : `
            <div class="q-card-check">
              <input class="check-box" type="checkbox" data-check-qid="${q.id}" ${checked ? "checked" : ""} aria-label="选择第 ${q.id} 题">
            </div>
          `}
          <div class="q-card-main">
            <div class="q-badges">
              <span class="pill-badge primary">${TYPE_LABELS[q.type]}</span>
              <span class="pill-badge ${DIFF_CLASS[q.difficulty]}">${DIFF_LABELS[q.difficulty]}</span>
              ${q.unit ? `<span class="q-dim-chip">单元：${escapeHtml(q.unit)}</span>` : ""}
              ${q.knowledgePoint ? `<span class="q-dim-chip">知识点：${escapeHtml(q.knowledgePoint)}</span>` : ""}
            </div>
            <p class="q-stem">${highlightText(q.stem)}</p>
            ${Array.isArray(q.options) ? `
              <div class="q-options">
                ${q.options.map((o) => `
                  <div class="q-opt${ansSet.has(o.key) ? " correct" : ""}">
                    <span>${ansSet.has(o.key) ? "✓" : "·"}</span>
                    <span>${escapeHtml(o.key)}. ${escapeHtml(o.text)}</span>
                  </div>
                `).join("")}
              </div>
            ` : `
              <div class="q-answer-line">正确答案：<strong>${escapeHtml(formatAnswer(q))}</strong></div>
            `}
            ${q.analysis ? `<div class="q-analysis">解析：${escapeHtml(q.analysis)}</div>` : ""}
          </div>
          ${isReadonly ? "" : `
            <div class="q-card-actions">
              <button class="button small ghost" type="button" data-edit-qid="${q.id}" aria-label="编辑题目">${icon("pencil", 14)}</button>
              <button class="button small ghost" type="button" data-del-qid="${q.id}" aria-label="删除题目" style="color:var(--danger)">${icon("trash", 14)}</button>
            </div>
          `}
        </article>
      `;
    }).join("");

    const showPaging = list.length > pageSize;
    els.qPagination.style.display = list.length ? "flex" : "none";
    els.qPageSummary.textContent = list.length ? `第 ${paging.current} / ${paging.totalPages} 页 · 共 ${list.length} 题` : "";
    els.qPager.innerHTML = !showPaging ? "" : `
      <button class="page-button" type="button" data-page="${paging.current - 1}" ${paging.current === 1 ? "disabled" : ""}>${icon("chevronLeft", 16)}</button>
      ${pageNumbers(paging.current, paging.totalPages).map((item) => item === "…"
        ? '<span class="page-gap">…</span>'
        : `<button class="page-button${item === paging.current ? " active" : ""}" type="button" data-page="${item}">${item}</button>`
      ).join("")}
      <button class="page-button" type="button" data-page="${paging.current + 1}" ${paging.current === paging.totalPages ? "disabled" : ""}>${icon("chevronRight", 16)}</button>
    `;

    syncSelectionUI(visible);
  }

  // 事件绑定
  els.qSearchInput.addEventListener("input", () => {
    query = els.qSearchInput.value.trim();
    page = 1;
    render();
  });
  els.qSearchClear.addEventListener("click", () => {
    els.qSearchInput.value = "";
    query = "";
    page = 1;
    render();
    els.qSearchInput.focus();
  });
  [els.filterUnit, els.filterKp, els.filterType, els.filterDiff].forEach((sel) => {
    sel.addEventListener("change", () => {
      filterUnit = els.filterUnit.value;
      filterKp = els.filterKp.value;
      filterType = els.filterType.value;
      filterDiff = els.filterDiff.value;
      page = 1;
      render();
    });
  });
  document.getElementById("clearQFilters").addEventListener("click", () => {
    query = "";
    els.qSearchInput.value = "";
    filterUnit = "";
    filterKp = "";
    filterType = "";
    filterDiff = "";
    els.filterUnit.value = "";
    els.filterKp.value = "";
    els.filterType.value = "";
    els.filterDiff.value = "";
    page = 1;
    render();
  });

  els.selectPageCheckbox.addEventListener("change", () => {
    const list = filteredQuestions();
    const paging = pageItems(list.length, page, pageSize);
    const visible = list.slice(paging.start, paging.end);
    visible.forEach((q) => {
      if (els.selectPageCheckbox.checked) selectedIds.add(q.id);
      else selectedIds.delete(q.id);
    });
    render();
  });

  document.getElementById("clearSelectionBtn").addEventListener("click", () => {
    selectedIds.clear();
    render();
  });

  els.questionList.addEventListener("change", (e) => {
    const cb = e.target.closest("[data-check-qid]");
    if (!cb) return;
    const qid = Number(cb.dataset.checkQid);
    if (cb.checked) selectedIds.add(qid);
    else selectedIds.delete(qid);
    cb.closest(".q-card")?.classList.toggle("selected", cb.checked);
    const list = filteredQuestions();
    const paging = pageItems(list.length, page, pageSize);
    syncSelectionUI(list.slice(paging.start, paging.end));
  });

  els.questionList.addEventListener("click", (e) => {
    const editBtn = e.target.closest("[data-edit-qid]");
    if (editBtn) {
      const q = questions.find((x) => x.id === Number(editBtn.dataset.editQid));
      if (q) openQuestionForm(q);
      return;
    }
    const delBtn = e.target.closest("[data-del-qid]");
    if (delBtn) {
      const qid = Number(delBtn.dataset.delQid);
      questions = questions.filter((x) => x.id !== qid);
      selectedIds.delete(qid);
      saveBankQuestions();
      showToast("已删除题目（已组卷的试卷快照不受影响）");
      populateDimSelects();
      render();
    }
  });

  els.qPager.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-page]");
    if (!btn) return;
    page = Number(btn.dataset.page);
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  function openQuestionForm(q = null) {
    editingId = q?.id ?? null;
    document.getElementById("questionDialogTitle").textContent = q ? "编辑题目" : "新建题目";
    document.getElementById("qTypeInput").value = q?.type || "SINGLE_CHOICE";
    document.getElementById("qDiffInput").value = q?.difficulty || "MEDIUM";
    document.getElementById("qUnitInput").value = q?.unit || "";
    document.getElementById("qKpInput").value = q?.knowledgePoint || "";
    document.getElementById("qStemInput").value = q?.stem || "";
    const ansText = q
      ? q.type === "FILL_BLANK"
        ? q.answer.map((a) => a.join("||")).join("###")
        : q.answer.join(",")
      : "A";
    document.getElementById("qAnswerInput").value = ansText;
    document.getElementById("qAnalysisInput").value = q?.analysis || "";
    openModal(document.getElementById("questionDialog"));
  }

  document.getElementById("downloadTplBtn")?.addEventListener("click", () => {
    const csv = "\uFEFF题型,难度,单元,知识点,题干,选项A,选项B,选项C,选项D,答案,解析\nSINGLE_CHOICE,EASY,原料基础,食材识别,小麦粉中蛋白质含量最高的是哪种?,高筋粉,中筋粉,低筋粉,澄粉,A,高筋面粉蛋白质含量通常在 12% 以上。\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "题目批量导入模板.csv";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    showToast("已下载《题目批量导入模板.csv》");
  });

  document.getElementById("importQBtn")?.addEventListener("click", () => {
    let dlg = document.getElementById("importQDialog");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "importQDialog";
      dlg.style.width = "min(620px, calc(100vw - 24px))";
      dlg.innerHTML = `
        <form id="importQForm">
          <div class="dialog-head">
            <h2 class="dialog-title">Excel / CSV 题目批量导入预检</h2>
            <button class="dialog-close" type="button" id="closeImportQ">${icon("x", 16)}</button>
          </div>
          <div class="dialog-body">
            <p class="dialog-note">已加载《${escapeHtml(bank.name)}_补充题库.xlsx》示例解析结果（共 4 题，全部校验通过）：</p>
            <div style="border:1px solid var(--border);border-radius:10px;overflow:hidden;margin-top:8px">
              <div style="padding:8px 12px;border-bottom:1px solid var(--surface-high);font-size:12.5px;display:flex;justify-content:space-between;gap:8px"><span>1. [单选 · 简单] 食品留样专柜日常校验温度周期应为每日不少于几次？</span><span class="pill-badge success">就绪</span></div>
              <div style="padding:8px 12px;border-bottom:1px solid var(--surface-high);font-size:12.5px;display:flex;justify-content:space-between;gap:8px"><span>2. [多选 · 中等] 厨房防蝇防鼠“三防设施”一般包括？</span><span class="pill-badge success">就绪</span></div>
              <div style="padding:8px 12px;border-bottom:1px solid var(--surface-high);font-size:12.5px;display:flex;justify-content:space-between;gap:8px"><span>3. [判断 · 简单] 冷菜专间操作前须紫外线空气消毒 30 分钟以上。</span><span class="pill-badge success">就绪</span></div>
              <div style="padding:8px 12px;font-size:12.5px;display:flex;justify-content:space-between;gap:8px"><span>4. [填空 · 困难] 餐具热力消毒温度至少应达____℃并持续____分钟。</span><span class="pill-badge success">就绪</span></div>
            </div>
          </div>
          <div class="dialog-footer">
            <button class="button outline" type="button" id="cancelImportQ">取消</button>
            <button class="button primary" type="submit">确认导入 4 道题</button>
          </div>
        </form>
      `;
      document.body.appendChild(dlg);
      document.getElementById("closeImportQ").addEventListener("click", () => dlg.close());
      document.getElementById("cancelImportQ").addEventListener("click", () => dlg.close());
      dlg.addEventListener("close", () => { document.body.classList.remove("modal-open"); });
      document.getElementById("importQForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const batch = [
          { id: Date.now() + 1, bankId: bank.id, type: "SINGLE_CHOICE", difficulty: "EASY", unit: "卫生规范", knowledgePoint: "温控管理", stem: "食品留样专柜日常校验温度周期应为每日不少于几次？", options: [{ key: "A", text: "1 次" }, { key: "B", text: "2 次" }, { key: "C", text: "3 次" }, { key: "D", text: "每周 1 次" }], answer: ["B"], analysis: "一般要求上下午各巡检记录 1 次并签字留档。" },
          { id: Date.now() + 2, bankId: bank.id, type: "MULTIPLE_CHOICE", difficulty: "MEDIUM", unit: "库房设施", knowledgePoint: "三防要求", stem: "厨房防蝇防鼠“三防设施”一般包括？", options: [{ key: "A", text: "防蝇帘/灭蝇灯" }, { key: "B", text: "挡鼠板" }, { key: "C", text: "防尘密封条" }, { key: "D", text: "电子秤" }], answer: ["A", "B", "C"], analysis: "防蝇、防鼠、防尘设施是食品安全验收基础项。" },
          { id: Date.now() + 3, bankId: bank.id, type: "TRUE_FALSE", difficulty: "EASY", unit: "专间卫生", knowledgePoint: "空气消毒", stem: "冷菜专间操作前须紫外线空气消毒 30 分钟以上。", options: null, answer: ["T"], analysis: "专间操作前空气消毒至少 30 分钟且人员严禁在内。" },
          { id: Date.now() + 4, bankId: bank.id, type: "FILL_BLANK", difficulty: "HARD", unit: "洗消保洁", knowledgePoint: "热力消毒", stem: "餐具热力消毒温度至少应达____℃并持续____分钟。", options: null, answer: [["100"], ["10", "15"]], analysis: "煮沸/蒸汽消毒需保持 100℃ 10 分钟以上或红外线 120℃。" },
        ];
        questions = [...batch, ...questions];
        saveBankQuestions();
        dlg.close();
        showToast("已批量导入 4 道新题至当前题库");
        page = 1;
        populateDimSelects();
        render();
      });
    }
    openModal(dlg);
  });

  document.getElementById("newQuestionBtn").addEventListener("click", () => openQuestionForm(null));
  document.getElementById("questionForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const type = document.getElementById("qTypeInput").value;
    const difficulty = document.getElementById("qDiffInput").value;
    const unit = document.getElementById("qUnitInput").value.trim() || null;
    const knowledgePoint = document.getElementById("qKpInput").value.trim() || null;
    const stem = document.getElementById("qStemInput").value.trim();
    const rawAns = document.getElementById("qAnswerInput").value.trim();
    const analysis = document.getElementById("qAnalysisInput").value.trim() || null;
    const answer = type === "FILL_BLANK"
      ? rawAns.split("###").map((seg) => seg.split("||").map((s) => s.trim()).filter(Boolean))
      : rawAns.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);

    if (editingId) {
      const q = questions.find((x) => x.id === editingId);
      if (q) Object.assign(q, { type, difficulty, unit, knowledgePoint, stem, answer, analysis });
      showToast("题目已更新");
    } else {
      questions.unshift({
        id: Date.now(),
        bankId: bank.id,
        type,
        difficulty,
        unit,
        knowledgePoint,
        stem,
        options: (type === "SINGLE_CHOICE" || type === "MULTIPLE_CHOICE")
          ? [{ key: "A", text: "选项 A" }, { key: "B", text: "选项 B" }, { key: "C", text: "选项 C" }, { key: "D", text: "选项 D" }]
          : null,
        answer,
        analysis,
      });
      showToast("已新建题目");
    }
    saveBankQuestions();
    document.getElementById("questionDialog").close();
    populateDimSelects();
    render();
  });

  document.getElementById("batchMetaBtn").addEventListener("click", () => {
    document.getElementById("batchUnitInput").value = "";
    document.getElementById("batchKpInput").value = "";
    document.getElementById("batchDiffInput").value = "";
    openModal(document.getElementById("batchMetaDialog"));
  });
  document.getElementById("batchMetaForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const newUnit = document.getElementById("batchUnitInput").value.trim();
    const newKp = document.getElementById("batchKpInput").value.trim();
    const newDiff = document.getElementById("batchDiffInput").value;
    questions.forEach((q) => {
      if (!selectedIds.has(q.id)) return;
      if (newUnit) q.unit = newUnit;
      if (newKp) q.knowledgePoint = newKp;
      if (newDiff) q.difficulty = newDiff;
    });
    saveBankQuestions();
    document.getElementById("batchMetaDialog").close();
    showToast(`已批量更新 ${selectedIds.size} 道题目属性`);
    selectedIds.clear();
    populateDimSelects();
    render();
  });

  document.getElementById("batchDeleteBtn").addEventListener("click", () => {
    const count = selectedIds.size;
    questions = questions.filter((q) => !selectedIds.has(q.id));
    selectedIds.clear();
    saveBankQuestions();
    showToast(`已批量删除 ${count} 道题目（不影响历史试卷快照）`);
    populateDimSelects();
    render();
  });

  els.toggleSaveSharedBtn.addEventListener("click", () => {
    savedShared = !savedShared;
    if (STORE && storeState) {
      const idx = storeState.savedBankIds.indexOf(bank.id);
      if (savedShared && idx === -1) storeState.savedBankIds.push(bank.id);
      if (!savedShared && idx !== -1) storeState.savedBankIds.splice(idx, 1);
      STORE.save();
    }
    showToast(savedShared ? `已收藏引用「${bank.name}」` : "已取消收藏引用");
    renderHeader();
  });
  els.copyBankBtn.addEventListener("click", () => {
    if (STORE && storeState) {
      const nextId = Math.max(0, ...storeState.ownBanks.map((x) => x.id)) + 1;
      storeState.ownBanks.unshift({
        ...bank,
        id: nextId,
        ownerName: "陈瑜",
        origin: "own",
        visibility: "DEPARTMENT",
        allowSelfPractice: false,
        copiedFromId: bank.id,
        copiedFromOwner: bank.ownerName,
        createdAt: new Date().toISOString().slice(0, 10),
        pinned: false,
      });
      if (!storeState.copiedBankIds.includes(bank.id)) storeState.copiedBankIds.push(bank.id);
      storeState.bankQuestions[nextId] = questions.map((q, i) => ({ ...JSON.parse(JSON.stringify(q)), id: nextId * 1000 + i + 1, bankId: nextId }));
      STORE.save();
      showToast(`已复制到我的题库，正打开个人副本…`);
      window.setTimeout(() => { window.location.href = `./bank-detail.html?id=${nextId}`; }, 650);
      return;
    }
    showToast(`已复制「${bank.name}」为您的个人可编辑副本`);
  });

  document.addEventListener("keydown", (e) => {
    const editing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
    if (e.key === "/" && !editing) {
      e.preventDefault();
      els.qSearchInput.focus();
    } else if (e.key === "Escape" && document.activeElement === els.qSearchInput && els.qSearchInput.value) {
      els.qSearchInput.value = "";
      query = "";
      page = 1;
      render();
      els.qSearchInput.blur();
    }
  });

  populateDimSelects();
  render();
})();
