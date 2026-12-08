/* ============================================================
   进制转换 · 2 / 8 / 10 / 16 实时互转（BigInt）
   ============================================================ */
(function () {
  'use strict';

  const srcBase = document.getElementById('srcBase');
  const valueInput = document.getElementById('valueInput');
  const clearBtn = document.getElementById('clearBtn');
  const inputHint = document.getElementById('inputHint');
  const resultHint = document.getElementById('resultHint');
  const bitBadge = document.getElementById('bitBadge');
  const byteBadge = document.getElementById('byteBadge');
  const autoBaseHint = document.getElementById('autoBaseHint');
  const outBin = document.getElementById('outBin');
  const outOct = document.getElementById('outOct');
  const outDec = document.getElementById('outDec');
  const outHex = document.getElementById('outHex');

  const outputs = [
    { el: outBin, btn: outBin.parentElement.querySelector('.copy-btn'), plain: '' },
    { el: outOct, btn: outOct.parentElement.querySelector('.copy-btn'), plain: '' },
    { el: outDec, btn: outDec.parentElement.querySelector('.copy-btn'), plain: '' },
    { el: outHex, btn: outHex.parentElement.querySelector('.copy-btn'), plain: '' }
  ];

  const VALID = {
    2: /^[01]+$/,
    8: /^[0-7]+$/,
    10: /^[0-9]+$/,
    16: /^[0-9a-f]+$/i
  };

  function normalize(raw) {
    return String(raw || '').replace(/[\s_,]/g, '').trim();
  }

  function detectBase(raw) {
    const text = String(raw || '').trim();
    if (/^0x/i.test(text)) return 16;
    if (/^0b/i.test(text)) return 2;
    if (/^0o/i.test(text)) return 8;
    if (/[a-f]/i.test(text)) return 16;
    return 10;
  }

  function stripPrefix(text, base) {
    if (base === 16) return text.replace(/^0x/i, '');
    if (base === 2) return text.replace(/^0b/i, '');
    if (base === 8) return text.replace(/^0o/i, '');
    return text;
  }

  function resetOutputs() {
    outputs.forEach(item => {
      item.el.textContent = '—';
      item.plain = '';
      item.btn.disabled = true;
      item.btn.setAttribute('data-copy', '');
    });
    bitBadge.textContent = '0 位';
    byteBadge.textContent = '0 字节';
  }

  function setOutput(item, display, plain) {
    item.el.textContent = display;
    item.plain = plain;
    item.btn.disabled = false;
    item.btn.setAttribute('data-copy', plain);
  }

  function groupBinary(bin) {
    return bin.replace(/\B(?=(\d{4})+(?!\d))/g, ' ');
  }

  function update() {
    const raw = valueInput.value;
    const baseMode = srcBase.value;
    const base = baseMode === 'auto' ? detectBase(raw) : Number(baseMode);

    autoBaseHint.textContent = baseMode === 'auto'
      ? '自动识别为 ' + base + ' 进制'
      : '按 ' + base + ' 进制解析';

    const compact = normalize(raw);
    if (!compact) {
      inputHint.textContent = '';
      inputHint.classList.remove('error');
      resultHint.textContent = '—';
      resetOutputs();
      return;
    }

    const digits = stripPrefix(compact, base);
    if (!digits) {
      inputHint.textContent = '请输入有效数值';
      inputHint.classList.add('error');
      resultHint.textContent = '输入有误';
      resetOutputs();
      return;
    }
    if (digits.length > 2048) {
      inputHint.textContent = '输入过长，请控制在 2048 个字符以内';
      inputHint.classList.add('error');
      resultHint.textContent = '输入有误';
      resetOutputs();
      return;
    }
    if (!VALID[base].test(digits)) {
      inputHint.textContent = '包含不属于 ' + base + ' 进制的字符';
      inputHint.classList.add('error');
      resultHint.textContent = '输入有误';
      resetOutputs();
      return;
    }

    inputHint.textContent = '按 ' + base + ' 进制解析，共 ' + digits.length + ' 位字符';
    inputHint.classList.remove('error');

    const radix = BigInt(base);
    let value = 0n;
    for (const ch of digits.toLowerCase()) {
      value = value * radix + BigInt(parseInt(ch, 16));
    }

    const bin = value.toString(2);
    const oct = value.toString(8);
    const dec = value.toString(10);
    const hex = value.toString(16).toUpperCase();
    const bits = value === 0n ? 0 : bin.length;

    setOutput(outputs[0], groupBinary(bin), bin);
    setOutput(outputs[1], oct, oct);
    setOutput(outputs[2], dec, dec);
    setOutput(outputs[3], hex, hex);

    bitBadge.textContent = bits + ' 位';
    byteBadge.textContent = Math.ceil(bits / 8) + ' 字节';
    resultHint.textContent = '已转换';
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

  valueInput.addEventListener('input', update);
  srcBase.addEventListener('change', update);

  clearBtn.addEventListener('click', function () {
    valueInput.value = '';
    valueInput.focus();
    update();
  });

  document.querySelectorAll('.chip[data-v]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      srcBase.value = 'auto';
      valueInput.value = chip.getAttribute('data-v');
      update();
    });
  });

  document.addEventListener('click', function (event) {
    const btn = event.target.closest('.copy-btn');
    if (!btn || btn.disabled) return;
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

  update();
})();
