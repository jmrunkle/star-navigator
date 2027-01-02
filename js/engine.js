export const PASS_THRESHOLD = 0.80; // 80% passing score
export const PASS2_MIN_THRESHOLD = 0.50; // 50% minimum to avoid required retake on Pass 2
export const FACT_MASTERY_STREAK = 5; // Consecutive correct answers to master a fact
export const RECALL_TIME_OPTIONS = [5, 8, 12, 15];
export const TIMED_STRUGGLE_STREAK = 5;

export function getTimedStruggleRecommendation(currentSeconds, mode) {
  const nextSeconds = RECALL_TIME_OPTIONS.find(s => s > currentSeconds) ?? null;
  if (nextSeconds !== null) {
    return { action: 'increase_timer', currentSeconds, nextSeconds };
  }
  return {
    action: mode === 'level' ? 'redo_pass3' : 'practice_untimed',
    currentSeconds,
    nextSeconds: null
  };
}

const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);

function dedupeFacts(facts) {
  const seen = new Set();
  const unique = [];
  for (const f of facts) {
    const key = `${f.a}_${f.op}_${f.b}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(f);
    }
  }
  return unique;
}

function sampleQuestions(pool, count) {
  if (!pool.length) return [];
  const result = [];
  let bag = [];

  while (result.length < count) {
    if (bag.length === 0) {
      bag = shuffle(pool);
      if (result.length > 0 && bag.length > 1) {
        const lastKey = `${result[result.length - 1].a}_${result[result.length - 1].b}`;
        if (`${bag[0].a}_${bag[0].b}` === lastKey) {
          [bag[0], bag[1]] = [bag[1], bag[0]];
        }
      }
    }
    result.push(bag.pop());
  }
  return result;
}

export function buildLevelQuiz(stage, count = 15) {
  return sampleQuestions(stage.facts, count);
}

export function buildFullStagePass(stage) {
  return shuffle(dedupeFacts(stage.facts));
}

export function buildLevelRetakeQuiz(stage, stickyFacts = {}, count = 15) {
  const unique = dedupeFacts(stage.facts);
  if (!unique.length) return [];

  const targetSize = Math.min(
    count,
    unique.length <= 6 ? unique.length : Math.max(6, Math.ceil(unique.length * 0.6))
  );

  const sticky = [];
  const rest = [];
  for (const f of unique) {
    const weight = stickyFacts[`${f.a}${f.op}${f.b}`] || 0;
    if (weight > 0) sticky.push({ fact: f, weight });
    else rest.push(f);
  }

  const orderedSticky = shuffle(sticky)
    .sort((a, b) => b.weight - a.weight)
    .map(item => item.fact);
  const selected = [...orderedSticky, ...shuffle(rest)].slice(0, targetSize);
  return shuffle(selected);
}

export function getStageStep(progress, stageId) {
  if (progress.masteredStages.includes(stageId)) return 'mastered';
  return progress.stageProgress?.[stageId] ?? 0;
}

export function setStageStep(progress, stageId, step) {
  if (!progress.stageProgress) progress.stageProgress = {};
  progress.stageProgress[stageId] = step;
}

export function getExposedStages(stagesInTrack, progress) {
  const exposed = stagesInTrack.filter(s => getStageStep(progress, s.id) !== 0);
  if (exposed.length > 0) return exposed;
  return stagesInTrack.length > 0 ? [stagesInTrack[0]] : [];
}

export function buildJumpTest(stagesInTrack, targetStageId, totalQuestions = 15) {
  const targetIdx = stagesInTrack.findIndex(s => s.id === targetStageId);
  if (targetIdx === -1) return [];

  const targetStage = stagesInTrack[targetIdx];
  const priorStages = stagesInTrack.slice(0, targetIdx);

  if (priorStages.length === 0) {
    return sampleQuestions(targetStage.facts, totalQuestions);
  }

  const targetCount = Math.ceil(totalQuestions / 2);
  const priorCount = totalQuestions - targetCount;

  const targetQuestions = sampleQuestions(targetStage.facts, targetCount);
  const priorPool = priorStages.flatMap(s => s.facts);
  const priorQuestions = sampleQuestions(priorPool, priorCount);

  return shuffle([...targetQuestions, ...priorQuestions]);
}

export function buildDojoQuiz(stagesInTrack, stickyFacts, count = 15) {
  const allFacts = stagesInTrack.flatMap(s => s.facts.map(f => ({ ...f, stageId: s.id })));
  const stickyPool = allFacts.filter(f => (stickyFacts[`${f.a}${f.op}${f.b}`] || 0) > 0);
  const weighted = [...allFacts, ...stickyPool, ...stickyPool];
  return sampleQuestions(weighted, count);
}

export function buildTargetedReviewQuiz(stagesInTrack, factStats = {}, count = 15) {
  const allFacts = stagesInTrack.flatMap(s =>
    s.facts.map(f => ({ ...f, stageId: s.id, canonicalKey: getCanonicalFactKey(f) }))
  );
  if (!allFacts.length || count <= 0) return [];

  const byKey = new Map();
  for (const f of allFacts) {
    if (!byKey.has(f.canonicalKey)) byKey.set(f.canonicalKey, []);
    byKey.get(f.canonicalKey).push(f);
  }

  const pickOrientation = key => {
    const variants = byKey.get(key) || [];
    return variants[Math.floor(Math.random() * variants.length)];
  };

  const frequentlyMissed = [];
  const highSuccess = [];
  const other = [];

  for (const key of byKey.keys()) {
    const st = factStats[key];
    if (st && st.wrong > 0 && (st.wrong / st.attempts >= 0.25 || st.streak < 3)) {
      frequentlyMissed.push({
        key,
        missRate: st.wrong / st.attempts,
        wrong: st.wrong,
        streak: st.streak || 0
      });
    } else if (st && st.attempts > 0 && (st.wrong === 0 || st.correct / st.attempts >= 0.80)) {
      highSuccess.push({
        key,
        streak: st.streak || 0,
        accuracy: st.correct / st.attempts
      });
    } else {
      other.push(key);
    }
  }

  frequentlyMissed.sort((a, b) =>
    b.missRate - a.missRate || b.wrong - a.wrong || a.streak - b.streak
  );
  highSuccess.sort((a, b) =>
    b.streak - a.streak || b.accuracy - a.accuracy
  );

  const missedTarget = Math.round(count * 0.80);
  const strongTarget = Math.max(1, Math.round(count * 0.10));
  const otherTarget = Math.max(0, count - missedTarget - strongTarget);

  const selected = [];
  const usedCounts = new Map();
  const addKey = (key, maxRepeats = Infinity) => {
    const used = usedCounts.get(key) || 0;
    if (used >= maxRepeats) return false;
    usedCounts.set(key, used + 1);
    selected.push(pickOrientation(key));
    return true;
  };

  // Fill up to 80% from frequently missed (cap repeats at 2 per canonical fact to stay varied)
  const missedKeys = frequentlyMissed.map(item => item.key);
  if (missedKeys.length) {
    let added = 0;
    let pass = 0;
    while (added < missedTarget && pass < 2) {
      let progressed = false;
      for (const k of shuffle(missedKeys)) {
        if (added >= missedTarget) break;
        if (addKey(k, 2)) {
          added++;
          progressed = true;
        }
      }
      if (!progressed) break;
      pass++;
    }
  }

  // Fill ~10% from high-success facts
  const strongKeys = highSuccess.map(item => item.key);
  let strongAdded = 0;
  for (const k of strongKeys) {
    if (strongAdded >= strongTarget) break;
    if (addKey(k, 1)) strongAdded++;
  }

  // Fill remaining ~10% from other (unseen / middle-ground)
  const otherShuffled = shuffle(other);
  let otherAdded = 0;
  for (const k of otherShuffled) {
    if (otherAdded >= otherTarget) break;
    if (addKey(k, 1)) otherAdded++;
  }

  // Graceful backfill: other -> highSuccess -> frequentlyMissed -> all facts
  const backfillPools = [
    otherShuffled,
    shuffle(strongKeys),
    shuffle(missedKeys),
    shuffle(Array.from(byKey.keys()))
  ];
  for (const pool of backfillPools) {
    if (selected.length >= count) break;
    for (const k of pool) {
      if (selected.length >= count) break;
      if (addKey(k, 1)) continue;
    }
  }
  while (selected.length < count) {
    const anyKey = Array.from(byKey.keys())[Math.floor(Math.random() * byKey.size)];
    addKey(anyKey);
  }

  // Shuffle while avoiding adjacent identical canonical facts when possible
  const out = shuffle(selected);
  for (let i = 1; i < out.length; i++) {
    if (out[i].canonicalKey === out[i - 1].canonicalKey) {
      const swapIdx = out.findIndex((item, j) => j > i && item.canonicalKey !== out[i - 1].canonicalKey);
      if (swapIdx !== -1) [out[i], out[swapIdx]] = [out[swapIdx], out[i]];
    }
  }
  return out;
}

export function evaluateQuiz(correctCount, totalCount, threshold = PASS_THRESHOLD) {
  const required = Math.ceil(totalCount * threshold);
  const percent = totalCount ? Math.round((correctCount / totalCount) * 100) : 0;
  return {
    passed: correctCount >= required,
    correctCount,
    totalCount,
    required,
    percent
  };
}

export function evaluateSecondHalf(outcomes, threshold = PASS_THRESHOLD) {
  const startIdx = Math.floor(outcomes.length / 2);
  const slice = outcomes.slice(startIdx);
  const correctCount = slice.filter(Boolean).length;
  return evaluateQuiz(correctCount, slice.length, threshold);
}

export function evaluatePassOutcome(passStep, outcomes) {
  const totalCount = outcomes.length;
  const correctCount = outcomes.filter(Boolean).length;
  const result = evaluateQuiz(correctCount, totalCount, PASS_THRESHOLD);

  if (passStep === 0) {
    const secondHalf = evaluateSecondHalf(outcomes, PASS_THRESHOLD);
    const passedSecondHalfOnly = !result.passed && secondHalf.passed;
    return {
      result,
      secondHalf,
      passed: result.passed,
      passedSecondHalfOnly,
      canContinue: result.passed || secondHalf.passed,
      recommendReview: !result.passed
    };
  }

  if (passStep === 1) {
    const minResult = evaluateQuiz(correctCount, totalCount, PASS2_MIN_THRESHOLD);
    return {
      result,
      minResult,
      passed: result.passed,
      canContinue: minResult.passed,
      mustRetake: !minResult.passed,
      offerPass1: !result.passed
    };
  }

  return {
    result,
    passed: result.passed,
    canContinue: result.passed
  };
}

export function unlockThroughStage(progress, stagesInTrack, targetStageId, markTargetMastered = false) {
  const targetIdx = stagesInTrack.findIndex(s => s.id === targetStageId);
  if (targetIdx === -1) return;
  if (!progress.stageProgress) progress.stageProgress = {};

  for (let i = 0; i <= targetIdx; i++) {
    const id = stagesInTrack[i].id;
    if (!progress.unlockedStages.includes(id)) {
      progress.unlockedStages.push(id);
    }
    if (i < targetIdx) {
      if (!progress.masteredStages.includes(id)) {
        progress.masteredStages.push(id);
      }
      progress.stageProgress[id] = 'mastered';
    }
  }

  if (markTargetMastered) {
    if (!progress.masteredStages.includes(targetStageId)) {
      progress.masteredStages.push(targetStageId);
    }
    progress.stageProgress[targetStageId] = 'mastered';
  }
  const next = stagesInTrack[targetIdx + 1];
  if (next && !progress.unlockedStages.includes(next.id)) {
    progress.unlockedStages.push(next.id);
  }
}

export function getCanonicalFactKey(fact) {
  if (fact.op === '+' || fact.op === '×') {
    const hi = Math.max(fact.a, fact.b);
    const lo = Math.min(fact.a, fact.b);
    return `${hi}${fact.op}${lo}`;
  }
  if (fact.op === 'make10') return `${fact.a}make10`;
  return `${fact.a}half${fact.b}`;
}

export function formatCanonicalFact(fact) {
  if (fact.op === 'make10') return `${fact.a} + ? = ${fact.b}`;
  if (fact.op === 'half') return `${fact.a} ÷ ${fact.b}`;
  const hi = Math.max(fact.a, fact.b);
  const lo = Math.min(fact.a, fact.b);
  return `${hi} ${fact.op} ${lo}`;
}

export function getDistinctCanonicalFacts(stagesInTrack) {
  const seen = new Map();
  for (const stage of stagesInTrack) {
    for (const f of stage.facts) {
      const key = getCanonicalFactKey(f);
      if (!seen.has(key)) {
        const isCommutative = f.op === '+' || f.op === '×';
        const a = isCommutative ? Math.max(f.a, f.b) : f.a;
        const b = isCommutative ? Math.min(f.a, f.b) : f.b;
        seen.set(key, {
          key,
          a,
          b,
          op: f.op,
          ans: f.ans,
          stageId: stage.id,
          label: formatCanonicalFact(f)
        });
      }
    }
  }
  return Array.from(seen.values());
}

export function recordFactOutcome(progress, fact, isCorrect) {
  if (!progress.factStats) progress.factStats = {};
  const key = getCanonicalFactKey(fact);
  const prev = progress.factStats[key] || {
    attempts: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    bestStreak: 0,
    lastResult: null,
    lastSeen: 0
  };
  prev.attempts++;
  if (isCorrect) {
    prev.correct++;
    prev.streak++;
    if (prev.streak > prev.bestStreak) prev.bestStreak = prev.streak;
    prev.lastResult = 'correct';
  } else {
    prev.wrong++;
    prev.streak = 0;
    prev.lastResult = 'wrong';
  }
  prev.lastSeen = Date.now();
  progress.factStats[key] = prev;
  return prev;
}

export function getTrackStatsSummary(stagesInTrack, factStats = {}) {
  const distinct = getDistinctCanonicalFacts(stagesInTrack);
  let practicedCount = 0;
  let masteredCount = 0;
  let totalAttempts = 0;
  let totalCorrect = 0;
  const problemAreas = [];
  const strongestFacts = [];

  for (const f of distinct) {
    const st = factStats[f.key];
    if (!st || !st.attempts) continue;
    practicedCount++;
    totalAttempts += st.attempts;
    totalCorrect += st.correct;
    const isMastered = (st.bestStreak || 0) >= FACT_MASTERY_STREAK;
    if (isMastered) masteredCount++;

    const accuracy = Math.round((st.correct / st.attempts) * 100);
    const missRate = st.wrong / st.attempts;
    const row = { ...f, ...st, accuracy, missRate, isMastered };

    if (st.wrong > 0) problemAreas.push(row);
    if (st.correct > 0) strongestFacts.push(row);
  }

  problemAreas.sort((a, b) =>
    b.missRate - a.missRate || b.wrong - a.wrong || a.streak - b.streak
  );
  strongestFacts.sort((a, b) =>
    b.streak - a.streak || b.accuracy - a.accuracy || b.correct - a.correct
  );

  return {
    totalDistinct: distinct.length,
    practicedCount,
    masteredCount,
    totalAttempts,
    totalCorrect,
    accuracyPercent: totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0,
    problemAreas,
    strongestFacts
  };
}

export function evaluateTrackRewards(track, stagesInTrack, factStats = {}, emojis = []) {
  const distinct = getDistinctCanonicalFacts(stagesInTrack);
  const totalDistinct = distinct.length;
  const masteredCount = distinct.filter(
    f => (factStats[f.key]?.bestStreak || 0) >= FACT_MASTERY_STREAK
  ).length;
  const masteredPercent = totalDistinct ? Math.round((masteredCount / totalDistinct) * 100) : 0;

  const milestones = emojis.map((emoji, idx) => {
    const threshold = Math.ceil(((idx + 1) * totalDistinct) / emojis.length);
    const percent = Math.round(((idx + 1) / emojis.length) * 100);
    return {
      index: idx,
      emoji,
      threshold,
      percent,
      unlocked: totalDistinct > 0 && masteredCount >= threshold
    };
  });

  const unlockedCount = milestones.filter(m => m.unlocked).length;
  const nextMilestone = milestones.find(m => !m.unlocked) || null;

  return {
    track,
    totalDistinct,
    masteredCount,
    masteredPercent,
    unlockedCount,
    nextMilestone,
    milestones
  };
}

export function syncTrackRewards(progress, track, stagesInTrack, emojis = []) {
  if (!progress.unlockedRewards) {
    progress.unlockedRewards = { addition: [], multiplication: [] };
  }
  if (!Array.isArray(progress.unlockedRewards[track])) {
    progress.unlockedRewards[track] = [];
  }
  const existing = new Set(progress.unlockedRewards[track]);
  const evaluated = evaluateTrackRewards(track, stagesInTrack, progress.factStats, emojis);
  const newlyUnlocked = [];

  for (const m of evaluated.milestones) {
    if (m.unlocked && !existing.has(m.emoji)) {
      existing.add(m.emoji);
      progress.unlockedRewards[track].push(m.emoji);
      newlyUnlocked.push({ emoji: m.emoji, threshold: m.threshold, percent: m.percent });
    }
  }

  return newlyUnlocked;
}