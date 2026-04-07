const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreElement = document.getElementById('score');
const highScoreElement = document.getElementById('highScore');
const startOverlay = document.getElementById('startOverlay');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const finalScoreElement = document.getElementById('finalScore');
const startPlayBtn = document.getElementById('startPlayBtn');
const restartBtn = document.getElementById('restartBtn');
const startPauseBtn = document.getElementById('startPauseBtn');
const muteBtn = document.getElementById('muteBtn');
const volumeSlider = document.getElementById('volumeSlider');

// Game Configuration
const gridSize = 20;
const tileCount = canvas.width / gridSize;
const initialSpeed = 300; // ms per tick (very slow start)
const speedIncrement = 15; // ms decrease per food eaten
const minSpeed = 50; // ms minimum limit

// State
let snake = [];
let food = { x: 0, y: 0 };
let dx = 0;
let dy = 0;
let score = 0;
let highScore = localStorage.getItem('snakeHighScore') || 0;
let gameLoopTimeout;
let isPaused = false;
let isGameOver = false;
let gameStarted = false;
let currentSpeed = initialSpeed;

highScoreElement.textContent = highScore;

// Audio Configuration (Web Audio API)
let audioCtx = null;
let masterGain = null;
let isMuted = false;
let volume = 0.5;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = volume;
        masterGain.connect(audioCtx.destination);
    }
}

function playEatSound() {
    if (isMuted || !audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(400, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(800, audioCtx.currentTime + 0.1);
    
    gainNode.gain.setValueAtTime(0.5, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
    
    osc.connect(gainNode);
    gainNode.connect(masterGain);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 0.1);
}

function playGameOverSound() {
    if (isMuted || !audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(50, audioCtx.currentTime + 0.5);
    
    gainNode.gain.setValueAtTime(0.5, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
    
    osc.connect(gainNode);
    gainNode.connect(masterGain);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 0.5);
}

// Controls
volumeSlider.addEventListener('input', (e) => {
    volume = parseFloat(e.target.value);
    if (masterGain) masterGain.gain.value = volume;
    if (volume === 0) {
        isMuted = true;
        muteBtn.innerHTML = '<span class="icon">🔇</span> Unmute';
    } else {
        isMuted = false;
        muteBtn.innerHTML = '<span class="icon">🔊</span> Mute';
    }
});

muteBtn.addEventListener('click', () => {
    isMuted = !isMuted;
    if (isMuted) {
        if (masterGain) masterGain.gain.value = 0;
        volumeSlider.value = 0;
        muteBtn.innerHTML = '<span class="icon">🔇</span> Unmute';
    } else {
        volume = 0.5;
        if (masterGain) masterGain.gain.value = volume;
        volumeSlider.value = volume;
        muteBtn.innerHTML = '<span class="icon">🔊</span> Mute';
    }
});

startPauseBtn.addEventListener('click', () => {
    if (!gameStarted || isGameOver) return;
    
    isPaused = !isPaused;
    if (isPaused) {
        clearTimeout(gameLoopTimeout);
        startPauseBtn.innerHTML = '<span class="icon">▶️</span> Resume';
    } else {
        startPauseBtn.innerHTML = '<span class="icon">⏸️</span> Pause';
        gameLoop();
    }
});

document.addEventListener('keydown', (e) => {
    // Prevent default scrolling for arrow keys
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
    }

    if (!gameStarted || isPaused || isGameOver) return;

    if ((e.code === 'ArrowUp' || e.key === 'w') && dy === 0) { dx = 0; dy = -1; }
    if ((e.code === 'ArrowDown' || e.key === 's') && dy === 0) { dx = 0; dy = 1; }
    if ((e.code === 'ArrowLeft' || e.key === 'a') && dx === 0) { dx = -1; dy = 0; }
    if ((e.code === 'ArrowRight' || e.key === 'd') && dx === 0) { dx = 1; dy = 0; }
});

function initGame() {
    initAudio();
    snake = [
        { x: 10, y: 10 }
    ];
    dx = 1;
    dy = 0;
    score = 0;
    currentSpeed = initialSpeed;
    scoreElement.textContent = score;
    isGameOver = false;
    isPaused = false;
    gameStarted = true;
    
    startOverlay.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
    startPauseBtn.innerHTML = '<span class="icon">⏸️</span> Pause';
    
    placeFood();
    clearTimeout(gameLoopTimeout);
    gameLoop();
}

function placeFood() {
    let newFood;
    while (true) {
        newFood = {
            x: Math.floor(Math.random() * tileCount),
            y: Math.floor(Math.random() * tileCount)
        };
        // Ensure food doesn't spawn on snake
        let collision = snake.some(segment => segment.x === newFood.x && segment.y === newFood.y);
        if (!collision) break;
    }
    food = newFood;
}

function gameLoop() {
    if (isPaused || isGameOver) return;

    update();
    draw();

    gameLoopTimeout = setTimeout(gameLoop, currentSpeed);
}

function update() {
    // Calculate new head position
    const head = { x: snake[0].x + dx, y: snake[0].y + dy };

    // Wall collision
    if (head.x < 0 || head.x >= tileCount || head.y < 0 || head.y >= tileCount) {
        gameOver();
        return;
    }

    // Self collision
    for (let i = 0; i < snake.length; i++) {
        if (head.x === snake[i].x && head.y === snake[i].y) {
            gameOver();
            return;
        }
    }

    snake.unshift(head); // Move snake

    // Check food collection
    if (head.x === food.x && head.y === food.y) {
        score += 10;
        scoreElement.textContent = score;
        playEatSound();
        placeFood();
        
        // Increase speed (decrease interval)
        if (currentSpeed > minSpeed) {
             currentSpeed -= speedIncrement;
        }
    } else {
        snake.pop(); // Remove tail if no food eaten
    }
}

function draw() {
    // Clear canvas
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw Grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    for(let i=0; i<tileCount; i++){
        ctx.beginPath();
        ctx.moveTo(i*gridSize, 0);
        ctx.lineTo(i*gridSize, canvas.height);
        ctx.stroke();
        
        ctx.beginPath();
        ctx.moveTo(0, i*gridSize);
        ctx.lineTo(canvas.width, i*gridSize);
        ctx.stroke();
    }

    // Draw Food
    ctx.fillStyle = '#ef4444'; // Red
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#ef4444';
    ctx.beginPath();
    ctx.arc(food.x * gridSize + gridSize / 2, food.y * gridSize + gridSize / 2, gridSize / 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0; // Reset shadow

    // Draw Snake
    snake.forEach((segment, index) => {
        ctx.fillStyle = index === 0 ? '#3b82f6' : '#60a5fa';
        
        // Slight padding for visual separation
        ctx.fillRect(segment.x * gridSize + 1, segment.y * gridSize + 1, gridSize - 2, gridSize - 2);
    });
}

function gameOver() {
    isGameOver = true;
    playGameOverSound();
    
    if (score > highScore) {
        highScore = score;
        localStorage.setItem('snakeHighScore', highScore);
        highScoreElement.textContent = highScore;
    }
    
    finalScoreElement.textContent = score;
    gameOverOverlay.classList.remove('hidden');
}

startPlayBtn.addEventListener('click', initGame);
restartBtn.addEventListener('click', initGame);

// Initial draw showing empty state
draw();
