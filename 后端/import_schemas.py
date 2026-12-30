import mysql.connector
import json
import os

conn = mysql.connector.connect(
    host='localhost',
    user='root',
    password='520520',
    database='dementia_scale_system'
)
cursor = conn.cursor()

# 算法交付的量表配置文件路径
schema_dir = r'C:\Users\左右\Desktop\软件工程\算法\schemas'
schema_files = [
    'scd_q9.json',
    'mmse.json',
    'moca_b.json',
    'faq.json',
    'psqi.json',
    'cdr.json',
    'cdr_informant.json',
    'cdr_patient.json'
]

for filename in schema_files:
    filepath = os.path.join(schema_dir, filename)
    if not os.path.exists(filepath):
        print(f"File not found: {filepath}")
        continue
    
    with open(filepath, 'r', encoding='utf-8') as f:
        schema = json.load(f)
    
    form_id = schema.get('form_id', filename.replace('.json', ''))
    name = schema.get('name', form_id)
    version = schema.get('version', 1)
    config_json = json.dumps(schema, ensure_ascii=False)
    
    # 提取 scoring 部分作为 scoring_rules
    scoring = schema.get('scoring', {})
    scoring_rules = json.dumps(scoring, ensure_ascii=False) if scoring else None
    scoring_version = str(scoring.get('version', version))
    
    # 检查是否已存在
    cursor.execute("SELECT id FROM form_schema WHERE scale_code = %s", (form_id,))
    existing = cursor.fetchone()
    
    if existing:
        # 更新
        cursor.execute("""
            UPDATE form_schema 
            SET scale_name = %s, config_json = %s, scoring_rules = %s, scoring_version = %s
            WHERE scale_code = %s
        """, (name, config_json, scoring_rules, scoring_version, form_id))
        print(f"Updated: {form_id} ({name})")
    else:
        # 插入
        cursor.execute("""
            INSERT INTO form_schema (scale_code, scale_name, config_json, scoring_rules, scoring_version, description)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (form_id, name, config_json, scoring_rules, scoring_version, f'从算法模块导入 v{version}'))
        print(f"Inserted: {form_id} ({name})")

conn.commit()

# 验证
cursor.execute("SELECT scale_code, scale_name, scoring_version FROM form_schema WHERE deleted = 0 ORDER BY id")
rows = cursor.fetchall()
print(f"\nTotal schemas in database: {len(rows)}")
for row in rows:
    print(f"  [{row[0]}] {row[1]} (v{row[2]})")

cursor.close()
conn.close()
print("\nImport completed successfully!")
