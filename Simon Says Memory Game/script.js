// Selecting elements

const tiles = document.querySelectorAll(".tile");

const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");

const levelDisplay = document.getElementById("level");
const scoreDisplay = document.getElementById("score");
const bestScoreDisplay = document.getElementById("bestScore");

const statusText = document.getElementById("statusText");
const statusIndicator = document.getElementById("statusIndicator");

const soundBtn = document.getElementById("soundBtn");


// Game Variables

const colors = ["green", "red", "yellow", "blue"];

let gameSequence = [];
let userSequence = [];

let level = 0;
let score = 0;

let gameStarted = false;
let acceptingInput = false;

let soundEnabled = true;

let bestScore = localStorage.getItem("simonBestScore") || 0;

bestScoreDisplay.textContent = bestScore;


// Sound System

let audioContext;

function playSound(frequency, duration = 200) {

    if (!soundEnabled) return;

    try {

        if (!audioContext) {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }

        if (audioContext.state === "suspended") {
            audioContext.resume();
        }

        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.type = "sine";
        oscillator.frequency.value = frequency;

        gainNode.gain.setValueAtTime(0.15, audioContext.currentTime);

        gainNode.gain.exponentialRampToValueAtTime(
            0.001,
            audioContext.currentTime + duration / 1000
        );

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.start();
        oscillator.stop(audioContext.currentTime + duration / 1000);

    } catch (error) {
        console.log("Audio error:", error);
    }

}


// Color Frequencies

const frequencies = {
    green: 329.63,
    red: 261.63,
    yellow: 392.00,
    blue: 523.25
};


// Flash Tile

function flashTile(color) {

    const tile = document.getElementById(color);

    tile.classList.add("active");

    playSound(frequencies[color]);

    setTimeout(() => {
        tile.classList.remove("active");
    }, 300);

}


// Game Start

function startGame() {

    gameSequence = [];
    userSequence = [];

    level = 0;
    score = 0;

    gameStarted = true;
    acceptingInput = false;

    updateStats();

    startBtn.textContent = "Game Running...";
    statusText.textContent = "Watch the sequence carefully!";
    statusIndicator.classList.add("active");

    nextLevel();

}


// Next Level

function nextLevel() {

    level++;

    userSequence = [];

    score = level - 1;

    updateStats();

    acceptingInput = false;

    statusText.textContent = `Level ${level} - Watch carefully`;

    // Add random color

    const randomColor = colors[Math.floor(Math.random() * colors.length)];

    gameSequence.push(randomColor);

    // Display sequence

    setTimeout(() => {

        playSequence();

    }, 800);

}


// Play Sequence

function playSequence() {

    let delay = 0;

    gameSequence.forEach((color, index) => {

        setTimeout(() => {

            flashTile(color);

        }, delay);

        delay += 650;

    });

    // Allow user input after sequence

    setTimeout(() => {

        acceptingInput = true;

        statusText.textContent = "Your turn! Repeat the sequence.";

    }, delay);

}


// User Click

tiles.forEach(tile => {

    tile.addEventListener("click", () => {

        if (!gameStarted || !acceptingInput) return;

        const clickedColor = tile.id;

        userSequence.push(clickedColor);

        flashTile(clickedColor);

        checkAnswer();

    });

});


// Check Answer

function checkAnswer() {

    const currentIndex = userSequence.length - 1;

    // Wrong answer

    if (userSequence[currentIndex] !== gameSequence[currentIndex]) {

        gameOver();

        return;

    }

    // Correct complete sequence

    if (userSequence.length === gameSequence.length) {

        acceptingInput = false;

        score = level;

        updateStats();

        statusText.textContent = "Perfect! Next level...";

        playSound(700, 150);

        setTimeout(() => {

            nextLevel();

        }, 1000);

    }

}


// Game Over

function gameOver() {

    gameStarted = false;
    acceptingInput = false;

    playSound(150, 500);

    statusText.textContent = `Game Over! You reached Level ${level}`;
    statusIndicator.classList.remove("active");

    startBtn.textContent = "Play Again";

    document.querySelector(".game-board").classList.add("game-over");

    setTimeout(() => {

        document.querySelector(".game-board").classList.remove("game-over");

    }, 400);

    // Update best score

    if (score > bestScore) {

        bestScore = score;

        localStorage.setItem("simonBestScore", bestScore);

        bestScoreDisplay.textContent = bestScore;

        statusText.textContent = `New High Score! 🏆 Level ${level}`;

    }

}


// Update Stats

function updateStats() {

    levelDisplay.textContent = level;
    scoreDisplay.textContent = score;

}


// Restart

restartBtn.addEventListener("click", () => {

    startGame();

});


// Start Button

startBtn.addEventListener("click", () => {

    if (!gameStarted) {
        startGame();
    }

});


// Sound Toggle

soundBtn.addEventListener("click", () => {

    soundEnabled = !soundEnabled;

    soundBtn.textContent = soundEnabled ? "🔊" : "🔇";

});


// Keyboard Controls

document.addEventListener("keydown", (event) => {

    const keyMap = {
        "1": "green",
        "2": "red",
        "3": "yellow",
        "4": "blue"
    };

    const color = keyMap[event.key];

    if (!color || !gameStarted || !acceptingInput) return;

    document.getElementById(color).click();

});