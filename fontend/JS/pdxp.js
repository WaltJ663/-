/* ============================================================
   PDXP / PXDP 协议解析
   32 字节标准传输协议头 +（可选）5 字节遥测数据域头 + 原始帧
   多字节字段均为小端；标识类字段在包内为代码反序
   ============================================================ */
(function () {
  'use strict';

  const input = document.getElementById('hexInput');
  const parseBtn = document.getElementById('parseBtn');
  const sampleBtn = document.getElementById('sampleBtn');
  const clearBtn = document.getElementById('clearBtn');
  const domainCheck = document.getElementById('domainHeader');
  const inputHint = document.getElementById('inputHint');
  const resultHint = document.getElementById('resultHint');
  const errorBox = document.getElementById('errorBox');
  const warnBox = document.getElementById('warnBox');
  const emptyTip = document.getElementById('emptyTip');
  const resultBody = document.getElementById('resultBody');
  const summary = document.getElementById('summary');
  const fieldRows = document.getElementById('fieldRows');
  const payloadMeta = document.getElementById('payloadMeta');
  const payloadCode = document.getElementById('payloadCode');

  const CATEGORY = {
    '00001001': '链路监视数据',
    '00101001': '实时遥测（测控链路）',
    '00102001': '低码率数传实时遥测',
    '00102002': '数传实时遥测',
    '00102003': '数传延时遥测',
    '00161001': '遥测数据（回放+测控链路）',
    '00162001': '低码率数传回放遥测',
    '00162002': '实时遥测数据（回放+数传链路）',
    '00162003': '延时遥测数据（回放+数传链路）'
  };

  const BSTATE = { 1: 'X 频段', 2: 'UV 频段', 3: 'S 频段' };

  /* ---------- 基础工具 ---------- */
  function cleanHex(text) {
    return String(text || '').replace(/0x/gi, '').replace(/[^0-9a-f]/gi, '');
  }

  function bytesFromHex(hex) {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(hex.substr(i * 2, 2), 16);
    }
    return out;
  }

  function hexBytes(bytes, start, end) {
    const part = bytes.slice(start, end);
    return Array.from(part, b => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  }

  function leNumber(bytes, offset, length) {
    let value = 0;
    for (let i = length - 1; i >= 0; i--) {
      value = value * 256 + (bytes[offset + i] || 0);
    }
    return value;
  }

  function reversedCode(bytes, start, length) {
    const part = Array.from(bytes.slice(start, start + length)).reverse();
    return part.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join('');
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function formatDate(days) {
    if (!days) return '未设置';
    const date = new Date(Date.UTC(2000, 0, 1) + (days - 1) * 86400000);
    return date.toISOString().slice(0, 10);
  }

  function formatTime(ticks) {
    const hours = Math.floor(ticks / 36000000);
    const minutes = Math.floor(ticks / 600000) % 60;
    const seconds = (ticks % 600000) / 10000;
    return pad2(hours) + ':' + pad2(minutes) + ':' + seconds.toFixed(3).padStart(6, '0');
  }

  function hexLines(bytes, perLine) {
    if (!bytes.length) return '（无数据）';
    const lines = [];
    for (let i = 0; i < bytes.length; i += perLine) {
      lines.push(hexBytes(bytes, i, Math.min(i + perLine, bytes.length)));
    }
    return lines.join('\n');
  }

  function esc(text) {
    return String(text).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function copyButton(text) {
    if (!text) return '';
    return '<button class="copy-btn" data-copy="' + esc(text) + '" type="button">复制</button>';
  }

  function chip(text, cls) {
    return '<span class="pdxp-chip ' + (cls || '') + '">' + esc(text) + '</span>';
  }

  function addRow(name, offset, wire, valueHtml) {
    const tr = document.createElement('tr');
    tr.innerHTML =
      '<td class="name">' + esc(name) + '</td>' +
      '<td class="mono sub">' + esc(offset) + '</td>' +
      '<td class="mono wire">' + esc(wire || '—') + '</td>' +
      '<td class="value mono">' + valueHtml + '</td>';
    fieldRows.appendChild(tr);
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
    resultBody.hidden = true;
    emptyTip.hidden = false;
    resultHint.textContent = '解析失败';
  }

  function clearError() {
    errorBox.hidden = true;
    errorBox.textContent = '';
  }

  /* ---------- 解析 ---------- */
  function parse(scrollToResult) {
    clearError();
    warnBox.hidden = true;
    warnBox.innerHTML = '';
    fieldRows.innerHTML = '';
    summary.innerHTML = '';

    const hex = cleanHex(input.value);
    if (!hex) {
      showError('请输入十六进制协议帧内容。');
      return;
    }
    if (hex.length % 2 !== 0) {
      showError('十六进制字符个数必须为偶数，请检查是否漏输或多输了半个字节。');
      return;
    }
    const totalBytes = hex.length / 2;
    if (totalBytes < 32) {
      showError('当前只有 ' + totalBytes + ' 字节，PDXP 协议头需要 32 字节。');
      return;
    }

    const bytes = bytesFromHex(hex);
    const dataLen = leNumber(bytes, 30, 2);
    const expected = 32 + dataLen;
    const warnings = [];

    if (bytes.length < expected) {
      warnings.push('输入 ' + bytes.length + ' 字节，小于头部声明的 ' + expected + ' 字节，数据可能被截断。');
    } else if (bytes.length > expected) {
      warnings.push('输入 ' + bytes.length + ' 字节，比头部声明的 ' + expected + ' 字节多 ' + (bytes.length - expected) + ' 字节，多余部分已忽略。');
    }

    const version = bytes[0];
    const satellite = reversedCode(bytes, 1, 2);
    const src = reversedCode(bytes, 3, 4);
    const dst = reversedCode(bytes, 7, 4);
    const category = reversedCode(bytes, 11, 4);
    const categoryName = CATEGORY[category] || '未收录的信息类别';
    const seq = leNumber(bytes, 15, 4);
    const encrypted = bytes[19];
    const deviceId = reversedCode(bytes, 20, 4);
    const days = leNumber(bytes, 24, 2);
    const ticks = leNumber(bytes, 26, 4);
    const data = bytes.slice(32, Math.min(bytes.length, 32 + dataLen));

    let bstate = null;
    let uiTime = null;
    let frame = data;
    if (domainCheck.checked) {
      if (data.length < 5) {
        warnings.push('已勾选 5B 数据域头，但数据域不足 5 字节，按无数据域头解析。');
      } else {
        bstate = data[0];
        uiTime = leNumber(data, 1, 4);
        frame = data.slice(5);
      }
    }

    const syncOk = frame.length >= 4 &&
      frame[0] === 0x1A && frame[1] === 0xCF && frame[2] === 0xFC && frame[3] === 0x1D;

    /* 概览 */
    const stats = [
      ['总长度', bytes.length + ' B', ''],
      ['协议头', '32 B', ''],
      ['数据域', dataLen + ' B', ''],
      [domainCheck.checked ? '帧内容' : '数据内容', frame.length + ' B', ''],
      ['帧同步字', syncOk ? '1ACFFC1D ✓' : '未找到', syncOk ? 'ok' : 'warn']
    ];
    summary.innerHTML = stats.map(item =>
      '<div class="pdxp-stat"><div class="k">' + item[0] + '</div>' +
      '<div class="v ' + item[2] + '">' + esc(item[1]) + '</div></div>'
    ).join('');

    /* 字段表 */
    addRow('版本号', '0', hexBytes(bytes, 0, 1),
      '0x' + version.toString(16).toUpperCase().padStart(2, '0') +
      (version === 0x80 ? chip('V1.0', 'ok') : chip('非预期版本', 'warn')));

    addRow('卫星标识', '1–2', hexBytes(bytes, 1, 3), satellite + copyButton(satellite));
    addRow('信源地址', '3–6', hexBytes(bytes, 3, 7), src + copyButton(src));
    addRow('信宿地址', '7–10', hexBytes(bytes, 7, 11), dst + copyButton(dst));
    addRow('信息类别', '11–14', hexBytes(bytes, 11, 15),
      category + chip(categoryName) + copyButton(category));
    addRow('包序号', '15–18', hexBytes(bytes, 15, 19), String(seq));
    addRow('加密标识', '19', hexBytes(bytes, 19, 20),
      encrypted === 0 ? '未加密' + chip('00', 'ok') :
        encrypted === 1 ? '已加密' + chip('01', 'warn') :
          '保留值' + chip('0x' + encrypted.toString(16).toUpperCase().padStart(2, '0'), 'warn'));
    addRow('设备 ID', '20–23', hexBytes(bytes, 20, 24), deviceId + copyButton(deviceId));
    addRow('发送日期', '24–25', hexBytes(bytes, 24, 26),
      days + ' 天' + chip(formatDate(days)));
    addRow('发送时标', '26–29', hexBytes(bytes, 26, 30),
      ticks + '（' + formatTime(ticks) + '）');
    addRow('数据域长度', '30–31', hexBytes(bytes, 30, 32), dataLen + ' B');

    if (domainCheck.checked && bstate !== null) {
      const bstateName = BSTATE[bstate] || '未知频段';
      addRow('bState', '32', hexBytes(bytes, 32, 33),
        '0x' + bstate.toString(16).toUpperCase().padStart(2, '0') +
        chip(bstateName, BSTATE[bstate] ? '' : 'warn'));
      addRow('uiTime', '33–36', hexBytes(bytes, 33, 37),
        uiTime + '（' + formatTime(uiTime) + '）');
    }

    addRow('数据内容', domainCheck.checked && bstate !== null ? '37' : '32',
      hexBytes(bytes, domainCheck.checked && bstate !== null ? 37 : 32,
        Math.min(bytes.length, (domainCheck.checked && bstate !== null ? 37 : 32) + 8)) +
        (frame.length > 8 ? ' …' : ''),
      frame.length + ' B' + chip(syncOk ? '同步字正确' : '无同步字', syncOk ? 'ok' : 'warn'));

    /* 数据域 / 帧内容 */
    payloadMeta.textContent = domainCheck.checked && bstate !== null
      ? frame.length + ' B（已去除 5B 数据域头）'
      : data.length + ' B';
    payloadCode.textContent = hexLines(frame, 16);

    if (warnings.length) {
      warnBox.innerHTML = warnings.map(esc).join('<br>');
      warnBox.hidden = false;
    }

    resultBody.hidden = false;
    emptyTip.hidden = true;
    resultHint.textContent = '解析完成 · ' + bytes.length + ' B';

    if (scrollToResult) {
      document.getElementById('resultCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ---------- 示例 ---------- */
  function leBytes(value, length) {
    const out = [];
    let v = value;
    for (let i = 0; i < length; i++) {
      out.push(v & 0xFF);
      v = Math.floor(v / 256);
    }
    return out;
  }

  function makeSample() {
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.floor((today - Date.UTC(2000, 0, 1)) / 86400000) + 1;
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const ticks = Math.floor((now.getTime() - midnight) * 10) % 4294967296;

    const frame = [0x1A, 0xCF, 0xFC, 0x1D];
    for (let i = 0; i < 12; i++) frame.push(i);

    const data = [0x01, 0x00, 0x00, 0x00, 0x00].concat(frame);
    const header = [0x80]
      .concat(leBytes(0x4718, 2))
      .concat(leBytes(0x13100102, 4))
      .concat(leBytes(0x00080000, 4))
      .concat(leBytes(0x00101001, 4))
      .concat(leBytes(1, 4))
      .concat([0x00])
      .concat(leBytes(0, 4))
      .concat(leBytes(days, 2))
      .concat(leBytes(ticks, 4))
      .concat(leBytes(data.length, 2));

    const all = header.concat(data);
    return all.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  }

  /* ---------- 交互 ---------- */
  let parseTimer = null;
  function scheduleParse() {
    clearTimeout(parseTimer);
    const hex = cleanHex(input.value);
    inputHint.textContent = hex ? (hex.length / 2) + ' B' : '等待输入';
    if (!hex) return;
    parseTimer = setTimeout(function () { parse(false); }, 250);
  }

  input.addEventListener('input', scheduleParse);
  domainCheck.addEventListener('change', function () { parse(false); });
  parseBtn.addEventListener('click', function () { parse(true); });

  sampleBtn.addEventListener('click', function () {
    input.value = makeSample();
    parse(true);
  });

  clearBtn.addEventListener('click', function () {
    input.value = '';
    fieldRows.innerHTML = '';
    summary.innerHTML = '';
    resultBody.hidden = true;
    emptyTip.hidden = false;
    clearError();
    warnBox.hidden = true;
    resultHint.textContent = '尚未解析';
    inputHint.textContent = '等待输入';
    input.focus();
  });

  document.addEventListener('click', function (event) {
    const btn = event.target.closest('.copy-btn');
    if (!btn) return;
    const text = btn.getAttribute('data-copy') || '';
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => toast('已复制：' + text, 'success'),
        () => fallbackCopy(text)
      );
    } else {
      fallbackCopy(text);
    }
  });

  function fallbackCopy(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
      toast('已复制：' + text, 'success');
    } catch (err) {
      toast('复制失败，请手动选择文本', 'error');
    }
    document.body.removeChild(area);
  }
})();
