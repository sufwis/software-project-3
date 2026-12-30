# AD临床前期SCD人群筛查量表系统 · 数据库设计资料包

仅含设计、规则、接口和虚构样例，不含真实患者数据。

| 文件 | 说明 |
|------|------|
| [数据库总览](01-数据库总览.md) | 技术选型、核心设计及实现边界 |
| [数据字典](docs/02_数据字典.md) | 全部7张表字段及约束 |
| [接口清单](docs/03_接口清单.md) | REST API 接口规范 |
| [建库脚本](sql/schema.sql) | MySQL DDL，可直接执行 |
| [演示数据](sql/seed_demo.sql) | 新编虚构数据，仅供演示 |
| [量表字段定义](scales/mocab-1.0.json) | MoCA-B 1.0 规则，23字段 |
| [量表字段总表](scales/field-dictionary.csv) | 由原始规则转换的字段表 |

## 快速开始

```bash
# 1. 在 MySQL Workbench 中执行 sql/schema.sql 建表
# 2. 执行 sql/seed_demo.sql 插入演示数据
# 3. 启动后端服务（见 ad-scale-backend/PROGRESS.md）
```

## 技术栈

- 数据库：MySQL 8.0
- ORM：Spring Data JDBC
- 标识符：UUID (VARCHAR 36)
- 时间格式：ISO 8601 / DATETIME
- 逻辑删除：deleted INT DEFAULT 0

## 核心设计原则

1. **配置驱动**：量表结构通过 `form_schema.config_json` 描述，新增量表无需改代码
2. **UUID 标识**：受试者、评估记录、答卷、计分结果均使用 UUID，支持幂等和跨院合并
3. **JSON 存储**：答卷答案 (`response.responses`)、条目分明细 (`score.item_scores`) 使用 JSON 列
4. **医院隔离**：所有业务表携带 `hospital_id`，数据按医院隔离
5. **版本追溯**：`scoring_version` 字段记录算分规则版本，历史分数可追溯
