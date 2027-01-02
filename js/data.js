function makeFacts(op, pairs, hintFn, visualTypeFn) {
  return pairs.map(([a, b]) => {
    const ans = op === '+' ? a + b : op === 'make10' ? b - a : op === 'half' ? a / 2 : a * b;
    const visualType = typeof visualTypeFn === 'function' ? visualTypeFn(a, b, ans) : visualTypeFn;
    return { a, b, op, ans, hint: hintFn(a, b, ans), visualType };
  });
}

function range(start, end) {
  const out = [];
  for (let i = start; i <= end; i++) out.push(i);
  return out;
}

const ADD_ORDER = [
  'add-0-1', 'add-2', 'add-make-10', 'add-10',
  'add-doubles', 'add-near-doubles', 'add-9', 'add-8-bridge', 'add-3-4-5-6'
];

const MULT_ORDER = [
  'mult-0-1', 'mult-2', 'mult-halves', 'mult-10', 'mult-half-10',
  'mult-5', 'mult-4', 'mult-9', 'mult-3', 'mult-6-7-8', 'mult-11-12'
];

function resolveEasierAddition(stageId, a, b) {
  const idx = ADD_ORDER.indexOf(stageId);
  if (idx <= 0) return null;

  if (a === 0 || b === 0) {
    const other = a === 0 ? b : a;
    return {
      hint: `Easier trick (+0): Adding 0 adds nothing — ${other} stays the same`,
      visualType: 'addZero'
    };
  }
  if (a === 1 || b === 1) {
    const other = a === 1 ? b : a;
    return {
      hint: `Easier trick (+1): Just jump 1 number after ${other}`,
      visualType: 'addOne'
    };
  }
  if (idx > ADD_ORDER.indexOf('add-2') && (a === 2 || b === 2)) {
    const other = a === 2 ? b : a;
    if (a + b === 10) {
      return {
        hint: `Easier trick (Make 10 or +2): ${a} and ${b} are Make-10 friends — or hop 2 past ${other}`,
        visualType: 'makeTen'
      };
    }
    return {
      hint: `Easier trick (+2): Start at ${other} and hop forward 2 (${other} → ${other + 1} → ?)`,
      visualType: 'hopTwo'
    };
  }
  if (idx > ADD_ORDER.indexOf('add-make-10') && a + b === 10) {
    return {
      hint: `Easier trick (Make 10): ${a} and ${b} are Make-10 friends — they fill one whole 10`,
      visualType: 'makeTen'
    };
  }
  if (idx > ADD_ORDER.indexOf('add-10') && (a === 10 || b === 10)) {
    const other = a === 10 ? b : a;
    return {
      hint: other === 10
        ? 'Easier trick (+10): Two full tens (10 and 10 more)'
        : `Easier trick (+10): 1 ten plus ${other} ones — put a 1 in the tens place`,
      visualType: 'addTen'
    };
  }
  if (idx > ADD_ORDER.indexOf('add-doubles') && a === b) {
    return {
      hint: `Easier trick (Doubles): Twin pair ${a} + ${a} (or Make 10: ${a} + ${10 - a} = 10, plus ${a - (10 - a)})`,
      visualType: 'doubles'
    };
  }
  if (idx > ADD_ORDER.indexOf('add-near-doubles') && Math.abs(a - b) === 1) {
    const s = Math.min(a, b);
    const big = Math.max(a, b);
    const need = 10 - big;
    return {
      hint: big < 10 && a + b > 10
        ? `Easier trick (Near Twins): Double ${s} (${s * 2}) + 1 (or bridge to 10: 10 + ${s - need})`
        : `Easier trick (Near Twins): Double ${s} (${s} + ${s} = ${s * 2}), then add 1 more`,
      visualType: 'nearDoubles'
    };
  }
  return null;
}

function resolveEasierMult(stageId, a, b) {
  const idx = MULT_ORDER.indexOf(stageId);
  if (idx <= 0) return null;

  if (a === 0 || b === 0) {
    return {
      hint: 'Easier trick (×0): Multiplying by 0 wipes everything out to 0',
      visualType: 'multZero'
    };
  }
  if (a === 1 || b === 1) {
    const other = a === 1 ? b : a;
    return {
      hint: `Easier trick (×1 Mirror): ${other} × 1 stays the same`,
      visualType: 'multOne'
    };
  }
  if (idx > MULT_ORDER.indexOf('mult-2') && (a === 2 || b === 2)) {
    const other = a === 2 ? b : a;
    if (stageId === 'mult-10') {
      return {
        hint: `Two easy ways: ×10 puts a 0 after 2, or ×2 just doubles 10 (10 + 10)`,
        visualType: 'multTen'
      };
    }
    return {
      hint: `Easier trick (×2): Just double ${other} (${other} + ${other})!`,
      visualType: 'multTwo'
    };
  }
  if (idx > MULT_ORDER.indexOf('mult-10') && (a === 10 || b === 10)) {
    const other = a === 10 ? b : a;
    return {
      hint: `Easier trick (×10 Warp Ten): Take ${other} and put a 0 at the end (${other} tens)`,
      visualType: 'multTen'
    };
  }
  if (idx > MULT_ORDER.indexOf('mult-5') && (a === 5 || b === 5)) {
    const other = a === 5 ? b : a;
    return {
      hint: `Easier trick (×5): Half of ${other} × 10 (${other * 10})`,
      visualType: 'multFive'
    };
  }
  if (stageId === 'mult-3' && (a === 4 || b === 4)) {
    return {
      hint: 'Tri-Star: Double 4 (8) + 4 — or Double-Double: double 3 (6), double again!',
      visualType: 'multSplit3'
    };
  }
  if (stageId === 'mult-3' && (a === 9 || b === 9)) {
    return {
      hint: 'Easier trick (×9): Start with 10 × 3 (30) and subtract 3 — or double 9 (18) + 9',
      visualType: 'multNine'
    };
  }
  return null;
}

function applyEasierTricks(stages) {
  return stages.map(stage => ({
    ...stage,
    facts: stage.facts.map(f => {
      const override = f.op === '+'
        ? resolveEasierAddition(stage.id, f.a, f.b)
        : f.op === '×'
          ? resolveEasierMult(stage.id, f.a, f.b)
          : null;
      return override ? { ...f, hint: override.hint, visualType: override.visualType } : f;
    })
  }));
}

export const ADDITION_STAGES = [
  {
    id: 'add-0-1',
    track: 'addition',
    level: 1,
    title: 'Spark Neighbor (+0, +1)',
    trickName: 'Adding 0 keeps the same number; adding 1 jumps to the next number',
    facts: [
      ...makeFacts('+', range(0, 10).flatMap(n => n === 0 ? [[0, 0]] : [[n, 0], [0, n]]), (a, b) => {
        const other = a === 0 ? b : a;
        return `Adding 0 adds nothing — ${other} stays the same`;
      }, 'addZero'),
      ...makeFacts('+', range(1, 10).flatMap(n => n === 1 ? [[1, 1]] : [[n, 1], [1, n]]), (a, b) => {
        const other = a === 1 ? b : a;
        return `Adding 1 means count up 1 to the next number after ${other}`;
      }, 'addOne')
    ]
  },
  {
    id: 'add-2',
    track: 'addition',
    level: 2,
    title: 'Skip Hop (+2)',
    trickName: 'Skip-count forward by 2 (hop two numbers ahead)',
    facts: makeFacts('+', range(0, 10).flatMap(n => n === 2 ? [[2, 2]] : [[n, 2], [2, n]]), (a, b) => {
      const other = a === 2 ? b : a;
      return `Start at ${other} and hop forward 2 numbers (${other} → ${other + 1} → ?)`;
    }, 'hopTwo')
  },
  {
    id: 'add-make-10',
    track: 'addition',
    level: 3,
    title: 'Make 10 Friends',
    trickName: 'Find the partner number that adds up to fill a full group of 10',
    facts: makeFacts('make10', range(0, 10).map(n => [n, 10]), a => {
      if (a === 0) return 'Zero stars are filled — how many stars fill the entire 10-frame?';
      if (a === 10) return 'All 10 slots are already full — how many extra stars do you need?';
      if (a === 5) return 'Half of the 10-frame (the whole top row) is filled — how many fill the matching bottom row?';
      if (a === 9) return '9 is almost a full 10 — how many tiny hops from 9 to 10?';
      if (a === 1) return '1 star is filled — almost the whole 10-frame is empty (1 less than 10)';
      if (a < 5) return `Fill the rest of the top row of 5 (${5 - a} left), then add the full bottom row of 5!`;
      return `Start at ${a} and count up to 10 — or see how many empty slots finish the second row of 5`;
    }, 'makeTenPartner')
  },
  {
    id: 'add-10',
    track: 'addition',
    level: 4,
    title: 'Solar Ten (+10)',
    trickName: 'Keep the ones digit and put a 1 in the tens place',
    facts: makeFacts('+', range(1, 10).flatMap(n => [[10, n], [n, 10]]), (a, b) => {
      const other = a === 10 ? b : a;
      if (other === 10) return 'Two full tens: 10 and 10 more';
      return `1 ten plus ${other} ones — put a 1 in the tens place before ${other}`;
    }, 'addTen')
  },
  {
    id: 'add-doubles',
    track: 'addition',
    level: 5,
    title: 'Twin Stars (Doubles)',
    trickName: 'Add a number to itself — memorize these twin pairs (use Make 10 for 5+5 and bigger doubles)',
    facts: makeFacts('+', range(1, 10).map(n => [n, n]), a => {
      if (a === 5) return 'Make-10 Friends: 5 and 5 fill one whole 10';
      if (a >= 6 && a <= 9) {
        const need = 10 - a;
        return `Double ${a}: two equal groups of ${a} (or Make 10: ${a} + ${need} = 10, plus ${a - need})`;
      }
      return `Double ${a}: two equal groups of ${a}`;
    }, 'doubles')
  },
  {
    id: 'add-near-doubles',
    track: 'addition',
    level: 6,
    title: 'Near Twins (Doubles +1)',
    trickName: 'Double the smaller number, then add 1 more (and use Make 10 + 1 for 5+6)',
    facts: makeFacts('+', range(1, 9).flatMap(n => [[n, n + 1], [n + 1, n]]), (a, b) => {
      const s = Math.min(a, b);
      if (s === 5) return 'Make 10 + 1: (5 + 5 = 10), then add 1 more';
      return `Double the smaller number (${s} + ${s} = ${s * 2}), then add 1 more`;
    }, 'nearDoubles')
  },
  {
    id: 'add-9',
    track: 'addition',
    level: 7,
    title: 'The 9s Bridge (+9)',
    trickName: '9’s Make-10 friend is 1: move 1 over to make 10, or add 10 first and subtract 1',
    facts: makeFacts('+', range(2, 10).flatMap(n => [[9, n], [n, 9]]), (a, b) => {
      const other = a === 9 ? b : a;
      return `9’s Make-10 friend is 1: move 1 from ${other} to make 10 + ${other - 1} (or add 10 to ${other} = ${other + 10}, minus 1)`;
    }, 'addNine')
  },
  {
    id: 'add-8-bridge',
    track: 'addition',
    level: 8,
    title: 'Supernova Bridge (+8 & +7)',
    trickName: 'Use the bigger number’s Make-10 friend to fill 10, then add what is left',
    facts: makeFacts('+', [
      [8, 3], [3, 8], [8, 4], [4, 8], [8, 5], [5, 8], [8, 6], [6, 8], [8, 7],
      [7, 4], [4, 7], [7, 5], [5, 7], [7, 6], [6, 5]
    ], (a, b) => {
      const big = Math.max(a, b);
      const small = Math.min(a, b);
      const need = 10 - big;
      return `${big}’s Make-10 friend is ${need}: give ${need} from ${small} to make 10, leaving 10 + ${small - need}`;
    }, 'bridgeTen')
  },
  {
    id: 'add-3-4-5-6',
    track: 'addition',
    level: 9,
    title: 'Mid-Belt Mix (+3, +4, +5, +6)',
    trickName: 'Spot Make-10 friends, bridge through 10, or use Doubles + 2 / count on',
    facts: makeFacts('+', [
      [3, 5], [5, 3], [3, 6], [6, 3], [3, 7], [7, 3], [3, 8], [8, 3],
      [4, 5], [5, 4], [4, 6], [6, 4], [4, 7], [7, 4], [4, 8], [8, 4],
      [5, 7], [7, 5], [6, 8], [8, 6]
    ], (a, b) => {
      const small = Math.min(a, b);
      const big = Math.max(a, b);
      if (a + b === 10) {
        return `Make-10 Friends! ${a} and ${b} fill one whole 10`;
      }
      if (a + b > 10) {
        const need = 10 - big;
        const base = `${big}’s Make-10 friend is ${need}: move ${need} from ${small} to make 10 + ${small - need}`;
        return big - small === 2
          ? `${base} (or double ${small} = ${small * 2}, plus 2)`
          : base;
      }
      if (big - small === 2) {
        return `They are 2 apart: double ${small} (${small} + ${small} = ${small * 2}), then add 2 more`;
      }
      return `Start at the bigger number (${big}) and count up ${small} more`;
    }, (a, b) => {
      if (a + b === 10) return 'makeTen';
      if (a + b > 10) return 'bridgeTen';
      if (Math.abs(a - b) === 2) return 'doublesPlusTwo';
      return 'countOn';
    })
  }
];

export const MULTIPLICATION_STAGES = [
  {
    id: 'mult-0-1',
    track: 'multiplication',
    level: 1,
    title: 'Zero Ray & Mirror (×0, ×1)',
    trickName: 'Multiplying by 0 wipes everything out to 0; multiplying by 1 keeps the same number',
    facts: [
      ...makeFacts('×', range(0, 12).map(n => [n, 0]), () => 'Multiplying by 0 wipes out the number — zero groups always equals 0', 'multZero'),
      ...makeFacts('×', range(1, 12).map(n => [n, 1]), a => `Multiplying by 1 is like a mirror — ${a} stays the same`, 'multOne')
    ]
  },
  {
    id: 'mult-2',
    track: 'multiplication',
    level: 2,
    title: 'Binary Stars (×2)',
    trickName: 'Multiplying by 2 means doubling the number (adding it to itself)',
    facts: makeFacts('×', range(1, 12).flatMap(n => [[2, n], [n, 2]]), (a, b) => {
      const n = a === 2 ? b : a;
      return `Double ${n}: add ${n} + ${n}`;
    }, 'multTwo')
  },
  {
    id: 'mult-halves',
    track: 'multiplication',
    level: 3,
    title: 'Star Halves (÷2, 2–24)',
    trickName: 'Undo doubling — split an even number into two equal twin groups',
    facts: makeFacts('half', range(1, 12).map(n => [n * 2, 2]), a => {
      if (a <= 20) {
        return `Split ${a} into two equal twin groups — what number doubled makes ${a}?`;
      }
      return `Split ${a} into 20 + ${a - 20}: half of 20 is 10, plus half of ${a - 20}`;
    }, 'halfEven')
  },
  {
    id: 'mult-10',
    track: 'multiplication',
    level: 4,
    title: 'Warp Ten (×10)',
    trickName: 'Slide the number left into the tens and place a 0 at the end',
    facts: makeFacts('×', range(1, 12).flatMap(n => [[10, n], [n, 10]]), (a, b) => {
      const n = a === 10 ? b : a;
      return `Multiply by 10: take ${n} and place a 0 at the end (${n} tens)`;
    }, 'multTen')
  },
  {
    id: 'mult-half-10',
    track: 'multiplication',
    level: 5,
    title: 'Half-Tens (÷2, 10–120)',
    trickName: 'For even tens, halve the tens digit and keep the 0; for odd tens, drop 10, halve it, and add 5',
    facts: makeFacts('half', range(1, 12).map(n => [n * 10, 2]), a => {
      if (a === 10) {
        return 'Split 10 into two equal groups — what number + itself = 10?';
      }
      const tens = a / 10;
      if (tens % 2 === 0) {
        return `Even tens (${tens} tens): take half of ${tens} and put a 0 at the end`;
      }
      return `Odd tens: split ${a} into ${a - 10} + 10 — half of ${a - 10} is ${(a - 10) / 2}, plus half of 10 (5)`;
    }, a => ((a / 10) % 2 === 0 ? 'halfTenEven' : 'halfTenOdd'))
  },
  {
    id: 'mult-5',
    track: 'multiplication',
    level: 6,
    title: 'Half-Warp (×5)',
    trickName: 'Half of ×10 — or halve first (even → add 0, odd → drop 1, halve, end in 5)',
    facts: makeFacts('×', range(1, 12).flatMap(n => [[5, n], [n, 5]]), (a, b) => {
      const n = a === 5 ? b : a;
      if (n % 2 === 0) {
        return `Multiply by 10 (${n * 10}) and halve it — or quick trick: half of ${n} (${n / 2}) with a 0 at the end`;
      }
      const even = n - 1;
      return `Multiply by 10 (${n * 10}) and halve it — or drop 1 to ${even}, half is ${even / 2}, end in 5`;
    }, 'multFive')
  },
  {
    id: 'mult-4',
    track: 'multiplication',
    level: 7,
    title: 'Double-Double (×4)',
    trickName: 'Double the number once (×2), then double that result again (×4)',
    facts: makeFacts('×', range(1, 12).flatMap(n => [[4, n], [n, 4]]), (a, b) => {
      const n = a === 4 ? b : a;
      return `Double ${n} once to get ${n * 2}, then double ${n * 2} one more time`;
    }, 'multFour')
  },
  {
    id: 'mult-9',
    track: 'multiplication',
    level: 8,
    title: 'The 9s Nebula (×9)',
    trickName: 'For 2–9: tens = n − 1, ones makes 9 with tens; or ×10 minus one group',
    facts: makeFacts('×', range(1, 12).flatMap(n => [[9, n], [n, 9]]), (a, b) => {
      const n = a === 9 ? b : a;
      if (n >= 2 && n <= 9) {
        return `9s digit trick: tens digit is ${n} − 1 (${n - 1}), ones digit makes 9 with ${n - 1} (same as Make-10 friend of ${n})`;
      }
      if (n === 11) {
        return 'Single-digit ×11 trick: repeat 9 twice!';
      }
      return `Start with 10 groups (${n} × 10 = ${n * 10}), then subtract 1 group (${n * 10} − ${n})`;
    }, (a, b) => {
      const n = a === 9 ? b : a;
      if (n >= 2 && n <= 9) return 'multNineDigit';
      if (n === 11) return 'multElevenDigit';
      return 'multNine';
    })
  },
  {
    id: 'mult-3',
    track: 'multiplication',
    level: 9,
    title: 'Tri-Star (×3)',
    trickName: 'Double the number (×2), then add one more group',
    facts: makeFacts('×', range(1, 12).flatMap(n => [[3, n], [n, 3]]), (a, b) => {
      const n = a === 3 ? b : a;
      return `Double ${n} first (${n} × 2 = ${n * 2}), then add one more ${n} (${n * 2} + ${n})`;
    }, 'multSplit3')
  },
  {
    id: 'mult-6-7-8',
    track: 'multiplication',
    level: 10,
    title: 'Deep Core (×6, ×7, ×8)',
    trickName: 'Break at ×5, use “5, 6, 7, 8” for 7×8, or even ×6 digit pattern',
    facts: makeFacts('×', [
      [6, 6], [6, 7], [6, 8], [7, 6], [8, 6],
      [7, 7], [7, 8], [8, 7], [8, 8]
    ], (a, b) => {
      if ((a === 7 && b === 8) || (a === 8 && b === 7)) {
        return 'Remember the “5, 6, 7, 8” sequence — the first two digits are the answer! (Or 5 × 8 = 40 plus 2 × 8 = 16)';
      }
      if ((a === 6 && b % 2 === 0) || (b === 6 && a % 2 === 0)) {
        const other = a === 6 ? b : a;
        return `Even ×6 trick: put half of ${other} (${other / 2}) in the tens place and ${other} in the ones place (or 5 × ${other} + ${other})`;
      }
      return `Break ${a} into 5 + ${a - 5}: do (5 × ${b} = ${5 * b}) plus (${a - 5} × ${b} = ${(a - 5) * b})`;
    }, (a, b) => {
      if ((a === 7 && b === 8) || (a === 8 && b === 7)) return 'multSevenEight';
      if ((a === 6 && b % 2 === 0) || (b === 6 && a % 2 === 0)) return 'multSixEven';
      return 'multSplit5';
    })
  },
  {
    id: 'mult-11-12',
    track: 'multiplication',
    level: 11,
    title: 'Outer Rim (×11, ×12)',
    trickName: 'For 11 × 2–9 repeat the digit; otherwise break 11 into 10 + 1 or 12 into 10 + 2',
    facts: makeFacts('×', [
      ...range(2, 12).map(n => [11, n]),
      ...range(2, 12).map(n => [12, n])
    ], (a, b) => {
      if (a === 11 && b <= 9) {
        return `Single-digit ×11 trick: repeat the digit ${b} twice! (10 × ${b} + 1 × ${b})`;
      }
      return a === 11
        ? `Break 11 into 10 + 1: do (10 × ${b} = ${b * 10}) plus (1 × ${b} = ${b})`
        : `Break 12 into 10 + 2: do (10 × ${b} = ${b * 10}) plus (2 × ${b} = ${b * 2})`;
    }, (a, b) => (a === 11 ? (b <= 9 ? 'multElevenDigit' : 'multSplit11') : 'multSplit12'))
  }
];

export const ALL_TRACKS = {
  addition: applyEasierTricks(ADDITION_STAGES),
  multiplication: applyEasierTricks(MULTIPLICATION_STAGES)
};

export const REWARD_EMOJIS = {
  addition: [
    '🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘', '🌙',
    '🌚', '🌛', '🌜', '🌝', '☀️', '🌞', '⭐', '🌟', '✨'
  ],
  multiplication: [
    '💫', '☄️', '🌠', '🌌', '🪐', '🌍', '🌎', '🌏', '🌐',
    '🚀', '🛸', '🛰️', '🔭', '📡', '🧑‍🚀', '👽', '👾', '🤖'
  ]
};