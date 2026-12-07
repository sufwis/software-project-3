// 端到端演示（算法侧参考实现）：
// 建档 -> 录入（SCD / MMSE / CDR 三卷）-> 计分 -> 存入 SQLite -> 查询回读
// 演示直接用 Node 24 的 node:sqlite；真实应用由 uni-app 前端调用 integration/index.js，写入同一套表。
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createScoring, toScoreRow, newId } from "../integration/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const ddl = readFileSync(join(here, "..", "integration", "sql", "scores.sql"), "utf8");
const db = new DatabaseSync(":memory:");
db.exec(ddl);

const scoring = createScoring();
const now = "2026-12-07T10:00:00+08:00";
const subjectUuid = newId();

db.prepare("INSERT INTO subjects (subject_uuid, site, code, name_abbr, gender, birth, edu_years, edu_level, created_at, updated_at, deleted) VALUES (?,?,?,?,?,?,?,?,?,?,0)")
  .run(subjectUuid, "01", "S001", "Z.M.", "女", "1955-03", 9, "中学", now, now);
console.log("[1] 建档：S001 / 女 / 9 年（中学）  uuid=" + subjectUuid.slice(0, 8) + "…");

function makeResponse(formId, values) {
  const schema = scoring.getSchema(formId);
  return {
    response_uuid: newId(),
    subject_uuid: subjectUuid,
    form_id: formId,
    form_version: schema.version,
    respondent_type: schema.respondent_type,
    status: "completed",
    client_uuid: newId(),
    answers: schema.items.map(function (item) {
      const has = Object.prototype.hasOwnProperty.call(values, item.item_id);
      return { item_id: item.item_id, value: has ? values[item.item_id] : null, state: has ? "answered" : (item.scored === false ? "skipped" : "unanswered") };
    }),
    updated_at: now
  };
}

function saveResponse(resp) {
  db.prepare("INSERT INTO responses (response_uuid, subject_uuid, form_id, form_version, respondent_type, status, answers_json, client_uuid, case_key, created_at, updated_at, deleted) VALUES (?,?,?,?,?,?,?,?,?,?,?,0)")
    .run(resp.response_uuid, resp.subject_uuid, resp.form_id, resp.form_version, resp.respondent_type, resp.status, JSON.stringify(resp.answers), resp.client_uuid, resp.case_key || null, now, now);
}

function saveScore(score) {
  const row = toScoreRow(score, subjectUuid);
  db.prepare("INSERT INTO scores (score_uuid, case_key, subject_uuid, form_id, form_version, scoring_version, inputs_json, metrics_json, grade_json, detail_json, na_count, skipped_count, evaluable_count, computed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(row.score_uuid, row.case_key, row.subject_uuid, row.form_id, row.form_version, row.scoring_version, row.inputs_json, row.metrics_json, row.grade_json, row.detail_json, row.na_count, row.skipped_count, row.evaluable_count, row.computed_at);
}

function primary(score) {
  const m = score.metrics.filter(function (x) { return x.primary; })[0] || score.metrics[0];
  return m ? m.label + " = " + m.value : "无指标";
}

// ---------- SCD-Q9 ----------
const scdValues = { q1: "是", q2: "是", q3: "是", q4: "偶尔", q5: "偶尔", q6: "是", q7: "从未", q8: "是", q9: "否" };
const scdResp = makeResponse("scd_q9", scdValues);
const t0 = Date.now();
const scdCheck = scoring.checkResponse("scd_q9", scdResp);
const scdScore = scoring.score("scd_q9", scdResp, { edu_years: 9 });
saveResponse(scdResp);
saveScore(scdScore);
console.log("[2] SCD-Q9 提交：校验 " + (scdCheck.ok ? "通过" : "未通过") + "，" + primary(scdScore) + "（0-9，手册无切点，不输出分级），计分 " + (Date.now() - t0) + " ms");

// ---------- MMSE ----------
const mmseSchema = scoring.getSchema("mmse");
const mmseValues = {};
mmseSchema.items.forEach(function (item, i) { mmseValues[item.item_id] = i < 23 ? "正确" : "错误"; });
const mmseResp = makeResponse("mmse", mmseValues);
const t1 = Date.now();
const mmseScore = scoring.score("mmse", mmseResp, { edu_years: 9 });
saveResponse(mmseResp);
saveScore(mmseScore);
console.log("[3] MMSE 提交：" + primary(mmseScore));
console.log("    " + mmseScore.grade.text + "，计分 " + (Date.now() - t1) + " ms");

// ---------- CDR 三卷 ----------
const caseKey = subjectUuid + ":cdr_rating:" + now.slice(0, 10);
const infResp = makeResponse("cdr_informant", { b1_1: "是", b4_1: "否", b4_4: "否", b5_4: "部分丧失", b6_1: "1 有时系错扣子等" });
const patResp = makeResponse("cdr_patient", { a1_1: "是", a2_1: "正确", a2_4: "正确", a3_1: "0 蔬菜" });
const rateResp = makeResponse("cdr_rating", { mem: "1 轻度", ori: "1 轻度", jud: "1 轻度", soc: "0 健康", hom: "1 轻度", self: "1 轻度" });
[infResp, patResp, rateResp].forEach(function (r) { r.case_key = caseKey; saveResponse(r); });
const t2 = Date.now();
const cdrScore = scoring.scoreCase("cdr_rating", [infResp, patResp, rateResp], { edu_years: 9 });
saveScore(cdrScore);
console.log("[4] CDR 三卷（知情者 " + scoring.getSchema("cdr_informant").items.length + " 条 / 患者 " + scoring.getSchema("cdr_patient").items.length + " 条 / 评分卷 6 域）");
console.log("    " + cdrScore.metrics.map(function (m) { return m.label + "=" + m.value; }).join("，") + "；" + cdrScore.grade.text + "；inputs=" + cdrScore.inputs.length + " 份，计分 " + (Date.now() - t2) + " ms");

// ---------- 回读 ----------
console.log("[5] 数据库回读（主指标）：");
const rows = db.prepare(
  "SELECT s.form_id, json_extract(m.value,'$.label') AS label, json_extract(m.value,'$.value') AS value, " +
  "json_extract(s.grade_json,'$.text') AS grade, s.na_count, s.evaluable_count " +
  "FROM scores s, json_each(s.metrics_json) m " +
  "WHERE s.subject_uuid = ? AND json_extract(m.value,'$.primary') = 1 ORDER BY s.computed_at, s.form_id"
).all(subjectUuid);
rows.forEach(function (r) {
  console.log("    " + r.form_id.padEnd(14) + " " + (r.label || "").padEnd(18) + " = " + String(r.value).padEnd(4) +
    " | " + (r.grade || "（无分级）"));
});

const counts = db.prepare("SELECT (SELECT COUNT(*) FROM responses) AS responses, (SELECT COUNT(*) FROM scores) AS scores, (SELECT COUNT(*) FROM subjects) AS subjects").get();
console.log("[6] 汇总：subjects=" + counts.subjects + " responses=" + counts.responses + " scores=" + counts.scores + "（流水线 SCD → MMSE → CDR 全部跑通）");
