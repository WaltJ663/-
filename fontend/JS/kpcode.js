/* ============================================================
   工具箱 · 扩频码反转（kpcode.js）
   支持 0/1 二进制反转与 +1/-1 符号反转，保留分隔符
   ============================================================ */

(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  let mode = 'auto'; // bin | sign | auto

  const inputEl = $('kpInput');
  const outputEl = $('kpOutput');

  /* ---------- 模式切换 ---------- */
  document.querySelectorAll('.mode-pill').forEach(function (pill) {
    pill.addEventListener('click', function () {
      document.querySelectorAll('.mode-pill').forEach(function (p) { p.classList.remove('active'); });
      pill.classList.add('active');
      mode = pill.dataset.mode;
      compute();
    });
  });

  /* ---------- 自动识别模式 ---------- */
  function detectMode(text) {
    // 若包含 + / - 符号，按符号模式处理
    if (/[+-]/.test(text)) return 'sign';
    // 否则按二进制模式处理
    return 'bin';
  }

  /* ---------- 反转处理 ---------- */
  function invert(text) {
    const actual = mode === 'auto' ? detectMode(text) : mode;
    let result;

    if (actual === 'sign') {
      // 符号反转：+1↔-1，裸 1 视为 +1
      result = text.replace(/[+-]?1/g, function (m) {
        if (m === '-1') return '+1';
        return '-1'; // m 为 '1' 或 '+1'
      });
    } else {
      // 二进制反转：0↔1
      result = text.replace(/[01]/g, function (b) {
        return b === '0' ? '1' : '0';
      });
    }
    return { result, actual };
  }

  /* ---------- 计算并渲染 ---------- */
  function compute() {
    const text = inputEl.value;
    if (!text.trim()) {
      outputEl.textContent = '输入上方码序列后，此处实时显示反转结果…';
      outputEl.classList.add('placeholder');
      $('kpStats').innerHTML = '<span>检测模式：<b>-</b></span><span>符号数量：<b>-</b></span>';
      return;
    }

    const { result, actual } = invert(text);

    outputEl.textContent = result;
    outputEl.classList.remove('placeholder');

    // 统计
    const modeLabel = actual === 'sign' ? '+1/-1 符号' : '0/1 二进制';
    const signCount = (text.match(/[+-]?1/g) || []).length;
    const binCount = (text.match(/[01]/g) || []).length;
    const count = actual === 'sign' ? signCount : binCount;
    $('kpStats').innerHTML =
      '<span>检测模式：<b>' + modeLabel + '</b></span>' +
      '<span>符号数量：<b>' + count + '</b></span>';
  }

  inputEl.addEventListener('input', compute);

  /* ---------- 复制结果 ---------- */
  $('copyBtn').addEventListener('click', function () {
    const text = outputEl.textContent;
    if (!text || outputEl.classList.contains('placeholder')) { toast('暂无可复制的结果', 'error'); return; }
    navigator.clipboard.writeText(text).then(function () {
      toast('已复制到剪贴板', 'success');
    }, function () {
      // 兼容旧浏览器
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast('已复制到剪贴板', 'success'); }
      catch (e) { toast('复制失败，请手动选择复制', 'error'); }
      document.body.removeChild(ta);
    });
  });

  /* ---------- 导出 .txt ---------- */
  $('downBtn').addEventListener('click', function () {
    const text = outputEl.textContent;
    if (!text || outputEl.classList.contains('placeholder')) { toast('暂无可导出的结果', 'error'); return; }
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '扩频码反转结果.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  });

  /* ---------- 交换输入 / 输出 ---------- */
  $('swapBtn').addEventListener('click', function () {
    const out = outputEl.textContent;
    if (!out || outputEl.classList.contains('placeholder')) { toast('暂无可交换的结果', 'error'); return; }
    inputEl.value = out;
    compute();
  });

  // 初始计算
  compute();
})();
