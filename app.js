// @ts-nocheck
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getDatabase,
  ref,
  set,
  get,
  update,
  onValue,
  remove
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

import { firebaseConfig } from "./firebase-config.js";


// ========================================
// NEXORA LUDO - MAIN CONFIGURATION
// ========================================

const $ = id => document.getElementById(id);

const colors = ["red", "green", "yellow", "blue"];

const colorHex = {
  red: "#f05b69",
  green: "#43c995",
  yellow: "#f4c94f",
  blue: "#5d91ff"
};

const path = [
  [6,1],[6,2],[6,3],[6,4],[6,5],
  [5,6],[4,6],[3,6],[2,6],[1,6],
  [0,6],[0,7],[0,8],[1,8],[2,8],
  [3,8],[4,8],[5,8],[6,9],[6,10],
  [6,11],[6,12],[6,13],[6,14],[7,14],
  [8,14],[8,13],[8,12],[8,11],[8,10],
  [8,9],[9,8],[10,8],[11,8],[12,8],
  [13,8],[14,8],[14,7],[14,6],[13,6],
  [12,6],[11,6],[10,6],[9,6],[8,5],
  [8,4],[8,3],[8,2],[8,1],[8,0],
  [7,0],[6,0]
];

const starts = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39
};


// ========================================
// GLOBAL VARIABLES
// ========================================

let app = null;
let auth = null;
let db = null;
let uid = null;

let roomId = null;
let roomUnsub = null;
let gameUnsub = null;

let roomData = null;
let gameData = null;

let host = false;
let toastTimer = null;


// ========================================
// UI HELPERS
// ========================================

function toast(msg) {
  const element = $("toast");

  if (!element) return;

  element.textContent = msg;
  element.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    element.classList.remove("show");
  }, 2400);
}


function show(id) {
  ["home", "lobby", "game"].forEach(x => {
    const element = $(x);

    if (element) {
      element.classList.toggle("hidden", x !== id);
    }
  });
}


function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}


// ========================================
// FIREBASE CONNECTION
// ========================================

function configReady() {
  return Boolean(
    firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.apiKey !== "PASTE_YOUR_API_KEY" &&
    firebaseConfig.projectId !== "YOUR_PROJECT"
  );
}


async function boot() {

  if (!configReady()) {
    toast("Firebase configuration is missing.");

    if ($("lobbyStatus")) {
      $("lobbyStatus").textContent =
        "Please configure Firebase first.";
    }

    return false;
  }

  try {

    if (!app) {
      app = initializeApp(firebaseConfig);
      auth = getAuth(app);
      db = getDatabase(app);
    }

    if (!auth.currentUser) {
      const result = await signInAnonymously(auth);
      uid = result.user.uid;
    } else {
      uid = auth.currentUser.uid;
    }

    return true;

  } catch (error) {

    console.error("Firebase Error:", error);

    toast("Firebase connection failed.");

    return false;
  }
}


// ========================================
// PLAYER SYSTEM
// ========================================

function makeCode() {
  return Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase();
}


function playerObj(name, color) {
  return {
    uid: uid,
    name: (name || "Player").trim().slice(0, 14) || "Player",
    color: color,
    joinedAt: Date.now()
  };
}


// ========================================
// ROOM SYSTEM
// ========================================

function subscribeRoom() {

  if (roomUnsub) {
    roomUnsub();
  }

  roomUnsub = onValue(
    ref(db, `rooms/${roomId}`),

    snapshot => {

      roomData = snapshot.val();

      if (!roomData) {
        toast("Room no longer exists.");
        leaveRoom(false);
        return;
      }

      renderLobby();

      if (roomData.status === "playing") {
        enterGame();
      }
    }
  );
}


function renderLobby() {

  if (!roomData) return;

  $("roomCode").textContent = roomId;
  $("roomCodeLabel").textContent = roomId;

  $("capacity").value = roomData.capacity || 4;

  const players = Object.values(roomData.players || {});

  $("playerList").innerHTML = "";

  colors.forEach(color => {

    const player = players.find(p => p.color === color);

    const element = document.createElement("div");

    element.className = "player-slot";

    element.innerHTML = `
      <span class="dot"
        style="background:${colorHex[color]}">
      </span>

      ${color.toUpperCase()}

      <b>
        ${player
          ? escapeHtml(player.name)
          : "Waiting for player..."}
      </b>
    `;

    $("playerList").append(element);
  });

  $("startBtn").disabled =
    !host ||
    players.length < 2 ||
    roomData.status === "playing";

  $("lobbyStatus").textContent = host
    ? "You are the host. Start when everyone has joined."
    : "Waiting for the host to start...";
}


// ========================================
// CREATE ROOM
// ========================================

async function createRoom() {

  if (!await boot()) return;

  host = true;
  roomId = makeCode();

  const player = playerObj(
    $("nickname").value,
    "red"
  );

  const data = {
    host: uid,
    capacity: Number($("capacity").value),
    status: "waiting",
    createdAt: Date.now(),

    players: {
      [uid]: player
    }
  };

  try {

    await set(
      ref(db, `rooms/${roomId}`),
      data
    );

    subscribeRoom();
    show("lobby");

  } catch (error) {

    console.error(error);
    toast("Could not create room: " + error.message);
  }
}


// ========================================
// JOIN ROOM
// ========================================

async function joinRoom() {

  const code = $("roomInput").value
    .trim()
    .toUpperCase();

  if (code.length !== 6) {
    toast("Enter a 6-character room code.");
    return;
  }

  if (!await boot()) return;

  roomId = code;
  host = false;

  const roomRef = ref(db, `rooms/${roomId}`);

  try {

    const snapshot = await get(roomRef);

    if (!snapshot.exists()) {
      throw Error("Room not found.");
    }

    const room = snapshot.val();

    if (room.status !== "waiting") {
      throw Error("Game already started.");
    }

    const players = Object.values(room.players || {});

    if (players.length >= room.capacity) {
      throw Error("Room is full.");
    }

    if (players.some(p => p.uid === uid)) {
      throw Error("You are already in this room.");
    }

    const color = colors.find(
      c => !players.some(p => p.color === c)
    );

    if (!color) {
      throw Error("No player color available.");
    }

    await set(
      ref(db, `rooms/${roomId}/players/${uid}`),
      playerObj($("nickname").value, color)
    );

    subscribeRoom();
    show("lobby");

  } catch (error) {

    console.error(error);
    toast(error.message);
  }
}


// ========================================
// LEAVE ROOM
// ========================================

async function leaveRoom(returnHome = true) {

  if (roomUnsub) {
    roomUnsub();
    roomUnsub = null;
  }

  if (gameUnsub) {
    gameUnsub();
    gameUnsub = null;
  }

  if (db && uid && roomId) {

    try {

      await remove(
        ref(db, `rooms/${roomId}/players/${uid}`)
      );

      if (host) {
        await remove(
          ref(db, `rooms/${roomId}`)
        );
      }

    } catch (error) {
      console.error("Leave room error:", error);
    }
  }

  roomId = null;
  roomData = null;
  gameData = null;
  host = false;

  if (returnHome) {
    show("home");
  }
}


// ========================================
// START GAME
// ========================================

async function startGame() {

  if (!host || !roomData) return;

  const players = Object.values(
    roomData.players || {}
  ).sort(
    (a, b) => colors.indexOf(a.color) - colors.indexOf(b.color)
  );

  if (players.length < 2) {
    toast("At least 2 players are required.");
    return;
  }

  const state = {
    turn: 0,
    dice: null,
    rolled: false,
    winner: null,

    players: players.map(player => ({
      ...player,
      tokens: [-1, -1, -1, -1]
    })),

    lastAction: "Game started. Red begins."
  };

  try {

    await update(
      ref(db, `rooms/${roomId}`),
      { status: "playing" }
    );

    await set(
      ref(db, `rooms/${roomId}/game`),
      state
    );

  } catch (error) {

    console.error(error);
    toast("Could not start game: " + error.message);
  }
}


// ========================================
// ENTER GAME
// ========================================

function enterGame() {

  if (!roomData || !roomData.game) return;

  if (gameUnsub) {
    gameUnsub();
  }

  gameUnsub = onValue(
    ref(db, `rooms/${roomId}/game`),

    snapshot => {

      gameData = snapshot.val();

      if (gameData) {
        show("game");
        renderGame();
      }
    }
  );

  $("gameRoomCode").textContent = roomId;
}


// ========================================
// CURRENT PLAYER
// ========================================

function currentPlayer() {

  if (!gameData || !gameData.players) {
    return null;
  }

  return gameData.players[gameData.turn];
}


// ========================================
// GAME UI
// ========================================

function renderGame() {

  if (!gameData) return;

  const player = currentPlayer();

  $("turnName").textContent =
    player?.name || "—";

  $("turnColor").style.background =
    colorHex[player?.color] || "#888";

  $("dice").textContent = gameData.dice
    ? ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"][gameData.dice]
    : "⚄";

  $("rollBtn").disabled =
    !!gameData.winner ||
    gameData.rolled ||
    player?.uid !== uid;

  $("gameMessage").textContent =
    gameData.lastAction || "Roll the dice.";

  const list = $("gamePlayers");

  list.innerHTML = "";

  gameData.players.forEach(player => {

    const element = document.createElement("div");

    element.className = "game-player";

    element.innerHTML = `
      <span>
        <span class="dot"
          style="
            display:inline-block;
            width:8px;
            height:8px;
            border-radius:50%;
            background:${colorHex[player.color]};
            margin-right:7px;
          ">
        </span>

        ${escapeHtml(player.name)}
      </span>

      <b>
        ${player.tokens.filter(t => t === 57).length}/4 home
      </b>
    `;

    list.append(element);
  });

  drawBoard();
}


// ========================================
// DRAW LUDO BOARD
// ========================================

function drawBoard() {

  const board = $("board");

  board.innerHTML = "";

  const cells = new Map();

  path.forEach((position, index) => {

    const [row, column] = position;

    cells.set(
      `${row},${column}`,
      {
        type: "track",
        index: index
      }
    );
  });


  const yards = {
    red: [0, 0],
    green: [0, 9],
    yellow: [9, 9],
    blue: [9, 0]
  };


  Object.entries(yards).forEach(([color, position]) => {

    const [startRow, startColumn] = position;

    for (let row = startRow; row < startRow + 6; row++) {

      for (
        let column = startColumn;
        column < startColumn + 6;
        column++
      ) {

        cells.set(
          `${row},${column}`,
          { type: color }
        );
      }
    }
  });


  // Create 15 x 15 board

  for (let row = 0; row < 15; row++) {

    for (let column = 0; column < 15; column++) {

      const element = document.createElement("div");

      element.className = "cell";

      const info = cells.get(`${row},${column}`);

      if (info) {

        element.classList.add(info.type);

        if (
          info.type === "track" &&
          [0, 8, 13, 21, 26, 34, 39, 47].includes(info.index)
        ) {
          element.classList.add("safe");
        }
      }


      if (
        row >= 6 &&
        row <= 8 &&
        column >= 6 &&
        column <= 8
      ) {

        element.classList.add("home");

        if (row === 7 && column === 7) {
          element.textContent = "✦";
        }
      }

      board.append(element);
    }
  }


  // Token positions

  const spots = {

    red: [
      [1, 1], [1, 4],
      [4, 1], [4, 4]
    ],

    green: [
      [1, 10], [1, 13],
      [4, 10], [4, 13]
    ],

    yellow: [
      [10, 10], [10, 13],
      [13, 10], [13, 13]
    ],

    blue: [
      [10, 1], [10, 4],
      [13, 1], [13, 4]
    ]
  };


  const homePaths = {

    red: [
      [7, 1], [7, 2], [7, 3],
      [7, 4], [7, 5]
    ],

    green: [
      [1, 7], [2, 7], [3, 7],
      [4, 7], [5, 7]
    ],

    yellow: [
      [7, 13], [7, 12], [7, 11],
      [7, 10], [7, 9]
    ],

    blue: [
      [13, 7], [12, 7], [11, 7],
      [10, 7], [9, 7]
    ]
  };


  // Draw player tokens

  gameData.players.forEach(player => {

    player.tokens.forEach((position, tokenIndex) => {

      let cell = null;

      if (position >= 0 && position < 52) {

        const absolute =
          (starts[player.color] + position) % 52;

        const [row, column] = path[absolute];

        cell = board.children[row * 15 + column];

      } else if (position === -1) {

        const [row, column] =
          spots[player.color][tokenIndex];

        cell = board.children[row * 15 + column];

      } else if (position >= 52 && position < 57) {

        const [row, column] =
          homePaths[player.color][position - 52];

        cell = board.children[row * 15 + column];
      }


      if (cell) {

        const token = document.createElement("button");

        token.className = `token ${player.color}`;

        token.title =
          `${player.name} token ${tokenIndex + 1}`;

        if (
          player.uid === uid &&
          gameData.rolled &&
          !gameData.winner
        ) {
          token.classList.add("selectable");
        }

        token.addEventListener("click", () => {
          moveToken(player.uid, tokenIndex);
        });

        cell.append(token);
      }

    });

  });

}


// ========================================
// ROLL DICE
// ========================================

async function rollDice() {

  if (!gameData || gameData.winner) return;

  const player = currentPlayer();

  if (!player || player.uid !== uid || gameData.rolled) {
    return;
  }

  const dice = 1 + Math.floor(Math.random() * 6);

  const movable = player.tokens
    .map((value, index) => ({
      value,
      index
    }))
    .filter(token => {

      if (token.value === -1) {
        return dice === 6;
      }

      return (
        token.value >= 0 &&
        token.value < 57 &&
        token.value + dice <= 57
      );
    });


  if (movable.length === 0) {

    const next =
      (gameData.turn + 1) % gameData.players.length;

    await update(
      ref(db, `rooms/${roomId}/game`),
      {
        dice: dice,
        rolled: false,
        turn: next,
        lastAction:
          `${player.name} rolled ${dice}. No valid move.`
      }
    );

    return;
  }


  await update(
    ref(db, `rooms/${roomId}/game`),
    {
      dice: dice,
      rolled: true,
      lastAction:
        `${player.name} rolled ${dice}. Choose a token.`
    }
  );
}


// ========================================
// MOVE TOKEN
// ========================================

async function moveToken(playerUid, index) {

  if (!gameData || !gameData.rolled) return;

  const player = currentPlayer();

  if (
    !player ||
    player.uid !== uid ||
    player.uid !== playerUid
  ) {
    return;
  }

  const oldPosition = player.tokens[index];

  const dice = gameData.dice;

  if (oldPosition === -1 && dice !== 6) return;

  if (
    oldPosition >= 0 &&
    oldPosition + dice > 57
  ) {
    return;
  }


  const players = gameData.players.map(player => ({
    ...player,
    tokens: [...player.tokens]
  }));


  const me = players[gameData.turn];

  me.tokens[index] =
    oldPosition === -1
      ? 0
      : oldPosition + dice;


  let message = `${me.name} moved a token.`;


  // Capture opponent token

  const newPosition = me.tokens[index];

  if (newPosition >= 0 && newPosition < 52) {

    const absolute =
      (starts[me.color] + newPosition) % 52;

    const safeSquares = [
      0, 8, 13, 21, 26, 34, 39, 47
    ];

    if (!safeSquares.includes(absolute)) {

      players.forEach((other, playerIndex) => {

        if (playerIndex === gameData.turn) return;

        other.tokens = other.tokens.map(position => {

          if (
            position >= 0 &&
            position < 52 &&
            (starts[other.color] + position) % 52 === absolute
          ) {

            message =
              `${me.name} captured ${other.name}'s token!`;

            return -1;
          }

          return position;
        });
      });
    }
  }


  // Winner check

  const won = me.tokens.every(
    position => position === 57
  );


  const extraTurn = dice === 6 || won;

  const nextTurn = extraTurn
    ? gameData.turn
    : (gameData.turn + 1) % players.length;


  const updated = {

    ...gameData,

    players: players,

    turn: nextTurn,

    dice: null,

    rolled: false,

    winner: won ? uid : null,

    lastAction: won
      ? `${me.name} wins the game!`
      : message
  };


  try {

    await set(
      ref(db, `rooms/${roomId}/game`),
      updated
    );

  } catch (error) {

    console.error(error);

    toast("Move failed: " + error.message);
  }
}


// ========================================
// BUTTON EVENT LISTENERS
// ========================================

$("createBtn").onclick = createRoom;

$("joinBtn").onclick = joinRoom;


$("roomInput").addEventListener("input", event => {

  event.target.value = event.target.value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

});


$("copyCode").onclick = () => {

  if (!roomId) return;

  navigator.clipboard.writeText(roomId)
    .then(() => toast("Room code copied!"))
    .catch(() => toast("Could not copy room code."));
};


$("startBtn").onclick = startGame;

$("backHome").onclick = () => leaveRoom();

$("leaveBtn").onclick = () => leaveRoom();

$("rollBtn").onclick = rollDice;

$("exitGame").onclick = () => leaveRoom();


// ========================================
// NEXORA LUDO INITIALIZED
// ========================================

console.log("NEXORA LUDO initialized successfully.");
