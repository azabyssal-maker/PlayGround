import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.AI_API_KEY || process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function sendJson(response, status, value) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 64 * 1024) throw Object.assign(new Error('请求内容太大'), { status: 413 });
  }
  try { return JSON.parse(body); }
  catch { throw Object.assign(new Error('请求格式无效'), { status: 400 }); }
}

const OLLAMA_URL = (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen3:8b';

const AGENT_TOOLS = [
  { type: 'function', function: { name: 'create_note', description: 'Draft a note for the user. This only proposes a draft; it does not save it.', parameters: { type: 'object', required: ['title', 'body'], properties: { title: { type: 'string' }, body: { type: 'string' } } } } },
  { type: 'function', function: { name: 'create_task', description: 'Draft a task for the user. This only proposes a draft; it does not save it.', parameters: { type: 'object', required: ['text'], properties: { text: { type: 'string' } } } } },
  { type: 'function', function: { name: 'get_local_weather', description: 'Get current weather for the user-approved coordinates included in the request.', parameters: { type: 'object', properties: {} } } },
];

function validCoordinates(location) {
  return location && Number.isFinite(location.latitude) && Number.isFinite(location.longitude)
    && Math.abs(location.latitude) <= 90 && Math.abs(location.longitude) <= 180;
}

async function getWeather(location) {
  if (!validCoordinates(location)) throw new Error('位置坐标无效');
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({ latitude: location.latitude, longitude: location.longitude, current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m', timezone: 'auto' });
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('天气服务暂时不可用');
  return response.json();
}

async function checkOllama() {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(2500) });
    if (!response.ok) return { available: false, model: OLLAMA_MODEL };
    const data = await response.json();
    return { available: true, model: OLLAMA_MODEL, installed: (data.models || []).some((item) => item.name === OLLAMA_MODEL || item.name?.startsWith(`${OLLAMA_MODEL}:`)) };
  } catch { return { available: false, model: OLLAMA_MODEL, installed: false }; }
}

async function runAgentTool(name, args, location) {
  if (name === 'create_note') return { proposal: { type: 'note', title: String(args.title || '').slice(0, 80), body: String(args.body || '').slice(0, 2000) }, needs_user_approval: true };
  if (name === 'create_task') return { proposal: { type: 'task', text: String(args.text || '').slice(0, 140) }, needs_user_approval: true };
  if (name === 'get_local_weather') {
    if (!validCoordinates(location)) return { error: 'Location has not been shared. Ask the user to enable location first.' };
    const data = await getWeather(location);
    return { current: data.current, timezone: data.timezone };
  }
  return { error: 'Tool not allowed' };
}

async function ollamaChat(payload, response) {
  const messages = Array.isArray(payload.messages) ? payload.messages.slice(-20) : [];
  const history = messages.filter((message) => message && ['user', 'assistant'].includes(message.role) && typeof message.text === 'string')
    .map((message) => ({ role: message.role, content: message.text.slice(0, 6000) }));
  if (!history.length || history.at(-1).role !== 'user') return sendJson(response, 400, { error: '请先输入一条消息。' });
  const tones = { 温柔: '温柔、耐心，像亲近的朋友一样交流', 活泼: '轻松、活泼，适度使用表情符号', 简洁: '表达简洁清楚，避免冗长' };
  const location = validCoordinates(payload.location) ? { latitude: payload.location.latitude, longitude: payload.location.longitude } : null;
  const system = `你是 Mori，一个中文 AI Agent。自然回答、结合上下文、不要捏造。语气：${tones[payload.tone] || tones.温柔}。你可用工具查询已授权位置天气、起草便签和待办。涉及保存的操作只可提出草稿，绝不可声称已保存；用户必须在界面确认。工具只用于完成用户明确要求的任务。`;
  const conversation = [{ role: 'system', content: system }, ...history];
  const proposals = [];
  try {
    for (let turn = 0; turn < 4; turn++) {
      const upstream = await fetch(`${OLLAMA_URL}/api/chat`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(120000),
        body: JSON.stringify({ model: OLLAMA_MODEL, messages: conversation, tools: AGENT_TOOLS, stream: false, think: false }),
      });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        const detail = data.error || '';
        const message = /not found/i.test(detail) ? `本地模型 ${OLLAMA_MODEL} 尚未下载。请运行：ollama pull ${OLLAMA_MODEL}` : '无法连接 Ollama。请安装并启动 Ollama，然后下载配置的本地模型。';
        return sendJson(response, 503, { error: message });
      }
      const assistantMessage = data.message || {};
      const toolCalls = Array.isArray(assistantMessage.tool_calls) ? assistantMessage.tool_calls : [];
      conversation.push(assistantMessage);
      if (!toolCalls.length) return sendJson(response, 200, { reply: String(assistantMessage.content || '').trim(), proposals });
      for (const call of toolCalls.slice(0, 4)) {
        const name = call.function?.name;
        const args = call.function?.arguments && typeof call.function.arguments === 'object' ? call.function.arguments : {};
        const result = await runAgentTool(name, args, location).catch((error) => ({ error: error.message }));
        if (result.proposal) proposals.push(result.proposal);
        conversation.push({ role: 'tool', name, content: JSON.stringify(result) });
      }
    }
    return sendJson(response, 200, { reply: '我已完成可用工具步骤，但需要你再说明一下希望的结果。', proposals });
  } catch (error) {
    const isTimeout = error.name === 'TimeoutError' || error.name === 'AbortError';
    console.error('Ollama request failed:', error.message);
    return sendJson(response, 502, { error: isTimeout ? '本地模型响应超时，请稍后重试或使用更小的模型。' : `无法连接本地 Ollama（${OLLAMA_URL}）。请确认 Ollama 正在运行。` });
  }
}

async function chat(request, response) {
  let payload;
  try { payload = await readJson(request); }
  catch (error) { return sendJson(response, error.status || 400, { error: error.message }); }
  if (payload.provider === 'ollama') return ollamaChat(payload, response);
  if (!API_KEY) return sendJson(response, 503, { error: 'Gemini 未配置。请切换到本地 Ollama，或在服务端设置 AI_API_KEY。' });

  const messages = Array.isArray(payload.messages) ? payload.messages.slice(-20) : [];
  const contents = messages.filter((message) => message && ['user', 'assistant'].includes(message.role) && typeof message.text === 'string')
    .map((message) => ({ role: message.role === 'assistant' ? 'model' : 'user', parts: [{ text: message.text.slice(0, 6000) }] }));
  if (!contents.length || contents.at(-1).role !== 'user') return sendJson(response, 400, { error: '请先输入一条消息。' });
  const tones = { 温柔: '温柔、耐心，像亲近的朋友一样交流', 活泼: '轻松、活泼，适度使用表情符号', 简洁: '表达简洁清楚，避免冗长' };
  const tone = tones[payload.tone] || tones.温柔;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent?key=${encodeURIComponent(API_KEY)}`;
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 45000);
  try {
    const upstream = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: abort.signal,
      body: JSON.stringify({ systemInstruction: { parts: [{ text: `你是 Mori，一个友善、真诚的中文 AI 伙伴。自然回应、结合上下文，不要捏造；不确定时坦诚说明。当前回复风格：${tone}。新近事实、新闻或需要查证的信息请使用 Google 搜索并提示来源。` }] }, contents, tools: [{ google_search: {} }], generationConfig: { temperature: 0.8, maxOutputTokens: 1200 } }) });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error('Gemini API error:', upstream.status, data.error?.message || 'Unknown error');
      const message = upstream.status === 429 ? 'AI 免费额度暂时用完或请求太频繁，请稍后再试。' : upstream.status === 400 || upstream.status === 403 ? 'AI 服务配置或权限有误，请检查 API 密钥、模型权限和 Google 搜索功能。' : 'AI 服务暂时不可用，请稍后再试。';
      return sendJson(response, upstream.status === 429 ? 429 : 502, { error: message });
    }
    const candidate = data.candidates?.[0];
    const reply = candidate?.content?.parts?.map((part) => part.text || '').join('').trim();
    if (!reply) return sendJson(response, 502, { error: 'AI 暂时没有生成回复，请重试。' });
    const seen = new Set();
    const sources = (candidate.groundingMetadata?.groundingChunks || []).map((chunk) => chunk.web).filter((web) => web?.uri && /^https:\/\//i.test(web.uri) && !seen.has(web.uri) && seen.add(web.uri)).slice(0, 5).map((web) => ({ title: String(web.title || '').slice(0, 160), uri: web.uri }));
    return sendJson(response, 200, { reply, sources, proposals: [] });
  } catch (error) {
    console.error('AI request failed:', error.name === 'AbortError' ? 'timeout' : error.message);
    return sendJson(response, 502, { error: error.name === 'AbortError' ? 'AI 响应超时，请重试。' : '连接 AI 服务失败，请检查网络后重试。' });
  } finally { clearTimeout(timeout); }
}

async function serveStatic(request, response) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { response.writeHead(400).end('Bad request'); return; }
  if (pathname === '/') pathname = '/index.html';
  if (pathname.split('/').filter(Boolean).some((part) => part.startsWith('.'))) {
    response.writeHead(404).end('Not found');
    return;
  }
  const filePath = path.resolve(ROOT, `.${pathname}`);
  if (!filePath.startsWith(`${ROOT}${path.sep}`)) {
    response.writeHead(403).end('Forbidden');
    return;
  }
  const extension = path.extname(filePath).toLowerCase();
  if (!MIME_TYPES[extension]) {
    response.writeHead(404).end('Not found');
    return;
  }
  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error('Not a file');
    const content = await readFile(filePath);
    response.writeHead(200, {
      'content-type': MIME_TYPES[extension],
      'content-length': content.length,
      'x-content-type-options': 'nosniff',
      'cache-control': ['.html', '.js'].includes(extension) ? 'no-cache' : 'public, max-age=3600',
    });
    response.end(content);
  } catch {
    response.writeHead(404).end('Not found');
  }
}

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method === 'GET' && url.pathname === '/api/status') {
    const ollama = await checkOllama();
    return sendJson(response, 200, { gemini: { configured: Boolean(API_KEY), model: MODEL }, ollama });
  }
  if (request.method === 'POST' && url.pathname === '/api/weather') {
    let payload;
    try { payload = await readJson(request); }
    catch (error) { return sendJson(response, error.status || 400, { error: error.message }); }
    try {
      const weather = await getWeather(payload.location);
      return sendJson(response, 200, { current: weather.current, timezone: weather.timezone });
    } catch (error) { return sendJson(response, 400, { error: error.message }); }
  }
  if (request.method === 'POST' && url.pathname === '/api/chat') return chat(request, response);
  if (url.pathname.startsWith('/api/')) return sendJson(response, 404, { error: 'API 路径不存在。' });
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { allow: 'GET, HEAD' }).end('Method not allowed');
    return;
  }
  if (request.method === 'HEAD') {
    response.writeHead(200).end();
    return;
  }
  await serveStatic(request, response);
}).listen(PORT, '0.0.0.0', () => {
  console.log(`Mori is ready at http://localhost:${PORT}`);
  console.log(API_KEY ? `AI enabled (${MODEL}; Google Search grounding enabled)` : 'AI disabled: set AI_API_KEY to enable chat and search');
});
