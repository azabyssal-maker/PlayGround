const preferred = 'http://127.0.0.1:3000/';
const saved = localStorage.getItem('mori-extension-url');
const frame = document.getElementById('moriFrame');

async function isAvailable(url) {
  try {
    const response = await fetch(url, { method: 'HEAD', mode: 'no-cors' });
    return true;
  } catch {
    return false;
  }
}

async function connect() {
  let url = saved || preferred;
  if (!await isAvailable(url)) {
    const entered = window.prompt('Mori 服务未在本机运行，请输入完整网址，例如 http://localhost:3000/');
    if (entered) {
      url = entered.trim().replace(/\/*$/, '') + '/';
      localStorage.setItem('mori-extension-url', url);
    }
  }
  frame.src = url;
}

connect();
