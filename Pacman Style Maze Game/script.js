(() => {
  const canvas = document.getElementById("game"),
    ctx = canvas.getContext("2d");
  const overlay = document.getElementById("overlay"),
    startBtn = document.getElementById("startBtn"),
    pauseBtn = document.getElementById("pauseBtn"),
    soundBtn = document.getElementById("soundBtn"),
    toast = document.getElementById("toast"),
    countdownEl = document.getElementById("countdown");
  // # = wall, . = pellet, o = power pellet, P = player, G = ghost
  const raw = [
    "###################",
    "#o....#.....#....o#",
    "#.##.#.##..#.##.#.#",
    "#....#.......#....#",
    "####.##.#.#.##.####",
    "#......#...#......#",
    "#.####.#...#.####.#",
    "#......#...#......#",
    "#.##.###GGG###.##.#",
    "#........P........#",
    "#.##.###...###.##.#",
    "#......#...#......#",
    "#.####.#...#.####.#",
    "#......#...#......#",
    "####.##.#.#.##.####",
    "#....#.......#....#",
    "#.##.#.##..#.##.#.#",
    "#o....#.....#....o#",
    "###################",
  ];
  let grid = [],
    cols = raw[0].length,
    rows = raw.length,
    tile = 24,
    score = 0,
    lives = 3,
    level = 1,
    high = Number(localStorage.getItem("neonMazeHigh") || 0),
    pellets = 0,
    playing = false,
    paused = false,
    over = false,
    power = 0,
    last = 0,
    acc = 0,
    player = {},
    ghosts = [],
    sound = true,
    audioCtx = null;
  const dirs = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };
  const difficultySettings = {
    easy: {
      playerStep: 0.26,
      ghostChance: 0.18,
      chaseChance: 0.25,
      ghostStepBoost: 0.68,
      hint: "Slow movement · relaxed ghosts",
    },
    normal: {
      playerStep: 0.22,
      ghostChance: 0.26,
      chaseChance: 0.32,
      ghostStepBoost: 0.76,
      hint: "Comfortable speed · gentler ghost AI",
    },
    hard: {
      playerStep: 0.24,
      ghostChance: 0.22,
      chaseChance: 0.3,
      ghostStepBoost: 0.72,
      hint: "Slower movement · fair challenge",
    },
  };
  let difficulty = document.getElementById("difficulty").value,
    countdown = 0,
    countdownElapsed = 0,
    goFlash = 0;
  function resize() {
    const maxW = Math.max(180, canvas.parentElement.clientWidth);
    const top = canvas.parentElement.getBoundingClientRect().top;
    const mobile = window.matchMedia("(max-width:600px)").matches;
    const bottomReserve = mobile ? 205 : 125;
    const maxH = Math.max(180, window.innerHeight - top - bottomReserve);
    tile = Math.max(10, Math.floor(Math.min(maxW / cols, maxH / rows)));
    canvas.width = cols * tile;
    canvas.height = rows * tile;
    canvas.style.width = canvas.width + "px";
    canvas.style.height = canvas.height + "px";
    draw();
  }
  function farGhostSpawns() {
    // Spawn at distant, walkable corners so the player gets breathing room.
    return [
      { x: 1, y: 1 },
      { x: 17, y: 1 },
      { x: 1, y: 17 },
    ];
  }
  function resetGhostPositions() {
    const spots = farGhostSpawns();
    ghosts.forEach((g, i) => {
      g.x = spots[i].x;
      g.y = spots[i].y;
      g.dir = [dirs.right, dirs.down, dirs.right][i];
      g.scared = 0;
    });
  }
  function resetBoard() {
    grid = raw.map((r) => r.split(""));
    pellets = 0;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++)
        if (grid[y][x] === "." || grid[y][x] === "o") pellets++;
    player = {
      x: 9,
      y: 9,
      dir: { x: 0, y: 0 },
      next: { x: 0, y: 0 },
      mouth: 0,
    };
    ghosts = [
      { x: 1, y: 1, color: "#ff5ca8", dir: dirs.right },
      { x: 17, y: 1, color: "#38bdf8", dir: dirs.down },
      { x: 1, y: 17, color: "#a78bfa", dir: dirs.right },
    ];
    power = 0;
  }
  function updateHud() {
    document.getElementById("score").textContent = String(score).padStart(
      6,
      "0",
    );
    document.getElementById("high").textContent = String(high).padStart(6, "0");
    document.getElementById("lives").textContent =
      "♥ ".repeat(Math.max(0, lives)).trim() || "—";
    document.getElementById("level").textContent = String(level).padStart(
      2,
      "0",
    );
  }
  function tone(freq = 440, dur = 0.07, type = "sine") {
    if (!sound) return;
    try {
      audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
      let o = audioCtx.createOscillator(),
        g = audioCtx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.05, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start();
      o.stop(audioCtx.currentTime + dur);
    } catch (e) {}
  }
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 1100);
  }
  function wall(x, y) {
    return y < 0 || y >= rows || x < 0 || x >= cols || grid[y][x] === "#";
  }
  function setDirection(d) {
    if (!playing || paused) return;
    player.next = dirs[d];
  }
  function movePlayer() {
    if (
      player.next &&
      !wall(player.x + player.next.x, player.y + player.next.y)
    )
      player.dir = player.next;
    if (!player.dir || wall(player.x + player.dir.x, player.y + player.dir.y))
      return;
    player.x += player.dir.x;
    player.y += player.dir.y;
    let c = grid[player.y][player.x];
    if (c === "." || c === "o") {
      grid[player.y][player.x] = " ";
      score += c === "o" ? 50 : 10;
      pellets--;
      if (c === "o") {
        power = 7;
        ghosts.forEach((g) => (g.scared = 7));
        tone(620, 0.18, "triangle");
        showToast("POWER MODE!");
      } else tone(340, 0.035);
      if (score > high) {
        high = score;
        localStorage.setItem("neonMazeHigh", high);
      }
      updateHud();
      if (pellets <= 0) {
        level++;
        showToast("LEVEL CLEAR!");
        tone(880, 0.2);
        setTimeout(() => {
          resetBoard();
          playing = true;
          updateHud();
        }, 850);
      }
    }
  }
  function ghostMove(g) {
    let choices = Object.values(dirs).filter(
      (d) => !wall(g.x + d.x, g.y + d.y),
    );
    if (!choices.length) return;
    let reverse = { x: -g.dir.x, y: -g.dir.y };
    let nonReverse = choices.filter(
      (d) => d.x !== reverse.x || d.y !== reverse.y,
    );
    if (nonReverse.length) choices = nonReverse;
    let chase = Math.random() < difficultySettings[difficulty].chaseChance;
    choices.sort((a, b) => {
      let da = Math.abs(g.x + a.x - player.x) + Math.abs(g.y + a.y - player.y),
        db = Math.abs(g.x + b.x - player.x) + Math.abs(g.y + b.y - player.y);
      return chase ? (g.scared ? db - da : da - db) : Math.random() - 0.5;
    });
    g.dir = choices[0];
    g.x += g.dir.x;
    g.y += g.dir.y;
  }
  function collide() {
    for (let g of ghosts) {
      if (g.x === player.x && g.y === player.y) {
        if (power > 0 || g.scared > 0) {
          score += 200;
          const spots = farGhostSpawns();
          g.x = spots[ghosts.indexOf(g)].x;
          g.y = spots[ghosts.indexOf(g)].y;
          g.scared = 0;
          updateHud();
          tone(740, 0.12);
          showToast("+200 GHOST");
        } else {
          lives--;
          updateHud();
          tone(140, 0.3, "sawtooth");
          if (lives <= 0) {
            gameOver();
          } else {
            player.x = 9;
            player.y = 9;
            player.dir = { x: 0, y: 0 };
            player.next = { x: 0, y: 0 };
            resetGhostPositions();
            showToast("OOPS!");
          }
        }
      }
    }
  }
  function gameOver() {
    playing = false;
    over = true;
    countdown = 0;
    countdownEl.classList.remove("show", "go");
    overlay.classList.remove("hidden");
    document.getElementById("modalTitle").textContent = "GAME OVER";
    document.getElementById("modalText").textContent =
      `Final score: ${score.toLocaleString()} — try again and beat your high score!`;
    startBtn.textContent = "PLAY AGAIN";
    document.getElementById("howBtn").style.display = "none";
  }
  function draw() {
    if (!ctx) return;
    ctx.fillStyle = "#050916";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        let px = x * tile,
          py = y * tile;
        if (grid[y]?.[x] === "#") {
          ctx.fillStyle = "#0d1935";
          ctx.fillRect(px, py, tile, tile);
          ctx.strokeStyle = "#2563a8";
          ctx.lineWidth = Math.max(1, tile * 0.07);
          ctx.strokeRect(
            px + tile * 0.13,
            py + tile * 0.13,
            tile * 0.74,
            tile * 0.74,
          );
          ctx.fillStyle = "#14284e";
          ctx.fillRect(
            px + tile * 0.22,
            py + tile * 0.22,
            tile * 0.56,
            tile * 0.56,
          );
        } else if (grid[y]?.[x] === "." || grid[y]?.[x] === "o") {
          let r = grid[y][x] === "o" ? tile * 0.23 : tile * 0.09;
          ctx.beginPath();
          ctx.arc(px + tile / 2, py + tile / 2, r, 0, Math.PI * 2);
          ctx.fillStyle = grid[y][x] === "o" ? "#ffe45c" : "#b9d8ff";
          ctx.shadowColor = grid[y][x] === "o" ? "#ffe45c" : "#83baff";
          ctx.shadowBlur = grid[y][x] === "o" ? 12 : 4;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    // player
    let cx = (player.x + 0.5) * tile,
      cy = (player.y + 0.5) * tile,
      rad = tile * 0.39;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(player.dir?.y || 0, player.dir?.x || 1));
    let mouth = (Math.sin(Date.now() / 85) + 1) * 0.22 + 0.05;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, rad, mouth, Math.PI * 2 - mouth);
    ctx.closePath();
    ctx.fillStyle = "#ffe45c";
    ctx.shadowColor = "#ffe45c";
    ctx.shadowBlur = 13;
    ctx.fill();
    ctx.restore();
    // ghosts
    for (let g of ghosts) {
      let gx = (g.x + 0.5) * tile,
        gy = (g.y + 0.5) * tile,
        r = tile * 0.37,
        col = power > 0 || g.scared > 0 ? "#4c82ff" : g.color;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r, Math.PI, 0);
      ctx.lineTo(r, r * 0.8);
      ctx.lineTo(r * 0.5, r * 0.48);
      ctx.lineTo(0, r * 0.8);
      ctx.lineTo(-r * 0.5, r * 0.48);
      ctx.lineTo(-r, r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, -r * 0.05, r * 0.22, r * 0.29, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.34, -r * 0.05, r * 0.22, r * 0.29, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#15203c";
      ctx.beginPath();
      ctx.arc(-r * 0.29, -r * 0.02, r * 0.1, 0, Math.PI * 2);
      ctx.arc(r * 0.39, -r * 0.02, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (!playing && !overlay.classList.contains("hidden")) {
    }
  }
  function tick(t) {
    if (!playing || paused) {
      draw();
      requestAnimationFrame(tick);
      return;
    }
    let dt = Math.min((t - last) / 1000 || 0, 0.1);
    last = t;
    if (countdown > 0) {
      countdownElapsed += dt;
      if (countdownElapsed >= 1) {
        countdownElapsed -= 1;
        countdown--;
        if (countdown > 0) {
          countdownEl.textContent = String(countdown);
          tone(520, 0.08);
        } else {
          countdownEl.textContent = "GO!";
          countdownEl.classList.add("go");
          goFlash = 0.55;
          tone(760, 0.12);
        }
      }
      draw();
      requestAnimationFrame(tick);
      return;
    }
    if (goFlash > 0) {
      goFlash -= dt;
      if (goFlash <= 0) {
        countdownEl.classList.remove("show", "go");
        countdownEl.textContent = "";
      }
    }
    acc += dt;
    let settings = difficultySettings[difficulty];
    let step = settings.playerStep / (1 + Math.min(level - 1, 5) * 0.035);
    while (acc > step) {
      acc -= step;
      movePlayer();
      if (Math.random() < settings.ghostChance) ghosts.forEach(ghostMove);
      if (power > 0) power = Math.max(0, power - step);
      ghosts.forEach((g) => {
        if (g.scared > 0) g.scared = Math.max(0, g.scared - step);
      });
      collide();
    }
    draw();
    requestAnimationFrame(tick);
  }
  function start() {
    if (over) {
      score = 0;
      lives = 3;
      level = 1;
      over = false;
      document.getElementById("howBtn").style.display = "";
    }
    resetBoard();
    playing = true;
    paused = false;
    countdown = 3;
    countdownElapsed = 0;
    goFlash = 0;
    countdownEl.classList.remove("go");
    countdownEl.textContent = "3";
    countdownEl.classList.add("show");
    overlay.classList.add("hidden");
    pauseBtn.textContent = "⏸";
    updateHud();
    last = performance.now();
    requestAnimationFrame(tick);
  }
  function pause() {
    if (!playing) return;
    paused = !paused;
    pauseBtn.textContent = paused ? "▶" : "⏸";
    if (paused) {
      overlay.classList.remove("hidden");
      document.getElementById("modalTitle").textContent = "PAUSED";
      document.getElementById("modalText").textContent =
        "Take a breather. Your maze is waiting.";
      startBtn.textContent = "RESUME";
      document.getElementById("howBtn").style.display = "none";
    } else {
      overlay.classList.add("hidden");
      startBtn.textContent = "START GAME";
      last = performance.now();
      requestAnimationFrame(tick);
    }
  }
  document.getElementById("difficulty").addEventListener("change", (e) => {
    difficulty = e.target.value;
    document.getElementById("difficultyHint").textContent =
      difficultySettings[difficulty].hint;
    showToast(difficulty.toUpperCase() + " MODE");
  });
  startBtn.onclick = () => {
    if (paused) {
      paused = false;
      playing = true;
      overlay.classList.add("hidden");
      pauseBtn.textContent = "⏸";
      last = performance.now();
      requestAnimationFrame(tick);
    } else start();
  };
  pauseBtn.onclick = pause;
  soundBtn.onclick = () => {
    sound = !sound;
    soundBtn.textContent = sound ? "🔊" : "🔇";
    if (sound) tone(500);
  };
  document.getElementById("howBtn").onclick = () => {
    document.getElementById("modalTitle").textContent = "HOW TO PLAY";
    document.getElementById("modalText").innerHTML =
      "Use <b>Arrow keys</b> or <b>WASD</b> to move. Collect every dot for points. Big yellow orbs let you eat ghosts for bonus points. Avoid ghosts when they are not scared. <br><br><b>Space</b> pauses the game.";
    startBtn.textContent = "GOT IT — PLAY";
    document.getElementById("howBtn").style.display = "none";
  };
  window.addEventListener("keydown", (e) => {
    let key = e.key.toLowerCase();
    let map = {
      arrowup: "up",
      w: "up",
      arrowdown: "down",
      s: "down",
      arrowleft: "left",
      a: "left",
      arrowright: "right",
      d: "right",
    };
    if (map[key]) {
      e.preventDefault();
      setDirection(map[key]);
    }
    if (key === " ") {
      e.preventDefault();
      pause();
    }
  });
  document.querySelectorAll("[data-dir]").forEach((b) => {
    const d = b.dataset.dir;
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      setDirection(d);
    });
  });
  resetBoard();
  updateHud();
  resize();
  window.addEventListener("resize", resize);
  requestAnimationFrame(tick);
})();
