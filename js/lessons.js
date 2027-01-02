function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeStarCluster(count, dotClass = 'cyan', maxPerRow = 5) {
  const wrap = el('div', 'star-cluster');
  wrap.style.gridTemplateColumns = `repeat(${Math.min(Math.max(count, 1), maxPerRow)}, 18px)`;
  for (let i = 0; i < count; i++) {
    wrap.appendChild(el('span', `star-dot ${dotClass}`));
  }
  return wrap;
}

function makeEquationBadge(text, accent = '') {
  return el('div', `visual-eq-badge${accent ? ' ' + accent : ''}`, text);
}

function makeFlowArrow(label) {
  const box = el('div', 'flow-arrow');
  if (label) box.appendChild(el('span', 'flow-arrow-label', label));
  box.appendChild(el('span', 'flow-arrow-glyph', '→'));
  return box;
}

function buildSvgNumberLine({ min, max, start, hops, land, hideLandLabel = false }) {
  const count = max - min + 1;
  const width = 460;
  const height = 104;
  const padX = 32;
  const stepX = count > 1 ? (width - padX * 2) / (count - 1) : 0;
  const baseY = 68;
  const xOf = n => padX + (n - min) * stepX;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('class', 'numline-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    hideLandLabel
      ? `Number line starting at ${start}`
      : `Number line from ${min} to ${max} jumping from ${start} to ${land}`
  );

  const line = document.createElementNS(ns, 'line');
  line.setAttribute('x1', String(padX - 10));
  line.setAttribute('y1', String(baseY));
  line.setAttribute('x2', String(width - padX + 10));
  line.setAttribute('y2', String(baseY));
  line.setAttribute('class', 'nl-axis');
  svg.appendChild(line);

  hops.forEach(hop => {
    const x1 = xOf(hop.from);
    const x2 = xOf(hop.to);
    const midX = (x1 + x2) / 2;
    const arcHeight = hop.arcHeight || 34;
    const ctrlY = baseY - arcHeight;

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', `M ${x1} ${baseY - 12} Q ${midX} ${ctrlY} ${x2} ${baseY - 12}`);
    path.setAttribute('class', `nl-arc ${hop.tone || 'cyan'}`);
    svg.appendChild(path);

    const arrowDir = x2 >= x1 ? -1 : 1;
    const tipY = baseY - 12;
    const arrow = document.createElementNS(ns, 'polygon');
    arrow.setAttribute(
      'points',
      `${x2},${tipY} ${x2 + arrowDir * 7},${tipY - 7} ${x2 + arrowDir * 2},${tipY - 11}`
    );
    arrow.setAttribute('class', `nl-arrowhead ${hop.tone || 'cyan'}`);
    svg.appendChild(arrow);

    if (hop.label) {
      const lbl = document.createElementNS(ns, 'text');
      lbl.setAttribute('x', String(midX));
      lbl.setAttribute('y', String(Math.max(14, ctrlY + 10)));
      lbl.setAttribute('text-anchor', 'middle');
      lbl.setAttribute('class', `nl-hop-label ${hop.tone || 'cyan'}`);
      lbl.textContent = hop.label;
      svg.appendChild(lbl);
    }
  });

  for (let n = min; n <= max; n++) {
    const cx = xOf(n);
    const isStart = n === start;
    const isLand = n === land;

    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('cx', String(cx));
    dot.setAttribute('cy', String(baseY));
    dot.setAttribute('r', isStart || isLand ? '8' : '4.5');
    dot.setAttribute(
      'class',
      `nl-dot${isStart ? ' is-start' : ''}${isLand ? ' is-land' : ''}`
    );
    svg.appendChild(dot);

    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', String(cx));
    txt.setAttribute('y', String(baseY + 24));
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute(
      'class',
      `nl-num${isStart ? ' is-start' : ''}${isLand ? ' is-land' : ''}`
    );
    txt.textContent = hideLandLabel && isLand ? '?' : String(n);
    svg.appendChild(txt);
  }

  return svg;
}

function renderAddZero(ex, { hideAnswer = false } = {}) {
  const n = ex.a === 0 ? ex.b : ex.a;
  const row = el('div', 'visual-pod-row');

  const leftPod = el('div', 'star-pod');
  leftPod.appendChild(el('span', 'pod-label', `${n} star${n === 1 ? '' : 's'}`));
  leftPod.appendChild(makeStarCluster(n, 'cyan'));

  const op = el('span', 'visual-op', '+');

  const zeroPod = el('div', 'star-pod pod-empty');
  zeroPod.appendChild(el('span', 'pod-label gold', '+ 0'));
  zeroPod.appendChild(el('span', 'pod-empty-text', 'Nothing added'));

  const eq = el('span', 'visual-op', '=');

  const resultPod = el('div', 'star-pod pod-result');
  resultPod.appendChild(el('span', 'pod-label green', hideAnswer ? 'Same amount!' : `Still ${n}`));
  resultPod.appendChild(makeStarCluster(n, 'cyan'));

  row.append(leftPod, op, zeroPod, eq, resultPod);
  return row;
}

function renderAddOne(ex, { hideAnswer = false } = {}) {
  const other = ex.a === 1 ? ex.b : ex.a;
  const wrap = el('div', 'visual-stack');
  const min = Math.max(0, other - 1);
  const max = other + 2;
  wrap.appendChild(
    buildSvgNumberLine({
      min,
      max,
      start: other,
      land: other + 1,
      hideLandLabel: hideAnswer,
      hops: [{ from: other, to: other + 1, label: '+1 (next number)', tone: 'gold', arcHeight: 42 }]
    })
  );
  wrap.appendChild(
    makeEquationBadge(
      hideAnswer
        ? `${ex.a} + ${ex.b} = ? (right after ${other})`
        : `${ex.a} + ${ex.b} = ${other + 1} (right after ${other})`
    )
  );
  return wrap;
}

function renderHopTwo(ex, { hideAnswer = false } = {}) {
  const other = ex.a === 2 ? ex.b : ex.a;
  const wrap = el('div', 'visual-stack');
  const min = Math.max(0, other);
  const max = other + 3;
  wrap.appendChild(
    buildSvgNumberLine({
      min,
      max,
      start: other,
      land: other + 2,
      hideLandLabel: hideAnswer,
      hops: [
        { from: other, to: other + 1, label: '+1', tone: 'cyan', arcHeight: 28 },
        { from: other + 1, to: other + 2, label: '+1', tone: 'cyan', arcHeight: 28 },
        { from: other, to: other + 2, label: 'Hop +2', tone: 'gold', arcHeight: 58 }
      ]
    })
  );
  wrap.appendChild(
    makeEquationBadge(
      hideAnswer ? `${other} → ${other + 1} → ?` : `${other} → ${other + 1} → ${other + 2}`,
      'gold'
    )
  );
  return wrap;
}

function renderDoubles(ex, { hideAnswer = false } = {}) {
  const n = ex.a;
  const wrap = el('div', 'visual-stack');

  const row = el('div', 'visual-pod-row');
  const leftPod = el('div', 'star-pod');
  leftPod.appendChild(el('span', 'pod-label', `Group 1: ${n}`));
  leftPod.appendChild(makeStarCluster(n, 'cyan'));

  const mirror = el('div', 'mirror-divider');
  mirror.appendChild(el('span', 'mirror-tag', 'TWIN'));

  const rightPod = el('div', 'star-pod');
  rightPod.appendChild(el('span', 'pod-label', `Group 2: ${n}`));
  rightPod.appendChild(makeStarCluster(n, 'cyan'));

  const eq = el('span', 'visual-op', '=');
  const ans = makeEquationBadge(hideAnswer ? '?' : `${n * 2}`, 'gold');

  row.append(leftPod, mirror, rightPod, eq, ans);
  wrap.appendChild(row);

  if (!hideAnswer) {
    const strip = el('div', 'doubles-strip');
    for (let i = 1; i <= 10; i++) {
      const chip = el('span', `double-chip${i === n ? ' active' : ''}`, `${i}+${i}=${i * 2}`);
      strip.appendChild(chip);
    }
    wrap.appendChild(strip);
  }
  return wrap;
}

function renderAlignedTwins(s, extraCount, { hideAnswer = false } = {}) {
  const wrap = el('div', 'visual-stack');
  const frame = el('div', 'twins-align-box');

  const twinBlock = el('div', 'twin-pair-box');
  twinBlock.appendChild(el('div', 'twin-box-tag', `Twin Double: ${s} + ${s} = ${s * 2}`));

  const row1 = el('div', 'twin-star-row');
  for (let i = 0; i < s; i++) row1.appendChild(el('span', 'star-dot cyan'));
  const row2 = el('div', 'twin-star-row');
  for (let i = 0; i < s; i++) row2.appendChild(el('span', 'star-dot cyan'));

  twinBlock.append(row1, row2);
  frame.appendChild(twinBlock);

  const extraBox = el('div', 'extra-star-box');
  extraBox.appendChild(el('div', 'extra-tag', `+ ${extraCount} extra`));
  const extraDots = el('div', 'twin-star-row');
  for (let i = 0; i < extraCount; i++) extraDots.appendChild(el('span', 'star-dot gold'));
  extraBox.appendChild(extraDots);

  frame.appendChild(extraBox);
  wrap.appendChild(frame);
  wrap.appendChild(
    makeEquationBadge(
      hideAnswer
        ? `(${s} + ${s}) + ${extraCount} = ${s * 2} + ${extraCount} = ?`
        : `(${s} + ${s}) + ${extraCount} = ${s * 2} + ${extraCount} = ${s * 2 + extraCount}`,
      'gold'
    )
  );
  return wrap;
}

function renderMakeTen(ex, onSelectExample, allExamples, { hideAnswer = false } = {}) {
  const a = ex.a;
  const b = ex.b;
  const wrap = el('div', 'visual-stack');

  const cluster = el('div', 'make10-cluster');
  cluster.appendChild(el('div', 'make10-header', 'Full Cluster of 10'));

  const grid = el('div', 'make10-frame');
  for (let i = 0; i < 10; i++) {
    const cell = el('div', `make10-cell ${i < a ? 'group-a' : 'group-b'}`);
    cell.textContent = i < a ? '★' : '✦';
    grid.appendChild(cell);
  }
  cluster.appendChild(grid);

  const groupsRow = el('div', 'make10-groups');
  groupsRow.appendChild(el('span', 'make10-pill cyan', `${a} cyan stars`));
  groupsRow.appendChild(el('span', 'visual-op small', '+'));
  groupsRow.appendChild(el('span', 'make10-pill gold', `${b} gold stars`));
  groupsRow.appendChild(el('span', 'visual-op small', '='));
  groupsRow.appendChild(el('span', 'make10-pill green', hideAnswer ? '? total' : '10 total'));
  cluster.appendChild(groupsRow);

  wrap.appendChild(cluster);

  if (!hideAnswer && allExamples && onSelectExample) {
    const bar = el('div', 'make10-friends-bar');
    bar.appendChild(el('span', 'friends-label', 'Try another Make-10 pair:'));
    allExamples.forEach((item, idx) => {
      const btn = el(
        'button',
        `friend-chip${item.a === a && item.b === b ? ' active' : ''}`,
        `${item.a} + ${item.b}`
      );
      btn.type = 'button';
      btn.addEventListener('click', () => onSelectExample(idx));
      bar.appendChild(btn);
    });
    wrap.appendChild(bar);
  }

  return wrap;
}

function renderMakeTenPartner(ex, onSelectExample, allExamples, { hideAnswer = false } = {}) {
  const a = ex.a;
  const total = ex.b || 10;
  const partner = total - a;
  const wrap = el('div', 'visual-stack');

  const cluster = el('div', 'make10-cluster');
  cluster.appendChild(el('div', 'make10-header', hideAnswer ? 'Fill the Cluster of 10' : 'Full Cluster of 10'));

  const grid = el('div', 'make10-frame');
  for (let i = 0; i < total; i++) {
    if (i < a) {
      const cell = el('div', 'make10-cell group-a');
      cell.textContent = '★';
      grid.appendChild(cell);
    } else if (hideAnswer) {
      const cell = el('div', 'make10-cell group-missing');
      cell.textContent = '';
      grid.appendChild(cell);
    } else {
      const cell = el('div', 'make10-cell group-b');
      cell.textContent = '✦';
      grid.appendChild(cell);
    }
  }
  cluster.appendChild(grid);

  const groupsRow = el('div', 'make10-groups');
  groupsRow.appendChild(el('span', 'make10-pill cyan', `${a} star${a === 1 ? '' : 's'} filled`));
  groupsRow.appendChild(el('span', 'visual-op small', '+'));
  groupsRow.appendChild(
    el(
      'span',
      'make10-pill gold',
      hideAnswer ? '? empty slots' : `${partner} partner star${partner === 1 ? '' : 's'}`
    )
  );
  groupsRow.appendChild(el('span', 'visual-op small', '='));
  groupsRow.appendChild(el('span', 'make10-pill green', '10 total'));
  cluster.appendChild(groupsRow);

  wrap.appendChild(cluster);

  if (!hideAnswer) {
    wrap.appendChild(makeEquationBadge(`${a} + ${partner} = 10 (partner is ${partner})`, 'gold'));
    if (allExamples && onSelectExample) {
      const bar = el('div', 'make10-friends-bar');
      bar.appendChild(el('span', 'friends-label', 'Try another Make-10 partner:'));
      allExamples.forEach((item, idx) => {
        const btn = el(
          'button',
          `friend-chip${item.a === a ? ' active' : ''}`,
          item.label || `${item.a} + ? = 10`
        );
        btn.type = 'button';
        btn.addEventListener('click', () => onSelectExample(idx));
        bar.appendChild(btn);
      });
      wrap.appendChild(bar);
    }
  }

  return wrap;
}

function renderAddTen(ex, { hideAnswer = false } = {}) {
  const other = ex.a === 10 ? ex.b : ex.a;
  const wrap = el('div', 'visual-stack');
  const flow = el('div', 'pv-flow');

  const tenBlock = el('div', 'star-pod');
  tenBlock.appendChild(el('span', 'pod-label', '1 full group of 10'));
  tenBlock.appendChild(makeStarCluster(10, 'cyan', 5));

  const plus = el('span', 'visual-op', '+');

  const onesBlock = el('div', 'star-pod');
  onesBlock.appendChild(
    el('span', 'pod-label gold', other === 10 ? '1 more group of 10' : `${other} extra ones`)
  );
  onesBlock.appendChild(makeStarCluster(other, 'gold', 5));

  const arrow = makeFlowArrow('Place Value');

  const pvBoxes = el('div', 'pv-boxes');
  const total = 10 + other;
  const tensDigit = Math.floor(total / 10);
  const onesDigit = total % 10;

  const tensCol = el('div', 'pv-box tens');
  tensCol.appendChild(el('span', 'pv-col-label', 'Tens'));
  tensCol.appendChild(el('strong', 'pv-digit', hideAnswer ? '?' : String(tensDigit)));

  const onesCol = el('div', 'pv-box ones');
  onesCol.appendChild(el('span', 'pv-col-label', 'Ones'));
  onesCol.appendChild(el('strong', 'pv-digit', hideAnswer ? '?' : String(onesDigit)));

  pvBoxes.append(tensCol, onesCol);
  flow.append(tenBlock, plus, onesBlock, arrow, pvBoxes);
  wrap.appendChild(flow);
  wrap.appendChild(makeEquationBadge(hideAnswer ? `10 + ${other} = ?` : `10 + ${other} = ${total}`, 'gold'));
  return wrap;
}

function renderAddNine(ex, { hideAnswer = false } = {}) {
  const other = ex.a === 9 ? ex.b : ex.a;
  const wrap = el('div', 'visual-stack');

  const frameHint = el('div', 'nine-frame-row');
  const frame = el('div', 'ten-frame compact');
  for (let i = 0; i < 10; i++) {
    const cell = el('div', 'tf-cell');
    if (i < 9) cell.classList.add('tf-dot-a');
    else cell.classList.add('tf-slot-almost');
    frame.appendChild(cell);
  }
  frameHint.appendChild(frame);
  frameHint.appendChild(el('span', 'nine-callout', '9 is just 1 short of 10!'));
  wrap.appendChild(frameHint);

  const min = other;
  const max = other + 10;
  wrap.appendChild(
    buildSvgNumberLine({
      min,
      max,
      start: other,
      land: other + 9,
      hideLandLabel: hideAnswer,
      hops: [
        { from: other, to: other + 10, label: '+10 (easy jump!)', tone: 'cyan', arcHeight: 54 },
        { from: other + 10, to: other + 9, label: '−1', tone: 'gold', arcHeight: 30 }
      ]
    })
  );

  wrap.appendChild(
    makeEquationBadge(
      hideAnswer
        ? `${other} + 10 = ${other + 10}, then − 1 = ?`
        : `${other} + 10 = ${other + 10}, then − 1 = ${other + 9}`,
      'gold'
    )
  );
  return wrap;
}

function renderBridgeTen(ex, { hideAnswer = false } = {}) {
  const big = Math.max(ex.a, ex.b);
  const small = Math.min(ex.a, ex.b);
  const need = 10 - big;
  const leftover = small - need;
  const wrap = el('div', 'visual-stack');

  const flow = el('div', 'bridge-flow');

  const beforeBox = el('div', 'bridge-stage');
  beforeBox.appendChild(el('div', 'bridge-stage-label', `Before: ${big} + ${small}`));
  const beforeFrames = el('div', 'ten-frames compact');

  const f1Before = el('div', 'ten-frame compact');
  for (let i = 0; i < 10; i++) {
    const c = el('div', 'tf-cell');
    if (i < big) c.classList.add('tf-dot-a');
    else c.classList.add('tf-slot-need');
    f1Before.appendChild(c);
  }
  const f2Before = el('div', 'ten-frame compact');
  for (let i = 0; i < 10; i++) {
    const c = el('div', 'tf-cell');
    if (i < small) {
      c.classList.add('tf-dot-b');
      if (i >= leftover) c.classList.add('tf-moving');
    }
    f2Before.appendChild(c);
  }
  beforeFrames.append(f1Before, f2Before);
  beforeBox.appendChild(beforeFrames);

  const arrow = makeFlowArrow(`Move ${need} to fill 10`);

  const afterBox = el('div', 'bridge-stage');
  afterBox.appendChild(
    el(
      'div',
      'bridge-stage-label green',
      hideAnswer ? `After: 10 + ${leftover} = ?` : `After: 10 + ${leftover} = ${big + small}`
    )
  );
  const afterFrames = el('div', 'ten-frames compact');

  const f1After = el('div', 'ten-frame compact');
  for (let i = 0; i < 10; i++) {
    const c = el('div', 'tf-cell');
    c.classList.add(i < big ? 'tf-dot-a' : 'tf-dot-b');
    f1After.appendChild(c);
  }
  const f2After = el('div', 'ten-frame compact');
  for (let i = 0; i < 10; i++) {
    const c = el('div', 'tf-cell');
    if (i < leftover) c.classList.add('tf-dot-b');
    f2After.appendChild(c);
  }
  afterFrames.append(f1After, f2After);
  afterBox.appendChild(afterFrames);

  flow.append(beforeBox, arrow, afterBox);
  wrap.appendChild(flow);
  return wrap;
}

function renderCountOn(ex, { hideAnswer = false } = {}) {
  const big = Math.max(ex.a, ex.b);
  const small = Math.min(ex.a, ex.b);
  const total = big + small;
  const wrap = el('div', 'visual-stack');

  if (ex.a < ex.b) {
    wrap.appendChild(
      makeEquationBadge(`Flip to start bigger: ${ex.a} + ${ex.b} → ${big} + ${small}`, 'cyan')
    );
  }

  const hops = [];
  for (let i = 0; i < small; i++) {
    hops.push({
      from: big + i,
      to: big + i + 1,
      label: '+1',
      tone: i === small - 1 ? 'gold' : 'cyan',
      arcHeight: 30
    });
  }

  wrap.appendChild(
    buildSvgNumberLine({
      min: big,
      max: total,
      start: big,
      land: total,
      hideLandLabel: hideAnswer,
      hops
    })
  );
  wrap.appendChild(
    makeEquationBadge(
      hideAnswer ? `Start at ${big}, count up ${small} → ?` : `Start at ${big}, count up ${small} → ${total}`,
      'gold'
    )
  );
  return wrap;
}

function renderMultZero(ex, { hideAnswer = false } = {}) {
  const n = ex.a === 0 ? ex.b : ex.a;
  const wrap = el('div', 'visual-stack');
  const row = el('div', 'zero-wipe-row');

  const struckPod = el('div', 'star-pod zero-struck-pod');
  struckPod.appendChild(el('span', 'pod-label', `${n} × 0`));
  struckPod.appendChild(n > 0 ? makeStarCluster(Math.min(n, 12), 'cyan', 6) : el('span', 'pod-empty-text', '0'));
  const ray = el('div', 'zero-strike-ray');
  ray.appendChild(el('span', 'zero-ray-tag', '× 0 WIPES OUT!'));
  struckPod.appendChild(ray);

  const arrow = makeFlowArrow('0 groups');

  const zeroResult = el('div', 'star-pod pod-empty zero-result-pod');
  zeroResult.appendChild(el('span', 'zero-big', hideAnswer ? '?' : '0'));
  zeroResult.appendChild(el('span', 'pod-empty-text', 'Nothing left!'));

  row.append(struckPod, arrow, zeroResult);
  wrap.appendChild(row);
  return wrap;
}

function renderMultOne(ex, { hideAnswer = false } = {}) {
  const n = ex.a === 1 ? ex.b : ex.a;
  const wrap = el('div', 'visual-stack');
  const row = el('div', 'visual-pod-row');

  const leftPod = el('div', 'star-pod');
  leftPod.appendChild(el('span', 'pod-label', `Start: ${n}`));
  leftPod.appendChild(makeStarCluster(n, 'cyan', 6));

  const mirror = el('div', 'mirror-divider');
  mirror.appendChild(el('span', 'mirror-tag', '× 1 MIRROR'));

  const rightPod = el('div', 'star-pod pod-result');
  rightPod.appendChild(el('span', 'pod-label green', hideAnswer ? 'Same number!' : `Stays ${n}`));
  rightPod.appendChild(makeStarCluster(n, 'cyan', 6));

  row.append(leftPod, mirror, rightPod);
  wrap.appendChild(row);
  return wrap;
}

function renderMultTwo(ex, { hideAnswer = false } = {}) {
  const n = ex.a === 2 ? ex.b : ex.a;
  const wrap = el('div', 'visual-stack');
  const row = el('div', 'visual-pod-row');

  const pod1 = el('div', 'star-pod');
  pod1.appendChild(el('span', 'pod-label', `Group 1 (${n})`));
  pod1.appendChild(makeStarCluster(n, 'cyan', 6));

  const plus = el('span', 'visual-op', '+');

  const pod2 = el('div', 'star-pod');
  pod2.appendChild(el('span', 'pod-label gold', `Group 2 (${n})`));
  pod2.appendChild(makeStarCluster(n, 'gold', 6));

  const eq = el('span', 'visual-op', '=');
  const res = makeEquationBadge(hideAnswer ? '?' : `${n * 2}`, 'gold');

  row.append(pod1, plus, pod2, eq, res);
  wrap.appendChild(row);
  return wrap;
}

function renderMultTen(ex, { hideAnswer = false } = {}) {
  const n = ex.a === 10 ? ex.b : ex.a;
  const digits = String(n).split('');
  const wrap = el('div', 'visual-stack');

  const shiftRow = el('div', 'warp-shift-row');

  const before = el('div', 'pv-boxes');
  if (digits.length === 2) {
    const t = el('div', 'pv-box tens');
    t.append(el('span', 'pv-col-label', 'Tens'), el('strong', 'pv-digit', digits[0]));
    const o = el('div', 'pv-box ones');
    o.append(el('span', 'pv-col-label', 'Ones'), el('strong', 'pv-digit', digits[1]));
    before.append(t, o);
  } else {
    const o = el('div', 'pv-box ones');
    o.append(el('span', 'pv-col-label', 'Ones'), el('strong', 'pv-digit', digits[0]));
    before.append(o);
  }

  const arrow = makeFlowArrow('× 10 shifts left');

  const after = el('div', 'pv-boxes');
  if (digits.length === 2) {
    const h = el('div', 'pv-box hundreds');
    h.append(el('span', 'pv-col-label', 'Hundreds'), el('strong', 'pv-digit', hideAnswer ? '?' : digits[0]));
    const t = el('div', 'pv-box tens');
    t.append(el('span', 'pv-col-label', 'Tens'), el('strong', 'pv-digit', hideAnswer ? '?' : digits[1]));
    after.append(h, t);
  } else {
    const t = el('div', 'pv-box tens');
    t.append(el('span', 'pv-col-label', 'Tens'), el('strong', 'pv-digit', hideAnswer ? '?' : digits[0]));
    after.append(t);
  }
  const newZero = el('div', 'pv-box zero-snap');
  newZero.append(el('span', 'pv-col-label', 'Ones'), el('strong', 'pv-digit gold', '0'));
  after.append(newZero);

  shiftRow.append(before, arrow, after);
  wrap.appendChild(shiftRow);

  const bars = el('div', 'ten-bars-row');
  for (let i = 0; i < n; i++) {
    bars.appendChild(el('span', 'ten-bar-pill', '10'));
  }
  wrap.appendChild(bars);
  wrap.appendChild(
    makeEquationBadge(
      hideAnswer ? `${n} × 10 = ? (${n} tens)` : `${n} × 10 = ${n * 10} (${n} tens)`,
      'gold'
    )
  );
  return wrap;
}

function makeTenBars(count, pillClass = '', label = '10') {
  const row = el('div', 'ten-bars-row');
  for (let i = 0; i < count; i++) {
    row.appendChild(el('span', `ten-bar-pill${pillClass ? ' ' + pillClass : ''}`, label));
  }
  return row;
}

function renderHalfEven(ex, { hideAnswer = false } = {}) {
  const a = ex.a;
  const half = a / 2;
  const wrap = el('div', 'visual-stack');

  const flow = el('div', 'half-warp-flow');

  const startCard = el('div', 'half-grid-card step-ten');
  startCard.appendChild(el('div', 'half-stage-tag cyan', `Start: ${a}`));
  startCard.appendChild(el('div', 'half-stage-sub', hideAnswer ? 'Split into 2 equal rows' : `Two equal rows of ${half}`));
  const startBox = el('div', 'full-ten-box');
  startBox.appendChild(makeDotGrid(2, half, 'cyan', true));
  startCard.appendChild(startBox);

  const splitCard = el('div', 'half-grid-card step-half');
  splitCard.appendChild(el('div', 'half-stage-tag gold', hideAnswer ? `${a} ÷ 2 = ?` : `${a} ÷ 2 = ${half}`));

  const splitStack = el('div', 'half-twin-split');

  const keepSide = el('div', 'half-side keep');
  keepSide.appendChild(el('div', 'half-side-label gold', hideAnswer ? 'Keep 1 twin row' : `Keep 1 twin: ${half}`));
  keepSide.appendChild(makeDotGrid(1, half, 'gold', true));

  const cutLine = el('div', 'half-h-cut-line');
  cutLine.appendChild(el('span', 'cut-badge', '✂ Half'));

  const cutSide = el('div', 'half-side cut');
  cutSide.appendChild(el('div', 'half-side-label muted', hideAnswer ? 'Other half' : `Other half: ${half}`));
  cutSide.appendChild(makeDotGrid(1, half, 'dimmed', true));

  splitStack.append(keepSide, cutLine, cutSide);
  splitCard.appendChild(splitStack);

  flow.append(startCard, makeFlowArrow('✂ Split in half'), splitCard);
  wrap.appendChild(flow);

  if (!hideAnswer) {
    const strip = el('div', 'doubles-strip');
    for (let i = 1; i <= 12; i++) {
      const val = i * 2;
      strip.appendChild(el('span', `double-chip${val === a ? ' active' : ''}`, `${val}→${i}`));
    }
    wrap.appendChild(strip);
    wrap.appendChild(makeEquationBadge(`Because ${half} + ${half} = ${a}, ${a} ÷ 2 = ${half}`, 'gold'));
  }
  return wrap;
}

function renderHalfTenEven(ex, { hideAnswer = false } = {}) {
  const a = ex.a;
  const tens = a / 10;
  const halfTens = tens / 2;
  const ans = a / 2;
  const wrap = el('div', 'visual-stack');

  const flow = el('div', 'half-warp-flow');

  const startCard = el('div', 'half-grid-card step-ten');
  startCard.appendChild(el('div', 'half-stage-tag cyan', `${a} = ${tens} tens`));
  startCard.appendChild(makeTenBars(tens));

  const splitCard = el('div', 'half-grid-card step-half');
  splitCard.appendChild(el('div', 'half-stage-tag gold', hideAnswer ? `${a} ÷ 2 = ?` : `${a} ÷ 2 = ${ans}`));

  const sides = el('div', 'half-grid-sides');
  const keepSide = el('div', 'half-side keep');
  keepSide.appendChild(el('div', 'half-side-label gold', hideAnswer ? `Keep ${halfTens} tens` : `Keep ${halfTens} tens = ${ans}`));
  keepSide.appendChild(makeTenBars(halfTens, 'gold'));

  const cutLine = el('div', 'half-cut-line');
  cutLine.appendChild(el('span', 'cut-badge', '✂ Half'));

  const cutSide = el('div', 'half-side cut');
  cutSide.appendChild(el('div', 'half-side-label muted', `Cut ${halfTens} tens`));
  cutSide.appendChild(makeTenBars(halfTens, 'dimmed'));

  sides.append(keepSide, cutLine, cutSide);
  splitCard.appendChild(sides);

  flow.append(startCard, makeFlowArrow('✂ Split bars in half'), splitCard);
  wrap.appendChild(flow);
  wrap.appendChild(
    makeEquationBadge(
      hideAnswer ? `Half of ${tens} tens → ${a} ÷ 2 = ?` : `Half of ${tens} is ${halfTens} → ${a} ÷ 2 = ${ans}`,
      'gold'
    )
  );
  return wrap;
}

function renderHalfTenOdd(ex, { hideAnswer = false } = {}) {
  const a = ex.a;
  const lowerEven = a - 10;
  const lowerTens = lowerEven / 10;
  const ans = a / 2;
  const wrap = el('div', 'visual-stack');

  const flow = el('div', 'half-warp-flow');

  const startCard = el('div', 'half-grid-card step-ten');
  startCard.appendChild(el('div', 'half-stage-tag cyan', a === 10 ? 'Split 10' : `Split ${a} = ${lowerEven} + 10`));
  const startBars = makeTenBars(lowerTens);
  startBars.appendChild(el('span', 'ten-bar-pill extra-ten', '10'));
  startCard.appendChild(startBars);

  const splitCard = el('div', 'half-grid-card step-half');
  splitCard.appendChild(el('div', 'half-stage-tag gold', hideAnswer ? `${a} ÷ 2 = ?` : `${a} ÷ 2 = ${ans}`));

  const sides = el('div', 'half-grid-sides');
  const keepSide = el('div', 'half-side keep');
  keepSide.appendChild(el('div', 'half-side-label gold', hideAnswer ? 'Keep this half' : `Keep ${ans}`));
  const keepBars = makeTenBars(lowerTens / 2, 'gold');
  keepBars.appendChild(el('span', 'ten-bar-pill half-five', '5'));
  keepSide.appendChild(keepBars);

  const cutLine = el('div', 'half-cut-line');
  cutLine.appendChild(el('span', 'cut-badge', '✂ Half'));

  const cutSide = el('div', 'half-side cut');
  cutSide.appendChild(el('div', 'half-side-label muted', hideAnswer ? 'Cut away' : `Cut ${ans}`));
  const cutBars = makeTenBars(lowerTens / 2, 'dimmed');
  cutBars.appendChild(el('span', 'ten-bar-pill dimmed', '5'));
  cutSide.appendChild(cutBars);

  sides.append(keepSide, cutLine, cutSide);
  splitCard.appendChild(sides);

  flow.append(startCard, makeFlowArrow('✂ Halve each part'), splitCard);
  wrap.appendChild(flow);
  wrap.appendChild(
    makeEquationBadge(
      hideAnswer
        ? (a === 10 ? '10 splits into 5 + 5 → ?' : `Half of ${lowerEven} + Half of 10 → ?`)
        : (a === 10
          ? '10 splits into 5 + 5 → 10 ÷ 2 = 5'
          : `Half of ${lowerEven} (${lowerEven / 2}) + Half of 10 (5) → ${a} ÷ 2 = ${ans}`),
      'gold'
    )
  );
  return wrap;
}

function makeDotGrid(rows, cols, dotClass, compact = false) {
  const grid = el('div', `mini-array-grid${compact ? ' compact' : ''}`);
  const size = compact ? 11 : 13;
  grid.style.gridTemplateColumns = `repeat(${cols}, ${size}px)`;
  const fullClass = `mini-dot${compact ? ' compact' : ''} ${dotClass}`;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) grid.appendChild(el('span', fullClass));
  }
  return grid;
}

function renderMultFive(ex, { hideAnswer = false } = {}) {
  const n = ex.a === 5 ? ex.b : ex.a;
  const tenAns = n * 10;
  const fiveAns = n * 5;
  const wrap = el('div', 'visual-stack');

  const warpFlow = el('div', 'half-warp-flow');

  const stepTenCard = el('div', 'half-grid-card step-ten');
  stepTenCard.appendChild(el('div', 'half-stage-tag cyan', 'Step 1: Multiply by 10'));
  stepTenCard.appendChild(el('div', 'half-stage-eq', `${n} × 10 = ${tenAns}`));
  stepTenCard.appendChild(el('div', 'half-stage-sub', `${n} rows of 10`));
  const fullTenBox = el('div', 'full-ten-box');
  fullTenBox.appendChild(makeDotGrid(n, 10, 'cyan', true));
  stepTenCard.appendChild(fullTenBox);

  const stepHalfCard = el('div', 'half-grid-card step-half');
  stepHalfCard.appendChild(el('div', 'half-stage-tag gold', 'Step 2: Cut in Half'));
  stepHalfCard.appendChild(el('div', 'half-stage-eq gold', hideAnswer ? `${n} × 5 = ?` : `${n} × 5 = ${fiveAns}`));

  const sides = el('div', 'half-grid-sides');

  const leftHalf = el('div', 'half-side keep');
  leftHalf.appendChild(el('div', 'half-side-label gold', hideAnswer ? 'Keep 5 across' : `Keep 5 across (${fiveAns})`));
  leftHalf.appendChild(makeDotGrid(n, 5, 'gold', true));

  const cutLine = el('div', 'half-cut-line');
  cutLine.appendChild(el('span', 'cut-badge', '✂ Half'));

  const rightHalf = el('div', 'half-side cut');
  rightHalf.appendChild(el('div', 'half-side-label muted', 'Cut 5 across'));
  rightHalf.appendChild(makeDotGrid(n, 5, 'dimmed', true));

  sides.append(leftHalf, cutLine, rightHalf);
  stepHalfCard.appendChild(sides);

  warpFlow.append(stepTenCard, makeFlowArrow('✂ Cut in half (÷ 2)'), stepHalfCard);
  wrap.appendChild(warpFlow);

  const flow = el('div', 'cascade-flow');
  flow.appendChild(makeEquationBadge(`${n} × 10 = ${tenAns}`, 'cyan'));
  flow.appendChild(makeFlowArrow('Half (÷ 2)'));
  flow.appendChild(makeEquationBadge(hideAnswer ? `${n} × 5 = ?` : `${n} × 5 = ${fiveAns}`, 'gold'));
  wrap.appendChild(flow);
  return wrap;
}

function renderMultFour(ex, { hideAnswer = false } = {}) {
  const n = ex.a === 4 ? ex.b : ex.a;
  const wrap = el('div', 'visual-stack');
  const flow = el('div', 'cascade-flow');

  const step1 = el('div', 'cascade-stage');
  step1.appendChild(el('span', 'cascade-tag', `1× (${n})`));
  step1.appendChild(makeStarCluster(Math.min(n, 12), 'cyan', 6));

  const step2 = el('div', 'cascade-stage');
  step2.appendChild(el('span', 'cascade-tag cyan', `×2 = ${n * 2}`));
  const twoGroups = el('div', 'cascade-mini-groups');
  twoGroups.append(el('span', 'group-pill cyan', String(n)), el('span', 'group-pill cyan', String(n)));
  step2.appendChild(twoGroups);

  const step3 = el('div', 'cascade-stage highlight');
  step3.appendChild(el('span', 'cascade-tag gold', hideAnswer ? '×4 = ?' : `×4 = ${n * 4}`));
  const fourGroups = el('div', 'cascade-mini-groups');
  fourGroups.append(
    el('span', 'group-pill gold', String(n * 2)),
    el('span', 'group-pill gold', String(n * 2))
  );
  step3.appendChild(fourGroups);

  flow.append(step1, makeFlowArrow('Double'), step2, makeFlowArrow('Double again'), step3);
  wrap.appendChild(flow);
  return wrap;
}

function renderMultNine(ex, { hideAnswer = false } = {}) {
  const n = ex.a === 9 ? ex.b : ex.a;
  const wrap = el('div', 'visual-stack');

  const arrayBox = el('div', 'nine-array-box');
  for (let r = 0; r < 10; r++) {
    const rowEl = el('div', `nine-array-row${r === 9 ? ' row-struck' : ''}`);
    for (let c = 0; c < n; c++) {
      rowEl.appendChild(el('span', `mini-dot ${r === 9 ? 'struck' : 'cyan'}`));
    }
    if (r === 9) {
      rowEl.appendChild(el('span', 'row-remove-tag', `− 1 group of ${n}`));
    }
    arrayBox.appendChild(rowEl);
  }
  wrap.appendChild(arrayBox);

  const flow = el('div', 'cascade-flow');
  flow.appendChild(makeEquationBadge(`10 × ${n} = ${n * 10}`, 'cyan'));
  flow.appendChild(makeFlowArrow(`Take away ${n}`));
  flow.appendChild(makeEquationBadge(hideAnswer ? `9 × ${n} = ?` : `9 × ${n} = ${n * 9}`, 'gold'));
  wrap.appendChild(flow);
  return wrap;
}

function renderMultNineDigit(ex, { hideAnswer = false } = {}) {
  const n = ex.a === 9 ? ex.b : ex.a;
  const tens = n - 1;
  const ones = 9 - tens;
  const wrap = el('div', 'visual-stack');

  const flow = el('div', 'digit-trick-boxes');

  const tensBox = el('div', 'pv-box tens digit-card');
  tensBox.appendChild(el('span', 'pv-col-label', 'Tens Digit'));
  tensBox.appendChild(el('strong', 'pv-digit', hideAnswer ? `${n} − 1` : String(tens)));
  tensBox.appendChild(el('span', 'digit-sub', hideAnswer ? 'One less than ' + n : `${n} − 1 = ${tens}`));

  const plus = el('span', 'visual-op small', '→');

  const onesBox = el('div', 'pv-box ones digit-card');
  onesBox.appendChild(el('span', 'pv-col-label', 'Ones Digit'));
  onesBox.appendChild(el('strong', 'pv-digit gold', hideAnswer ? '?' : String(ones)));
  onesBox.appendChild(
    el(
      'span',
      'digit-sub',
      hideAnswer ? `Adds to 9 with (${n} − 1)` : `${tens} + ${ones} = 9 (friend of ${n})`
    )
  );

  flow.append(tensBox, plus, onesBox);
  wrap.appendChild(flow);

  wrap.appendChild(
    makeEquationBadge(
      hideAnswer ? `9 × ${n} = ?` : `9 × ${n} = ${9 * n}  (${tens} + ${ones} = 9)`,
      'gold'
    )
  );

  if (!hideAnswer) {
    const strip = el('div', 'doubles-strip');
    for (let i = 2; i <= 9; i++) {
      strip.appendChild(el('span', `double-chip${i === n ? ' active' : ''}`, `9×${i}=${9 * i}`));
    }
    wrap.appendChild(strip);
  }
  return wrap;
}

function renderMultElevenDigit(ex, { hideAnswer = false } = {}) {
  const n = ex.a === 11 ? ex.b : ex.a;
  const wrap = el('div', 'visual-stack');

  const flow = el('div', 'digit-trick-boxes');
  const left = el('div', 'pv-box tens digit-card');
  left.append(
    el('span', 'pv-col-label', 'Tens (10 × ' + n + ')'),
    el('strong', 'pv-digit', hideAnswer ? '?' : String(n))
  );
  const right = el('div', 'pv-box ones digit-card');
  right.append(
    el('span', 'pv-col-label', 'Ones (1 × ' + n + ')'),
    el('strong', 'pv-digit gold', hideAnswer ? '?' : String(n))
  );
  flow.append(left, right);
  wrap.appendChild(flow);

  wrap.appendChild(
    makeEquationBadge(
      hideAnswer
        ? `Repeat the digit ${n} twice → 11 × ${n} = ?`
        : `Repeat the digit ${n} twice → 11 × ${n} = ${n * 11}`,
      'gold'
    )
  );
  return wrap;
}

function renderMultFiveEvenOdd(ex, { hideAnswer = false } = {}) {
  const n = ex.a === 5 ? ex.b : ex.a;
  const isEven = n % 2 === 0;
  const wrap = el('div', 'visual-stack');
  const flow = el('div', 'cascade-flow');

  const start = el('div', 'cascade-stage');
  start.append(el('span', 'cascade-tag cyan', isEven ? 'Even' : 'Odd'), el('strong', 'pv-digit', String(n)));

  if (isEven) {
    const halved = el('div', 'cascade-stage');
    halved.append(el('span', 'cascade-tag', 'Half'), el('strong', 'pv-digit', String(n / 2)));
    const end = el('div', 'cascade-stage highlight');
    end.append(el('span', 'cascade-tag gold', 'Add 0'), el('strong', 'pv-digit gold', hideAnswer ? '?' : String(n * 5)));
    flow.append(start, makeFlowArrow('÷ 2'), halved, makeFlowArrow('Put 0 at end'), end);
  } else {
    const even = n - 1;
    const stepEven = el('div', 'cascade-stage');
    stepEven.append(el('span', 'cascade-tag', 'Even'), el('strong', 'pv-digit', String(even)));
    const halved = el('div', 'cascade-stage');
    halved.append(el('span', 'cascade-tag', 'Half'), el('strong', 'pv-digit', String(even / 2)));
    const end = el('div', 'cascade-stage highlight');
    end.append(el('span', 'cascade-tag gold', 'End in 5'), el('strong', 'pv-digit gold', hideAnswer ? '?' : String(n * 5)));
    flow.append(start, makeFlowArrow('− 1'), stepEven, makeFlowArrow('÷ 2'), halved, makeFlowArrow('Put 5 at end'), end);
  }

  wrap.appendChild(flow);
  return wrap;
}

function renderMultSixEven(ex, { hideAnswer = false } = {}) {
  const n = ex.a === 6 ? ex.b : ex.a;
  const half = n / 2;
  const wrap = el('div', 'visual-stack');

  const flow = el('div', 'digit-trick-boxes');
  const tensBox = el('div', 'pv-box tens digit-card');
  tensBox.append(
    el('span', 'pv-col-label', `Tens (half of ${n})`),
    el('strong', 'pv-digit', hideAnswer ? '?' : String(half))
  );
  const onesBox = el('div', 'pv-box ones digit-card');
  onesBox.append(
    el('span', 'pv-col-label', 'Ones (same digit)'),
    el('strong', 'pv-digit gold', hideAnswer ? '?' : String(n))
  );
  flow.append(tensBox, onesBox);
  wrap.appendChild(flow);

  wrap.appendChild(
    makeEquationBadge(
      hideAnswer ? `6 × ${n} = ?  (half of ${n}, then ${n})` : `6 × ${n} = ${6 * n}  (${half} tens + ${n} ones)`,
      'gold'
    )
  );
  return wrap;
}

function renderMultSevenEight(ex, { hideAnswer = false } = {}) {
  const wrap = el('div', 'visual-stack');

  const banner = el('div', 'seq-5678-banner');
  const left = el('span', 'seq-pill gold', hideAnswer ? '?, ?' : '5, 6');
  const eq = el('span', 'visual-op small', '=');
  const right = el('span', 'seq-pill cyan', '7 × 8');
  banner.append(left, eq, right);
  wrap.appendChild(banner);
  wrap.appendChild(
    el(
      'div',
      'digit-sub',
      hideAnswer ? 'Say the count: “?, ?, 7, 8”!' : 'Easy memory rhyme: “5, 6, 7, 8” → 56 = 7 × 8!'
    )
  );

  wrap.appendChild(
    renderMultSplit(
      { a: 7, b: 8 },
      s => ({ partA: 5, partB: s.a - 5, other: s.b }),
      { hideAnswer }
    )
  );
  return wrap;
}

function renderMultSplit(ex, partAFn, { hideAnswer = false } = {}) {
  const { partA, partB, other } = partAFn(ex);
  const totalRows = partA + partB;
  const wrap = el('div', 'visual-stack');

  const splitWrap = el('div', 'split-demo-wrap');

  const grid = el('div', 'mini-array-grid');
  grid.style.gridTemplateColumns = `repeat(${other}, 13px)`;
  for (let r = 0; r < totalRows; r++) {
    const isB = r >= partA;
    for (let c = 0; c < other; c++) {
      grid.appendChild(el('span', `mini-dot ${isB ? 'gold' : 'cyan'}`));
    }
  }
  splitWrap.appendChild(grid);

  const partsRow = el('div', 'split-parts-row');
  const cardA = el('div', 'split-part-card cyan');
  cardA.textContent = `${partA} × ${other} = ${partA * other}`;
  const plus = el('span', 'visual-op small', '+');
  const cardB = el('div', 'split-part-card gold');
  cardB.textContent = `${partB} × ${other} = ${partB * other}`;
  const eq = el('span', 'visual-op small', '=');
  const cardTotal = el('div', 'split-part-card green');
  cardTotal.textContent = hideAnswer ? '?' : `${totalRows * other}`;

  partsRow.append(cardA, plus, cardB, eq, cardTotal);
  splitWrap.appendChild(partsRow);
  wrap.appendChild(splitWrap);
  return wrap;
}

export const LESSONS = {
  'add-0-1': {
    summary: 'Zero and one are the easiest numbers in the galaxy! Adding 0 changes nothing, and adding 1 simply steps forward to the very next number.',
    tricks: [
      {
        badge: 'Trick 1',
        title: 'Adding 0: Nothing Changes',
        rule: 'Adding 0 means adding zero new stars. Whatever number you start with stays exactly the same.',
        visualType: 'addZero',
        examples: [
          { a: 6, b: 0 },
          { a: 4, b: 0 },
          { a: 9, b: 0 },
          { a: 0, b: 7 }
        ],
        stepsFn: ex => {
          const other = ex.a === 0 ? ex.b : ex.a;
          return [
            { label: 'Step 1', text: `Start with ${other} star${other === 1 ? '' : 's'}.` },
            { label: 'Step 2', text: 'Adding 0 brings in zero new stars.' },
            { label: 'Answer', text: `You still have ${other}, so ${ex.a} + ${ex.b} = ${other}.` }
          ];
        }
      },
      {
        badge: 'Trick 2',
        title: 'Adding 1: Jump to the Next Number',
        rule: 'Adding 1 is the same as counting up one step. Just say the number that comes right after the bigger number.',
        visualType: 'addOne',
        examples: [
          { a: 5, b: 1 },
          { a: 8, b: 1 },
          { a: 1, b: 6 },
          { a: 9, b: 1 }
        ],
        stepsFn: ex => {
          const other = ex.a === 1 ? ex.b : ex.a;
          return [
            { label: 'Step 1', text: `Find ${other} on the number line.` },
            { label: 'Step 2', text: `Take 1 hop forward to the next number.` },
            { label: 'Answer', text: `Right after ${other} is ${other + 1}, so ${ex.a} + ${ex.b} = ${other + 1}.` }
          ];
        }
      }
    ]
  },

  'add-2': {
    summary: 'Adding 2 means skipping one number and landing two steps ahead — just like skip-counting by 2s!',
    tricks: [
      {
        badge: 'The Trick',
        title: 'Skip Hop: Count Up 2 Steps',
        rule: 'Start at the bigger number and hop forward 2 spaces on the number line. Even numbers hop to the next even number; odd numbers hop to the next odd number.',
        visualType: 'hopTwo',
        examples: [
          { a: 4, b: 2 },
          { a: 7, b: 2 },
          { a: 2, b: 6 },
          { a: 8, b: 2 }
        ],
        stepsFn: ex => {
          const other = ex.a === 2 ? ex.b : ex.a;
          return [
            { label: 'Step 1', text: `Start at ${other}.` },
            { label: 'Step 2', text: `Hop 1 step to ${other + 1}, then 1 more step to ${other + 2}.` },
            { label: 'Answer', text: `${ex.a} + ${ex.b} = ${other + 2}.` }
          ];
        }
      }
    ]
  },

  'add-doubles': {
    summary: 'Doubles are twin pairs where a number is added to itself. You already know 5 + 5 = 10 from Make-10 Friends — and you can use Make-10 to double bigger numbers too (like 8 + 8 = 10 + 6 = 16)!',
    tricks: [
      {
        badge: 'The Trick',
        title: 'Twin Stars: Two Equal Groups',
        rule: 'When both numbers are the same, picture two identical star clusters side by side. Notice every double gives an even number (2, 4, 6, 8, 10, 12, 14, 16, 18, 20).',
        visualType: 'doubles',
        examples: [
          { a: 3, b: 3 },
          { a: 5, b: 5 },
          { a: 7, b: 7 },
          { a: 8, b: 8 },
          { a: 9, b: 9 }
        ],
        stepsFn: ex => [
          { label: 'Step 1', text: `Build two matching groups of ${ex.a}.` },
          { label: 'Step 2', text: `Count by twos or remember the twin anchor: double ${ex.a} is ${ex.a * 2}.` },
          { label: 'Answer', text: `${ex.a} + ${ex.a} = ${ex.a * 2}.` }
        ]
      }
    ]
  },

  'add-near-doubles': {
    summary: 'When two numbers are neighbors (right next to each other, like 5 and 6 or 6 and 7), they are almost a twin double — just 1 extra star! For 5 + 6, lean straight on Make-10 (5 + 5 = 10, plus 1 = 11).',
    tricks: [
      {
        badge: 'The Trick',
        title: 'Doubles + 1: Double the Smaller, Then Add 1',
        rule: 'Whenever the two numbers are 1 apart, use the double of the smaller number as your anchor, then tack on 1 more star.',
        visualType: 'nearDoubles',
        examples: [
          { a: 4, b: 5 },
          { a: 6, b: 7 },
          { a: 7, b: 8 },
          { a: 8, b: 9 }
        ],
        stepsFn: ex => {
          const s = Math.min(ex.a, ex.b);
          return [
            { label: 'Step 1', text: `Find the smaller number: ${s}.` },
            { label: 'Step 2', text: `Double it: ${s} + ${s} = ${s * 2}.` },
            { label: 'Answer', text: `Add the 1 extra star: ${s * 2} + 1 = ${s * 2 + 1}.` }
          ];
        }
      }
    ]
  },

  'add-make-10': {
    summary: 'Make-10 Friends are the superpower of addition! Given one number, find its missing partner that fills the rest of the 10-cluster to unlock Doubles, +9, +8, +7, and more.',
    tricks: [
      {
        badge: 'The Trick',
        title: 'Make 10 Friends: Find the Missing Partner',
        rule: 'Picture a 10-star cluster with 10 slots arranged in two rows of 5. Fill in the stars you already have, then count the empty slots — that missing partner finishes 10!',
        tip: 'Tap the pairs below the frame to practice spotting each missing Make-10 partner!',
        visualType: 'makeTenPartner',
        examples: [
          { a: 7, b: 10, label: '7 + ? = 10' },
          { a: 6, b: 10, label: '6 + ? = 10' },
          { a: 8, b: 10, label: '8 + ? = 10' },
          { a: 5, b: 10, label: '5 + ? = 10' },
          { a: 3, b: 10, label: '3 + ? = 10' },
          { a: 9, b: 10, label: '9 + ? = 10' }
        ],
        stepsFn: ex => {
          const partner = 10 - ex.a;
          return [
            { label: 'Step 1', text: `Place ${ex.a} cyan star${ex.a === 1 ? '' : 's'} into the 10-cluster.` },
            { label: 'Step 2', text: `Spot the ${partner} empty slot${partner === 1 ? '' : 's'} left to finish the full cluster of 10.` },
            { label: 'Answer', text: `The missing partner is ${partner}: ${ex.a} + ${partner} = 10.` }
          ];
        }
      }
    ]
  },

  'add-10': {
    summary: 'Adding 10 is super fast because 10 fills the entire Tens place while the ones digit stays untouched.',
    tricks: [
      {
        badge: 'The Trick',
        title: 'Solar Ten: 1 Ten Plus Ones',
        rule: 'Keep the single-digit number in the Ones place and put a 1 in the Tens place in front of it (and 10 + 10 is two tens = 20).',
        visualType: 'addTen',
        examples: [
          { a: 10, b: 4 },
          { a: 10, b: 7 },
          { a: 6, b: 10 },
          { a: 10, b: 10 }
        ],
        stepsFn: ex => {
          const other = ex.a === 10 ? ex.b : ex.a;
          if (other === 10) {
            return [
              { label: 'Step 1', text: 'You have 1 ten plus 1 more ten.' },
              { label: 'Answer', text: '2 tens and 0 ones = 20.' }
            ];
          }
          return [
            { label: 'Step 1', text: `10 gives you 1 ten; ${other} gives you ${other} ones.` },
            { label: 'Step 2', text: `Put 1 in the Tens place and ${other} in the Ones place.` },
            { label: 'Answer', text: `${ex.a} + ${ex.b} = ${10 + other}.` }
          ];
        }
      }
    ]
  },

  'add-9': {
    summary: '9’s Make-10 friend is 1! Borrow 1 to fill 10 (leaving 10 + leftovers via Solar Ten), or jump forward an easy +10 and take 1 tiny step back.',
    tricks: [
      {
        badge: 'The Trick',
        title: 'The 9s Bridge: Add 10, Then Subtract 1',
        rule: 'Because 9 = 10 − 1, adding 9 is the same as adding 10 first (super easy!) and subtracting 1 from that answer.',
        tip: 'Notice the ones digit drops by 1! For example, 9 + 6 → 10 + 6 (16) − 1 = 15.',
        visualType: 'addNine',
        examples: [
          { a: 9, b: 5 },
          { a: 9, b: 7 },
          { a: 6, b: 9 },
          { a: 9, b: 8 }
        ],
        stepsFn: ex => {
          const other = ex.a === 9 ? ex.b : ex.a;
          return [
            { label: 'Step 1', text: `Pretend the 9 is a 10: ${other} + 10 = ${other + 10}.` },
            { label: 'Step 2', text: `Since 9 is 1 less than 10, subtract 1: ${other + 10} − 1.` },
            { label: 'Answer', text: `${ex.a} + ${ex.b} = ${other + 9}.` }
          ];
        }
      }
    ]
  },

  'add-8-bridge': {
    summary: 'Use your Make-10 Friends and Solar Ten! 8’s friend is 2 and 7’s friend is 3 — borrow just enough to fill 10, then add what is left over.',
    tricks: [
      {
        badge: 'The Trick',
        title: 'Supernova Bridge: Fill 10, Then Add Leftovers',
        rule: '8 needs 2 more to make 10 (and 7 needs 3 more to make 10). Slide those stars over from the smaller number to build 10, then add the leftover stars!',
        visualType: 'bridgeTen',
        examples: [
          { a: 8, b: 5 },
          { a: 8, b: 6 },
          { a: 7, b: 5 },
          { a: 7, b: 6 }
        ],
        stepsFn: ex => {
          const big = Math.max(ex.a, ex.b);
          const small = Math.min(ex.a, ex.b);
          const need = 10 - big;
          const left = small - need;
          return [
            { label: 'Step 1', text: `${big} needs ${need} more to make 10.` },
            { label: 'Step 2', text: `Take ${need} from ${small}, leaving ${left} behind.` },
            { label: 'Answer', text: `Now it is an easy 10 + ${left} = ${10 + left}!` }
          ];
        }
      }
    ]
  },

  'add-3-4-5-6': {
    summary: 'Spot your Make-10 Friends first (like 3+7 and 4+6)! For facts past 10, bridge through 10 using Make-10 Friends — and for smaller facts, use Doubles + 2 or start at the bigger number and count on.',
    tricks: [
      {
        badge: 'Trick 1',
        title: 'Start Bigger & Count On',
        rule: 'Addition works in any order! If the smaller number comes first (like 3 + 8), flip it in your head to 8 + 3 so you only have to count up 3 small steps.',
        visualType: 'countOn',
        examples: [
          { a: 3, b: 7 },
          { a: 4, b: 8 },
          { a: 3, b: 8 },
          { a: 4, b: 7 }
        ],
        stepsFn: ex => {
          const big = Math.max(ex.a, ex.b);
          const small = Math.min(ex.a, ex.b);
          return [
            { label: 'Step 1', text: `Start at the bigger number: ${big}.` },
            { label: 'Step 2', text: `Count up ${small} more steps from ${big}.` },
            { label: 'Answer', text: `${ex.a} + ${ex.b} = ${big + small}.` }
          ];
        }
      },
      {
        badge: 'Trick 2',
        title: 'Doubles + 2 (When Numbers Are 2 Apart)',
        rule: 'If the two numbers are 2 apart (like 5 + 7 or 6 + 8), double the smaller number and add 2 extra stars.',
        visualType: 'doublesPlusTwo',
        examples: [
          { a: 3, b: 5 },
          { a: 4, b: 6 },
          { a: 5, b: 7 },
          { a: 6, b: 8 }
        ],
        stepsFn: ex => {
          const s = Math.min(ex.a, ex.b);
          return [
            { label: 'Step 1', text: `Notice ${ex.a} and ${ex.b} are 2 apart.` },
            { label: 'Step 2', text: `Double the smaller number: ${s} + ${s} = ${s * 2}.` },
            { label: 'Answer', text: `Add 2 more: ${s * 2} + 2 = ${s * 2 + 2}.` }
          ];
        }
      }
    ]
  },

  'mult-0-1': {
    summary: 'Zero and One have special superpowers in multiplication: 0 wipes everything out to zero, while 1 acts like a mirror that keeps the number unchanged.',
    tricks: [
      {
        badge: 'Trick 1',
        title: 'Zero Ray: Multiplying by 0 Wipes Everything Out to 0',
        rule: 'Multiplying by 0 means you have 0 groups (or groups of 0). No matter how huge the other number is, zero groups always leaves 0!',
        visualType: 'multZero',
        examples: [
          { a: 6, b: 0 },
          { a: 9, b: 0 },
          { a: 12, b: 0 },
          { a: 0, b: 0 }
        ],
        stepsFn: ex => [
          { label: 'Step 1', text: `Look at ${ex.a} × 0 — that means ${ex.a} groups of nothing (or 0 groups).` },
          { label: 'Step 2', text: 'The × 0 ray wipes out all the stars.' },
          { label: 'Answer', text: `${ex.a} × 0 = 0 every single time.` }
        ]
      },
      {
        badge: 'Trick 2',
        title: 'Star Mirror: Multiplying by 1 Stays the Same',
        rule: 'Multiplying by 1 means you have just 1 group of that number. Like looking in a mirror, you get the exact same number back.',
        visualType: 'multOne',
        examples: [
          { a: 5, b: 1 },
          { a: 8, b: 1 },
          { a: 12, b: 1 }
        ],
        stepsFn: ex => {
          const other = ex.a === 1 ? ex.b : ex.a;
          return [
            { label: 'Step 1', text: `${other} × 1 means just 1 group of ${other}.` },
            { label: 'Answer', text: `Nothing changes: ${ex.a} × ${ex.b} = ${other}.` }
          ];
        }
      }
    ]
  },

  'mult-2': {
    summary: 'Multiplying by 2 is the exact same thing as doubling a number — just add the number to itself!',
    tricks: [
      {
        badge: 'The Trick',
        title: 'Binary Stars: Multiplying by 2 Means Double It',
        rule: '2 × a number means 2 equal groups of that number. Simply add the number to itself (n + n).',
        visualType: 'multTwo',
        examples: [
          { a: 2, b: 4 },
          { a: 2, b: 7 },
          { a: 9, b: 2 },
          { a: 12, b: 2 }
        ],
        stepsFn: ex => {
          const n = ex.a === 2 ? ex.b : ex.a;
          return [
            { label: 'Step 1', text: `2 × ${n} means two groups of ${n}.` },
            { label: 'Step 2', text: `Double ${n} by adding ${n} + ${n}.` },
            { label: 'Answer', text: `${ex.a} × ${ex.b} = ${n * 2}.` }
          ];
        }
      }
    ]
  },

  'mult-halves': {
    summary: 'Dividing by 2 (÷ 2) means taking half — the exact opposite of doubling (×2)! When you split an even number into two equal twin groups, one group is your answer.',
    tricks: [
      {
        badge: 'The Trick',
        title: 'Star Halves: Split Into Two Equal Twin Groups',
        rule: 'Ask yourself: "What number doubled makes this number?" That twin number is the half! For 22 and 24, split off 20 first (half of 20 is 10) and add half of the ones.',
        tip: 'Notice that every answer from 2 ÷ 2 up to 24 ÷ 2 is just 1 through 12 — the exact numbers you used in ×2!',
        visualType: 'halfEven',
        examples: [
          { a: 6, b: 2, label: '6 ÷ 2' },
          { a: 14, b: 2, label: '14 ÷ 2' },
          { a: 18, b: 2, label: '18 ÷ 2' },
          { a: 24, b: 2, label: '24 ÷ 2' }
        ],
        stepsFn: ex => {
          const half = ex.a / 2;
          if (ex.a > 20) {
            return [
              { label: 'Step 1', text: `Break ${ex.a} into 20 + ${ex.a - 20}.` },
              { label: 'Step 2', text: `Half of 20 is 10, and half of ${ex.a - 20} is ${(ex.a - 20) / 2}.` },
              { label: 'Answer', text: `10 + ${(ex.a - 20) / 2} = ${half}, so ${ex.a} ÷ 2 = ${half}.` }
            ];
          }
          return [
            { label: 'Step 1', text: `Arrange ${ex.a} stars into 2 equal rows.` },
            { label: 'Step 2', text: `Think of the matching double: ${half} + ${half} = ${ex.a}.` },
            { label: 'Answer', text: `Keep one row: ${ex.a} ÷ 2 = ${half}.` }
          ];
        }
      }
    ]
  },

  'mult-10': {
    summary: 'Multiplying any whole number by 10 shifts every digit one place to the left and drops a 0 in the Ones place.',
    tricks: [
      {
        badge: 'The Trick',
        title: 'Warp Ten: Slide Left and Place a 0 at the End',
        rule: 'When you multiply a number by 10, you get that many tens. Each digit moves one place-value column left, and a 0 fills the empty Ones place.',
        visualType: 'multTen',
        examples: [
          { a: 10, b: 4 },
          { a: 10, b: 7 },
          { a: 9, b: 10 },
          { a: 12, b: 10 }
        ],
        stepsFn: ex => {
          const n = ex.a === 10 ? ex.b : ex.a;
          return [
            { label: 'Step 1', text: `Take ${n} and shift it left into the Tens (making ${n} tens).` },
            { label: 'Step 2', text: `Place a 0 at the end: ${n} → ${n}0.` },
            { label: 'Answer', text: `${ex.a} × ${ex.b} = ${n * 10}.` }
          ];
        }
      }
    ]
  },

  'mult-half-10': {
    summary: 'Before tackling ×5, master cutting multiples of 10 in half! Even tens split cleanly into whole 10-bars, while odd tens split one extra 10 into 5 + 5.',
    tricks: [
      {
        badge: 'Trick 1',
        title: 'Even Tens (20, 40, 60, 80, 100, 120): Halve the Tens Digit',
        rule: 'When the number of tens is even, cut the tens digit in half using your Star Halves and keep the 0 at the end!',
        visualType: 'halfTenEven',
        examples: [
          { a: 40, b: 2, label: '40 ÷ 2' },
          { a: 60, b: 2, label: '60 ÷ 2' },
          { a: 80, b: 2, label: '80 ÷ 2' },
          { a: 120, b: 2, label: '120 ÷ 2' }
        ],
        stepsFn: ex => {
          const tens = ex.a / 10;
          const halfTens = tens / 2;
          return [
            { label: 'Step 1', text: `See ${ex.a} as ${tens} tens.` },
            { label: 'Step 2', text: `Take half of ${tens}: ${halfTens} tens.` },
            { label: 'Answer', text: `Keep the 0 at the end: ${ex.a} ÷ 2 = ${ex.a / 2}.` }
          ];
        }
      },
      {
        badge: 'Trick 2',
        title: 'Odd Tens (10, 30, 50, 70, 90, 110): Drop 10, Halve, Plus 5',
        rule: 'When the tens digit is odd, one 10-bar sits in the middle and splits into 5 + 5! Drop down 10 to an even ten, take half of it, then add 5.',
        tip: 'Every odd ten ends in 5 when halved: 10→5, 30→15, 50→25, 70→35, 90→45, 110→55!',
        visualType: 'halfTenOdd',
        examples: [
          { a: 10, b: 2, label: '10 ÷ 2' },
          { a: 30, b: 2, label: '30 ÷ 2' },
          { a: 70, b: 2, label: '70 ÷ 2' },
          { a: 110, b: 2, label: '110 ÷ 2' }
        ],
        stepsFn: ex => {
          if (ex.a === 10) {
            return [
              { label: 'Step 1', text: 'Split one 10-bar right down the middle.' },
              { label: 'Answer', text: '5 + 5 = 10, so 10 ÷ 2 = 5.' }
            ];
          }
          const lower = ex.a - 10;
          const lowerHalf = lower / 2;
          return [
            { label: 'Step 1', text: `Split ${ex.a} into ${lower} + 10.` },
            { label: 'Step 2', text: `Take half of ${lower} (${lowerHalf}) and half of 10 (5).` },
            { label: 'Answer', text: `${lowerHalf} + 5 = ${ex.a / 2}, so ${ex.a} ÷ 2 = ${ex.a / 2}.` }
          ];
        }
      }
    ]
  },

  'mult-5': {
    summary: 'Now put Warp Ten (×10) and Half-Tens together! Since 5 is half of 10, multiply by 10 first and cut it in half — or use the quick Even/Odd halving shortcut.',
    tricks: [
      {
        badge: 'Trick 1',
        title: 'Half-Warp: Multiply by 10, Then Cut in Half',
        rule: 'First multiply the number by 10 (just put a 0 at the end). Then slice that result right down the middle to take half! Every ×5 answer ends in 0 (for even numbers) or 5 (for odd numbers).',
        tip: 'Shortcut watch: for 5×1, 5×2, or 5×10, your earlier ×1, ×2, and ×10 tricks are even faster! For odd numbers like 7 × 5: 7 × 10 = 70 → half of 60 (30) + half of 10 (5) = 35.',
        visualType: 'multFive',
        examples: [
          { a: 5, b: 6 },
          { a: 5, b: 7 },
          { a: 5, b: 8 },
          { a: 9, b: 5 }
        ],
        stepsFn: ex => {
          const n = ex.a === 5 ? ex.b : ex.a;
          const tenAns = n * 10;
          const fiveAns = n * 5;
          if (n % 2 === 1) {
            const lowerTen = (n - 1) * 10;
            return [
              { label: 'Step 1', text: `Multiply by 10 first: ${n} × 10 = ${tenAns}.` },
              {
                label: 'Step 2',
                text: `Cut ${tenAns} in half: half of ${lowerTen} is ${lowerTen / 2}, plus half of 10 is 5.`
              },
              { label: 'Answer', text: `${lowerTen / 2} + 5 = ${fiveAns}, so ${ex.a} × ${ex.b} = ${fiveAns}.` }
            ];
          }
          return [
            { label: 'Step 1', text: `Multiply by 10 first: ${n} × 10 = ${tenAns}.` },
            { label: 'Step 2', text: `Take half of ${tenAns}: ${tenAns} ÷ 2 = ${fiveAns}.` },
            { label: 'Answer', text: `${ex.a} × ${ex.b} = ${fiveAns}.` }
          ];
        }
      },
      {
        badge: 'Trick 2',
        title: 'Quick Shortcut: Halve First (Even → 0, Odd → Drop 1, Halve, 5)',
        rule: 'Because you already know Star Halves: for an EVEN number, cut it in half and put a 0 at the end. For an ODD number, subtract 1 to make it even, cut that in half, and put a 5 at the end!',
        visualType: 'multFiveEvenOdd',
        examples: [
          { a: 5, b: 4 },
          { a: 5, b: 8 },
          { a: 5, b: 7 },
          { a: 9, b: 5 }
        ],
        stepsFn: ex => {
          const n = ex.a === 5 ? ex.b : ex.a;
          if (n % 2 === 0) {
            return [
              { label: 'Step 1', text: `${n} is even — cut it in half: ${n} ÷ 2 = ${n / 2}.` },
              { label: 'Answer', text: `Put a 0 at the end: ${n / 2}0.` }
            ];
          }
          const even = n - 1;
          return [
            { label: 'Step 1', text: `${n} is odd — drop 1 to ${even}.` },
            { label: 'Step 2', text: `Cut ${even} in half: ${even} ÷ 2 = ${even / 2}.` },
            { label: 'Answer', text: `Put a 5 at the end: ${even / 2}5.` }
          ];
        }
      }
    ]
  },

  'mult-4': {
    summary: '4 is just 2 × 2! That means you can multiply any number by 4 by doubling it twice in a row.',
    tricks: [
      {
        badge: 'The Trick',
        title: 'Double-Double: Double Once, Then Double Again',
        rule: 'First double the number to find ×2. Then double that new number one more time to get ×4.',
        tip: 'Shortcut watch: for 4×1, 4×2 (just double 4!), 4×5, or 4×10, use those faster earlier tricks instead of double-doubling.',
        visualType: 'multFour',
        examples: [
          { a: 4, b: 3 },
          { a: 4, b: 6 },
          { a: 7, b: 4 },
          { a: 9, b: 4 }
        ],
        stepsFn: ex => {
          const n = ex.a === 4 ? ex.b : ex.a;
          return [
            { label: 'Step 1', text: `Double ${n} once: ${n} + ${n} = ${n * 2}.` },
            { label: 'Step 2', text: `Double ${n * 2} again: ${n * 2} + ${n * 2} = ${n * 4}.` },
            { label: 'Answer', text: `${ex.a} × ${ex.b} = ${n * 4}.` }
          ];
        }
      }
    ]
  },

  'mult-9': {
    summary: 'Single-digit ×9 facts follow an awesome digit pattern! And for any number (including 11 and 12), ×10 minus one group always works.',
    tricks: [
      {
        badge: 'Trick 1',
        title: 'Single-Digit 9s Pattern (×9 for 2 through 9)',
        rule: 'Subtract 1 from the number to get the TENS digit. Then find the number that adds to the tens digit to make 9 — that gives the ONES digit! (Bonus: the ones digit is always the Make-10 friend of the number!)',
        tip: 'Check your answer: the two digits of every single-digit ×9 fact (18, 27, 36, 45, 54, 63, 72, 81) ALWAYS add up to 9!',
        visualType: 'multNineDigit',
        examples: [
          { a: 9, b: 3 },
          { a: 9, b: 4 },
          { a: 9, b: 7 },
          { a: 9, b: 8 }
        ],
        stepsFn: ex => {
          const n = ex.a === 9 ? ex.b : ex.a;
          const tens = n - 1;
          const ones = 9 - tens;
          return [
            { label: 'Step 1', text: `Tens digit = ${n} − 1 = ${tens}.` },
            { label: 'Step 2', text: `Ones digit = what makes 9 with ${tens}? (${tens} + ${ones} = 9).` },
            { label: 'Answer', text: `Put them together: 9 × ${n} = ${9 * n}.` }
          ];
        }
      },
      {
        badge: 'Trick 2',
        title: 'The 9s Nebula: Multiply by 10, Minus One Group (All Numbers)',
        rule: 'Start with 10 groups of the number (×10), then cross out 1 group of that number to leave 9 groups. Great backup and works for 9 × 12 too!',
        tip: 'Shortcut watch: for 9×1, 9×2, 9×5, 9×10, or 9×11 (repeat 9 twice!), your faster shortcuts apply.',
        visualType: 'multNine',
        examples: [
          { a: 9, b: 4 },
          { a: 9, b: 6 },
          { a: 7, b: 9 },
          { a: 9, b: 12 }
        ],
        stepsFn: ex => {
          const n = ex.a === 9 ? ex.b : ex.a;
          return [
            { label: 'Step 1', text: `Find 10 groups first: 10 × ${n} = ${n * 10}.` },
            { label: 'Step 2', text: `Subtract 1 group of ${n}: ${n * 10} − ${n} = ${n * 9}.` },
            { label: 'Answer', text: `${ex.a} × ${ex.b} = ${n * 9}.` }
          ];
        }
      }
    ]
  },

  'mult-3': {
    summary: '3 groups is just 2 groups (a double!) plus 1 more group.',
    tricks: [
      {
        badge: 'The Trick',
        title: 'Tri-Star: Double Plus One More Group',
        rule: 'Break 3 into 2 + 1. First double the number (×2), then add one more of that number.',
        tip: 'Shortcut watch: for 3×1, 3×2, 3×5, or 3×10, your earlier ×1, ×2, ×5, and ×10 tricks are even faster!',
        visualType: 'multSplit3',
        examples: [
          { a: 3, b: 4 },
          { a: 3, b: 6 },
          { a: 8, b: 3 },
          { a: 11, b: 3 }
        ],
        stepsFn: ex => {
          const n = ex.a === 3 ? ex.b : ex.a;
          return [
            { label: 'Step 1', text: `Double ${n} first: 2 × ${n} = ${n * 2}.` },
            { label: 'Step 2', text: `Add 1 more group of ${n}: ${n * 2} + ${n} = ${n * 3}.` },
            { label: 'Answer', text: `${ex.a} × ${ex.b} = ${n * 3}.` }
          ];
        }
      }
    ]
  },

  'mult-6-7-8': {
    summary: 'You can always break 6, 7, and 8 into a friendly ×5 group plus the leftover groups — plus learn two fun shortcuts for 7 × 8 and even ×6 facts!',
    tricks: [
      {
        badge: 'Trick 1',
        title: 'Break Apart Using Friendly ×5',
        rule: 'Split 6 into (5 + 1), 7 into (5 + 2), or 8 into (5 + 3). Multiply the 5-part and the leftover part separately, then add them together.',
        visualType: 'multSplit5',
        examples: [
          { a: 6, b: 7 },
          { a: 7, b: 7 },
          { a: 8, b: 6 },
          { a: 8, b: 8 }
        ],
        stepsFn: ex => {
          const extra = ex.a - 5;
          const p5 = 5 * ex.b;
          const pRest = extra * ex.b;
          return [
            { label: 'Step 1', text: `Split ${ex.a} into 5 + ${extra}.` },
            {
              label: 'Step 2',
              text: `Multiply each part by ${ex.b}: (5 × ${ex.b} = ${p5}) and (${extra} × ${ex.b} = ${pRest}).`
            },
            { label: 'Answer', text: `Add the two parts: ${p5} + ${pRest} = ${p5 + pRest}.` }
          ];
        }
      },
      {
        badge: 'Trick 2',
        title: 'Famous Sequence: “5, 6, 7, 8” → 56 = 7 × 8',
        rule: 'Whenever you see 7 × 8 (or 8 × 7), just count straight through 5, 6, 7, 8! The first two digits (56) equal the last two multiplied (7 × 8).',
        visualType: 'multSevenEight',
        examples: [
          { a: 7, b: 8, label: '7 × 8' },
          { a: 8, b: 7, label: '8 × 7' }
        ],
        stepsFn: () => [
          { label: 'Step 1', text: 'Count the four numbers in order: 5, 6, 7, 8.' },
          { label: 'Answer', text: '56 = 7 × 8!' }
        ]
      },
      {
        badge: 'Trick 3',
        title: 'Even ×6 Pattern (6 × 6 and 6 × 8)',
        rule: 'When multiplying 6 by an even digit (2, 4, 6, 8), put HALF of that digit in the tens place and the digit itself in the ones place!',
        visualType: 'multSixEven',
        examples: [
          { a: 6, b: 4 },
          { a: 6, b: 6 },
          { a: 6, b: 8 }
        ],
        stepsFn: ex => {
          const n = ex.a === 6 ? ex.b : ex.a;
          return [
            { label: 'Step 1', text: `Put half of ${n} (${n / 2}) in the Tens place.` },
            { label: 'Step 2', text: `Put ${n} itself in the Ones place.` },
            { label: 'Answer', text: `6 × ${n} = ${6 * n}.` }
          ];
        }
      }
    ]
  },

  'mult-11-12': {
    summary: 'For single-digit ×11 facts, just repeat the digit twice! For bigger ×11 facts (11×11, 11×12) and ×12 facts, split 11 into 10 + 1 or 12 into 10 + 2.',
    tricks: [
      {
        badge: 'Trick 1',
        title: 'Single-Digit ×11: Twin Digits (11 × 2 through 11 × 9)',
        rule: 'Because 10 × n puts n in the tens place and 1 × n puts n in the ones place, multiplying any single digit (2–9) by 11 simply repeats that digit twice!',
        tip: 'Shortcut watch: for 11×2, 11×5, or 11×10, your earlier ×2, ×5, and ×10 tricks are just as fast!',
        visualType: 'multElevenDigit',
        examples: [
          { a: 11, b: 3 },
          { a: 11, b: 6 },
          { a: 11, b: 7 },
          { a: 11, b: 9 }
        ],
        stepsFn: ex => {
          const n = ex.b;
          return [
            { label: 'Step 1', text: `${n} is a single digit (2 through 9).` },
            { label: 'Answer', text: `Repeat ${n} twice: 11 × ${n} = ${11 * n}.` }
          ];
        }
      },
      {
        badge: 'Trick 2',
        title: 'Big ×11 (11×11, 11×12): ×10 Plus ×1',
        rule: 'For two-digit numbers like 11 and 12, break 11 into 10 + 1. Multiply by 10, then add 1 more group of the number.',
        visualType: 'multSplit11',
        examples: [
          { a: 11, b: 11 },
          { a: 11, b: 12 }
        ],
        stepsFn: ex => {
          const p10 = 10 * ex.b;
          const p1 = ex.b;
          return [
            { label: 'Step 1', text: `Split 11 into 10 + 1.` },
            { label: 'Step 2', text: `10 × ${ex.b} = ${p10}, plus 1 × ${ex.b} = ${p1}.` },
            { label: 'Answer', text: `${p10} + ${p1} = ${p10 + p1}.` }
          ];
        }
      },
      {
        badge: 'Trick 3',
        title: '×12 Is Just ×10 Plus ×2',
        rule: 'Break 12 into 10 + 2. Multiply by 10, then add the double (×2) of the number.',
        visualType: 'multSplit12',
        examples: [
          { a: 12, b: 3 },
          { a: 12, b: 5 },
          { a: 12, b: 8 },
          { a: 12, b: 11 }
        ],
        stepsFn: ex => {
          const p10 = 10 * ex.b;
          const p2 = 2 * ex.b;
          return [
            { label: 'Step 1', text: `Split 12 into 10 + 2.` },
            { label: 'Step 2', text: `10 × ${ex.b} = ${p10}, plus 2 × ${ex.b} = ${p2}.` },
            { label: 'Answer', text: `${p10} + ${p2} = ${p10 + p2}.` }
          ];
        }
      }
    ]
  }
};

export function renderLessonVisual(visualType, example, onSelectExample, allExamples, options = {}) {
  switch (visualType) {
    case 'addZero':
      return renderAddZero(example, options);
    case 'addOne':
      return renderAddOne(example, options);
    case 'hopTwo':
      return renderHopTwo(example, options);
    case 'doubles':
      return renderDoubles(example, options);
    case 'nearDoubles': {
      const s = Math.min(example.a, example.b);
      return renderAlignedTwins(s, 1, options);
    }
    case 'makeTen':
      return renderMakeTen(example, onSelectExample, allExamples, options);
    case 'makeTenPartner':
      return renderMakeTenPartner(example, onSelectExample, allExamples, options);
    case 'addTen':
      return renderAddTen(example, options);
    case 'addNine':
      return renderAddNine(example, options);
    case 'bridgeTen':
      return renderBridgeTen(example, options);
    case 'countOn':
      return renderCountOn(example, options);
    case 'doublesPlusTwo': {
      const s = Math.min(example.a, example.b);
      return renderAlignedTwins(s, 2, options);
    }
    case 'multZero':
      return renderMultZero(example, options);
    case 'multOne':
      return renderMultOne(example, options);
    case 'multTwo':
      return renderMultTwo(example, options);
    case 'halfEven':
      return renderHalfEven(example, options);
    case 'multTen':
      return renderMultTen(example, options);
    case 'halfTenEven':
      return renderHalfTenEven(example, options);
    case 'halfTenOdd':
      return renderHalfTenOdd(example, options);
    case 'multFive':
      return renderMultFive(example, options);
    case 'multFour':
      return renderMultFour(example, options);
    case 'multNine':
      return renderMultNine(example, options);
    case 'multNineDigit':
      return renderMultNineDigit(example, options);
    case 'multElevenDigit':
      return renderMultElevenDigit(example, options);
    case 'multFiveEvenOdd':
      return renderMultFiveEvenOdd(example, options);
    case 'multSixEven':
      return renderMultSixEven(example, options);
    case 'multSevenEight':
      return renderMultSevenEight(example, options);
    case 'multSplit3':
      return renderMultSplit(example, ex => ({
        partA: 2,
        partB: 1,
        other: ex.a === 3 ? ex.b : ex.a
      }), options);
    case 'multSplit5':
      return renderMultSplit(example, ex => ({
        partA: 5,
        partB: ex.a - 5,
        other: ex.b
      }), options);
    case 'multSplit11':
      return renderMultSplit(example, ex => ({
        partA: 10,
        partB: 1,
        other: ex.b
      }), options);
    case 'multSplit12':
      return renderMultSplit(example, ex => ({
        partA: 10,
        partB: 2,
        other: ex.b
      }), options);
    default:
      return el('div', 'muted', 'Visual preview');
  }
}

export function renderPracticeVisual(visualType, fact) {
  return renderLessonVisual(visualType, fact, null, null, { hideAnswer: true });
}
