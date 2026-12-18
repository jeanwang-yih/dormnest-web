(function () {
  'use strict';

  // --- Data Catalog ---
  const PRESET_SPECS = {
    'desk-classic': {
      name: '經典宿舍書桌組',
      dim: [1200, 600, 750],
      modules: 14,
      wedges: 16,
      flat: '120 × 60 × 18 cm（單片 <4.6 cm）',
      baseMonthly: 390
    },
    'desk-lshape': {
      name: 'L 型雙向工作站',
      dim: [1200, 900, 750],
      modules: 18,
      wedges: 20,
      flat: '120 × 60 × 22 cm（單片 <4.6 cm）',
      baseMonthly: 560
    },
    'shelf-tower': {
      name: '垂直四層宿舍收納架',
      dim: [600, 300, 1200],
      modules: 9,
      wedges: 12,
      flat: '120 × 30 × 14 cm（單片 <4.6 cm）',
      baseMonthly: 290
    },
    'coffee-duo': {
      name: '共享客廳雙拼茶几組',
      dim: [900, 600, 450],
      modules: 10,
      wedges: 12,
      flat: '90 × 60 × 15 cm（單片 <4.6 cm）',
      baseMonthly: 320
    }
  };

  const FINISH_LABELS = {
    'grade-a-birch': { label: 'A 級樺木原色', discount: 1.0 },
    'grade-b-yellow': { label: 'B 級暖陽黃翻新', discount: 0.85 },
    'grade-b-blue': { label: 'B 級靜謐藍耐磨', discount: 0.85 },
    'grade-b-pink': { label: 'B 級珊瑚粉再生', discount: 0.85 }
  };

  const REPAIR_PART_DEFS = [
    { key: 'topLeft', name: '左半桌板 (600×600 mm)', weightKg: 3.6, repairFee: 180 },
    { key: 'topRight', name: '右半桌板 (600×600 mm)', weightKg: 3.6, repairFee: 180 },
    { key: 'leftLeg', name: '左側結構立板 (726×560 mm)', weightKg: 3.2, repairFee: 160 },
    { key: 'rightLeg', name: '右側結構立板 (726×560 mm)', weightKg: 3.2, repairFee: 160 },
    { key: 'shelf', name: '桌下結構層板 (300×540 mm)', weightKg: 1.8, repairFee: 90 },
    { key: 'wedges', name: '免五金楔形卡榫組 (4 顆)', weightKg: 0.4, repairFee: 0 }
  ];

  const REPAIR_SCENARIOS = {
    'desk-scratch': {
      title: '左半桌面深刮痕｜僅抽換單片 B 級翻新桌板',
      states: { topLeft: 'repaired_b', topRight: 'ok', leftLeg: 'ok', rightLeg: 'ok', shelf: 'ok', wedges: 'ok' }
    },
    'leg-moisture': {
      title: '靠窗側板底緣受潮｜右側立板局部替換 A 級防潮件',
      states: { topLeft: 'ok', topRight: 'ok', leftLeg: 'ok', rightLeg: 'replaced_a', shelf: 'ok', wedges: 'ok' }
    },
    'wedge-wear': {
      title: '多次搬家卡榫微鬆動｜免費補發 4 顆樺木楔形卡榫',
      states: { topLeft: 'ok', topRight: 'ok', leftLeg: 'ok', rightLeg: 'ok', shelf: 'ok', wedges: 'repaired_b' }
    },
    'all-ok': {
      title: '基準狀態｜全部件 A 級清潔防潮續用',
      states: { topLeft: 'ok', topRight: 'ok', leftLeg: 'ok', rightLeg: 'ok', shelf: 'ok', wedges: 'ok' }
    }
  };

  const REUSE_STAGES = {
    stage1: {
      title: 'STAGE 01｜大一宿舍 1200×600 標準書桌組',
      reuseRate: '100%',
      wasteSaved: '18.2 kg',
      costSave: '省 65%',
      note: '大一宿舍標準 1200×600 書桌組（完整 4×2 模數）'
    },
    stage2: {
      title: 'STAGE 02｜大二雅房 900 書桌 + 300 獨立床頭邊櫃',
      reuseRate: '100%',
      wasteSaved: '18.2 kg',
      costSave: '省 100% 新購',
      note: '原批板材一拆為二：900 書桌＋300 床頭櫃（新增 0 新件）'
    },
    stage3: {
      title: 'STAGE 03｜大三合租客廳 雙拼茶几 + 垂直書報架',
      reuseRate: '92%',
      wasteSaved: '16.8 kg',
      costSave: '省 88%',
      note: '原件重組客廳茶几＋四層直立書報架'
    },
    stage4: {
      title: 'STAGE 04｜畢業退租 <5 cm 扁平回收回歸循環線',
      reuseRate: '95%',
      wasteSaved: '17.3 kg',
      costSave: '退租回饋金',
      note: '退租回收檢修（75% A級續用・20% B級翻新・5% C級拆解）'
    }
  };

  const COMBO_PRESETS = {
    'l-desk': [
      'desk', 'desk', 'desk', 'shelf',
      'empty', 'empty', 'desk', 'empty',
      'empty', 'empty', 'low', 'empty'
    ],
    'narrow-dorm': [
      'desk', 'desk', 'shelf', 'empty',
      'empty', 'empty', 'empty', 'empty',
      'empty', 'empty', 'empty', 'empty'
    ],
    'shared-island': [
      'desk', 'desk', 'desk', 'desk',
      'low', 'empty', 'empty', 'low',
      'empty', 'empty', 'empty', 'empty'
    ]
  };

  const CELL_CYCLE = ['empty', 'desk', 'shelf', 'low'];
  const CELL_META = {
    empty: { label: '留白動線', sub: '空' },
    desk: { label: '桌面 75cm', sub: '300×300' },
    shelf: { label: '高層架 120', sub: '4 層' },
    low: { label: '矮茶几 45', sub: '收納' }
  };

  // --- Global App State ---
  const state = {
    studio: {
      preset: 'desk-classic',
      finish: 'grade-a-birch',
      viewMode: 'assembled',
      sideShelf: false,
      storageBox: true,
      highlightWedges: false,
      autoRotate: false
    },
    lab: {
      activeTab: 'repair',
      scenario: 'desk-scratch',
      repairStates: Object.assign({}, REPAIR_SCENARIOS['desk-scratch'].states),
      reuseStage: 'stage1',
      roomWidthCm: 150,
      combinatorGrid: COMBO_PRESETS['l-desk'].slice()
    },
    lastBookingSummary: ''
  };

  // --- Helpers ---
  function showToast(msg) {
    const el = document.getElementById('toastNotification');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function getStudioSummaryText() {
    const spec = PRESET_SPECS[state.studio.preset];
    const fin = FINISH_LABELS[state.studio.finish];
    const extras = [];
    if (state.studio.sideShelf) extras.push('加購側邊 300mm 三層收納柱');
    if (state.studio.storageBox) extras.push('含桌下抽拉收納箱');
    const extraStr = extras.length ? ` · ${extras.join(' + ')}` : '';
    return `${spec.name} (${spec.dim.join('×')} mm) · ${fin.label}${extraStr}`;
  }

  function getLabSummaryText() {
    if (state.lab.activeTab === 'repair') {
      const sc = REPAIR_SCENARIOS[state.lab.scenario];
      return `【修復/局部替換方案】${sc ? sc.title : '客製局部檢修配置'}`;
    }
    if (state.lab.activeTab === 'reuse') {
      const st = REUSE_STAGES[state.lab.reuseStage];
      return `【跨房間重組方案】${st.note}`;
    }
    const counts = { desk: 0, shelf: 0, low: 0 };
    state.lab.combinatorGrid.forEach((c) => {
      if (counts[c] !== undefined) counts[c]++;
    });
    return `【300×300 自訂重組】牆寬 ${state.lab.roomWidthCm}cm｜桌面 ${counts.desk} 格・高層架 ${counts.shelf} 格・矮模組 ${counts.low} 格`;
  }

  // --- Init 3D Viewers ---
  const studioCanvas = document.getElementById('studioCanvas');
  const labCanvas = document.getElementById('labCanvas');
  const studioViewer = studioCanvas ? new window.DormNest3D.Studio3DViewer(studioCanvas) : null;
  const labViewer = labCanvas ? new window.DormNest3D.Lab3DViewer(labCanvas) : null;

  // --- Mobile Nav ---
  const mobileBtn = document.getElementById('mobileMenuBtn');
  const mobileDrawer = document.getElementById('mobileDrawer');
  if (mobileBtn && mobileDrawer) {
    mobileBtn.addEventListener('click', () => {
      const isOpen = mobileDrawer.classList.toggle('open');
      mobileBtn.setAttribute('aria-expanded', String(isOpen));
    });
    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        mobileDrawer.classList.remove('open');
        mobileBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // --- Studio 3D Controls ---
  function updateStudioUI() {
    const spec = PRESET_SPECS[state.studio.preset];
    const fin = FINISH_LABELS[state.studio.finish];

    let width = spec.dim[0];
    if (state.studio.sideShelf && state.studio.preset !== 'shelf-tower') {
      width += 300;
    }
    const dimStr = `${width} × ${spec.dim[1]} × ${spec.dim[2]} mm`;

    const extraMods = (state.studio.sideShelf && state.studio.preset !== 'shelf-tower') ? 5 : 0;
    const modStr = `${spec.modules + extraMods} 件標準模組 / ${spec.wedges + (extraMods ? 4 : 0)} 顆卡榫`;

    let monthly = Math.round(spec.baseMonthly * fin.discount);
    if (state.studio.sideShelf && state.studio.preset !== 'shelf-tower') monthly += 90;
    if (state.studio.storageBox) monthly += 30;
    const semesterTotal = Math.round(monthly * 4 * 0.9);

    document.getElementById('hudPresetName').textContent = spec.name;
    document.getElementById('hudDimensions').textContent = dimStr;
    document.getElementById('specDimText').textContent = dimStr;
    document.getElementById('specModuleCount').textContent = modStr;
    document.getElementById('specFlatPack').textContent = spec.flat;
    document.getElementById('specPrice').textContent = `NT$ ${monthly} / 月（4個月學期 NT$ ${semesterTotal.toLocaleString()}）`;

    const flatBadge = document.getElementById('hudFlatpackBadge');
    if (flatBadge) flatBadge.hidden = state.studio.viewMode !== 'flatpack';
  }

  document.querySelectorAll('[data-view-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-view-mode]').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      state.studio.viewMode = btn.dataset.viewMode;
      if (studioViewer) studioViewer.setViewMode(state.studio.viewMode);
      updateStudioUI();
    });
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-preset]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.studio.preset = btn.dataset.preset;
      if (studioViewer) studioViewer.updateConfig({ preset: state.studio.preset });
      updateStudioUI();
    });
  });

  document.querySelectorAll('[data-finish]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-finish]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.studio.finish = btn.dataset.finish;
      if (studioViewer) studioViewer.updateConfig({ finish: state.studio.finish });
      updateStudioUI();
    });
  });

  document.getElementById('toggleGridFloor')?.addEventListener('change', (e) => {
    if (studioViewer) studioViewer.setGridVisible(e.target.checked);
  });

  document.getElementById('toggleWedgeHighlight')?.addEventListener('change', (e) => {
    state.studio.highlightWedges = e.target.checked;
    if (studioViewer) studioViewer.updateConfig({ highlightWedges: e.target.checked });
  });

  document.getElementById('toggleSideShelf')?.addEventListener('change', (e) => {
    state.studio.sideShelf = e.target.checked;
    if (studioViewer) studioViewer.updateConfig({ sideShelf: e.target.checked });
    updateStudioUI();
  });

  document.getElementById('toggleStorageBox')?.addEventListener('change', (e) => {
    state.studio.storageBox = e.target.checked;
    if (studioViewer) studioViewer.updateConfig({ storageBox: e.target.checked });
    updateStudioUI();
  });

  document.getElementById('toggleAutoRotateBtn')?.addEventListener('click', (e) => {
    state.studio.autoRotate = !state.studio.autoRotate;
    e.currentTarget.classList.toggle('active', state.studio.autoRotate);
    if (studioViewer) studioViewer.setAutoRotate(state.studio.autoRotate);
  });

  document.getElementById('resetCameraBtn')?.addEventListener('click', () => {
    if (studioViewer) studioViewer.resetCamera();
  });

  updateStudioUI();

  // --- Repair & Reuse Lab ---
  function renderRepairPartRows() {
    const container = document.getElementById('repairPartRows');
    if (!container) return;
    container.innerHTML = '';

    let totalWeight = 0;
    let damagedOrChangedWeight = 0;
    let totalRepairFee = 0;
    let changedNames = [];

    REPAIR_PART_DEFS.forEach((part) => {
      const current = state.lab.repairStates[part.key] || 'ok';
      totalWeight += part.weightKg;
      if (current !== 'ok') {
        damagedOrChangedWeight += part.weightKg;
        if (current === 'repaired_b') {
          totalRepairFee += part.repairFee;
          changedNames.push(`${part.name.split(' ')[0]}（B級翻新）`);
        } else if (current === 'replaced_a') {
          totalRepairFee += Math.round(part.repairFee * 1.4);
          changedNames.push(`${part.name.split(' ')[0]}（A級替換）`);
        } else {
          changedNames.push(`${part.name.split(' ')[0]}（標記待換）`);
        }
      }

      const row = document.createElement('div');
      row.className = 'part-row';
      row.innerHTML = `
        <span><strong>${part.name}</strong></span>
        <select data-part-key="${part.key}" aria-label="${part.name} 修復狀態">
          <option value="ok" ${current === 'ok' ? 'selected' : ''}>A 級完好續用</option>
          <option value="damaged" ${current === 'damaged' ? 'selected' : ''}>模擬受損待修（紅）</option>
          <option value="repaired_b" ${current === 'repaired_b' ? 'selected' : ''}>抽換 B 級翻新件（藍）</option>
          <option value="replaced_a" ${current === 'replaced_a' ? 'selected' : ''}>抽換 A 級防潮新件</option>
        </select>
      `;
      container.appendChild(row);
    });

    container.querySelectorAll('select').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        state.lab.repairStates[e.target.dataset.partKey] = e.target.value;
        state.lab.scenario = 'custom';
        document.querySelectorAll('[data-scenario]').forEach((b) => b.classList.remove('active'));
        updateLabView();
      });
    });

    const keepRatio = Math.max(0, Math.round(((totalWeight - damagedOrChangedWeight) / totalWeight) * 100));
    const savedKg = (totalWeight - damagedOrChangedWeight).toFixed(1);
    const costSavePct = Math.max(0, Math.round((1 - (totalRepairFee / 3200)) * 100));

    document.getElementById('impactReuseRate').textContent = `${keepRatio}%`;
    document.getElementById('impactWasteSaved').textContent = `${savedKg} kg`;
    document.getElementById('impactCostCompare').textContent = `省 ${costSavePct}%`;

    const actionEl = document.getElementById('repairActionSummary');
    const costEl = document.getElementById('repairCostSummary');
    if (changedNames.length === 0) {
      actionEl.textContent = '全組 A 級完好 · 清潔保養後直接續用';
      costEl.textContent = '檢修費 NT$ 0 · 直接交付下一位室友';
    } else {
      actionEl.textContent = `僅處理：${changedNames.slice(0, 2).join('、')}${changedNames.length > 2 ? ' 等' : ''}`;
      costEl.textContent = totalRepairFee === 0
        ? '卡榫免費補發 NT$ 0 · 1 分鐘完成更換'
        : `局部更換費 NT$ ${totalRepairFee} · 3 分鐘免工具卡榫快換`;
    }
  }

  function renderCombinatorMatrix() {
    const matrix = document.getElementById('moduleMatrix');
    if (!matrix) return;
    matrix.innerHTML = '';

    const maxCols = Math.floor(state.lab.roomWidthCm / 30);
    let deskCount = 0;
    let shelfCount = 0;
    let lowCount = 0;

    state.lab.combinatorGrid.forEach((cellType, idx) => {
      const col = idx % 4;
      const outOfRoom = col >= maxCols;
      const meta = CELL_META[cellType];
      if (!outOfRoom) {
        if (cellType === 'desk') deskCount++;
        if (cellType === 'shelf') shelfCount++;
        if (cellType === 'low') lowCount++;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `matrix-cell${outOfRoom ? ' out-of-room' : ''}`;
      btn.dataset.cellType = cellType;
      btn.innerHTML = `<span>${meta.label}</span><small>${meta.sub}</small>`;
      btn.title = outOfRoom ? '超出目前房間寬度範圍' : '點擊切換模組類型';
      btn.addEventListener('click', () => {
        const nextIdx = (CELL_CYCLE.indexOf(cellType) + 1) % CELL_CYCLE.length;
        state.lab.combinatorGrid[idx] = CELL_CYCLE[nextIdx];
        updateLabView();
      });
      matrix.appendChild(btn);
    });

    const totalUsed = deskCount + shelfCount + lowCount;
    const reusePct = totalUsed > 0 ? Math.min(100, Math.round((totalUsed / 6) * 95)) : 0;
    document.getElementById('impactReuseRate').textContent = `${reusePct}%`;
    document.getElementById('impactWasteSaved').textContent = `${(totalUsed * 2.4).toFixed(1)} kg`;
    document.getElementById('impactCostCompare').textContent = `${totalUsed} 格模組`;
  }

  function updateLabView() {
    const tab = state.lab.activeTab;
    const badgeEl = document.getElementById('labBadgeText');
    const titleEl = document.getElementById('labSceneTitle');
    const legendEl = document.getElementById('labLegend');
    const noteEl = document.getElementById('labSelectedNote');

    if (tab === 'repair') {
      badgeEl.textContent = '局部可修模擬';
      const sc = REPAIR_SCENARIOS[state.lab.scenario];
      titleEl.textContent = sc ? sc.title : '自訂局部模組檢修檢測';
      legendEl.style.display = 'flex';
      renderRepairPartRows();
      if (labViewer) labViewer.setRepairStates(state.lab.repairStates);
      noteEl.innerHTML = `目前預覽：<strong>${titleEl.textContent}</strong>`;
    } else if (tab === 'reuse') {
      badgeEl.textContent = '跨生命週期重組';
      const st = REUSE_STAGES[state.lab.reuseStage];
      titleEl.textContent = st.title;
      legendEl.style.display = 'none';
      document.getElementById('impactReuseRate').textContent = st.reuseRate;
      document.getElementById('impactWasteSaved').textContent = st.wasteSaved;
      document.getElementById('impactCostCompare').textContent = st.costSave;
      if (labViewer) labViewer.setReuseStage(state.lab.reuseStage);
      noteEl.innerHTML = `目前預覽：<strong>${st.note}</strong>`;
    } else {
      badgeEl.textContent = '300×300 自訂重組';
      titleEl.textContent = `房間寬度 ${state.lab.roomWidthCm} cm · 即時模數拼貼 3D 預覽`;
      legendEl.style.display = 'none';
      renderCombinatorMatrix();
      if (labViewer) labViewer.setCombinator(state.lab.combinatorGrid, state.lab.roomWidthCm);
      noteEl.innerHTML = `目前預覽：<strong>${getLabSummaryText()}</strong>`;
    }
  }

  document.querySelectorAll('[data-lab-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const target = tabBtn.dataset.labTab;
      state.lab.activeTab = target;
      document.querySelectorAll('[data-lab-tab]').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      tabBtn.classList.add('active');
      tabBtn.setAttribute('aria-selected', 'true');

      document.querySelectorAll('.lab-panel').forEach((p) => p.classList.remove('active'));
      document.getElementById(`panel-${target}`)?.classList.add('active');
      updateLabView();
    });
  });

  document.querySelectorAll('[data-scenario]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-scenario]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const scKey = btn.dataset.scenario;
      state.lab.scenario = scKey;
      state.lab.repairStates = Object.assign({}, REPAIR_SCENARIOS[scKey].states);
      updateLabView();
    });
  });

  document.querySelectorAll('[data-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-stage]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.lab.reuseStage = btn.dataset.stage;
      updateLabView();
    });
  });

  document.getElementById('roomWidthRange')?.addEventListener('input', (e) => {
    state.lab.roomWidthCm = Number(e.target.value);
    document.getElementById('roomWidthVal').textContent = `${state.lab.roomWidthCm} cm`;
    updateLabView();
  });

  document.querySelectorAll('[data-combo-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.comboPreset;
      state.lab.combinatorGrid = COMBO_PRESETS[key].slice();
      if (key === 'narrow-dorm') {
        state.lab.roomWidthCm = 90;
        document.getElementById('roomWidthRange').value = 90;
        document.getElementById('roomWidthVal').textContent = '90 cm';
      } else if (state.lab.roomWidthCm < 120) {
        state.lab.roomWidthCm = 150;
        document.getElementById('roomWidthRange').value = 150;
        document.getElementById('roomWidthVal').textContent = '150 cm';
      }
      updateLabView();
    });
  });

  document.getElementById('labResetCamBtn')?.addEventListener('click', () => {
    if (labViewer) labViewer.resetCamera();
  });

  updateLabView();

  // --- Sync 3D & Lab Configurations to Booking Form ---
  const selectedConfigInput = document.getElementById('selectedConfigInput');

  function syncToBooking(source) {
    if (!selectedConfigInput) return;
    if (source === 'studio') {
      selectedConfigInput.value = getStudioSummaryText();
    } else if (source === 'lab') {
      selectedConfigInput.value = getLabSummaryText();
    } else {
      selectedConfigInput.value = `${getStudioSummaryText()} ＋ ${getLabSummaryText()}`;
    }
    showToast('已將您的配置帶入預約表單！');
  }

  document.getElementById('sendStudioToBookingBtn')?.addEventListener('click', () => {
    syncToBooking('studio');
    document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth' });
  });

  document.getElementById('sendLabToBookingBtn')?.addEventListener('click', () => {
    syncToBooking('lab');
    if (state.lab.activeTab === 'combinator') {
      const rwInput = document.getElementById('roomWidthInput');
      if (rwInput) rwInput.value = state.lab.roomWidthCm;
    }
    document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth' });
  });

  document.getElementById('syncLatestBtn')?.addEventListener('click', () => {
    syncToBooking('both');
  });

  // Quick Header / Hero "預約退租回收" trigger
  document.querySelectorAll('[data-booking-preset="return"]').forEach((el) => {
    el.addEventListener('click', () => {
      const returnRadio = document.querySelector('input[name="serviceType"][value*="退租回收"]');
      if (returnRadio) {
        returnRadio.checked = true;
        updateRadioPills();
      }
    });
  });

  // --- Booking Form & LocalStorage Persistence ---
  const STORAGE_KEY = 'dormnest_bookings_v1';
  const bookingForm = document.getElementById('bookingForm');
  const confirmationCard = document.getElementById('confirmationCard');

  function updateRadioPills() {
    document.querySelectorAll('#serviceTypePills .radio-pill').forEach((pill) => {
      const input = pill.querySelector('input');
      pill.classList.toggle('active', input.checked);
    });
  }

  document.querySelectorAll('#serviceTypePills input').forEach((input) => {
    input.addEventListener('change', updateRadioPills);
  });

  // Set default date = 2 days from today
  const visitDateInput = document.getElementById('visitDate');
  if (visitDateInput) {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    visitDateInput.value = `${yyyy}-${mm}-${dd}`;
    visitDateInput.min = new Date().toISOString().split('T')[0];
  }

  function loadBookings() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function saveBookings(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }

  function renderSavedBookings() {
    const listEl = document.getElementById('savedBookingsList');
    const clearBtn = document.getElementById('clearBookingsBtn');
    if (!listEl) return;

    const bookings = loadBookings();
    if (bookings.length === 0) {
      listEl.innerHTML = '<p class="empty-saved">尚無預約紀錄，填寫右側表單即可產生預約憑證。</p>';
      if (clearBtn) clearBtn.hidden = true;
      return;
    }

    if (clearBtn) clearBtn.hidden = false;
    listEl.innerHTML = bookings.map((b) => `
      <div class="saved-item">
        <div class="saved-item-head">
          <span>${b.refCode} · ${b.serviceType.split('（')[0]}</span>
          <span>${b.visitDate}</span>
        </div>
        <div>${b.campusStation} ｜ ${b.visitorName}</div>
        <div style="color:#555963;margin-top:2px;">配置：${b.selectedConfig}</div>
      </div>
    `).join('');
  }

  document.getElementById('clearBookingsBtn')?.addEventListener('click', () => {
    saveBookings([]);
    renderSavedBookings();
    showToast('已清除本機預約紀錄');
  });

  renderSavedBookings();

  function validateBookingForm() {
    let valid = true;
    const checks = [
      { id: 'visitorName', msg: '請填寫姓名或稱呼' },
      { id: 'visitorContact', msg: '請填寫手機號碼或 LINE ID 以便聯繫' },
      {
        id: 'visitorEmail',
        msg: '請輸入有效的 Email 格式',
        fn: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
      },
      { id: 'visitDate', msg: '請選擇希望預約的日期' }
    ];

    checks.forEach((c) => {
      const input = document.getElementById(c.id);
      const err = document.getElementById(`err-${c.id}`);
      const val = (input?.value || '').trim();
      const ok = c.fn ? c.fn(val) : val.length > 0;
      if (!ok) {
        valid = false;
        input?.classList.add('invalid');
        if (err) err.textContent = c.msg;
      } else {
        input?.classList.remove('invalid');
        if (err) err.textContent = '';
      }
    });

    return valid;
  }

  let latestBookingObj = null;

  bookingForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validateBookingForm()) {
      showToast('請檢查紅框標示的必填欄位');
      return;
    }

    const fd = new FormData(bookingForm);
    const refNum = Math.floor(1000 + Math.random() * 9000);
    const record = {
      refCode: `#DN-2026-${refNum}`,
      createdAt: new Date().toISOString(),
      serviceType: fd.get('serviceType'),
      selectedConfig: fd.get('selectedConfig'),
      visitorName: fd.get('visitorName').trim(),
      visitorContact: fd.get('visitorContact').trim(),
      visitorEmail: fd.get('visitorEmail').trim(),
      campusStation: fd.get('campusStation'),
      visitDate: fd.get('visitDate'),
      visitSlot: fd.get('visitSlot'),
      gradePref: fd.get('gradePref'),
      roomWidth: fd.get('roomWidth') ? `${fd.get('roomWidth')} cm` : '未指定',
      rentalTerm: fd.get('rentalTerm'),
      visitNotes: (fd.get('visitNotes') || '').trim() || '無'
    };

    latestBookingObj = record;
    const all = loadBookings();
    all.unshift(record);
    saveBookings(all.slice(0, 8));
    renderSavedBookings();

    // Render confirmation card
    document.getElementById('confRefCode').textContent = record.refCode;
    document.getElementById('confBodyDetails').innerHTML = `
      <div class="conf-row"><span>預約項目</span><strong>${record.serviceType}</strong></div>
      <div class="conf-row"><span>看件據點</span><strong>${record.campusStation}</strong></div>
      <div class="conf-row"><span>預約時間</span><strong>${record.visitDate} · ${record.visitSlot}</strong></div>
      <div class="conf-row"><span>預約人</span><strong>${record.visitorName} (${record.visitorContact})</strong></div>
      <div class="conf-row"><span>感興趣配置</span><strong>${record.selectedConfig}</strong></div>
      <div class="conf-row"><span>分級與租期</span><strong>${record.gradePref} / ${record.rentalTerm}</strong></div>
      <div class="conf-row"><span>空間寬度與備註</span><strong>${record.roomWidth} ｜ ${record.visitNotes}</strong></div>
    `;

    bookingForm.hidden = true;
    confirmationCard.hidden = false;
    showToast(`預約完成！編號 ${record.refCode}`);
  });

  document.getElementById('newBookingBtn')?.addEventListener('click', () => {
    confirmationCard.hidden = true;
    bookingForm.hidden = false;
  });

  document.getElementById('copyBookingBtn')?.addEventListener('click', async () => {
    if (!latestBookingObj) return;
    const r = latestBookingObj;
    const text = [
      `【DormNest 預約看家具憑證 ${r.refCode}】`,
      `預約項目：${r.serviceType}`,
      `看件據點：${r.campusStation}`,
      `預約時間：${r.visitDate} ${r.visitSlot}`,
      `預約人：${r.visitorName} (${r.visitorContact} / ${r.visitorEmail})`,
      `家具配置：${r.selectedConfig}`,
      `分級租期：${r.gradePref} · ${r.rentalTerm}`,
      `空間備註：${r.roomWidth} ｜ ${r.visitNotes}`
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      showToast('已複製預約摘要到剪貼簿！');
    } catch {
      showToast('複製失敗，請改用下載預約憑證');
    }
  });

  document.getElementById('downloadBookingBtn')?.addEventListener('click', () => {
    if (!latestBookingObj) return;
    const blob = new Blob([JSON.stringify(latestBookingObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dormnest-booking-${latestBookingObj.refCode.replace('#', '')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已下載預約憑證檔案');
  });
})();
