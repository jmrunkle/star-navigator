import { ALL_TRACKS } from './data.js';
import {
    loadStore,
    saveStore,
    createProfile,
    deleteProfile,
    resetActiveProgress,
    getActiveProgress
} from './storage.js';
import {
    buildLevelQuiz,
    buildJumpTest,
    buildDojoQuiz,
    evaluateQuiz,
    unlockThroughStage
} from './engine.js';
import { playCorrect, playWrong, playLevelUp } from './audio.js';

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
let session = null; // { mode, track, stage, questions, index, correct, missed, input, assist, flipped, movedCount, answered }
let nextUpStage = null;
let resultsNextStage = null;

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

function showView(viewId) {
    activeView = viewId;
    ['homeView', 'trackView', 'practiceView', 'resultsView'].forEach(id => {
        el(id).hidden = id !== viewId;
    });
    window.scrollTo(0, 0);
}

function countMasteredInTrack(progress, trackName) {
    return ALL_TRACKS[trackName].filter(s => progress.masteredStages.includes(s.id)).length;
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

    const multTotal = ALL_TRACKS.multiplication.length;
    const multDone = countMasteredInTrack(progress, 'multiplication');
    el('homeMultProgress').textContent = `${multDone} / ${multTotal} Stars`;
    el('homeMultBar').style.width = `${Math.round((multDone / multTotal) * 100)}%`;

    renderProfiles();
    showView('homeView');
}

function renderTrackView(trackName) {
    activeTrack = trackName;
    const meta = TRACK_META[trackName];
    const stages = ALL_TRACKS[trackName];
    const progress = getActiveProgress(store);
    const masteredCount = countMasteredInTrack(progress, trackName);

    renderProfiles();
    el('trackTitle').textContent = meta.heading;
    el('trackProgressText').textContent = `${masteredCount} / ${stages.length} Stars`;
    el('trackDojoBtn').textContent = meta.dojoLabel;

    // Highlight the next unlocked unmastered level
    nextUpStage = stages.find(
        s => progress.unlockedStages.includes(s.id) && !progress.masteredStages.includes(s.id)
    ) || null;

    if (nextUpStage) {
        el('nextUpBanner').hidden = false;
        el('nextUpTitle').textContent = `Level ${nextUpStage.level}: ${nextUpStage.title}`;
        el('nextUpTrick').textContent = nextUpStage.trickName;
        el('nextUpPlayBtn').textContent = `Play Level ${nextUpStage.level} ▶`;
    } else {
        el('nextUpBanner').hidden = true;
    }

    const container = el('trackGrid');
    container.innerHTML = '';

    stages.forEach(stage => {
        const mastered = progress.masteredStages.includes(stage.id);
        const unlocked = progress.unlockedStages.includes(stage.id);
        const isCurrent = nextUpStage && nextUpStage.id === stage.id;

        const card = document.createElement('div');
        card.className = `stage-card${mastered ? ' mastered' : ''}${isCurrent ? ' current' : ''}${!unlocked ? ' locked' : ''}`;
        card.innerHTML = `
      <div class="stage-top">
        <span>Level ${stage.level}</span>
        <span class="stage-status">${mastered ? '★ Mastered' : unlocked ? '✦ Open' : '🔒 Locked'}</span>
      </div>
      <h3 class="stage-title">${stage.title}</h3>
      <p class="stage-trick">${stage.trickName}</p>
      <div class="stage-actions"></div>
    `;

        const actions = card.querySelector('.stage-actions');
        if (unlocked) {
            const btn = document.createElement('button');
            btn.className = mastered ? 'btn btn-secondary' : 'btn btn-primary';
            btn.textContent = mastered ? 'Play Again' : 'Play';
            btn.addEventListener('click', () => startSession('level', trackName, stage));
            actions.appendChild(btn);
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

function startSession(mode, track, stage = null) {
    activeTrack = track;
    const progress = getActiveProgress(store);
    const count = Number(progress.questionCount) || 15;
    const stagesInTrack = ALL_TRACKS[track];
    const meta = TRACK_META[track];

    let questions = [];
    let title = '';
    let badge = '';

    if (mode === 'level') {
        questions = buildLevelQuiz(stage, count);
        title = `Level ${stage.level}: ${stage.title}`;
        badge = 'Practice';
    } else if (mode === 'jump') {
        questions = buildJumpTest(stagesInTrack, stage.id, count);
        title = `Jump to Level ${stage.level}`;
        badge = 'Jump Test (80%)';
    } else {
        questions = buildDojoQuiz(stagesInTrack, progress.stickyFacts, count);
        title = `${meta.name} Mix`;
        badge = 'Mixed Review';
    }

    session = {
        mode,
        track,
        stage,
        questions,
        index: 0,
        correct: 0,
        missed: [],
        input: '',
        assist: mode === 'jump' ? 'pure' : 'guided',
        flipped: false,
        movedCount: 0,
        answered: false
    };

    el('backToTrackBtn').textContent = `← ${meta.name}`;
    el('practiceTitle').textContent = title;
    el('practiceModeBadge').textContent = badge;
    el('practiceAssistToggle').hidden = mode === 'jump';
    updateAssistChips();
    renderQuestion();
    showView('practiceView');
    focusAnswerBox();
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

function renderVisual(q) {
    const stage = el('visualStage');
    stage.innerHTML = '';
    if (session.assist !== 'guided') return;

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

    if (q.op === '×' && q.a > 0 && q.b > 0 && q.a <= 12 && q.b <= 12) {
        const rows = session.flipped ? q.b : q.a;
        const cols = session.flipped ? q.a : q.b;

        const wrap = document.createElement('div');
        wrap.className = 'array-wrap';

        const grid = document.createElement('div');
        grid.className = 'array-grid';
        grid.style.gridTemplateColumns = `repeat(${cols}, 15px)`;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const dot = document.createElement('div');
                dot.className = 'array-dot';
                if (rows >= 6 && r >= 5) dot.classList.add('split-b');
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
        wrap.appendChild(flipBtn);
        stage.appendChild(wrap);
    }
}

function renderQuestion() {
    const q = session.questions[session.index];
    const total = session.questions.length;
    el('progressText').textContent = `${session.index + 1} / ${total}`;
    el('progressBarFill').style.width = `${(session.index / total) * 100}%`;
    el('equationDisplay').textContent = `${q.a} ${q.op} ${q.b} = ?`;
    el('hintDisplay').textContent = session.assist === 'pure' ? '' : `Trick: ${q.hint}`;
    const answerBox = el('answerBox');
    answerBox.value = session.input;
    answerBox.readOnly = false;
    answerBox.className = 'answer-box';
    el('feedbackMsg').textContent = '';
    el('submitAnswerBtn').textContent = 'Check Answer';
    renderVisual(q);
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
    session.answered = true;
    el('answerBox').readOnly = true;

    if (val === q.ans) {
        session.correct++;
        progress.totalSolved++;
        progress.streak++;
        if (progress.stickyFacts[key]) {
            progress.stickyFacts[key] = Math.max(0, progress.stickyFacts[key] - 1);
        }
        el('answerBox').classList.add('correct');
        el('feedbackMsg').textContent = 'Spot on! ✦';
        playCorrect(progress.muted);
    } else {
        progress.streak = 0;
        progress.stickyFacts[key] = (progress.stickyFacts[key] || 0) + 1;
        session.missed.push(q);
        el('answerBox').classList.add('wrong');
        el('feedbackMsg').textContent = `Not quite — ${q.a} ${q.op} ${q.b} = ${q.ans} (${q.hint})`;
        playWrong(progress.muted);
    }

    saveStore(store);
    el('submitAnswerBtn').textContent =
        session.index + 1 < session.questions.length ? 'Next Question →' : 'See Results';
}

function nextQuestion() {
    session.index++;
    session.input = '';
    session.flipped = false;
    session.movedCount = 0;
    session.answered = false;

    if (session.index >= session.questions.length) {
        finishSession();
    } else {
        renderQuestion();
        focusAnswerBox();
    }
}

function finishSession() {
    const progress = getActiveProgress(store);
    const result = evaluateQuiz(session.correct, session.questions.length);
    const stages = ALL_TRACKS[session.track];
    const meta = TRACK_META[session.track];

    resultsNextStage = null;
    el('resultsBackBtn').textContent = `← ${meta.name}`;
    el('progressBarFill').style.width = '100%';
    el('resultsSummary').textContent = `Score: ${result.correctCount} / ${result.totalCount} (${result.percent}%). Passing is ${result.required} / ${result.totalCount} (80%).`;

    if (session.mode === 'dojo') {
        el('resultsIcon').textContent = '🌌';
        el('resultsTitle').textContent = 'Mix Practice Complete!';
        el('resultsDetail').textContent = 'Tricky facts will show up more often next time to help you master them.';
        if (result.passed) playLevelUp(progress.muted);
    } else if (result.passed) {
        el('resultsIcon').textContent = '🌟';
        if (session.mode === 'jump') {
            unlockThroughStage(progress, stages, session.stage.id, false);
            el('resultsTitle').textContent = `Jumped to Level ${session.stage.level}!`;
            el('resultsDetail').textContent = `${session.stage.title} is now unlocked and earlier stars are lit.`;
            resultsNextStage = session.stage;
        } else {
            unlockThroughStage(progress, stages, session.stage.id, true);
            el('resultsTitle').textContent = 'Star Lit!';
            el('resultsDetail').textContent = `You mastered ${session.stage.title}!`;
            const idx = stages.findIndex(s => s.id === session.stage.id);
            if (idx !== -1 && stages[idx + 1]) {
                resultsNextStage = stages[idx + 1];
            }
        }
        saveStore(store);
        playLevelUp(progress.muted);
    } else {
        el('resultsIcon').textContent = '🛸';
        el('resultsTitle').textContent = 'Almost There!';
        el('resultsDetail').textContent = 'Take a peek at the tricky ones below and try again.';
    }

    if (resultsNextStage) {
        el('nextLevelBtn').hidden = false;
        el('nextLevelBtn').textContent = `Play Level ${resultsNextStage.level} →`;
    } else {
        el('nextLevelBtn').hidden = true;
    }

    if (session.missed.length > 0) {
        el('missedSection').hidden = false;
        el('missedList').innerHTML = '';
        session.missed.forEach(m => {
            const li = document.createElement('li');
            li.textContent = `${m.a} ${m.op} ${m.b} = ${m.ans} — ${m.hint}`;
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
    el('answerBox').value = session.input;
}

function refreshCurrentLandingView() {
    if (activeView === 'trackView' && activeTrack) {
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
el('trackDojoBtn').addEventListener('click', () => {
    if (activeTrack) startSession('dojo', activeTrack);
});
el('nextUpPlayBtn').addEventListener('click', () => {
    if (activeTrack && nextUpStage) startSession('level', activeTrack, nextUpStage);
});

el('backToTrackBtn').addEventListener('click', () => {
    if (activeTrack) renderTrackView(activeTrack);
    else renderHome();
});
el('resultsBackBtn').addEventListener('click', () => {
    if (activeTrack) renderTrackView(activeTrack);
    else renderHome();
});
el('retryBtn').addEventListener('click', () => startSession(session.mode, session.track, session.stage));
el('nextLevelBtn').addEventListener('click', () => {
    if (session && resultsNextStage) {
        startSession('level', session.track, resultsNextStage);
    }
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
    if (el('practiceView').hidden || !session) return;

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
        updateAssistChips();
        renderQuestion();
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
