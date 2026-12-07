# 算法模块交付：量表计分引擎

老年痴呆症量表输入系统（第 5 组）算法分工的交付物：一期量表清单、六张表计分规则表、SCD/MMSE 计分说明、量表配置、计分引擎、接入层与端到端演示、设计说明书与单元测试。

## 1. 交付清单与文档要求对照

| 大纲/方案里的要求 | 本目录对应文件 | 状态 |
|---|---|---|
| 确定一期量表清单 | docs/01-一期量表清单.md | 完成 |
| 整理六张量表的计分规则表（反序、NA、教育分档） | docs/02-计分规则表.md | 完成 |
| 完成 SCD 与 MMSE 的计分说明和界值表 | docs/03-SCD与MMSE计分说明.md | 完成 |
| 六张表纸质分值规则抄成配置草稿 | schemas/*.json（8 份：六张表 + CDR 两卷） | 完成；CDR 访谈卷已补全（知情者 55 条 / 患者 29 条） |
| 实现计分引擎（从 MMSE 开始，CDR 最后） | src/*.js | 完成 |
| 单元测试 | test/*.test.js（18 组用例全部通过） | 完成 |
| 系统设计文档 · M3 章节（设计期 12/06 定版） | docs/06-M3计分引擎设计说明书.md | 完成（待组长并入统稿） |
| 配置格式 v0.3 定稿输入（数据约定升版） | docs/07-配置格式v0.3变更提案.md | 完成（待组长拍板） |
| 开发一期：引擎接入应用、SCD+MMSE 端到端（12/28 硬节点） | integration/（接入层 + 建表 SQL）、tools/e2e-demo.js | 算法侧完成，待前后端联调 |

## 2. 目录结构

    algo/
      README.md                     本说明
      package.json                  脚本入口
      src/                          计分引擎
        index.js                    对外导出
        score.js                    条目 -> 规则 -> 指标 -> 分级
        validate.js                 配置校验（E3）
        plugins.js                  白名单插件（PSQI 睡眠效率、CDR 整体评分）
        education.js                教育年限 -> 教育程度 映射
        uuid.js                     跨环境 uuid（浏览器/uni-app/Node 通用）
      schemas/                      8 份量表配置
        scd_q9.json  mmse.json  moca_b.json  faq.json  psqi.json
        cdr.json（评分卷）  cdr_informant.json  cdr_patient.json（完整访谈卷）
      integration/                  接入层（给前端/后端用）
        index.js                    门面：createScoring / toScoreRow
        schemas.js                  配置内联产物（自动生成）
        sql/scores.sql              本地 SQLite 建表与查询示例
        README.md                   接入说明
      test/
        scoring.test.js             10 组：六表计分与边界
        cdr-forms.test.js           2 组：CDR 访谈卷完整性
        integration.test.js         6 组：门面、校验、落库映射、uuid
        helpers.js                  测试脚手架
      tools/
        validate-all.js             配置自检（E3）
        demo.js                     SCD/MMSE 快速演示
        e2e-demo.js                 端到端：建档 -> 录入 -> 计分 -> SQLite -> 回读
        build-schemas-js.js         生成 integration/schemas.js
      docs/
        01-一期量表清单.md
        02-计分规则表.md            （+ Word 传阅版）
        03-SCD与MMSE计分说明.md      （+ Word 传阅版）
        04-配置与接口说明.md
        05-测试与验收.md
        06-M3计分引擎设计说明书.md   （+ Word 传阅版）
        07-配置格式v0.3变更提案.md   （+ Word 传阅版）

## 3. 快速开始

要求 Node.js >= 18（无第三方依赖）。

    cd algo
    node tools/validate-all.js     # 校验全部配置（E3）
    node test/scoring.test.js      # 10 组：六表计分与边界
    node test/cdr-forms.test.js    # 2 组：CDR 访谈卷结构
    node test/integration.test.js  # 6 组：接入层与落库映射
    node tools/e2e-demo.js         # 端到端：SCD + MMSE + CDR 三卷，SQLite 存取回读
    node tools/build-schemas-js.js # 修改 schemas/*.json 后重新生成 integration/schemas.js

（受限沙箱里 node --test 目录模式会因创建子进程失败，直接运行单个测试文件即可。）

## 4. 设计要点

1. **纯函数计分**：score = f(答卷, 配置, 教育信息)；同一答卷 + 同一 scoring_version 结果稳定，可重算、可回归。
2. **声明式规则 + 白名单插件**：加总/平均/计数分档/分级都由配置表达；只有 PSQI 睡眠效率与 CDR 整体评分用具名插件，配置里只出现函数名。
3. **NA 与 skipped 分开**：不适用（na）不计分且不计入可评条目数；跳过的题（skipped）不计分但不污染 NA 统计；一期只有 FAQ 允许 NA。
4. **教育分层双通道**：MMSE 按教育年限，MoCA-B 按教育程度；缺失教育信息时输出"缺少教育信息，未给出参考分级"。
5. **跨环境**：引擎与接入层不依赖 Node 内置模块，uni-app / 浏览器 / Node 均可运行。
6. **只算分不诊断**：输出最远到"手册参考分级"，不做跨量表合成分、不做诊断结论。

## 5. 新增一张量表（二期接入方式）

1. 按 docs/02 的模板写一份规则表（条目、分值、分档边界、手册出处）；
2. 新增 schemas/xxx.json（条目 -> 规则 -> 指标 -> cutoff）；
3. 规则若无法声明（新的公式或整体评分），在 src/plugins.js 注册函数名并在配置里引用；
4. 在 test/ 增加用例（满分、零分、边界、NA），跑通后运行 node tools/build-schemas-js.js 更新内联配置；
5. 前端无需改代码（listForms 自动带出新量表）。

## 6. 版本

- v0.3.0（2026-12-02）：首个交付（六张表配置 + 引擎 + 测试 + 文档），对应 PR #3。
- v0.4.0（2026-12-07）：补设计期与开发一期产出——设计说明书、配置 v0.3 提案、接入层与建表 SQL、CDR 完整访谈卷、跨环境 uuid、端到端演示、新增测试。
