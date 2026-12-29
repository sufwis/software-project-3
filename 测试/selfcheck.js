// selfcheck.js —— 算法模块"能不能跑通"的一键自检（放在仓库外面，只读，不改任何源码）
//
// 用法：
//   node selfcheck.js                        自动找同级的"算法"目录并检查
//   node selfcheck.js "D:\某处\算法"          指定被检目录
//   node selfcheck.js --save                 同时存一份 自检结果-年月日-时分秒.txt（存在本文件夹）
//
// 退出码：0 = 全部通过；1 = 有项目失败（可直接给 CI 或批处理判断）
//
// 和仓库里 test/*.test.js 的区别：
//   1) 测试文件是"断言算分对不对"，本脚本是"断言这套东西能不能跑起来"，覆盖配置→引擎→接入层→落库整条链；
//   2) 每一步都给出判据（期望值）和实际值，失败时能看出是哪条不满足；
//   3) 第 6 项独立抽查的期望值按手册/黄金用例矩阵手写，不读配置反推，避免"自己证明自己"；
//   4) 被检目录通过参数或自动查找确定，脚本本身不落在仓库里，不参与提交。
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const wantSave = argv.indexOf("--save") >= 0;
const argDir = argv.filter(function (a) { return a.indexOf("--") !== 0; })[0] || "";

const lines = [];
function say(text) { lines.push(text); console.log(text); }
function two(n) { return String(n).padStart(2, "0"); }
function nowText(d) { return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds()); }
function nowFile(d) { return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + "-" + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds()); }

// ---------- 找被检目录 ----------
function isModuleRoot(p) {
  return existsSync(join(p, "package.json")) && existsSync(join(p, "schemas")) && existsSync(join(p, "src", "score.js"));
}
function resolveRoot() {
  // 显式指定了目录就只认它：指错了要报错，不能悄悄换成别的目录去检查
  if (argDir) {
    const p = resolve(process.cwd(), argDir);
    return isModuleRoot(p) ? p : "";
  }
  const tries = [];
  if (process.env.ALGO_DIR) tries.push(resolve(process.env.ALGO_DIR));
  tries.push(join(here, "..", "算法"));
  tries.push(join(here, ".."));
  tries.push(resolve(process.cwd()));
  for (let i = 0; i < tries.length; i++) if (isModuleRoot(tries[i])) return tries[i];
  return "";
}

const root = resolveRoot();

if (!root) {
  if (argDir) {
    console.log("你指定的目录不是算法模块目录（需要同时有 package.json、schemas 文件夹、src/score.js）：");
    console.log("  " + resolve(process.cwd(), argDir));
    console.log("请检查路径，或直接不带参数运行（会自动找同级的「算法」目录）。");
  } else {
    console.log("找不到算法模块目录。请在命令后面加上它的路径，例如：");
    console.log('  node selfcheck.js "C:\\Users\\80113\\Desktop\\算法"');
  }
  process.exit(1);
}

// 动态导入（脚本不在仓库里，路径按被检目录算）
const srcMod = await import(pathToFileURL(join(root, "src", "index.js")).href);
const integMod = await import(pathToFileURL(join(root, "integration", "index.js")).href);
const scoreResponse = srcMod.scoreResponse;
const SCHEMAS = integMod.SCHEMAS;
const createScoring = integMod.createScoring;

function pkg() { try { return JSON.parse(readFileSync(join(root, "package.json"), "utf8")); } catch (e) { return {}; } }
const meta = pkg();

// ---------- 通用工具 ----------
function runNode(args) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, args, {
    cwd: root,
    encoding: "utf8",
    timeout: 180000,
    maxBuffer: 8 * 1024 * 1024,
    env: Object.assign({}, process.env, { NO_COLOR: "1", FORCE_COLOR: "0" })
  });
  return {
    code: r.status,
    text: String(r.stdout || "") + String(r.stderr || ""),
    ms: Date.now() - t0,
    err: r.error ? String(r.error.message) : ""
  };
}

function loadJson(name) { return JSON.parse(readFileSync(join(root, "schemas", name + ".json"), "utf8")); }
function metric(result, key) {
  const hit = (result.metrics || []).filter(function (m) { return m.key === key; })[0];
  return hit ? hit.value : undefined;
}
function answerAll(schema, fn) {
  return {
    response_uuid: "selfcheck-" + schema.form_id,
    form_id: schema.form_id,
    answers: schema.items.map(function (item, i) {
      const a = fn(item, i) || {};
      return { item_id: item.item_id, value: a.value === undefined ? null : a.value, state: a.state || "answered" };
    })
  };
}
function sameValue(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function detail(ok, label, note) { return { ok: !!ok, label: label, note: note || "" }; }

const results = [];
function record(title, summary, details, ms, skipped) {
  const item = { title: title, summary: summary, details: details, ms: ms, skipped: !!skipped };
  results.push(item);
  return item;
}

// ---------- [1] 目录结构 ----------
function stepStructure() {
  const t0 = Date.now();
  const need = [
    "package.json", "README.md",
    "schemas/scd_q9.json", "schemas/mmse.json", "schemas/moca_b.json", "schemas/faq.json",
    "schemas/psqi.json", "schemas/cdr.json", "schemas/cdr_informant.json", "schemas/cdr_patient.json",
    "src/index.js", "src/score.js", "src/validate.js", "src/plugins.js", "src/education.js", "src/uuid.js",
    "test/scoring.test.js", "test/cdr-forms.test.js", "test/integration.test.js", "test/helpers.js",
    "integration/index.js", "integration/schemas.js", "integration/sql/scores.sql",
    "tools/validate-all.js", "tools/demo.js", "tools/e2e-demo.js", "tools/build-schemas-js.js"
  ];
  const missing = need.filter(function (p) { return !existsSync(join(root, p)); });
  const details = [
    detail(missing.length === 0, "必需文件 " + need.length + " 份齐全", missing.length ? "缺：" + missing.join("、") : "全部找到")
  ];
  const nodeMajor = Number(String(process.versions.node).split(".")[0]);
  details.push(detail(nodeMajor >= 18, "Node 版本满足 engines >=18", "当前 v" + process.versions.node));
  return record("目录结构", (need.length - missing.length) + "/" + need.length + " 文件齐全", details, Date.now() - t0);
}

// ---------- [2] 配置自检（E3） ----------
function stepValidate() {
  const t0 = Date.now();
  const r = runNode(["tools/validate-all.js"]);
  const okLines = (r.text.match(/^\[OK\]/gm) || []).length;
  const failLines = (r.text.match(/^\[FAIL\]/gm) || []).length;
  const details = [
    detail(r.code === 0, "退出码为 0", "实际 " + r.code + (r.err ? "（" + r.err + "）" : "")),
    detail(/全部配置通过校验/.test(r.text), "输出含「全部配置通过校验」", /全部配置通过校验/.test(r.text) ? "已在输出里出现" : "缺这句，说明配置有错，往上翻 [FAIL]"),
    detail(okLines === 8, "8 份配置全部 [OK]", "实际 [OK] " + okLines + " 行"),
    detail(failLines === 0, "没有 [FAIL]", "实际 [FAIL] " + failLines + " 行")
  ];
  return record("配置自检", okLines + "/8 份配置通过 E3 校验", details, Date.now() - t0);
}

// ---------- [3] 单元测试 ----------
function stepTests() {
  const t0 = Date.now();
  const files = ["test/scoring.test.js", "test/cdr-forms.test.js", "test/integration.test.js"];
  const r = runNode(["--test"].concat(files));
  // 两种报告器都要认：Node 22 及以下默认 TAP（"# pass 18"），Node 23+ 默认 spec（"ℹ pass 18"）
  const pick = function (key) {
    const tap = r.text.match(new RegExp("^# " + key + " (\\d+)$", "m"));
    if (tap) return { n: Number(tap[1]), fmt: "tap" };
    const spec = r.text.match(new RegExp("^[ \\t]*\\u2139\\s?" + key + " (\\d+)$", "m"));
    if (spec) return { n: Number(spec[1]), fmt: "spec" };
    return null;
  };
  const tests = pick("tests");
  const pass = pick("pass");
  const fail = pick("fail");
  const fmt = tests || pass || fail ? (tests || pass || fail).fmt : "";
  const okMarks = fmt === "spec"
    ? (r.text.match(/^[ \t]*\u2714 /gm) || []).length
    : (r.text.match(/^ok \d+ - /gm) || []).length;
  const badMarks = (r.text.match(/^not ok \d+ - /gm) || []).length
    + (r.text.match(/^[ \t]*\u2716 /gm) || []).length;
  const details = [
    detail(r.code === 0, "退出码为 0", "实际 " + r.code),
    detail(fmt !== "", "能读懂测试输出", fmt ? "识别为 " + (fmt === "tap" ? "TAP（# pass）" : "spec（ℹ pass）") + " 报告器" : "Node v" + process.versions.node + " 的输出里既没 # pass 也没 ℹ pass，脚本需要适配新格式"),
    detail(tests && tests.n === 18, "共 18 个用例被收集", tests ? "实际 " + tests.n : "没解析到"),
    detail(pass && pass.n === 18, "通过 18 个", pass ? "实际 " + pass.n : "没解析到"),
    detail(fail && fail.n === 0, "失败 0 个", fail ? "实际 " + fail.n : "没解析到"),
    detail(badMarks === 0, "输出里没有失败标记", "not ok / ✖ 共 " + badMarks + " 处"),
    detail(okMarks === 18, "18 条用例各自打了通过标记", "实际 " + okMarks + " 条")
  ];
  return record("单元测试", (pass ? pass.n : "?") + "/18 用例通过（3 个文件）", details, Date.now() - t0);
}

// ---------- [4] 演示脚本 ----------
function stepDemo() {
  const t0 = Date.now();
  const r = runNode(["tools/demo.js"]);
  const details = [
    detail(r.code === 0, "退出码为 0", "实际 " + r.code),
    detail(/SCD-Q9 总分 = 8/.test(r.text), "SCD-Q9 全「是」+3 题「经常/偶尔」算得 8", "期望打印「SCD-Q9 总分 = 8」"),
    detail(/MMSE 总分 = 23/.test(r.text), "MMSE 答对 23 条算得 23 分", "期望打印「MMSE 总分 = 23」"),
    detail(/参考节点 24/.test(r.text), "9 年教育落到「>6 年」档、节点 24", "期望出现「参考节点 24」"),
    detail(/提示异常/.test(r.text), "23 ≤ 24 判为提示异常", "节点值本身算异常")
  ];
  return record("演示脚本", "SCD=8、MMSE=23 并提示异常", details, Date.now() - t0);
}

// ---------- [5] 端到端（建档→录入→计分→SQLite→回读） ----------
function stepE2E() {
  const t0 = Date.now();
  const r = runNode(["tools/e2e-demo.js"]);
  // Node 20 及以下没有 node:sqlite，此时算"当前环境不支持"，不算模块缺陷
  if (/node:sqlite/.test(r.text) && /Cannot find module/.test(r.text)) {
    return record("端到端", "跳过（当前 Node 无 node:sqlite）", [
      detail(true, "缺少 node:sqlite，无法验证落库链路", "换 Node 22+ 再跑；不影响前五项结论")
    ], Date.now() - t0, true);
  }
  const m = r.text.match(/subjects=(\d+) responses=(\d+) scores=(\d+)/);
  const counts = m ? { s: Number(m[1]), r: Number(m[2]), sc: Number(m[3]) } : null;
  const readBack = (r.text.match(/^ {4}(scd_q9|mmse|cdr_rating) /gm) || []).length;
  const details = [
    detail(r.code === 0, "退出码为 0", "实际 " + r.code),
    detail(/\[5\] 数据库回读/.test(r.text), "跑到第 [5] 步「数据库回读」", "说明计分结果已写入并读回"),
    detail(!!counts, "能解析出汇总计数", counts ? "subjects=" + counts.s + " responses=" + counts.r + " scores=" + counts.sc : "没匹配到汇总行"),
    detail(counts && counts.s === 1, "建档 1 例", counts ? "实际 subjects=" + counts.s : "-"),
    detail(counts && counts.r === 5, "答卷 5 份（SCD 1 + MMSE 1 + CDR 3）", counts ? "实际 responses=" + counts.r : "-"),
    detail(counts && counts.sc === 3, "计分记录 3 条（CDR 三卷合成 1 条）", counts ? "实际 scores=" + counts.sc : "-"),
    detail(readBack === 3, "回读表里 3 个量表都有主指标", "实际 " + readBack + " 行（scd_q9 / mmse / cdr_rating）")
  ];
  return record("端到端", counts ? "subjects=1 responses=5 scores=3" : "计数解析失败", details, Date.now() - t0);
}

// ---------- [6] 独立抽查（期望值手写，不读配置反推） ----------
function stepSpotCheck() {
  const t0 = Date.now();
  const details = [];

  // 6.0 内联配置与源文件一致（改了 json 忘了 build:schemas 是最常见的坑）
  const jsonFiles = ["scd_q9", "mmse", "moca_b", "faq", "psqi", "cdr", "cdr_informant", "cdr_patient"];
  const drift = jsonFiles.filter(function (name) {
    const fromDisk = loadJson(name);
    const inline = SCHEMAS[fromDisk.form_id];
    return !inline || !sameValue(inline, fromDisk);
  });
  details.push(detail(drift.length === 0, "integration/schemas.js 与 schemas/*.json 一致", drift.length ? "不一致：" + drift.join("、") + "（需重跑 build:schemas）" : "8 份全部一致"));

  // 6.1 SCD-Q9：全「是」= 9、3 题「偶尔」= 1.5、无手册切点不输出分级
  const scd = loadJson("scd_q9");
  const scdAll = answerAll(scd, function (item) {
    return { value: ["q4", "q5", "q7"].indexOf(item.item_id) >= 0 ? "经常" : "是", state: "answered" };
  });
  const scdResult = scoreResponse(scdAll, scd, { edu_years: 9 });
  details.push(detail(metric(scdResult, "total") === 9, "SCD-Q9 全「是」= 9 分", "实际 " + metric(scdResult, "total")));
  details.push(detail(scdResult.grade === null, "SCD-Q9 无手册切点，不输出分级", "实际 grade=" + JSON.stringify(scdResult.grade)));
  const scdHalf = scoreResponse(answerAll(scd, function (item) {
    if (["q4", "q5", "q7"].indexOf(item.item_id) >= 0) return { value: "偶尔", state: "answered" };
    return { value: "否", state: "answered" };
  }), scd, {});
  details.push(detail(metric(scdHalf, "total") === 1.5, "SCD-Q9 3 题「偶尔」= 1.5 分（0.5 分制没丢精度）", "实际 " + metric(scdHalf, "total")));

  // 6.2 MMSE 教育节点：9 年 → 节点 24，25 分正常、23 分异常；缺教育信息不给分级
  const mmse = loadJson("mmse");
  const mmseN = function (n, subject) {
    return scoreResponse(answerAll(mmse, function (item, i) { return { value: i < n ? "正确" : "错误", state: "answered" }; }), mmse, subject);
  };
  details.push(detail(mmseN(25, { edu_years: 9 }).grade.abnormal === false, "MMSE 9 年教育 25 分 → 未提示异常", "实际 " + mmseN(25, { edu_years: 9 }).grade.abnormal));
  details.push(detail(mmseN(23, { edu_years: 9 }).grade.abnormal === true, "MMSE 9 年教育 23 分 → 提示异常", "实际 " + mmseN(23, { edu_years: 9 }).grade.abnormal));
  details.push(detail(/缺少教育年限/.test(String(mmseN(25, {}).grade && mmseN(25, {}).grade.text)), "MMSE 缺教育信息 → 只提示、不硬判", "实际：" + (mmseN(25, {}).grade || {}).text));

  // 6.3 FAQ：2 题 NA → 不及分、不进基数（8 条可评），并给出 NA 提醒
  const faq = loadJson("faq");
  const faqResult = scoreResponse(answerAll(faq, function (item, i) {
    return i < 2 ? { value: null, state: "na" } : { value: item.options[0].label, state: "answered" };
  }), faq, {});
  details.push(detail(metric(faqResult, "total") === 0, "FAQ 2 题 NA、其余 0 分 → 总分 0", "实际 " + metric(faqResult, "total")));
  details.push(detail(faqResult.na_count === 2 && faqResult.evaluable_count === 8, "NA 计数 2、可评条目 8（NA 不计入基数）", "实际 na=" + faqResult.na_count + " evaluable=" + faqResult.evaluable_count));
  details.push(detail(/NA/.test(String((faqResult.grade || {}).caveat)), "有 NA 时分级带「仅供参考」提醒", "实际 caveat=" + (faqResult.grade || {}).caveat));

  // 6.4 CDR：全 0 → 0/0；全 3 → 整体 3、CDR-SB 18
  const cdr = loadJson("cdr");
  const cdrAll = function (label) {
    return scoreResponse({
      response_uuid: "selfcheck-cdr-" + label,
      form_id: "cdr_rating",
      answers: cdr.items.map(function (item) { return { item_id: item.item_id, value: label, state: "answered" }; })
    }, cdr, { edu_years: 9 });
  };
  const cdr0 = cdrAll("0 健康");
  const cdr3 = cdrAll("3 重度");
  details.push(detail(metric(cdr0, "global") === 0 && metric(cdr0, "sb") === 0, "CDR 6 域全 0 → 整体 0、SB 0", "实际 " + metric(cdr0, "global") + " / " + metric(cdr0, "sb")));
  details.push(detail(metric(cdr3, "global") === 3 && metric(cdr3, "sb") === 18, "CDR 6 域全 3 → 整体 3、SB 18", "实际 " + metric(cdr3, "global") + " / " + metric(cdr3, "sb")));

  // 6.5 提交拦截：MMSE 少答一条要拦；给 MMSE 标 NA 要拦（MMSE 不允许 NA）
  const scoring = createScoring();
  const short = answerAll(mmse, function (item, i) {
    return i === 0 ? { value: null, state: "unanswered" } : { value: "正确", state: "answered" };
  });
  const shortCheck = scoring.checkResponse("mmse", short);
  details.push(detail(shortCheck.ok === false && shortCheck.missing.length === 1, "MMSE 漏答 1 条 → 提交被拦（missing=1）", "实际 ok=" + shortCheck.ok + " missing=" + shortCheck.missing.length));
  const naResp = {
    response_uuid: "selfcheck-na",
    form_id: "mmse",
    answers: [{ item_id: mmse.items[0].item_id, value: null, state: "na" }]
  };
  const naCheck = scoring.checkResponse("mmse", naResp);
  details.push(detail(naCheck.invalid_na.length === 1, "MMSE 标 NA → 非法 NA 被拦（MMSE 不允许不适用）", "实际 invalid_na=" + naCheck.invalid_na.length));

  const okCount = details.filter(function (d) { return d.ok; }).length;
  return record("独立抽查", okCount + "/" + details.length + " 条手写期望值命中", details, Date.now() - t0);
}

// ---------- 运行 ----------
const nodeMajor = Number(String(process.versions.node).split(".")[0]);
say("================================================================");
say(" 算法模块一键自检 · " + (meta.name || "ad-form-scoring") + " v" + (meta.version || "?"));
say(" 被检目录：" + root);
say(" 脚本位置：" + here);
say(" Node v" + process.versions.node + " · " + nowText(new Date()));
say("================================================================");

if (nodeMajor < 18) {
  say("");
  say(" [X] 当前 Node v" + process.versions.node + " 低于 package.json 要求的 18，先升级再跑。");
  process.exit(1);
}

const steps = [
  ["目录结构", stepStructure],
  ["配置自检", stepValidate],
  ["单元测试", stepTests],
  ["演示脚本", stepDemo],
  ["端到端", stepE2E],
  ["独立抽查", stepSpotCheck]
];

say("");
const tAll = Date.now();
steps.forEach(function (entry, idx) {
  const no = "[" + (idx + 1) + "/" + steps.length + "]";
  const t0 = Date.now();
  let r;
  // 本步自己抛错（配置被删、文件被改坏）也要如实记成"未通过"，不能把整个脚本带崩
  try {
    r = entry[1]();
  } catch (e) {
    r = {
      title: entry[0],
      summary: "执行异常，本步中断",
      ms: Date.now() - t0,
      skipped: false,
      details: [detail(false, "本步运行时抛错", String(e && e.message ? e.message : e).split("\n")[0])]
    };
    results.push(r);
  }
  const failed = r.details.filter(function (d) { return !d.ok; }).length;
  const flag = r.skipped ? " 跳过" : (failed === 0 ? " 通过" : " 未通过");
  say(no + " " + entry[0].padEnd(6, " ") + flag + "  " + r.summary + "  (" + r.ms + " ms)");
  r.details.forEach(function (d) {
    say("      " + (d.ok ? "✓" : "✗") + " " + d.label + (d.note ? "    → " + d.note : ""));
  });
});

const total = results.length;
const bad = results.filter(function (r) { return r.details.some(function (d) { return !d.ok; }); }).length;
const skipped = results.filter(function (r) { return r.skipped; }).length;

say("");
say("----------------------------------------------------------------");
if (bad === 0) {
  say(" 结论：" + total + " 项全部通过，算法模块可以跑通" + (skipped ? "（" + skipped + " 项因环境限制跳过）" : "") + "。总耗时 " + (Date.now() - tAll) + " ms");
} else {
  say(" 结论：" + bad + " 项未通过，见上面 ✗ 行。先修 ✗ 对应的那条判据，再重跑本脚本。");
  say(" 定位：✗ 后面是期望，→ 后面是实际值。");
}
say("================================================================");

if (wantSave) {
  const file = join(here, "自检结果-" + nowFile(new Date()) + ".txt");
  writeFileSync(file, lines.join("\n") + "\n", "utf8");
  console.log("");
  console.log(" 报告已保存：" + file);
}

process.exit(bad === 0 ? 0 : 1);
