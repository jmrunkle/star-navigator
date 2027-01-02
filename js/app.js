import { ALL_TRACKS, REWARD_EMOJIS } from './data.js';
import {
    loadStore,
    saveStore,
    createProfile,
    deleteProfile,
    resetActiveProgress,
    getActiveProgress
} from './storage.js';
import {
    buildFullStagePass,
    buildLevelRetakeQuiz,
    buildJumpTest,
    buildDojoQuiz,
    buildTargetedReviewQuiz,
    evaluateQuiz,
    evaluatePassOutcome,
    unlockThroughStage,
    getStageStep,
    setStageStep,
    getExposedStages,
    recordFactOutcome,
    getTrackStatsSummary,
    evaluateTrackRewards,
    syncTrackRewards,
    getTimedStruggleRecommendation,
    TIMED_STRUGGLE_STREAK,
    FACT_MASTERY_STREAK
} from './engine.js';
import { playCorrect, playWrong, playLevelUp } from './audio.js';
import { LESSONS, renderLessonVisual, renderPracticeVisual } from './lessons.js';

const store = loadStore();

const TRACK_META = {
    addition: {
        name: 'Addition',
        heading: '🚀 Addition',
        dojoLabel: '🌌 Addition Mix'
    },
    multiplication: {
        name: 'Multiplication',
        heading: '⚡ Multiplication',
        dojoLabel: '🌌 Multiplication Mix'
    }
};

let activeTrack = null; // 'addition' | 'multiplication' | null
let activeView = 'homeView';
let statsTrack = 'addition';
let statsReturnView = 'homeView';
let session = null; // { mode, track, stage, passStep, questions, index, correct, missed, input, assist, showHint, showVisual, attempts, missedCurrent, flipped, movedCount, answered }
let lessonState = null; // { track, stage, fromPractice, exampleIndices }
let nextUpStage = null;
let resultsPrimaryAction = null;
let resultsRetryAction = null;
let resultsAltAction = null;
let questionTimerId = null;
let rewardToastTimeoutId = null;
let timedCoachAction = null;

const el = id => document.getElementById(id);

/* Starfield Canvas */
function initStarfield() {
    const canvas = el('starfield');
    const ctx = canvas.getContext('2d');
    let stars = [];

    function resize() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        stars = Array.from({ length: 90 }, () => ({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            r: Math.random() * 1.5 + 0.4,
            a: Math.random() * 0.8 + 0.2,
            d: Math.random() * 0.01 + 0.004
        }));
    }

    function tick() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (const s of stars) {
            s.a += s.d;
            if (s.a > 1 || s.a < 0.2) s.d *= -1;
            ctx.fillStyle = `rgba(220, 235, 255, ${s.a.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
            ctx.fill();
        }
        requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize);
    resize();
    tick();
}

function stopQuestionTimer() {
    if (questionTimerId !== null) {
        clearInterval(questionTimerId);
        questionTimerId = null;
    }
}

function pauseQuestionTimer() {
    if (!session || !session.isTimed || session.timerDeadline === null) {
        stopQuestionTimer();
        return;
    }
    session.timerRemainingMs = Math.max(0, session.timerDeadline - Date.now());
    session.timerDeadline = null;
    stopQuestionTimer();
}

function updateTimerDisplay(remainingMs, limitMs) {
    const fill = el('timerBarFill');
    const txt = el('timerText');
    const pct = limitMs > 0 ? Math.max(0, Math.min(100, (remainingMs / limitMs) * 100)) : 0;
    const secs = Math.max(0, remainingMs) / 1000;
    fill.style.width = `${pct}%`;
    fill.classList.toggle('warn', secs <= 3 && secs > 1.5);
    fill.classList.toggle('danger', secs <= 1.5);
    txt.textContent = `${secs.toFixed(1)}s`;
    txt.classList.toggle('warn', secs <= 3 && secs > 1.5);
    txt.classList.toggle('danger', secs <= 1.5);
}

function pickEffortPraise(wasTimedOut) {
    const pool = wasTimedOut
        ? [
            'Awesome persistence! You worked it out! ⭐',
            'Way to stick with it — you got the right answer! ✨'
        ]
        : [
            'Great effort — you stuck with it and got it! ⭐',
            'Nice persistence! You figured it out! 🌟',
            'Way to keep trying — you nailed it! ✨'
        ];
    return pool[Math.floor(Math.random() * pool.length)];
}

function showTimedCoachBanner() {
    if (!session || !session.isTimed || session.coachDismissed) return;
    const currentSeconds = Math.round(session.timeLimitMs / 1000);
    const rec = getTimedStruggleRecommendation(currentSeconds, session.mode);
    const banner = el('timedCoachBanner');
    const text = el('timedCoachText');
    const actionBtn = el('timedCoachActionBtn');

    if (rec.action === 'increase_timer') {
        text.textContent = `This pace feels a bit fast — great effort! Try bumping the timer from ${rec.currentSeconds}s to ${rec.nextSeconds}s.`;
        actionBtn.textContent = `⏱ Use ${rec.nextSeconds}s Timer`;
        timedCoachAction = () => {
            const progress = getActiveProgress(store);
            progress.recallSeconds = rec.nextSeconds;
            saveStore(store);
            session.timeLimitMs = rec.nextSeconds * 1000;
            session.consecutiveTimedMisses = 0;
            banner.hidden = true;
            if (!session.answered && !session.timedOutCurrent && !session.waitingForTimerStart) {
                startQuestionTimer(session.timeLimitMs);
            }
            focusAnswerBox();
        };
    } else if (rec.action === 'redo_pass3') {
        text.textContent = 'You’re already on the longest timer (15s) — nice persistence! We recommend redoing Pass 3 without a timer to build comfort first.';
        actionBtn.textContent = '📝 Redo Pass 3 (No Timer)';
        timedCoachAction = () => startSession('level', session.track, session.stage, { passStep: 2 });
    } else {
        text.textContent = 'You’re already on the longest timer (15s) — nice persistence! Try Untimed Tricky Review to practice without a clock.';
        actionBtn.textContent = '🎯 Untimed Tricky Review';
        timedCoachAction = () => startSession('targeted', session.track);
    }

    banner.hidden = false;
}

function recordTimedMissIfNeeded() {
    if (!session || !session.isTimed) return;
    session.consecutiveTimedMisses++;
    if (session.consecutiveTimedMisses > session.maxConsecutiveTimedMisses) {
        session.maxConsecutiveTimedMisses = session.consecutiveTimedMisses;
    }
    if (session.consecutiveTimedMisses >= TIMED_STRUGGLE_STREAK && !session.coachDismissed) {
        showTimedCoachBanner();
    }
}

function handleQuestionTimeout() {
    stopQuestionTimer();
    if (!session || session.answered) return;
    session.timerDeadline = null;
    session.timerRemainingMs = 0;
    session.timedOutCurrent = true;
    updateTimerDisplay(0, session.timeLimitMs);

    const progress = getActiveProgress(store);
    const q = session.questions[session.index];
    const key = `${q.a}${q.op}${q.b}`;

    if (!session.missedCurrent) {
        session.missedCurrent = true;
        session.outcomes[session.index] = false;
        progress.streak = 0;
        progress.stickyFacts[key] = (progress.stickyFacts[key] || 0) + 1;
        recordFactOutcome(progress, q, false);
        session.missed.push(q);
        saveStore(store);
        recordTimedMissIfNeeded();
    }

    if (!session.showHint) {
        session.showHint = true;
        const hintEl = el('hintDisplay');
        hintEl.textContent = `Trick: ${q.hint}`;
        hintEl.className = 'hint-banner revealed';
    }

    playWrong(progress.muted);
    el('feedbackMsg').textContent = 'Time’s up — good try! Take your time and type the answer using the trick.';
    triggerWrongRetry();
}

function startQuestionTimer(remainingMs = null) {
    stopQuestionTimer();
    if (!session || !session.isTimed || session.answered || session.waitingForTimerStart || session.timedOutCurrent) {
        el('questionTimerWrap').hidden = true;
        return;
    }
    const duration = remainingMs !== null ? remainingMs : session.timeLimitMs;
    session.timerRemainingMs = duration;
    session.timerDeadline = Date.now() + duration;
    el('questionTimerWrap').hidden = false;
    updateTimerDisplay(duration, session.timeLimitMs);

    questionTimerId = setInterval(() => {
        if (!session || session.answered || el('practiceView').hidden) {
            stopQuestionTimer();
            return;
        }
        const left = Math.max(0, session.timerDeadline - Date.now());
        session.timerRemainingMs = left;
        updateTimerDisplay(left, session.timeLimitMs);
        if (left <= 0) {
            handleQuestionTimeout();
        }
    }, 100);
}

function showView(viewId) {
    if (viewId !== 'practiceView') {
        stopQuestionTimer();
    }
    activeView = viewId;
    ['homeView', 'trackView', 'lessonView', 'practiceView', 'statsView', 'resultsView'].forEach(id => {
        el(id).hidden = id !== viewId;
    });
    window.scrollTo(0, 0);
}

function countMasteredInTrack(progress, trackName) {
    return ALL_TRACKS[trackName].filter(s => progress.masteredStages.includes(s.id)).length;
}

function syncUnlockedStages(progress) {
    let changed = false;
    Object.values(ALL_TRACKS).forEach(stages => {
        let highestUnlockedIdx = 0;
        stages.forEach((s, idx) => {
            if (progress.unlockedStages.includes(s.id) || progress.masteredStages.includes(s.id)) {
                highestUnlockedIdx = Math.max(highestUnlockedIdx, idx);
            }
            if (progress.masteredStages.includes(s.id) && idx + 1 < stages.length) {
                highestUnlockedIdx = Math.max(highestUnlockedIdx, idx + 1);
            }
        });
        for (let i = 0; i <= highestUnlockedIdx; i++) {
            const id = stages[i].id;
            if (!progress.unlockedStages.includes(id)) {
                progress.unlockedStages.push(id);
                changed = true;
            }
        }
    });
    if (changed) saveStore(store);
}

function formatFact(q) {
    if (q.op === 'half') return `${q.a} ÷ ${q.b}`;
    return `${q.a} ${q.op} ${q.b}`;
}

function formatPrompt(q) {
    if (q.op === 'make10') return `${q.a} + ? = ${q.b}`;
    return `${formatFact(q)} = ?`;
}

function formatSolvedFact(q) {
    if (q.op === 'make10') return `${q.a} + ${q.ans} = ${q.b}`;
    return `${formatFact(q)} = ${q.ans}`;
}

function renderProfiles() {
    const select = el('profileSelect');
    select.innerHTML = '';

    const guestOpt = document.createElement('option');
    guestOpt.value = 'guest';
    guestOpt.textContent = 'Guest';
    select.appendChild(guestOpt);

    Object.values(store.profiles).forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name;
        select.appendChild(opt);
    });

    select.value = store.activeId;
    el('guestBadge').hidden = store.activeId !== 'guest';
    const progress = getActiveProgress(store);
    el('soundToggleBtn').textContent = progress.muted ? '🔇' : '🔊';
}

function renderHome() {
    activeTrack = null;
    const progress = getActiveProgress(store);
    syncUnlockedStages(progress);
    const totalStages = ALL_TRACKS.addition.length + ALL_TRACKS.multiplication.length;

    const activeProfile = store.activeId !== 'guest' ? store.profiles[store.activeId] : null;
    el('welcomeHeading').textContent = activeProfile
        ? `Hi, ${activeProfile.name}! Choose Your Mission`
        : 'Choose Your Mission';

    el('statMastered').textContent = `${progress.masteredStages.length} / ${totalStages}`;
    el('statSolved').textContent = progress.totalSolved;
    el('statStreak').textContent = progress.streak;

    const addTotal = ALL_TRACKS.addition.length;
    const addDone = countMasteredInTrack(progress, 'addition');
    el('homeAddProgress').textContent = `${addDone} / ${addTotal} Stars`;
    el('homeAddBar').style.width = `${Math.round((addDone / addTotal) * 100)}%`;
    const addRewards = evaluateTrackRewards('addition', ALL_TRACKS.addition, progress.factStats, REWARD_EMOJIS.addition);
    const addRecent = addRewards.milestones.filter(m => m.unlocked).slice(-5).map(m => m.emoji).join(' ');
    el('homeAddRewards').textContent = addRecent
        ? `${addRewards.unlockedCount} / ${REWARD_EMOJIS.addition.length} Badges · ${addRecent}`
        : `0 / ${REWARD_EMOJIS.addition.length} Space Badges`;

    const multTotal = ALL_TRACKS.multiplication.length;
    const multDone = countMasteredInTrack(progress, 'multiplication');
    el('homeMultProgress').textContent = `${multDone} / ${multTotal} Stars`;
    el('homeMultBar').style.width = `${Math.round((multDone / multTotal) * 100)}%`;
    const multRewards = evaluateTrackRewards('multiplication', ALL_TRACKS.multiplication, progress.factStats, REWARD_EMOJIS.multiplication);
    const multRecent = multRewards.milestones.filter(m => m.unlocked).slice(-5).map(m => m.emoji).join(' ');
    el('homeMultRewards').textContent = multRecent
        ? `${multRewards.unlockedCount} / ${REWARD_EMOJIS.multiplication.length} Badges · ${multRecent}`
        : `0 / ${REWARD_EMOJIS.multiplication.length} Space Badges`;

    renderProfiles();
    showView('homeView');
}

function canShowVisual(q) {
    return (
        Boolean(q.visualType) ||
        q.op === 'half' ||
        q.op === 'make10' ||
        (q.op === '+' && q.a <= 10 && q.b <= 10) ||
        (q.op === '×' && (q.a === 0 || q.b === 0 || (q.a > 0 && q.b > 0 && q.a <= 12 && q.b <= 12)))
    );
}

function getStepMeta(step) {
    if (step === 0) {
        return {
            badge: 'Pass 1/3 · Visual + Trick',
            short: 'Pass 1 of 3 · Visual + Trick',
            cta: 'Play Pass 1',
            assist: 'guided',
            pips: ['active', '', '']
        };
    }
    if (step === 1) {
        return {
            badge: 'Pass 2/3 · Trick Only',
            short: 'Pass 2 of 3 · Trick Only',
            cta: 'Play Pass 2',
            assist: 'hint',
            pips: ['done', 'active', '']
        };
    }
    if (step === 2) {
        return {
            badge: 'Pass 3/3 · No Hints',
            short: 'Pass 3 of 3 · Final Test (No Hints)',
            cta: 'Start Final Test',
            assist: 'pure',
            pips: ['done', 'done', 'active']
        };
    }
    if (step === 'retake') {
        return {
            badge: 'Retake · No Hints',
            short: 'Final Test · Quick Retake (No Hints)',
            cta: 'Quick Retake',
            assist: 'pure',
            pips: ['done', 'done', 'retake']
        };
    }
    return {
        badge: 'Timed Recall',
        short: 'Mastered · Timed Recall',
        cta: '⏱ Timed Review',
        assist: 'pure',
        pips: ['done', 'done', 'done']
    };
}

function buildPassProgressMarkup(step) {
    const meta = getStepMeta(step);
    const pipsHtml = meta.pips
        .map(cls => `<span class="pass-pip${cls ? ' ' + cls : ''}"></span>`)
        .join('');
    return `
      <div class="pass-progress">
        <div class="pass-pips" aria-hidden="true">${pipsHtml}</div>
        <span class="pass-label">${meta.short}</span>
      </div>
    `;
}

function renderTrackView(trackName) {
    activeTrack = trackName;
    const meta = TRACK_META[trackName];
    const stages = ALL_TRACKS[trackName];
    const progress = getActiveProgress(store);
    syncUnlockedStages(progress);
    const masteredCount = countMasteredInTrack(progress, trackName);

    renderProfiles();
    el('trackTitle').textContent = meta.heading;
    el('trackProgressText').textContent = `${masteredCount} / ${stages.length} Stars`;
    el('trackDojoBtn').textContent = meta.dojoLabel;
    const exposedStages = getExposedStages(stages, progress);
    const statsSummary = getTrackStatsSummary(exposedStages, progress.factStats);
    el('trackTargetedBtn').textContent = statsSummary.problemAreas.length > 0
        ? `🎯 Tricky (${statsSummary.problemAreas.length})`
        : '🎯 Tricky Review';

    const rewardsInfo = evaluateTrackRewards(trackName, stages, progress.factStats, REWARD_EMOJIS[trackName]);
    el('trackRewardsSummary').textContent = rewardsInfo.nextMilestone
        ? `Badges: ${rewardsInfo.unlockedCount} / ${REWARD_EMOJIS[trackName].length} · Next (${rewardsInfo.nextMilestone.emoji}) at ${rewardsInfo.masteredCount}/${rewardsInfo.nextMilestone.threshold} mastered`
        : `All ${REWARD_EMOJIS[trackName].length} Space Badges Unlocked!`;
    const emojiRow = el('trackRewardsEmojis');
    emojiRow.innerHTML = '';
    rewardsInfo.milestones.forEach(m => {
        const span = document.createElement('span');
        span.className = `reward-badge-chip${m.unlocked ? ' unlocked' : ' locked'}`;
        span.textContent = m.emoji;
        span.title = m.unlocked
            ? `Unlocked at ${m.threshold} mastered (${m.percent}%)`
            : `Unlock at ${m.threshold} mastered (${m.percent}%)`;
        emojiRow.appendChild(span);
    });

    // Highlight the next unlocked unmastered level
    nextUpStage = stages.find(
        s => progress.unlockedStages.includes(s.id) && !progress.masteredStages.includes(s.id)
    ) || null;

    if (nextUpStage) {
        const nextStep = getStageStep(progress, nextUpStage.id);
        const stepMeta = getStepMeta(nextStep);
        el('nextUpBanner').hidden = false;
        el('nextUpTitle').textContent = `Level ${nextUpStage.level}: ${nextUpStage.title}`;
        el('nextUpTrick').textContent = `${stepMeta.short} — ${nextUpStage.trickName}`;
        if (nextStep === 0) {
            el('nextUpPlayBtn').textContent = `Start Level ${nextUpStage.level} Lesson ▶`;
            el('nextUpLessonBtn').hidden = true;
        } else {
            el('nextUpPlayBtn').textContent = `${stepMeta.cta} ▶`;
            el('nextUpLessonBtn').hidden = false;
        }
    } else {
        el('nextUpBanner').hidden = true;
    }

    const container = el('trackGrid');
    container.innerHTML = '';

    stages.forEach(stage => {
        const mastered = progress.masteredStages.includes(stage.id);
        const unlocked = progress.unlockedStages.includes(stage.id);
        const isCurrent = nextUpStage && nextUpStage.id === stage.id;
        const step = getStageStep(progress, stage.id);
        const stepMeta = getStepMeta(step);

        const card = document.createElement('div');
        card.className = `stage-card${mastered ? ' mastered' : ''}${isCurrent ? ' current' : ''}${!unlocked ? ' locked' : ''}`;
        card.innerHTML = `
      <div class="stage-top">
        <span>Level ${stage.level}</span>
        <span class="stage-status">${mastered ? '★ Mastered' : unlocked ? '✦ Open' : '🔒 Locked'}</span>
      </div>
      <h3 class="stage-title">${stage.title}</h3>
      <p class="stage-trick">${stage.trickName}</p>
      ${unlocked && !mastered ? buildPassProgressMarkup(step) : ''}
      <div class="stage-actions"></div>
    `;

        const actions = card.querySelector('.stage-actions');
        if (unlocked) {
            if (step === 0) {
                const lessonBtn = document.createElement('button');
                lessonBtn.className = 'btn btn-primary';
                lessonBtn.textContent = 'Start Lesson ▶';
                lessonBtn.addEventListener('click', () => openLesson(trackName, stage));
                actions.appendChild(lessonBtn);
            } else {
                const btn = document.createElement('button');
                btn.className = mastered ? 'btn btn-secondary' : 'btn btn-primary';
                btn.textContent = stepMeta.cta;
                btn.addEventListener('click', () => startSession('level', trackName, stage));
                actions.appendChild(btn);

                const lessonBtn = document.createElement('button');
                lessonBtn.className = 'btn btn-ghost btn-lesson-mini';
                lessonBtn.textContent = '📖 Lesson';
                lessonBtn.title = `View ${stage.title} lesson`;
                lessonBtn.addEventListener('click', () => openLesson(trackName, stage));
                actions.appendChild(lessonBtn);
            }
        } else {
            const warpBtn = document.createElement('button');
            warpBtn.className = 'btn btn-ghost';
            warpBtn.textContent = `Jump Ahead`;
            warpBtn.addEventListener('click', () => startSession('jump', trackName, stage));
            actions.appendChild(warpBtn);
        }

        container.appendChild(card);
    });

    showView('trackView');
}

function getLessonStartLabel(step) {
    if (step === 0) return 'Got It! Start Pass 1 ▶';
    if (step === 1) return 'Start Pass 2 (Trick Only) ▶';
    if (step === 2) return 'Start Final Test ▶';
    if (step === 'retake') return 'Start Quick Retake ▶';
    return 'Start Timed Review ▶';
}

function getLessonContextBadge(step, fromPractice) {
    if (fromPractice && session) {
        return `Paused · Q ${session.index + 1} / ${session.questions.length}`;
    }
    if (step === 0) return 'Before Pass 1';
    if (step === 1) return 'Pass 2 Review';
    if (step === 2) return 'Final Test Review';
    if (step === 'retake') return 'Retake Review';
    return 'Mastered · Review';
}

function openStageOrLesson(track, stage) {
    const progress = getActiveProgress(store);
    const step = getStageStep(progress, stage.id);
    if (step === 0) {
        openLesson(track, stage, { fromPractice: false });
    } else {
        startSession('level', track, stage);
    }
}

function resumePracticeFromLesson() {
    if (!session) {
        if (activeTrack) renderTrackView(activeTrack);
        else renderHome();
        return;
    }
    showView('practiceView');
    if (session.isTimed && !session.answered && !session.waitingForTimerStart && !session.timedOutCurrent) {
        startQuestionTimer(session.timerRemainingMs ?? session.timeLimitMs);
    }
    focusAnswerBox();
}

function openLesson(track, stage, { fromPractice = false } = {}) {
    activeTrack = track;
    const lesson = LESSONS[stage.id];
    if (!lesson) {
        startSession('level', track, stage);
        return;
    }

    lessonState = {
        track,
        stage,
        fromPractice,
        exampleIndices: lesson.tricks.map(() => 0)
    };

    renderLessonContent();
    showView('lessonView');
}

function renderTrickVisualAndSteps(trick, trickIdx, panel) {
    const exIdx = lessonState.exampleIndices[trickIdx] || 0;
    const ex = trick.examples[exIdx];
    const visualHost = panel.querySelector('.trick-visual-box');
    const stepsList = panel.querySelector('.trick-steps');

    visualHost.innerHTML = '';
    visualHost.appendChild(
        renderLessonVisual(
            trick.visualType,
            ex,
            nextIdx => {
                lessonState.exampleIndices[trickIdx] = nextIdx;
                panel.querySelectorAll('.example-pill').forEach((btn, i) => {
                    btn.classList.toggle('active', i === nextIdx);
                });
                renderTrickVisualAndSteps(trick, trickIdx, panel);
            },
            trick.examples
        )
    );

    stepsList.innerHTML = '';
    const steps = trick.stepsFn(ex);
    steps.forEach(s => {
        const li = document.createElement('li');
        li.className = 'trick-step-item';
        const badge = document.createElement('span');
        badge.className = 'step-tag';
        badge.textContent = s.label;
        const text = document.createElement('span');
        text.className = 'step-text';
        text.textContent = s.text;
        li.append(badge, text);
        stepsList.appendChild(li);
    });
}

function renderLessonContent() {
    if (!lessonState) return;
    const { track, stage, fromPractice } = lessonState;
    const lesson = LESSONS[stage.id];
    const meta = TRACK_META[track];
    const progress = getActiveProgress(store);
    const step = getStageStep(progress, stage.id);

    el('lessonLevelEyebrow').textContent = `${meta.name} · Level ${stage.level} Lesson`;
    el('lessonTitle').textContent = stage.title;
    el('lessonContextBadge').textContent = getLessonContextBadge(step, fromPractice);
    el('lessonSummary').textContent = lesson.summary;

    if (fromPractice) {
        el('lessonBackBtn').textContent = '← Back to Practice';
        el('lessonSecondaryBtn').textContent = `← Exit to ${meta.name}`;
        el('lessonStartBtn').textContent = `Resume Question ${session.index + 1} ▶`;
    } else {
        el('lessonBackBtn').textContent = `← ${meta.name}`;
        el('lessonSecondaryBtn').textContent = '← Back to Levels';
        el('lessonStartBtn').textContent = getLessonStartLabel(step);
    }

    const container = el('lessonTricksContainer');
    container.innerHTML = '';

    lesson.tricks.forEach((trick, trickIdx) => {
        const panel = document.createElement('article');
        panel.className = 'trick-panel';

        const header = document.createElement('div');
        header.className = 'trick-header';
        const badge = document.createElement('span');
        badge.className = 'trick-badge';
        badge.textContent = trick.badge;
        const title = document.createElement('h3');
        title.className = 'trick-title';
        title.textContent = trick.title;
        header.append(badge, title);

        const rule = document.createElement('p');
        rule.className = 'trick-rule';
        rule.textContent = trick.rule;

        const examplesBar = document.createElement('div');
        examplesBar.className = 'trick-examples';
        const examplesLabel = document.createElement('span');
        examplesLabel.className = 'examples-label';
        examplesLabel.textContent = 'Example:';
        examplesBar.appendChild(examplesLabel);

        const op = stage.track === 'addition' ? '+' : '×';
        trick.examples.forEach((ex, exIdx) => {
            const pill = document.createElement('button');
            pill.type = 'button';
            pill.className = `example-pill${exIdx === lessonState.exampleIndices[trickIdx] ? ' active' : ''}`;
            pill.textContent = ex.label || `${ex.a} ${op} ${ex.b}`;
            pill.addEventListener('click', () => {
                lessonState.exampleIndices[trickIdx] = exIdx;
                examplesBar.querySelectorAll('.example-pill').forEach((b, i) => {
                    b.classList.toggle('active', i === exIdx);
                });
                renderTrickVisualAndSteps(trick, trickIdx, panel);
            });
            examplesBar.appendChild(pill);
        });

        const visualBox = document.createElement('div');
        visualBox.className = 'trick-visual-box';

        const stepsList = document.createElement('ul');
        stepsList.className = 'trick-steps';

        panel.append(header, rule, examplesBar, visualBox, stepsList);

        if (trick.tip) {
            const tip = document.createElement('div');
            tip.className = 'trick-tip';
            tip.textContent = `💡 ${trick.tip}`;
            panel.appendChild(tip);
        }

        renderTrickVisualAndSteps(trick, trickIdx, panel);
        container.appendChild(panel);
    });
}

function beginTimedSession() {
    if (!session || !session.waitingForTimerStart) return;
    session.waitingForTimerStart = false;
    el('timedIntroCard').hidden = true;
    el('questionBody').hidden = false;
    renderQuestion();
    focusAnswerBox();
}

function startSession(mode, track, stage = null, options = {}) {
    stopQuestionTimer();
    activeTrack = track;
    const progress = getActiveProgress(store);
    const count = Number(progress.questionCount) || 15;
    const recallSeconds = Number(progress.recallSeconds) || 8;
    const stagesInTrack = ALL_TRACKS[track];
    const meta = TRACK_META[track];

    let questions = [];
    let title = '';
    let badge = '';
    let assist = 'guided';
    let passStep = null;

    if (mode === 'level') {
        passStep = options.passStep !== undefined ? options.passStep : getStageStep(progress, stage.id);
        const stepMeta = getStepMeta(passStep);
        title = `Level ${stage.level}: ${stage.title}`;
        badge = stepMeta.badge;
        assist = stepMeta.assist;

        if (passStep === 0 || passStep === 1 || passStep === 2) {
            questions = buildFullStagePass(stage);
        } else {
            questions = buildLevelRetakeQuiz(stage, progress.stickyFacts, count);
        }
    } else if (mode === 'jump') {
        questions = buildJumpTest(stagesInTrack, stage.id, count);
        title = `Jump to Level ${stage.level}`;
        badge = 'Jump Test (80%)';
        assist = 'pure';
    } else if (mode === 'targeted') {
        const exposedStages = getExposedStages(stagesInTrack, progress);
        questions = buildTargetedReviewQuiz(exposedStages, progress.factStats, count);
        title = `${meta.name} Tricky Review`;
        badge = 'Targeted Review (80% Tricky)';
        assist = 'pure';
    } else {
        questions = buildDojoQuiz(stagesInTrack, progress.stickyFacts, count);
        title = `${meta.name} Mix`;
        badge = 'Timed Mix';
        assist = 'pure';
    }

    const isTimed = mode === 'dojo' || (mode === 'level' && passStep === 'mastered');

    session = {
        mode,
        track,
        stage,
        passStep,
        questions,
        index: 0,
        correct: 0,
        outcomes: [],
        missed: [],
        input: '',
        assist,
        showHint: assist === 'guided' || assist === 'hint',
        showVisual: assist === 'guided',
        attempts: 0,
        missedCurrent: false,
        timedOutCurrent: false,
        guidedTypeAnswer: false,
        flipped: false,
        movedCount: 0,
        answered: false,
        newlyEarnedRewards: [],
        isTimed,
        timeLimitMs: recallSeconds * 1000,
        timerRemainingMs: null,
        timerDeadline: null,
        waitingForTimerStart: isTimed,
        consecutiveTimedMisses: 0,
        maxConsecutiveTimedMisses: 0,
        coachDismissed: false
    };

    el('timedCoachBanner').hidden = true;
    timedCoachAction = null;

    el('backToTrackBtn').textContent = `← ${meta.name}`;
    el('practiceTitle').textContent = title;
    el('practiceModeBadge').textContent = badge;
    el('practiceAssistToggle').hidden = !(mode === 'dojo' || mode === 'targeted' || (mode === 'level' && passStep === 'mastered'));
    updateAssistChips();
    el('questionTimerWrap').hidden = true;

    if (isTimed) {
        el('progressText').textContent = `0 / ${questions.length}`;
        el('progressBarFill').style.width = '0%';
        el('practiceLessonBtn').hidden = true;
        el('timedIntroText').textContent =
            `You will have ${recallSeconds} seconds to answer each question (${questions.length} total). If time runs out, it counts as a wrong answer. Ready?`;
        el('timedIntroCard').hidden = false;
        el('questionBody').hidden = true;
        showView('practiceView');
        el('startTimedBtn').focus({ preventScroll: true });
    } else {
        el('timedIntroCard').hidden = true;
        el('questionBody').hidden = false;
        renderQuestion();
        showView('practiceView');
        focusAnswerBox();
    }
}

function showRewardToast(unlockedList) {
    if (!unlockedList.length) return;
    const toast = el('rewardToast');
    const emojis = unlockedList.map(m => m.emoji).join(' ');
    const last = unlockedList[unlockedList.length - 1];
    toast.textContent = `New Space Badge${unlockedList.length > 1 ? 's' : ''} Unlocked! ${emojis} (${last.percent}% mastered)`;
    toast.hidden = false;
    if (rewardToastTimeoutId) clearTimeout(rewardToastTimeoutId);
    rewardToastTimeoutId = setTimeout(() => {
        toast.hidden = true;
    }, 3500);
}

function focusAnswerBox() {
    const box = el('answerBox');
    if (box && !el('practiceView').hidden) {
        box.focus({ preventScroll: true });
    }
}

function updateAssistChips() {
    document.querySelectorAll('#practiceAssistToggle .chip').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.assist === session.assist);
    });
}

function getCurrentLessonStage() {
    if (!session) return null;
    if (session.mode === 'level') return session.stage;
    if (session.mode === 'dojo' || session.mode === 'targeted') {
        const q = session.questions[session.index];
        return ALL_TRACKS[session.track].find(s => s.id === q?.stageId) || null;
    }
    return null;
}

function getMultiplicationSplit(q, stageId, flipped) {
    if (stageId === 'mult-11-12' || (!stageId && (q.a === 11 || q.a === 12))) {
        return {
            axis: flipped ? 'col' : 'row',
            splitAt: 10,
            partA: 10,
            partB: q.a - 10,
            other: q.b
        };
    }

    if (stageId === 'mult-6-7-8' || (!stageId && q.a >= 6 && q.a <= 8 && q.b >= 6 && q.b <= 8)) {
        return {
            axis: flipped ? 'col' : 'row',
            splitAt: 5,
            partA: 5,
            partB: q.a - 5,
            other: q.b
        };
    }

    if (stageId === 'mult-3') {
        const threeIsA = q.a === 3;
        const other = threeIsA ? q.b : q.a;
        const splitOnRow = threeIsA ? !flipped : flipped;
        return {
            axis: splitOnRow ? 'row' : 'col',
            splitAt: 2,
            partA: 2,
            partB: 1,
            other
        };
    }

    return null;
}

function renderVisual(q) {
    const stage = el('visualStage');
    stage.innerHTML = '';
    if (!session.showVisual) return;

    if (q.visualType) {
        const wrap = document.createElement('div');
        wrap.className = 'practice-trick-visual';
        wrap.appendChild(renderPracticeVisual(q.visualType, q));
        stage.appendChild(wrap);
        return;
    }

    if (q.op === '+' && q.a <= 10 && q.b <= 10) {
        const aCount = q.a;
        const bCount = q.b;
        const need = Math.max(0, 10 - aCount);
        const move = Math.min(session.movedCount, bCount, need);

        const wrap = document.createElement('div');
        wrap.className = 'ten-frames';

        const frame1 = document.createElement('div');
        frame1.className = 'ten-frame';
        for (let i = 0; i < 10; i++) {
            const cell = document.createElement('div');
            cell.className = 'tf-cell';
            if (i < aCount) cell.classList.add('tf-dot-a');
            else if (i < aCount + move) cell.classList.add('tf-dot-b');
            frame1.appendChild(cell);
        }

        const frame2 = document.createElement('div');
        frame2.className = 'ten-frame';
        for (let i = 0; i < 10; i++) {
            const cell = document.createElement('div');
            cell.className = 'tf-cell';
            if (i < bCount - move) {
                cell.classList.add('tf-dot-b');
                cell.title = 'Tap to move star into the first 10-frame';
                cell.addEventListener('click', () => {
                    if (session.movedCount < need && session.movedCount < bCount) {
                        session.movedCount++;
                        renderVisual(q);
                    }
                });
            }
            frame2.appendChild(cell);
        }

        wrap.appendChild(frame1);
        wrap.appendChild(frame2);
        stage.appendChild(wrap);
        return;
    }

    if (q.op === 'half') {
        const stageId = session.mode === 'level' ? session.stage?.id : (q.stageId || null);
        const isTensHalf = stageId === 'mult-half-10' || (!stageId && q.a > 24);
        const wrap = document.createElement('div');
        wrap.className = 'practice-half-wrap';

        if (isTensHalf) {
            const tens = q.a / 10;
            const isEven = tens % 2 === 0;
            const wholeBars = isEven ? tens / 2 : (tens - 1) / 2;

            const sides = document.createElement('div');
            sides.className = 'half-grid-sides';

            const makeHalfSide = (isKeep) => {
                const side = document.createElement('div');
                side.className = `half-side ${isKeep ? 'keep' : 'cut'}`;
                const lbl = document.createElement('div');
                lbl.className = `half-side-label ${isKeep ? 'cyan' : 'muted'}`;
                lbl.textContent = isKeep ? 'Keep this half' : 'Cut away';
                const row = document.createElement('div');
                row.className = 'ten-bars-row';
                for (let i = 0; i < wholeBars; i++) {
                    const bar = document.createElement('span');
                    bar.className = `ten-bar-pill${isKeep ? '' : ' dimmed'}`;
                    bar.textContent = '10';
                    row.appendChild(bar);
                }
                if (!isEven) {
                    const five = document.createElement('span');
                    five.className = `ten-bar-pill ${isKeep ? 'half-five' : 'dimmed'}`;
                    five.textContent = '5';
                    row.appendChild(five);
                }
                side.append(lbl, row);
                return side;
            };

            const cut = document.createElement('div');
            cut.className = 'half-cut-line';
            const badge = document.createElement('span');
            badge.className = 'cut-badge';
            badge.textContent = '✂ Half';
            cut.appendChild(badge);

            sides.append(makeHalfSide(true), cut, makeHalfSide(false));
            wrap.appendChild(sides);
        } else {
            const half = q.a / 2;
            const split = document.createElement('div');
            split.className = 'half-twin-split';

            const makeRowBox = (isKeep) => {
                const side = document.createElement('div');
                side.className = `half-side ${isKeep ? 'keep' : 'cut'}`;
                const lbl = document.createElement('div');
                lbl.className = `half-side-label ${isKeep ? 'cyan' : 'muted'}`;
                lbl.textContent = isKeep ? 'Keep 1 twin half' : 'Other half';
                const grid = document.createElement('div');
                grid.className = 'mini-array-grid compact';
                grid.style.gridTemplateColumns = `repeat(${half}, 13px)`;
                for (let i = 0; i < half; i++) {
                    const dot = document.createElement('span');
                    dot.className = `mini-dot ${isKeep ? 'cyan' : 'dimmed'}`;
                    grid.appendChild(dot);
                }
                side.append(lbl, grid);
                return side;
            };

            const cut = document.createElement('div');
            cut.className = 'half-h-cut-line';
            const badge = document.createElement('span');
            badge.className = 'cut-badge';
            badge.textContent = '✂ Half';
            cut.appendChild(badge);

            split.append(makeRowBox(true), cut, makeRowBox(false));
            wrap.appendChild(split);
        }

        stage.appendChild(wrap);
        return;
    }

    if (q.op === '×' && (q.a === 0 || q.b === 0)) {
        const other = q.a === 0 ? q.b : q.a;
        const wrap = document.createElement('div');
        wrap.className = 'practice-zero-wrap';
        const pill = document.createElement('div');
        pill.className = 'practice-zero-pill';
        pill.textContent = `${other} × 0`;
        const ray = document.createElement('span');
        ray.className = 'practice-zero-ray';
        ray.textContent = 'Wiped out to 0!';
        wrap.append(pill, ray);
        stage.appendChild(wrap);
        return;
    }

    if (q.op === '×' && q.a > 0 && q.b > 0 && q.a <= 12 && q.b <= 12) {
        const rows = session.flipped ? q.b : q.a;
        const cols = session.flipped ? q.a : q.b;
        const stageId = session.mode === 'level' ? session.stage?.id : (q.stageId || null);
        const split = getMultiplicationSplit(q, stageId, session.flipped);

        const wrap = document.createElement('div');
        wrap.className = 'array-wrap';

        const grid = document.createElement('div');
        grid.className = 'array-grid';
        grid.style.gridTemplateColumns = `repeat(${cols}, 15px)`;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const dot = document.createElement('div');
                dot.className = 'array-dot';
                if (split) {
                    const index = split.axis === 'row' ? r : c;
                    if (index >= split.splitAt) dot.classList.add('split-b');
                }
                grid.appendChild(dot);
            }
        }

        const flipBtn = document.createElement('button');
        flipBtn.className = 'btn btn-ghost btn-sm';
        flipBtn.textContent = `Flip: ${rows}×${cols} ↔ ${cols}×${rows}`;
        flipBtn.addEventListener('click', () => {
            session.flipped = !session.flipped;
            renderVisual(q);
        });

        wrap.appendChild(grid);
        if (split) {
            const legend = document.createElement('div');
            legend.className = 'array-legend';
            legend.innerHTML = `
              <span class="legend-item"><span class="legend-swatch"></span>${split.partA} × ${split.other}</span>
              <span class="legend-plus">+</span>
              <span class="legend-item"><span class="legend-swatch split-b"></span>${split.partB} × ${split.other}</span>
            `;
            wrap.appendChild(legend);
        }
        wrap.appendChild(flipBtn);
        stage.appendChild(wrap);
    }
}

function renderQuestion() {
    const q = session.questions[session.index];
    const total = session.questions.length;

    session.attempts = 0;
    session.missedCurrent = false;
    session.timedOutCurrent = false;
    session.guidedTypeAnswer = false;
    session.showHint = session.assist === 'guided' || session.assist === 'hint';
    session.showVisual = session.assist === 'guided';

    el('progressText').textContent = `${session.index + 1} / ${total}`;
    el('progressBarFill').style.width = `${(session.index / total) * 100}%`;
    el('equationDisplay').textContent = formatPrompt(q);
    el('practiceLessonBtn').hidden = !getCurrentLessonStage();

    const hintEl = el('hintDisplay');
    hintEl.className = 'hint-banner';
    hintEl.textContent = session.showHint ? `Trick: ${q.hint}` : '';

    const visualEl = el('visualStage');
    visualEl.className = 'visual-stage';

    const answerBox = el('answerBox');
    answerBox.value = session.input;
    answerBox.readOnly = false;
    answerBox.className = 'answer-box';
    updateAnswerGhost();
    el('feedbackMsg').textContent = '';
    el('submitAnswerBtn').textContent = 'Check Answer';
    renderVisual(q);
    if (session.isTimed && !session.waitingForTimerStart) {
        startQuestionTimer();
    } else {
        stopQuestionTimer();
        el('questionTimerWrap').hidden = true;
    }
}

function updateAnswerGhost() {
    const ghost = el('answerGhost');
    const answerBox = el('answerBox');
    if (!ghost || !answerBox) return;
    if (!session || !session.guidedTypeAnswer) {
        ghost.hidden = true;
        ghost.innerHTML = '';
        answerBox.classList.remove('guided-trace');
        answerBox.placeholder = '?';
        return;
    }

    const q = session.questions[session.index];
    const target = String(q.ans);
    const typed = session.input || '';
    const slotCount = Math.max(target.length, typed.length);

    ghost.innerHTML = '';
    for (let i = 0; i < slotCount; i++) {
        const span = document.createElement('span');
        if (i < typed.length) {
            const matches = i < target.length && typed[i] === target[i];
            span.className = `ghost-char ${matches ? 'typed' : 'mismatch'}`;
            span.textContent = typed[i];
        } else {
            span.className = 'ghost-char guide';
            span.textContent = target[i];
        }
        ghost.appendChild(span);
    }

    ghost.hidden = false;
    answerBox.classList.add('guided-trace');
    answerBox.placeholder = '';
}

function triggerWrongRetry() {
    const answerBox = el('answerBox');
    answerBox.classList.remove('wrong-retry');
    void answerBox.offsetWidth;
    answerBox.classList.add('wrong-retry');
    focusAnswerBox();
}

function submitAnswer() {
    if (!session) return;
    if (session.answered) {
        nextQuestion();
        return;
    }
    if (session.input === '') return;

    const progress = getActiveProgress(store);
    const q = session.questions[session.index];
    const val = Number(session.input);
    const key = `${q.a}${q.op}${q.b}`;
    const answerBox = el('answerBox');

    if (val === q.ans) {
        stopQuestionTimer();
        session.answered = true;
        answerBox.readOnly = true;
        progress.totalSolved++;

        if (!session.missedCurrent) {
            session.correct++;
            session.outcomes[session.index] = true;
            session.consecutiveTimedMisses = 0;
            el('timedCoachBanner').hidden = true;
            progress.streak++;
            recordFactOutcome(progress, q, true);
            const newlyEarned = syncTrackRewards(
                progress,
                session.track,
                ALL_TRACKS[session.track],
                REWARD_EMOJIS[session.track]
            );
            if (newlyEarned.length > 0) {
                session.newlyEarnedRewards.push(...newlyEarned);
                showRewardToast(newlyEarned);
                playLevelUp(progress.muted);
            }
            if (progress.stickyFacts[key]) {
                progress.stickyFacts[key] = Math.max(0, progress.stickyFacts[key] - 1);
            }
            el('feedbackMsg').textContent = 'Spot on! ✦';
        } else if (session.guidedTypeAnswer) {
            session.guidedTypeAnswer = false;
            updateAnswerGhost();
            el('feedbackMsg').textContent = `Good job typing ${q.ans}! (${formatSolvedFact(q)}) ⭐`;
        } else {
            el('feedbackMsg').textContent = `${pickEffortPraise(session.timedOutCurrent)} (${formatSolvedFact(q)})`;
        }

        answerBox.className = 'answer-box correct';
        playCorrect(progress.muted);
        saveStore(store);
        el('submitAnswerBtn').textContent =
            session.index + 1 < session.questions.length ? 'Next Question →' : 'See Results';
        return;
    }

    session.attempts++;
    if (!session.missedCurrent) {
        session.missedCurrent = true;
        session.outcomes[session.index] = false;
        progress.streak = 0;
        progress.stickyFacts[key] = (progress.stickyFacts[key] || 0) + 1;
        recordFactOutcome(progress, q, false);
        session.missed.push(q);
        saveStore(store);
        recordTimedMissIfNeeded();
    }

    playWrong(progress.muted);

    if (!session.showHint) {
        session.input = '';
        answerBox.value = '';
        session.showHint = true;
        const hintEl = el('hintDisplay');
        hintEl.textContent = `Trick: ${q.hint}`;
        hintEl.className = 'hint-banner revealed';
        el('feedbackMsg').textContent = 'Good try! Use the trick and try again.';
        triggerWrongRetry();
        return;
    }

    if (!session.showVisual && canShowVisual(q)) {
        session.input = '';
        answerBox.value = '';
        session.showVisual = true;
        renderVisual(q);
        el('visualStage').className = 'visual-stage revealed';
        el('feedbackMsg').textContent = 'Nice effort! Check the picture and try one more time.';
        triggerWrongRetry();
        return;
    }

    if (session.attempts === 1 && session.assist === 'guided') {
        session.input = '';
        answerBox.value = '';
        el('feedbackMsg').textContent = 'Good effort! Check the picture and try again.';
        triggerWrongRetry();
        return;
    }

    if (session.guidedTypeAnswer) {
        session.input = '';
        answerBox.value = '';
        updateAnswerGhost();
        el('feedbackMsg').textContent = `Almost! Type ${q.ans} in the box to continue.`;
        triggerWrongRetry();
        return;
    }

    stopQuestionTimer();
    session.guidedTypeAnswer = true;
    session.input = '';
    answerBox.value = '';
    answerBox.readOnly = false;
    answerBox.className = 'answer-box';
    updateAnswerGhost();
    el('feedbackMsg').textContent = `Nice try! The correct answer was ${q.ans}. Type ${q.ans}.`;
    triggerWrongRetry();
}

function nextQuestion() {
    session.index++;
    session.input = '';
    session.flipped = false;
    session.movedCount = 0;
    session.timedOutCurrent = false;
    session.guidedTypeAnswer = false;
    session.answered = false;

    if (session.index >= session.questions.length) {
        finishSession();
    } else {
        renderQuestion();
        focusAnswerBox();
    }
}

function setResultsStatus(variant, text) {
    const badge = el('resultsStatusBadge');
    const card = el('resultsCard');
    badge.hidden = false;
    badge.className = `results-status-badge ${variant}`;
    badge.textContent = text;
    card.classList.toggle('passed', variant === 'passed');
}

function finishSession() {
    const progress = getActiveProgress(store);
    const result = evaluateQuiz(session.correct, session.questions.length);
    const stages = ALL_TRACKS[session.track];
    const meta = TRACK_META[session.track];

    resultsPrimaryAction = null;
    resultsRetryAction = null;
    resultsAltAction = null;
    el('resultsBackBtn').textContent = `← ${meta.name}`;
    el('progressBarFill').style.width = '100%';

    const retryBtn = el('retryBtn');
    const nextBtn = el('nextLevelBtn');
    const altBtn = el('resultsAltBtn');
    const resultsLessonBtn = el('resultsLessonBtn');
    retryBtn.hidden = false;
    retryBtn.className = 'btn btn-secondary btn-lg';
    nextBtn.hidden = true;
    nextBtn.className = 'btn btn-primary btn-lg';
    altBtn.hidden = true;
    altBtn.className = 'btn btn-secondary btn-lg';
    resultsLessonBtn.hidden = !(session.mode === 'level' && session.stage);

    el('resultsStatusBadge').hidden = true;
    el('resultsCard').classList.remove('passed');

    if (session.mode === 'dojo') {
        if (result.passed) {
            setResultsStatus('passed', '✓ YOU PASSED! 🎉');
            el('resultsIcon').textContent = '🏆';
            el('resultsTitle').textContent = 'You Passed the Mix Challenge!';
            el('resultsSummary').textContent = `You got ${result.correctCount} out of ${result.totalCount} right in time (${result.percent}%)!`;
            el('resultsDetail').textContent = 'Way to go! You answered quickly and accurately across the whole galaxy!';
            playLevelUp(progress.muted);
        } else {
            setResultsStatus('encourage', 'NICE EFFORT! 💪');
            el('resultsIcon').textContent = '🌌';
            el('resultsTitle').textContent = 'Great Mix Practice!';
            el('resultsSummary').textContent = `You got ${result.correctCount} out of ${result.totalCount} in time (${result.percent}%). Get ${result.required} out of ${result.totalCount} (80%) to pass!`;
            el('resultsDetail').textContent = 'Great effort! Tricky facts will show up more often next time to help you get even faster.';
        }
        retryBtn.textContent = result.passed ? 'Play Mix Again' : 'Try Mix Again';
        resultsRetryAction = () => startSession('dojo', session.track);
    } else if (session.mode === 'targeted') {
        if (result.passed) {
            setResultsStatus('passed', '✓ YOU PASSED! 🎉');
            el('resultsIcon').textContent = '🏆';
            el('resultsTitle').textContent = 'You Passed Tricky Review!';
            el('resultsSummary').textContent = `You got ${result.correctCount} out of ${result.totalCount} right on the first try (${result.percent}%)!`;
            el('resultsDetail').textContent = 'Amazing work conquering your tricky facts!';
            playLevelUp(progress.muted);
        } else {
            setResultsStatus('encourage', 'NICE EFFORT! 💪');
            el('resultsIcon').textContent = '🎯';
            el('resultsTitle').textContent = 'Great Focus on Tricky Facts!';
            el('resultsSummary').textContent = `You got ${result.correctCount} out of ${result.totalCount} on the first try (${result.percent}%). Get ${result.required} out of ${result.totalCount} (80%) to pass!`;
            el('resultsDetail').textContent = 'Great persistence! Missed facts stay prioritized until you build a streak.';
        }
        retryBtn.textContent = 'Practice Tricky Ones Again';
        resultsRetryAction = () => startSession('targeted', session.track);
    } else if (session.mode === 'level' && session.passStep === 0) {
        const outcome = evaluatePassOutcome(0, session.outcomes);
        const currentStored = getStageStep(progress, session.stage.id);
        if (outcome.passed) {
            if (currentStored === 0) {
                setStageStep(progress, session.stage.id, 1);
                saveStore(store);
            }
            playLevelUp(progress.muted);
            setResultsStatus('passed', '✓ PASS 1 PASSED! ⭐');
            el('resultsIcon').textContent = '✨';
            el('resultsTitle').textContent = 'Pass 1 Complete!';
            el('resultsSummary').textContent = `You got ${result.correctCount} out of ${result.totalCount} right on the first try (${result.percent}%)!`;
            el('resultsDetail').textContent = 'Nice work with Visual + Trick! Ready for Pass 2 with Trick Only?';
            retryBtn.textContent = 'Practice Pass 1 Again';
            resultsRetryAction = () => startSession('level', session.track, session.stage, { passStep: 0 });
            nextBtn.hidden = false;
            nextBtn.textContent = 'Start Pass 2 (Trick Only) →';
            resultsPrimaryAction = () => startSession('level', session.track, session.stage, { passStep: 1 });
        } else if (outcome.passedSecondHalfOnly) {
            const half = outcome.secondHalf;
            setResultsStatus('encourage', 'NICE EFFORT! 💪');
            el('resultsIcon').textContent = '💡';
            el('resultsTitle').textContent = 'Strong Finish — Review Recommended';
            el('resultsSummary').textContent = `First-try score: ${result.correctCount} / ${result.totalCount} (${result.percent}% overall, ${half.correctCount} / ${half.totalCount} = ${half.percent}% on the second half). Passing is ${result.required} / ${result.totalCount} (80%).`;
            el('resultsDetail').textContent = 'You got the hang of the trick in the second half! We recommend reviewing the lesson or practicing Pass 1 again, or you can continue to Pass 2.';
            retryBtn.className = 'btn btn-primary btn-lg';
            retryBtn.textContent = 'Practice Pass 1 Again';
            resultsRetryAction = () => startSession('level', session.track, session.stage, { passStep: 0 });
            nextBtn.hidden = false;
            nextBtn.className = 'btn btn-secondary btn-lg';
            nextBtn.textContent = 'Continue to Pass 2 →';
            resultsPrimaryAction = () => {
                if (getStageStep(progress, session.stage.id) === 0) {
                    setStageStep(progress, session.stage.id, 1);
                    saveStore(store);
                }
                startSession('level', session.track, session.stage, { passStep: 1 });
            };
        } else {
            setResultsStatus('encourage', 'NICE EFFORT! 💪');
            el('resultsIcon').textContent = '🛸';
            el('resultsTitle').textContent = 'Review & Try Pass 1 Again';
            el('resultsSummary').textContent = `First-try score: ${result.correctCount} / ${result.totalCount} (${result.percent}%). Passing is ${result.required} / ${result.totalCount} (80%).`;
            el('resultsDetail').textContent = 'Let’s review the lesson and the tricky ones below, then try Pass 1 again with visuals!';
            retryBtn.className = 'btn btn-primary btn-lg';
            retryBtn.textContent = 'Try Pass 1 Again ▶';
            resultsRetryAction = () => startSession('level', session.track, session.stage, { passStep: 0 });
        }
    } else if (session.mode === 'level' && session.passStep === 1) {
        const outcome = evaluatePassOutcome(1, session.outcomes);
        const currentStored = getStageStep(progress, session.stage.id);
        const nextStep = currentStored === 'retake' ? 'retake' : 2;
        if (outcome.passed) {
            if (currentStored === 0 || currentStored === 1) {
                setStageStep(progress, session.stage.id, 2);
                saveStore(store);
            }
            playLevelUp(progress.muted);
            setResultsStatus('passed', '✓ PASS 2 PASSED! 🚀');
            el('resultsIcon').textContent = '🚀';
            el('resultsTitle').textContent = 'Pass 2 Complete!';
            el('resultsSummary').textContent = `You got ${result.correctCount} out of ${result.totalCount} right on the first try (${result.percent}%)!`;
            el('resultsDetail').textContent = nextStep === 'retake'
                ? 'Great warm-up! Now try the shorter retake with no hints.'
                : 'Now show what you know on the Final Pass — no visual and no trick!';
            retryBtn.textContent = 'Practice Pass 2 Again';
            resultsRetryAction = () => startSession('level', session.track, session.stage, { passStep: 1 });
            nextBtn.hidden = false;
            nextBtn.textContent = nextStep === 'retake' ? 'Try Quick Retake →' : 'Start Final Pass (No Hints) →';
            resultsPrimaryAction = () => startSession('level', session.track, session.stage, { passStep: nextStep });
        } else if (outcome.canContinue) {
            setResultsStatus('encourage', 'ALMOST THERE! 💪');
            el('resultsIcon').textContent = '💡';
            el('resultsTitle').textContent = 'Almost Ready for the Final Pass!';
            el('resultsSummary').textContent = `First-try score: ${result.correctCount} / ${result.totalCount} (${result.percent}%). Passing is ${result.required} / ${result.totalCount} (80%).`;
            el('resultsDetail').textContent = 'Practice Pass 2 again or go back to Pass 1 to see visuals for every problem — or continue to the Final Pass if you feel ready.';
            altBtn.hidden = false;
            altBtn.textContent = 'Back to Pass 1 (Visuals)';
            resultsAltAction = () => startSession('level', session.track, session.stage, { passStep: 0 });
            retryBtn.className = 'btn btn-primary btn-lg';
            retryBtn.textContent = 'Practice Pass 2 Again';
            resultsRetryAction = () => startSession('level', session.track, session.stage, { passStep: 1 });
            nextBtn.hidden = false;
            nextBtn.className = 'btn btn-secondary btn-lg';
            nextBtn.textContent = nextStep === 'retake' ? 'Try Quick Retake →' : 'Continue to Final Pass →';
            resultsPrimaryAction = () => {
                if (currentStored === 0 || currentStored === 1) {
                    setStageStep(progress, session.stage.id, 2);
                    saveStore(store);
                }
                startSession('level', session.track, session.stage, { passStep: nextStep });
            };
        } else {
            setResultsStatus('encourage', 'NICE EFFORT! 💪');
            el('resultsIcon').textContent = '🛸';
            el('resultsTitle').textContent = 'Let’s Practice Pass 2 Again!';
            el('resultsSummary').textContent = `First-try score: ${result.correctCount} / ${result.totalCount} (${result.percent}%). Score at least ${outcome.minResult.required} / ${result.totalCount} (50%) to move on.`;
            el('resultsDetail').textContent = 'Retake Pass 2 using the tricks, or go back to Pass 1 to get visuals on every problem first.';
            altBtn.hidden = false;
            altBtn.textContent = 'Back to Pass 1 (Visuals)';
            resultsAltAction = () => startSession('level', session.track, session.stage, { passStep: 0 });
            retryBtn.className = 'btn btn-primary btn-lg';
            retryBtn.textContent = 'Retake Pass 2 (Trick Only) ▶';
            resultsRetryAction = () => startSession('level', session.track, session.stage, { passStep: 1 });
        }
    } else if (session.mode === 'level' && (session.passStep === 2 || session.passStep === 'retake')) {
        el('resultsSummary').textContent = `First-try score: ${result.correctCount} / ${result.totalCount} (${result.percent}%). Passing is ${result.required} / ${result.totalCount} (80%) without hints.`;
        if (result.passed) {
            unlockThroughStage(progress, stages, session.stage.id, true);
            saveStore(store);
            playLevelUp(progress.muted);
            setResultsStatus('passed', '✓ STAR MASTERED! 🌟');
            el('resultsIcon').textContent = '🌟';
            el('resultsTitle').textContent = 'Star Lit!';
            el('resultsDetail').textContent = `You mastered ${session.stage.title} with no hints!`;
            retryBtn.textContent = 'Practice Again';
            resultsRetryAction = () => startSession('level', session.track, session.stage, { passStep: 'mastered' });
            const idx = stages.findIndex(s => s.id === session.stage.id);
            const nextStage = idx !== -1 ? stages[idx + 1] : null;
            if (nextStage) {
                nextBtn.hidden = false;
                nextBtn.textContent = `Play Level ${nextStage.level} →`;
                resultsPrimaryAction = () => openStageOrLesson(session.track, nextStage);
            }
        } else {
            if (!progress.masteredStages.includes(session.stage.id)) {
                setStageStep(progress, session.stage.id, 'retake');
                saveStore(store);
            }
            setResultsStatus('encourage', 'ALMOST THERE! 💪');
            el('resultsIcon').textContent = '🛸';
            el('resultsTitle').textContent = 'Almost There!';
            el('resultsDetail').textContent = 'Review the tricky ones below, then try a shorter retake without hints!';
            retryBtn.textContent = 'Practice with Tricks';
            resultsRetryAction = () => startSession('level', session.track, session.stage, { passStep: 1 });
            nextBtn.hidden = false;
            nextBtn.textContent = 'Try Quick Retake →';
            resultsPrimaryAction = () => startSession('level', session.track, session.stage, { passStep: 'retake' });
        }
    } else if (session.mode === 'level' && session.passStep === 'mastered') {
        if (result.passed) {
            setResultsStatus('passed', '✓ YOU PASSED! 🎉');
            el('resultsIcon').textContent = '🏆';
            el('resultsTitle').textContent = 'You Passed Timed Review!';
            el('resultsSummary').textContent = `You got ${result.correctCount} out of ${result.totalCount} right in time (${result.percent}%)!`;
            el('resultsDetail').textContent = `Super fast recall! Awesome job on ${session.stage.title}!`;
            retryBtn.textContent = 'Play Timed Review Again';
            playLevelUp(progress.muted);
        } else {
            setResultsStatus('encourage', 'NICE EFFORT! 💪');
            el('resultsIcon').textContent = '🚀';
            el('resultsTitle').textContent = 'Great Practice — Keep Going!';
            el('resultsSummary').textContent = `You got ${result.correctCount} out of ${result.totalCount} in time (${result.percent}%). Get ${result.required} out of ${result.totalCount} (80%) to pass!`;
            el('resultsDetail').textContent = 'Speed takes practice, and every try makes your brain faster!';
            retryBtn.textContent = 'Try Timed Review Again';
        }
        resultsRetryAction = () => startSession('level', session.track, session.stage, { passStep: 'mastered' });
    } else if (session.mode === 'jump') {
        el('resultsSummary').textContent = `First-try score: ${result.correctCount} / ${result.totalCount} (${result.percent}%). Passing is ${result.required} / ${result.totalCount} (80%).`;
        if (result.passed) {
            unlockThroughStage(progress, stages, session.stage.id, false);
            saveStore(store);
            playLevelUp(progress.muted);
            setResultsStatus('passed', '✓ JUMP PASSED! 🌟');
            el('resultsIcon').textContent = '🌟';
            el('resultsTitle').textContent = `Jumped to Level ${session.stage.level}!`;
            el('resultsDetail').textContent = `${session.stage.title} is now unlocked and earlier stars are lit.`;
            retryBtn.textContent = 'Retake Jump Test';
            resultsRetryAction = () => startSession('jump', session.track, session.stage);
            nextBtn.hidden = false;
            nextBtn.textContent = `Play Level ${session.stage.level} →`;
            resultsPrimaryAction = () => openStageOrLesson(session.track, session.stage);
        } else {
            setResultsStatus('encourage', 'ALMOST THERE! 💪');
            el('resultsIcon').textContent = '🛸';
            el('resultsTitle').textContent = 'Almost There!';
            el('resultsDetail').textContent = 'Take a peek at the tricky ones below and try again.';
            retryBtn.textContent = 'Try Again';
            resultsRetryAction = () => startSession('jump', session.track, session.stage);
        }
    }

    if (!result.passed && session.isTimed && session.maxConsecutiveTimedMisses >= TIMED_STRUGGLE_STREAK) {
        const rec = getTimedStruggleRecommendation(Math.round(session.timeLimitMs / 1000), session.mode);
        altBtn.hidden = false;
        altBtn.className = 'btn btn-primary btn-lg';
        if (rec.action === 'increase_timer') {
            el('resultsDetail').textContent += ` Tip: Try increasing your timer from ${rec.currentSeconds}s to ${rec.nextSeconds}s for a steadier pace.`;
            altBtn.textContent = `⏱ Use ${rec.nextSeconds}s & Retry`;
            resultsAltAction = () => {
                progress.recallSeconds = rec.nextSeconds;
                saveStore(store);
                if (resultsRetryAction) resultsRetryAction();
            };
        } else if (rec.action === 'redo_pass3') {
            el('resultsDetail').textContent += ' Tip: Try redoing Pass 3 without a timer first to build comfort!';
            altBtn.textContent = '📝 Redo Pass 3 (No Timer)';
            resultsAltAction = () => startSession('level', session.track, session.stage, { passStep: 2 });
        } else {
            el('resultsDetail').textContent += ' Tip: Try Untimed Tricky Review to practice without a clock!';
            altBtn.textContent = '🎯 Try Untimed Tricky Review';
            resultsAltAction = () => startSession('targeted', session.track);
        }
    }

    if (session.newlyEarnedRewards?.length > 0) {
        const rewardBanner = el('resultsRewardsBanner');
        rewardBanner.hidden = false;
        rewardBanner.textContent = `🎉 New Space Badge${session.newlyEarnedRewards.length > 1 ? 's' : ''} Earned: ${session.newlyEarnedRewards.map(m => m.emoji).join(' ')}`;
    } else {
        el('resultsRewardsBanner').hidden = true;
    }

    if (session.missed.length > 0) {
        el('missedSection').hidden = false;
        el('missedList').innerHTML = '';
        session.missed.forEach(m => {
            const li = document.createElement('li');
            li.textContent = `${formatSolvedFact(m)} — ${m.hint}`;
            el('missedList').appendChild(li);
        });
    } else {
        el('missedSection').hidden = true;
    }

    showView('resultsView');
}

function handleKeyInput(key) {
    if (!session || el('practiceView').hidden) return;
    if (session.answered) return;
    if (key === 'clear') session.input = '';
    else if (key === 'back') session.input = session.input.slice(0, -1);
    else if (/^\d$/.test(key) && session.input.length < 4) session.input += key;
    const answerBox = el('answerBox');
    answerBox.classList.remove('wrong-retry');
    answerBox.value = session.input;
    updateAnswerGhost();
}

function renderFactStatList(listEl, items, emptyText, isProblemList) {
    listEl.innerHTML = '';
    if (!items.length) {
        const empty = document.createElement('li');
        empty.className = 'fact-stat-empty muted';
        empty.textContent = emptyText;
        listEl.appendChild(empty);
        return;
    }
    items.slice(0, 12).forEach(item => {
        const li = document.createElement('li');
        li.className = 'fact-stat-row';

        const label = document.createElement('span');
        label.className = 'fact-stat-label';
        label.textContent = item.op === 'make10'
            ? `${item.a} + ? = ${item.b} → ${item.ans}`
            : `${item.label} = ${item.ans}`;

        const pills = document.createElement('span');
        pills.className = 'fact-stat-pills';

        const accPill = document.createElement('span');
        accPill.className = `stat-pill ${isProblemList ? 'red' : 'green'}`;
        accPill.textContent = isProblemList
            ? `Missed ${item.wrong}/${item.attempts}`
            : `${item.accuracy}% (${item.correct}/${item.attempts})`;

        const streakPill = document.createElement('span');
        streakPill.className = `stat-pill ${item.isMastered ? 'gold' : 'cyan'}`;
        streakPill.textContent = item.isMastered
            ? `★ ${item.streak} streak (best ${item.bestStreak})`
            : `Streak ${item.streak}/${FACT_MASTERY_STREAK}`;

        pills.append(accPill, streakPill);
        li.append(label, pills);
        listEl.appendChild(li);
    });
}

function renderStatsView(trackName = statsTrack || activeTrack || 'addition', fromView = null) {
    statsTrack = trackName;
    if (fromView) statsReturnView = fromView;
    const progress = getActiveProgress(store);
    const stages = ALL_TRACKS[trackName];
    const summary = getTrackStatsSummary(stages, progress.factStats);

    el('statsTabAddition').classList.toggle('active', trackName === 'addition');
    el('statsTabMultiplication').classList.toggle('active', trackName === 'multiplication');
    el('statsBackBtn').textContent = statsReturnView === 'trackView' && activeTrack
        ? `← ${TRACK_META[activeTrack].name}`
        : '← Home';

    el('statsPracticed').textContent = `${summary.practicedCount} / ${summary.totalDistinct}`;
    el('statsMasteredFacts').textContent = String(summary.masteredCount);
    el('statsAccuracy').textContent = summary.totalAttempts ? `${summary.accuracyPercent}%` : '—';

    const rewardsInfo = evaluateTrackRewards(trackName, stages, progress.factStats, REWARD_EMOJIS[trackName]);
    el('statsRewardsProgress').textContent = `${rewardsInfo.unlockedCount} / ${REWARD_EMOJIS[trackName].length} Badges`;
    const grid = el('statsRewardsGrid');
    grid.innerHTML = '';
    rewardsInfo.milestones.forEach(m => {
        const slot = document.createElement('div');
        slot.className = `reward-slot${m.unlocked ? ' unlocked' : ' locked'}`;
        const emojiEl = document.createElement('span');
        emojiEl.className = 'reward-slot-emoji';
        emojiEl.textContent = m.emoji;
        const metaEl = document.createElement('span');
        metaEl.className = 'reward-slot-meta';
        metaEl.textContent = m.unlocked ? `${m.percent}% ✓` : `${m.threshold} facts`;
        slot.append(emojiEl, metaEl);
        grid.appendChild(slot);
    });

    renderFactStatList(
        el('problemAreasList'),
        summary.problemAreas,
        'No missed problems yet — keep flying!',
        true
    );
    renderFactStatList(
        el('strongestFactsList'),
        summary.strongestFacts,
        'Practice a few questions to build your streaks!',
        false
    );

    showView('statsView');
}

function refreshCurrentLandingView() {
    if (activeView === 'statsView') {
        renderStatsView(statsTrack);
    } else if ((activeView === 'trackView' || activeView === 'lessonView') && activeTrack) {
        renderTrackView(activeTrack);
    } else {
        renderHome();
    }
}

/* Events */
el('brandHome').addEventListener('click', renderHome);
el('brandHome').addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        renderHome();
    }
});

el('openAdditionBtn').addEventListener('click', () => renderTrackView('addition'));
el('openMultiplicationBtn').addEventListener('click', () => renderTrackView('multiplication'));

el('trackBackHomeBtn').addEventListener('click', renderHome);
el('trackStatsBtn').addEventListener('click', () => {
    renderStatsView(activeTrack || 'addition', 'trackView');
});
el('trackRewardsBtn').addEventListener('click', () => {
    renderStatsView(activeTrack || 'addition', 'trackView');
});
el('openStatsBtn').addEventListener('click', () => {
    const returnTo = activeView === 'trackView' ? 'trackView' : 'homeView';
    renderStatsView(activeTrack || 'addition', returnTo);
});
el('statsBackBtn').addEventListener('click', () => {
    if (statsReturnView === 'trackView' && activeTrack) renderTrackView(activeTrack);
    else renderHome();
});
el('statsTabAddition').addEventListener('click', () => renderStatsView('addition'));
el('statsTabMultiplication').addEventListener('click', () => renderStatsView('multiplication'));
el('trackDojoBtn').addEventListener('click', () => {
    if (activeTrack) startSession('dojo', activeTrack);
});
el('trackTargetedBtn').addEventListener('click', () => {
    if (activeTrack) startSession('targeted', activeTrack);
});
el('statsTargetedBtn').addEventListener('click', () => {
    startSession('targeted', statsTrack || activeTrack || 'addition');
});
el('nextUpPlayBtn').addEventListener('click', () => {
    if (activeTrack && nextUpStage) openStageOrLesson(activeTrack, nextUpStage);
});
el('nextUpLessonBtn').addEventListener('click', () => {
    if (activeTrack && nextUpStage) openLesson(activeTrack, nextUpStage);
});

el('lessonBackBtn').addEventListener('click', () => {
    if (lessonState?.fromPractice) resumePracticeFromLesson();
    else if (activeTrack) renderTrackView(activeTrack);
    else renderHome();
});
el('lessonSecondaryBtn').addEventListener('click', () => {
    if (activeTrack) renderTrackView(activeTrack);
    else renderHome();
});
el('lessonStartBtn').addEventListener('click', () => {
    if (!lessonState) return;
    if (lessonState.fromPractice) {
        resumePracticeFromLesson();
    } else {
        startSession('level', lessonState.track, lessonState.stage);
    }
});

el('practiceLessonBtn').addEventListener('click', () => {
    const stage = getCurrentLessonStage();
    if (session && stage) {
        pauseQuestionTimer();
        openLesson(session.track, stage, { fromPractice: true });
    }
});

el('startTimedBtn').addEventListener('click', beginTimedSession);
el('timedCoachActionBtn').addEventListener('click', () => {
    if (timedCoachAction) timedCoachAction();
});
el('timedCoachDismissBtn').addEventListener('click', () => {
    if (session) session.coachDismissed = true;
    el('timedCoachBanner').hidden = true;
    focusAnswerBox();
});

el('backToTrackBtn').addEventListener('click', () => {
    if (activeTrack) renderTrackView(activeTrack);
    else renderHome();
});
el('resultsBackBtn').addEventListener('click', () => {
    if (activeTrack) renderTrackView(activeTrack);
    else renderHome();
});
el('resultsLessonBtn').addEventListener('click', () => {
    if (session?.mode === 'level' && session.stage) {
        openLesson(session.track, session.stage, { fromPractice: false });
    }
});
el('resultsAltBtn').addEventListener('click', () => {
    if (resultsAltAction) resultsAltAction();
});
el('retryBtn').addEventListener('click', () => {
    if (resultsRetryAction) resultsRetryAction();
});
el('nextLevelBtn').addEventListener('click', () => {
    if (resultsPrimaryAction) resultsPrimaryAction();
});

el('submitAnswerBtn').addEventListener('click', submitAnswer);

el('keypad').addEventListener('click', e => {
    const btn = e.target.closest('button[data-key]');
    if (btn) handleKeyInput(btn.dataset.key);
});

el('answerBox').addEventListener('input', e => {
    if (!session || session.answered) {
        e.target.value = session ? session.input : '';
        return;
    }
    const cleaned = e.target.value.replace(/\D/g, '').slice(0, 4);
    session.input = cleaned;
    e.target.value = cleaned;
    e.target.classList.remove('wrong-retry');
    updateAnswerGhost();
});

function getTypedDigit(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return null;
    const code = e.code || '';
    if (/^\d$/.test(e.key)) return e.key;
    if (/^Numpad(\d)$/.test(code)) return code.slice(6);
    if (/^Digit(\d)$/.test(code) && !e.shiftKey) return code.slice(5);
    return null;
}

window.addEventListener('keydown', e => {
    const profileModalOpen = !el('profileModal').hidden;
    const settingsModalOpen = !el('settingsModal').hidden;

    if (e.key === 'Escape') {
        if (profileModalOpen) {
            el('profileModal').hidden = true;
            return;
        }
        if (settingsModalOpen) {
            el('settingsModal').hidden = true;
            return;
        }
    }

    if (profileModalOpen || settingsModalOpen) return;
    if (!el('lessonView').hidden && lessonState?.fromPractice && e.key === 'Escape') {
        e.preventDefault();
        resumePracticeFromLesson();
        return;
    }
    if (el('practiceView').hidden || !session) return;

    if (session.waitingForTimerStart) {
        if (e.key === 'Enter' || e.code === 'NumpadEnter') {
            e.preventDefault();
            beginTimedSession();
        }
        return;
    }

    const answerBox = el('answerBox');
    const inAnswerBox = e.target === answerBox;
    const targetTag = e.target?.tagName;
    if (!inAnswerBox && (targetTag === 'INPUT' || targetTag === 'TEXTAREA')) return;

    if (e.key === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        submitAnswer();
        return;
    }

    if (e.key === 'Escape') {
        e.preventDefault();
        handleKeyInput('clear');
        return;
    }

    // When focused inside answerBox, let native <input> handle normal typing and Backspace/Delete,
    // except NumLock-off Numpad keys which browsers don't insert as digits.
    if (inAnswerBox) {
        if (/^Numpad(\d)$/.test(e.code || '') && !/^\d$/.test(e.key)) {
            e.preventDefault();
            handleKeyInput(e.code.slice(6));
        }
        return;
    }

    if (e.key === 'Backspace') {
        e.preventDefault();
        handleKeyInput('back');
    } else if (e.key === 'Delete') {
        e.preventDefault();
        handleKeyInput('clear');
    } else {
        const digit = getTypedDigit(e);
        if (digit !== null) {
            e.preventDefault();
            handleKeyInput(digit);
        }
    }
}, true);

document.querySelectorAll('#practiceAssistToggle .chip').forEach(btn => {
    btn.addEventListener('click', () => {
        if (!session) return;
        session.assist = btn.dataset.assist;
        session.showHint = session.assist === 'guided' || session.assist === 'hint';
        session.showVisual = session.assist === 'guided';
        updateAssistChips();
        const q = session.questions[session.index];
        const hintEl = el('hintDisplay');
        hintEl.className = 'hint-banner';
        hintEl.textContent = session.showHint ? `Trick: ${q.hint}` : '';
        el('visualStage').className = 'visual-stage';
        renderVisual(q);
    });
});

el('profileSelect').addEventListener('change', e => {
    store.activeId = e.target.value;
    saveStore(store);
    e.target.blur();
    refreshCurrentLandingView();
});

el('soundToggleBtn').addEventListener('click', () => {
    const progress = getActiveProgress(store);
    progress.muted = !progress.muted;
    saveStore(store);
    renderProfiles();
});

el('newProfileBtn').addEventListener('click', () => {
    el('settingsModal').hidden = true;
    el('profileNameInput').value = '';
    el('profileModal').hidden = false;
    el('profileNameInput').focus();
});

['closeProfileBtn', 'cancelProfileBtn'].forEach(id => {
    el(id).addEventListener('click', () => { el('profileModal').hidden = true; });
});

el('profileModal').addEventListener('click', e => {
    if (e.target === el('profileModal')) el('profileModal').hidden = true;
});

el('newProfileForm').addEventListener('submit', e => {
    e.preventDefault();
    const created = createProfile(store, el('profileNameInput').value);
    if (created) {
        el('profileModal').hidden = true;
        refreshCurrentLandingView();
    }
});

el('settingsBtn').addEventListener('click', () => {
    const progress = getActiveProgress(store);
    el('questionCountSelect').value = String(progress.questionCount || 15);
    el('recallTimeSelect').value = String(progress.recallSeconds || 8);
    const isGuest = store.activeId === 'guest';
    el('settingsProfileName').textContent = isGuest
        ? 'Guest (Not Saved)'
        : store.profiles[store.activeId]?.name || 'Pilot';
    el('deleteProfileBtn').hidden = isGuest;
    el('settingsModal').hidden = false;
});

el('closeSettingsBtn').addEventListener('click', () => { el('settingsModal').hidden = true; });
el('settingsModal').addEventListener('click', e => {
    if (e.target === el('settingsModal')) el('settingsModal').hidden = true;
});

el('questionCountSelect').addEventListener('change', e => {
    const progress = getActiveProgress(store);
    progress.questionCount = Number(e.target.value);
    saveStore(store);
});

el('recallTimeSelect').addEventListener('change', e => {
    const progress = getActiveProgress(store);
    progress.recallSeconds = Number(e.target.value);
    saveStore(store);
});

el('resetProgressBtn').addEventListener('click', () => {
    if (confirm('Reset progress for the current pilot?')) {
        resetActiveProgress(store);
        el('settingsModal').hidden = true;
        refreshCurrentLandingView();
    }
});

el('deleteProfileBtn').addEventListener('click', () => {
    if (store.activeId !== 'guest' && confirm('Delete this pilot profile permanently?')) {
        deleteProfile(store, store.activeId);
        el('settingsModal').hidden = true;
        refreshCurrentLandingView();
    }
});

initStarfield();
renderHome();
