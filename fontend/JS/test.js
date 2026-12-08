/* ============================================================
   工具箱 · 测试 Harness（test.js）
   复刻各工具的核心逻辑，跑一组已知输入/输出用例，
   验证位反转、.txt→.dat 文件名规则、16进制清洗是否正确。
   ============================================================ */

(function () {
  'use strict';

  /* ---------- 复刻：16进制寄存器码组位反转（与 kpcode.html 同一算法） ---------- */
  function reverseBits(hexStr, bits) {
    let value = 0n;
    if (hexStr) value = BigInt('0x' + hexStr);
    const bitsBig = BigInt(bits);
    const mask = (1n << bitsBig) - 1n;
    const lowValue = value & mask;
    let reversed = 0n;
    for (let i = 0n; i < bitsBig; i++) {
      if ((lowValue >> i) & 1n) {
        reversed |= (1n << (bitsBig - 1n - i));
      }
    }
    let s = reversed.toString(16).toUpperCase();
    return s === '' ? '0' : s;
  }

  /* ---------- 复刻：.txt → .dat 文件名规则（与 upload.js 一致） ---------- */
  function isTxt(name) { return /\.txt$/i.test(name); }
  function toDat(name) { return name.replace(/\.txt$/i, '.dat'); }

  /* ---------- 复刻：16进制输入清洗（与 kpcode.html 一致） ---------- */
  function sanitizeHex(str) { return str.replace(/[^0-9A-Fa-f]/g, '').toUpperCase(); }

  /* ---------- 用例表 ---------- */
  // { name, input, expect, actual }
  const cases = [];

  function regBit() {
    // [hex, bits, expect]
    const list = [
      ['16B', 10, '35A'],   // 页面默认示例
      ['000', 10, '0'],
      ['01',  10, '200'],
      ['3FF', 10, '3FF'],
      ['80',  8,  '1'],    // 工具不补前导零：0x80→0x01，但输出 '1'
      ['FF',  8,  'FF'],
      ['00',  8,  '0'],
      ['5',   4,  'A'],
      ['A',   4,  '5'],
    ];
    list.forEach(function (c) {
      const actual = reverseBits(c[0], c[1]);
      cases.push({
        name: '位反转 ' + c[0] + ' / ' + c[1] + 'bit',
        input: c[0] + '，' + c[1] + ' bit',
        expect: c[2],
        actual: actual,
        pass: actual === c[2]
      });
    });
  }

  function regName() {
    const list = [
      ['data.txt',     true,  'data.dat'],
      ['record.TXT',   true,  'record.dat'],
      ['report_2024.txt', true, 'report_2024.dat'],
      ['abc.txt.bak',  false, '(不处理)'],
      ['x.dat',        false, '(不处理)'],
    ];
    list.forEach(function (c) {
      const okFlag = isTxt(c[0]);
      const actual = (okFlag === c[1]) ? (c[1] ? toDat(c[0]) : '(不处理)') : '判定错误';
      cases.push({
        name: '文件名 ' + c[0],
        input: c[0],
        expect: c[2],
        actual: actual,
        pass: actual === c[2]
      });
    });
  }

  function regSanitize() {
    const list = [
      ['1A2B3C',       '1A2B3C'],
      ['1a 2b 3c',     '1A2B3C'],
      ['1Z2',          '12'],
      ['0x10',         '010'],   // 工具只剔除非16进制字符，'x' 被删，前导 0 保留
    ];
    list.forEach(function (c) {
      const actual = sanitizeHex(c[0]);
      cases.push({
        name: '清洗 "' + c[0] + '"',
        input: c[0],
        expect: c[1],
        actual: actual,
        pass: actual === c[1]
      });
    });
  }

  /* ---------- 运行并渲染 ---------- */
  function runAll() {
    cases.length = 0;
    regBit();
    regName();
    regSanitize();

    const tbody = document.getElementById('caseBody');
    tbody.innerHTML = '';
    let pass = 0;

    cases.forEach(function (c) {
      if (c.pass) pass++;
      const tr = document.createElement('tr');
      if (c.pass) tr.className = 'row-done';
      else tr.className = 'row-err';

      const tdName = document.createElement('td');
      tdName.textContent = c.name;
      tdName.style.textAlign = 'left';

      const tdInput = document.createElement('td');
      tdInput.textContent = c.input;

      const tdExp = document.createElement('td');
      tdExp.textContent = '期望 ' + c.expect + ' ／ 实际 ' + c.actual;

      const tdRes = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = 'badge ' + (c.pass ? 'ok' : 'warn');
      badge.textContent = c.pass ? '通过' : '失败';
      tdRes.appendChild(badge);

      tr.append(tdName, tdInput, tdExp, tdRes);
      tbody.appendChild(tr);
    });

    const fail = cases.length - pass;
    document.getElementById('sumTotal').textContent = cases.length;
    document.getElementById('sumPass').textContent = pass;
    document.getElementById('sumFail').textContent = fail;
    document.getElementById('runTime').textContent =
      '共 ' + cases.length + ' 条用例，' + (fail === 0 ? '全部通过 ✔' : fail + ' 条失败');
  }

  document.getElementById('rerunBtn').addEventListener('click', runAll);
  runAll();
})();
