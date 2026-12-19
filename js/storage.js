const STORAGE_KEY = 'star_navigator_profiles_v1';

export function createEmptyProgress() {
  return {
    masteredStages: [],
    unlockedStages: ['add-0-1', 'mult-0-1'],
    stageProgress: {},
    stickyFacts: {},
    factStats: {},
    unlockedRewards: { addition: [], multiplication: [] },
    totalSolved: 0,
    streak: 0,
    muted: false,
    questionCount: 15,
    recallSeconds: 8
  };
}

let guestProgress = createEmptyProgress();

export function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        activeId: parsed.activeId || 'guest',
        profiles: parsed.profiles || {}
      };
    }
  } catch (err) {
    console.warn('localStorage unavailable; defaulting to Guest mode.', err);
  }
  return {
    activeId: 'guest',
    profiles: {}
  };
}

export function saveStore(store) {
  if (store.activeId === 'guest') return; // Never persist guest sessions
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (err) {
    console.warn('Unable to save to localStorage.', err);
  }
}

export function createProfile(store, name) {
  const clean = name.trim();
  if (!clean) return null;
  const id = 'p_' + Date.now();
  store.profiles[id] = {
    id,
    name: clean,
    progress: createEmptyProgress()
  };
  store.activeId = id;
  saveStore(store);
  return store.profiles[id];
}

export function deleteProfile(store, id) {
  delete store.profiles[id];
  if (store.activeId === id) store.activeId = 'guest';
  saveStore(store);
}

export function resetActiveProgress(store) {
  if (store.activeId === 'guest' || !store.profiles[store.activeId]) {
    guestProgress = createEmptyProgress();
  } else {
    store.profiles[store.activeId].progress = createEmptyProgress();
    saveStore(store);
  }
}

export function getActiveProgress(store) {
  const progress = (store.activeId === 'guest' || !store.profiles[store.activeId])
    ? guestProgress
    : store.profiles[store.activeId].progress;
  if (!progress.stageProgress) progress.stageProgress = {};
  if (!progress.factStats) progress.factStats = {};
  if (!progress.unlockedRewards) {
    progress.unlockedRewards = { addition: [], multiplication: [] };
  }
  if (!Array.isArray(progress.unlockedRewards.addition)) progress.unlockedRewards.addition = [];
  if (!Array.isArray(progress.unlockedRewards.multiplication)) progress.unlockedRewards.multiplication = [];
  if (!progress.recallSeconds) progress.recallSeconds = 8;
  return progress;
}