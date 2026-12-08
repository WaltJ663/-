/* ============================================================
   大小端转换 · 按字节反序（Big-endian ⇄ Little-endian）
   ============================================================ */
(function () {
  'use strict';

  const input = document.getElementById('byteInput');
  const direction = document.getElementById('direction');
  const groupSize = document.getElementById('groupSize');
  const outFormat = document.getElementById('outFormat');
  const reverseGroups = document.getElementById('reverseGroups');
  const convertBtn = document.getElementById('convertBtn');
  const sampleBtn = document.getElementById('sampleBtn');
  const clearBtn = document.getElementById('clearBtn');
  const inputHint = document.getElementById('inputHint');
  const resultHint = document.getElementById('resultHint');
  const byteBadge = document.getElementById('byteBadge');
  const groupBadge = document.getElementById('groupBadge');
  const dirBadge = document.getElementById('dirBadge');
  const outputLabel = document.getElementById('outputLabel');
  const outputText = document.getElementById('outputText');
  const copyBtn = document.getElementById('copyBtn');
  const warnLine = document.getElementById('warnLine');
  const tableWrap = document.getElementById('tableWrap');
  const tableBody = document.getElementById('tableBody');

  const BE_LE_LABEL = {
    be2le: '大端 → 小端',
    le2be: '小端 → 大端'
  };

  function cleanHex(text) {
    return String(text || '').replace(/0x/gi, '').replace(/[^0-9a-f]/gi, '');
  }

  function toBytes(hex) {
    const out = [];
    for (let i = 0; i < hex.length; i += 2) {
      out.push(parseInt(hex.substr(i, 2), 16));
    }
    return out;
  }

  function chunk(list, size) {
    const out = [];
    for (let i = 0; i < list.length; i += size) {
      out.push(list.slice(i, i + size));
    }
    return out;
  }

  function hexOf(bytes) {
    return bytes.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  }

  function plainHex(bytes) {
    return bytes.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join('');
  }

  function formatBytes(bytes, format) {
    if (format === 'plain') return plainHex(bytes);
    if (format === 'prefix') {
      return bytes.map(b => '0x' + b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
    }
    return hexOf(bytes);
  }

  function decimalOf(bytes) {
    let value = 0n;
    for (const b of bytes) {
      value = value * 256n + BigInt(b);
    }
    return value.toString(10);
  }

  function resetResult() {
    outputText.textContent = '—';
    outputText.className = 'empty';
    copyBtn.disabled = true;
    copyBtn.setAttribute('data-copy', '');
    tableWrap.hidden = true;
    tableBody.innerHTML = '';
    warnLine.textContent = '';
    byteBadge.textContent = '0 字节';
    groupBadge.textContent = '0 组';
    resultHint.textContent = '—';
  }

  function showError(message) {
    resetResult();
    resultHint.textContent = '输入有误';
    warnLine.textContent = message;
  }

  function update(scrollToResult) {
    const raw = input.value;
    const hex = cleanHex(raw);
    const dirText = BE_LE_LABEL[direction.value] || '大小端转换';
    dirBadge.textContent = dirText;

    const group = groupSize.value === 'auto' ? 0 : Number(groupSize.value);
    reverseGroups.disabled = group === 0;
    inputHint.textContent = hex ? (hex.length / 2) + ' 字节' : '等待输入';

    if (!hex) {
      resetResult();
      dirBadge.textContent = dirText;
      return;
    }
    if (hex.length % 2 !== 0) {
      showError('十六进制字符个数必须为偶数，请检查是否漏输或多输了半个字节。');
      dirBadge.textContent = dirText;
      return;
    }

    const bytes = toBytes(hex);
    const groups = group ? chunk(bytes, group) : [bytes];
    const warnings = [];

    if (group && bytes.length % group !== 0) {
      warnings.push('最后一组只有 ' + (bytes.length % group) + ' 字节，不足 ' + group + ' 字节，按实际字节反序。');
    }

    const pairs = groups.map(g => ({ original: g, converted: g.slice().reverse() }));
    if (group && reverseGroups.checked) pairs.reverse();

    const out = pairs.flatMap(p => p.converted);
    const display = formatBytes(out, outFormat.value);

    outputLabel.textContent = direction.value === 'be2le'
      ? '小端结果（LE）'
      : '大端结果（BE）';
    outputText.textContent = display;
    outputText.className = '';
    copyBtn.disabled = false;
    copyBtn.setAttribute('data-copy', plainHex(out));

    byteBadge.textContent = bytes.length + ' 字节';
    groupBadge.textContent = group ? pairs.length + ' 组 × ' + group + 'B' : '整体反序';
    resultHint.textContent = '已转换';
    warnLine.textContent = warnings.join(' ');

    /* 分组明细 */
    if (group) {
      tableWrap.hidden = false;
      tableBody.innerHTML = pairs.map(function (pair, index) {
        const convertedHex = plainHex(pair.converted);
        return '<tr>' +
          '<td class="idx">' + (index + 1) + '</td>' +
          '<td>' + hexOf(pair.original) + '</td>' +
          '<td class="after">' + hexOf(pair.converted) +
          '<button class="copy-btn" data-copy="' + convertedHex + '" type="button">复制</button></td>' +
          '<td class="dec">' + decimalOf(pair.converted) + '</td>' +
          '</tr>';
      }).join('');
    } else {
      tableWrap.hidden = true;
      tableBody.innerHTML = '';
    }

    if (scrollToResult) {
      document.getElementById('resultCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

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

  function copyText(text) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => toast('已复制：' + text, 'success'),
        () => fallbackCopy(text)
      );
    } else {
      fallbackCopy(text);
    }
  }

  let timer = null;
  function scheduleUpdate() {
    clearTimeout(timer);
    timer = setTimeout(function () { update(false); }, 180);
  }

  input.addEventListener('input', scheduleUpdate);
  [direction, groupSize, outFormat].forEach(function (el) {
    el.addEventListener('change', function () { update(false); });
  });
  reverseGroups.addEventListener('change', function () { update(false); });

  convertBtn.addEventListener('click', function () { update(true); });

  sampleBtn.addEventListener('click', function () {
    input.value = '12 34 56 78 9A BC DE F0';
    direction.value = 'be2le';
    groupSize.value = '4';
    outFormat.value = 'space';
    reverseGroups.checked = false;
    update(true);
  });

  clearBtn.addEventListener('click', function () {
    input.value = '';
    update(false);
    input.focus();
  });

  copyBtn.addEventListener('click', function () {
    copyText(copyBtn.getAttribute('data-copy') || '');
  });

  document.addEventListener('click', function (event) {
    const btn = event.target.closest('.endian-table .copy-btn');
    if (!btn) return;
    copyText(btn.getAttribute('data-copy') || '');
  });

  update(false);
})();
