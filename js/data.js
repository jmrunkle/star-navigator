function makeFacts(op, pairs, hintFn) {
  return pairs.map(([a, b]) => {
    const ans = op === '+' ? a + b : a * b;
    return { a, b, op, ans, hint: hintFn(a, b, ans) };
  });
}

function range(start, end) {
  const out = [];
  for (let i = start; i <= end; i++) out.push(i);
  return out;
}

export const ADDITION_STAGES = [
  {
    id: 'add-0-1',
    track: 'addition',
    level: 1,
    title: 'Spark Neighbor (+0, +1)',
    trickName: 'Same or next number',
    facts: [
      ...makeFacts('+', range(0, 10).flatMap(n => n === 0 ? [[0, 0]] : [[n, 0], [0, n]]), (a, b) => {
        const other = a === 0 ? b : a;
        return `Adding 0 leaves ${other} the same`;
      }),
      ...makeFacts('+', range(1, 10).flatMap(n => n === 1 ? [[1, 1]] : [[n, 1], [1, n]]), (a, b) => {
        const other = a === 1 ? b : a;
        return `One step after ${other}`;
      })
    ]
  },
  {
    id: 'add-2',
    track: 'addition',
    level: 2,
    title: 'Skip Hop (+2)',
    trickName: 'Jump by 2s',
    facts: makeFacts('+', range(0, 10).flatMap(n => n === 2 ? [[2, 2]] : [[n, 2], [2, n]]), (a, b) => {
      const other = a === 2 ? b : a;
      return `Hop 2 past ${other}`;
    })
  },
  {
    id: 'add-doubles',
    track: 'addition',
    level: 3,
    title: 'Twin Stars (Doubles)',
    trickName: 'n + n anchors',
    facts: makeFacts('+', range(1, 10).map(n => [n, n]), a => `Double ${a}`)
  },
  {
    id: 'add-near-doubles',
    track: 'addition',
    level: 4,
    title: 'Near Twins (Doubles +1)',
    trickName: 'Double the smaller, add 1',
    facts: makeFacts('+', range(1, 9).flatMap(n => [[n, n + 1], [n + 1, n]]), (a, b) => {
      const s = Math.min(a, b);
      return `(${s} + ${s}) + 1 = ${s * 2} + 1`;
    })
  },
  {
    id: 'add-make-10',
    track: 'addition',
    level: 5,
    title: 'Make 10 Friends',
    trickName: 'Pairs that total 10',
    facts: makeFacts('+', range(0, 10).map(n => [n, 10 - n]), (a, b) => `${a} and ${b} make 10`)
  },
  {
    id: 'add-10',
    track: 'addition',
    level: 6,
    title: 'Solar Ten (+10)',
    trickName: 'Put a 1 in the tens place',
    facts: makeFacts('+', range(1, 10).flatMap(n => [[10, n], [n, 10]]), (a, b) => {
      const other = a === 10 ? b : a;
      return `10 and ${other} ones = ${10 + other}`;
    })
  },
  {
    id: 'add-9',
    track: 'addition',
    level: 7,
    title: 'The 9s Bridge (+9)',
    trickName: 'Add 10, minus 1',
    facts: makeFacts('+', range(2, 10).flatMap(n => [[9, n], [n, 9]]), (a, b) => {
      const other = a === 9 ? b : a;
      return `10 + ${other} − 1 = ${10 + other} − 1`;
    })
  },
  {
    id: 'add-8-bridge',
    track: 'addition',
    level: 8,
    title: 'Supernova Bridge (+8 & +7)',
    trickName: 'Fill to 10, then add leftovers',
    facts: makeFacts('+', [
      [8, 3], [3, 8], [8, 4], [4, 8], [8, 5], [5, 8], [8, 6], [6, 8], [8, 7],
      [7, 4], [4, 7], [7, 5], [5, 7], [7, 6], [6, 5]
    ], (a, b) => {
      const big = Math.max(a, b);
      const small = Math.min(a, b);
      const need = 10 - big;
      return `Move ${need} to ${big} → 10 + ${small - need}`;
    })
  },
  {
    id: 'add-3-4-5-6',
    track: 'addition',
    level: 9,
    title: 'Mid-Belt Mix (+3, +4, +5, +6)',
    trickName: 'Count on or use doubles + 2',
    facts: makeFacts('+', [
      [3, 5], [5, 3], [3, 6], [6, 3], [3, 7], [7, 3], [3, 8], [8, 3],
      [4, 5], [5, 4], [4, 6], [6, 4], [4, 7], [7, 4], [4, 8], [8, 4],
      [5, 7], [7, 5], [6, 8], [8, 6]
    ], (a, b) => {
      const small = Math.min(a, b);
      const big = Math.max(a, b);
      if (big - small === 2) {
        return `(${small} + ${small}) + 2 = ${small * 2} + 2`;
      }
      return `Start at ${big}, count on ${small}`;
    })
  }
];

export const MULTIPLICATION_STAGES = [
  {
    id: 'mult-0-1',
    track: 'multiplication',
    level: 1,
    title: 'Zero Ray & Mirror (×0, ×1)',
    trickName: '×0 is 0; ×1 stays the same',
    facts: [
      ...makeFacts('×', range(0, 12).map(n => [n, 0]), () => 'Anything × 0 is 0'),
      ...makeFacts('×', range(1, 12).map(n => [n, 1]), a => `${a} × 1 stays ${a}`)
    ]
  },
  {
    id: 'mult-2',
    track: 'multiplication',
    level: 2,
    title: 'Binary Stars (×2)',
    trickName: 'Just double it',
    facts: makeFacts('×', range(1, 12).flatMap(n => [[2, n], [n, 2]]), (a, b) => {
      const n = a === 2 ? b : a;
      return `${n} + ${n}`;
    })
  },
  {
    id: 'mult-10',
    track: 'multiplication',
    level: 3,
    title: 'Warp Ten (×10)',
    trickName: 'Append a zero',
    facts: makeFacts('×', range(1, 12).flatMap(n => [[10, n], [n, 10]]), (a, b) => {
      const n = a === 10 ? b : a;
      return `${n} tens = ${n}0`;
    })
  },
  {
    id: 'mult-5',
    track: 'multiplication',
    level: 4,
    title: 'Half-Warp (×5)',
    trickName: 'Half of ×10 (ends in 0 or 5)',
    facts: makeFacts('×', range(1, 12).flatMap(n => [[5, n], [n, 5]]), (a, b) => {
      const n = a === 5 ? b : a;
      return `Half of ${n * 10}`;
    })
  },
  {
    id: 'mult-4',
    track: 'multiplication',
    level: 5,
    title: 'Double-Double (×4)',
    trickName: 'Double, then double again',
    facts: makeFacts('×', range(1, 12).flatMap(n => [[4, n], [n, 4]]), (a, b) => {
      const n = a === 4 ? b : a;
      return `Double ${n} (${n * 2}), double again`;
    })
  },
  {
    id: 'mult-9',
    track: 'multiplication',
    level: 6,
    title: 'The 9s Nebula (×9)',
    trickName: '×10 minus one group',
    facts: makeFacts('×', range(1, 12).flatMap(n => [[9, n], [n, 9]]), (a, b) => {
      const n = a === 9 ? b : a;
      return `${n * 10} − ${n}`;
    })
  },
  {
    id: 'mult-3',
    track: 'multiplication',
    level: 7,
    title: 'Tri-Star (×3)',
    trickName: 'Double + one more group',
    facts: makeFacts('×', range(1, 12).flatMap(n => [[3, n], [n, 3]]), (a, b) => {
      const n = a === 3 ? b : a;
      return `(${n} × 2) + ${n} = ${n * 2} + ${n}`;
    })
  },
  {
    id: 'mult-6-7-8',
    track: 'multiplication',
    level: 8,
    title: 'Deep Core (×6, ×7, ×8)',
    trickName: 'Break apart using ×5',
    facts: makeFacts('×', [
      [6, 6], [6, 7], [6, 8], [7, 6], [8, 6],
      [7, 7], [7, 8], [8, 7], [8, 8]
    ], (a, b) => `(5 × ${b}) + (${a - 5} × ${b}) = ${5 * b} + ${(a - 5) * b}`)
  },
  {
    id: 'mult-11-12',
    track: 'multiplication',
    level: 9,
    title: 'Outer Rim (×11, ×12)',
    trickName: '×10 plus ×1 or ×2',
    facts: makeFacts('×', [
      ...range(2, 12).map(n => [11, n]),
      ...range(2, 12).map(n => [12, n])
    ], (a, b) => a === 11 ? `${b * 10} + ${b}` : `${b * 10} + ${b * 2}`)
  }
];

export const ALL_TRACKS = {
  addition: ADDITION_STAGES,
  multiplication: MULTIPLICATION_STAGES
};