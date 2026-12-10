// Exemplo opcional de backend para sincronizar um JSON privado no GitHub.
// Nunca coloque GITHUB_TOKEN no HTML, no Git ou em variáveis expostas ao navegador.
// Execute este arquivo em um servidor seguro (Node 18+), com:
//   GITHUB_TOKEN=... GITHUB_OWNER=... GITHUB_REPO=... node backend/github-sync.example.js
import http from 'node:http';

const PORT = process.env.PORT || 8787;
const token = process.env.GITHUB_TOKEN;
const owner = process.env.GITHUB_OWNER;
const repo = process.env.GITHUB_REPO;
const path = process.env.GITHUB_PATH || 'data/pressao.json';

if (!token || !owner || !repo) console.warn('Integração GitHub desativada: configure GITHUB_TOKEN, GITHUB_OWNER e GITHUB_REPO.');

async function github(method, endpoint, body) {
  const response = await fetch(`https://api.github.com${endpoint}`, { method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'diario-de-pressao' }, body: body ? JSON.stringify(body) : undefined });
  const text = await response.text();
  if (!response.ok) throw new Error(`GitHub ${response.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN || 'http://localhost:8787');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (req.url !== '/api/records') { res.writeHead(404); return res.end(JSON.stringify({ error: 'not_found' })); }
  if (!token || !owner || !repo) { res.writeHead(503); return res.end(JSON.stringify({ error: 'github_not_configured' })); }
  try {
    if (req.method === 'GET') {
      const file = await github('GET', `/repos/${owner}/${repo}/contents/${path}`);
      const records = JSON.parse(Buffer.from(file.content, 'base64').toString('utf8'));
      return res.end(JSON.stringify({ records }));
    }
    if (req.method === 'PUT') {
      let body=''; for await (const chunk of req) body += chunk;
      const { records } = JSON.parse(body);
      if (!Array.isArray(records)) throw new Error('records must be an array');
      const current = await github('GET', `/repos/${owner}/${repo}/contents/${path}`).catch(() => null);
      await github('PUT', `/repos/${owner}/${repo}/contents/${path}`, { message: 'Atualiza diário de pressão', content: Buffer.from(JSON.stringify(records, null, 2)).toString('base64'), ...(current?.sha ? { sha: current.sha } : {}) });
      return res.end(JSON.stringify({ ok: true }));
    }
    res.writeHead(405); return res.end(JSON.stringify({ error: 'method_not_allowed' }));
  } catch (error) { res.writeHead(500); return res.end(JSON.stringify({ error: 'sync_failed', message: error.message })); }
});
server.listen(PORT, () => console.log(`Backend opcional em http://localhost:${PORT}`));
