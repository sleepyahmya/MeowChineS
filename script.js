// =====================
// MEOWCHINE (Slots game)
// =====================
// This file controls:
// - reel animation + stopping on chosen symbols
// - win/lose logic (jackpot, pity win, near-miss)
// - UI updates (streak/coins/result)
// - visual effects (confetti + jackpot overlay)
// - audio tones + reaction gifs (happy/laugh)

const symbols = [
    { src: 'cats/cat1.png', name: 'Cat 1' },
    { src: 'cats/cat2.png', name: 'Cat 2' },
    { src: 'cats/cat3.png', name: 'Cat 3' },
    { src: 'cats/cat4.png', name: 'Cat 4' },
    { src: 'cats/cat5.png', name: 'Cat 5' },
    { src: 'cats/cat6.png', name: 'Cat 6' }
];


const reels = [
    document.getElementById('reel1'),
    document.getElementById('reel2'),
    document.getElementById('reel3')
];
const spinButton     = document.getElementById('spin');
const resultText     = document.getElementById('result');
const reactionEl     = document.getElementById('reaction');
const happyAudio     = document.getElementById('happy-audio');
const laughAudio     = document.getElementById('laugh-audio');
const reelFrame      = document.querySelector('.reel-frame');
const winStreakEl    = document.getElementById('win-streak');
const coinCountEl    = document.getElementById('coin-count');
const bestStreakEl   = document.getElementById('best-streak');
const confettiContainer = document.getElementById('confetti-container');
const jackpotOverlay = document.getElementById('jackpot-overlay');
const lever          = document.querySelector('.lever');
const coinSlot       = document.getElementById('coin-slot');
const musicToggle    = document.getElementById('music-toggle');

let isSpinning    = false;
let lossStreak    = 0;
let winStreak     = 0;
let bestStreak    = 0;
let coins         = 10;
let audioUnlocked = false;
let idleTimer     = null;
let musicOn       = false;
let audioCtx      = null;
let musicNode     = null;

const loseTaunts = [
    "meow better luck next time 😹",
    "the cats are laughing at you 😂",
    "not even close bestie 💀",
    "skill issue? maybe? 🐾",
    "the cats said no 🙅‍♀️",
    "try again... or don't 😼",
    "lol. just lol. 😹",
    "the machine is judging you rn 👀"
];

const nearMissTaunts = [
    "SO CLOSE!! almost... 😭",
    "2 out of 3 ain't bad... wait yes it is 😹",
    "the cats are teasing you 😼",
    "almost had it!! try again! 🔥"
];

function ensureAudioCtx() {
    if (audioCtx) return audioCtx;
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new Ctx();
    } catch(e) { audioCtx = null; }
    return audioCtx;
}

function playTone(freq = 440, duration = 0.12, type = 'sine', gain = 0.08) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(gain, ctx.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + duration + 0.02);
}

function playWinTone()     { playTone(880, 0.28, 'sine', 0.12); setTimeout(() => playTone(1320, 0.18, 'sine', 0.08), 100); }
function playLoseTone()    { playTone(220, 0.28, 'sine', 0.08); }
function playJackpotTone() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => playTone(f, 0.3, 'sine', 0.12), i * 120));
}

let spinSoundTimer = null;
function startSpinSound() {
    stopSpinSound();
    const freqs = [250, 300, 340, 390, 420];
    let i = 0;
    spinSoundTimer = setInterval(() => {
        const f = freqs[i % freqs.length];
        playTone(f, 0.06, 'square', 0.11);
        i++;
    }, 90);
}

function stopSpinSound() {
    if (spinSoundTimer) {
        clearInterval(spinSoundTimer);
        spinSoundTimer = null;
    }
}


function startBgMusic() {
    const ctx = ensureAudioCtx();
    if (!ctx || musicNode) return;
    const notes = [330, 392, 440, 392, 330, 294, 330, 0];
    let step = 0;
    function playNext() {
        if (!musicOn) { musicNode = null; return; }
        if (notes[step] > 0) playTone(notes[step], 0.18, 'triangle', 0.04);
        step = (step + 1) % notes.length;
        musicNode = setTimeout(playNext, 280);
    }
    playNext();
}

function stopBgMusic() {
    if (musicNode) { clearTimeout(musicNode); musicNode = null; }
}

function setMusicButtonState() {
    if (!musicToggle) return;
    musicToggle.textContent = musicOn ? '♫' : '🔇';
    musicToggle.setAttribute('aria-pressed', String(musicOn));
}

function toggleMusic() {
    musicOn = !musicOn;
    if (musicOn) {
        startBgMusic();
    } else {
        stopBgMusic();
    }
    setMusicButtonState();
}

function getRandomSymbol() { return symbols[Math.floor(Math.random() * symbols.length)]; }

function getLoseSymbols() {
    let s;
    do { s = [getRandomSymbol(), getRandomSymbol(), getRandomSymbol()]; }
    while (s.every(x => x.name === s[0].name));
    return s;
}

function setReelSymbol(reel, symbol) {
    reel.innerHTML = `<img src="${symbol.src}" alt="${symbol.name}" loading="lazy" />`;
}

function isNearMiss(syms) {
    return syms[0].name === syms[1].name || syms[1].name === syms[2].name || syms[0].name === syms[2].name;
}

function updateStats() {
    winStreakEl.textContent = `${winStreak} 🔥`;
    winStreakEl.className = 'stat-value' + (winStreak >= 3 ? ' streak-hot' : '');
    coinCountEl.textContent = `${coins}`;
    bestStreakEl.textContent = bestStreak;
}

function spawnConfetti() {
    const colors = ['#ffd700','#ff6ec7','#ff4444','#44ff88','#44aaff','#ffffff'];
    for (let i = 0; i < 80; i++) {
        const el = document.createElement('div');
        el.className = 'confetti-piece';
        el.style.cssText = `
            left: ${Math.random() * 100}vw;
            background: ${colors[Math.floor(Math.random() * colors.length)]};
            width: ${6 + Math.random() * 8}px;
            height: ${6 + Math.random() * 8}px;
            border-radius: ${Math.random() > 0.5 ? '50%' : '2px'};
            animation-duration: ${1.5 + Math.random() * 2}s;
            animation-delay: ${Math.random() * 0.5}s;
        `;
        confettiContainer.appendChild(el);
        el.addEventListener('animationend', () => el.remove());
    }
}

function showJackpot() {
    jackpotOverlay.classList.add('show');
    playJackpotTone();
    spawnConfetti();
    setTimeout(() => jackpotOverlay.classList.remove('show'), 3000);
}

function startIdleTimer() {
    clearIdleTimer();
    idleTimer = setTimeout(() => {
        reels.forEach(r => r.classList.add('idle'));
    }, 5000);
}

function clearIdleTimer() {
    if (idleTimer) clearTimeout(idleTimer);
    reels.forEach(r => r.classList.remove('idle'));
}

function showReaction(type) {
    if (!reactionEl) return;
    const laughVariants = ['cats/laugh1.jpe','cats/laugh2.jpe','cats/laugh3.jpe'];
    const src = type === 'happy' ? 'cats/happy.gif' : laughVariants[Math.floor(Math.random() * laughVariants.length)];
    reactionEl.innerHTML = `<img src="${src}" alt="reaction" loading="lazy" />`;
    reactionEl.classList.add('show');
}

function hideReaction() {
    if (!reactionEl) return;
    reactionEl.classList.remove('show');
    setTimeout(() => { if (reactionEl) reactionEl.innerHTML = ''; }, 400);
}

function stopReactionAudio() {
    [happyAudio, laughAudio].forEach(a => { if (a) { a.onended = null; a.pause(); a.currentTime = 0; } });
}

function stopAllSounds() {
    stopSpinSound();
    stopReactionAudio();
}

function playAudio(which) {
    try {
        const audio = which === 'happy' ? happyAudio : laughAudio;
        if (audio) {
            audio.currentTime = 0;
            audio.onended = () => hideReaction();
            audio.play().catch(() => {});
        }
    } catch(e) {}
}

function showResult(message, type) {
    resultText.innerHTML = message;
    resultText.className = 'result' + (type ? ` ${type}` : '');
}

function insertCoin() {
    if (isSpinning) return;
    coins++;
    updateStats();
    showResult('Coin inserted! +1 credit 🪙', 'win');
    if (coinSlot) {
        coinSlot.classList.remove('coin-pulse');
        void coinSlot.offsetWidth;
        coinSlot.classList.add('coin-pulse');
    }
}

function spin() {
    // Guard against double spins while reels are still animating.
    if (isSpinning) return;

    // Prevent negative coins.
    if (coins <= 0) { showResult('No coins left! 😿 Refresh to refill!', 'lose'); return; }

    // Reset UI/FX state for the new spin.
    clearIdleTimer();
    stopAllSounds();
    hideReaction();

    // Some browsers require a user gesture before audio can play.
    if (!audioUnlocked) {
        ensureAudioCtx();
        [happyAudio, laughAudio].forEach(a => {
            if (a) { a.muted = true; a.play().then(() => { a.pause(); a.currentTime = 0; }).catch(() => {}); }
        });
        setTimeout(() => { [happyAudio, laughAudio].forEach(a => { if (a) a.muted = false; }); }, 150);
        audioUnlocked = true;
    }

    coins--;
    isSpinning = true;
    spinButton.disabled = true;
    showResult('Spinning...', '');
    updateStats();

    // Lever animation for feedback.
    if (lever) {
        lever.classList.add('pull');
        setTimeout(() => { if (lever) lever.classList.remove('pull'); }, 520);
    }

    // Start reel animations and spin SFX.
    reels.forEach(r => { r.classList.add('spin'); r.classList.remove('bounce'); });
    startSpinSound();

    // Visual streak bonus when player is close to/at the bonus threshold.
    if (winStreak >= 3) reelFrame.classList.add('streak-bonus');

    // Decide outcome — balanced so you actually lose!
    // Cap: after 4 consecutive wins, you're FORCED to lose.
    const forceLose   = winStreak >= 4;
    const isJackpot   = winStreak >= 3 && !forceLose && Math.random() < 0.4;
    const isPityWin   = lossStreak >= 5 && !forceLose;
    const shouldWin   = forceLose ? false : (isJackpot || isPityWin || Math.random() < 0.3);
    const finalSymbols = shouldWin ? Array(3).fill(getRandomSymbol()) : getLoseSymbols();
    const delays = [700, 1100, 1500];

    // Animate each reel independently, then stop on the chosen final symbol.
    reels.forEach((reel, index) => {
        let t0 = performance.now();
        let interval = null;
        const startSpeed = 70;
        const endSpeed   = 120;
        const spinDuration = delays[index];

        function tick() {
            const elapsed = performance.now() - t0;
            const p = Math.min(1, elapsed / spinDuration);
            const gap = startSpeed + (endSpeed - startSpeed) * p;
            setReelSymbol(reel, getRandomSymbol());
            interval = setTimeout(tick, gap);
        }

        interval = setTimeout(tick, startSpeed);

        setTimeout(() => {
            clearTimeout(interval);

            // Restart bounce animation right as the final symbol lands.
            reel.classList.remove('bounce');
            void reel.offsetWidth;

            setReelSymbol(reel, finalSymbols[index]);
            reel.classList.add('bounce');

            // Only finalize the round after the last reel stops.
            if (index === reels.length - 1) {
                reels.forEach(r => r.classList.remove('spin'));
                reelFrame.classList.remove('streak-bonus');
                stopSpinSound();

                if (shouldWin) {
                    // Win payout + streak tracking.
                    lossStreak = 0;
                    winStreak++;
                    if (winStreak > bestStreak) bestStreak = winStreak;
                    coins += 3;
                    updateStats();

                    if (isJackpot) {
                        showResult('🌟 JACKPOT!! 🌟', 'win');
                        showJackpot();
                    } else {
                        showResult('<strong>WIN!</strong> +3 coins 🪙', 'win');
                        spawnConfetti();
                    }

                    if (reelFrame) {
                        reelFrame.classList.remove('win-flash');
                        void reelFrame.offsetWidth;
                        reelFrame.classList.add('win-flash');
                        setTimeout(() => reelFrame.classList.remove('win-flash'), 1600);
                    }

                    setTimeout(() => {
                        showReaction('happy');
                        playAudio('happy');
                        playWinTone();
                    }, 420);

                } else {
                    // Lose tracking + near-miss messaging.
                    winStreak = 0;
                    lossStreak++;
                    updateStats();

                    const nearMiss = isNearMiss(finalSymbols);
                    if (nearMiss) {
                        const taunt = nearMissTaunts[Math.floor(Math.random() * nearMissTaunts.length)];
                        showResult(taunt, 'near-miss');
                    } else {
                        const taunt = loseTaunts[Math.floor(Math.random() * loseTaunts.length)];
                        showResult(taunt, 'lose');
                    }

                    showReaction('laugh');
                    playAudio('laugh');
                    playLoseTone();
                }

                isSpinning = false;
                spinButton.disabled = false;
                startIdleTimer();
            }
        }, delays[index]);
    });
}

spinButton.addEventListener('click', spin);
lever.addEventListener('click', spin);
if (coinSlot) {
    coinSlot.addEventListener('click', insertCoin);
    coinSlot.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            insertCoin();
        }
    });
}
if (musicToggle) {
    musicToggle.addEventListener('click', toggleMusic);
}

document.addEventListener('keydown', (event) => {
    if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
        const target = event.target;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
        if (target && target.closest('button')) return;
        event.preventDefault();
        spin();
    }
});

reels.forEach(r => setReelSymbol(r, getRandomSymbol()));
updateStats();
setMusicButtonState();
startIdleTimer();
