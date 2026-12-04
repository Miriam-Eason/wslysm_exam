(() => {
  const {
    subjectColors,
    SUBJECT_TEMPLATES,
    escapeHtml,
    icon,
    normalize,
    formatDate,
  } = window.DEMO;
  const STORE = window.APP_STORE;
  const storeState = STORE.get();
  const subjects = STORE.getKnownSubjects();
  const ownPapers = storeState.ownPapers;
  const sharedPapers = storeState.sharedPapers;
  const { initShell, showToast, subjectChipHtml } = window.STAGE_SHELL;

  initShell();

  const pageKind = document.body.dataset.paperPage;

  if (pageKind === "list") {
    let scope = "own";
    let subject = "";
    let pinnedOnly = false;
    let query = "";
    let sort = "recent";

    const els = {
      totalLabel: document.getElementById("paperTotalLabel"),
      facets: document.getElementById("paperFacets"),
      list: document.getElementById("paperList"),
      empty: document.getElementById("paperEmptyState"),
      title: document.getElementById("paperResultTitle"),
      count: document.getElementById("paperResultCount"),
      scopeState: document.getElementById("paperScopeState"),
      searchBox: document.getElementById("paperSearchBox"),
      searchInput: document.getElementById("paperSearchInput"),
      searchClear: document.getElementById("paperSearchClear"),
      sortSelect: document.getElementById("paperSortSelect"),
      mobOwn: document.getElementById("mobOwnPaperCount"),
      mobShared: document.getElementById("mobSharedPaperCount"),
    };

    function myPapers() {
      const saved = sharedPapers
        .filter((p) => storeState.savedPaperIds.includes(p.id))
        .map((p) => ({ ...p, origin: "saved", pinned: storeState.savedPaperPinnedIds.includes(p.id) }));
      return [...saved, ...ownPapers];
    }

    function currentSource() {
      return scope === "own" ? myPapers() : sharedPapers;
    }

    function filterList(items, subFilter = subject) {
      const tokens = normalize(query).split(" ").filter(Boolean);
      return items.filter((p) => {
        if (subFilter && p.subject !== subFilter) return false;
        if (scope === "own" && pinnedOnly && !p.pinned) return false;
        if (!tokens.length) return true;
        const hay = normalize(`${p.name} ${p.subject} ${p.ownerName} ${p.description || ""}`);
        return tokens.every((t) => hay.includes(t));
      });
    }

    function render() {
      const myCount = myPapers().length;
      els.mobOwn.textContent = String(myCount);
      els.mobShared.textContent = String(sharedPapers.length);
      document.querySelectorAll("[data-paper-scope]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.paperScope === scope);
      });

      const baseNoSubject = filterList(currentSource(), "");
      const subCounts = Object.fromEntries(subjects.map((s) => [s, baseNoSubject.filter((p) => p.subject === s).length]));
      const pinnedCount = myPapers().filter((p) => p.pinned).length;

      els.facets.innerHTML = `
        <div class="facet-section-title">范围</div>
        <div class="facet-list">
          <button class="facet-button${scope === "own" ? " active" : ""}" type="button" data-p-scope="own">
            <span class="facet-icon">${icon("layers", 14)}</span>
            <span class="facet-label">我的试卷</span>
            <span class="facet-count">${myCount}</span>
          </button>
          <button class="facet-button shared${scope === "shared" ? " active" : ""}" type="button" data-p-scope="shared">
            <span class="facet-icon">${icon("building", 14)}</span>
            <span class="facet-label">酒店管理系共享</span>
            <span class="facet-count">${sharedPapers.length}</span>
          </button>
        </div>
        <div class="facet-section-title">科目</div>
        <div class="facet-list">
          <button class="facet-button${!subject ? " active" : ""}" type="button" data-p-subject="">
            <span class="facet-dot" style="background:var(--primary)"></span>
            <span class="facet-label">全部科目</span>
            <span class="facet-count">${baseNoSubject.length}</span>
          </button>
          ${subjects.map((s) => `
            <button class="facet-button${subject === s ? " active" : ""}" type="button" data-p-subject="${escapeHtml(s)}">
              <span class="facet-dot" style="background:${(subjectColors[s] || {}).fg || "#7b8493"}"></span>
              <span class="facet-label">${escapeHtml(s)}</span>
              <span class="facet-count">${subCounts[s]}</span>
            </button>
          `).join("")}
        </div>
        ${scope === "own" ? `
          <div class="facet-separator"></div>
          <div class="facet-list" style="padding-top:0">
            <button class="facet-button facet-pinned${pinnedOnly ? " active" : ""}" type="button" data-p-pinned>
              <span class="facet-icon">${icon("star", 14)}</span>
              <span class="facet-label">已置顶</span>
              <span class="facet-count">${pinnedCount}</span>
            </button>
          </div>
        ` : ""}
      `;

      const filtered = filterList(currentSource()).sort((a, b) => {
        if (scope === "own" && a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if (sort === "published") return b.publishedCount - a.publishedCount;
        if (sort === "name") return a.name.localeCompare(b.name, "zh-CN");
        return b.updatedAt.localeCompare(a.updatedAt);
      });

      els.totalLabel.textContent = `${myCount} 份我的试卷 · ${sharedPapers.length} 份系部共享`;
      els.title.textContent = pinnedOnly ? "已置顶试卷" : (scope === "own" ? "我的试卷" : "酒店管理系共享试卷");
      els.count.textContent = `${filtered.length} 份`;
      els.scopeState.textContent = scope === "own" ? "自有 + 已收藏引用" : "同系部 · 只读";
      els.scopeState.style.background = scope === "own" ? "var(--primary-soft)" : "#e7f8f4";
      els.scopeState.style.color = scope === "own" ? "var(--primary-deep)" : "#006f63";
      els.searchBox.classList.toggle("has-query", Boolean(query));
      els.empty.hidden = filtered.length !== 0;

      els.list.innerHTML = filtered.map((p) => {
        if (scope === "shared") {
          const isSaved = storeState.savedPaperIds.includes(p.id);
          return `
            <article class="paper-row">
              <div class="owner-avatar">${escapeHtml(p.ownerName.slice(0, 1))}</div>
              <div class="bank-main">
                <a class="bank-name" href="./paper-detail.html?id=${p.id}&scope=shared">${escapeHtml(p.name)}</a>
                <div class="bank-meta">
                  ${subjectChipHtml(p.subject)}
                  <span class="meta-separator"></span>
                  <span class="owner-name">${escapeHtml(p.ownerName)}</span>
                  <span>${p.questionCount} 题 · ${p.totalScore} 分</span>
                  <span>已被发布 ${p.publishedCount} 次</span>
                </div>
              </div>
              <div class="row-end">
                <span class="bank-date">${formatDate(p.updatedAt)}</span>
                <div class="row-actions">
                  <button class="add-shared-button" type="button" data-save-paper="${p.id}">
                    ${icon(isSaved ? "check" : "bookmark", 14)}${isSaved ? "已收藏" : "收藏"}
                  </button>
                  <button class="manage-button" type="button" data-copy-paper="${p.id}">${icon("copy", 14)}<span class="manage-label">复制</span></button>
                  <a class="button small primary" href="./exam-create.html?paperId=${p.id}">发布考试</a>
                </div>
              </div>
            </article>
          `;
        }

        const isSaved = p.origin === "saved";
        return `
          <article class="paper-row${p.pinned ? " pinned" : ""}">
            <button class="pin-button${p.pinned ? " active" : ""}" type="button" data-pin-paper="${p.id}" data-origin="${p.origin}" title="置顶">${icon("star", 15)}</button>
            <div class="bank-main">
              <a class="bank-name" href="./paper-detail.html?id=${p.id}${isSaved ? "&scope=shared" : ""}">${escapeHtml(p.name)}</a>
              <div class="bank-meta">
                ${subjectChipHtml(p.subject)}
                <span class="meta-separator"></span>
                <span>${p.questionCount} 题 · ${p.totalScore} 分</span>
                <span>已发布 ${p.publishedCount} 场</span>
                ${p.visibility === "PRIVATE" ? `<span class="pill-badge priv">${icon("lock", 11)}私有</span>` : ""}
                ${isSaved ? `<span class="source-badge">引用自 ${escapeHtml(p.ownerName)} · 只读</span>` : ""}
                ${p.copiedFromOwner ? `<span class="source-badge">复制自 ${escapeHtml(p.copiedFromOwner)}</span>` : ""}
              </div>
            </div>
            <div class="row-end">
              <span class="bank-date">${formatDate(p.updatedAt)}</span>
              <div class="row-actions">
                <a class="button small primary" href="./exam-create.html?paperId=${p.id}">${icon("zap", 13)}<span>发布考试</span></a>
                <a class="manage-button" href="./paper-detail.html?id=${p.id}${isSaved ? "&scope=shared" : ""}"><span class="manage-label">${isSaved ? "预览" : "调题"}</span>${icon("arrow", 14)}</a>
              </div>
            </div>
          </article>
        `;
      }).join("");
    }

    els.facets.addEventListener("click", (e) => {
      const sBtn = e.target.closest("[data-p-scope]");
      if (sBtn) { scope = sBtn.dataset.pScope; pinnedOnly = false; render(); return; }
      const subBtn = e.target.closest("[data-p-subject]");
      if (subBtn) { subject = subBtn.dataset.pSubject; pinnedOnly = false; render(); return; }
      if (e.target.closest("[data-p-pinned]")) { pinnedOnly = !pinnedOnly; render(); }
    });
    document.querySelectorAll("[data-paper-scope]").forEach((btn) => {
      btn.addEventListener("click", () => { scope = btn.dataset.paperScope; pinnedOnly = false; render(); });
    });
    document.getElementById("findSharedPaperBtn").addEventListener("click", () => { scope = "shared"; render(); });
    els.searchInput.addEventListener("input", () => { query = els.searchInput.value.trim(); render(); });
    els.searchClear.addEventListener("click", () => { els.searchInput.value = ""; query = ""; render(); });
    els.sortSelect.addEventListener("change", () => { sort = els.sortSelect.value; render(); });
    document.getElementById("clearPaperFilterBtn").addEventListener("click", () => {
      query = ""; els.searchInput.value = ""; subject = ""; pinnedOnly = false; render();
    });

    els.list.addEventListener("click", (e) => {
      const saveBtn = e.target.closest("[data-save-paper]");
      if (saveBtn) {
        const pid = Number(saveBtn.dataset.savePaper);
        if (storeState.savedPaperIds.includes(pid)) {
          storeState.savedPaperIds = storeState.savedPaperIds.filter((id) => id !== pid);
          showToast("已取消收藏试卷");
        } else {
          storeState.savedPaperIds.push(pid);
          showToast("已收藏引用该系部共享试卷");
        }
        STORE.save();
        render();
        return;
      }
      const copyBtn = e.target.closest("[data-copy-paper]");
      if (copyBtn) {
        const src = sharedPapers.find((p) => p.id === Number(copyBtn.dataset.copyPaper));
        if (src) {
          const newId = [...ownPapers, ...sharedPapers].reduce((m, item) => Math.max(m, item.id), 500) + 1;
          const qs = STORE.ensurePaperQuestions(src).map((q) => ({ ...q }));
          ownPapers.unshift({
            ...src,
            id: newId,
            name: `${src.name}（副本）`,
            ownerName: "陈瑜",
            origin: "own",
            copiedFromOwner: src.ownerName,
            publishedCount: 0,
            updatedAt: new Date().toISOString().slice(0, 10),
          });
          storeState.paperQuestions[newId] = qs;
          STORE.save();
          showToast(`已复制「${src.name}」到我的试卷`);
          scope = "own";
          render();
        }
        return;
      }
      const pinBtn = e.target.closest("[data-pin-paper]");
      if (pinBtn) {
        const pid = Number(pinBtn.dataset.pinPaper);
        if (pinBtn.dataset.origin === "saved") {
          if (storeState.savedPaperPinnedIds.includes(pid)) {
            storeState.savedPaperPinnedIds = storeState.savedPaperPinnedIds.filter((id) => id !== pid);
          } else {
            storeState.savedPaperPinnedIds.push(pid);
          }
        } else {
          const item = ownPapers.find((p) => p.id === pid);
          if (item) item.pinned = !item.pinned;
        }
        STORE.save();
        render();
      }
    });

    document.addEventListener("keydown", (e) => {
      const editing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
      if (e.key === "/" && !editing) { e.preventDefault(); els.searchInput.focus(); }
    });

    render();
    return;
  }

  // ── detail / create 页面 ──
  const params = new URLSearchParams(window.location.search);
  const modeCreate = params.get("mode") === "create";
  const reqId = Number(params.get("id")) || (ownPapers[0] && ownPapers[0].id) || 501;
  const isSharedScope = params.get("scope") === "shared";
  const nextPaperId = [...ownPapers, ...sharedPapers].reduce((m, item) => Math.max(m, item.id), 500) + 1;

  let paper = modeCreate
    ? {
        id: nextPaperId,
        name: "新编阶段测试卷（草稿）",
        description: "",
        subject: subjects[0] || "烹饪科目组",
        ownerName: "陈瑜",
        origin: "own",
        visibility: "DEPARTMENT",
        publishedCount: 0,
        pinned: false,
        questionCount: 5,
        totalScore: 11,
        updatedAt: new Date().toISOString().slice(0, 10),
        blueprint: { bankNames: ["面点2.1 原料基础 练习1", "面点2.2 面团调制 练习1"] },
      }
    : ((isSharedScope ? sharedPapers : [...ownPapers, ...sharedPapers]).find((p) => p.id === reqId) || ownPapers[0]);

  const isReadonly = !modeCreate && (paper.origin === "shared" || isSharedScope);
  let paperVisibility = paper.visibility || "DEPARTMENT";
  let draftCommitted = !modeCreate;

  function buildPaperQuestions(subj, count = 8) {
    const tpl = SUBJECT_TEMPLATES[subj] || SUBJECT_TEMPLATES["烹饪科目组"] || SUBJECT_TEMPLATES["中西面点"];
    return Array.from({ length: count }, (_, idx) => {
      const base = tpl[idx % tpl.length];
      const suffix = idx >= tpl.length ? `（题库抽选变式 ${idx + 1}）` : "";
      return {
        uid: idx + 1,
        type: base.type,
        stem: `${base.stem}${suffix}`,
        options: base.options,
        answer: base.answer,
        analysis: base.analysis,
        unit: base.unit,
        knowledgePoint: base.kp,
        sourceBankName: paper.blueprint?.bankNames?.[idx % (paper.blueprint?.bankNames?.length || 1)] || `${subj}示例题库`,
        score: base.type === "MULTIPLE_CHOICE" ? 3 : 2,
      };
    });
  }

  let paperQuestions = modeCreate
    ? buildPaperQuestions(paper.subject, 5)
    : STORE.ensurePaperQuestions(paper);
  const TYPE_LABELS = { SINGLE_CHOICE: "单选", MULTIPLE_CHOICE: "多选", TRUE_FALSE: "判断", FILL_BLANK: "填空" };

  const subjectSel = document.getElementById("paperSubjectSelect");
  subjectSel.innerHTML = subjects.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");

  document.getElementById("paperNameInput").value = paper.name;
  subjectSel.value = subjects.includes(paper.subject) ? paper.subject : (subjects[0] || "");
  document.getElementById("paperDescInput").value = paper.description || "";
  document.getElementById("publishPaperBtn").href = `./exam-create.html?paperId=${paper.id}`;
  subjectSel.addEventListener("change", () => {
    if (!modeCreate) persistEditablePaper();
    renderDetail();
  });

  function persistEditablePaper() {
    if (isReadonly) return;
    paper.name = document.getElementById("paperNameInput").value.trim() || "未命名试卷";
    paper.subject = subjectSel.value || paper.subject;
    paper.description = document.getElementById("paperDescInput").value.trim();
    paper.visibility = paperVisibility;
    paper.questionCount = paperQuestions.length;
    paper.totalScore = Math.round(paperQuestions.reduce((s, q) => s + Number(q.score || 0), 0) * 10) / 10;
    paper.updatedAt = new Date().toISOString().slice(0, 10);
    if (!draftCommitted) {
      ownPapers.unshift(paper);
      draftCommitted = true;
    }
    storeState.paperQuestions[paper.id] = paperQuestions;
    document.getElementById("paperPageTitle").textContent = paper.name;
    document.getElementById("publishPaperBtn").href = `./exam-create.html?paperId=${paper.id}`;
    STORE.save();
  }

  if (isReadonly) {
    document.getElementById("paperSharedBanner").hidden = false;
    document.getElementById("paperOwnerLabel").textContent = paper.ownerName;
    document.getElementById("paperModeTag").textContent = "系部共享 · 只读";
    document.getElementById("savePaperBtn").style.display = "none";
    document.getElementById("paperAddTool").style.display = "none";
    document.getElementById("paperNameInput").disabled = true;
    subjectSel.disabled = true;
    document.getElementById("paperDescInput").disabled = true;
    document.getElementById("paperVisBox").style.display = "none";
  } else {
    document.getElementById("paperPageTitle").textContent = modeCreate ? "新建标准试卷" : paper.name;
    document.getElementById("paperModeTag").textContent = modeCreate ? "草稿新建" : "可编辑";
  }

  function renderDetail() {
    const totalScore = paperQuestions.reduce((s, q) => s + Number(q.score || 0), 0);
    document.getElementById("paperSumCount").textContent = String(paperQuestions.length);
    document.getElementById("paperSumScore").textContent = String(Math.round(totalScore * 10) / 10);
    document.getElementById("paperVisToggle").setAttribute("aria-pressed", String(paperVisibility === "DEPARTMENT"));
    document.getElementById("paperMetaStrip").innerHTML = `
      ${subjectChipHtml(subjectSel.value)}
      <span>${paperQuestions.length} 道题 · 满分 ${Math.round(totalScore * 10) / 10} 分</span>
      <span>已发布 ${paper.publishedCount || 0} 场考试</span>
    `;
    if (isReadonly) {
      const savedPaper = storeState.savedPaperIds.includes(paper.id);
      document.getElementById("detailSavePaperBtn").innerHTML = savedPaper
        ? `${icon("check", 14)}<span>已收藏</span>`
        : `${icon("bookmark", 14)}<span>收藏引用</span>`;
    }

    document.getElementById("paperQuestionsWrap").innerHTML = paperQuestions.length
      ? paperQuestions.map((q, idx) => `
          <div class="paper-q-row" data-pidx="${idx}">
            <div class="paper-q-num">${idx + 1}</div>
            <div style="min-width:0">
              <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
                <span class="pill-badge primary">${TYPE_LABELS[q.type]}</span>
                <span class="q-dim-chip">${escapeHtml(q.unit)} · ${escapeHtml(q.knowledgePoint)}</span>
                <span class="source-badge">来源：${escapeHtml(q.sourceBankName)}</span>
              </div>
              <p class="q-stem" style="margin-top:7px">${escapeHtml(q.stem)}</p>
            </div>
            <div class="paper-q-controls">
              <label style="font-size:12px;color:var(--muted);display:flex;align-items:center;gap:4px">
                分值
                <input class="score-mini-input" type="number" min="0.5" step="0.5" value="${q.score}" data-q-score="${idx}" ${isReadonly ? "disabled" : ""}>
              </label>
              ${isReadonly ? "" : `
                <button class="button small outline" type="button" data-q-swap="${idx}" title="同规则池换一题">${icon("refresh", 13)}<span>换一换</span></button>
                <button class="button small ghost" type="button" data-q-up="${idx}" ${idx === 0 ? "disabled" : ""} title="上移">${icon("chevronUp", 14)}</button>
                <button class="button small ghost" type="button" data-q-down="${idx}" ${idx === paperQuestions.length - 1 ? "disabled" : ""} title="下移">${icon("chevronDown", 14)}</button>
                <button class="button small ghost" type="button" data-q-remove="${idx}" style="color:var(--danger)" title="移除">${icon("x", 14)}</button>
              `}
            </div>
          </div>
        `).join("")
      : '<div class="empty-state"><div class="empty-title">暂无题目，请点击右上角抽题添加</div></div>';
  }

  document.getElementById("paperVisToggle").addEventListener("click", () => {
    paperVisibility = paperVisibility === "DEPARTMENT" ? "PRIVATE" : "DEPARTMENT";
    if (!modeCreate) persistEditablePaper();
    renderDetail();
  });
  document.getElementById("savePaperBtn").addEventListener("click", () => {
    persistEditablePaper();
    showToast(`已保存试卷「${paper.name}」（共 ${paperQuestions.length} 题，不影响已有考试快照）`);
  });
  document.getElementById("publishPaperBtn").addEventListener("click", () => {
    if (!isReadonly) persistEditablePaper();
  });
  document.getElementById("autoComposePaperBtn").addEventListener("click", () => {
    const extra = buildPaperQuestions(subjectSel.value, 3).map((q, i) => ({ ...q, uid: Date.now() + i }));
    paperQuestions = [...paperQuestions, ...extra];
    if (!modeCreate) persistEditablePaper();
    showToast(`已从「${subjectSel.value}」题库按规则去重补抽 3 题`);
    renderDetail();
  });
  document.getElementById("paperQuestionsWrap").addEventListener("input", (e) => {
    const inp = e.target.closest("[data-q-score]");
    if (!inp) return;
    const idx = Number(inp.dataset.qScore);
    paperQuestions[idx].score = Math.max(0.5, Number(inp.value) || 1);
    const totalScore = paperQuestions.reduce((s, q) => s + Number(q.score || 0), 0);
    document.getElementById("paperSumScore").textContent = String(Math.round(totalScore * 10) / 10);
    if (!modeCreate) persistEditablePaper();
  });
  document.getElementById("paperQuestionsWrap").addEventListener("click", (e) => {
    const swap = e.target.closest("[data-q-swap]");
    if (swap) {
      const idx = Number(swap.dataset.qSwap);
      const tpl = SUBJECT_TEMPLATES[subjectSel.value] || SUBJECT_TEMPLATES["烹饪科目组"] || SUBJECT_TEMPLATES["中西面点"];
      const candidate = tpl[(idx + Math.floor(Math.random() * tpl.length) + 1) % tpl.length];
      paperQuestions[idx] = {
        ...paperQuestions[idx],
        type: candidate.type,
        stem: `${candidate.stem}（已替换新题 #${Math.floor(Math.random() * 90 + 10)}）`,
        options: candidate.options,
        answer: candidate.answer,
        analysis: candidate.analysis,
        unit: candidate.unit,
        knowledgePoint: candidate.kp,
      };
      if (!modeCreate) persistEditablePaper();
      showToast(`已替换第 ${idx + 1} 题`);
      renderDetail();
      return;
    }
    const up = e.target.closest("[data-q-up]");
    if (up) {
      const idx = Number(up.dataset.qUp);
      if (idx > 0) {
        [paperQuestions[idx - 1], paperQuestions[idx]] = [paperQuestions[idx], paperQuestions[idx - 1]];
        if (!modeCreate) persistEditablePaper();
        renderDetail();
      }
      return;
    }
    const down = e.target.closest("[data-q-down]");
    if (down) {
      const idx = Number(down.dataset.qDown);
      if (idx < paperQuestions.length - 1) {
        [paperQuestions[idx], paperQuestions[idx + 1]] = [paperQuestions[idx + 1], paperQuestions[idx]];
        if (!modeCreate) persistEditablePaper();
        renderDetail();
      }
      return;
    }
    const rem = e.target.closest("[data-q-remove]");
    if (rem) {
      paperQuestions.splice(Number(rem.dataset.qRemove), 1);
      if (!modeCreate) persistEditablePaper();
      renderDetail();
    }
  });
  document.getElementById("detailSavePaperBtn")?.addEventListener("click", () => {
    const isSaved = storeState.savedPaperIds.includes(paper.id);
    if (isSaved) {
      storeState.savedPaperIds = storeState.savedPaperIds.filter((id) => id !== paper.id);
      showToast("已取消收藏");
    } else {
      storeState.savedPaperIds.push(paper.id);
      showToast("已收藏引用该试卷");
    }
    STORE.save();
    renderDetail();
  });
  document.getElementById("detailCopyPaperBtn")?.addEventListener("click", () => {
    const newId = [...ownPapers, ...sharedPapers].reduce((m, item) => Math.max(m, item.id), 500) + 1;
    ownPapers.unshift({
      ...paper,
      id: newId,
      name: `${paper.name}（副本）`,
      ownerName: "陈瑜",
      origin: "own",
      copiedFromOwner: paper.ownerName,
      publishedCount: 0,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    storeState.paperQuestions[newId] = paperQuestions.map((q) => ({ ...q }));
    STORE.save();
    showToast(`已复制「${paper.name}」为可编辑副本`);
    setTimeout(() => { window.location.href = `./paper-detail.html?id=${newId}`; }, 350);
  });

  renderDetail();
})();
