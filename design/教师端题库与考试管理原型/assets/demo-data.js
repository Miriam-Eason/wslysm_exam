(() => {
  const groupSpecs = [
    { prefix: "新营养7.2 加工制作练习", count: 11, subject: "烹饪科目组" },
    { prefix: "7.2 从业人员卫生 练习", count: 6, subject: "烹饪科目组" },
    { prefix: "新营养7.2 储存运输 练习", count: 5, subject: "烹饪科目组" },
    { prefix: "面点2.1 原料基础 练习", count: 24, subject: "面点技艺" },
    { prefix: "面点2.2 面团调制 练习", count: 30, subject: "面点技艺" },
    { prefix: "面点2.3 成形工艺 练习", count: 32, subject: "面点技艺" },
    { prefix: "面点2.4 熟制技法 练习", count: 35, subject: "面点技艺" },
    { prefix: "中式烹调3.1 刀工基础 练习", count: 18, subject: "中式烹调" },
    { prefix: "中式烹调3.2 火候控制 练习", count: 20, subject: "中式烹调" },
    { prefix: "烹饪营养4.1 营养配餐 练习", count: 18, subject: "营养配餐" },
  ];

  const banks = [];
  let sequence = 0;

  for (const group of groupSpecs) {
    for (let index = 1; index <= group.count; index += 1) {
      const date = new Date(Date.UTC(2026, 8, 12 + ((sequence * 11) % 52)));
      banks.push({
        id: sequence + 1,
        name: `${group.prefix}${index}`,
        subject: group.subject,
        questionCount: 42 + ((sequence * 13 + index * 7) % 59),
        createdAt: date.toISOString().slice(0, 10),
        pinned: [7, 74, 168].includes(sequence + 1),
        ownerName: "陈瑜",
        department: "酒店管理系",
        origin: "own",
        visibility: sequence % 7 === 0 ? "PRIVATE" : "DEPARTMENT",
        allowSelfPractice: sequence % 5 !== 0,
      });
      sequence += 1;
    }
  }

  const sharedSpecs = [
    { prefix: "面点2.5 创意点心 练习", count: 8, subject: "面点技艺", owner: "王敏" },
    { prefix: "中式烹调3.4 热菜实训 练习", count: 9, subject: "中式烹调", owner: "李娜" },
    { prefix: "食品安全5.1 留样管理 练习", count: 6, subject: "烹饪科目组", owner: "周航" },
  ];
  const sharedBanks = [];
  sequence = 0;
  for (const group of sharedSpecs) {
    for (let index = 1; index <= group.count; index += 1) {
      const date = new Date(Date.UTC(2026, 9, 8 + ((sequence * 5) % 26)));
      sharedBanks.push({
        id: 1001 + sequence,
        name: `${group.prefix}${index}`,
        subject: group.subject,
        questionCount: 38 + ((sequence * 17 + index * 5) % 48),
        createdAt: date.toISOString().slice(0, 10),
        pinned: false,
        saved: [1001, 1009, 1018].includes(1001 + sequence),
        ownerName: group.owner,
        department: "酒店管理系",
        origin: "shared",
        visibility: "DEPARTMENT",
        allowSelfPractice: true,
      });
      sequence += 1;
    }
  }

  const subjects = ["烹饪科目组", "面点技艺", "中式烹调", "营养配餐"];
  const subjectColors = {
    烹饪科目组: { bg: "#e8f4ff", fg: "#0065c9" },
    面点技艺: { bg: "#fff3e0", fg: "#9a5700" },
    中式烹调: { bg: "#ffeceb", fg: "#b42318" },
    营养配餐: { bg: "#e8f8ee", fg: "#18794e" },
    旅游礼仪: { bg: "#f3ecff", fg: "#6b21a8" },
    导游实务: { bg: "#e6f7f5", fg: "#006f63" },
  };
  const nameCollator = new Intl.Collator("zh-Hans-CN", {
    numeric: true,
    sensitivity: "base",
  });

  function normalize(value) {
    return String(value ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function filterBanks(source, query, subject) {
    const tokens = normalize(query).split(" ").filter(Boolean);
    return source.filter((bank) => {
      if (subject && bank.subject !== subject) return false;
      const haystack = normalize(`${bank.name} ${bank.subject} ${bank.ownerName ?? ""} ${bank.department ?? ""}`);
      return tokens.every((token) => haystack.includes(token));
    });
  }

  function sortBanks(source, sort) {
    const rows = [...source];
    rows.sort((left, right) => {
      if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
      if (sort === "name") return nameCollator.compare(left.name, right.name);
      if (sort === "questions") return right.questionCount - left.questionCount;
      return right.createdAt.localeCompare(left.createdAt) || right.id - left.id;
    });
    return rows;
  }

  function formatDate(value) {
    const [, month, day] = String(value).split("-");
    return `${Number(month)}月${Number(day)}日`;
  }

  function pageItems(total, page, pageSize) {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const current = Math.min(Math.max(1, page), totalPages);
    return {
      current,
      totalPages,
      start: (current - 1) * pageSize,
      end: current * pageSize,
    };
  }

  function pageNumbers(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
    const numbers = new Set([1, total, current - 1, current, current + 1]);
    const sorted = [...numbers].filter((number) => number >= 1 && number <= total).sort((a, b) => a - b);
    const output = [];
    for (let index = 0; index < sorted.length; index += 1) {
      if (index > 0 && sorted[index] - sorted[index - 1] > 1) output.push("…");
      output.push(sorted[index]);
    }
    return output;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    }[char]));
  }

  function icon(name, size = 16) {
    const paths = {
      grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
      users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
      file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h6"/>',
      layers: '<path d="m12 2 9 4.5-9 4.5-9-4.5Z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 17.5 9 4.5 9-4.5"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      star: '<path d="m12 3 2.78 5.63 6.22.9-4.5 4.39 1.06 6.2L12 17.2l-5.56 2.92 1.06-6.2L3 9.53l6.22-.9Z"/>',
      bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
      more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
      arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
      chevronDown: '<path d="m6 9 6 6 6-6"/>',
      chevronUp: '<path d="m18 15-6-6-6 6"/>',
      chevronLeft: '<path d="m15 18-6-6 6-6"/>',
      chevronRight: '<path d="m9 18 6-6-6-6"/>',
      x: '<path d="M18 6 6 18M6 6l12 12"/>',
      pin: '<path d="M12 17v5"/><path d="M9 3h6l-1 7 4 3v2H6v-2l4-3-1-7Z"/>',
      pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
      trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 15H6L5 6"/><path d="M10 11v6M14 11v6"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
      check: '<path d="m5 12 4 4L19 6"/>',
      menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
      sort: '<path d="M8 7h11M8 12h7M8 17h4"/><path d="m18 15 2 2 2-2M20 5v12"/>',
      arrowUpDown: '<path d="m7 15 5 5 5-5M12 4v16"/><path d="m17 9-5-5-5 5"/>',
      filter: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
      building: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/><path d="M16 9h2a2 2 0 0 1 2 2v10M8 7h4M8 11h4M8 15h4M8 19h4"/><path d="M2 21h20"/>',
      share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/>',
      barChart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20V8"/>',
      target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
      award: '<circle cx="12" cy="8" r="5"/><path d="m8.6 12-1.6 9 5-3 5 3-1.6-9"/>',
      trendUp: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
      eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',
      copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
      refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
      download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
      upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
      lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
      globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/>',
      sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4"/>',
      shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
      graduation: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
      zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
      merge: '<path d="M6 3v12"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
      restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
      user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
      home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
      alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
    };
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ""}</svg>`;
  }

  // ── 题目样题库（用于题库详情、只读预览、试卷管理与组卷单题换一换） ──
  const SUBJECT_TEMPLATES = {
    烹饪科目组: [
      { unit: "食品营养基础", kp: "营养素识别", type: "SINGLE_CHOICE", diff: "EASY", stem: "食品留样应在冷藏条件下保存多长时间？", options: [{ key: "A", text: "12 小时" }, { key: "B", text: "24 小时" }, { key: "C", text: "48 小时" }, { key: "D", text: "72 小时" }], answer: ["C"], analysis: "依据学校食品安全操作规范，每餐次留样须在 0–4℃ 下保存不少于 48 小时。" },
      { unit: "储存运输", kp: "冷藏保存", type: "SINGLE_CHOICE", diff: "MEDIUM", stem: "下列哪种做法最符合食品原料离地离墙存放要求？", options: [{ key: "A", text: "离地 5cm、离墙 5cm" }, { key: "B", text: "离地 10cm、离墙 10cm" }, { key: "C", text: "紧贴墙面堆放防潮" }, { key: "D", text: "直接放在地砖上" }], answer: ["B"], analysis: "食品库房货架需保证离地 10cm、离墙 10cm 以上，便于通风与防鼠防潮。" },
      { unit: "食品安全", kp: "留样管理", type: "MULTIPLE_CHOICE", diff: "MEDIUM", stem: "食品留样专用标签应完整记录哪些核心信息？", options: [{ key: "A", text: "品名与餐次" }, { key: "B", text: "留样时间与日期" }, { key: "C", text: "留样人姓名" }, { key: "D", text: "采购单价" }], answer: ["A", "B", "C"], analysis: "留样标签需记录品名、餐次、留样时间、留样人及数量（每份不少于 125g）。" },
      { unit: "加工制作", kp: "切配加工", type: "TRUE_FALSE", diff: "EASY", stem: "生熟食品加工刀具与砧板必须严格分开并有明显色标区分。", options: null, answer: ["T"], analysis: "严格生熟分开可防止交叉污染。" },
      { unit: "食品安全", kp: "卫生控制", type: "FILL_BLANK", diff: "MEDIUM", stem: "学校食堂每份食品留样的净含量应不少于____克，保存温度为____℃。", options: null, answer: [["125", "125g"], ["0-4", "0~4", "0到4"]], analysis: "标准规定留样量不少于 125g，专用冷藏柜 0–4℃ 保存。" },
      { unit: "加工制作", kp: "烹调制作", type: "SINGLE_CHOICE", diff: "HARD", stem: "批量烹饪肉类中心温度至少应达到多少度并保持 15 秒以上？", options: [{ key: "A", text: "55℃" }, { key: "B", text: "63℃" }, { key: "C", text: "70℃" }, { key: "D", text: "85℃" }], answer: ["C"], analysis: "食品充分烧熟煮透时中心温度一般应达到 70℃ 以上。" },
    ],
    面点技艺: [
      { unit: "面团调制", kp: "水调面团", type: "SINGLE_CHOICE", diff: "EASY", stem: "制作水饺皮通常选用哪种水调面团？", options: [{ key: "A", text: "冷水面团" }, { key: "B", text: "温水面团" }, { key: "C", text: "热水烫面团" }, { key: "D", text: "发酵面团" }], answer: ["A"], analysis: "冷水面团筋力强、弹性大、耐煮不易破皮，适合水饺和拉面。" },
      { unit: "面团调制", kp: "发酵面团", type: "MULTIPLE_CHOICE", diff: "MEDIUM", stem: "影响酵母发酵速度的主要工艺因素包括？", options: [{ key: "A", text: "面团温度" }, { key: "B", text: "酵母用量" }, { key: "C", text: "糖盐比例" }, { key: "D", text: "案板材质" }], answer: ["A", "B", "C"], analysis: "温度（28–32℃最佳）、酵母活性与用量、高糖高盐渗透压都会直接影响发酵。" },
      { unit: "成形工艺", kp: "包捏成形", type: "TRUE_FALSE", diff: "EASY", stem: "提褶包子成形时要求收口严密、褶纹均匀，一般不少于 18 个褶。", options: null, answer: ["T"], analysis: "传统大包子要求 18 褶以上且不露馅、不下底。" },
      { unit: "熟制技法", kp: "蒸制", type: "FILL_BLANK", diff: "MEDIUM", stem: "广式叉烧包蒸制时应采用____火____水下锅，使包顶自然开花。", options: null, answer: [["旺", "大"], ["沸", "开"]], analysis: "旺火沸水足汽蒸制有助于面筋快速定型并产生裂口开花。" },
      { unit: "原料基础", kp: "原料配比", type: "SINGLE_CHOICE", diff: "HARD", stem: "层酥面团中，干油酥与水油面的标准软硬度控制原则是？", options: [{ key: "A", text: "干油酥硬于水油面" }, { key: "B", text: "两者软硬度基本一致" }, { key: "C", text: "水油面越软越好" }, { key: "D", text: "干油酥越稀越好" }], answer: ["B"], analysis: "两者软硬度一致才能在开酥擀叠时均匀延展不破酥、不混酥。" },
      { unit: "熟制技法", kp: "烘烤", type: "SINGLE_CHOICE", diff: "MEDIUM", stem: "制作酥皮蛋挞通常采用的炉温区间为？", options: [{ key: "A", text: "120–140℃" }, { key: "B", text: "150–165℃" }, { key: "C", text: "200–220℃" }, { key: "D", text: "260–280℃" }], answer: ["C"], analysis: "高温快烤（200–220℃）有利于蛋挞起酥且挞液嫩滑。" },
    ],
    中式烹调: [
      { unit: "刀工基础", kp: "刀法运用", type: "SINGLE_CHOICE", diff: "EASY", stem: "切肉丝时一般采用哪种进刀顺序最省力且不易打滑？", options: [{ key: "A", text: "先剁后切" }, { key: "B", text: "先片成薄片再切丝" }, { key: "C", text: "斜刀批切" }, { key: "D", text: "反刀拉切" }], answer: ["B"], analysis: "直刀先批片后叠切成丝，粗细均匀且顺纤维/逆纤维好控制。" },
      { unit: "火候控制", kp: "旺火快炒", type: "MULTIPLE_CHOICE", diff: "MEDIUM", stem: "旺火速成菜肴（如爆炒腰花）的关键工艺要点包括？", options: [{ key: "A", text: "原料提前上浆滑油" }, { key: "B", text: "提前兑好碗芡" }, { key: "C", text: "热锅凉油大翻勺" }, { key: "D", text: "加盖焖煮 10 分钟" }], answer: ["A", "B", "C"], analysis: "旺火快炒讲究事先备齐兑汁、旺火速成，忌久焖。" },
      { unit: "调味工艺", kp: "味型设计", type: "TRUE_FALSE", diff: "EASY", stem: "川菜经典“鱼香味”的调味核心是泡红辣椒、葱姜蒜、糖和醋的平衡，并非靠鱼肉提鲜。", options: null, answer: ["T"], analysis: "鱼香味模拟烹鱼用料风味，咸甜酸辣兼备，葱姜蒜香突出。" },
      { unit: "热菜实训", kp: "装盘呈现", type: "FILL_BLANK", diff: "MEDIUM", stem: "宫保鸡丁属于____味型，成菜应达到____糊辣、荔枝口。", options: null, answer: [["糊辣荔枝", "荔枝", "糊辣"], ["咸甜微辣", "糊辣"]], analysis: "宫保鸡丁讲究糊辣与咸甜酸香融合的小荔枝口。" },
      { unit: "火候控制", kp: "小火慢烹", type: "SINGLE_CHOICE", diff: "HARD", stem: "红烧肉收汁阶段最容易出现的工艺失误是？", options: [{ key: "A", text: "小火慢炖导致肉质柴" }, { key: "B", text: "旺火收汁未不停晃锅导致糊底" }, { key: "C", text: "先放冰糖炒糖色" }, { key: "D", text: "加入适量料酒去腥" }], answer: ["B"], analysis: "浓汁含糖分高，旺火收浓时必须持续晃勺翻动防糊锅。" },
    ],
    营养配餐: [
      { unit: "营养计算", kp: "能量计算", type: "SINGLE_CHOICE", diff: "EASY", stem: "1 克蛋白质在人体内氧化供能约为多少千卡（kcal）？", options: [{ key: "A", text: "4 kcal" }, { key: "B", text: "7 kcal" }, { key: "C", text: "9 kcal" }, { key: "D", text: "12 kcal" }], answer: ["A"], analysis: "碳水与蛋白质产能系数约 4 kcal/g，脂肪约 9 kcal/g。" },
      { unit: "人群配餐", kp: "学生餐", type: "MULTIPLE_CHOICE", diff: "MEDIUM", stem: "编制中学生营养午餐食谱时，三大产能营养素的供能比例通常建议为？", options: [{ key: "A", text: "碳水化合物 50%–65%" }, { key: "B", text: "脂肪 20%–30%" }, { key: "C", text: "蛋白质 10%–15%" }, { key: "D", text: "脂肪 45% 以上" }], answer: ["A", "B", "C"], analysis: "中国居民膳食指南建议碳水 50–65%、脂肪 20–30%、蛋白质 10–15%。" },
      { unit: "餐单设计", kp: "早餐设计", type: "TRUE_FALSE", diff: "EASY", stem: "一顿合格的营养早餐应当包含谷薯类、肉蛋奶豆类及新鲜蔬果三大类以上食物。", options: null, answer: ["T"], analysis: "食物多样化能保证早餐供能占全天 25%–30% 且微量营养素充足。" },
      { unit: "成本控制", kp: "食材成本", type: "FILL_BLANK", diff: "MEDIUM", stem: "净料率的计算公式为：净料重量 ÷ ____ × 100%。", options: null, answer: [["毛料重量", "毛料重", "毛重"]], analysis: "净料率 = 净料重量 / 毛料重量 × 100%。" },
    ],
    旅游礼仪: [
      { unit: "仪态规范", kp: "站姿与引导", type: "SINGLE_CHOICE", diff: "EASY", stem: "接待宾客行引导手势时，五指应保持的规范姿态是？", options: [{ key: "A", text: "五指自然并拢、掌心斜向上" }, { key: "B", text: "单指指向前方" }, { key: "C", text: "双手插兜点头示意" }, { key: "D", text: "掌心朝下挥手" }], answer: ["A"], analysis: "标准引导手势要求手臂自然伸展，五指并拢掌心斜向上，礼貌大方。" },
      { unit: "称谓与沟通", kp: "服务用语", type: "MULTIPLE_CHOICE", diff: "MEDIUM", stem: "涉外接待中，使用“敬语十字”包含以下哪些词汇？", options: [{ key: "A", text: "您好、请" }, { key: "B", text: "谢谢、对不起" }, { key: "C", text: "再见" }, { key: "D", text: "随便、快点" }], answer: ["A", "B", "C"], analysis: "礼貌服务基本十字用语为：您好、请、谢谢、对不起、再见。" },
    ],
    导游实务: [
      { unit: "带团规范", kp: "突发事件处理", type: "SINGLE_CHOICE", diff: "MEDIUM", stem: "团队游览期间如有游客走失，地陪导游首先应当采取的做法是？", options: [{ key: "A", text: "发动全团自行原地解散寻找" }, { key: "B", text: "了解情况并分头寻找，同时向旅行社报告与联系景区广播" }, { key: "C", text: "直接继续带大团前往下一景点不管" }, { key: "D", text: "要求其他游客垫付交通费" }], answer: ["B"], analysis: "应迅速核实最后见面的时间地点，妥善安排其余游客后协作寻找并及时上报。" },
      { unit: "讲解技能", kp: "景点讲解", type: "TRUE_FALSE", diff: "EASY", stem: "导游在景区讲解时应照顾团队多数游客视线，避免背对阳光或背对讲解景物。", options: null, answer: ["T"], analysis: "合理选择站位能提升听讲效果并保障游客拍照与安全。" },
    ],
  };

  function generateBankQuestions(bank) {
    const tpl = SUBJECT_TEMPLATES[bank.subject] || SUBJECT_TEMPLATES.烹饪科目组;
    const total = Math.min(bank.questionCount || 40, 48);
    const list = [];
    for (let i = 0; i < total; i += 1) {
      const base = tpl[i % tpl.length];
      const variantNum = Math.floor(i / tpl.length) + 1;
      const suffix = variantNum > 1 ? `（变式 ${variantNum}）` : "";
      list.push({
        id: bank.id * 1000 + i + 1,
        bankId: bank.id,
        bankName: bank.name,
        subject: bank.subject,
        type: base.type,
        difficulty: base.diff,
        unit: base.unit,
        knowledgePoint: base.kp,
        stem: `${base.stem}${suffix}`,
        options: base.options ? base.options.map((o) => ({ ...o })) : null,
        answer: JSON.parse(JSON.stringify(base.answer)),
        analysis: base.analysis,
      });
    }
    return list;
  }

  // ── 试卷库（Paper）示例数据 ──
  const papers = [
    {
      id: 501,
      name: "酒店管理系 · 2026秋季面点技艺期中统测卷",
      description: "覆盖水调面团、发酵工艺与蒸制熟制核心考点，供平行班统一使用。",
      subject: "面点技艺",
      department: "酒店管理系",
      ownerName: "陈瑜",
      origin: "own",
      visibility: "DEPARTMENT",
      pinned: true,
      questionCount: 18,
      totalScore: 40,
      publishedCount: 2,
      createdAt: "2026-10-18",
      updatedAt: "2026-10-29",
      blueprint: { mode: "DETAILED", bankIds: [12, 36], bankNames: ["面点2.1 原料基础 练习1", "面点2.2 面团调制 练习1"] },
    },
    {
      id: 502,
      name: "食品安全与留样管理 · 阶段验收 A 卷",
      description: "重点考核食品留样规范、生熟分开与冷藏储存标准。",
      subject: "烹饪科目组",
      department: "酒店管理系",
      ownerName: "陈瑜",
      origin: "own",
      visibility: "DEPARTMENT",
      pinned: true,
      questionCount: 15,
      totalScore: 30,
      publishedCount: 3,
      createdAt: "2026-10-12",
      updatedAt: "2026-10-25",
      blueprint: { mode: "QUICK", bankIds: [1, 12], bankNames: ["新营养7.2 加工制作练习1", "7.2 从业人员卫生 练习1"] },
    },
    {
      id: 503,
      name: "中式烹调 · 刀工火候综合摸底卷",
      description: "教师自留微调中，暂未向系部公开。",
      subject: "中式烹调",
      department: "酒店管理系",
      ownerName: "陈瑜",
      origin: "own",
      visibility: "PRIVATE",
      pinned: false,
      questionCount: 16,
      totalScore: 32,
      publishedCount: 0,
      createdAt: "2026-11-01",
      updatedAt: "2026-11-05",
      blueprint: { mode: "DETAILED", bankIds: [144], bankNames: ["中式烹调3.1 刀工基础 练习1"] },
    },
    {
      id: 504,
      name: "营养配餐 · 中学生餐单设计期中卷",
      description: "能量计算、供能比及食材净料成本核算。",
      subject: "营养配餐",
      department: "酒店管理系",
      ownerName: "陈瑜",
      origin: "own",
      visibility: "DEPARTMENT",
      pinned: false,
      questionCount: 12,
      totalScore: 24,
      publishedCount: 1,
      createdAt: "2026-10-08",
      updatedAt: "2026-10-20",
      blueprint: { mode: "QUICK", bankIds: [182], bankNames: ["烹饪营养4.1 营养配餐 练习1"] },
    },
  ];

  const sharedPapers = [
    {
      id: 601,
      name: "2026职教技能大赛 · 面点组校内选拔标准卷",
      description: "教研组长王敏整理，可直接发布给竞赛备赛班级或复制微调。",
      subject: "面点技艺",
      department: "酒店管理系",
      ownerName: "王敏",
      origin: "shared",
      visibility: "DEPARTMENT",
      pinned: false,
      saved: true,
      questionCount: 20,
      totalScore: 50,
      publishedCount: 4,
      createdAt: "2026-10-22",
      updatedAt: "2026-11-02",
      blueprint: { mode: "DETAILED", bankIds: [1001], bankNames: ["面点2.5 创意点心 练习1"] },
    },
    {
      id: 602,
      name: "中式烹调实训 · 热菜出品与调味标准卷",
      description: "李娜分享的实训期中测评标准卷。",
      subject: "中式烹调",
      department: "酒店管理系",
      ownerName: "李娜",
      origin: "shared",
      visibility: "DEPARTMENT",
      pinned: false,
      saved: false,
      questionCount: 14,
      totalScore: 28,
      publishedCount: 2,
      createdAt: "2026-10-15",
      updatedAt: "2026-10-28",
      blueprint: { mode: "QUICK", bankIds: [1009], bankNames: ["中式烹调3.4 热菜实训 练习1"] },
    },
    {
      id: 603,
      name: "食堂从业人员食品安全上岗考核卷",
      description: "周航整理，覆盖留样规范与库房储运全部必考题。",
      subject: "烹饪科目组",
      department: "酒店管理系",
      ownerName: "周航",
      origin: "shared",
      visibility: "DEPARTMENT",
      pinned: false,
      saved: false,
      questionCount: 15,
      totalScore: 30,
      publishedCount: 5,
      createdAt: "2026-09-29",
      updatedAt: "2026-10-19",
      blueprint: { mode: "WHOLE", bankIds: [1018], bankNames: ["食品安全5.1 留样管理 练习1"] },
    },
  ];

  // ── 教师端班级、超管系部/科目/教师/学生数据 ──
  const teacherClasses = [
    { id: 1, name: "24普5", studentCount: 48, creatorName: "陈瑜", coTeachers: ["陈瑜", "王敏"], isCreator: true, teaches: true, createdAt: "2026-09-01" },
    { id: 2, name: "25普职融通4班", studentCount: 46, creatorName: "陈瑜", coTeachers: ["陈瑜", "李娜"], isCreator: true, teaches: true, createdAt: "2026-09-01" },
    { id: 3, name: "24烹饪1班", studentCount: 44, creatorName: "王敏", coTeachers: ["王敏", "陈瑜", "周航"], isCreator: false, teaches: true, createdAt: "2026-09-02" },
    { id: 4, name: "25面点2班", studentCount: 42, creatorName: "李娜", coTeachers: ["李娜"], isCreator: false, teaches: false, createdAt: "2026-09-03" },
    { id: 5, name: "24旅游服务1班", studentCount: 40, creatorName: "赵静", coTeachers: ["赵静"], isCreator: false, teaches: false, createdAt: "2026-09-04" },
  ];

  const ROSTER_SURNAMES = ["林", "张", "王", "陈", "吴", "周", "李", "徐", "孙", "赵", "马", "朱", "胡", "高", "郭", "何", "罗", "郑"];
  const ROSTER_GIVEN = ["雨桐", "子轩", "若琳", "思远", "欣怡", "俊杰", "嘉诚", "心怡", "明轩", "语桐", "佳宁", "宇航", "梦瑶", "文博", "安然", "书涵", "晨阳", "诗琪", "浩然", "梓涵"];

  function generateClassRoster(cls) {
    const count = cls.studentCount || 40;
    const clsNoMap = { 1: "202405", 2: "202504", 3: "202401", 4: "202502", 5: "202406" };
    const prefix = clsNoMap[cls.id] || `2025${String(cls.id).padStart(2, "0")}`;
    return Array.from({ length: count }, (_, idx) => ({
      id: cls.id * 1000 + idx + 1,
      studentNo: `${prefix}${String(idx + 1).padStart(3, "0")}`,
      name: (cls.id === 1 && idx === 0)
        ? "林雨桐"
        : `${ROSTER_SURNAMES[(idx * 3 + cls.id) % ROSTER_SURNAMES.length]}${ROSTER_GIVEN[(idx * 7 + cls.id * 2) % ROSTER_GIVEN.length]}`,
      classId: cls.id,
      className: cls.name,
      mustResetPwd: idx === 0 ? false : idx % 5 === 2,
      attemptCount: idx === 0 && cls.id === 1 ? 26 : 14 + ((idx * 5 + cls.id * 3) % 36),
      avgScore: idx === 0 && cls.id === 1 ? 89 : 68 + ((idx * 9 + cls.id * 4) % 29),
    }));
  }

  const departments = [
    { id: 1, name: "酒店管理系", teacherCount: 11, subjectCount: 4, bankCount: 222, paperCount: 7 },
    { id: 2, name: "旅游管理系", teacherCount: 8, subjectCount: 2, bankCount: 38, paperCount: 4 },
    { id: 3, name: "商贸信息系", teacherCount: 5, subjectCount: 2, bankCount: 19, paperCount: 2 },
  ];

  const adminSubjects = [
    { id: 101, departmentId: 1, departmentName: "酒店管理系", name: "烹饪科目组", color: "#0065c9", bankCount: 22, paperCount: 2, examCount: 90 },
    { id: 102, departmentId: 1, departmentName: "酒店管理系", name: "面点技艺", color: "#9a5700", bankCount: 129, paperCount: 2, examCount: 56 },
    { id: 103, departmentId: 1, departmentName: "酒店管理系", name: "面点", color: "#c26d00", bankCount: 3, paperCount: 0, examCount: 2, duplicateHint: "可合并至「面点技艺」" },
    { id: 104, departmentId: 1, departmentName: "酒店管理系", name: "中式烹调", color: "#b42318", bankCount: 47, paperCount: 2, examCount: 18 },
    { id: 105, departmentId: 1, departmentName: "酒店管理系", name: "营养配餐", color: "#18794e", bankCount: 21, paperCount: 1, examCount: 10 },
    { id: 201, departmentId: 2, departmentName: "旅游管理系", name: "旅游礼仪", color: "#6b21a8", bankCount: 19, paperCount: 2, examCount: 14 },
    { id: 202, departmentId: 2, departmentName: "旅游管理系", name: "导游实务", color: "#006f63", bankCount: 19, paperCount: 2, examCount: 11 },
  ];

  const adminTeachers = [
    { id: 1, username: "chenyu", name: "陈瑜", departmentId: 1, departmentName: "酒店管理系", isAdmin: false, classCount: 2, teachingCount: 3, bankCount: 199, paperCount: 4, examCount: 169 },
    { id: 2, username: "wangmin", name: "王敏", departmentId: 1, departmentName: "酒店管理系", isAdmin: false, classCount: 2, teachingCount: 2, bankCount: 10, paperCount: 1, examCount: 24 },
    { id: 3, username: "lina", name: "李娜", departmentId: 1, departmentName: "酒店管理系", isAdmin: false, classCount: 1, teachingCount: 2, bankCount: 9, paperCount: 1, examCount: 19 },
    { id: 4, username: "zhouhang", name: "周航", departmentId: 1, departmentName: "酒店管理系", isAdmin: false, classCount: 1, teachingCount: 1, bankCount: 6, paperCount: 1, examCount: 12 },
    { id: 5, username: "zhaojing", name: "赵静", departmentId: 2, departmentName: "旅游管理系", isAdmin: false, classCount: 2, teachingCount: 2, bankCount: 21, paperCount: 2, examCount: 18 },
    { id: 6, username: "admin", name: "张建国", departmentId: 1, departmentName: "酒店管理系", isAdmin: true, classCount: 0, teachingCount: 0, bankCount: 0, paperCount: 0, examCount: 0 },
  ];

  const adminStudents = [
    ...generateClassRoster(teacherClasses[0]).slice(0, 12),
    ...generateClassRoster(teacherClasses[1]).slice(0, 10),
    ...generateClassRoster(teacherClasses[2]).slice(0, 8),
    ...generateClassRoster(teacherClasses[3]).slice(0, 6),
    ...generateClassRoster(teacherClasses[4]).slice(0, 6),
  ];

  // ── 学生端移动端原型数据 ──
  const studentProfile = {
    name: "林雨桐",
    studentNo: "202405001",
    className: "24普5",
    department: "酒店管理系",
  };

  const studentExams = [
    { id: 101, subject: "烹饪科目组", name: "食品安全5.1 阶段考试", type: "EXAM", status: "IN_PROGRESS", questionCount: 8, totalScore: 16, deadline: "2026-11-19T23:59:00+08:00", deadlineText: "6 小时后截止", urgent: true, timeLimitMin: 30, allowRepeat: false, remaining: null, score: null, completedAt: null, attemptCount: 0, elapsedSec: 215, draftAnswers: { 1: ["C"], 2: ["B"] } },
    { id: 102, subject: "面点技艺", name: "面点2.4 熟制技法 阶段测试", type: "EXAM", status: "NOT_STARTED", questionCount: 8, totalScore: 16, deadline: "2026-11-20T18:00:00+08:00", deadlineText: "18 小时后截止", urgent: true, timeLimitMin: 40, allowRepeat: false, remaining: null, score: null, completedAt: null, attemptCount: 0 },
    { id: 103, subject: "面点技艺", name: "面点2.3 成形工艺 练习1", type: "PRACTICE", status: "NOT_STARTED", questionCount: 6, totalScore: 12, deadline: "2026-11-26T23:59:00+08:00", deadlineText: "7 天后截止", urgent: false, timeLimitMin: null, allowRepeat: true, remaining: 3, score: null, completedAt: null, attemptCount: 0 },
    { id: 104, subject: "面点技艺", name: "面点2.2 面团调制 练习1", type: "PRACTICE", status: "SUBMITTED", questionCount: 6, totalScore: 12, deadline: null, deadlineText: "不限截止", urgent: false, timeLimitMin: null, allowRepeat: true, remaining: 2, score: 10, completedAt: "今天 14:20", attemptCount: 1, elapsedSec: 184 },
    { id: 105, subject: "面点技艺", name: "面点2.1 期中模拟考（已截止历史可查）", type: "EXAM", status: "EXPIRED_SUBMITTED", questionCount: 6, totalScore: 12, deadline: "2026-11-10T23:59:00+08:00", deadlineText: "已截止", urgent: false, timeLimitMin: 45, allowRepeat: false, remaining: null, score: 10, completedAt: "11月10日 20:15", attemptCount: 1, elapsedSec: 642 },
    { id: 106, subject: "烹饪科目组", name: "新营养7.2 加工制作 练习1", type: "PRACTICE", status: "SUBMITTED", questionCount: 6, totalScore: 12, deadline: null, deadlineText: "不限截止", urgent: false, timeLimitMin: null, allowRepeat: true, remaining: null, score: 10, completedAt: "昨天 19:05", attemptCount: 2, elapsedSec: 165 },
    { id: 107, subject: "烹饪科目组", name: "7.2 从业人员卫生 随堂测", type: "EXAM", status: "EXPIRED_MISSED", questionCount: 6, totalScore: 12, deadline: "2026-11-08T17:00:00+08:00", deadlineText: "已截止 · 未交卷", urgent: false, timeLimitMin: 20, allowRepeat: false, remaining: null, score: null, completedAt: null, attemptCount: 0 },
    { id: 108, subject: "中式烹调", name: "中式烹调3.2 火候控制 练习1", type: "PRACTICE", status: "NOT_STARTED", questionCount: 6, totalScore: 12, deadline: "2026-11-28T23:59:00+08:00", deadlineText: "9 天后截止", urgent: false, timeLimitMin: null, allowRepeat: true, remaining: 3, score: null, completedAt: null, attemptCount: 0 },
    { id: 109, subject: "中式烹调", name: "中式烹调3.1 刀工基础 练习1", type: "PRACTICE", status: "SUBMITTED", questionCount: 6, totalScore: 12, deadline: null, deadlineText: "不限截止", urgent: false, timeLimitMin: null, allowRepeat: true, remaining: null, score: 10, completedAt: "11月14日 16:40", attemptCount: 1, elapsedSec: 192 },
    { id: 110, subject: "营养配餐", name: "烹饪营养4.1 营养配餐 练习1", type: "PRACTICE", status: "NOT_STARTED", questionCount: 6, totalScore: 12, deadline: null, deadlineText: "不限截止", urgent: false, timeLimitMin: null, allowRepeat: true, remaining: null, score: null, completedAt: null, attemptCount: 0 },
    { id: 111, subject: "未归类", name: "2026秋学期安全开学第一课测评", type: "EXAM", status: "SUBMITTED", questionCount: 6, totalScore: 12, deadline: "2026-10-01T23:59:00+08:00", deadlineText: "已截止", urgent: false, timeLimitMin: 15, allowRepeat: false, remaining: null, score: 12, completedAt: "9月28日 10:12", attemptCount: 1, elapsedSec: 210 },
    // 批量补充各科真实多任务模拟数据（演示“几十上百场任务防平铺”）
    ...Array.from({ length: 10 }, (_, idx) => ({
      id: 201 + idx,
      subject: "面点技艺",
      name: `面点2.${(idx % 4) + 1} ${["原料基础", "面团调制", "成形工艺", "熟制技法"][idx % 4]} 练习${idx + 2}`,
      type: idx % 5 === 4 ? "EXAM" : "PRACTICE",
      status: idx < 2 ? "NOT_STARTED" : "SUBMITTED",
      questionCount: 6,
      totalScore: 12,
      deadline: idx < 2 ? "2026-11-30T23:59:00+08:00" : null,
      deadlineText: idx < 2 ? `${10 + idx} 天后截止` : "不限截止",
      urgent: false,
      timeLimitMin: idx % 5 === 4 ? 25 : null,
      allowRepeat: idx % 5 !== 4,
      remaining: idx % 5 !== 4 ? (idx < 2 ? 3 : 2) : null,
      score: idx < 2 ? null : 8 + (idx % 3) * 2,
      completedAt: idx < 2 ? null : `11月${12 - idx}日 15:20`,
      attemptCount: idx < 2 ? 0 : 1 + (idx % 2),
      elapsedSec: 145 + idx * 17,
    })),
    ...Array.from({ length: 9 }, (_, idx) => ({
      id: 301 + idx,
      subject: "烹饪科目组",
      name: `${["新营养7.2 加工制作", "7.2 从业人员卫生", "食品安全5.1 留样管理"][idx % 3]} 练习${idx + 2}`,
      type: idx % 4 === 3 ? "EXAM" : "PRACTICE",
      status: idx < 2 ? (idx === 0 ? "IN_PROGRESS" : "NOT_STARTED") : "SUBMITTED",
      questionCount: 6,
      totalScore: 12,
      deadline: idx < 2 ? "2026-12-02T23:59:00+08:00" : null,
      deadlineText: idx < 2 ? `${12 + idx} 天后截止` : "不限截止",
      urgent: false,
      timeLimitMin: idx % 4 === 3 ? 20 : null,
      allowRepeat: idx % 4 !== 3,
      remaining: idx % 4 !== 3 ? 3 : null,
      score: idx < 2 ? null : 10 + (idx % 2) * 2,
      completedAt: idx < 2 ? null : `11月${11 - idx}日 19:10`,
      attemptCount: idx < 2 ? 0 : 1,
      elapsedSec: 170 + idx * 14,
      draftAnswers: idx === 0 ? { 1: ["C"] } : undefined,
    })),
    ...Array.from({ length: 4 }, (_, idx) => ({
      id: 401 + idx,
      subject: "中式烹调",
      name: `中式烹调3.${(idx % 3) + 1} ${["刀工基础", "火候控制", "调味工艺"][idx % 3]} 练习${idx + 2}`,
      type: "PRACTICE",
      status: idx === 0 ? "NOT_STARTED" : "SUBMITTED",
      questionCount: 6,
      totalScore: 12,
      deadline: null,
      deadlineText: "不限截止",
      urgent: false,
      timeLimitMin: null,
      allowRepeat: true,
      remaining: 3,
      score: idx === 0 ? null : 10,
      completedAt: idx === 0 ? null : `11月${9 - idx}日 16:05`,
      attemptCount: idx === 0 ? 0 : 1,
      elapsedSec: 185,
    })),
    ...Array.from({ length: 3 }, (_, idx) => ({
      id: 501 + idx,
      subject: "营养配餐",
      name: `烹饪营养4.${idx + 1} 餐单计算与成本 练习${idx + 2}`,
      type: idx === 2 ? "EXAM" : "PRACTICE",
      status: idx === 0 ? "NOT_STARTED" : "SUBMITTED",
      questionCount: 6,
      totalScore: 12,
      deadline: null,
      deadlineText: "不限截止",
      urgent: false,
      timeLimitMin: idx === 2 ? 20 : null,
      allowRepeat: idx !== 2,
      remaining: idx !== 2 ? 2 : null,
      score: idx === 0 ? null : 12,
      completedAt: idx === 0 ? null : `11月${7 - idx}日 11:30`,
      attemptCount: idx === 0 ? 0 : 1,
      elapsedSec: 160,
    })),
    { id: 601, subject: "未归类", name: "校园食品安全科普随堂测", type: "PRACTICE", status: "SUBMITTED", questionCount: 6, totalScore: 12, deadline: null, deadlineText: "不限截止", urgent: false, timeLimitMin: null, allowRepeat: true, remaining: null, score: 12, completedAt: "10月18日 09:30", attemptCount: 1, elapsedSec: 130 },
    { id: 602, subject: "未归类", name: "期中职业素养自查问卷测", type: "PRACTICE", status: "NOT_STARTED", questionCount: 6, totalScore: 12, deadline: "2026-12-05T23:59:00+08:00", deadlineText: "15 天后截止", urgent: false, timeLimitMin: null, allowRepeat: true, remaining: null, score: null, completedAt: null, attemptCount: 0 },
  ];

  function getStudentExamQuestions(exam) {
    const tpl = SUBJECT_TEMPLATES[exam.subject] || SUBJECT_TEMPLATES.烹饪科目组;
    const count = Math.min(exam.questionCount || 6, 8);
    const perScore = Math.max(1, Math.round((exam.totalScore || count * 2) / count));
    return Array.from({ length: count }, (_, idx) => {
      const base = tpl[idx % tpl.length];
      const variant = Math.floor(idx / tpl.length) + 1;
      return {
        id: idx + 1,
        order: idx + 1,
        type: base.type,
        stem: variant > 1 ? `${base.stem}（巩固变式 ${variant}）` : base.stem,
        options: base.options ? base.options.map((o) => ({ ...o })) : null,
        answer: JSON.parse(JSON.stringify(base.answer)),
        analysis: base.analysis,
        score: perScore,
      };
    });
  }

  const studentSelfPracticeMeta = {
    烹饪科目组: { totalQuestions: 140, mastered: 82, attempted: 98, openBanks: [{ id: 1, name: "新营养7.2 加工制作练习1", count: 48 }, { id: 12, name: "7.2 从业人员卫生 练习1", count: 52 }, { id: 1018, name: "食品安全5.1 留样管理（周航）", count: 40 }] },
    面点技艺: { totalQuestions: 210, mastered: 126, attempted: 154, openBanks: [{ id: 23, name: "面点2.1 原料基础 练习1", count: 55 }, { id: 47, name: "面点2.2 面团调制 练习1", count: 68 }, { id: 1001, name: "面点2.5 创意点心（王敏）", count: 46 }] },
    中式烹调: { totalQuestions: 110, mastered: 44, attempted: 61, openBanks: [{ id: 144, name: "中式烹调3.1 刀工基础 练习1", count: 52 }, { id: 162, name: "中式烹调3.2 火候控制 练习1", count: 58 }] },
    营养配餐: { totalQuestions: 72, mastered: 18, attempted: 26, openBanks: [{ id: 182, name: "烹饪营养4.1 营养配餐 练习1", count: 72 }] },
    未归类: { totalQuestions: 0, mastered: 0, attempted: 0, openBanks: [] },
  };

  const studentWrongGroups = [
    {
      examId: 105,
      examName: "面点2.1 期中模拟考",
      subject: "面点技艺",
      items: [
        { id: 9001, type: "SINGLE_CHOICE", stem: "层酥面团中，干油酥与水油面的标准软硬度控制原则是？", options: [{ key: "A", text: "干油酥硬于水油面" }, { key: "B", text: "两者软硬度基本一致" }, { key: "C", text: "水油面越软越好" }, { key: "D", text: "干油酥越稀越好" }], answer: ["B"], myChosen: ["A"], analysis: "两者软硬度一致才能在开酥擀叠时均匀延展不破酥、不混酥。", mastered: false, redoCount: 1 },
        { id: 9002, type: "FILL_BLANK", stem: "广式叉烧包蒸制时应采用____火____水下锅，使包顶自然开花。", options: null, answer: [["旺", "大"], ["沸", "开"]], myChosen: ["中", "温"], analysis: "旺火沸水足汽蒸制有助于面筋快速定型并产生裂口开花。", mastered: false, redoCount: 0 },
        { id: 9003, type: "TRUE_FALSE", stem: "提褶包子成形时要求收口严密、褶纹均匀，一般不少于 18 个褶。", options: null, answer: ["T"], myChosen: ["F"], analysis: "传统大包子要求 18 褶以上且不露馅、不下底。", mastered: true, redoCount: 2 },
      ],
    },
    {
      examId: 106,
      examName: "新营养7.2 加工制作 练习1",
      subject: "烹饪科目组",
      items: [
        { id: 9004, type: "MULTIPLE_CHOICE", stem: "食品留样专用标签应完整记录哪些核心信息？", options: [{ key: "A", text: "品名与餐次" }, { key: "B", text: "留样时间与日期" }, { key: "C", text: "留样人姓名" }, { key: "D", text: "采购单价" }], answer: ["A", "B", "C"], myChosen: ["A", "B"], analysis: "留样标签需记录品名、餐次、留样时间、留样人及数量（每份不少于 125g）。", mastered: false, redoCount: 0 },
        { id: 9005, type: "SINGLE_CHOICE", stem: "批量烹饪肉类中心温度至少应达到多少度并保持 15 秒以上？", options: [{ key: "A", text: "55℃" }, { key: "B", text: "63℃" }, { key: "C", text: "70℃" }, { key: "D", text: "85℃" }], answer: ["C"], myChosen: ["B"], analysis: "食品充分烧熟煮透时中心温度一般应达到 70℃ 以上。", mastered: true, redoCount: 1 },
      ],
    },
    {
      examId: 109,
      examName: "中式烹调3.1 刀工基础 练习1",
      subject: "中式烹调",
      items: [
        { id: 9006, type: "SINGLE_CHOICE", stem: "红烧肉收汁阶段最容易出现的工艺失误是？", options: [{ key: "A", text: "小火慢炖导致肉质柴" }, { key: "B", text: "旺火收汁未不停晃锅导致糊底" }, { key: "C", text: "先放冰糖炒糖色" }, { key: "D", text: "加入适量料酒去腥" }], answer: ["B"], myChosen: ["A"], analysis: "浓汁含糖分高，旺火收浓时必须持续晃勺翻动防糊锅。", mastered: false, redoCount: 0 },
        { id: 9007, type: "MULTIPLE_CHOICE", stem: "旺火速成菜肴（如爆炒腰花）的关键工艺要点包括？", options: [{ key: "A", text: "原料提前上浆滑油" }, { key: "B", text: "提前兑好碗芡" }, { key: "C", text: "热锅凉油大翻勺" }, { key: "D", text: "加盖焖煮 10 分钟" }], answer: ["A", "B", "C"], myChosen: ["A", "C"], analysis: "旺火快炒讲究事先备齐兑汁、旺火速成，忌久焖。", mastered: false, redoCount: 0 },
      ],
    },
    {
      examId: 501,
      examName: "烹饪营养4.1 餐单计算与成本 练习2",
      subject: "营养配餐",
      items: [
        { id: 9008, type: "FILL_BLANK", stem: "净料率的计算公式为：净料重量 ÷ ____ × 100%。", options: null, answer: [["毛料重量", "毛料重", "毛重"]], myChosen: ["净料重量"], analysis: "净料率 = 净料重量 / 毛料重量 × 100%。", mastered: false, redoCount: 0 },
      ],
    },
  ];

  window.DEMO = {
    banks,
    sharedBanks,
    subjects,
    subjectColors,
    filterBanks,
    sortBanks,
    formatDate,
    pageItems,
    pageNumbers,
    escapeHtml,
    icon,
    normalize,
    generateBankQuestions,
    SUBJECT_TEMPLATES,
    papers,
    sharedPapers,
    teacherClasses,
    generateClassRoster,
    departments,
    adminSubjects,
    adminTeachers,
    adminStudents,
    studentProfile,
    studentExams,
    getStudentExamQuestions,
    studentSelfPracticeMeta,
    studentWrongGroups,
  };
})();
