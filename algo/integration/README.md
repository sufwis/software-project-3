# 计分服务接入说明（uni-app 前端 / 本地 SQLite）

把算法模块接到应用里只需要三步：拿配置、提交时计分、把结果存起来。本目录提供前端可直接 import 的门面、内联好的量表配置、以及本地库的建表语句。

## 1. 目录

| 路径 | 说明 |
|---|---|
| integration/index.js | 门面：createScoring()、toScoreRow()，并重新导出引擎 |
| integration/schemas.js | 8 份量表配置的内联产物（由 tools/build-schemas-js.js 生成，勿手改） |
| integration/sql/scores.sql | 本地 SQLite 建表语句（含 v0.3 增量的 scores 表与查询示例） |

## 2. 前端（uni-app）接入

**第 1 步：创建计分器（应用启动时一次）**

    import { createScoring } from '@/algo/integration/index.js'

    const scoring = createScoring()
    const forms = scoring.listForms()          // 量表清单，可直接用于"量表选择"页

**第 2 步：提交前校验**（对应需求 FR-11 漏项提示）

    const check = scoring.checkResponse('mmse', response)
    if (!check.ok) {
      // check.missing：未答的必填条目；check.invalid_na：不允许"不适用"的条目被标了 NA
      showMissingList(check.missing)
      return
    }

**第 3 步：计分并落库**

    const score = scoring.score('mmse', response, { edu_years: 9, edu_level: '中学' })
    // score.metrics   -> [{key:'total', label:'MMSE 总分', value:23, primary:true}]
    // score.grade     -> {text:'...参考节点 24（≤24 提示异常），当前 23 分，提示异常', abnormal:true, node:24}
    // score.detail    -> 逐条目与逐规则留痕，结果页"条目分明细"直接用

    const row = toScoreRow(score, subjectUuid)
    // 写入本地 SQLite 的 scores 表（字段见 integration/sql/scores.sql）

**CDR 三卷**：先分别保存知情者卷与患者卷（form_id = cdr_informant / cdr_patient），再保存医生评分卷（cdr_rating），然后：

    const score = scoring.scoreCase('cdr_rating', [informantResp, patientResp, ratingResp], subject)
    // score.inputs 会记录三份答卷的 uuid；score.metrics 含 global 与 sb 两个指标

**注意**：访谈卷（cdr_informant / cdr_patient）的 items 全部 scored=false，不会出分；跳转（goto）跳过的题应记为 state = "skipped"，**不要**记为 "na"，否则会污染"不适用"统计。

## 3. 本地存储（SQLite）

建表：执行 integration/sql/scores.sql（与后端五表方案兼容，仅 scores 表做了 v0.3 增量）。

插入计分结果（参数化示例）：

    INSERT INTO scores (
      score_uuid, case_key, subject_uuid, form_id, form_version, scoring_version,
      inputs_json, metrics_json, grade_json, detail_json,
      na_count, skipped_count, evaluable_count, computed_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)

查询某受试者主指标：

    SELECT s.form_id,
           json_extract(m.value, '$.label') AS label,
           json_extract(m.value, '$.value') AS value,
           s.grade_json, s.computed_at
    FROM scores s, json_each(s.metrics_json) m
    WHERE s.subject_uuid = ? AND json_extract(m.value, '$.primary') = 1
    ORDER BY s.computed_at DESC

## 4. 跨环境说明

- 引擎与门面不依赖任何 Node 内置模块（uuid 已改为全局 crypto + 降级实现），浏览器、uni-app、Node 均可运行；
- schemas.js 是内联产物，避免 uni-app 打包时 JSON 导入语法差异；修改 schemas/*.json 后运行：

      node tools/build-schemas-js.js

## 5. 与配置格式 v0.3 的关系

字段级说明见 docs/04-配置与接口说明.md，变更提案见 docs/07-配置格式v0.3变更提案.md。前端需要感知的只有三点：
1. 条目多了 text / scored / score_mode；
2. 结果多了 metrics 数组与 grade 对象（不再只有单一 total）；
3. 提交时每条答案必须带 state（answered / na / skipped / unanswered）。
