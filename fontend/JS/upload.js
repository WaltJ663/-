/* ============================================================
   工具箱 · 高速上注文件预处理（upload.js）
   将输入文件夹内所有 .txt 文件转为 .dat 输出到指定文件夹
   ============================================================ */

(function () {
  'use strict';

  const state = {
    inHandle: null,      // 输入目录句柄
    outHandle: null,     // 输出目录句柄
    files: [],           // 扫描到的 .txt 文件列表
    converting: false
  };

  /* 预览显示字符上限 */
  const PREVIEW_LIMIT = 5000;

  const $ = (id) => document.getElementById(id);

  /* ---------- 初始化 ---------- */
  function init() {
    if (!hasFileSystemAccess()) {
      $('unsupportedNotice').classList.remove('hidden');
      $('pickInBtn').disabled = true;
      $('pickFilesBtn').disabled = true;
      $('pickOutBtn').disabled = true;
      $('convertBtn').disabled = true;
      return;
    }
    $('pickInBtn').addEventListener('click', pickInput);
    $('pickFilesBtn').addEventListener('click', pickSingleFiles);
    $('pickOutBtn').addEventListener('click', pickOutput);
    $('convertBtn').addEventListener('click', convertAll);
    $('clearBtn').addEventListener('click', clearAll);
  }

  /* ---------- 选择输入文件夹 ---------- */
  async function pickInput() {
    try {
      const dir = await window.showDirectoryPicker({ mode: 'read', id: 'in' });
      state.inHandle = dir;
      state.files = [];
      await scanDir(dir, state.files);
      // 显示相对路径
      $('inBlock').classList.add('chosen');
      $('inPath').textContent = dir.name;
      $('inPath').classList.remove('empty');
      $('inStat').textContent = '已扫描 ' + state.files.length + ' 个 .txt 文件';
      markStep('step1');
      renderList();
      if (state.files.length === 0) {
        toast('输入文件夹内未找到 .txt 文件', 'error');
      } else {
        toast('扫描完成，找到 ' + state.files.length + ' 个 .txt 文件', 'success');
      }
    } catch (err) {
      // 用户取消或权限被拒，不做处理
      if (err && err.name === 'AbortError') return;
      toast('选择输入文件夹失败：' + (err && err.message ? err.message : err), 'error');
    }
  }

  /* ---------- 递归扫描目录，收集 .txt ---------- */
  async function scanDir(dirHandle, list) {
    for await (const entry of dirHandle.values()) {
      if (entry.kind === 'file') {
        const name = entry.name;
        if (/\.txt$/i.test(name)) {
          let file;
          try { file = await entry.getFile(); } catch (e) { continue; }
          list.push({ handle: entry, name, size: file.size, status: '', preview: null });
        }
      } else if (entry.kind === 'directory') {
        try { await scanDir(entry, list); } catch (e) { /* 忽略无权限子目录 */ }
      }
    }
  }

  /* ---------- 选择单个/多个 .txt 文件（追加到列表） ---------- */
  async function pickSingleFiles() {
    if (typeof window.showOpenFilePicker !== 'function') {
      toast('当前浏览器不支持选择文件', 'error');
      return;
    }
    try {
      const handles = await window.showOpenFilePicker({
        multiple: true,
        types: [{ description: '文本文件 (.txt)', accept: { 'text/plain': ['.txt'] } }]
      });
      if (!handles || handles.length === 0) return;

      let added = 0;
      for (const handle of handles) {
        let file;
        try { file = await handle.getFile(); } catch (e) { continue; }
        if (!/\.txt$/i.test(file.name)) continue;                    // 只收 .txt
        if (state.files.some(function (f) { return f.name === file.name; })) continue; // 去重
        state.files.push({ handle: handle, name: file.name, size: file.size, status: '', preview: null });
        added++;
      }

      if (added === 0) { toast('未添加新文件（可能已存在或非 .txt）', 'error'); return; }

      $('inBlock').classList.add('chosen');
      $('inPath').textContent = '已选择 ' + added + ' 个文件';
      $('inPath').classList.remove('empty');
      $('inStat').textContent = '当前共 ' + state.files.length + ' 个待处理文件';
      markStep('step1');
      renderList();
      toast('已添加 ' + added + ' 个文件', 'success');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      toast('选择文件失败：' + (err && err.message ? err.message : err), 'error');
    }
  }

  /* ---------- 选择输出文件夹 ---------- */
  async function pickOutput() {
    try {
      const dir = await window.showDirectoryPicker({ mode: 'readwrite', id: 'out' });
      state.outHandle = dir;
      $('outBlock').classList.add('chosen');
      $('outPath').textContent = dir.name;
      $('outPath').classList.remove('empty');
      $('outStat').textContent = '输出目录已就绪';
      markStep('step2');
      updateSummary();   // 输出文件夹选好后，刷新"开始转换"按钮是否可点
      toast('输出文件夹已选择', 'success');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      toast('选择输出文件夹失败：' + (err && err.message ? err.message : err), 'error');
    }
  }

  /* ---------- 渲染文件列表 ---------- */
  function renderList() {
    const tbody = $('fileBody');
    tbody.innerHTML = '';
    const table = $('fileTable');
    const empty = $('fileEmpty');

    if (state.files.length === 0) {
      table.style.display = 'none';
      empty.style.display = '';
      $('listHint').textContent = '暂无 .txt 文件，请选择文件夹或单个文件';
      $('convertBtn').disabled = true;
      updateSummary();
      return;
    }

    table.style.display = '';
    empty.style.display = 'none';
    $('listHint').textContent = '共 ' + state.files.length + ' 个文件';

    state.files.forEach(function (item, idx) {
      const tr = document.createElement('tr');
      tr.dataset.idx = idx;

      const tdName = document.createElement('td');
      tdName.textContent = item.name;

      const tdSize = document.createElement('td');
      tdSize.textContent = formatBytes(item.size);

      const tdStatus = document.createElement('td');
      const badge = document.createElement('span');
      if (item.status === 'done') { badge.className = 'badge ok'; badge.textContent = '已输出'; }
      else if (item.status === 'err') { badge.className = 'badge warn'; badge.textContent = '失败'; }
      else { badge.className = 'badge soon'; badge.textContent = '待处理'; }
      tdStatus.appendChild(badge);

      const tdAct = document.createElement('td');
      const btn = document.createElement('button');
      btn.className = 'link-btn';
      btn.textContent = '预览';
      btn.addEventListener('click', function () { previewFile(item); });
      tdAct.appendChild(btn);

      tr.append(tdName, tdSize, tdStatus, tdAct);
      tbody.appendChild(tr);
    });

    updateSummary();
  }

  /* ---------- 预览文件内容 ---------- */
  async function previewFile(item) {
    if (item.preview == null) {
      try {
        const file = await item.handle.getFile();
        item.preview = await readTextFile(file);
      } catch (e) {
        toast('读取文件失败：' + e.message, 'error');
        return;
      }
    }
    const box = $('previewBox');
    box.classList.add('show');
    markStep('step3');
    $('pvName').textContent = item.name;
    $('pvSize').textContent = '约 ' + formatBytes(item.size);
    const truncated = item.preview.length > PREVIEW_LIMIT;
    $('pvContent').innerHTML = escapeHtml(item.preview.slice(0, PREVIEW_LIMIT))
      + (truncated ? '<div class="trunc-note">…（文件较大，仅显示前 ' + PREVIEW_LIMIT + ' 字符）</div>' : '');
  }

  /* ---------- 转换并输出全部 .txt → .dat ---------- */
  async function convertAll() {
    if (state.converting) return;
    if (state.files.length === 0) { toast('请先选择文件或文件夹', 'error'); return; }
    if (!state.outHandle) { toast('请先选择输出文件夹', 'error'); return; }

    const ok = confirm('将把 ' + state.files.length + ' 个 .txt 文件转换为 .dat，并写入输出文件夹「' + state.outHandle.name + '」。是否继续？');
    if (!ok) return;

    state.converting = true;
    $('convertBtn').disabled = true;
    markStep('step4');
    const progress = $('progress');
    const progressBar = $('progressBar');
    const logBox = $('logBox');
    progress.classList.remove('hidden');
    logBox.classList.remove('hidden');
    logBox.textContent = '';
    $('resultSummary').classList.add('hidden');

    let done = 0, fail = 0;
    for (let i = 0; i < state.files.length; i++) {
      const item = state.files[i];
      const outName = item.name.replace(/\.txt$/i, '.dat');
      appendLog('处理：' + item.name + ' → ' + outName, 'info');
      try {
        const file = await item.handle.getFile();
        const text = await readTextFile(file);
        const outFileHandle = await state.outHandle.getFileHandle(outName, { create: true });
        const writable = await outFileHandle.createWritable();
        await writable.write(text);
        await writable.close();
        item.status = 'done';
        done++;
        appendLog('  完成：' + outName, 'ok');
      } catch (e) {
        item.status = 'err';
        fail++;
        appendLog('  失败：' + (e && e.message ? e.message : e), 'err');
      }
      progressBar.style.width = (((i + 1) / state.files.length) * 100).toFixed(1) + '%';
      // 逐行更新状态
      const row = document.querySelector('#fileBody tr[data-idx="' + i + '"]');
      if (row) {
        const badge = row.querySelector('.badge');
        badge.className = 'badge ' + (item.status === 'done' ? 'ok' : 'warn');
        badge.textContent = item.status === 'done' ? '已输出' : '失败';
      }
      await new Promise(function (r) { setTimeout(r, 0); }); // 让界面刷新
    }

    state.converting = false;
    $('convertBtn').disabled = false;
    appendLog('处理结束：成功 ' + done + ' 个，失败 ' + fail + ' 个。', done > 0 && fail === 0 ? 'ok' : (fail > 0 ? 'err' : 'info'));
    updateSummary();

    // 汇总
    const rs = $('resultSummary');
    rs.classList.remove('hidden');
    rs.innerHTML =
      '<div class="stat"><b>' + done + '</b><span>成功</span></div>' +
      '<div class="stat"><b>' + fail + '</b><span>失败</span></div>' +
      '<div class="stat"><b>' + state.files.length + '</b><span>合计</span></div>';
    toast('转换完成：成功 ' + done + '，失败 ' + fail, fail > 0 ? 'error' : 'success');
  }

  /* ---------- 更新汇总/按钮状态 ---------- */
  function updateSummary() {
    const n = state.files.filter(function (f) { return f.status === 'done'; }).length;
    $('convertSummary').textContent = state.files.length
      ? '共 ' + state.files.length + ' 个文件，已输出 ' + n + ' 个'
      : '';
    $('convertBtn').disabled = !(state.outHandle && state.files.length > 0);
  }

  /* ---------- 清空选择 ---------- */
  function clearAll() {
    state.inHandle = null;
    state.outHandle = null;
    state.files = [];
    state.converting = false;
    ['inBlock', 'outBlock'].forEach(function (id) { $(id).classList.remove('chosen'); });
    $('inPath').textContent = '尚未选择文件';
    $('inPath').classList.add('empty');
    $('outPath').textContent = '尚未选择文件夹';
    $('outPath').classList.add('empty');
    $('inStat').textContent = '';
    $('outStat').textContent = '';
    $('listHint').textContent = '请先选择输入文件夹或单个文件';
    $('previewBox').classList.remove('show');
    $('progress').classList.add('hidden');
    $('logBox').classList.add('hidden');
    $('resultSummary').classList.add('hidden');
    $('convertBtn').disabled = true;
    renderList();
    toast('已清空选择', 'success');
  }

  /* ---------- 步骤指示状态 ---------- */
  function markStep(id) {
    ['step1', 'step2', 'step3', 'step4'].forEach(function (s) {
      $(s).classList.remove('active', 'done');
    });
    // 将当前步骤之前的步骤标为 done
    const order = { step1: 1, step2: 2, step3: 3, step4: 4 };
    const cur = order[id];
    for (const s in order) {
      if (order[s] < cur) $(s).classList.add('done');
    }
    $(id).classList.add('active');
  }

  /* ---------- 日志 ---------- */
  function appendLog(text, cls) {
    const logBox = $('logBox');
    const line = document.createElement('div');
    if (cls) line.className = cls;
    line.textContent = text;
    logBox.appendChild(line);
    logBox.scrollTop = logBox.scrollHeight;
  }

  /* ---------- HTML 转义 ---------- */
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  init();
})();
