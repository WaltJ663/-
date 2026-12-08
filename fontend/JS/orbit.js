/* ============================================================
   工具箱 · 轨道下载工具（orbit.js）
   从 CelesTrak 获取两行轨道根数 TLE，预览、解析并导出 .txt
   ============================================================ */

(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const BASE = 'https://celestrak.org/NORAD/elements/gp.php';
  const FETCH_TIMEOUT = 25000;

  const state = {
    satellites: [],   // { name, norad, tle1, tle2, raw, parsed }
    fetching: false
  };

  /* ---------- 构造查询参数 ---------- */
  function buildParams(input, group) {
    const p = new URLSearchParams();
    p.set('FORMAT', 'TLE');
    if (group) {
      p.set('GROUP', group);
      return p;
    }
    const t = (input || '').trim();
    if (/^[\d,\s]+$/.test(t)) {
      // 纯数字：按 NORAD 编号查询（支持逗号分隔多个）
      p.set('CATNR', t.replace(/[\s,]+/g, ' ').trim());
    } else {
      p.set('QUERY', t);
    }
    return p;
  }

  /* ---------- 获取 TLE ---------- */
  async function fetchTle(input, group) {
    const url = BASE + '?' + buildParams(input, group).toString();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT);
    try {
      const resp = await fetch(url, { signal: ctrl.signal });
      if (!resp.ok) throw new Error('请求失败（HTTP ' + resp.status + '）');
      return await resp.text();
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- 把 TLE 文本拆成一个个根数块 ---------- */
  function splitTle(text) {
    const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
    const sets = [];
    let pendingName = null;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].charAt(0) === '1') {
        // 上一行是名称
        const name = (pendingName != null && pendingName.length > 0) ? pendingName : '未命名卫星';
        const tle1 = lines[i];
        const tle2 = lines[i + 1] && lines[i + 1].charAt(0) === '2' ? lines[i + 1] : '';
        if (tle2) {
          sets.push({ name: name, tle1: tle1, tle2: tle2 });
          i++; // 跳过已使用的 line2
        }
        pendingName = null;
      } else if (lines[i].charAt(0) === '2') {
        pendingName = null;
      } else {
        pendingName = lines[i];
      }
    }
    return sets;
  }

  /* ---------- 解析单个 TLE 的轨道参数 ---------- */
  function parseTle(name, tle1, tle2) {
    const norad = tle1.slice(2, 7).trim() || '-';
    const epochYY = parseInt(tle1.slice(18, 20), 10);
    const epochDay = parseFloat(tle1.slice(20, 32));
    const epochYear = (epochYY >= 57 ? 1900 + epochYY : 2000 + epochYY); // TLE 57 年分界
    let epochStr = '-';
    if (!isNaN(epochYY) && !isNaN(epochDay)) {
      const ms = Date.UTC(epochYear, 0, 1) + (epochDay - 1) * 86400000;
      epochStr = new Date(ms).toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
    }

    const incl = parseFloat(tle2.slice(8, 16));   // 倾角 deg
    const raan = parseFloat(tle2.slice(17, 25));  // 升交点赤经 deg
    const ecc = parseFloat('0.' + tle2.slice(26, 33)); // 偏心率（隐含前导0）
    const argp = parseFloat(tle2.slice(34, 42));  // 近地点幅角 deg
    const meanAnom = parseFloat(tle2.slice(43, 51)); // 平近点角 deg
    const meanMotion = parseFloat(tle2.slice(52, 63)); // 平均运动 rev/day
    const revNum = parseInt(tle2.slice(63, 68), 10);

    // 派生参数
    let periodMin = NaN, perigee = NaN, apogee = NaN, sma = NaN;
    if (!isNaN(meanMotion) && meanMotion > 0) {
      const MU = 398600.4418;      // 地球引力常数 km^3/s^2
      const R_EARTH = 6371.0;      // 地球平均半径 km
      periodMin = 1440 / meanMotion;
      const T = periodMin * 60;
      sma = Math.pow(MU * Math.pow(T / (2 * Math.PI), 2), 1 / 3);
      perigee = sma * (1 - ecc) - R_EARTH;
      apogee = sma * (1 + ecc) - R_EARTH;
    }

    function fmt(v, d) {
      if (v == null || isNaN(v)) return '-';
      return v.toFixed(d == null ? 4 : d);
    }

    return {
      norad: norad,
      epoch: epochStr,
      incl: fmt(incl),
      raan: fmt(raan),
      ecc: fmt(ecc, 6),
      argp: fmt(argp),
      meanAnom: fmt(meanAnom),
      meanMotion: fmt(meanMotion, 8),
      periodMin: isNaN(periodMin) ? '-' : fmt(periodMin, 3),
      perigee: isNaN(perigee) ? '-' : fmt(perigee, 1),
      apogee: isNaN(apogee) ? '-' : fmt(apogee, 1),
      revNum: isNaN(revNum) ? '-' : revNum
    };
  }

  /* ---------- 渲染结果列表 ---------- */
  function renderList() {
    const list = $('satList');
    const empty = $('emptyTip');
    list.innerHTML = '';

    if (state.satellites.length === 0) {
      empty.style.display = '';
      $('downloadBtn').disabled = true;
      $('downloadSummary').textContent = '';
      return;
    }

    empty.style.display = 'none';
    $('listHint').textContent = '共 ' + state.satellites.length + ' 个卫星根数';

    state.satellites.forEach(function (s) {
      const item = document.createElement('div');
      item.className = 'tle-item';

      const head = document.createElement('div');
      head.className = 'tle-head';
      const nm = document.createElement('span');
      nm.className = 'tle-name';
      nm.textContent = s.name;
      const nd = document.createElement('span');
      nd.className = 'tle-norad';
      nd.textContent = 'NORAD ' + s.parsed.norad;
      head.append(nm, nd);

      const body = document.createElement('div');
      body.className = 'tle-body';

      const raw = document.createElement('pre');
      raw.className = 'tle-raw';
      raw.textContent = s.raw;

      // 参数网格
      const meta = document.createElement('div');
      meta.className = 'orbit-meta';
      const p = s.parsed;
      const kv = [
        ['历元', p.epoch],
        ['倾角 (°)', p.incl],
        ['升交点赤经 (°)', p.raan],
        ['偏心率', p.ecc],
        ['近地点幅角 (°)', p.argp],
        ['平近点角 (°)', p.meanAnom],
        ['平均运动 (rev/d)', p.meanMotion],
        ['轨道周期 (min)', p.periodMin],
        ['近地点高 (km)', p.perigee],
        ['远地点高 (km)', p.apogee]
      ];
      kv.forEach(function (it) {
        const kvEl = document.createElement('div');
        kvEl.className = 'kv';
        const b = document.createElement('b');
        b.textContent = it[1];
        const span = document.createElement('span');
        span.textContent = it[0];
        kvEl.append(b, span);
        meta.appendChild(kvEl);
      });

      body.append(raw, meta);
      item.append(head, body);
      list.appendChild(item);
    });

    $('downloadSummary').textContent = '共 ' + state.satellites.length + ' 条根数，可直接导出';
    $('downloadBtn').disabled = false;
  }

  /* ---------- 下载 .txt ---------- */
  function downloadTxt() {
    if (state.satellites.length === 0) return;
    const body = state.satellites.map(function (s) { return s.raw; }).join('\n');
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    a.href = url;
    a.download = 'orbit_TLE_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    markStep('step4');
    toast('已导出 ' + state.satellites.length + ' 条轨道根数', 'success');
  }

  /* ---------- 步骤指示 ---------- */
  function markStep(id) {
    ['step1', 'step2', 'step3', 'step4'].forEach(function (s) { $(s).classList.remove('active', 'done'); });
    const order = { step1: 1, step2: 2, step3: 3, step4: 4 };
    const cur = order[id];
    for (const s in order) {
      if (order[s] < cur) $(s).classList.add('done');
    }
    $(id).classList.add('active');
  }

  /* ---------- 获取主流程 ---------- */
  async function doFetch() {
    if (state.fetching) return;
    const input = $('queryInput').value.trim();
    const group = $('groupSelect').value;

    if (!group && !input) {
      toast('请输入卫星名称或 NORAD 编号', 'error');
      $('fetchHint').textContent = '请先在输入框中填写卫星名称或编号';
      $('fetchHint').className = 'hint-line err';
      return;
    }

    state.fetching = true;
    const btn = $('fetchBtn');
    btn.disabled = true;
    btn.classList.add('busy');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>获取中…';
    $('fetchHint').textContent = '正在从 CelesTrak 获取轨道根数，请稍候…';
    $('fetchHint').className = 'hint-line';
    markStep('step2');

    try {
      const text = await fetchTle(input, group);
      const trimmed = text.trim();
      if (!trimmed) {
        throw new Error('未找到匹配的轨道根数（请检查名称 / 编号 / 数据来源组）');
      }
      const sets = splitTle(trimmed);
      if (sets.length === 0) {
        throw new Error('返回内容无法解析为 TLE（请检查输入或数据来源组）');
      }
      state.satellites = sets.map(function (s) {
        return {
          name: s.name,
          norad: s.tle1.slice(2, 7).trim(),
          tle1: s.tle1,
          tle2: s.tle2,
          raw: s.name + '\n' + s.tle1 + '\n' + s.tle2,
          parsed: parseTle(s.name, s.tle1, s.tle2)
        };
      });
      renderList();
      markStep('step3');
      $('fetchHint').textContent = '获取成功，共 ' + state.satellites.length + ' 个卫星根数。';
      $('fetchHint').className = 'hint-line ok';
      toast('获取成功：' + state.satellites.length + ' 条轨道根数', 'success');
    } catch (e) {
      state.satellites = [];
      renderList();
      const msg = (e && e.message) ? e.message : String(e);
      $('fetchHint').textContent = '获取失败：' + msg;
      $('fetchHint').className = 'hint-line err';
      toast('获取失败：' + msg, 'error');
    } finally {
      state.fetching = false;
      btn.disabled = false;
      btn.classList.remove('busy');
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>获取轨道根数';
    }
  }

  /* ---------- 清空 ---------- */
  function clearAll() {
    state.satellites = [];
    state.fetching = false;
    $('queryInput').value = '';
    $('groupSelect').value = '';
    $('fetchHint').textContent = '';
    $('fetchHint').className = 'hint-line';
    $('emptyText').textContent = '暂无数据，请先获取轨道根数';
    renderList();
    ['step1', 'step2', 'step3', 'step4'].forEach(function (s) { $(s).classList.remove('active', 'done'); });
    toast('已清空', 'success');
  }

  /* ---------- 初始化 ---------- */
  function init() {
    $('fetchBtn').addEventListener('click', doFetch);
    $('clearBtn').addEventListener('click', clearAll);
    $('downloadBtn').addEventListener('click', downloadTxt);
    $('queryInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); doFetch(); }
    });
    // 常用卫星 chips：点击填入输入框并触发获取
    document.querySelectorAll('.chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        document.querySelectorAll('.chip').forEach(function (c) { c.classList.remove('active'); });
        chip.classList.add('active');
        $('queryInput').value = chip.dataset.v;
        $('groupSelect').value = '';
        doFetch();
      });
    });
    renderList();
  }

  init();
})();
