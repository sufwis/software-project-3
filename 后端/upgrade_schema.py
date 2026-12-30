import mysql.connector

conn = mysql.connector.connect(
    host='localhost',
    user='root',
    password='520520',
    database='dementia_scale_system'
)
cursor = conn.cursor()

# Check and add columns to score table
score_columns = [
    ('case_key', 'VARCHAR(36) COMMENT "病例级标识（CDR多卷合并用）"'),
    ('inputs_json', 'TEXT COMMENT "参与计分的答卷uuid数组"'),
    ('metrics_json', 'TEXT COMMENT "[{key,label,value,unit,primary}]"'),
    ('grade_json', 'TEXT COMMENT "{text,abnormal,node,band_label,caveat}"'),
    ('detail_json', 'TEXT COMMENT "逐条目+逐规则留痕"'),
    ('na_count', 'INT DEFAULT 0 COMMENT "NA条目数"'),
    ('skipped_count', 'INT DEFAULT 0 COMMENT "跳过条目数"'),
    ('evaluable_count', 'INT DEFAULT 0 COMMENT "可评条目数"'),
]

for col_name, col_def in score_columns:
    cursor.execute(f"SHOW COLUMNS FROM score LIKE '{col_name}'")
    if not cursor.fetchone():
        cursor.execute(f"ALTER TABLE score ADD COLUMN {col_name} {col_def}")
        print(f"Added column: score.{col_name}")
    else:
        print(f"Column already exists: score.{col_name}")

# Check and add case_key to response table
cursor.execute("SHOW COLUMNS FROM response LIKE 'case_key'")
if not cursor.fetchone():
    cursor.execute("ALTER TABLE response ADD COLUMN case_key VARCHAR(36) COMMENT '病例分组键（CDR三卷共用）'")
    print("Added column: response.case_key")
else:
    print("Column already exists: response.case_key")

# Create indexes (ignore if exists)
try:
    cursor.execute("CREATE INDEX idx_scores_case ON score(case_key)")
    print("Created index: idx_scores_case")
except Exception as e:
    print(f"Index idx_scores_case may already exist: {e}")

try:
    cursor.execute("CREATE INDEX idx_responses_case ON response(case_key)")
    print("Created index: idx_responses_case")
except Exception as e:
    print(f"Index idx_responses_case may already exist: {e}")

conn.commit()
print("\nSchema upgrade completed successfully!")

cursor.close()
conn.close()
