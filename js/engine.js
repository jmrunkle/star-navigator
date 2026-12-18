export const PASS_THRESHOLD = 0.80; // 80% passing score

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

export function evaluateQuiz(correctCount, totalCount, threshold = PASS_THRESHOLD) {
  const required = Math.ceil(totalCount * threshold);
  const percent = Math.round((correctCount / totalCount) * 100);
  return {
    passed: correctCount >= required,
    correctCount,
    totalCount,
    required,
    percent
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