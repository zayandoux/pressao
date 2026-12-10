import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const githubUrl = 'https://api.github.com/repos/zayandoux/pressao/contents/pressao.json';
const maxBytes = 700 * 1024;
const shaPattern = /^[0-9a-f]{40}$/i;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validateRecords(records, status) {
  if (!Array.isArray(records)) throw new HttpError(status, 'O pressao.json deve conter uma lista.');
  const ids = new Set();
  for (const record of records) {
    if (!record || typeof record.id !== 'string' || !record.id || ids.has(record.id) ||
        typeof record.date !== 'string' || !Number.isFinite(Date.parse(record.date)) ||
        !Number.isFinite(record.systolic) || record.systolic <= 0 ||
        !Number.isFinite(record.diastolic) || record.diastolic <= 0 ||
        (record.bpm != null && !Number.isFinite(record.bpm)) ||
        (record.notes != null && typeof record.notes !== 'string')) {
      throw new HttpError(status, 'O pressao.json contém uma medição inválida.');
    }
    ids.add(record.id);
  }
  return records;
}

function parseJson(text, status) {
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(status, 'O conteúdo recebido não é um JSON válido.');
  }
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new HttpError(413, 'O histórico excede o tamanho aceito pelo servidor.');
    chunks.push(chunk);
  }
  return parseJson(Buffer.concat(chunks).toString('utf8'), 400);
}

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

export function createDiaryServer({ token, port, html, requestGithub = fetch }) {
  const localOrigin = 'http://127.0.0.1:' + port;
  const allowedHosts = new Set(['127.0.0.1:' + port, 'localhost:' + port]);

  async function github(method, body) {
    if (!token) throw new HttpError(503, 'Configure GITHUB_TOKEN no servidor para abrir ou salvar o diário.');
    let result;
    try {
      result = await requestGithub(githubUrl, {
        method, redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'diario-de-pressao',
          ...(body && { 'Content-Type': 'application/json' })
        },
        ...(body && { body: JSON.stringify(body) })
      });
    } catch {
      throw new HttpError(502, 'Falha de conexão com o GitHub. Tente novamente.');
    }
    if (result.ok) return result;
    const messages = {
      401: 'A credencial configurada no servidor é inválida ou expirou.',
      403: 'O GitHub bloqueou a operação. Confira a permissão Contents e as regras da branch.',
      404: 'O pressao.json não foi encontrado. Confira o arquivo na raiz do repositório e o acesso do servidor.',
      409: 'O arquivo foi atualizado em outra sessão. Tente salvar novamente.',
      422: 'O GitHub rejeitou a alteração. Confira as regras da branch.'
    };
    throw new HttpError(result.status, messages[result.status] || 'O GitHub não concluiu a operação.');
  }

  return http.createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' https://zayandoux.github.io; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    try {
      if (!allowedHosts.has(request.headers.host)) throw new HttpError(403, 'Use o endereço local do diário.');
      const { pathname } = new URL(request.url, localOrigin);
      if (request.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return response.end(html);
      }
      if (pathname !== '/api/pressao') throw new HttpError(404, 'Página não encontrada.');
      const origin = 'http://' + request.headers.host;
      const fetchSite = request.headers['sec-fetch-site'];
      if ((fetchSite && fetchSite !== 'same-origin') || (request.headers.origin && request.headers.origin !== origin)) {
        throw new HttpError(403, 'Acesso restrito à página local do diário.');
      }
      if (request.method === 'GET') {
        const upstream = await github('GET');
        const file = await upstream.json();
        if (file.type !== 'file' || file.encoding !== 'base64' || !shaPattern.test(file.sha) || typeof file.content !== 'string') {
          throw new HttpError(502, 'O GitHub não retornou um pressao.json compatível.');
        }
        const decoded = Buffer.from(file.content, 'base64');
        if (decoded.length > maxBytes) throw new HttpError(413, 'O histórico excede o tamanho aceito pelo servidor.');
        return json(response, 200, { sha: file.sha, records: validateRecords(parseJson(decoded.toString('utf8'), 502), 502) });
      }
      if (request.method === 'PUT') {
        if (request.headers.origin !== origin || !/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) {
          throw new HttpError(403, 'Gravação restrita à página local do diário.');
        }
        const update = await readBody(request);
        if (typeof update?.sha !== 'string' || !shaPattern.test(update.sha)) {
          throw new HttpError(400, 'Versão do arquivo ausente ou inválida.');
        }
        const records = validateRecords(update.records, 400);
        const content = Buffer.from(JSON.stringify(records, null, 2) + '\n');
        if (content.length > maxBytes) throw new HttpError(413, 'O histórico excede o tamanho aceito pelo servidor.');
        await github('PUT', { message: 'Atualiza diário de pressão', content: content.toString('base64'), sha: update.sha });
        return json(response, 200, { saved: true });
      }
      response.setHeader('Allow', 'GET, PUT');
      throw new HttpError(405, 'Operação indisponível.');
    } catch (error) {
      const known = error instanceof HttpError;
      if (!response.writableEnded && !response.destroyed) {
        json(response, known ? error.status : 502, { error: known ? error.message : 'Falha ao acessar o pressao.json.' });
      }
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = 8787;
  const html = await readFile(new URL('./index.html', import.meta.url));
  const token = process.env.GITHUB_TOKEN?.trim();
  createDiaryServer({ token, port, html }).listen(port, '127.0.0.1', () => {
    console.log('Diário de Pressão disponível em http://127.0.0.1:8787');
  });
}
