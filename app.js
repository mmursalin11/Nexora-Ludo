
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
  remove,
  push
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

import { firebaseConfig } from "./firebase-config.js";

// ========================================
// NEXORA LUDO - CONFIGURATION
// ========================================

const $ = id => document.getElementById(id);

const colors = ["red", "green", "yellow", "blue"];

const colorHex = {
  red: "#f05b69",
  green: "#43c995",
  yellow: "#f4c94f",
  blue: "#5d91ff"
};

const botColors = [
  "#ff795e",
  "#40d6bd",
  "#f2c94c",
  "#9b83ff"
];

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

const safeSquares = [0, 8, 13, 21, 26, 34, 39, 47];

const homePaths = {
  red: [
    [7,1],[7,2],[7,3],[7,4],[7,5]
  ],
  green: [
    [1,7],[2,7],[3,7],[4,7],[5,7]
  ],
  yellow: [
    [7,13],[7,12],[7,11],[7,10],[7,9]
  ],
  blue: [
    [13,7],[12,7],[11,7],[10,7],[9,7]
  ]
};

const spots = {
  red: [
    [1,1],[1,4],[4,1],[4,4]
  ],
  green: [
    [1,10],[1,13],[4,10],[4,13]
  ],
  yellow: [
    [10,10],[10,13],[13,10],[13,13]
  ],
  blue: [
    [10,1],[10,4],[13,1],[13,4]
  ]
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
let chatUnsub = null;
const chatTimers = new Map();
const chatMessages = new Map();

// WebRTC voice chat state (one peer connection per human in the room).
let voiceMicOn = false;
let voiceSoundOn = false;
let localAudioStream = null;
let voiceRoomId = null;
const voicePeers = new Map();

let roomData = null;
let gameData = null;

let host = false;
let offlineMode = false;

let toastTimer = null;
let botTimer = null;
let botBusy = false;
let botScheduleKey = null;
let diceRolling = false;

// ========================================
// HELPERS
// ========================================

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function toast(message) {
  const element = $("toast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    element.classList.remove("show");
  }, 2600);
}

function show(id) {
  ["home", "lobby", "game"].forEach(screen => {
    const element = $(screen);
    if (element) {
      element.classList.toggle("hidden", screen !== id);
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

function getName() {
  return ($("nickname")?.value || "Player")
    .trim()
    .slice(0, 14) || "Player";
}

function getSelectedColor() {
  const value = $("playerColor")?.value || "#8067ff";

  return /^#[0-9a-fA-F]{6}$/.test(value)
    ? value.toLowerCase()
    : "#8067ff";
}

function playerColor(player) {
  return player?.customColor || colorHex[player?.color] || "#888888";
}

function secureRandomInt(min, max) {
  // Rejection sampling avoids modulo bias; Web Crypto is used for fair rolls.
  const range = max - min + 1;
  const limit = Math.floor(0x100000000 / range) * range;
  const values = new Uint32Array(1);
  do { crypto.getRandomValues(values); } while (values[0] >= limit);
  return min + (values[0] % range);
}

function rollFairDie() { return secureRandomInt(1, 6); }

function makeCode() {
  return Array.from({length: 6}, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[secureRandomInt(0,35)]).join('');
}

function playerObj(name, color, customColor) {
  return {
    uid,
    name: (name || "Player").trim().slice(0, 14) || "Player",
    color,
    customColor,
    isBot: false,
    joinedAt: Date.now()
  };
}

function stopBotTimer() {
  if (botTimer) {
    clearTimeout(botTimer);
    botTimer = null;
  }

  botBusy = false;
  botScheduleKey = null;
}

// ========================================
// FIREBASE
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
    console.error("Firebase error:", error);
    toast("Firebase connection failed.");
    return false;
  }
}

// ========================================
// COLOR PICKER
// ========================================

if ($("playerColor")) {
  $("playerColor").addEventListener("input", event => {
    const color = event.target.value;

    if ($("colorPreview")) {
      $("colorPreview").style.background = color;
    }
  });
}

// ========================================
// ROOM SYSTEM
// ========================================

function subscribeRoom() {
  if (roomUnsub) roomUnsub();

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
        syncVoicePeers();
      }
    },
    error => {
      console.error(error);
      toast("Room connection error.");
    }
  );
}

function renderLobby() {
  if (!roomData) return;

  if ($("roomCode")) $("roomCode").textContent = roomId;
  if ($("roomCodeLabel")) $("roomCodeLabel").textContent = roomId;

  if ($("capacity")) {
    $("capacity").value = roomData.capacity || 4;
    $("capacity").disabled = !host;
  }

  const players = Object.values(roomData.players || {});

  if ($("playerList")) {
    $("playerList").innerHTML = "";

    colors.forEach(color => {
      const player = players.find(p => p.color === color);
      const element = document.createElement("div");

      element.className = "player-slot";

      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = player
        ? playerColor(player)
        : colorHex[color];

      const label = document.createElement("span");
      label.textContent = color.toUpperCase();

      const name = document.createElement("b");
      name.textContent = player
        ? player.name
        : "Waiting for player...";

      element.append(dot, label, name);
      $("playerList").append(element);
    });
  }

  const botCount = Number($("onlineBotCount")?.value || 0);
  const capacity = Number(roomData.capacity || 4);

  const total = players.length + (host ? botCount : 0);

  if ($("startBtn")) {
    $("startBtn").disabled =
      !host ||
      players.length < 1 ||
      total > capacity ||
      roomData.status === "playing";
  }

  if ($("lobbyStatus")) {
    $("lobbyStatus").textContent = host
      ? "You are the host. Invite players or add AI players."
      : "Waiting for the host to start...";
  }
}

// ========================================
// CREATE ROOM
// ========================================

async function createRoom() {
  if (!await boot()) return;

  host = true;
  offlineMode = false;
  roomId = makeCode();

  const player = playerObj(
    getName(),
    "red",
    getSelectedColor()
  );

  const data = {
    host: uid,
    capacity: Number($("capacity")?.value || 4),
    status: "waiting",
    createdAt: Date.now(),
    players: {
      [uid]: player
    }
  };

  try {
    await set(ref(db, `rooms/${roomId}`), data);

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
  const code = ($("roomInput")?.value || "")
    .trim()
    .toUpperCase();

  if (code.length !== 6) {
    toast("Enter a 6-character room code.");
    return;
  }

  if (!await boot()) return;

  roomId = code;
  host = false;
  offlineMode = false;

  try {
    const roomRef = ref(db, `rooms/${roomId}`);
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

    const color = Number(room.capacity || 4) === 2 && players.length === 1
      ? "yellow"
      : colors.find(c => !players.some(p => p.color === c));

    if (!color) {
      throw Error("No player seat available.");
    }

    const chosenColor = getSelectedColor();

    if (players.some(
      p => playerColor(p).toLowerCase() === chosenColor
    )) {
      throw Error("This color is already taken. Choose another color.");
    }

    await set(
      ref(db, `rooms/${roomId}/players/${uid}`),
      playerObj(getName(), color, chosenColor)
    );

    subscribeRoom();
    show("lobby");
  } catch (error) {
    console.error(error);
    toast(error.message);
    roomId = null;
  }
}

// ========================================
// LEAVE ROOM / GAME
// ========================================

async function leaveRoom(returnHome = true) {
  stopBotTimer();

  if (roomUnsub) {
    roomUnsub();
    roomUnsub = null;
  }

  if (gameUnsub) {
    gameUnsub();
    gameUnsub = null;
  }
  if (chatUnsub) { chatUnsub(); chatUnsub = null; }
  chatTimers.forEach(timer => clearTimeout(timer));
  chatTimers.clear();
  chatMessages.clear();

  await stopVoiceChat(true);

  if (!offlineMode && db && uid && roomId) {
    try {
      if (host) {
        await remove(ref(db, `rooms/${roomId}`));
      } else {
        await remove(
          ref(db, `rooms/${roomId}/players/${uid}`)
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
  offlineMode = false;

  if (returnHome) show("home");
}

// ========================================
// OFFLINE GAME
// ========================================

function startOfflineGame() {
  stopBotTimer();

  offlineMode = true;
  roomId = null;
  host = false;
  uid = "local-human";

  const count = Math.max(
    1,
    Math.min(3, Number($("botCount")?.value || 1))
  );

  const difficulty = $("difficulty")?.value || "medium";

  const human = {
    uid: "local-human",
    name: getName(),
    color: "red",
    customColor: getSelectedColor(),
    isBot: false,
    tokens: [-1, -1, -1, -1]
  };

  const bots = [];

  for (let i = 0; i < count; i++) {
    const color = count === 1 ? "yellow" : colors[i + 1];

    bots.push({
      uid: `offline-bot-${i + 1}`,
      name: `NEXORA AI ${i + 1}`,
      color,
      customColor: botColors[i],
      isBot: true,
      difficulty,
      tokens: [-1, -1, -1, -1]
    });
  }

  gameData = {
    turn: 0,
    dice: null,
    rolled: false,
    winner: null,
    difficulty,
    players: [human, ...bots],
    lastAction: "Offline game started. Your turn!"
  };

  if ($("gameRoomCode")) $("gameRoomCode").textContent = "OFFLINE";
  show("game");
  renderGame();
}

// ========================================
// START ONLINE GAME
// ========================================

async function startGame() {
  if (!host || !roomData) return;

  const players = Object.values(roomData.players || {})
    .sort((a, b) =>
      colors.indexOf(a.color) - colors.indexOf(b.color)
    );

  const botCount = Math.max(
    0,
    Math.min(2, Number($("onlineBotCount")?.value || 0))
  );

  const capacity = Number(roomData.capacity || 4);

  if (players.length + botCount > capacity) {
    toast("Not enough room for these AI players.");
    return;
  }

  if (players.length + botCount < 2) {
    toast("At least 2 players are required.");
    return;
  }

  const usedSeats = players.map(p => p.color);
  const freeSeats = colors.filter(c => !usedSeats.includes(c));

  const allPlayers = players.map(player => ({
    ...player,
    tokens: [-1, -1, -1, -1]
  }));

  for (let i = 0; i < botCount; i++) {
    const color = freeSeats[i];

    allPlayers.push({
      uid: `bot-${roomId}-${i + 1}`,
      name: `NEXORA AI ${i + 1}`,
      color,
      customColor: botColors[i],
      isBot: true,
      difficulty: $("difficulty")?.value || "medium",
      tokens: [-1, -1, -1, -1]
    });
  }

  if (allPlayers.length === 2) {
    allPlayers[0].color = "red";
    allPlayers[1].color = "yellow";
  }

  const state = {
    turn: 0,
    dice: null,
    rolled: false,
    winner: null,
    players: allPlayers,
    lastAction: "Game started!"
  };

  try {
    await set(ref(db, `rooms/${roomId}/game`), state);

    await update(
      ref(db, `rooms/${roomId}`),
      { status: "playing" }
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

  if (gameUnsub) return;

  if (chatUnsub) chatUnsub();
  chatUnsub = onValue(ref(db, `rooms/${roomId}/chat`), snapshot => {
    const data = snapshot.val() || {};
    Object.values(data).slice(-30).forEach(showChatBubble);
  });

  startVoiceChat();

  gameUnsub = onValue(
    ref(db, `rooms/${roomId}/game`),
    async snapshot => {
      const incoming = snapshot.val();
      if (!incoming) return;
      const previous = gameData;
      if (previous && !offlineMode) await animateIncomingMove(previous, incoming);
      gameData = incoming;
      show("game");
      renderGame();
      scheduleBotTurn();
    },
    error => {
      console.error(error);
      toast("Game connection error.");
    }
  );

  if ($("gameRoomCode")) {
    $("gameRoomCode").textContent = roomId;
  }
}

// ========================================
// REAL-TIME VOICE CHAT (WebRTC + Firebase signaling)
// ========================================
function updateVoiceUi() {
  const mic = $("voiceMicBtn");
  const sound = $("voiceSoundBtn");
  if (mic) {
    mic.classList.toggle("active", voiceMicOn);
    mic.setAttribute("aria-pressed", String(voiceMicOn));
  }
  if (sound) {
    sound.classList.toggle("active", voiceSoundOn);
    sound.setAttribute("aria-pressed", String(voiceSoundOn));
  }
  if ($("voiceMicState")) $("voiceMicState").textContent = voiceMicOn ? "ON" : "OFF";
  if ($("voiceSoundState")) $("voiceSoundState").textContent = voiceSoundOn ? "ON" : "OFF";
  if ($("voiceStatus")) $("voiceStatus").textContent = voiceMicOn ? "MIC ON" : voiceSoundOn ? "LISTENING" : "OFF";
  if ($("voiceHint")) {
    $("voiceHint").textContent = offlineMode
      ? "Voice Chat is available in online rooms only."
      : voiceMicOn && voiceSoundOn
        ? "You can speak and hear other players."
        : voiceMicOn
          ? "Your microphone is on. You will not hear other players."
          : voiceSoundOn
            ? "Listening mode: you can hear players whose MIC is on."
            : "Turn on MIC to speak or SOUND to listen.";
  }
}

function applyRemoteAudioState() {
  voicePeers.forEach(peer => {
    if (peer.audio) {
      peer.audio.muted = !voiceSoundOn;
      if (voiceSoundOn) peer.audio.play().catch(() => {});
    }
  });
}

function voiceSignalRef(fromUid, toUid) {
  return ref(db, `rooms/${voiceRoomId}/voice/${fromUid}/${toUid}`);
}

async function writeVoiceSignal(peerUid, field, value) {
  if (!db || !voiceRoomId || !uid || !peerUid) return;
  await set(ref(db, `rooms/${voiceRoomId}/voice/${uid}/${peerUid}/${field}`), value);
}

function addLocalTracksToPeer(peer) {
  if (!peer?.audioSender) return;
  const track = localAudioStream?.getAudioTracks?.()[0] || null;
  if (track) track.enabled = voiceMicOn;
  // A sendrecv transceiver is created before negotiation, so turning MIC on
  // later only replaces its track and does not trigger a second offer.
  peer.audioSender.replaceTrack(voiceMicOn ? track : null).then(() => {
    console.info("Voice microphone sender updated:", voiceMicOn && !!track);
  }).catch(error => {
    console.warn("Voice microphone track update failed:", error);
    if ($("voiceHint")) $("voiceHint").textContent = "Microphone could not be connected to the voice call. Leave and rejoin the room.";
  });
}

async function flushVoiceCandidates(peer) {
  if (!peer?.pc?.remoteDescription) return;
  for (const candidate of peer.pendingCandidates.splice(0)) {
    try {
      await peer.pc.addIceCandidate(candidate);
    } catch (error) {
      console.warn("Queued voice ICE candidate could not be added:", error);
    }
  }
}

async function createVoicePeer(peerUid) {
  if (!db || !voiceRoomId || !uid || peerUid === uid || voicePeers.has(peerUid)) return;

  const pc = new RTCPeerConnection({
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" }
      // For networks that block direct peer connections, add a TURN server
      // here using credentials from a trusted TURN provider. STUN alone cannot
      // guarantee connectivity on every mobile carrier/Wi-Fi network.
    ]
  });
  const peer = {
    pc,
    unsub: null,
    seenCandidates: new Set(),
    pendingCandidates: [],
    localOfferId: null,
    lastAnswerId: null,
    processingSignal: Promise.resolve(),
    audioSender: null,
    audio: null,
    ready: false,
    closed: false
  };
  voicePeers.set(peerUid, peer);

  // One deterministic offerer per pair prevents simultaneous-offer glare.
  // The transceiver is bidirectional, so either player can speak after setup.
  const isOfferer = String(uid) < String(peerUid);
  const transceiver = pc.addTransceiver("audio", { direction: "sendrecv" });
  peer.audioSender = transceiver.sender;
  console.info("Voice audio transceiver ready for", peerUid, transceiver.direction);

  const audio = document.createElement("audio");
  audio.autoplay = true;
  audio.playsInline = true;
  audio.setAttribute("autoplay", "");
  audio.setAttribute("playsinline", "");
  audio.muted = !voiceSoundOn;
  audio.volume = 1;
  audio.dataset.voicePeer = peerUid;
  audio.style.display = "none";
  document.body.append(audio);
  peer.audio = audio;

  try {
    // Clear this client's old outgoing offer/answer/candidate set so a reload
    // cannot accidentally reuse stale SDP or ICE candidates from an old call.
    await remove(voiceSignalRef(uid, peerUid));
    if (peer.closed || voicePeers.get(peerUid) !== peer) return;

    pc.onicecandidate = event => {
      if (event.candidate && voiceRoomId && uid) {
        push(ref(db, `rooms/${voiceRoomId}/voice/${uid}/${peerUid}/candidates`), event.candidate.toJSON())
          .catch(error => console.warn("Voice ICE write failed:", error));
      }
    };

    pc.ontrack = event => {
      // Some mobile browsers deliver an audio track without a populated
      // event.streams array. Always construct a playable stream in that case.
      let stream = event.streams && event.streams[0];
      if (!stream) {
        stream = peer.remoteStream || new MediaStream();
        peer.remoteStream = stream;
        if (!stream.getTracks().some(track => track.id === event.track.id)) {
          stream.addTrack(event.track);
        }
      }
      audio.srcObject = stream;
      audio.autoplay = true;
      audio.playsInline = true;
      audio.volume = 1;
      audio.muted = !voiceSoundOn;
      if (voiceSoundOn) {
        audio.play().catch(error => {
          console.warn("Remote voice playback was blocked:", error);
          if ($("voiceHint")) $("voiceHint").textContent = "Audio received, but playback was blocked. Tap SOUND OFF, then ON again.";
        });
      }
      console.info("Remote voice audio track received from", peerUid, event.track.readyState);
    };

    // Surface connection failures in the UI instead of silently showing MIC ON.
    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      console.info("Voice ICE state", peerUid, state);
      if (state === "failed") {
        if ($("voiceHint")) $("voiceHint").textContent = "Voice network connection failed. This network may require a TURN server.";
      } else if (state === "connected" || state === "completed") {
        if ($("voiceHint")) $("voiceHint").textContent = voiceSoundOn
          ? "Voice connected. You can hear other players."
          : "Voice connected. Turn SOUND on to listen.";
      } else if (state === "disconnected") {
        if ($("voiceHint")) $("voiceHint").textContent = "Voice connection interrupted. Checking network...";
      }
    };
    pc.onconnectionstatechange = () => {
      console.info("Voice peer connection", peerUid, pc.connectionState);
      if (pc.connectionState === "failed" && $("voiceHint")) {
        $("voiceHint").textContent = "Voice connection failed. A TURN server may be needed for this network.";
      }
    };

    peer.unsub = onValue(voiceSignalRef(peerUid, uid), snapshot => {
      // Serialize Firebase callbacks; offer/answer and ICE must be applied in order.
      peer.processingSignal = peer.processingSignal.then(async () => {
        const signal = snapshot.val();
        if (!signal || peer.closed || voicePeers.get(peerUid) !== peer) return;

        if (!isOfferer && signal.offer && signal.offer.id !== peer.lastOfferId) {
          const offer = signal.offer;
          if (offer.type !== "offer" || typeof offer.sdp !== "string") return;
          if (pc.signalingState !== "stable") {
            console.warn("Ignoring a voice offer while signaling is not stable:", pc.signalingState);
            return;
          }
          await pc.setRemoteDescription({ type: "offer", sdp: offer.sdp });
          peer.lastOfferId = offer.id;
          await flushVoiceCandidates(peer);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await writeVoiceSignal(peerUid, "answer", {
            id: `${offer.id}-answer`,
            type: pc.localDescription.type,
            sdp: pc.localDescription.sdp
          });
        }

        if (isOfferer && signal.answer && signal.answer.id !== peer.lastAnswerId) {
          const answer = signal.answer;
          if (answer.type !== "answer" || typeof answer.sdp !== "string") {
            console.warn("Received an invalid WebRTC answer type:", answer.type);
            return;
          }
          if (peer.localOfferId && answer.id === `${peer.localOfferId}-answer` && pc.signalingState === "have-local-offer") {
            await pc.setRemoteDescription({ type: "answer", sdp: answer.sdp });
            peer.lastAnswerId = answer.id;
            await flushVoiceCandidates(peer);
          }
        }

        const candidates = signal.candidates || {};
        for (const [candidateId, candidateData] of Object.entries(candidates)) {
          if (peer.seenCandidates.has(candidateId)) continue;
          peer.seenCandidates.add(candidateId);
          const candidate = new RTCIceCandidate(candidateData);
          if (pc.remoteDescription) {
            try { await pc.addIceCandidate(candidate); }
            catch (error) { console.warn("Voice ICE candidate error:", error); }
          } else {
            peer.pendingCandidates.push(candidate);
          }
        }
      }).catch(error => console.error("Voice signaling error:", error));
    }, error => console.error("Voice signaling listener error:", error));

    addLocalTracksToPeer(peer);
    peer.ready = true;

    if (isOfferer) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      peer.localOfferId = `${Date.now()}-${secureRandomInt(100000, 999999)}`;
      await writeVoiceSignal(peerUid, "offer", {
        id: peer.localOfferId,
        type: pc.localDescription.type,
        sdp: pc.localDescription.sdp
      });
    }
  } catch (error) {
    console.error("Could not initialize voice peer:", error);
    if ($("voiceHint")) $("voiceHint").textContent = "Voice connection setup failed. Please leave and rejoin the room.";
    closeVoicePeer(peerUid, peer);
  }
}

function syncVoicePeers() {
  if (!roomId || offlineMode || !uid || !roomData || roomData.status !== "playing") return;
  if (typeof RTCPeerConnection === "undefined") {
    if ($("voiceHint")) $("voiceHint").textContent = "This browser does not support WebRTC voice chat. Update your browser.";
    return;
  }
  const activeIds = new Set(Object.values(roomData.players || {}).map(player => player.uid).filter(id => id && id !== uid));
  for (const peerUid of activeIds) createVoicePeer(peerUid);
  for (const [peerUid, peer] of voicePeers.entries()) {
    if (!activeIds.has(peerUid)) closeVoicePeer(peerUid, peer);
  }
}

function closeVoicePeer(peerUid, peer) {
  if (!peer) return;
  peer.closed = true;
  if (peer.unsub) peer.unsub();
  if (peer.pc) {
    peer.pc.ontrack = null;
    peer.pc.onicecandidate = null;
    peer.pc.close();
  }
  if (peer.audio) {
    peer.audio.srcObject = null;
    peer.audio.remove();
  }
  if (voicePeers.get(peerUid) === peer) voicePeers.delete(peerUid);
}

function startVoiceChat() {
  if (!roomId || offlineMode || !db || !uid) return;
  if (voiceRoomId && voiceRoomId !== roomId) stopVoiceChat(false);
  voiceRoomId = roomId;
  syncVoicePeers();
  updateVoiceUi();
}

async function toggleVoiceMic() {
  if (offlineMode || !roomId || !db) {
    toast("Voice Chat is available in online rooms only.");
    return;
  }
  if (!voiceMicOn) {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast("Microphone access needs HTTPS and a supported browser.");
      return;
    }
    try {
      if (!localAudioStream) {
        localAudioStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false
        });
      }
      voiceMicOn = true;
      const audioTracks = localAudioStream.getAudioTracks();
      audioTracks.forEach(track => { track.enabled = true; });
      console.info("Local microphone ready:", audioTracks.map(track => ({ enabled: track.enabled, state: track.readyState })));
      syncVoicePeers();
      voicePeers.forEach(addLocalTracksToPeer);
      updateVoiceUi();
    } catch (error) {
      console.error("Microphone permission error:", error);
      toast(error?.name === "NotAllowedError" ? "Microphone permission was denied. Allow it in browser settings." : "Could not start the microphone. Check your device settings.");
    }
  } else {
    voiceMicOn = false;
    localAudioStream?.getAudioTracks().forEach(track => { track.enabled = false; });
    voicePeers.forEach(addLocalTracksToPeer);
    updateVoiceUi();
  }
}

async function toggleVoiceSound() {
  if (offlineMode || !roomId || !db) {
    toast("Voice Chat is available in online rooms only.");
    return;
  }
  voiceSoundOn = !voiceSoundOn;
  syncVoicePeers();
  applyRemoteAudioState();
  updateVoiceUi();
  if (voiceSoundOn) {
    // User gesture unlocks mobile-browser audio playback where supported.
    for (const peer of voicePeers.values()) {
      if (peer.audio) peer.audio.play().catch(() => {});
    }
  }
}

async function stopVoiceChat(removeSignals = false) {
  voiceMicOn = false;
  voiceSoundOn = false;
  for (const [peerUid, peer] of [...voicePeers.entries()]) closeVoicePeer(peerUid, peer);
  if (localAudioStream) {
    localAudioStream.getTracks().forEach(track => track.stop());
    localAudioStream = null;
  }
  const oldRoom = voiceRoomId;
  voiceRoomId = null;
  if (removeSignals && db && oldRoom && uid) {
    try {
      await remove(ref(db, `rooms/${oldRoom}/voice/${uid}`));
      const peers = Object.values(roomData?.players || {}).map(player => player.uid).filter(peerUid => peerUid && peerUid !== uid);
      await Promise.all(peers.map(peerUid => remove(ref(db, `rooms/${oldRoom}/voice/${peerUid}/${uid}`))));
    } catch (error) {
      console.warn("Voice signaling cleanup failed:", error);
    }
  }
  updateVoiceUi();
}

// ========================================
// PLAYER CHAT BUBBLES
// ========================================
function showChatBubble(message, force = false) {
  if (!message || !message.uid || !message.text) return;
  const key = message.uid;
  const previous = chatMessages.get(key);
  if (!force && previous && previous.createdAt >= message.createdAt) return;
  chatMessages.set(key, message);
  const board = $("board");
  if (!board) return;
  let bubble = board.querySelector(`.chat-bubble[data-player="${CSS.escape(key)}"]`);
  if (!bubble) {
    bubble = document.createElement("div");
    bubble.className = "chat-bubble";
    bubble.dataset.player = key;
    board.append(bubble);
  }
  const player = gameData?.players?.find(p => p.uid === key);
  const color = player?.color || "red";
  const anchors = {red:[17,17],green:[17,83],yellow:[83,83],blue:[83,17]};
  const [top,left] = anchors[color] || [50,50];
  bubble.style.top = `${top}%`;
  bubble.style.left = `${left}%`;
  bubble.style.borderColor = player ? playerColor(player) : "#8067ff";
  bubble.replaceChildren();
  const name = document.createElement("b"); name.textContent = (message.name || player?.name || "Player") + ": ";
  const text = document.createElement("span"); text.textContent = String(message.text).slice(0,120);
  bubble.append(name,text);
  bubble.classList.add("visible");
  clearTimeout(chatTimers.get(key));
  chatTimers.set(key, setTimeout(() => { bubble.classList.remove("visible"); }, 6500));
}

async function sendChatMessage() {
  const input = $("chatInput");
  const text = (input?.value || "").trim().slice(0,120);
  if (!text || !gameData) return;
  const player = gameData.players.find(p => p.uid === uid);
  if (!player) { toast("You are not a player in this game."); return; }
  const message = {uid, name:player.name, text, createdAt:Date.now()};
  if (offlineMode) showChatBubble(message);
  else if (db && roomId) await push(ref(db, `rooms/${roomId}/chat`), message);
  if (input) input.value = "";
  $("chatComposer")?.classList.add("hidden");
}

// ========================================
// GAME STATE
// ========================================

function currentPlayer() {
  if (!gameData?.players) return null;
  return gameData.players[gameData.turn];
}

function canMove(player, position, dice) {
  if (position === -1) return dice === 6;

  return (
    position >= 0 &&
    position < 57 &&
    position + dice <= 57
  );
}

function getMovableTokens(player, dice) {
  return player.tokens
    .map((position, index) => ({ position, index }))
    .filter(token => canMove(player, token.position, dice));
}

async function saveGame(updated) {
  // Update this client immediately; Firebase listeners will keep other players in sync.
  gameData = updated;
  renderGame();

  if (offlineMode) {
    scheduleBotTurn();
    return;
  }

  if (!roomId || !db) return;

  await set(ref(db, `rooms/${roomId}/game`), updated);
}

// ========================================
// GAME UI
// ========================================

function renderGame() {
  if (!gameData) return;

  const player = currentPlayer();

  if ($("turnName")) {
    $("turnName").textContent = player?.name || "—";
  }

  if ($("turnColor")) {
    $("turnColor").style.background = playerColor(player);
  }

  if ($("dice")) {
    $("dice").textContent = gameData.dice
      ? ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"][gameData.dice]
      : "⚄";
  }

  if ($("rollBtn")) {
    $("rollBtn").disabled =
      !!gameData.winner ||
      gameData.rolled ||
      !player ||
      player.isBot ||
      player.uid !== uid;
  }

  if ($("gameMessage")) {
    $("gameMessage").textContent =
      gameData.lastAction || "Roll the dice.";
  }

  const list = $("gamePlayers");

  if (list) {
    list.innerHTML = "";

    gameData.players.forEach((p, index) => {
      const element = document.createElement("div");
      element.className = "game-player";

      const label = document.createElement("span");
      const dot = document.createElement("span");

      dot.className = "dot";
      dot.style.display = "inline-block";
      dot.style.width = "9px";
      dot.style.height = "9px";
      dot.style.borderRadius = "50%";
      dot.style.background = playerColor(p);
      dot.style.marginRight = "7px";

      label.append(dot);
      label.append(
        document.createTextNode(
          p.name + (p.isBot ? " (AI)" : "")
        )
      );

      const score = document.createElement("b");
      score.textContent =
        `${p.tokens.filter(t => t === 57).length}/4 home`;

      element.append(label, score);

      if (index === gameData.turn) {
        element.classList.add("active");
      }

      list.append(element);
    });
  }

  drawBoard();
}

// ========================================
// DRAW BOARD
// ========================================

function drawBoard() {
  const board = $("board");
  if (!board) return;

  board.innerHTML = "";

  const cells = new Map();

  path.forEach((position, index) => {
    cells.set(`${position[0]},${position[1]}`, {
      type: "track",
      index
    });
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
        cells.set(`${row},${column}`, { type: color });
      }
    }
  });

  const boardCells = [];

  for (let row = 0; row < 15; row++) {
    for (let column = 0; column < 15; column++) {
      const element = document.createElement("div");
      element.className = "cell";

      const info = cells.get(`${row},${column}`);

      if (info) {
        element.classList.add(info.type);

        if (
          info.type === "track" &&
          safeSquares.includes(info.index)
        ) {
          element.classList.add("safe");
        }
      }

      if (
        row >= 6 && row <= 8 &&
        column >= 6 && column <= 8
      ) {
        element.classList.add("home");

        if (row === 7 && column === 7) {
          element.textContent = "✦";
        }
      }

      board.append(element);
      boardCells.push(element);
    }
  }

  const cellAt = (row, column) =>
    boardCells[row * 15 + column];

  gameData.players.forEach(player => {
    player.tokens.forEach((position, tokenIndex) => {
      let cell = null;

      if (position >= 0 && position < 52) {
        const absolute =
          (starts[player.color] + position) % 52;

        const [row, column] = path[absolute];
        cell = cellAt(row, column);

      } else if (position === -1) {
        const [row, column] = spots[player.color][tokenIndex];
        cell = cellAt(row, column);

      } else if (position >= 52 && position < 57) {
        const [row, column] =
          homePaths[player.color][position - 52];

        cell = cellAt(row, column);

      } else if (position === 57) {
        cell = cellAt(7, 7);
      }

      if (!cell) return;

      const token = document.createElement("button");
      token.className = `token ${player.color}`;
      token.style.background = playerColor(player);
      token.style.borderColor = "rgba(255,255,255,.85)";
      token.title = `${player.name} token ${tokenIndex + 1}`;
      token.setAttribute("aria-label", token.title);

      const isCurrentHuman =
        !player.isBot &&
        player.uid === uid &&
        player.uid === currentPlayer()?.uid;

      if (
        isCurrentHuman &&
        gameData.rolled &&
        !gameData.winner &&
        canMove(player, position, gameData.dice)
      ) {
        token.classList.add("selectable");
      }

      token.addEventListener("click", () => {
        moveToken(player.uid, tokenIndex);
      });

      cell.append(token);
    });
  });

  // Reattach active speech bubbles after the board grid is rebuilt.
  chatMessages.forEach(message => showChatBubble(message, true));
}

// Animate a move received from another online player on this device too.
async function animateIncomingMove(previous, incoming) {
  if (!previous?.players || !incoming?.players || !$("board")) return;
  let changed = null;
  for (let i = 0; i < incoming.players.length; i++) {
    const beforePlayer = previous.players[i];
    const afterPlayer = incoming.players[i];
    if (!beforePlayer || !afterPlayer) continue;
    for (let t = 0; t < 4; t++) {
      const from = beforePlayer.tokens?.[t];
      const to = afterPlayer.tokens?.[t];
      if (typeof from === "number" && typeof to === "number" && to > from) {
        changed = {playerIndex:i, tokenIndex:t, from, to};
        break;
      }
    }
    if (changed) break;
  }
  if (!changed) return;
  const {playerIndex, tokenIndex, from, to} = changed;
  const stepStart = from === -1 ? 0 : from + 1;
  for (let step = stepStart; step <= to; step++) {
    const frame = JSON.parse(JSON.stringify(previous));
    frame.players[playerIndex].tokens[tokenIndex] = step;
    gameData = frame;
    drawBoard();
    await delay(105);
  }
  gameData = incoming;
}

// ========================================
// ROLL DICE
// ========================================

async function rollDice() {
  if (diceRolling || !gameData || gameData.winner) return;
  const player = currentPlayer();
  if (!player || player.isBot || player.uid !== uid || gameData.rolled) return;

  diceRolling = true;
  if ($("rollBtn")) $("rollBtn").disabled = true;
  if ($("dice")) $("dice").classList.add("rolling");
  try {
    await delay(650);
    if ($("dice")) $("dice").classList.remove("rolling");
    if (!gameData || gameData.winner) return;
    const current = currentPlayer();
    if (!current || current.uid !== uid || gameData.rolled) return;
    await processRoll(rollFairDie());
  } finally {
    diceRolling = false;
    if ($("dice")) $("dice").classList.remove("rolling");
    renderGame();
  }
}
// ========================================
// MOVE / TURN LOGIC
// ========================================

function cloneGame() {
  return JSON.parse(JSON.stringify(gameData));
}

function nextTurn(state) {
  state.turn = (state.turn + 1) % state.players.length;
  state.rolled = false;
  state.dice = null;
}

function getGlobalTrackIndex(player, position) {
  if (position < 0 || position >= 52) return -1;
  return (starts[player.color] + position) % 52;
}

function chooseBotToken(player, dice) {
  const movable = getMovableTokens(player, dice);
  if (!movable.length) return -1;

  // Prefer finishing, capturing, then leaving the base.
  let best = movable[0];
  let bestScore = -Infinity;

  for (const token of movable) {
    const nextPosition = token.position === -1 ? 0 : token.position + dice;
    let score = Math.random() * 0.2;

    if (nextPosition === 57) score += 100;
    if (token.position === -1 && dice === 6) score += 20;

    const globalIndex = getGlobalTrackIndex(player, nextPosition);
    if (globalIndex >= 0 && !safeSquares.includes(globalIndex)) {
      const canCapture = gameData.players.some(other =>
        other.uid !== player.uid && other.tokens.some(pos =>
          getGlobalTrackIndex(other, pos) === globalIndex
        )
      );
      if (canCapture) score += 35;
    }

    score += nextPosition >= 52 ? 8 : nextPosition / 10;
    if (score > bestScore) {
      bestScore = score;
      best = token;
    }
  }

  return best.index;
}

async function processRoll(dice) {
  if (!gameData || gameData.winner || gameData.rolled) return;

  const player = currentPlayer();
  if (!player) return;

  const state = cloneGame();
  state.dice = dice;
  state.rolled = true;
  state.lastAction = `${player.name} rolled ${dice}.`;
  await saveGame(state);

  const movable = getMovableTokens(player, dice);
  if (!movable.length) {
    if (gameData) {
      const passed = cloneGame();
      passed.lastAction = `${player.name} has no valid move.`;
      // A six grants another roll even when no token can legally move.
      if (dice !== 6) nextTurn(passed);
      else {
        passed.rolled = false;
        passed.dice = null;
      }
      await saveGame(passed);
    }
    return;
  }

  if (player.isBot) {
    const tokenIndex = chooseBotToken(player, dice);
    await delay(650);
    if (gameData && currentPlayer()?.uid === player.uid && gameData.rolled) {
      await moveToken(player.uid, tokenIndex, true);
    }
  } else {
    renderGame();
  }
}

async function moveToken(playerUid, tokenIndex, botAction = false) {
  if (!gameData || gameData.winner || !gameData.rolled) return;

  const player = currentPlayer();
  if (!player || player.uid !== playerUid) return;
  if (player.isBot && !botAction) return;
  if (!player.isBot && player.uid !== uid) return;

  const position = player.tokens[tokenIndex];
  if (typeof position !== "number" || !canMove(player, position, gameData.dice)) return;

  const dice = gameData.dice;
  const state = cloneGame();
  const movingPlayer = state.players[state.turn];
  const newPosition = position === -1 ? 0 : position + dice;

  // Animate one square at a time on the active board before committing the move.
  if (position >= 0 && position < 52 && newPosition <= 57) {
    const original = gameData;
    for (let step = position + 1; step <= newPosition; step++) {
      const frame = JSON.parse(JSON.stringify(original));
      frame.players[frame.turn].tokens[tokenIndex] = step;
      gameData = frame;
      drawBoard();
      await delay(115);
    }
    gameData = original;
  } else if (position === -1) {
    const original = gameData;
    const frame = JSON.parse(JSON.stringify(original));
    frame.players[frame.turn].tokens[tokenIndex] = 0;
    gameData = frame; drawBoard(); await delay(180); gameData = original;
  } else if (position >= 52) {
    const original = gameData;
    for (let step = position + 1; step <= newPosition; step++) {
      const frame = JSON.parse(JSON.stringify(original));
      frame.players[frame.turn].tokens[tokenIndex] = step;
      gameData = frame; drawBoard(); await delay(125);
    }
    gameData = original;
  }
  movingPlayer.tokens[tokenIndex] = newPosition;

  let captured = false;
  if (newPosition >= 0 && newPosition < 52) {
    const absolute = (starts[movingPlayer.color] + newPosition) % 52;
    if (!safeSquares.includes(absolute)) {
      for (const other of state.players) {
        if (other.uid === movingPlayer.uid) continue;
        other.tokens = other.tokens.map(otherPosition => {
          if (otherPosition < 0 || otherPosition >= 52) return otherPosition;
          const otherAbsolute = (starts[other.color] + otherPosition) % 52;
          if (otherAbsolute === absolute) {
            captured = true;
            return -1;
          }
          return otherPosition;
        });
      }
    }
  }

  const finished = newPosition === 57;
  const playerWon = movingPlayer.tokens.every(value => value === 57);
  const extraTurn = dice === 6 || captured || finished;

  if (playerWon) {
    state.winner = movingPlayer.uid;
    state.rolled = false;
    state.lastAction = `${movingPlayer.name} wins the game!`;
  } else {
    state.rolled = false;
    state.dice = null;
    if (!extraTurn) nextTurn(state);
    state.lastAction = `${movingPlayer.name} moved a token${captured ? " and captured an opponent" : ""}${finished ? " to home" : ""}.`;
  }

  await saveGame(state);
}

// ========================================
// COMPUTER TURN SCHEDULER
// ========================================

function scheduleBotTurn() {
  if (!gameData || gameData.winner) return;

  const player = currentPlayer();
  if (!player?.isBot) {
    stopBotTimer();
    return;
  }

  // In online rooms, only the host runs AI turns to avoid duplicate moves.
  if (!offlineMode && !host) return;

  const key = `${roomId || "offline"}:${gameData.turn}:${gameData.dice}:${gameData.rolled}`;
  if (botScheduleKey === key || botBusy) return;

  stopBotTimer();
  botScheduleKey = key;
  botBusy = true;

  botTimer = setTimeout(async () => {
    try {
      if (!gameData || gameData.winner) return;
      const current = currentPlayer();
      if (!current?.isBot) return;

      if (!gameData.rolled) {
        await delay(450);
        const dice = rollFairDie();
        await processRoll(dice);
      }
    } catch (error) {
      console.error("AI turn error:", error);
      toast("Computer player encountered an error.");
    } finally {
      botBusy = false;
      botTimer = null;
      // Clear the completed state key. A six keeps the same player and
      // returns to the same (turn, dice=null, rolled=false) state, so the
      // previous key must not block that player's next roll.
      botScheduleKey = null;
      if (gameData && currentPlayer()?.isBot && !gameData.winner && !gameData.rolled) {
        scheduleBotTurn();
      }
    }
  }, 500);
}

// ========================================
// BUTTONS AND PAGE INITIALIZATION
// ========================================

function bindButton(id, handler) {
  const element = $(id);
  if (element) element.addEventListener("click", async event => {
    event.preventDefault();
    try {
      await handler();
    } catch (error) {
      console.error(`${id} handler error:`, error);
      toast(error?.message || "Something went wrong. Please try again.");
    }
  });
}

bindButton("offlineBtn", startOfflineGame);
bindButton("createBtn", createRoom);
bindButton("joinBtn", joinRoom);
bindButton("startBtn", startGame);
bindButton("rollBtn", rollDice);
bindButton("backHome", () => leaveRoom());
bindButton("leaveBtn", () => leaveRoom());
bindButton("exitGame", () => leaveRoom());

bindButton("chatToggle", () => {
  const composer = $("chatComposer");
  composer?.classList.toggle("hidden");
  if (!composer?.classList.contains("hidden")) $("chatInput")?.focus();
});
bindButton("chatSend", sendChatMessage);
bindButton("voiceMicBtn", toggleVoiceMic);
bindButton("voiceSoundBtn", toggleVoiceSound);
if ($("chatInput")) $("chatInput").addEventListener("keydown", event => {
  if (event.key === "Enter") { event.preventDefault(); sendChatMessage(); }
});

bindButton("copyCode", async () => {
  if (!roomId) return;
  try {
    await navigator.clipboard.writeText(roomId);
    toast("Room code copied.");
  } catch {
    toast(`Room code: ${roomId}`);
  }
});

if ($("onlineBotCount")) {
  $("onlineBotCount").addEventListener("change", renderLobby);
}

if ($("capacity")) {
  $("capacity").addEventListener("change", async () => {
    if (!host || !db || !roomId) return;
    const capacity = Number($("capacity").value);
    const playerCount = Object.keys(roomData?.players || {}).length;
    if (capacity < playerCount) {
      toast("Capacity cannot be lower than the current player count.");
      $("capacity").value = roomData?.capacity || 4;
      return;
    }
    try {
      await update(ref(db, `rooms/${roomId}`), { capacity });
    } catch (error) {
      console.error(error);
      toast("Could not update room capacity.");
    }
  });
}

if ($("roomInput")) {
  $("roomInput").addEventListener("input", event => {
    event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  });
}

// Keep the page usable if Firebase is unavailable: offline mode does not need it.
window.addEventListener("error", event => {
  console.error("NEXORA LUDO runtime error:", event.error || event.message);
});

window.addEventListener("unhandledrejection", event => {
  console.error("NEXORA LUDO async error:", event.reason);
});

if ($("colorPreview") && $("playerColor")) {
  $("colorPreview").style.background = $("playerColor").value;
}

show("home");

updateVoiceUi();
