/* ============================================================
   工具箱 · 全局共享脚本（main.js）
   ============================================================ */

/* ---------- Toast 提示 ---------- */
let _toastTimer = null;
function toast(msg, type) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.className = 'show';
  if (type) el.classList.add(type);
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { el.className = ''; el.classList.remove('error', 'success'); }, 2600);
}

/* ---------- 字节格式化 ---------- */
function formatBytes(bytes) {
  if (bytes == null || isNaN(bytes)) return '-';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 / 1024).toFixed(2) + ' MB';
}

/* ---------- 文件系统访问 API 支持检测 ---------- */
function hasFileSystemAccess() {
  return typeof window.showDirectoryPicker === 'function';
}

/* ---------- 基础 JSON/文本写文件（UTF-8）---------- */
async function readTextFile(file) {
  const buf = await file.arrayBuffer();
  // 优先用 UTF-8，带 BOM 时自动去除
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  return text;
}
