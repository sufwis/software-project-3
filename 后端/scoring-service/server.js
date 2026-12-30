/**
 * 计分服务 HTTP 包装器
 * 将算法模块的计分引擎暴露为 REST API，供 Java 后端调用
 * 
 * 启动: node server.js
 * 端口: 3001
 */

const http = require('http');
const { createScoring, toScoreRow } = require('../integration/index.js');

const PORT = 3001;
const scoring = createScoring();

// 验证所有量表配置
console.log('Validating schemas...');
const validationResults = scoring.validateAll();
validationResults.forEach(r => {
    if (r.errors && r.errors.length > 0) {
        console.error(`Schema ${r.form_id} has errors:`, r.errors);
    } else {
        console.log(`✓ Schema ${r.form_id} is valid`);
    }
});

// 列出可用量表
console.log('\nAvailable forms:');
scoring.listForms().forEach(f => {
    console.log(`  - ${f.form_id}: ${f.name} (${f.items} items)`);
});

// HTTP 服务器
const server = http.createServer((req, res) => {
    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    const url = new URL(req.url, `http://localhost:${PORT}`);
    const path = url.pathname;

    // GET /api/forms - 列出所有量表
    if (req.method === 'GET' && path === '/api/forms') {
        const forms = scoring.listForms();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(forms));
        return;
    }

    // GET /api/forms/:formId - 获取量表配置
    if (req.method === 'GET' && path.startsWith('/api/forms/')) {
        const formId = path.split('/')[3];
        try {
            const schema = scoring.getSchema(formId);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(schema));
        } catch (e) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: e.message }));
        }
        return;
    }

    // POST /api/score - 计分
    if (req.method === 'POST' && path === '/api/score') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            try {
                const { formId, response, subject } = JSON.parse(body);
                
                // 校验答卷
                const check = scoring.checkResponse(formId, response);
                if (!check.ok) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                        error: 'Validation failed',
                        missing: check.missing,
                        invalid_na: check.invalid_na
                    }));
                    return;
                }

                // 计分
                const score = scoring.score(formId, response, subject || {});
                const row = toScoreRow(score, subject?.uuid || null);

                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(row));
            } catch (e) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: e.message }));
            }
        });
        return;
    }

    // POST /api/score-case - CDR 多卷计分
    if (req.method === 'POST' && path === '/api/score-case') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            try {
                const { formId, responses, subject } = JSON.parse(body);
                
                // 计分
                const score = scoring.scoreCase(formId, responses, subject || {});
                const row = toScoreRow(score, subject?.uuid || null);

                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(row));
            } catch (e) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: e.message }));
            }
        });
        return;
    }

    // 404
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, () => {
    console.log(`\n🚀 Scoring service started on http://localhost:${PORT}`);
    console.log('Endpoints:');
    console.log('  GET  /api/forms          - List all forms');
    console.log('  GET  /api/forms/:id      - Get form schema');
    console.log('  POST /api/score          - Score a single response');
    console.log('  POST /api/score-case     - Score CDR multi-volume case');
});
