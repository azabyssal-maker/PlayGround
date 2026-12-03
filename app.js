const $ = (selector) => document.querySelector(selector);
const messages = $('#messages');
const form = $('#chatForm');
const input = $('#messageInput');
const toast = $('#toast');
let toastTimer;
let replyTone = '温柔';
let chatHistory = [];
let activeReplies = 0;
let aiServiceStatusMessage = '正在检查 AI 服务…';
let aiServiceStatus = null;
let aiProvider = localStorage.getItem('mori.aiProvider.v1') || 'ollama';
let approvedLocation = null;
const pendingProposals = new Map();

function setAvatarReplying(isReplying) {
  const character = $('#character');
  const status = $('#avatarStatus');
  if (!character || !status) return;
  character.classList.toggle('is-speaking', isReplying);
  status.textContent = isReplying ? 'Mori 正在回复…' : '3D 形象 · 动画待机';
  status.dataset.state = isReplying ? 'speaking' : 'ready';
}

const greetings = ['我在听呢～慢慢说，不着急。','嗯嗯，我懂你的意思。我们可以一起把这件事理一理。','听起来很值得认真聊聊。你愿意再多告诉我一点吗？','收到！我陪你一起想办法 ✨'];
const moods = [
  {emoji:'🌱',title:'元气满满',text:'想和你一起探索新鲜事'},
  {emoji:'☁️',title:'慵懒放空',text:'适合慢下来，喝杯喜欢的饮料'},
  {emoji:'✨',title:'灵感闪闪',text:'脑袋里好像有好多新点子'},
  {emoji:'🌷',title:'温柔平静',text:'今天也要对自己好一点呀'},
  {emoji:'🐣',title:'好奇宝宝',text:'想知道你今天发现了什么'}
];
const replyGroups = [
  {match:/周末|放松|出去|旅行|去哪/, replies:['周末就该留一点时间给自己呀 🌿\n\n我给你安排个轻松版：\n· 上午睡到自然醒，去喜欢的咖啡店吃早午餐\n· 下午找一条绿荫多的路线散散步，顺便拍几张喜欢的照片\n· 晚上挑一部轻松的电影，或者约朋友吃顿饭\n\n不用把行程排太满，留白也是计划的一部分。你更喜欢户外还是宅家？','听起来需要一点松弛感～可以试试「半日微旅行」：选个没去过的街区，找家小店坐坐，再沿着河边慢慢走。不用赶时间，跟着好奇心走就好。你想往自然里走走，还是去城市里逛逛？']},
  {match:/累|疲惫|压力|焦虑|难过|烦|不开心/, replies:['先给你一个云朵抱抱 ☁️🫂\n\n听起来你今天真的已经很努力了。现在不用急着解决所有事情，可以先喝口水、松松肩膀，给自己两分钟什么也不做。\n\n如果你愿意，可以跟我说说最让你累的是什么；不想说也没关系，我可以陪你安静一会儿。','辛苦啦，小满。那些感觉都是真的，也值得被好好对待。要不我们先把事情分成「现在必须做」和「可以晚点再说」两堆？或者你只想让我听你说，我也在。']},
  {match:/灵感|创意|写|想法|惊喜/, replies:['来，送你一个小小的灵感种子 🎁\n\n「如果今天的风有颜色，它会是什么颜色？它一路上悄悄带走了什么，又给谁留下了什么？」\n\n可以把它写成三句话的小故事，也可以只是想一想。你脑海里出现了什么画面？','今天的小惊喜：给未来的自己写一张便签，内容只有一句——「记得，________」。把第一个想到的词填进去就好。你会写什么呢？✨']},
  {match:/晚餐|吃什么|午餐|早餐|吃饭/, replies:['让我想想～如果想吃得舒服又不费劲：番茄鸡蛋面，加一把青菜，十几分钟就能搞定 🍅🍜\n\n想清淡一点的话可以做菌菇豆腐汤；想犒劳自己，就点一份最喜欢的。今天你想吃热乎的还是清爽的？','今天来点暖胃的吧：照烧鸡肉饭、蔬菜汤，或者一碗热腾腾的馄饨都不错～如果你告诉我冰箱里有什么，我还能帮你搭配一下！']},
  {match:/计划|安排|待办|任务|工作|学习/, replies:['当然可以，我们把事情变轻一点 ✍️\n\n先试试这个小方法：\n1. 写下今天最重要的一件事\n2. 再挑两件 15 分钟内能完成的小事\n3. 做完一件，就给自己一个小小的庆祝\n\n不用一次完成全部。你今天最想先搞定哪件事？','我们来做个不累的计划吧！先选一个最重要的目标，再把它拆成一个 10 分钟就能开始的小步骤。告诉我你要做什么，我陪你拆解～']},
  {match:/谢谢|感谢/, replies:['嘿嘿，不用客气～能帮上你我就很开心啦 ☺️','你这么说我也心里暖暖的。随时来找我，我一直都在～']},
  {match:/你好|嗨|早上好|晚上好|在吗/, replies:['嗨，小满！见到你真好～今天有什么新鲜事想和我分享吗？☀️','我在呀～今天过得怎么样？想聊聊天、找灵感，还是一起安排一下今天？']}
];

function showToast(text) {
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2300);
}
function escapeHTML(text) {
  return text.replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function timeNow() {
  return new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date());
}
function appendMessage(text, who, sources = [], proposals = []) {
  const row = document.createElement('div');
  row.className = `message-row ${who === 'user' ? 'user-row' : 'assistant-row'}`;
  const safe = escapeHTML(text).replace(/\n/g,'<br>');
  const sourceLinks = sources.length ? `<div class="message-sources"><span>参考来源</span>${sources.map((source) => `<a href="${escapeHTML(source.uri)}" target="_blank" rel="noopener noreferrer">${escapeHTML(source.title || new URL(source.uri).hostname)}</a>`).join('')}</div>` : '';
  const proposalCards = proposals.map((proposal) => {
    const id = crypto.randomUUID();
    pendingProposals.set(id, proposal);
    const isNote = proposal.type === 'note';
    return `<section class="agent-proposal"><strong>${isNote ? '✎ Mori 起草了一张便签' : '☑ Mori 起草了一项计划'}</strong>${isNote ? `<h4>${escapeHTML(proposal.title || '未命名便签')}</h4><p>${escapeHTML(proposal.body || '').replace(/\n/g, '<br>')}</p>` : `<p>${escapeHTML(proposal.text || '')}</p>`}<div><button class="primary-action" data-proposal-action="approve" data-proposal-id="${id}">确认保存到本机</button><button class="quiet-action" data-proposal-action="dismiss" data-proposal-id="${id}">先不保存</button></div></section>`;
  }).join('');
  row.innerHTML = `${who === 'assistant' ? '<span class="message-avatar">m</span>' : ''}<div class="message-content"><span class="message-author">${who === 'assistant' ? 'Mori' : '小满'} <time>${timeNow()}</time></span><div class="bubble">${safe}</div>${proposalCards}${sourceLinks}${who === 'assistant' ? '<div class="message-reactions"><button class="reaction" aria-label="喜欢">♡</button><button class="reaction" aria-label="复制">▢</button><button class="reaction speak-button" aria-label="朗读回复" title="朗读回复">🔊</button></div>' : ''}</div>${who === 'user' ? '<span class="message-avatar">林</span>' : ''}`;
  messages.appendChild(row);
  messages.scrollTop = messages.scrollHeight;
  return row;
}
let voiceSpeaking = false;
function updateAvatarActivity() { setAvatarReplying(activeReplies > 0 || voiceSpeaking); }
function setReplyState(isReplying) {
  activeReplies = Math.max(0, activeReplies + (isReplying ? 1 : -1));
  updateAvatarActivity();
}
async function requestMoriReply() {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tone: replyTone,
      provider: aiProvider,
      location: /天气|气温|温度|下雨|降雨|风速/.test(chatHistory.at(-1)?.text || '') ? approvedLocation : null,
      messages: chatHistory.slice(-20).map(({ role, text }) => ({ role, text })),
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `请求失败（${response.status}）`);
  if (!result.reply) throw new Error('AI 没有返回内容，请再试一次。');
  return result;
}
async function sendMessage(text) {
  const clean = text.trim();
  if (!clean && !selectedFiles.length) return;
  const attachmentNames = selectedFiles.map((file) => file.name);
  const visibleText = [clean, attachmentNames.length ? `📎 ${attachmentNames.join('、')}（仅发送文件名，暂不读取附件内容）` : ''].filter(Boolean).join('\n\n');
  appendMessage(visibleText,'user');
  chatHistory.push({role:'user',text:visibleText});
  selectedFiles = [];
  renderAttachments();
  input.value = '';
  input.style.height = '31px';
  const typing = document.createElement('div');
  typing.className = 'message-row assistant-row';
  typing.innerHTML = '<span class="message-avatar">m</span><div class="message-content"><span class="message-author">Mori <time>正在思考</time></span><div class="bubble typing-bubble"><i></i><i></i><i></i></div></div>';
  messages.appendChild(typing);
  messages.scrollTop = messages.scrollHeight;
  setReplyState(true);
  try {
    const result = await requestMoriReply();
    let reply = result.reply.trim();
    if (replyTone === '简洁') reply = reply.split('\n\n').slice(0,3).join('\n\n');
    if (replyTone === '活泼') reply += '\n\n走吧～我们一起把它变有趣！✌️';
    typing.remove();
    appendMessage(reply,'assistant', Array.isArray(result.sources) ? result.sources : [], Array.isArray(result.proposals) ? result.proposals : []);
    chatHistory.push({role:'assistant',text:reply});
    if (localStorage.getItem('mori.voice.v1') !== '0') speakText(reply);
  } catch (error) {
    typing.remove();
    appendMessage(`我这次没能完成请求：${error.message}\n\n可以在设置中切换 AI 服务，或查看服务状态与配置说明。`,'assistant');
    console.error('Mori chat request failed:', error);
  } finally {
    setReplyState(false);
  }
}
form.addEventListener('submit',(event) => { event.preventDefault(); sendMessage(input.value); });
input.addEventListener('keydown',(event) => {
  if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
});
input.addEventListener('input',() => { input.style.height = '31px'; input.style.height = `${Math.min(input.scrollHeight,96)}px`; });
document.querySelectorAll('.suggestion').forEach((button) => button.addEventListener('click',() => sendMessage(button.dataset.prompt)));
function speakText(text) {
  if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
    showToast('当前浏览器不支持语音朗读');
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-CN';
  utterance.rate = 0.96;
  const chineseVoice = window.speechSynthesis.getVoices().find((voice) => voice.lang.toLowerCase().startsWith('zh'));
  if (chineseVoice) utterance.voice = chineseVoice;
  utterance.onstart = () => { voiceSpeaking = true; updateAvatarActivity(); };
  utterance.onend = () => { voiceSpeaking = false; updateAvatarActivity(); };
  utterance.onerror = () => { voiceSpeaking = false; updateAvatarActivity(); };
  window.speechSynthesis.speak(utterance);
}
messages.addEventListener('click',(event) => {
  const button = event.target.closest('.reaction');
  if (!button) return;
  if (button.classList.contains('speak-button')) {
    const bubble = button.closest('.message-content').querySelector('.bubble');
    speakText(bubble.innerText);
    return;
  }
  if (button.getAttribute('aria-label') === '喜欢') {
    button.classList.toggle('liked');
    button.textContent = button.classList.contains('liked') ? '♥' : '♡';
  } else {
    const bubble = button.closest('.message-content').querySelector('.bubble');
    navigator.clipboard?.writeText(bubble.innerText).then(() => showToast('已复制 Mori 的回复')).catch(() => showToast('选中消息即可复制'));
  }
});

const moodRefresh = $('#moodRefresh');
moodRefresh.addEventListener('click',() => {
  const choices = moods.filter((mood) => mood.title !== $('#moodTitle').textContent);
  const mood = choices[Math.floor(Math.random()*choices.length)];
  $('#moodEmoji').textContent = mood.emoji;
  $('#moodTitle').textContent = mood.title;
  $('#moodText').textContent = mood.text;
  showToast(`Mori 今天是「${mood.title}」`);
});
function petMori() {
  const character = $('#character');
  if (!document.documentElement.classList.contains('reduce-motion')) {
    character.animate([{transform:'scale(1) rotate(0)'},{transform:'scale(1.05) rotate(-5deg)'},{transform:'scale(1) rotate(0)'}],{duration:480,easing:'ease-out'});
  }
  showToast('Mori 开心地蹭了蹭你的手 ✨');
}
$('#character').addEventListener('click',petMori);
$('#character').addEventListener('keydown',(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); petMori(); } });
$('#newChat').addEventListener('click',() => {
  messages.innerHTML = '<div class="chat-date"><span></span><time>新的开始</time><span></span></div><div class="message-row assistant-row"><span class="message-avatar">m</span><div class="message-content"><span class="message-author">Mori <time>'+timeNow()+'</time></span><div class="bubble">新的一页开始啦～你今天最想聊些什么？🌷</div><div class="message-reactions"><button class="reaction" aria-label="喜欢">♡</button><button class="reaction" aria-label="复制">▢</button></div></div></div>';
  chatHistory = [];
  selectedFiles = [];
  renderAttachments();
  document.querySelectorAll('.recent').forEach((item) => item.classList.remove('active'));
  setView('chat');
  showToast('已开启新的对话');
});
$('#toneBtn').addEventListener('click',() => {
  const tones = ['温柔','活泼','简洁'];
  replyTone = tones[(tones.indexOf(replyTone)+1)%tones.length];
  $('#toneBtn').innerHTML = `☼ <span>${replyTone}</span><span class="chevron">⌄</span>`;
  showToast(`回复风格已切换为「${replyTone}」`);
});
$('#voiceBtn').addEventListener('click',() => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { showToast('当前浏览器暂不支持语音输入'); return; }
  const recognition = new SpeechRecognition();
  recognition.lang = 'zh-CN';
  recognition.onstart = () => showToast('正在听，请开始说话…');
  recognition.onresult = (event) => { input.value += event.results[0][0].transcript; input.dispatchEvent(new Event('input')); input.focus(); };
  recognition.onerror = () => showToast('没有听清，再试一次吧');
  recognition.start();
});
const toolView = $('#toolView');
const workspace = $('#workspace');
const companionPanel = $('.companion-panel');
const chatPanel = $('.chat-panel');
const fileInput = $('#fileInput');
const attachmentList = $('#attachmentList');
const STORAGE = { notes: 'mori.notes.v1', tasks: 'mori.tasks.v1', motion: 'mori.reduceMotion.v1' };
let selectedFiles = [];
let attachmentObjectURLs = [];
let notes = readSaved(STORAGE.notes, []);
let tasks = readSaved(STORAGE.tasks, []);
let currentView = 'chat';

function readSaved(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : fallback;
  } catch { return fallback; }
}
function saveSaved(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function setView(view) {
  currentView = view;
  const isChat = view === 'chat';
  companionPanel.hidden = !isChat;
  chatPanel.hidden = !isChat;
  toolView.hidden = isChat;
  workspace.classList.toggle('show-tool-view', !isChat);
  document.querySelectorAll('.nav-item').forEach((nav) => nav.classList.toggle('active', nav.dataset.view === view));
  const labels = { chat: '和 Mori 聊聊', notes: '灵感便签', tasks: '今日计划' };
  $('.breadcrumb strong').textContent = labels[view];
  if (view === 'notes') renderNotes();
  if (view === 'tasks') renderTasks();
}
function renderNotes() {
  toolView.innerHTML = `<div class="tool-heading"><div><span class="tool-eyebrow">MORI WORKSPACE</span><h2>灵感便签</h2><p>把突然想到的点子先收好，内容只保存在这台设备的浏览器里。</p></div><button class="primary-action" data-action="new-note">＋ 写一张便签</button></div><form class="note-editor" id="noteForm"><label for="noteTitle">标题</label><input id="noteTitle" maxlength="80" placeholder="给这份灵感起个名字…" required><label for="noteBody">内容</label><textarea id="noteBody" rows="4" maxlength="2000" placeholder="记下你的想法、计划或想记住的事…" required></textarea><div class="editor-actions"><button type="button" class="quiet-action" data-action="cancel-note">取消</button><button type="submit" class="primary-action">保存便签</button></div></form><div class="note-grid">${notes.length ? notes.map((note) => `<article class="note-card"><div class="note-card-top"><span>✦ 灵感记录</span><button aria-label="删除便签" data-action="delete-note" data-id="${escapeHTML(note.id)}">×</button></div><h3>${escapeHTML(note.title)}</h3><p>${escapeHTML(note.body).replace(/\n/g,'<br>')}</p><time>${escapeHTML(note.date || '')}</time></article>`).join('') : '<div class="empty-state"><span>✎</span><strong>还没有便签</strong><p>把脑海里的小灵感写下来吧。</p></div>'}</div>`;
  $('#noteForm').hidden = true;
}
function renderTasks() {
  const openCount = tasks.filter((task) => !task.done).length;
  toolView.innerHTML = `<div class="tool-heading"><div><span class="tool-eyebrow">A LITTLE PLAN FOR TODAY</span><h2>今日计划 <span class="count-pill">${openCount} 项待完成</span></h2><p>不用一次做完所有事，先从最小的一步开始。</p></div></div><form class="task-form" id="taskForm"><input id="taskInput" maxlength="140" placeholder="添加一个小目标…" aria-label="新的计划" required><button class="primary-action" type="submit">添加计划</button></form><div class="task-list">${tasks.length ? tasks.map((task) => `<div class="task-item ${task.done ? 'is-done' : ''}"><label><input type="checkbox" data-action="toggle-task" data-id="${escapeHTML(task.id)}" ${task.done ? 'checked' : ''}><span class="task-check"></span><span>${escapeHTML(task.text)}</span></label><button aria-label="删除计划" data-action="delete-task" data-id="${escapeHTML(task.id)}">×</button></div>`).join('') : '<div class="empty-state"><span>☑</span><strong>今天还没有计划</strong><p>添加一件小事，给今天一个轻轻的开始。</p></div>'}</div><div class="task-footer"><span>✦ 计划保存在本机浏览器中</span><button class="quiet-action" data-action="clear-done">清除已完成</button></div>`;
}
function renderAttachments() {
  attachmentObjectURLs.forEach((url) => URL.revokeObjectURL(url));
  attachmentObjectURLs = [];
  attachmentList.hidden = selectedFiles.length === 0;
  attachmentList.innerHTML = selectedFiles.map((file, index) => {
    const imageURL = file.type.startsWith('image/') ? URL.createObjectURL(file) : '';
    if (imageURL) attachmentObjectURLs.push(imageURL);
    return `<div class="attachment-chip">${imageURL ? `<img src="${imageURL}" alt="">` : '<span class="file-icon">▤</span>'}<span title="${escapeHTML(file.name)}">${escapeHTML(file.name)}<small>${formatBytes(file.size)}</small></span><button type="button" data-remove-file="${index}" aria-label="移除 ${escapeHTML(file.name)}">×</button></div>`;
  }).join('') + (selectedFiles.length ? '<small class="attachment-disclaimer">附件暂存于本页；暂不上传或读取文件内容，发送时只会告知文件名。</small>' : '');
}
function formatBytes(bytes) { return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`; }
function createSettingsDialog() {
  if ($('#settingsDialog')) return $('#settingsDialog');
  const dialog = document.createElement('dialog');
  dialog.id = 'settingsDialog';
  dialog.className = 'settings-dialog';
  dialog.innerHTML = `<form method="dialog" class="dialog-card"><div class="dialog-heading"><div><span class="tool-eyebrow">YOUR MORI</span><h2>设置</h2></div><button class="dialog-close" aria-label="关闭">×</button></div><section class="setting-row"><div><strong>AI 服务</strong><small>本地 Ollama 免费且不需要 API 密钥；Gemini 需要你自己的服务端密钥</small></div><select id="settingsProvider"><option value="ollama">Ollama 本地 Agent</option><option value="gemini">Gemini 云端</option></select></section><section class="setting-row"><div><strong>回复风格</strong><small>选择 Mori 的表达语气</small></div><select id="settingsTone"><option>温柔</option><option>活泼</option><option>简洁</option></select></section><section class="setting-row"><div><strong>自动朗读回复</strong><small>使用浏览器内置中文语音，语音由你的设备生成</small></div><input id="autoVoice" type="checkbox"></section><section class="setting-row"><div><strong>减少动态效果</strong><small>适合偏好静态界面的用户</small></div><input id="reduceMotion" type="checkbox"></section><section class="setting-row setting-note"><div><strong>AI 与隐私 / 服务状态</strong><small id="aiServiceStatus">${escapeHTML(aiServiceStatusMessage)}</small></div></section><div class="dialog-actions"><button type="button" class="quiet-action" data-action="clear-local-data">清除便签和计划</button><button class="primary-action">完成</button></div></form>`;
  document.body.appendChild(dialog);
  dialog.addEventListener('change', (event) => {
    if (event.target.id === 'settingsProvider') {
      aiProvider = event.target.value;
      localStorage.setItem('mori.aiProvider.v1', aiProvider);
      showToast(aiProvider === 'ollama' ? '已切换到本地 Ollama Agent' : '已切换到 Gemini 云端服务');
      refreshAIServiceStatus();
    }
    if (event.target.id === 'settingsTone') { replyTone = event.target.value; $('#toneBtn').innerHTML = `☼ <span>${replyTone}</span><span class="chevron">⌄</span>`; }
    if (event.target.id === 'autoVoice') localStorage.setItem('mori.voice.v1', event.target.checked ? '1' : '0');
    if (event.target.id === 'reduceMotion') { localStorage.setItem(STORAGE.motion, event.target.checked ? '1' : '0'); document.documentElement.classList.toggle('reduce-motion', event.target.checked); }
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
    const clearButton = event.target.closest('[data-action="clear-local-data"]');
    if (clearButton && window.confirm('确定删除保存在本机的所有便签和计划吗？')) {
      notes = []; tasks = []; saveSaved(STORAGE.notes, notes); saveSaved(STORAGE.tasks, tasks);
      if (currentView === 'notes') renderNotes();
      if (currentView === 'tasks') renderTasks();
      showToast('已清除本机便签和计划');
    }
  });
  return dialog;
}

$('#attachBtn').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  const incoming = Array.from(fileInput.files || []);
  const total = [...selectedFiles, ...incoming].reduce((sum, file) => sum + file.size, 0);
  if (total > 15 * 1024 * 1024) { showToast('附件总大小请控制在 15 MB 以内'); fileInput.value = ''; return; }
  selectedFiles.push(...incoming);
  fileInput.value = '';
  renderAttachments();
  if (incoming.length) showToast(`已添加 ${incoming.length} 个附件，可随消息一起发送`);
});
attachmentList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove-file]');
  if (!button) return;
  selectedFiles.splice(Number(button.dataset.removeFile), 1);
  renderAttachments();
});
$('#upgradeBtn').addEventListener('click',() => showToast('Mori Plus 需要后续接入服务，目前仍是本地体验 ✨'));
$('#settingsBtn').addEventListener('click', () => {
  const dialog = createSettingsDialog();
  $('#settingsProvider').value = aiProvider;
  $('#settingsTone').value = replyTone;
  $('#autoVoice').checked = localStorage.getItem('mori.voice.v1') !== '0';
  $('#reduceMotion').checked = localStorage.getItem(STORAGE.motion) === '1';
  $('#aiServiceStatus').textContent = aiServiceStatusMessage;
  refreshAIServiceStatus();
  dialog.showModal();
});
$('#chatMenu').addEventListener('click', () => {
  const action = window.prompt('输入 1 导出本页对话，输入 2 开启新对话：');
  if (action === '1') {
    const transcript = Array.from(messages.querySelectorAll('.message-row')).map((row) => `${row.classList.contains('user-row') ? '小满' : 'Mori'}：${row.querySelector('.bubble')?.innerText || ''}`).join('\n\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([transcript], { type: 'text/plain;charset=utf-8' }));
    link.download = 'mori-chat.txt'; link.click(); URL.revokeObjectURL(link.href);
    showToast('对话文本已导出');
  } else if (action === '2') $('#newChat').click();
});
document.querySelectorAll('.nav-item').forEach((item) => item.addEventListener('click', () => setView(item.dataset.view)));
messages.addEventListener('click', (event) => {
  const actionButton = event.target.closest('[data-proposal-action]');
  if (!actionButton) return;
  const proposal = pendingProposals.get(actionButton.dataset.proposalId);
  if (!proposal) return;
  const card = actionButton.closest('.agent-proposal');
  if (actionButton.dataset.proposalAction === 'approve') {
    if (proposal.type === 'note') {
      notes.unshift({ id: crypto.randomUUID(), title: proposal.title || '未命名便签', body: proposal.body || '', date: new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(new Date()) });
      saveSaved(STORAGE.notes, notes);
      showToast('便签已由你确认并保存到本机');
    } else if (proposal.type === 'task') {
      tasks.unshift({ id: crypto.randomUUID(), text: proposal.text || '', done: false });
      saveSaved(STORAGE.tasks, tasks);
      showToast('计划已由你确认并保存到本机');
    }
  } else {
    showToast('已忽略这份草稿，未保存任何内容');
  }
  pendingProposals.delete(actionButton.dataset.proposalId);
  card?.replaceChildren(Object.assign(document.createElement('strong'), { textContent: actionButton.dataset.proposalAction === 'approve' ? '✓ 已按你的确认保存到本机' : '已取消，不会保存这份草稿' }));
});

document.querySelectorAll('.recent').forEach((item) => item.addEventListener('click',() => {
  document.querySelectorAll('.recent').forEach((recent) => recent.classList.remove('active'));
  item.classList.add('active');
  setView('chat');
  showToast(`「${item.textContent.trim()}」是示例对话；当前聊天内容仅在本页有效`);
}));
toolView.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === 'new-note') { $('#noteForm').hidden = false; $('#noteTitle').focus(); }
  if (action === 'cancel-note') { $('#noteForm').reset(); $('#noteForm').hidden = true; }
  if (action === 'delete-note') { notes = notes.filter((note) => note.id !== id); saveSaved(STORAGE.notes, notes); renderNotes(); }
  if (action === 'delete-task') { tasks = tasks.filter((task) => task.id !== id); saveSaved(STORAGE.tasks, tasks); renderTasks(); }
  if (action === 'clear-done') { tasks = tasks.filter((task) => !task.done); saveSaved(STORAGE.tasks, tasks); renderTasks(); }
});
toolView.addEventListener('submit', (event) => {
  if (event.target.id === 'noteForm') {
    event.preventDefault();
    notes.unshift({ id: crypto.randomUUID(), title: $('#noteTitle').value.trim(), body: $('#noteBody').value.trim(), date: new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(new Date()) });
    saveSaved(STORAGE.notes, notes); renderNotes(); showToast('灵感已保存到本机');
  }
  if (event.target.id === 'taskForm') {
    event.preventDefault();
    tasks.unshift({ id: crypto.randomUUID(), text: $('#taskInput').value.trim(), done: false });
    saveSaved(STORAGE.tasks, tasks); renderTasks(); $('#taskInput').focus();
  }
});
toolView.addEventListener('change', (event) => {
  const checkbox = event.target.closest('[data-action="toggle-task"]');
  if (!checkbox) return;
  const task = tasks.find((item) => item.id === checkbox.dataset.id);
  if (task) task.done = checkbox.checked;
  saveSaved(STORAGE.tasks, tasks); renderTasks();
});
if (localStorage.getItem(STORAGE.motion) === '1') document.documentElement.classList.add('reduce-motion');
$('#todayLabel').textContent = new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric'}).format(new Date());

async function fetchApprovedWeather() {
  if (!approvedLocation) throw new Error('尚未获得位置授权');
  const response = await fetch('/api/weather', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ location: approvedLocation }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || '天气暂时无法获取');
  return result.current;
}

async function requestWeatherLocation(refreshOnly = false) {
  if (!navigator.geolocation) {
    showToast('当前浏览器不支持位置授权');
    return;
  }
  const weatherButton = $('#weatherButton');
  weatherButton.disabled = true;
  $('#weatherText').textContent = '正在获取位置…';
  $('#weatherHint').textContent = '仅在授权后定位';
  navigator.geolocation.getCurrentPosition(async (position) => {
    approvedLocation = {
      latitude: Number(position.coords.latitude.toFixed(4)),
      longitude: Number(position.coords.longitude.toFixed(4)),
    };
    try {
      const current = await fetchApprovedWeather();
      const code = current?.weather_code;
      const icon = code == null ? '🌤️' : (code <= 1 ? '☀️' : code <= 3 ? '☁️' : code <= 67 ? '🌧️' : code <= 77 ? '🌨️' : '⛈️');
      $('#weatherIcon').textContent = icon;
      $('#weatherText').textContent = `${Math.round(current.temperature_2m)}°C`;
      $('#weatherHint').textContent = refreshOnly ? '已刷新当地天气' : '已授权 · 点击刷新';
      weatherButton.title = '刷新授权位置的当地天气';
      showToast('已显示当前位置天气；坐标仅用于天气请求');
    } catch (error) {
      $('#weatherText').textContent = '天气获取失败';
      $('#weatherHint').textContent = '点击重试';
      showToast(error.message);
    } finally { weatherButton.disabled = false; }
  }, (error) => {
    approvedLocation = null;
    $('#weatherText').textContent = '开启当地天气';
    $('#weatherHint').textContent = error.code === 1 ? '已拒绝位置授权' : '定位失败，点击重试';
    weatherButton.disabled = false;
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
}

$('#weatherButton').addEventListener('click', () => requestWeatherLocation(Boolean(approvedLocation)));
function refreshAIServiceStatus() {
  return fetch('/api/status', { cache: 'no-store' }).then((response) => response.ok ? response.json() : null).then((status) => {
    if (!status) throw new Error('status unavailable');
    const providerStatus = aiProvider === 'ollama'
      ? (status.ollama?.available
          ? (status.ollama.installed ? `Ollama 已连接，本地模型 ${status.ollama.model} 可用。` : `Ollama 已连接，但模型 ${status.ollama.model} 尚未下载。请运行 ollama pull ${status.ollama.model}。`)
          : 'Ollama 未运行或不可连接。请安装并启动 Ollama。')
      : (status.gemini?.configured ? `Gemini 已配置（${status.gemini.model}）。` : 'Gemini 未配置。请在服务端设置 AI_API_KEY 或 GEMINI_API_KEY。');
    aiServiceStatusMessage = `${providerStatus} 聊天内容会发送到所选 AI 服务；便签、计划和已批准草稿只保存在本机。`;
    const label = $('#aiServiceStatus');
    if (label) label.textContent = aiServiceStatusMessage;
  }).catch(() => {
    aiServiceStatusMessage = 'AI 服务状态未知：请使用项目自带的服务端启动。便签和计划仍只保存在本机。';
    const label = $('#aiServiceStatus');
    if (label) label.textContent = aiServiceStatusMessage;
  });
}
refreshAIServiceStatus();
