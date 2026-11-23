(() => {
  const { icon, escapeHtml } = window.DEMO;

  const NAV_BY_ROLE = {
    teacher: [
      { key: "dashboard", label: "仪表盘", href: "./teacher-dashboard.html", icon: "grid" },
      { key: "classes", label: "班级管理", href: "./teacher-classes.html", icon: "users" },
      { key: "banks", label: "题库管理", href: "./dir-2-v2.html", icon: "book" },
      { key: "papers", label: "试卷管理", href: "./paper-management.html", icon: "layers" },
      { key: "exams", label: "考试管理", href: "./exam-management.html", icon: "file" },
    ],
    admin: [
      { key: "dashboard", label: "控制台", href: "./admin-dashboard.html", icon: "grid" },
      { key: "departments", label: "系部与科目", href: "./admin-departments.html", icon: "building" },
      { key: "teachers", label: "教师账号", href: "./admin-teachers.html", icon: "graduation" },
      { key: "students", label: "学生账号", href: "./admin-students.html", icon: "users" },
      { key: "browse", label: "数据浏览", href: "./admin-browse.html", icon: "folder" },
    ],
  };

  const USER_BY_ROLE = {
    teacher: { avatar: "陈", name: "陈瑜", sub: "酒店管理系 · 教师", switchHref: "./index.html", switchLabel: "返回三端总览" },
    admin: { avatar: "张", name: "张建国", sub: "学校超级管理员", switchHref: "./index.html", switchLabel: "返回三端总览" },
  };

  function hydrateIcons(root = document) {
    root.querySelectorAll("[data-icon]").forEach((node) => {
      const size = Number(node.dataset.iconSize) || 16;
      node.innerHTML = icon(node.dataset.icon, size);
    });
  }

  function showToast(message, tone = "success") {
    let region = document.getElementById("toastRegion");
    if (!region) {
      region = document.createElement("div");
      region.id = "toastRegion";
      region.className = "toast-region";
      region.setAttribute("aria-live", "polite");
      document.body.appendChild(region);
    }
    const node = document.createElement("div");
    node.className = `toast ${tone}`;
    node.innerHTML = `${icon(tone === "danger" ? "alert" : "check", 16)}<span>${escapeHtml(message)}</span>`;
    region.appendChild(node);
    window.setTimeout(() => node.remove(), 2600);
  }

  function initShell() {
    const sidebar = document.getElementById("sidebar");
    if (!sidebar) {
      hydrateIcons();
      return;
    }

    const role = sidebar.dataset.role || "teacher";
    const activeKey = sidebar.dataset.active || "";
    const navItems = NAV_BY_ROLE[role] || NAV_BY_ROLE.teacher;
    const user = USER_BY_ROLE[role] || USER_BY_ROLE.teacher;

    if (!sidebar.innerHTML.trim()) {
      sidebar.innerHTML = `
        <div class="brand">
          <img src="./assets/school-logo.png" alt="无锡旅游商贸助考宝">
          <button class="drawer-close" id="navClose" type="button" aria-label="关闭导航">${icon("x", 16)}</button>
        </div>
        <nav class="side-nav" aria-label="${role === "admin" ? "超管导航" : "教师导航"}">
          ${navItems.map((item) => `
            <a class="side-link${item.key === activeKey ? " active" : ""}" href="${item.href}">
              ${icon(item.icon, 16)}${escapeHtml(item.label)}
            </a>
          `).join("")}
        </nav>
        <div class="side-footer">
          <div class="user-row">
            <div class="avatar">${escapeHtml(user.avatar)}</div>
            <div>
              <div class="user-name">${escapeHtml(user.name)}</div>
              <div class="user-role">${escapeHtml(user.sub)}</div>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px" aria-label="快捷切换体验身份">
            <a class="side-action" style="height:32px;font-size:12px;${role === "teacher" ? "background:var(--primary-soft);color:var(--primary)" : ""}" href="./teacher-dashboard.html">教师端</a>
            <a class="side-action" style="height:32px;font-size:12px;${role === "admin" ? "background:var(--primary-soft);color:var(--primary)" : ""}" href="./admin-dashboard.html">超管端</a>
            <a class="side-action" style="height:32px;font-size:12px" href="./student-home.html">学生端</a>
          </div>
          <button class="side-action" type="button" data-account-action="pwd">修改密码</button>
          <button class="side-action signout" type="button" data-account-action="signout">退出登录</button>
        </div>
      `;
    }

    const mobileHead = document.getElementById("mobileHead");
    if (mobileHead && !mobileHead.innerHTML.trim()) {
      mobileHead.innerHTML = `
        <button class="nav-button" id="navOpen" type="button" aria-label="打开导航" aria-expanded="false" aria-controls="sidebar">${icon("menu", 18)}</button>
        <img class="mobile-logo" src="./assets/school-logo.png" alt="无锡旅游商贸助考宝">
        <a class="mobile-avatar" href="./index.html" title="返回三端总览" aria-label="当前账号：${escapeHtml(user.name)}">${escapeHtml(user.avatar)}</a>
      `;
    }

    hydrateIcons();

    const navScrim = document.getElementById("navScrim");
    const navOpen = document.getElementById("navOpen");
    const navClose = document.getElementById("navClose");

    function syncNavAccessibility() {
      if (window.innerWidth > 860) {
        document.body.classList.remove("nav-open");
        sidebar.classList.remove("open");
        sidebar.removeAttribute("inert");
        navScrim?.classList.remove("open");
        navOpen?.setAttribute("aria-expanded", "false");
      } else if (!sidebar.classList.contains("open")) {
        sidebar.setAttribute("inert", "");
      }
    }

    function openNav() {
      sidebar.classList.add("open");
      sidebar.removeAttribute("inert");
      navScrim?.classList.add("open");
      document.body.classList.add("nav-open");
      navOpen?.setAttribute("aria-expanded", "true");
      window.setTimeout(() => navClose?.focus(), 30);
    }

    function closeNav() {
      if (!sidebar.classList.contains("open")) return;
      sidebar.classList.remove("open");
      navScrim?.classList.remove("open");
      document.body.classList.remove("nav-open");
      navOpen?.setAttribute("aria-expanded", "false");
      if (window.innerWidth <= 860) sidebar.setAttribute("inert", "");
      navOpen?.focus();
    }

    navOpen?.addEventListener("click", openNav);
    navClose?.addEventListener("click", closeNav);
    navScrim?.addEventListener("click", closeNav);

    window.addEventListener("resize", syncNavAccessibility);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && sidebar.classList.contains("open")) {
        closeNav();
      }
    });
    document.addEventListener("click", (event) => {
      const toastTrigger = event.target.closest("[data-toast]");
      if (toastTrigger) {
        showToast(toastTrigger.dataset.toast);
      }
      const closeDialogBtn = event.target.closest("[data-close-dialog]");
      if (closeDialogBtn) {
        document.getElementById(closeDialogBtn.dataset.closeDialog)?.close();
      }
    });

    document.querySelectorAll("dialog").forEach((dialog) => {
      dialog.addEventListener("close", () => {
        if (![...document.querySelectorAll("dialog")].some((d) => d.open)) {
          document.body.classList.remove("modal-open");
        }
      });
    });

    syncNavAccessibility();
  }

  function openModal(dialog) {
    if (!dialog) return;
    dialog.showModal();
    document.body.classList.add("modal-open");
  }

  let accountBound = false;
  function bindAccountActions() {
    if (accountBound) return;
    accountBound = true;

    document.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-account-action]");
      if (!btn) return;
      const act = btn.dataset.accountAction;
      if (act === "signout") {
        showToast("已安全退出当前角色会话，正在返回三端总览…");
        window.setTimeout(() => { window.location.href = "./index.html"; }, 550);
        return;
      }
      if (act === "pwd") {
        let dlg = document.getElementById("shellAccountPwdDialog");
        if (!dlg) {
          dlg = document.createElement("dialog");
          dlg.id = "shellAccountPwdDialog";
          dlg.style.width = "min(400px, calc(100vw - 24px))";
          dlg.innerHTML = `
            <form id="shellPwdForm">
              <div class="dialog-head">
                <h2 class="dialog-title">修改登录密码</h2>
                <button class="dialog-close" type="button" id="shellPwdClose" aria-label="关闭">${icon("x", 16)}</button>
              </div>
              <div class="dialog-body">
                <div class="field"><label for="shellOldPwd">当前密码</label><input id="shellOldPwd" type="password" required placeholder="输入当前密码（演示可任意填）"></div>
                <div class="field"><label for="shellNewPwd">新密码（至少 6 位）</label><input id="shellNewPwd" type="password" required minlength="6" placeholder="至少 6 位字符"></div>
                <div class="field"><label for="shellConfirmPwd">确认新密码</label><input id="shellConfirmPwd" type="password" required minlength="6" placeholder="再次输入新密码"></div>
                <p id="shellPwdErr" style="margin:4px 0 0;font-size:12px;color:var(--danger)" hidden></p>
              </div>
              <div class="dialog-footer">
                <button class="button outline" type="button" id="shellPwdCancel">取消</button>
                <button class="button primary" type="submit">保存密码</button>
              </div>
            </form>
          `;
          document.body.appendChild(dlg);
          dlg.addEventListener("close", () => {
            if (![...document.querySelectorAll("dialog")].some((d) => d.open)) {
              document.body.classList.remove("modal-open");
            }
          });
          document.getElementById("shellPwdClose").addEventListener("click", () => dlg.close());
          document.getElementById("shellPwdCancel").addEventListener("click", () => dlg.close());
          document.getElementById("shellPwdForm").addEventListener("submit", (e) => {
            e.preventDefault();
            const p1 = document.getElementById("shellNewPwd").value;
            const p2 = document.getElementById("shellConfirmPwd").value;
            const err = document.getElementById("shellPwdErr");
            if (p1 !== p2) {
              err.textContent = "两次输入的新密码不一致，请检查。";
              err.hidden = false;
              return;
            }
            err.hidden = true;
            dlg.close();
            showToast("登录密码已更新（原型演示状态）");
          });
        }
        document.getElementById("shellPwdForm").reset();
        document.getElementById("shellPwdErr").hidden = true;
        openModal(dlg);
      }
    });
  }

  function subjectChipHtml(subjectName) {
    if (!subjectName || subjectName === "未归类") {
      return '<span class="subject-none">未归类</span>';
    }
    const colors = window.DEMO.subjectColors[subjectName] || { bg: "#eef0f5", fg: "#414755" };
    return `<span class="subject-chip" style="background:${colors.bg};color:${colors.fg}">${escapeHtml(subjectName)}</span>`;
  }

  bindAccountActions();

  window.STAGE_SHELL = {
    initShell,
    hydrateIcons,
    showToast,
    openModal,
    bindAccountActions,
    subjectChipHtml,
  };
})();
