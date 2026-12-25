function hukaStaffTagInfo(role) {
  const tags = {
    owner: ["👑 OWNER", "#F5B800", "#241600"],
    super_admin: ["⭐ SUPER ADMIN", "#A855F7", "#FFFFFF"],
    admin: ["🛡️ ADMIN", "#3B82F6", "#FFFFFF"],
    moderator: ["🔰 MODERATOR", "#16A34A", "#FFFFFF"],
    host: ["🎤 HOST", "#06B6D4", "#082F49"],
    family: ["👨‍👩‍👧 FAMILY MANAGER", "#EC4899", "#FFFFFF"],
    event_manager: ["🎉 EVENT MANAGER", "#F97316", "#351300"],
    support: ["🎧 CUSTOMER SUPPORT", "#0D9488", "#FFFFFF"],
    finance: ["💰 FINANCE", "#CA8A04", "#241600"],
    vip_manager: ["💎 VIP/SVIP MANAGER", "#8B5CF6", "#FFFFFF"],
    content_manager: ["🎨 CONTENT MANAGER", "#DB2777", "#FFFFFF"],
    coin_seller: ["💰 COIN SELLER", "#F59E0B", "#241600"]
  };
  return tags[String(role || "")] || null;
}
function createHukaStaffTag(role, compact = false) {
  const info = hukaStaffTagInfo(role);
  if (!info) return null;
  const tag = document.createElement("span");
  tag.className = "huka-staff-tag" + (compact ? " huka-staff-tag-compact" : "");
  tag.textContent = info[0];
  tag.style.cssText = "display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;white-space:nowrap;padding:" + (compact ? "2px 6px" : "4px 9px") + ";margin-left:6px;border-radius:7px;font-size:" + (compact ? "9px" : "10px") + ";font-weight:900;letter-spacing:.35px;line-height:1.35;color:" + info[2] + ";background:linear-gradient(135deg," + info[1] + ",#F0ABFC);border:1px solid rgba(255,255,255,.48);box-shadow:0 0 10px " + info[1] + "88, inset 0 1px 2px #ffffff66;";
  return tag;
}
/* ==========================================
   HUKA VOICE CHAT - ROOM JAVASCRIPT
   Galaxy Room + Live Chat + Gifts + Seats
   Socket.IO + WebRTC Voice
========================================== */

const socket = io({autoConnect:false});

const $ = id => document.getElementById(id);

// Move fixed overlays outside the room container so they use the real viewport.
document.querySelectorAll(".modal").forEach(modal => {
  document.body.appendChild(modal);
});
["emojiPanel", "bountyHunterPage", "rocketEventPopup", "greedyGamesPanel"].forEach(id => {
  const panel = document.getElementById(id);
  if (panel) document.body.appendChild(panel);
});

const params = new URLSearchParams(location.search);

const roomId =
  params.get("room") ||
  params.get("roomId") ||
  localStorage.getItem("hukaRoomId") ||
  "";

let userId =
  localStorage.getItem("hukaUserId") ||
  localStorage.getItem("hukaProfileId") ||
  "";

let username =
  localStorage.getItem("hukaName") ||
  localStorage.getItem("hukaUsername") ||
  "Huka User";

let currentRoom = null;
let currentMembers = [];
let currentSeats = [];
let currentSeatLocks = [];
let roomKickedUsers = [];
let roomJoinedHistory = [];
let roomAdminsDirectory = [];
let activeRoomMemberTab = "all";
let currentSettings = {};
let currentCoins = 0;

let selectedGift = "";
let selectedGiftReceiver = "Everyone";
let selectedTab = "all";

let micStream = null;
let micEnabled = false;
let speakerEnabled = true;

let giftPrices = {};
let roomMusicPlaylist = [];
let roomMusicState = { status: "stopped", songId: "", currentTime: 0 };
let roomOnlineMusicState = { status: "stopped", videoId: "", currentTime: 0 };
let roomYoutubePlayer = null;
let roomYoutubeApiLoading = false;
let roomYoutubePlayerReady = false;
let roomYoutubeLoadedVideoId = "";
let roomOnlineMusicLastModalVideoId = "";
let roomYoutubeLastStartedAt = 0;
let roomYoutubeNeedsResync = true;
let roomMusicSource = "";
let roomThemeIsOwner = false;
const ROOM_PRESET_THEMES = [
  "linear-gradient(145deg,#061b48,#31105b 55%,#090d2b)",
  "linear-gradient(145deg,#061f2d,#087f8c 55%,#031321)",
  "linear-gradient(145deg,#2b071e,#9d174d 55%,#180821)",
  "linear-gradient(145deg,#211044,#7142b8 55%,#100b2c)",
  "linear-gradient(145deg,#102b1d,#39834d 55%,#071b14)",
  "linear-gradient(145deg,#301a08,#a65a19 55%,#1d0d06)",
  "linear-gradient(145deg,#071b35,#2865a8 55%,#071126)",
  "linear-gradient(145deg,#2b1538,#a34b91 55%,#180d29)",
  "linear-gradient(145deg,#20202a,#626879 55%,#101116)",
  "linear-gradient(145deg,#10252a,#4b8c91 55%,#081519)"
];

const peerConnections = new Map();
const remoteAudioElements = new Map();

let toastTimer;
let notificationTimer;

/* ==========================================
   HELPERS
========================================== */

function toast(message) {
  const box = $("toast");

  if (!box) {
    alert(message);
    return;
  }

  box.textContent = message;
  box.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    box.classList.remove("show");
  }, 2500);
}

function showModal(id) {
  const modal = $(id);
  if (id === "musicModal") {
    window.hukaRoomMusicMiniDismissed = false;
    setRoomYoutubeMiniMode(false);
  }
  if (modal) modal.classList.remove("hidden");
}

function hideModal(id) {
  const modal = $(id);
  const closingMiniPlayer = id === "musicModal" && modal?.classList.contains("huka-youtube-mini-active");
  if (modal) modal.classList.add("hidden");
  if (id === "musicModal") {
    if (closingMiniPlayer) {
      // The X on the floating mini-player dismisses it from the room.
      window.hukaRoomMusicMiniDismissed = true;
      setRoomYoutubeMiniMode(false);
      return;
    }
    // Closing the full Room Music panel minimizes it as before.
    requestAnimationFrame(() => setRoomYoutubeMiniMode(true));
    setTimeout(() => setRoomYoutubeMiniMode(true), 120);
  }
}


// Keep the official YouTube player visible in a floating mini-window
// when Room Music is closed. Move the existing player instead of recreating it.
function setRoomYoutubeMiniMode(mini) {
  const modal = $("musicModal");
  const wrap = $("roomOnlineYoutubeWrap");
  const dock = $("hukaYoutubeMiniDock");
  if (!modal || !wrap) return;
  const openButton = $("roomYoutubeMiniOpenButton");
  if (openButton) openButton.hidden = !canControlRoomMusic();
  const miniActive = !!(mini && !window.hukaRoomMusicMiniDismissed && roomOnlineMusicState?.videoId && roomOnlineMusicState.status !== "stopped");
  // Keep the YouTube iframe in its original DOM position. Re-parenting the iframe
  // can reload it and interrupt playback on some mobile browsers.
  modal.classList.toggle("huka-youtube-mini-active", miniActive);
  if (miniActive) {
    modal.classList.remove("hidden");
    const box = modal.querySelector(".room-music-box");
    const saved = JSON.parse(localStorage.getItem("hukaRoomMusicMiniPosition") || "null");
    if (box) {
      box.style.position = "absolute";
      box.style.left = (saved && Number.isFinite(saved.left) ? saved.left : Math.max(8, window.innerWidth - 164)) + "px";
      box.style.top = (saved && Number.isFinite(saved.top) ? saved.top : Math.max(8, window.innerHeight - 126)) + "px";
      box.style.right = "auto";
      box.style.bottom = "auto";
    }
  }
  if (dock) dock.style.display = "none";
  if (miniActive) {
    wrap.classList.remove("hidden");
    wrap.style.minHeight = "0";
    const playerBox = $("roomOnlineYoutubePlayer");
    if (playerBox) playerBox.style.height = "91px";
    if (roomYoutubePlayerReady) roomYoutubePlayer.setSize?.(162, 91);
  } else {
    const box = modal.querySelector(".room-music-box");
    if (box) {
      box.style.position = "";
      box.style.left = "";
      box.style.top = "";
      box.style.right = "";
      box.style.bottom = "";
    }
    wrap.style.minHeight = "220px";
    const playerBox = $("roomOnlineYoutubePlayer");
    if (playerBox) playerBox.style.height = "220px";
    if (roomYoutubePlayerReady) roomYoutubePlayer.setSize?.(480, 220);
  }
}
$("roomYoutubeMiniOpenButton")?.addEventListener("click", () => {
  if (canControlRoomMusic()) showModal("musicModal");
});

(function enableDraggableRoomMusicMini() {
  const modal = $("musicModal");
  const box = modal?.querySelector(".room-music-box");
  const handle = modal?.querySelector(".modal-header");
  if (!modal || !box || !handle) return;
  let drag = null;
  handle.style.cursor = "move";
  handle.style.touchAction = "none";
  handle.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    const rect = box.getBoundingClientRect();
    drag = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
    handle.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });
  handle.addEventListener("pointermove", event => {
    if (!drag) return;
    const left = Math.min(Math.max(0, window.innerWidth - box.offsetWidth), Math.max(0, drag.left + event.clientX - drag.x));
    const top = Math.min(Math.max(0, window.innerHeight - box.offsetHeight), Math.max(0, drag.top + event.clientY - drag.y));
    box.style.left = left + "px";
    box.style.top = top + "px";
    localStorage.setItem("hukaRoomMusicMiniPosition", JSON.stringify({ left, top }));
  });
  const stop = () => { drag = null; };
  handle.addEventListener("pointerup", stop);
  handle.addEventListener("pointercancel", stop);
})();

function emitWithReply(eventName, data = {}) {
  return new Promise(resolve => {
    socket.emit(eventName, data, response => {
      resolve(response || {
        ok: false,
        error: "Server response nahi mila."
      });
    });
  });
}

function escapeHTML(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]
  );
}

function getTime(time) {
  return new Date(time || Date.now())
    .toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
}

/* ==========================================
   REGISTER USER
========================================== */

async function registerUser() {
  try {const user=await new Promise((resolve,reject)=>{const unsub=hukaAuth.onAuthStateChanged(u=>{unsub();u?resolve(u):reject(new Error("Google login required"));});});hukaIdToken=await user.getIdToken(true);}
  catch(e){window.location.replace("/login.html");return;}
  socket.emit("register", {
    name: username,
    profileId: userId,
    idToken: hukaIdToken
  }, response => {

    if (!response || !response.ok) {
      toast(response?.error || "Registration failed.");
      return;
    }

    const user = response.user;

    userId = user.id;
    username = user.name;

    currentCoins = Number(user.coins || 0);

    localStorage.setItem("hukaUserId", user.id);
    localStorage.setItem("hukaProfileId", user.id);
    localStorage.setItem("hukaName", user.name);
    localStorage.setItem("hukaUsername", user.name);

    updateCoins();

    joinRoom();
  });
}

/* ==========================================
   JOIN ROOM
========================================== */

function joinRoom() {
  if (!roomId) {
    toast("Room ID missing.");

    setTimeout(() => {
      location.href = "index.html";
    }, 1500);

    return;
  }

  localStorage.setItem("hukaRoomId", roomId);

  socket.emit("join-room", {
    roomId: roomId
  }, response => {

    if (!response || !response.ok) {
      toast(response?.error || "Room join nahi hua.");

      setTimeout(() => {
        location.href = "index.html";
      }, 2000);

      return;
    }

    currentRoom = response.room;

    currentSeats = response.seats || [];
    currentSeatLocks = response.room?.seatLocks || [];
    currentMembers = response.members || [];
    currentMembers.forEach(member=>hukaSeenRoomMemberIds.add(String(member?.id??member?.userId??"")));
    const ownLevelEntrance=currentMembers.find(member=>String(member?.id??member?.userId??"")===String(userId));
    if(ownLevelEntrance?.equippedLevelEntrance)window.setTimeout(()=>showHukaLevelEntrance(ownLevelEntrance),650);
    if(ownLevelEntrance?.equippedVehicle)window.setTimeout(()=>showHukaVehicleEntry(ownLevelEntrance),900);

    // Reliable SVIP entry fallback: use the joined-room snapshot directly.
    // The separate socket event can arrive before the room UI is ready.
    const joinedSvipMember = currentMembers.find(member =>
      String(member?.id ?? member?.userId ?? member?.profileId ?? "") === String(userId)
    );
    if (joinedSvipMember && Number(joinedSvipMember.svipLevel) >= 1 &&
        Number(joinedSvipMember.svipLevel) <= 11 &&
        Number(joinedSvipMember.svipUntil) > Date.now()) {
      window.setTimeout(() => showHukaSvipBikeEntry(joinedSvipMember), 500);
    }
    currentSettings = response.settings || {};
    roomThemeIsOwner = String(currentRoom.ownerId) === String(userId);
    applyRoomTheme(currentSettings.theme || response.theme || "");
    updateRoomThemeControls();
    roomMusicPlaylist = response.musicPlaylist || [];
    roomMusicState = response.musicState || { status: "stopped", songId: "", currentTime: 0 };
    roomOnlineMusicState = response.onlineMusicState || { status: "stopped", videoId: "", currentTime: 0 };

    $("roomName").textContent =
      currentRoom.name || "Huka Room";

    $("roomId").textContent = currentRoom.id;


    renderSeats();
    renderMembers();
    renderChatHistory(response.messages || []);

    updateRoomSettings(currentSettings);

    // Server mic state ko initially off rakho.
    socket.emit("mic-state", {
      micOn: false
    });

    micEnabled = false;
    updateMicButton();

    loadGifts();
    loadInbox();

    toast("Welcome to Huka Room!");
  });
}

/* ==========================================
   ROOM DP PREVIEW
========================================== */

let selectedRoomDp = "";

const roomDpInput = $("roomDpInput");
const roomDpPreview = $("roomDpPreview");

if (roomDpInput && roomDpPreview) {

  roomDpInput.addEventListener("change", event => {

    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast("Sirf image select karo.");
      roomDpInput.value = "";
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      toast("Image 2MB se chhoti honi chahiye.");
      roomDpInput.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      selectedRoomDp = reader.result;
      roomDpPreview.src = selectedRoomDp;
    };

    reader.readAsDataURL(file);

  });
}

/* ==========================================
   ROOM DETAILS
========================================== */

function updateRoomSettings(settings) {
  currentSettings = {
    ...currentSettings,
    ...settings
  };

  if (settings.name) {
    $("roomName").textContent = settings.name;
  }

  if ($("roomDescription")) {
    $("roomDescription").textContent =
      settings.description || "Welcome to Huka Lounge";
  }

  if ($("settingRoomName")) {
    $("settingRoomName").value =
      settings.name || currentRoom?.name || "";
  }

  if ($("settingDescription")) {
    $("settingDescription").value =
      settings.description || "";
  }

  if ($("settingLocked")) {
    $("settingLocked").checked =
      Boolean(settings.locked);
  }

  if ($("settingYoutube")) {
    $("settingYoutube").checked =
      settings.allowYoutube !== false;
  }

  // ROOM DP: HEADER + SETTINGS PREVIEW
  const roomDp =
    settings.dp !== undefined
      ? settings.dp
      : currentRoom?.dp || "";

  currentSettings.dp = roomDp || "";

  if ($("roomDpPreview")) {
    $("roomDpPreview").src = roomDp || "";
  }

  if ($("roomHeaderDp")) {
    $("roomHeaderDp").src = roomDp || "";
  }

  if (currentRoom) {
    currentRoom.dp = roomDp || "";
  }
   
} // updateRoomSettings function yahan close hoga

/* ==========================================
   SEAT RENDERING WITH PROFILE FRAMES
========================================== */

const hukaSeenRoomMemberIds = new Set();
let hukaEntranceStyleAdded = false;
function showHukaLevelEntrance(member) {
  const level=Number(member?.equippedLevelEntrance)||0;
  const designs={
    1:["#c98b55","#68402c"],10:["#4bd2a4","#08775d"],20:["#77d7ee","#176b91"],
    30:["#b88ce9","#5b388d"],40:["#e8877e","#94433e"],50:["#f7bd45","#9b5b0b"],
    60:["#65d78d","#17643c"],70:["#8bc5ff","#315baf"],80:["#ed9a53","#8b3c27"],
    90:["#9cecff","#397baf"],100:["#f4d477","#7d4baf"]
  };
  const colors=designs[level];
  if(!colors)return;
  if(!hukaEntranceStyleAdded){
    const style=document.createElement("style");
    style.id="huka-level-entrance-style";
    style.textContent=`
      @keyframes hukaEntranceSweep{0%{opacity:0;transform:translateX(-120%) scale(.82)}18%{opacity:1}72%{opacity:1;transform:translateX(0) scale(1)}100%{opacity:0;transform:translateX(120%) scale(1.04)}}
      @keyframes hukaEntranceGlow{0%,100%{filter:drop-shadow(0 0 4px #fff7)}50%{filter:drop-shadow(0 0 18px #fff)}}
      .huka-level-entry-overlay{position:fixed;inset:0;z-index:99990;display:grid;place-items:center;pointer-events:none;background:radial-gradient(ellipse at center,#071b2dcc,#020812bb 65%,transparent);animation:hukaEntranceFade 3.4s ease forwards}
      @keyframes hukaEntranceFade{0%,80%{opacity:1}100%{opacity:0}}
      .huka-level-entry-card{width:min(82vw,390px);padding:24px 18px;border:1px solid #d7f5ff99;border-radius:24px;text-align:center;color:#fff;background:linear-gradient(135deg,var(--entry-a),var(--entry-b));box-shadow:0 0 35px var(--entry-a),inset 0 0 24px #fff3;overflow:hidden;animation:hukaEntranceGlow 1s ease-in-out infinite}
      .huka-level-entry-label{font-size:13px;letter-spacing:3px;font-weight:900;opacity:.9}
      .huka-level-entry-name{font-size:25px;font-weight:900;margin:12px 0 5px;text-shadow:0 2px 8px #0008}
      .huka-level-entry-level{font-size:15px;font-weight:800}
      .huka-level-entry-line{height:5px;border-radius:9px;margin-top:18px;background:linear-gradient(90deg,transparent,#fff,transparent);animation:hukaEntranceSweep 1.1s ease-in-out infinite}
    `;
    document.head.appendChild(style);hukaEntranceStyleAdded=true;
  }
  document.querySelector(".huka-level-entry-overlay")?.remove();
  const overlay=document.createElement("div");overlay.className="huka-level-entry-overlay";
  const card=document.createElement("div");card.className="huka-level-entry-card";
  card.style.setProperty("--entry-a",colors[0]);card.style.setProperty("--entry-b",colors[1]);
  const label=document.createElement("div");label.className="huka-level-entry-label";label.textContent="✦ SPECIAL ENTRANCE ✦";
  const name=document.createElement("div");name.className="huka-level-entry-name";name.textContent=String(member?.name||"Huka User");
  const badge=document.createElement("div");badge.className="huka-level-entry-level";badge.textContent="LEVEL "+level+" ENTRANCE";
  const line=document.createElement("div");line.className="huka-level-entry-line";
  card.append(label,name,badge,line);overlay.appendChild(card);document.body.appendChild(overlay);
  window.setTimeout(()=>overlay.remove(),3500);
}

function showHukaVehicleEntry(member) {
  const vehicle = member?.equippedVehicle;
  if (!vehicle?.id) return;
  const root = document.querySelector(".room-app") || document.body;
  document.querySelector(".huka-vehicle-entry-overlay")?.remove();
  const overlay = document.createElement("div");
  overlay.className = "huka-vehicle-entry-overlay";
  overlay.style.cssText = "position:fixed;inset:0;z-index:99985;display:grid;place-items:center;pointer-events:none;background:radial-gradient(ellipse at center,#28105ddd,#080315cc 72%,transparent);animation:hukaVehicleEntryFade 8s ease forwards";
  if (!document.getElementById("huka-vehicle-entry-style")) {
    const style = document.createElement("style");
    style.id = "huka-vehicle-entry-style";
    style.textContent = "@keyframes hukaVehicleEntryFade{0%{opacity:0}8%,88%{opacity:1}100%{opacity:0}}@keyframes hukaVehicleDrive{0%{transform:translateX(-115vw) scale(.78)}65%{transform:translateX(0) scale(1)}100%{transform:translateX(115vw) scale(1.02)}}.huka-vehicle-entry-card{width:min(92vw,620px);display:flex;flex-direction:column;align-items:center;gap:10px;padding:12px;border:1px solid #c49aff;border-radius:22px;background:linear-gradient(135deg,#090313ee,#35105eee);color:#fff;box-shadow:0 0 34px #9b4dff99;animation:hukaVehicleDrive 7.5s ease-in-out forwards;overflow:hidden}.huka-vehicle-entry-media{width:100%;max-height:48vh;object-fit:contain;border-radius:15px;background:#05020b}.huka-vehicle-entry-icon{font-size:40px}.huka-vehicle-entry-name{font-size:18px;font-weight:900;text-align:center}.huka-vehicle-entry-user{font-size:12px;opacity:.85;text-align:center}";
    document.head.appendChild(style);
  }
  const card = document.createElement("div");
  card.className = "huka-vehicle-entry-card";
  if (vehicle.assetUrl) {
    const video = document.createElement("video");
    video.className = "huka-vehicle-entry-media";
    video.src = vehicle.assetUrl;
    video.autoplay = true;
    video.playsInline = true;
    video.controls = false;
    video.preload = "auto";
    video.muted = false;
    video.addEventListener("error", () => { video.remove(); });
    card.appendChild(video);
    const playPromise = video.play();
    if (playPromise?.catch) playPromise.catch(() => { video.muted = true; video.play().catch(() => {}); });
  } else {
    const icon = document.createElement("div");
    icon.className = "huka-vehicle-entry-icon";
    icon.textContent = String(vehicle.icon || "🚗");
    card.appendChild(icon);
  }
  const details = document.createElement("div");
  const title = document.createElement("div");
  title.className = "huka-vehicle-entry-name";
  title.textContent = String(vehicle.name || "Vehicle");
  const user = document.createElement("div");
  user.className = "huka-vehicle-entry-user";
  user.textContent = String(member.name || "Huka User") + " entered";
  details.append(title, user);
  card.appendChild(details);
  overlay.appendChild(card);
  root.appendChild(overlay);
  window.setTimeout(() => overlay.remove(), 8100);
}
function getHukaLevelStyle(level,kind){
  const bubbles={5:["#24516c","#17304d"],15:["#087f91","#174c7b"],25:["#7848a7","#302052"],35:["#a94376","#4c285e"],50:["#a76c19","#49301b"],65:["#16845c","#153c36"],80:["#3588b4","#173b61"],100:["#d2a33c","#593b91"]};
  const plates={10:["#397c91","#18364b"],20:["#237ca0","#142d56"],30:["#8d5cc1","#35204e"],40:["#b75c7b","#55253c"],50:["#c58b2d","#54320c"],60:["#248a62","#17412e"],70:["#397ec6","#1b315e"],80:["#bd6336","#54263b"],90:["#62b6d1","#253d79"],100:["#f1d16b","#6a3aa0"]};
  return (kind==="bubble"?bubbles:plates)[Number(level)]||null;
}
function ensureHukaChatLevelStyles(){
  if(document.getElementById("huka-chat-level-style"))return;
  const style=document.createElement("style");style.id="huka-chat-level-style";
  style.textContent=`
    .huka-level-chat-nameplate{display:inline-flex;align-items:center;margin-left:5px;padding:2px 7px;border-radius:8px;background:linear-gradient(120deg,var(--plate-a),var(--plate-b));border:1px solid #fff8;color:#fff;font-size:10px;font-weight:900;text-shadow:0 1px 3px #0008;vertical-align:middle}
    .chat-message.huka-level-bubble .message-text{display:inline-block;padding:5px 10px;border-radius:12px;background:linear-gradient(120deg,var(--bubble-a),var(--bubble-b));border:1px solid #ffffff55;color:#fff;box-shadow:0 2px 9px var(--bubble-a)}
    .huka-level-legend-tag{display:inline-block;margin-left:5px;padding:2px 7px;border-radius:9px;background:linear-gradient(120deg,#f7dc77,#8a55c5);color:#25143a;font-size:10px;font-weight:1000;border:1px solid #fff}
    .huka-level-up-overlay{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;padding:22px;background:radial-gradient(circle at 50% 42%,#7839b9cc,#09051bf2 68%);animation:hukaLevelUpFade 4.8s forwards;pointer-events:none;overflow:hidden}
    .huka-level-up-card{position:relative;min-width:min(88vw,360px);padding:30px 26px 28px;border-radius:28px;text-align:center;color:#fff;background:linear-gradient(145deg,#251044,#7133a2 55%,#b52f83);border:2px solid #ffe28a;box-shadow:0 0 0 5px #ffffff18,0 0 55px #d28cffaa,inset 0 1px 0 #ffffff66;animation:hukaLevelUpPop .65s cubic-bezier(.2,.9,.2,1.2)}
    .huka-level-up-card:before{content:"✦  ✧  ✦  ✧  ✦";display:block;color:#ffe68a;font-size:20px;letter-spacing:8px;margin-bottom:10px}
    .huka-level-up-card .huka-level-up-kicker{font-size:13px;font-weight:1000;letter-spacing:3px;color:#ffe7a3}
    .huka-level-up-card strong{display:block;font-size:clamp(42px,12vw,64px);line-height:1.1;margin:13px 0;text-shadow:0 4px 18px #12051c}
    .huka-level-up-card .huka-level-up-tier{display:inline-block;padding:7px 16px;border-radius:999px;background:linear-gradient(90deg,#f8d879,#fff0b4);color:#4b2670;font-size:12px;font-weight:1000;letter-spacing:1px}
    .huka-level-up-card .huka-level-up-subtitle{display:block;margin-top:15px;font-size:14px;font-weight:800;color:#fff}
    .huka-level-up-spark{position:absolute;color:#ffe68a;font-size:25px;animation:hukaSpark 1.5s ease-in-out infinite alternate}
    .huka-level-up-spark.one{top:12%;left:12%}.huka-level-up-spark.two{right:12%;bottom:13%;animation-delay:.5s}
    @keyframes hukaLevelUpPop{from{transform:scale(.55) rotate(-4deg);opacity:0}to{transform:scale(1) rotate(0);opacity:1}}
    @keyframes hukaLevelUpFade{0%,86%{opacity:1}100%{opacity:0}}
    @keyframes hukaSpark{from{transform:translateY(0) scale(.7);opacity:.5}to{transform:translateY(-12px) scale(1.2);opacity:1}}
  `;document.head.appendChild(style);
}
function showHukaLevelUp(data){
  ensureHukaChatLevelStyles();document.querySelector(".huka-level-up-overlay")?.remove();
  const newLevel=Math.max(1,Math.min(100,Number(data?.newLevel)||1));
  const tier=newLevel>=100?"HUKA LEGEND":newLevel>=80?"LEGEND":newLevel>=50?"MASTER":newLevel>=25?"ELITE":newLevel>=10?"ROYAL":"RISING STAR";
  const overlay=document.createElement("div");overlay.className="huka-level-up-overlay";
  const sparkOne=document.createElement("span");sparkOne.className="huka-level-up-spark one";sparkOne.textContent="✦";
  const sparkTwo=document.createElement("span");sparkTwo.className="huka-level-up-spark two";sparkTwo.textContent="✧";
  const card=document.createElement("div");card.className="huka-level-up-card";
  const title=document.createElement("div");title.className="huka-level-up-kicker";title.textContent="✨ LEVEL UP ✨";
  const level=document.createElement("strong");level.textContent="LV. "+newLevel;
  const tierBadge=document.createElement("div");tierBadge.className="huka-level-up-tier";tierBadge.textContent=tier;
  const subtitle=document.createElement("span");subtitle.className="huka-level-up-subtitle";subtitle.textContent=newLevel>=100?"👑 HUKA LEGEND UNLOCKED":"Your new royal rank is unlocked!";
  card.append(title,level,tierBadge,subtitle);overlay.append(sparkOne,card,sparkTwo);document.body.appendChild(overlay);
  window.setTimeout(()=>overlay.remove(),4900);
}
function getLevelVehicleName(level) {
  return ({25:"Speed Bike",35:"Desert Buggy",45:"Sky Cruiser",55:"Royal Racer",65:"Emerald Rider",75:"Night Runner",85:"Golden Champion",95:"Galaxy Rover"})[Number(level)] || "";
}
function getLevelVehicleIcon(level) {
  return ({25:"🏍️",35:"🏎️",45:"🚗",55:"🏎️",65:"🛵",75:"🚙",85:"🏆",95:"🚀"})[Number(level)] || "🚘";
}

function renderSeats() {
  const vipContainer = $("vipSeats");
  const normalContainer = $("normalSeats");

  // Main seat grid is required; the legacy normal grid is optional.
  if (!vipContainer) {
    console.error("Huka seats: #vipSeats container missing");
    return;
  }

  vipContainer.innerHTML = "";
  vipContainer.style.display = "grid";
  vipContainer.style.visibility = "visible";
  vipContainer.style.minHeight = "120px";

  if (normalContainer) {
    normalContainer.innerHTML = "";
    normalContainer.style.display = "none";
  }

  // Always render at least 9 clickable seats, even before seat data arrives.
  const count = Math.max(Array.isArray(currentSeats) ? currentSeats.length : 0, 9);

  for (let i = 0; i < count; i++) {
    const seat = currentSeats[i];

    const member = seat
      ? currentMembers.find(
          item => item.socketId === seat.socketId
        )
      : null;

    const card = document.createElement("div");

    card.className =
      "seat-card " +
      (seat ? "occupied" : "empty-seat") +
      (i === 0 ? " host" : "") +
      (i < 5 ? " vip" : "");

    card.dataset.seat = i;

    // Avatar frame
    const avatar = document.createElement("div");
    avatar.className = "seat-avatar";
    avatar.dataset.userId = seat && member ? String(member.id) : "";
    avatar.style.position = "relative";
    avatar.style.overflow = "visible";
     
    if (seat) {
      const frameData =
        member?.frameData || seat.frameData || {};

      avatar.style.background =
        frameData.gradient ||
        "linear-gradient(135deg,#9333ea,#ec4899)";
      if(frameData.imageUrl){const customFrame=document.createElement("img");customFrame.src=frameData.imageUrl;customFrame.alt=frameData.name||"Owner Frame";customFrame.style.cssText="position:absolute;inset:-4px;width:calc(100% + 8px);height:calc(100% + 8px);object-fit:contain;pointer-events:none;z-index:5";customFrame.onerror=()=>customFrame.remove();avatar.appendChild(customFrame);}
      if(member?.level100Legend){
        avatar.style.background="linear-gradient(135deg,#fff0a6,#d49a24,#fff7c9,#7b4ac1)";
        avatar.style.boxShadow="0 0 0 2px #f9df82,0 0 18px #f4c84f";
      }
      if(member?.level100Legend){
        const crown=document.createElement("span");
        crown.textContent="👑";
        crown.title="Huka Legend Level 100";
        crown.setAttribute("aria-label","Huka Legend Level 100");
        crown.style.cssText="position:absolute;top:-15px;left:50%;transform:translateX(-50%);font-size:20px;z-index:7;filter:drop-shadow(0 2px 5px #e9b933)";
        avatar.appendChild(crown);
      }

      avatar.style.padding = "4px";
      avatar.style.boxSizing = "border-box";
      avatar.style.overflow = "visible";
      avatar.style.borderRadius = "50%";

      const avatarInner = document.createElement("div");

      avatarInner.style.width = "100%";
      avatarInner.style.height = "100%";
      avatarInner.style.borderRadius = "50%";
      avatarInner.style.overflow = "hidden";
      avatarInner.style.background = "#241638";
      avatarInner.style.display = "grid";
      avatarInner.style.placeItems = "center";

      const avatarUrl = member?.avatar || "";

      if (avatarUrl) {
        const img = document.createElement("img");

        img.src = avatarUrl;
        img.alt = "Profile";
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.objectFit = "cover";
        img.onerror = () => {
          img.remove();
          avatarInner.textContent = "👤";
        };

        avatarInner.appendChild(img);
      } else {
        avatarInner.textContent = "👤";
      }

            avatar.appendChild(avatarInner);
      const vehicleName = getLevelVehicleName(member?.equippedLevelVehicle);
      if (vehicleName) {
        const vehicleBadge = document.createElement("span");
        vehicleBadge.textContent = getLevelVehicleIcon(member.equippedLevelVehicle);
        vehicleBadge.title = "Equipped: " + vehicleName;
        vehicleBadge.setAttribute("aria-label", "Equipped vehicle: " + vehicleName);
        vehicleBadge.style.cssText = "position:absolute;right:-8px;bottom:-5px;width:25px;height:25px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#f9d36b,#a65b18);border:2px solid #fff;color:#211333;font-size:15px;z-index:5;box-shadow:0 2px 6px #0008";
        avatar.appendChild(vehicleBadge);
      }

      // SVIP PROFILE FRAME
      const svipLevel = Number(member?.svipLevel || 0);
      const svipUntil = Number(member?.svipUntil || 0);

      if (
        svipLevel >= 1 &&
        svipLevel <= 11 &&
        svipUntil > Date.now()
      ) {
        const svipFrame = document.createElement("img");

        svipFrame.src =
          `/assets/svip_${String(svipLevel).padStart(2, "0")}.png`;

        svipFrame.alt = `SVIP ${svipLevel} Frame`;
        svipFrame.className = "room-svip-frame";

        svipFrame.onerror = () => {
          svipFrame.remove();
        };

        avatar.appendChild(svipFrame);
      }

    } else {
      avatar.textContent = "🪑";
      avatar.setAttribute("aria-label", `Empty seat ${i + 1}`);
    }
     
    const name = document.createElement("b");
     
if (seat && member) {
  avatar.style.cursor = "pointer";

  avatar.addEventListener("click", event => {
    event.stopPropagation();
    openMemberProfile(member);
  });
}
     
name.className = "member-name";

name.textContent = seat ? seat.name : String(i + 1);
if (member?.level100Legend) {
  name.dataset.level100 = "true";
  name.style.color = "#f6cf63";
  name.style.textShadow = "0 0 7px #d69b22,0 0 12px #a855f7";
}

// SEAT SVIP STYLISH NAME
const seatSvipLevel = Number(member?.svipLevel || 0);
const seatSvipUntil = Number(member?.svipUntil || 0);

const seatActiveSVIP =
  seatSvipLevel >= 1 &&
  seatSvipLevel <= 11 &&
  seatSvipUntil > Date.now();

if (seatActiveSVIP) {
  name.classList.add(`svip-name-${seatSvipLevel}`);
}

    const status = document.createElement("small");
    const locked = currentSeatLocks[i] === true;
    status.textContent = seat
      ? (member?.moderationMuted ? "🔇 Admin Muted" : member?.micOn === false ? "🔇 Muted" : "🎙️ Online")
      : (locked ? "🔒 Locked" : "");

    card.appendChild(avatar);
    card.appendChild(name);
    card.appendChild(status);

    card.addEventListener("click", () => {
      handleSeatClick(i);
    });

    // Keep every seat in one 4-column grid, in its actual seat order.
    vipContainer.appendChild(card);
  }

  updateGiftReceivers();
}

function canManageSeatMenu(index) {
  if (!currentRoom) return false;
  const me=currentMembers.find(member=>String(member.id)===String(userId));
  const isOwnerOrAdmin=String(currentRoom.ownerId)===String(userId)||Boolean(me&&(me.isOwner||me.isAdmin));
  const clickedSeat=currentSeats[index];
  return isOwnerOrAdmin && (!clickedSeat || clickedSeat.socketId!==socket.id);
}
function closeSeatControlMenu(){document.getElementById("hukaSeatControlOverlay")?.remove();}
function openSeatControlMenu(index){
  closeSeatControlMenu();
  const seatNumber=index+1, seat=currentSeats[index];
  const occupant=seat?currentMembers.find(member=>member.socketId===seat.socketId):null;
  const overlay=document.createElement("div");overlay.id="hukaSeatControlOverlay";
  overlay.style.cssText="position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:18px";
  const panel=document.createElement("div");panel.style.cssText="width:min(340px,100%);max-height:80vh;overflow:auto;background:#0b1d46;color:#fff;border:1px solid #5576c5;border-radius:16px;padding:16px;box-shadow:0 18px 55px #0009";
  const heading=document.createElement("h3");heading.textContent="Mic "+seatNumber;heading.style.cssText="margin:0 0 12px;font-size:18px";panel.appendChild(heading);
  const addAction=(label,handler,disabled=false)=>{const button=document.createElement("button");button.type="button";button.textContent=label;button.disabled=disabled;button.style.cssText="display:block;width:100%;padding:12px;margin:7px 0;border:1px solid #5576c5;border-radius:10px;background:#142d60;color:#fff;font-weight:600;text-align:left;opacity:"+(disabled?".5":"1");button.addEventListener("click",async()=>{button.disabled=true;try{await handler();}finally{closeSeatControlMenu();}});panel.appendChild(button);};
  addAction("Take",async()=>{const result=await emitWithReply("take-seat",seatNumber);toast(result.ok?"Seat joined!":(result.message||"Seat join failed."));},!!seat||currentSeatLocks[index]===true);
  addAction("Invite",async()=>{
    const available=currentMembers.filter(member=>String(member.id)!==String(userId));
    if(!available.length){toast("Room mein invite karne ke liye koi aur member nahi hai.");return;}
    const picker=document.createElement("div");picker.style.cssText="margin-top:8px;padding:10px;border:1px solid #5576c5;border-radius:10px";
    const title=document.createElement("b");title.textContent="Room members";picker.appendChild(title);
    available.forEach(member=>{const button=document.createElement("button");button.type="button";button.textContent=member.name+" · ID "+member.id;button.style.cssText="display:block;width:100%;padding:10px;margin-top:6px;border:0;border-radius:8px;background:#203e78;color:white;text-align:left";button.addEventListener("click",async()=>{const result=await emitWithReply("room-seat-invite",{seat:seatNumber,userId:member.id});toast(result.ok?"Invitation sent to "+member.name:(result.message||"Invite nahi bheja."));closeSeatControlMenu();});picker.appendChild(button);});
    panel.appendChild(picker);
  },!!seat||currentSeatLocks[index]===true);
  if(seat&&occupant)addAction(occupant.micOn===false||occupant.moderationMuted?"Unmute":"Mute",async()=>{const muted=occupant.micOn!==false&&!occupant.moderationMuted;const result=await emitWithReply("room-seat-mic",{seat:seatNumber,muted});toast(result.ok?(muted?"Seat microphone muted.":"Mic restriction removed. User ko apna mic khud on karna hoga."):(result.message||"Mic control failed."));});
  addAction(currentSeatLocks[index]===true?"Unlock":"Lock",async()=>{const locked=currentSeatLocks[index]!==true;const result=await emitWithReply("room-seat-lock",{seat:seatNumber,locked});toast(result.ok?(locked?"Seat locked.":"Seat unlocked."):(result.message||"Seat lock update failed."));});
  addAction("Cancel",()=>{});
  overlay.addEventListener("click",event=>{if(event.target===overlay)closeSeatControlMenu();});overlay.appendChild(panel);document.body.appendChild(overlay);
}

async function handleSeatClick(index) {
  const seat = currentSeats[index];
  if(canManageSeatMenu(index)){openSeatControlMenu(index);return;}

  if (seat && seat.socketId !== socket.id) {
  const member = currentMembers.find(
    item => item.socketId === seat.socketId
  );

  if (member) {
    openMemberProfile(member);
  } else {
    toast("Member profile not available.");
  }

  return;
  }

  if (seat && seat.socketId === socket.id) {
    const result = await emitWithReply("leave-seat");

    if (result.ok) {
      toast("You left the seat.");
    } else {
      toast(result.error || "Unable to leave seat.");
    }

    return;
  }

  const result = await emitWithReply(
    "take-seat",
    index + 1
  );

  if (result.ok) {
    toast("Seat joined!");
  } else {
    toast(result.error || "Seat join failed.");
  }
}

/* ==========================================
   MEMBERS WITH PROFILE FRAMES
========================================== */

function showHukaOwnerEntry(member){
 const reward=member?.equippedOwnerEntry;
 const url=String(reward?.assetUrl||"");
 if(!(/^https:\/\//i.test(url)||url.startsWith("/")))return;
 const overlay=document.createElement("div");
 overlay.style.cssText="position:fixed;inset:0;z-index:99980;display:grid;place-items:center;background:radial-gradient(ellipse at center,#160d28bb,transparent 75%);pointer-events:none;animation:hukaOwnerEntryFade 3.2s ease forwards";
 const styleId="huka-owner-entry-style";
 if(!document.getElementById(styleId)){const style=document.createElement("style");style.id=styleId;style.textContent="@keyframes hukaOwnerEntryFade{0%,78%{opacity:1}100%{opacity:0}}";document.head.appendChild(style);}
 const card=document.createElement("div");card.style.cssText="width:min(76vw,360px);padding:12px;border-radius:22px;border:1px solid #f6d365;background:linear-gradient(135deg,#26113fdd,#703c86dd);box-shadow:0 0 28px #d9a44188;text-align:center;color:white;font-weight:900";
 const title=document.createElement("div");title.textContent="✨ "+String(member.name||"Huka User")+" · "+String(reward.name||"Royal Entry");title.style.cssText="margin-bottom:8px;font-size:16px";
 let media;
 const format=String(reward.assetFormat||"").toLowerCase();
 if(format==="svga"){
   media=document.createElement("div");
   media.style.cssText="width:100%;height:min(42vh,420px);overflow:hidden;border-radius:14px";
   card.append(title,media);overlay.appendChild(card);document.body.appendChild(overlay);
   const loadPlayer=()=>new Promise((resolve,reject)=>{
     if(window.SVGA){resolve();return;}
     const script=document.createElement("script");
     script.src="https://cdn.jsdelivr.net/npm/svgaplayerweb@2.3.2/build/svga.min.js";
     script.onload=()=>window.SVGA?resolve():reject(new Error("SVGA player unavailable"));
     script.onerror=()=>reject(new Error("SVGA player failed to load"));
     document.head.appendChild(script);
   });
   loadPlayer().then(()=>{
     const player=new SVGA.Player(media);
     const parser=new SVGA.Parser(media);
     parser.load(url,videoItem=>{player.setVideoItem(videoItem);player.startAnimation();},()=>{media.textContent="SVGA preview could not be loaded.";});
   }).catch(()=>{media.textContent="SVGA player could not be loaded.";});
 }else{
   if(/\.(mp4|webm|mov)(\?|$)/i.test(url)){media=document.createElement("video");media.src=url;media.autoplay=true;media.muted=true;media.playsInline=true;media.loop=false;}
   else{media=document.createElement("img");media.src=url;media.alt=String(reward.name||"Entry Effect");}
   media.style.cssText="display:block;width:100%;max-height:42vh;object-fit:contain;border-radius:14px";
   card.append(title,media);overlay.appendChild(card);document.body.appendChild(overlay);
 }
 window.setTimeout(()=>overlay.remove(),5000);
}
function renderMembers() {
  // Header count must update even if the Members panel is not mounted.
  const memberTotal = Array.isArray(currentMembers) ? currentMembers.length : 0;

  if ($("memberCount")) {
    $("memberCount").textContent = String(memberTotal);
  }
  if ($("headerMemberCount")) {
    $("headerMemberCount").textContent = String(memberTotal);
  }
  if ($("membersTotal")) {
    $("membersTotal").textContent = String(memberTotal);
  }

  const list = $("membersList");
  if (!list) {
    updateGiftReceivers();
    return;
  }

  list.innerHTML = "";

  currentMembers.forEach(member => {
    const row = document.createElement("div");

    row.className = "member-item";

    // Member DP frame
    const avatarFrame = document.createElement("div");

    avatarFrame.className = "member-avatar-frame";
    avatarFrame.dataset.userId = String(member.id);
     
    const frameData = member.frameData || {};

    avatarFrame.style.width = "42px";
    avatarFrame.style.height = "42px";
    avatarFrame.style.minWidth = "42px";
    avatarFrame.style.padding = "3px";
    avatarFrame.style.boxSizing = "border-box";
    avatarFrame.style.borderRadius = "50%";

    avatarFrame.style.background =
      frameData.gradient ||
      "linear-gradient(135deg,#9333ea,#ec4899)";
    if(frameData.imageUrl){
      avatarFrame.style.position="relative";
      const format=String(frameData.assetFormat||"").toLowerCase();
      if(format==="svga"){
        const stage=document.createElement("div");
        stage.style.cssText="position:absolute;inset:-4px;width:calc(100% + 8px);height:calc(100% + 8px);pointer-events:none;z-index:4;overflow:hidden";
        avatarFrame.appendChild(stage);
        const loadPlayer=()=>new Promise((resolve,reject)=>{
          if(window.SVGA)return resolve();
          const script=document.createElement("script");
          script.src="https://cdn.jsdelivr.net/npm/svgaplayerweb@2.3.2/build/svga.min.js";
          script.onload=()=>window.SVGA?resolve():reject(new Error("SVGA unavailable"));
          script.onerror=()=>reject(new Error("SVGA load failed"));
          document.head.appendChild(script);
        });
        loadPlayer().then(()=>{
          if(!stage.isConnected)return;
          const player=new window.SVGA.Player(stage);
          const parser=new window.SVGA.Parser(stage);
          parser.load(frameData.imageUrl,item=>{player.setVideoItem(item);player.startAnimation();},()=>stage.remove());
        }).catch(()=>stage.remove());
      }else{
        const customFrame=document.createElement("img");
        customFrame.src=frameData.imageUrl;
        customFrame.alt=frameData.name||"Owner Frame";
        customFrame.style.cssText="position:absolute;inset:-4px;width:calc(100% + 8px);height:calc(100% + 8px);object-fit:contain;pointer-events:none;z-index:4";
        customFrame.onerror=()=>customFrame.remove();
        avatarFrame.appendChild(customFrame);
      }
    }
    const memberLevelForFrame = Math.max(1, Math.min(100, Number(member.level) || 1));
    if (memberLevelForFrame >= 100) {
      avatarFrame.style.background="linear-gradient(135deg,#fff0a6,#d49a24,#fff7c9,#7b4ac1)";
      avatarFrame.style.boxShadow="0 0 0 2px #f9df82,0 0 15px #f4c84f";
    } else if (memberLevelForFrame >= 75) {
      avatarFrame.style.background="linear-gradient(135deg,#6d28d9,#c084fc,#f0abfc)";
      avatarFrame.style.boxShadow="0 0 0 2px #e9d5ff,0 0 13px #a855f7";
    } else if (memberLevelForFrame >= 50) {
      avatarFrame.style.background="linear-gradient(135deg,#e8f7ff,#60a5fa,#a78bfa)";
      avatarFrame.style.boxShadow="0 0 0 2px #bfdbfe,0 0 12px #60a5fa";
    } else if (memberLevelForFrame >= 25) {
      avatarFrame.style.background="linear-gradient(135deg,#fff2a6,#d49a00,#fff2a6)";
      avatarFrame.style.boxShadow="0 0 0 2px #fde68a,0 0 10px #d49a00";
    } else if (memberLevelForFrame >= 10) {
      avatarFrame.style.background="linear-gradient(135deg,#e5e7eb,#94a3b8,#f8fafc)";
      avatarFrame.style.boxShadow="0 0 0 2px #e2e8f0,0 0 9px #94a3b8";
    }

    const avatarInner = document.createElement("div");

    avatarInner.style.width = "100%";
    avatarInner.style.height = "100%";
    avatarInner.style.borderRadius = "50%";
    avatarInner.style.overflow = "hidden";
    avatarInner.style.background = "#241638";
    avatarInner.style.display = "grid";
    avatarInner.style.placeItems = "center";

    if (member.avatar) {
      const img = document.createElement("img");

      img.src = member.avatar;
      img.alt = "Profile";
      img.style.width = "100%";
      img.style.height = "100%";
      img.style.objectFit = "cover";

      img.onerror = () => {
        img.remove();
        avatarInner.textContent = "👤";
      };

      avatarInner.appendChild(img);
    } else {
      avatarInner.textContent = "👤";
    }

      avatarFrame.appendChild(avatarInner);

    // SVIP PROFILE FRAME
    const svipLevel = Number(member.svipLevel || 0);
    const svipUntil = Number(member.svipUntil || 0);

    if (
      svipLevel >= 1 &&
      svipLevel <= 11 &&
      svipUntil > Date.now()
    ) {
      const svipFrame = document.createElement("img");

      svipFrame.src =
        `/assets/svip_${String(svipLevel).padStart(2, "0")}.png`;

      svipFrame.alt = `SVIP ${svipLevel} Frame`;
      svipFrame.className = "member-svip-frame";

      svipFrame.onerror = () => {
        svipFrame.remove();
      };

      avatarFrame.appendChild(svipFrame);
    }

const activeSVIP =
  svipLevel >= 1 &&
  svipLevel <= 11 &&
  svipUntil > Date.now();

const name = document.createElement("span");

name.className = "member-name";

if (activeSVIP) {
  name.classList.add(`svip-name-${svipLevel}`);
}

name.textContent = member.name || "Huka User";
const memberLevel = Math.max(1, Math.min(100, Number(member.level) || 1));
const nameplateTier = memberLevel >= 100 ? "legendary" : memberLevel >= 75 ? "royal" : memberLevel >= 50 ? "diamond" : memberLevel >= 25 ? "gold" : memberLevel >= 10 ? "silver" : "";
if (nameplateTier) {
  const nameplateStyles = {
    silver: "linear-gradient(100deg,#e5e7eb,#94a3b8,#f8fafc)",
    gold: "linear-gradient(100deg,#fff2a6,#d49a00,#fff2a6)",
    diamond: "linear-gradient(100deg,#dbeafe,#60a5fa,#c4b5fd)",
    royal: "linear-gradient(100deg,#6d28d9,#c084fc,#e879f9)",
    legendary: "linear-gradient(100deg,#fff1a6,#d49a24,#fff4c4,#8b5cf6)"
  };
  name.style.cssText += ";display:inline-block;padding:3px 9px;border-radius:9px;border:1px solid #ffffff99;background:" + nameplateStyles[nameplateTier] + ";color:#24142e;font-weight:900;box-shadow:0 2px 9px #7c3aed55";
  name.dataset.levelNameplate = nameplateTier;
}
const staffTag = createHukaStaffTag(member.isCoinSeller ? "coin_seller" : (member.staffRole || (member.isOwner ? "owner" : "")));
if (staffTag) name.appendChild(staffTag);

// PREMIUM USER ID
const userIdText = document.createElement("span");

userIdText.className = "member-id";
userIdText.textContent = `ID: ${member.displayId || (String(member.id) === "100001" ? "100" : member.id)}`;

if (activeSVIP) {
  userIdText.classList.add(`svip-id-${svipLevel}`);
}

// SVIP BADGE
row.appendChild(avatarFrame);
row.appendChild(name);
row.appendChild(userIdText);
const vehicleName = getLevelVehicleName(member.equippedLevelVehicle);
if (vehicleName) {
  const vehicleTag = document.createElement("span");
  vehicleTag.className = "member-level-vehicle";
  vehicleTag.textContent = getLevelVehicleIcon(member.equippedLevelVehicle) + " " + vehicleName;
  vehicleTag.title = "Equipped level reward vehicle";
  vehicleTag.style.cssText = "display:inline-flex;align-items:center;align-self:flex-start;margin:3px 0 0 8px;padding:3px 8px;border-radius:12px;background:linear-gradient(135deg,#f6d36c,#a95a20);color:#24142e;font-size:11px;font-weight:800";
  row.appendChild(vehicleTag);
}

if (activeSVIP) {
  const badge = document.createElement("span");

  badge.className = "room-svip-badge";
  badge.textContent = ` 👑 SVIP ${svipLevel}`;

  row.appendChild(badge);
}

// MIC STATUS
const status = document.createElement("span");

status.textContent =
  member.micOn === false ? "🔇" : "🎙️";

row.appendChild(status);
     
// BOUNTY HUNTER: WELCOME BUTTON
const welcomeBtn = document.createElement("button");

welcomeBtn.textContent = "👋 Welcome";
welcomeBtn.className = "welcome-member-btn";

welcomeBtn.addEventListener("click", async (event) => {
  event.stopPropagation();

  const result = await emitWithReply("welcome-member", {
    targetId: String(member.id)
  });

  toast(
    result.ok
      ? "Member welcomed! 👋"
      : result.message || "Unable to welcome member."
  );
});

row.appendChild(welcomeBtn);
     
// MEMBER PROFILE OPEN ON TAP
row.style.cursor = "pointer";

row.addEventListener("click", () => {
  openMemberProfile(member);
});
     
    list.appendChild(row);
  });

  updateGiftReceivers();
}

function renderRoomMemberDirectory() {
  const list = $("roomMembersDirectory");
  if (!list) return;
  const canManage = String(currentRoom?.ownerId) === String(userId) ||
    currentMembers.some(member => String(member.id) === String(userId) && (member.isAdmin || member.isOwner));
  const tabs = {
    all: currentMembers,
    admins: roomAdminsDirectory,
    joined: [...roomJoinedHistory].reverse(),
    kicked: [...roomKickedUsers].reverse()
  };
  list.innerHTML = "";
  const entries = tabs[activeRoomMemberTab] || [];
  if (!entries.length) {
    list.innerHTML = '<div class="room-member-empty">No users in this list yet.</div>';
    return;
  }
  entries.forEach(entry => {
    const row = document.createElement("div");
    row.className = "room-directory-row";
    const avatar = document.createElement("img");
    avatar.className = "room-directory-avatar";
    avatar.src = entry.avatar || "/assets/default-avatar.png";
    avatar.alt = "";
    avatar.onerror = () => { avatar.src = "/assets/default-avatar.png"; };
    const details = document.createElement("div");
    details.className = "room-directory-details";
    const name = document.createElement("b");
    name.textContent = entry.name || "User";
    const meta = document.createElement("small");
    if (activeRoomMemberTab === "admins") meta.textContent = entry.isOwner ? "Room Owner" : "Room Admin";
    else if (activeRoomMemberTab === "joined") meta.textContent = "Joined " + new Date(entry.joinedAt || Date.now()).toLocaleString();
    else if (activeRoomMemberTab === "kicked") meta.textContent = "Kicked by " + (entry.kickedByName || "Admin");
    else meta.textContent = entry.isOwner ? "Room Owner" : entry.isAdmin ? "Room Admin" : "Member";
    details.append(name, meta);
    row.append(avatar, details);
    if (activeRoomMemberTab === "kicked" && canManage) {
      const unkick = document.createElement("button");
      unkick.type = "button";
      unkick.className = "room-unkick-button";
      unkick.textContent = "Unkick";
      unkick.addEventListener("click", async event => {
        event.stopPropagation();
        const result = await emitWithReply("unkick-member", { userId: String(entry.userId) });
        toast(result.message || (result.ok ? "Kick removed." : "Unable to remove kick."));
      });
      row.appendChild(unkick);
    }
    list.appendChild(row);
  });
}
function openRoomMembers(tab = "all") {
  activeRoomMemberTab = tab;
  $("roomMembersModal")?.classList.remove("hidden");
  document.querySelectorAll("[data-room-member-tab]").forEach(button => {
    button.classList.toggle("active", button.dataset.roomMemberTab === tab);
  });
  renderRoomMemberDirectory();
}
document.querySelectorAll("[data-room-member-tab]").forEach(button => {
  button.addEventListener("click", () => openRoomMembers(button.dataset.roomMemberTab));
});
$("roomMembersClose")?.addEventListener("click", () => $("roomMembersModal")?.classList.add("hidden"));

function updateGiftReceivers() {
  const bar = $("giftRecipientUsers");
  const allButton = $("giftAllButton");
  if (!bar || !allButton) return;

  bar.replaceChildren();

  // Gifts can be sent to any member currently in this room, seated or not.
  const roomMembers = (Array.isArray(currentMembers) ? currentMembers : [])
    .filter(member => member && (member.id || member.userId));

  const setReceiver = (receiverId, button) => {
    selectedGiftReceiver = receiverId;
    document.querySelectorAll("#giftRecipientBar .gift-recipient").forEach(item =>
      item.classList.toggle("active", item === button)
    );
  };

  allButton.onclick = () => setReceiver("Everyone", allButton);
  allButton.classList.add("gift-recipient");
  allButton.classList.toggle("active", selectedGiftReceiver === "Everyone");

  roomMembers.forEach(member => {
    const memberId = String(member.id || member.userId);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "gift-recipient gift-recipient-user";
    button.title = member.name || "Member";
    button.setAttribute("aria-label", member.name || "Member");
    button.dataset.receiver = memberId;

    const avatarUrl = member.avatar || member.dp || member.profile?.avatar || "";
    if (avatarUrl) {
      const avatar = document.createElement("img");
      avatar.src = avatarUrl;
      avatar.alt = "";
      avatar.onerror = () => {
        avatar.remove();
        button.textContent = "👤";
      };
      button.appendChild(avatar);
    } else {
      button.textContent = "👤";
    }

    button.classList.toggle("active", String(selectedGiftReceiver) === memberId);
    button.onclick = () => setReceiver(memberId, button);
    bar.appendChild(button);
  });

  if (
    selectedGiftReceiver !== "Everyone" &&
    !roomMembers.some(member => String(member.id || member.userId) === String(selectedGiftReceiver))
  ) {
    selectedGiftReceiver = "Everyone";
    allButton.classList.add("active");
  }
}

/* ==========================================
   CHAT HISTORY
========================================== */

function renderChatHistory(messages) {
  const box = $("chatMessages");

  if (!box) return;

  box.innerHTML = "";

  messages.forEach(message => {
    appendChatMessage(message);
  });
}

function appendChatMessage(message) {
  const box = $("chatMessages");

  if (!box) return;

  const row = document.createElement("div");

  const member = currentMembers.find(
    item => String(item.id) === String(message.userId)
  );

  const svipLevel = Number(member?.svipLevel || 0);
  const svipUntil = Number(member?.svipUntil || 0);

  const activeSVIP =
    svipLevel >= 1 &&
    svipLevel <= 11 &&
    svipUntil > Date.now();

  row.className = activeSVIP
    ? `chat-message svip-chat svip-chat-${svipLevel}`
    : "chat-message";
  const memberLevel=Math.max(1,Math.min(100,Number(member?.level)||1));
  const royalBubbleLevel=memberLevel>=100?100:memberLevel>=75?80:memberLevel>=50?50:memberLevel>=25?25:memberLevel>=10?15:0;
  const bubbleLevel=Number(member?.equippedLevelChatBubble)||royalBubbleLevel;
  const bubbleColors=getHukaLevelStyle(bubbleLevel,"bubble");
  if(bubbleColors){row.classList.add("huka-level-bubble");row.style.setProperty("--bubble-a",bubbleColors[0]);row.style.setProperty("--bubble-b",bubbleColors[1]);}


  const name = document.createElement("span");

  name.className = "message-name";
  name.textContent = message.name || "Huka User";
  const chatMember = currentMembers.find(item => String(item.id) === String(message.userId));
  const chatStaffTag = createHukaStaffTag(chatMember?.staffRole || "");
  ensureHukaChatLevelStyles();
  const plateLevel=Number(chatMember?.equippedLevelNameplate)||0;
  const plateColors=getHukaLevelStyle(plateLevel,"nameplate");
  if(plateColors){
    const plate=document.createElement("span");plate.className="huka-level-chat-nameplate";
    plate.style.setProperty("--plate-a",plateColors[0]);plate.style.setProperty("--plate-b",plateColors[1]);
    plate.textContent=plateLevel===100?"👑 Huka Legend":"Lv."+plateLevel;
    name.appendChild(plate);
  }
  if(chatMember?.level100Legend){
    const legend=document.createElement("span");legend.className="huka-level-legend-tag";legend.textContent="LEGEND 100";name.appendChild(legend);
  }

  if (chatStaffTag) name.appendChild(chatStaffTag);

  if (activeSVIP) {
    const badge = document.createElement("span");
    badge.className = "chat-svip-badge";
    badge.textContent = ` SVIP ${svipLevel}`;
    name.appendChild(badge);
  }

  const text = document.createElement("span");

  text.className = "message-text";
  text.textContent = message.text || "";

  const time = document.createElement("small");

  time.textContent = getTime(message.time);

  row.appendChild(name);
  row.appendChild(text);
  row.appendChild(time);

  box.appendChild(row);

  box.scrollTop = box.scrollHeight;
}

function appendSystemMessage(message) {
  const box = $("chatMessages");

  if (!box) return;

  const row = document.createElement("div");

  row.className = "system-message";
  row.textContent = message;

  box.appendChild(row);
  box.scrollTop = box.scrollHeight;
}

function appendGiftMessage(event) {
  const box = $("chatMessages");

  if (!box) return;

  const member = currentMembers.find(
    item => String(item.id) === String(event.fromId)
  );

  const level = Number(member?.svipLevel || 0);
  const expiry = Number(member?.svipUntil || 0);

  const activeSVIP =
    level >= 1 &&
    level <= 11 &&
    expiry > Date.now();

  const row = document.createElement("div");

  row.className = activeSVIP
    ? `chat-message gift-message svip-chat svip-chat-${level}`
    : "chat-message gift-message";

  const title = document.createElement("div");

  title.className = "message-name";

  title.textContent = `🎁 ${event.from || "User"}`;
  const giftMember = currentMembers.find(item => String(item.id) === String(event.fromId));
  const giftStaffTag = createHukaStaffTag(giftMember?.staffRole || "", true);
  if (giftStaffTag) title.appendChild(giftStaffTag);

  if (activeSVIP) {
    const badge = document.createElement("span");

    badge.className = "chat-svip-badge";
    badge.textContent = ` 👑 SVIP ${level}`;

    title.appendChild(badge);
  }

  const details = document.createElement("div");

  details.className = "message-text";

  details.textContent =
    `${event.gift} sent to ${event.to} • ${event.cost} Coins`;

  row.appendChild(title);
  row.appendChild(details);

  box.appendChild(row);

  box.scrollTop = box.scrollHeight;
}

/* ==========================================
   SEND CHAT
========================================== */

$("chatForm").addEventListener("submit", event => {
  event.preventDefault();

  const input = $("chatInput");
  const text = input.value.trim();

  if (!text) return;

  socket.emit("room-message", {
    text: text
  });

  input.value = "";
});

/* ==========================================
   CHAT TABS
========================================== */

document.querySelectorAll(".chat-tab").forEach(button => {
  button.addEventListener("click", () => {

    document.querySelectorAll(".chat-tab")
      .forEach(item => item.classList.remove("active"));

    button.classList.add("active");

    selectedTab = button.dataset.tab;

    document.querySelectorAll(
      ".chat-message, .system-message"
    ).forEach(message => {

      if (selectedTab === "all") {
        message.style.display = "";
      } else if (selectedTab === "chat") {
        message.style.display =
          message.classList.contains("gift-message")
            ? "none"
            : "";
      } else {
        message.style.display =
          message.classList.contains("gift-message")
            ? ""
            : "none";
      }
    });
  });
});

/* ==========================================
   EMOJI PANEL
========================================== */

$("emojiButton").addEventListener("click", () => {
  $("emojiPanel").classList.toggle("hidden");
  $("morePanel").classList.add("hidden");
});

$("emojiPanel").addEventListener("click", event => {
  const button = event.target.closest("[data-emoji]");

  if (!button) return;

  socket.emit("send-emoji", {
    emoji: button.dataset.emoji
  });

  $("emojiPanel").classList.add("hidden");
});

function showEmojiEvent(data) {
  if (!data || !data.userId || !data.emoji) return;

  const avatars = document.querySelectorAll(
    ".seat-avatar[data-user-id]"
  );

  const avatar = [...avatars].find(el =>
    el.dataset.userId === String(data.userId)
  );

  if (!avatar) return;

  const reaction = document.createElement("span");
  reaction.className = "live-reaction-emoji";
  reaction.textContent = data.emoji;

  avatar.appendChild(reaction);

  setTimeout(() => {
    reaction.remove();
  }, 2000);
}

/* ==========================================
   HUKA GIFT SYSTEM
   500 GIFTS + 17 CATEGORIES
========================================== */

function loadGifts() {
  socket.emit("get-gifts", {}, response => {

    if (!response || !response.ok) {
      toast("Gifts load nahi hue.");
      return;
    }

    giftPrices = Array.isArray(response.gifts)
      ? response.gifts
      : [];

    giftCategories = Array.isArray(response.categories)
      ? response.categories
      : [];

    selectedGift = "";

    renderGiftCategories();
    renderGiftList();
  });
}

/* ---------- CATEGORY TABS ---------- */

function renderGiftCategories() {

  const box = $("giftCategoryTabs");

  if (!box) return;

  box.innerHTML = "";

  const categories = ["All", ...giftCategories];

  categories.forEach(category => {

    const button = document.createElement("button");

    button.className =
      selectedGiftCategory === category
        ? "gift-category-tab active"
        : "gift-category-tab";

    button.textContent =
      category === "All" ? "🎁 All" : category;

    button.addEventListener("click", () => {

      selectedGiftCategory = category;

      renderGiftCategories();
      renderGiftList();
    });

    box.appendChild(button);
  });
}


/* ---------- GIFT SPRITE SHEET ---------- */
// Positions are matched by the printed gift names on the uploaded 103-icon sheet.
const GIFT_SPRITE_POSITIONS = (() => {
  const names = [
  "Lucky Coins",
  "Party Drum",
  "Rose",
  "Party Guitar",
  "Finger Heart",
  "Glow Stick",
  "Kiss",
  "Coffee",
  "Cologne",
  "New Moon",
  "Lipstick",
  "Tomato",
  "Slippers",
  "Throwing Eggs",
  "Money Magic",
  "Iced Lemon Drink",
  "Bestie Moment",
  "Love Heart",
  "Rose Chocolate",
  "Rose Girl",
  "Money Rose",
  "Love Spaceship",
  "Ferris Wheel",
  "Angel",
  "Coke Cheers",
  "Love Guardian",
  "Swan Lake",
  "Friend Glory",
  "Party Guitarist",
  "Jewel",
  "Money Gun",
  "Love",
  "Chocolate",
  "Crystal Shoe",
  "Love Bear",
  "Piano Prince",
  "Love Balloon",
  "Golden Flower",
  "Ring",
  "Rolex",
  "Teddy Love",
  "Royal Throne",
  "Palki",
  "Lungi",
  "Sari",
  "Golden Boat",
  "Golden Cruise",
  "Heart of the Ocean",
  "Masked Ball",
  "Birthday Gift",
  "Birthday Cake",
  "Friends Party",
  "Makeup Box",
  "Party Band",
  "Heart",
  "Romantic Night",
  "Confession",
  "Golden Romance",
  "Rolls-Royce",
  "Money Printer",
  "Wedding Dress",
  "Happy Birthday",
  "Forever Friends",
  "Great India",
  "Cricket",
  "Indian Fighter",
  "Supreme King",
  "Rolex Watch",
  "Palace Of Love",
  "Helicopter",
  "Loon's Treasure",
  "Golden Lion",
  "India Love",
  "Love India",
  "Huka Love",
  "Moon Bear",
  "Moon Couple",
  "Love Cake",
  "Star Couple",
  "Coins Brother",
  "Desert Couple",
  "Love Dance",
  "Golden Palace",
  "Paris Night",
  "Undersea Dragon",
  "Golden Boss",
  "Tycoon's Arrival",
  "Golden Love",
  "Blossom Voyage",
  "Light Of Love",
  "Royal Rolls-Royce",
  "Love Plane",
  "Luxury Entrance",
  "Lion Throne",
  "Luxury Garage",
  "Mighty Lion",
  "Luxury Plane",
  "Plane Confession",
  "Diamond Luxury Car",
  "My Only Love",
  "Friends Car Team",
  "Rose Crown",
  "Undersea Dragon"
];
  const positions = {};
  names.forEach((name, index) => {
    const panel = Math.floor(index / 35);
    const slot = index % 35;
    const row = Math.floor(slot / 5);
    const col = slot % 5;
    if (!positions[name]) {
      positions[name] = {
        x: 25 + panel * 395 + col * 71,
        y: 25 + row * 69
      };
    }
  });
  // The sheet has a single Ring artwork; use it for Couple Rings too.
  positions["Couple Rings"] = positions["Ring"];
  return positions;
})();

/* ---------- GIFT LIST ---------- */

function renderGiftList() {

  const box = $("giftList");

  if (!box) return;

  box.innerHTML = "";

  const filteredGifts =
    selectedGiftCategory === "All"
      ? giftPrices
      : giftPrices.filter(gift =>
          gift.category === selectedGiftCategory
        );

  const count = $("giftCategoryCount");

  if (count) {
    count.textContent = filteredGifts.length + " Gifts";
  }

  filteredGifts.forEach(gift => {

    const button = document.createElement("button");

    button.className = "gift-item";

    button.dataset.gift = gift.id;

    if (selectedGift === gift.id) {
      button.classList.add("selected");
    }

    const icon = document.createElement("div");
    icon.className = "gift-item-icon";
    const spritePosition = GIFT_SPRITE_POSITIONS[gift.name];
    if (spritePosition) {
      icon.classList.add("gift-sprite");
      icon.style.backgroundImage =
        'url("/assets/gifts/Analysis%20output%201.png")';
      icon.style.backgroundPosition =
        `-${spritePosition.x}px -${spritePosition.y}px`;
    } else {
      icon.textContent = gift.icon || "🎁";
    }

    const name = document.createElement("div");
    name.className = "gift-item-name";
    name.textContent = gift.name;

    const price = document.createElement("div");
    price.className = "gift-item-price";
    price.textContent = Number(gift.price) + " Coins";

    button.append(icon, name, price);

    button.addEventListener("click", () => {

      selectedGift = gift.id;

      box.querySelectorAll("button").forEach(item => {
        item.classList.remove("selected");
      });

      button.classList.add("selected");
    });

    box.appendChild(button);
  });
}

/* ---------- OPEN GIFT PANEL ---------- */

/* ROOM OVERLAY BUTTONS */
function openBountyHunter() {
  const page = $("bountyHunterPage");
  if (!page) return toast("Bounty Hunter page nahi mila.");
  page.classList.remove("hidden");
  page.scrollTop = 0;
  loadBountyHunter().catch(error => {
    console.error("Bounty Hunter load:", error);
    toast("Tasks load nahi ho paaye. Dobara try karo.");
  });
}
function closeBountyHunter() {
  $("bountyHunterPage")?.classList.add("hidden");
}
function openGiftPanel() {
  selectedGift = "";
  selectedGiftReceiver = "Everyone";
  selectedGiftCategory = "All";
  if ($("giftCoins")) $("giftCoins").textContent = currentCoins;
  updateGiftReceivers();
  closeMemberProfile();
  showModal("giftModal");
  if (!giftPrices.length) loadGifts();
  else {
    renderGiftCategories();
    renderGiftList();
  }
}
function openRocketEvent() {
  const popup = $("rocketEventPopup");
  if (!popup) return toast("Rocket Event popup nahi mila.");
  popup.classList.remove("hidden");
  popup.scrollTop = 0;
  renderRocketRewards();
}
function closeRocketEvent() {
  $("rocketEventPopup")?.classList.add("hidden");
}

// ROCKET LEVEL + REWARD SELECTION
// Har rocket level ka reward alag hai; Top 1/2/3 ke coins bhi alag hain.
const rocketLevelProgress = { 1: 0, 2: 20, 3: 40, 4: 60, 5: 80 };
const rocketRewardData = {
  1: { coins: [62500, 42500, 30500], exp: 20000, frame: "Blue Galaxy Frame", entry: "Diamond Entry" },
  2: { coins: [150000, 120000, 80000], exp: 50000, frame: "Emerald Green Frame", entry: "Butterfly Entry" },
  3: { coins: [230000, 160000, 100000], exp: 90000, frame: "Golden Star Frame", entry: "Golden Entry" },
  4: { coins: [350000, 220000, 130000], exp: 150000, frame: "Red Fire Frame", entry: "Fire Entry" },
  5: { coins: [500000, 380000, 240000], exp: 250000, frame: "Royal Purple Frame", entry: "Royal Entry" }
};

let selectedRocketLevel = 1;
let selectedRocketRewardTab = "top1";

function renderRocketRewards() {
  const level = Math.min(5, Math.max(1, Number(selectedRocketLevel) || 1));
  const data = rocketRewardData[level];
  const content = $("rocketRewardContent");
  if (!content || !data) return;

  content.replaceChildren();

  const compactRewardNumber = value => {
    const number = Number(value) || 0;
    if (number >= 1000000) return (number / 1000000).toString().replace(/\\.0$/, "") + "M";
    if (number >= 1000) return (number / 1000).toString().replace(/\\.0$/, "") + "K";
    return String(number);
  };

  let rewards = [];

  if (selectedRocketRewardTab === "user") {
    content.classList.add("rocket-user-reward-view");
    rewards = [
      { icon: "⭐", title: "Participation", value: "100 – 10K Coins" }
    ];
  } else {
    content.classList.remove("rocket-user-reward-view");
    const rankIndex = { top1: 0, top2: 1, top3: 2 }[selectedRocketRewardTab];
    if (rankIndex === undefined) return;

    // Screenshot order: Coins, Entry, Frame, EXP.
    rewards.push({
      icon: "🪙",
      title: "Coins",
      value: compactRewardNumber(data.coins[rankIndex])
    });

    if (rankIndex === 0) {
      rewards.push({
        icon: "✨",
        title: "Entry",
        value: data.entry + " · x1 day"
      });
    }

    if (rankIndex <= 1) {
      rewards.push({
        icon: "💠",
        title: "Frame",
        value: data.frame + " · x1 day"
      });
    }

    rewards.push({
      icon: "⭐",
      title: "EXP",
      value: compactRewardNumber(data.exp)
    });
  }

  content.style.gridTemplateColumns = `repeat(${rewards.length}, minmax(0, 1fr))`;

  rewards.forEach(reward => {
    const card = document.createElement("div");
    card.className = "rocket-reward-item";

    const icon = document.createElement("div");
    icon.className = "rocket-reward-item-icon";
    icon.textContent = reward.icon;

    const title = document.createElement("strong");
    title.textContent = reward.title;

    const value = document.createElement("span");
    value.textContent = reward.value;

    card.append(icon, title, value);
    content.appendChild(card);
  });
}

function selectRocketLevel(level) {
  selectedRocketLevel = Math.min(5, Math.max(1, Number(level) || 1));

  document.querySelectorAll("[data-rocket-level]").forEach(button => {
    button.classList.toggle(
      "active",
      Number(button.dataset.rocketLevel) === selectedRocketLevel
    );
  });

  const progress = rocketLevelProgress[selectedRocketLevel];
  if ($("rocketSelectedLevel")) {
    $("rocketSelectedLevel").textContent = "Lv." + selectedRocketLevel;
  }
  if ($("rocketProgressFill")) {
    $("rocketProgressFill").style.height = progress + "%";
  }
  if ($("rocketProgressText")) {
    $("rocketProgressText").textContent = progress + "%";
  }

  renderRocketRewards();
}

function selectRocketRewardTab(tab) {
  if (!["top1", "top2", "top3", "user"].includes(tab)) return;

  selectedRocketRewardTab = tab;
  document.querySelectorAll("[data-rocket-reward-tab]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.rocketRewardTab === selectedRocketRewardTab
    );
  });

  renderRocketRewards();
}

// Click handlers: selecting a level or rank always redraws the reward panel.
document.querySelectorAll("[data-rocket-level]").forEach(button => {
  button.addEventListener("click", () => {
    selectRocketLevel(button.dataset.rocketLevel);
  });
});

document.querySelectorAll("[data-rocket-reward-tab]").forEach(button => {
  button.addEventListener("click", () => {
    selectRocketRewardTab(button.dataset.rocketRewardTab);
  });
});

// Initial selection
selectRocketLevel(1);
selectRocketRewardTab("top1");

// ROCKET EVENT COUNTDOWN
let rocketEndTime = Date.now() + (24 * 60 * 60 * 1000);

setInterval(() => {
  const remaining = Math.max(0, rocketEndTime - Date.now());

  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);

  $("rocketCountdown").textContent =
    String(hours).padStart(2, "0") + ":" +
    String(minutes).padStart(2, "0") + ":" +
    String(seconds).padStart(2, "0");
}, 1000);

// ROCKET RECORD AND HELP
$("rocketRecordButton").addEventListener("click", () => {
  $("rocketRecordPopup").classList.remove("hidden");
});

$("rocketRulesButton").addEventListener("click", () => {
  $("rocketHelpPopup").classList.remove("hidden");
});

/* ---------- SEND GIFT ---------- */

$("sendGiftButton").addEventListener("click", async () => {

  if (!selectedGift) {
    toast("Pehle gift select karo.");
    return;
  }

  const receiver = selectedGiftReceiver || "Everyone";

  const quantity = Number(
    $("giftQuantity")?.value || 1
  );

  const result = await emitWithReply("send-gift", {

    gift: selectedGift,
    giftId: selectedGift,

    to: receiver,
    receiverId: receiver,

    quantity: Math.max(1, Math.min(10, quantity))

  });

  if (!result || !result.ok) {

    toast(
      result?.message ||
      result?.error ||
      "Gift send nahi hua."
    );

    return;
  }

  currentCoins = Number(result.coins || 0);

  updateCoins();

  if ($("giftCoins")) {
    $("giftCoins").textContent = currentCoins;
  }

  toast("Gift sent successfully!");

  hideModal("giftModal");
});

/* ---------- GIFT RANKING ---------- */

function updateGiftRanking(ranking) {

  const box = $("giftRanking");

  if (!box) return;

  box.innerHTML = "";

  (ranking || []).forEach((item, index) => {

    const row = document.createElement("div");

    row.className = "ranking-item";

    row.textContent =
      `${index + 1}. ${item.name} — ${item.coins} Coins`;

    box.appendChild(row);
  });
}

/* ---------- GIFT NOTIFICATION ---------- */

function showGiftNotification(event) {

  const box = $("giftNotification");

  if (!box || !event) return;

  const member = currentMembers.find(
    item => String(item.id) === String(event.fromId)
  );

  const level = Number(member?.svipLevel || 0);
  const expiry = Number(member?.svipUntil || 0);

  const activeSVIP =
    level >= 1 &&
    level <= 11 &&
    expiry > Date.now();

  $("giftNotificationText").textContent =
    `🎁 ${event.from || event.senderName || "User"} sent ` +
    `${event.gift || event.giftName || "Gift"} to ` +
    `${event.to || event.receiverName || "Everyone"} × ${event.quantity || 1}`;

  box.classList.remove("hidden");

  clearTimeout(notificationTimer);

  notificationTimer = setTimeout(() => {
    box.classList.add("hidden");
  }, 5000);

  appendGiftMessage(event);

  if (activeSVIP) {
    showSVIPGiftEffect(event, level);
  }
}

/* ==================================
   HUKA LIVE GIFT ANIMATION
================================== */

let liveGiftTimer = null;
const liveGiftQueue = [];
let liveGiftPlaying = false;

// Load the 103-gift video manifest once. The video files themselves live in
// public/assets/gifts/videos/ and are uploaded separately from this JSON.
const giftVideoCatalogReady = fetch("/gifts.json", { cache: "no-cache" })
  .then(response => {
    if (!response.ok) throw new Error("gifts.json HTTP " + response.status);
    return response.json();
  })
  .then(gifts => new Map(
    (Array.isArray(gifts) ? gifts : []).map(gift => [
      String(gift.name || "").trim().toLowerCase(),
      gift
    ])
  ))
  .catch(error => {
    console.error("Huka gift video manifest could not load:", error);
    return new Map();
  });

function hideLiveGiftVideo() {
  const container = $("liveGiftAnimation");
  const video = $("liveGiftVideo");
  if (liveGiftTimer) {
    clearTimeout(liveGiftTimer);
    liveGiftTimer = null;
  }
  if (video) {
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.onended = null;
    video.onerror = null;
  }
  if (container) container.classList.add("hidden");
}

function showLiveGiftAnimation(event) {
  if (!event || !$("liveGiftAnimation")) return;
  if (liveGiftQueue.length >= 20) liveGiftQueue.shift();
  liveGiftQueue.push({ ...event });
  if (!liveGiftPlaying) playNextLiveGiftAnimation();
}

async function playNextLiveGiftAnimation() {
  const container = $("liveGiftAnimation");
  const video = $("liveGiftVideo");
  const event = liveGiftQueue.shift();

  if (!container || !video || !event) {
    liveGiftPlaying = false;
    return;
  }

  liveGiftPlaying = true;
  const giftName = String(event.giftName || event.gift || "").trim();
  const finish = () => {
    if (!liveGiftPlaying) return;
    container.onclick = null;
    hideLiveGiftVideo();
    container.classList.remove("huka-video-mode");
    liveGiftPlaying = false;
    if (liveGiftQueue.length) setTimeout(playNextLiveGiftAnimation, 180);
  };

  // Resolve the exact video path by the server's gift name. Server gift IDs
  // (huka_gift_001...103) remain unchanged and continue to handle coin sending.
  const catalog = await giftVideoCatalogReady;
  const config = catalog.get(giftName.toLowerCase());
  const slug = giftName.normalize("NFKD").toLowerCase()
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const videoPath = config?.video || ("/assets/gifts/videos/" + slug + ".mp4");

  window.HukaGift3D?.stop();
  hideLiveGiftVideo();
  container.classList.add("huka-video-mode");
  container.classList.remove("hidden");
  video.muted = false;
  video.volume = 1;
  video.playsInline = true;
  // If mobile blocks autoplay audio, a tap on the gift screen enables sound.
  container.onclick = () => {
    video.muted = false;
    video.play().catch(error => console.warn("Gift audio needs a user tap:", error));
  };
  video.onended = finish;
  video.onerror = () => {
    console.warn("Gift MP4 is missing or could not play:", videoPath);
    finish();
  };
  video.src = videoPath.startsWith("/") ? videoPath : "/" + videoPath.replace(/^\/+/, "");

  try {
    await video.play();
  } catch (error) {
    console.warn("Gift video autoplay with sound was blocked; retrying muted:", videoPath, error);
    video.muted = true;
    try {
      await video.play();
    } catch (mutedError) {
      console.warn("Gift video playback failed:", videoPath, mutedError);
      finish();
    }
  }
}

function showSVIPGiftEffect(event, level) {
  const effect = document.createElement("div");

  effect.className = `svip-gift-effect svip-gift-${level}`;

  const card = document.createElement("div");
  card.className = "svip-gift-card";

  const crown = document.createElement("div");
  crown.className = "svip-gift-crown";
  crown.textContent = "👑";

  const title = document.createElement("div");
  title.className = "svip-gift-title";
  title.textContent = `SVIP ${level}`;

  const sender = document.createElement("div");
  sender.className = "svip-gift-sender";
  sender.textContent = event.from || "Huka User";

  const gift = document.createElement("div");
  gift.className = "svip-gift-icon";
  gift.textContent = "🎁 " + (event.gift || "Gift");

  const receiver = document.createElement("div");
  receiver.className = "svip-gift-receiver";
  receiver.textContent = `Sent to ${event.to || "Everyone"}`;

  card.append(crown, title, sender, gift, receiver);
  effect.appendChild(card);

  document.body.appendChild(effect);

  setTimeout(() => {
    effect.remove();
  }, 3500);
}

/* ==========================================
   COINS
========================================== */

function updateCoins() {
  if ($("giftCoins")) {
    $("giftCoins").textContent = currentCoins;
  }

  localStorage.setItem("hukaCoins", currentCoins);
}

/* ==========================================
   MIC BUTTON
========================================== */

function updateMicButton() {
  const button = $("micButton");

  if (!button) return;

  button.textContent = micEnabled ? "🎙️" : "🔇";

  button.title = micEnabled
    ? "Microphone ON"
    : "Microphone OFF";
}

async function enableMicrophone() {
  if (!navigator.mediaDevices?.getUserMedia) {
    toast("Microphone ke liye HTTPS connection zaroori hai.");
    return false;
  }

  try {
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      },
      video: false
    });

    micStream.getAudioTracks().forEach(track => {
      track.enabled = true;
    });

    micEnabled = true;

    socket.emit("mic-state", {
      micOn: true
    });

    updateMicButton();

    // Existing room members ko audio offer bhejo.
    peerConnections.forEach((pc, peerId) => {
      micStream.getTracks().forEach(track => {
        const alreadyAdded = pc.getSenders().some(
          sender => sender.track?.id === track.id
        );

        if (!alreadyAdded) {
          pc.addTrack(track, micStream);
        }
      });

      makeOffer(peerId, pc);
    });

    toast("Microphone ON");
    return true;

  } catch (error) {
    console.error("Microphone error:", error);

    toast("Microphone permission allow karo.");
    return false;
  }
}

function disableMicrophone() {
  if (micStream) {
    micStream.getTracks().forEach(track => {
      track.enabled = false;
    });
  }

  micEnabled = false;

  socket.emit("mic-state", {
    micOn: false
  });

  updateMicButton();

  toast("Microphone OFF");
}

$("micButton").addEventListener("click", async () => {
  if (micEnabled) {
    disableMicrophone();
  } else {
    await enableMicrophone();
  }
});

/* ==========================================
   SPEAKER BUTTON
========================================== */

$("speakerButton").addEventListener("click", () => {
  speakerEnabled = !speakerEnabled;

  remoteAudioElements.forEach(audio => {
    audio.muted = !speakerEnabled;
  });

  $("speakerButton").textContent =
    speakerEnabled ? "🔊" : "🔇";

  toast(
    speakerEnabled
      ? "Speaker ON"
      : "Speaker OFF"
  );
});

/* ==========================================
   WEBRTC VOICE CHAT
========================================== */

const rtcConfig = {
  iceServers: [
    {
      urls: "stun:stun.l.google.com:19302"
    },
    {
      urls: "stun:stun1.l.google.com:19302"
    }
  ]
};

function createPeer(peerId) {
  if (peerConnections.has(peerId)) {
    return peerConnections.get(peerId);
  }

  const pc = new RTCPeerConnection(rtcConfig);

  peerConnections.set(peerId, pc);

  if (micStream) {
    micStream.getTracks().forEach(track => {
      pc.addTrack(track, micStream);
    });
  }

  pc.onicecandidate = event => {
    if (event.candidate) {
      socket.emit("voice-ice", {
        to: peerId,
        candidate: event.candidate
      });
    }
  };

  pc.ontrack = event => {
    let audio = remoteAudioElements.get(peerId);

    if (!audio) {
      audio = document.createElement("audio");

      audio.autoplay = true;
      audio.playsInline = true;

      audio.muted = !speakerEnabled;

      document.body.appendChild(audio);

      remoteAudioElements.set(peerId, audio);
    }

    audio.srcObject = event.streams[0];

    audio.play().catch(error => {
      console.log("Audio playback waiting:", error);
    });
  };

  pc.onconnectionstatechange = () => {
    if (
      pc.connectionState === "failed" ||
      pc.connectionState === "closed"
    ) {
      removePeer(peerId);
    }
  };

  return pc;
}

async function makeOffer(peerId, pc) {
  if (!micStream) return;

  try {
    const offer = await pc.createOffer();

    await pc.setLocalDescription(offer);

    socket.emit("voice-offer", {
      to: peerId,
      offer: pc.localDescription
    });

  } catch (error) {
    console.error("Offer error:", error);
  }
}

async function receiveOffer(data) {
  try {
    const pc = createPeer(data.from);

    await pc.setRemoteDescription(
      new RTCSessionDescription(data.offer)
    );

    if (micStream) {
      micStream.getTracks().forEach(track => {
        const alreadyAdded = pc.getSenders().some(
          sender => sender.track?.id === track.id
        );

        if (!alreadyAdded) {
          pc.addTrack(track, micStream);
        }
      });
    }

    const answer = await pc.createAnswer();

    await pc.setLocalDescription(answer);

    socket.emit("voice-answer", {
      to: data.from,
      answer: pc.localDescription
    });

  } catch (error) {
    console.error("Receive offer error:", error);
  }
}

async function receiveAnswer(data) {
  try {
    const pc = peerConnections.get(data.from);

    if (!pc) return;

    await pc.setRemoteDescription(
      new RTCSessionDescription(data.answer)
    );

  } catch (error) {
    console.error("Receive answer error:", error);
  }
}

async function receiveIce(data) {
  try {
    const pc = peerConnections.get(data.from);

    if (!pc || !data.candidate) return;

    await pc.addIceCandidate(
      new RTCIceCandidate(data.candidate)
    );

  } catch (error) {
    console.error("ICE error:", error);
  }
}

function removePeer(peerId) {
  const pc = peerConnections.get(peerId);

  if (pc) {
    pc.close();
    peerConnections.delete(peerId);
  }

  const audio = remoteAudioElements.get(peerId);

  if (audio) {
    audio.pause();
    audio.srcObject = null;
    audio.remove();

    remoteAudioElements.delete(peerId);
  }
}

function closeAllPeers() {
  [...peerConnections.keys()].forEach(removePeer);
}

/* ==========================================
   INBOX
========================================== */

let activePrivateChat = null;
let privateChatHistory = [];

function loadInbox() {
  socket.emit("get-inbox");
}

function getPrivateChatPeer(message) {
  const me = String(userId);
  return String(message.fromId) === me ? String(message.toId) : String(message.fromId);
}

function requestInboxMessages() {
  return new Promise(resolve => {
    socket.emit("get-inbox", result => resolve(result?.ok ? (result.messages || []) : []));
  });
}

function openPrivateChat(member) {
  if (!member || !member.id || String(member.id) === String(userId)) return;
  activePrivateChat = { id: String(member.id), name: String(member.name || "Huka User"), avatar: member.avatar || "" };
  $("privateChatTitle").textContent = activePrivateChat.name;
  $("privateChatAvatar").src = activePrivateChat.avatar || "/assets/default-avatar.png";
  $("privateChatInput").value = "";
  showModal("privateChatModal");
  requestInboxMessages().then(messages => {
    privateChatHistory = messages;
    renderPrivateChatThread();
    $("privateChatInput").focus();
  });
}

function renderPrivateChatThread() {
  const box = $("privateChatMessages");
  if (!box || !activePrivateChat) return;
  box.replaceChildren();
  const thread = privateChatHistory.filter(message => getPrivateChatPeer(message) === activePrivateChat.id);
  if (!thread.length) {
    const empty = document.createElement("div");
    empty.className = "private-chat-empty";
    empty.textContent = "Say hello to start a private conversation.";
    box.appendChild(empty);
    return;
  }
  thread.slice(-100).forEach(message => {
    const row = document.createElement("div");
    const mine = String(message.fromId) === String(userId);
    row.className = "private-chat-bubble " + (mine ? "mine" : "theirs");
    const body = document.createElement("div");
    body.textContent = message.text || message.message || "";
    const meta = document.createElement("small");
    meta.textContent = (mine ? "You" : (message.from || activePrivateChat.name)) + " · " + getTime(message.time);
    row.append(body, meta);
    box.appendChild(row);
  });
  box.scrollTop = box.scrollHeight;
}

$("privateChatForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!activePrivateChat) return;
  const input = $("privateChatInput");
  const text = input.value.trim();
  if (!text) return;
  const send = $("privateChatSend");
  send.disabled = true;
  socket.emit("send-dm", { to: activePrivateChat.id, text }, result => {
    send.disabled = false;
    if (!result?.ok) {
      toast(result?.message || "Private message could not be sent.");
      return;
    }
    privateChatHistory.push(result.message);
    input.value = "";
    renderPrivateChatThread();
  });
});



$("inboxButton").addEventListener("click", () => {
  loadInbox();
  showModal("inboxModal");
});

function renderInbox(messages) {
  const box = $("inboxMessages");
  if (!box) return;
  box.replaceChildren();
  if (!messages || messages.length === 0) {
    box.textContent = "No messages yet.";
    return;
  }
  const latestByPeer = new Map();
  messages.forEach(message => {
    const peerId = getPrivateChatPeer(message);
    const previous = latestByPeer.get(peerId);
    if (!previous || Number(message.time) > Number(previous.time)) latestByPeer.set(peerId, message);
  });
  [...latestByPeer.entries()].sort((a,b)=>Number(b[1].time)-Number(a[1].time)).forEach(([peerId,message]) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "private-inbox-row";
    const peer = String(message.fromId) === String(userId)
      ? { id: peerId, name: message.to || "Huka User" }
      : { id: peerId, name: message.from || "Huka User" };
    const preview = document.createElement("span");
    preview.textContent = (String(message.fromId) === String(userId) ? "You: " : "") + (message.text || message.message || "");
    const meta = document.createElement("small");
    meta.textContent = peer.name + " · " + getTime(message.time);
    row.append(meta, preview);
    row.addEventListener("click", () => {
      hideModal("inboxModal");
      openPrivateChat(peer);
    });
    box.appendChild(row);
  });
}

/* ==========================================
   MORE MENU
========================================== */

$("moreButton").addEventListener("click", () => {
  $("morePanel").classList.toggle("hidden");
  $("emojiPanel").classList.add("hidden");
});


/* HUKA ROOM SOCIAL — server-authoritative room features */
let roomSocialTimer=null, roomSocialEndAt=0, roomMicPkState=null, roomPkState=null;
function roomSocialRequest(event,payload={}){return new Promise(resolve=>socket.emit(event,payload,result=>resolve(result||{ok:false,message:"Server did not respond."})));}
function showRoomSocialError(target,result){if(target)target.textContent=result?.ok?"Request completed.":(result?.message||"Action failed.");}
function openRoomSocial(section,title){$("morePanel")?.classList.add("hidden");["luckyPacketSection","micPkSection","pkSection","roomEffectSection"].forEach(id=>$(id)?.classList.add("hidden"));$(section)?.classList.remove("hidden");$("roomSocialTitle").textContent=title;showModal("roomSocialModal");socket.emit("social-room-state",{},result=>{if(!result?.ok)return;if(result.effect)applyRoomEffect(result.effect.background||"",false);if(result.micPk)renderMicPk(result.micPk);if(result.pk)renderPkMatch(result.pk);renderPacketList(result.packets||[]);});}
[["luckyPacketButton","luckyPacketSection","🧧 Lucky Packet"],["micPkButton","micPkSection","🎤 MIC PK"],["pkButton","pkSection","⚔️ PK"],["roomEffectButton","roomEffectSection","✨ Effect"]].forEach(([id,section,title])=>$(id)?.addEventListener("click",()=>openRoomSocial(section,title)));
$("roomSocialClose")?.addEventListener("click",()=>hideModal("roomSocialModal"));
function updatePacketPreview(){const total=Math.floor(Number($("packetTotalCoins")?.value)||0),count=Math.floor(Number($("packetRecipients")?.value)||0);const valid=total>0&&count>0&&count<=100&&total%count===0;$("packetPreview").textContent=valid?("Each recipient gets "+(total/count).toLocaleString()+" Coins. Server will deduct "+total.toLocaleString()+" Coins."): "Enter a total divisible exactly by 1–100 recipients.";}
["packetTotalCoins","packetRecipients"].forEach(id=>$(id)?.addEventListener("input",updatePacketPreview));
$("packetPreviewButton")?.addEventListener("click",async()=>{const result=await roomSocialRequest("lucky-packet-create",{total:$("packetTotalCoins").value,recipients:$("packetRecipients").value,seconds:$("packetCountdown").value});showRoomSocialError($("packetHistory"),result);});
function renderPacketList(packets){const box=$("packetHistory");if(!box)return;box.innerHTML="";if(!packets.length){box.textContent="No recent packets.";return;}packets.slice().reverse().forEach(packet=>{const row=document.createElement("div");row.className="system-message";const info=document.createElement("span");info.textContent=packet.senderName+" · "+packet.claimedIds.length+"/"+packet.recipientCount+" opened · "+packet.perRecipient+" Coins each";row.appendChild(info);if(packet.status==="open"&&packet.expiresAt>Date.now()){const btn=document.createElement("button");btn.type="button";btn.textContent="Open Packet";btn.addEventListener("click",async()=>{const result=await roomSocialRequest("lucky-packet-open",{packetId:packet.id});toast(result.ok?"Received "+result.amount+" Huka Coins.":result.message||"Could not open packet.");});row.appendChild(btn);}box.appendChild(row);});}
function renderMicPk(pk){roomMicPkState=pk;$("micTeamAScore").textContent=pk.scoreA||0;$("micTeamBScore").textContent=pk.scoreB||0;if(pk.status==="live"){const left=Math.max(0,Math.ceil((pk.endsAt-Date.now())/1000));$("micPkTimer").textContent="Time left: "+Math.floor(left/60)+":"+String(left%60).padStart(2,"0");if(left>0){clearInterval(roomSocialTimer);roomSocialTimer=setInterval(()=>renderMicPk(pk),500);}else{$("micPkTimer").textContent="MIC PK ended";clearInterval(roomSocialTimer);}}else $("micPkTimer").textContent="MIC PK ended";}
$("micPkStart")?.addEventListener("click",async()=>{const result=await roomSocialRequest("mic-pk-start",{seconds:$("micPkDuration").value});showRoomSocialError($("micPkHistory"),result);if(result.ok)renderMicPk(result.micPk);});
document.querySelectorAll("[data-mic-join]").forEach(btn=>btn.addEventListener("click",async()=>{const result=await roomSocialRequest("mic-pk-join-team",{team:btn.dataset.micJoin});toast(result.ok?"Joined Team "+btn.dataset.micJoin+".":result.message||"Could not join team.");}));\ndocument.querySelectorAll("[data-mic-score]").forEach(btn=>btn.addEventListener("click",async()=>{const result=await roomSocialRequest("mic-pk-point",{team:btn.dataset.micScore.toUpperCase()});if(!result.ok)toast(result.message||"Only Room Owner/Admin can add points.");}));
function renderPkMatch(pk){roomPkState=pk;$("pkOurScore").textContent=pk.roomA===currentRoom?.id?(pk.scoreA||0):(pk.scoreB||0);$("pkTheirScore").textContent=pk.roomA===currentRoom?.id?(pk.scoreB||0):(pk.scoreA||0);if(pk.status==="live"){const left=Math.max(0,Math.ceil((pk.endsAt-Date.now())/1000));$("pkTimer").textContent="Time left: "+Math.floor(left/60)+":"+String(left%60).padStart(2,"0");if(left>0){clearInterval(roomSocialTimer);roomSocialTimer=setInterval(()=>renderPkMatch(pk),500);}else{$("pkTimer").textContent="PK ended";clearInterval(roomSocialTimer);}}else $("pkTimer").textContent="PK ended";}
$("pkInviteButton")?.addEventListener("click",async()=>{const result=await roomSocialRequest("pk-invite",{roomId:$("pkOpponent").value.trim(),mode:$("pkMode").value,seconds:$("pkDuration").value});showRoomSocialError($("pkInviteStatus"),result);});
$("pkStart")?.addEventListener("click",()=>toast("PK timer starts after the invited Room Owner/Admin accepts."));
document.querySelectorAll("[data-pk-score]").forEach(btn=>btn.addEventListener("click",async()=>{const result=await roomSocialRequest("pk-point",{});if(!result.ok)toast(result.message||"PK score update failed.");}));
function applyRoomEffect(effect,send=true){const root=document.querySelector(".room-app");if(root){root.classList.remove("huka-effect-golden","huka-effect-heart","huka-effect-star","huka-effect-butterfly","huka-effect-firework","huka-effect-snow");if(effect)root.classList.add("huka-effect-"+effect);}if($("roomEffectStatus"))$("roomEffectStatus").textContent=effect?effect+" room effect active.":"Room effect is off.";if(send){const result=roomSocialRequest("room-effect-set",{background:effect||"",entry:$("roomEntryEffect")?.value||"none",gift:$("roomGiftEffect")?.value||"none"});result.then(r=>{if(!r.ok)toast(r.message||"Only Room Owner/Admin can change effects.");});}}
document.querySelectorAll("[data-room-effect]").forEach(btn=>btn.addEventListener("click",()=>applyRoomEffect(btn.dataset.roomEffect)));
$("roomEffectOff")?.addEventListener("click",()=>applyRoomEffect(""));
["roomEntryEffect","roomGiftEffect"].forEach(id=>$(id)?.addEventListener("change",async()=>{const result=await roomSocialRequest("room-effect-set",{background:document.querySelector(".room-app")?.classList.contains("huka-effect-golden")?"golden":"",entry:$("roomEntryEffect").value,gift:$("roomGiftEffect").value});if(!result.ok)toast(result.message||"Effect update failed.");}));
socket.on("lucky-packet-update",data=>{if(data?.packet)renderPacketList([data.packet]);});
socket.on("mic-pk-update",renderMicPk);
socket.on("pk-match-update",renderPkMatch);
socket.on("pk-invite-received",invite=>{if(!invite)return;const accept=confirm("PK Invite from "+invite.fromRoomName+". Accept?");roomSocialRequest("pk-invite-respond",{inviteId:invite.id,accept}).then(result=>toast(result.ok?(accept?"PK invite accepted.":"PK invite rejected."):(result.message||"Invite response failed.")));});
socket.on("pk-invite-response",data=>{if(data?.status)toast("PK invite "+data.status+".");});
socket.on("room-effect-update",effect=>{applyRoomEffect(effect?.background||"",false);if($("roomEntryEffect"))$("roomEntryEffect").value=effect?.entry||"none";if($("roomGiftEffect"))$("roomGiftEffect").value=effect?.gift||"none";});
$("roomMusicButton").addEventListener("click", () => {
  $("morePanel").classList.add("hidden");
  showModal("musicModal");
  renderRoomMusicPlaylist();
  applyRoomMusicState(roomMusicState);
  applyRoomOnlineMusicState(roomOnlineMusicState);
});

$("membersButton").addEventListener("click", () => {
  $("morePanel").classList.add("hidden");
  openRoomMembers("all");
});

$("rankingButton").addEventListener("click", () => {
  $("morePanel").classList.add("hidden");

  $("giftRanking").scrollIntoView({
    behavior: "smooth"
  });
});

$("leaveSeatButton").addEventListener("click", async () => {
  const result = await emitWithReply("leave-seat");

  toast(
    result.ok
      ? "Seat left."
      : result.error || "Unable to leave seat."
  );

  $("morePanel").classList.add("hidden");
});

$("clearChatButton").addEventListener("click", async () => {
  const result = await emitWithReply("clear-chat");

  if (!result.ok) {
    toast(result.error || "Only Owner/Admin can clear chat.");
  } else {
    toast("Chat cleared.");
  }

  $("morePanel").classList.add("hidden");
});

/* ==========================================
   YOUTUBE SHARING
========================================== */

$("youtubeButton").addEventListener("click", () => {
  $("morePanel").classList.add("hidden");
  showModal("youtubeModal");
});

$("shareYoutubeButton").addEventListener("click", async () => {
  const url = $("youtubeInput").value.trim();

  if (!url) {
    toast("YouTube link paste karo.");
    return;
  }

  const result = await emitWithReply("share-youtube", {
    url
  });

  if (!result.ok) {
    toast(result.error || "Link share nahi hua.");
    return;
  }

  $("youtubeInput").value = "";

  toast("YouTube link shared!");
  hideModal("youtubeModal");
});

function showYoutubeLink(event) {
  const box = $("youtubeLinks");

  if (!box) return;

  const row = document.createElement("div");

  row.className = "system-message";

  const link = document.createElement("a");

  link.href = event.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "▶ Open YouTube link";

  row.appendChild(link);

  box.appendChild(row);

  appendSystemMessage(
    `${event.by} shared a YouTube link.`
  );
}

/* ==========================================
   ROOM SETTINGS
========================================== */

function openRoomSettings() {
  $("morePanel").classList.add("hidden");

  updateRoomSettings(currentSettings);
  updateRoomThemeControls();
  $("roomThemePicker")?.classList.add("hidden");

  // Add seat count option if not already present.
  if (!$("settingSeats")) {
    const label = document.createElement("label");

    label.textContent = "Seat Count";
    label.htmlFor = "settingSeats";

    const select = document.createElement("select");

    select.id = "settingSeats";

    [9, 11, 15, 20].forEach(number => {
      const option = document.createElement("option");

      option.value = number;
      option.textContent = number + " Seats";

      select.appendChild(option);
    });

    select.value = currentSettings.seats || currentSeats.length || 9;

    const saveButton = $("saveSettingsButton");

    saveButton.parentNode.insertBefore(label, saveButton);
    saveButton.parentNode.insertBefore(select, saveButton);
  }

  showModal("settingsModal");
}

$("settingsButton").addEventListener("click", openRoomSettings);
// Header member shortcut opens the existing Members section.
$("headerMembersButton").addEventListener("click", () => {
  $("morePanel").classList.add("hidden");
  openRoomMembers("all");
});

// Header controls: all four actions stay visible in one row.
$("roomOffMenuButton")?.addEventListener("click", () => {
  exitRoom();
});

function syncMiniRoomDp() {
  const miniDp = $("hukaMiniRoomDp");
  if (!miniDp) return;
  const roomDp = currentRoom?.dp || currentSettings?.dp ||
    $("roomHeaderDp")?.getAttribute("src") || "";
  miniDp.src = roomDp && !roomDp.endsWith("/null")
    ? roomDp
    : "/assets/default-avatar.png";
}

function minimizeRoomToHome() {
  const roomApp = document.querySelector(".room-app");
  const layer = $("hukaMiniRoomLayer");
  const frame = $("hukaMiniRoomFrame");
  const restore = $("hukaMiniRoomRestore");
  if (!roomApp || !layer || !frame || !restore) {
    toast("Mini Room load nahi ho paya.");
    return;
  }
  syncMiniRoomDp();
  if (!frame.dataset.loaded) {
    frame.src = "index.html";
    frame.dataset.loaded = "true";
  }
  roomApp.style.display = "none";
  layer.style.display = "block";
  layer.setAttribute("aria-hidden", "false");
  restore.style.display = "grid";
}

function restoreHukaRoom() {
  const roomApp = document.querySelector(".room-app");
  const layer = $("hukaMiniRoomLayer");
  if (!roomApp || !layer) return;
  layer.style.display = "none";
  layer.setAttribute("aria-hidden", "true");
  roomApp.style.display = "";
}

$("minimizeRoomMenuButton")?.addEventListener("click", minimizeRoomToHome);

// Drag the floating Room DP anywhere; a tap restores the full Room.
const miniRoomDpButton = $("hukaMiniRoomRestore");
if (miniRoomDpButton) {
  let miniDrag = null;
  miniRoomDpButton.addEventListener("pointerdown", event => {
    if (event.button !== undefined && event.button !== 0) return;
    const rect = miniRoomDpButton.getBoundingClientRect();
    miniDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      moved: false
    };
    miniRoomDpButton.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });
  miniRoomDpButton.addEventListener("pointermove", event => {
    if (!miniDrag || miniDrag.pointerId !== event.pointerId) return;
    const dx = event.clientX - miniDrag.startX;
    const dy = event.clientY - miniDrag.startY;
    if (Math.abs(dx) + Math.abs(dy) > 6) miniDrag.moved = true;
    if (!miniDrag.moved) return;
    const maxLeft = Math.max(0, window.innerWidth - miniRoomDpButton.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - miniRoomDpButton.offsetHeight);
    miniRoomDpButton.style.left = Math.min(maxLeft, Math.max(0, miniDrag.left + dx)) + "px";
    miniRoomDpButton.style.top = Math.min(maxTop, Math.max(0, miniDrag.top + dy)) + "px";
    miniRoomDpButton.style.right = "auto";
    miniRoomDpButton.style.bottom = "auto";
  });
  const finishMiniDrag = event => {
    if (!miniDrag || miniDrag.pointerId !== event.pointerId) return;
    const wasDragged = miniDrag.moved;
    miniDrag = null;
    if (!wasDragged) restoreHukaRoom();
  };
  miniRoomDpButton.addEventListener("pointerup", finishMiniDrag);
  miniRoomDpButton.addEventListener("pointercancel", event => {
    if (miniDrag?.pointerId === event.pointerId) miniDrag = null;
  });
  miniRoomDpButton.addEventListener("click", event => {
    if (event.detail === 0) restoreHukaRoom();
  });
}

function updateRoomThemeControls() {
  const controls = $("roomThemeOwnerControls");
  if (controls) controls.classList.toggle("hidden", !roomThemeIsOwner);
}

function applyRoomTheme(theme) {
  const app = document.querySelector(".room-app");
  if (!app) return;

  if (typeof theme === "string" && theme.startsWith("data:image/")) {
    document.body.classList.add("has-custom-room-theme");
    document.body.style.setProperty("--room-theme-image", `url("${theme}")`);
    app.classList.add("has-custom-room-theme");
    app.style.removeProperty("background");
    return;
  }

  document.body.classList.remove("has-custom-room-theme");
  document.body.style.removeProperty("--room-theme-image");
  app.classList.remove("has-custom-room-theme");

  const index = Number(theme);
  if (theme !== "" && theme !== null && theme !== undefined &&
      Number.isInteger(index) && index >= 0 && index < ROOM_PRESET_THEMES.length) {
    app.style.setProperty("background", ROOM_PRESET_THEMES[index] + " center / cover no-repeat", "important");
    return;
  }

  const ownerId = String(currentRoom?.ownerId || "");
  const ownerMember = (Array.isArray(currentMembers) ? currentMembers : []).find(member =>
    String(member?.id ?? member?.userId ?? "") === ownerId
  );
  const ownerLevel = Math.max(1, Math.min(100, Number(ownerMember?.level) || 1));
  const levelBackground = ownerLevel >= 100
    ? "radial-gradient(circle at 50% 0%,#6b3d9b 0%,transparent 48%),linear-gradient(135deg,#160d2b,#3b174e 55%,#6d3a24)"
    : ownerLevel >= 75
      ? "radial-gradient(circle at 50% 0%,#8b5cf6 0%,transparent 48%),linear-gradient(135deg,#170d30,#3b1d62)"
      : ownerLevel >= 50
        ? "radial-gradient(circle at 50% 0%,#60a5fa 0%,transparent 48%),linear-gradient(135deg,#101d3c,#263b70)"
        : ownerLevel >= 25
          ? "radial-gradient(circle at 50% 0%,#fbbf24 0%,transparent 48%),linear-gradient(135deg,#2c1c16,#60401e)"
          : ownerLevel >= 10
            ? "linear-gradient(135deg,#202b3b,#475569)"
            : "";
  if (levelBackground) app.style.setProperty("background", levelBackground, "important");
  else app.style.removeProperty("background");
}

function renderRoomThemeChoices() {
  const grid = $("roomThemeGrid");
  if (!grid) return;
  grid.innerHTML = "";
  ROOM_PRESET_THEMES.forEach((background, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "room-theme-choice";
    button.style.background = background;
    button.textContent = "Theme " + (index + 1);
    button.addEventListener("click", async () => {
      if (!roomThemeIsOwner) return toast("Only Room Owner can change theme.");
      const result = await emitWithReply("update-room-theme", { theme: String(index) });
      if (!result.ok) return toast(result.message || "Theme save nahi hua.");
      toast("Room theme updated!");
    });
    grid.appendChild(button);
  });
}

$("openRoomThemesButton")?.addEventListener("click", () => {
  if (!roomThemeIsOwner) return toast("Only Room Owner can change theme.");
  renderRoomThemeChoices();
  $("roomThemePicker")?.classList.toggle("hidden");
});

$("addRoomThemeButton")?.addEventListener("click", () => {
  if (!roomThemeIsOwner) return toast("Only Room Owner can change theme.");
  $("roomThemeFile")?.click();
});

$("roomThemeFile")?.addEventListener("change", event => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    toast("Please select an image.");
    event.target.value = "";
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    toast("Theme image maximum 2 MB honi chahiye.");
    event.target.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = async () => {
    const result = await emitWithReply("update-room-theme", { theme: reader.result });
    if (!result.ok) toast(result.message || "Theme upload nahi hui.");
    else toast("Custom room theme applied!");
    event.target.value = "";
  };
  reader.onerror = () => toast("Image read nahi ho payi.");
  reader.readAsDataURL(file);
});

socket.on("room-theme-update", data => {
  const theme = typeof data === "string" ? data : data?.theme;
  applyRoomTheme(theme || "");
  if (currentSettings) currentSettings.theme = theme || "";
});

$("saveSettingsButton").type = "button";

$("saveSettingsButton").addEventListener("click", async (event) => {
  event.preventDefault();

  const saveButton = $("saveSettingsButton");

  if (saveButton.disabled) return;

  const data = {
    name: $("settingRoomName")?.value.trim() || "",
    description: $("settingDescription")?.value.trim() || "",
    locked: $("settingLocked")?.checked || false,
    allowYoutube: $("settingYoutube")?.checked ?? true,
    dp: selectedRoomDp || currentSettings.dp || currentRoom?.dp || "",
    seats: Number(
      $("settingSeats")?.value || currentSeats.length || 9
    )
  };

  saveButton.disabled = true;
  saveButton.textContent = "Saving...";

  try {
    const result = await Promise.race([
      emitWithReply("update-room-settings", data),
      new Promise(resolve =>
        setTimeout(() => resolve({
          ok: false,
          message: "Server se response nahi mila. Dobara try karo."
        }), 10000)
      )
    ]);

    if (!result || !result.ok) {
      toast(
        result?.message ||
        result?.error ||
        "Settings save nahi hui."
      );
      return;
    }

    selectedRoomDp = "";

    toast("Room Settings Saved!");

    hideModal("settingsModal");

  } catch (error) {
    console.error("Settings Save Error:", error);
    toast("Settings save karte waqt error aaya.");

  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save";
  }
});
   
/* ==========================================
   ADMIN BUTTON
========================================== */

function addAdminButtonToMenu() {
  if ($("adminMenuButton")) return;

  const button = document.createElement("button");

  button.id = "adminMenuButton";
  button.textContent = "🛡️ Admin Panel";

  button.addEventListener("click", () => {
    $("morePanel").classList.add("hidden");
    showModal("adminModal");
  });

  $("morePanel").appendChild(button);
}

addAdminButtonToMenu();

$("addAdminButton").addEventListener("click", async () => {
  const targetId = $("adminUserId").value.trim();

  if (!targetId) {
    toast("User ID enter karo.");
    return;
  }

  const result = await emitWithReply(
    "add-room-admin",
    { userId: targetId }
  );

  toast(
    result.ok
      ? "Admin added."
      : result.error || "Admin add nahi hua."
  );
});

$("removeAdminButton").addEventListener("click", async () => {
  const targetId = $("adminUserId").value.trim();

  if (!targetId) {
    toast("User ID enter karo.");
    return;
  }

  const result = await emitWithReply(
    "remove-room-admin",
    { userId: targetId }
  );

  toast(
    result.ok
      ? "Admin removed."
      : result.error || "Admin remove nahi hua."
  );
});

$("kickUserButton").addEventListener("click", async () => {
  const targetId = $("adminUserId").value.trim();

  if (!targetId) {
    toast("User ID enter karo.");
    return;
  }

  const result = await emitWithReply(
    "kick-member",
    { userId: targetId }
  );

  toast(
    result.ok
      ? "Member removed."
      : result.error || "Member remove nahi hua."
  );
});

$("muteUserButton").addEventListener("click", async () => {
  const targetId = $("adminUserId").value.trim();

  if (!targetId) {
    toast("User ID enter karo.");
    return;
  }

  const result = await emitWithReply(
    "force-mute",
    { userId: targetId }
  );

  toast(
    result.ok
      ? "Member muted."
      : result.error || "Mute nahi hua."
  );
});

/* ==========================================
   SHARE ROOM
========================================== */

$("shareButton").addEventListener("click", async () => {
  const shareUrl = location.href;

  if (navigator.share) {
    try {
      await navigator.share({
        title: "Huka Voice Chat",
        text: "Join my Huka Voice Room!",
        url: shareUrl
      });
    } catch (error) {
      console.log("Share cancelled.");
    }
  } else if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast("Room link copied!");
    } catch (error) {
      toast("Link copy nahi hua.");
    }
  } else {
    toast("Share is not available in this browser.");
  }
});

/* ==========================================
   EXIT ROOM
========================================== */

function exitRoom() {
  socket.emit("leave-room");

  disableMicrophone();
  closeAllPeers();

  if (micStream) {
    micStream.getTracks().forEach(track => track.stop());
    micStream = null;
  }

  localStorage.removeItem("hukaRoomId");

  location.href = "index.html";
}

// Header ka Room Off option exitRoom() chalata hai; legacy exitButton ab HTML mein nahi hai.
$("exitButton")?.addEventListener("click", exitRoom);

$("backButton").addEventListener("click", exitRoom);

/* ==========================================
   MODAL CLOSE BUTTONS
========================================== */

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => {
    hideModal(button.dataset.close);
  });
});

document.querySelectorAll(".modal").forEach(modal => {
  modal.addEventListener("click", event => {
    if (event.target === modal) hideModal(modal.id);
  });
});

/* ==========================================
   SOCKET EVENTS
========================================== */

socket.on("connect", () => {

  registerUser();
});

socket.on("disconnect", () => {
});

socket.on("connect_error", error => {
  console.error("Socket error:", error);
});

/* HUKA SVIP 1 BIKE ENTRY EFFECT + SOUND CONTROL */
let hukaBikeEntryBusy = false;
let hukaLastBikeEntryAt = 0;
const hukaSvipEntryShownMembers = new Set();
const hukaSvipEntryPendingMembers = new Set();
let hukaBikeSoundEnabled = localStorage.getItem("hukaBikeEntrySound") !== "off";
let hukaBikeAudioUnlocked = false;
let hukaBikeAudioContext = null;
let hukaPendingEntrySound = false;
const hukaActiveEntryVideos = new Set();

// Browsers require a viewer gesture before room-entry audio can play.
document.addEventListener("pointerdown", () => {
  if (!hukaBikeSoundEnabled) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  hukaBikeAudioContext ||= new AudioContextClass();
  hukaBikeAudioContext.resume().then(() => {
    hukaBikeAudioUnlocked = true;
    hukaActiveEntryVideos.forEach(video => {
      video.muted = false;
      video.play().catch(error => console.warn("SVIP entry video audio is unavailable:", error));
    });
    if (hukaPendingEntrySound) {
      hukaPendingEntrySound = false;
      playHukaSvipEntrySound();
    }
  }).catch(error => console.warn("SVIP entry audio is unavailable:", error));
}, { capture: true });

// Original synthesized engine-rev + whoosh cue; no external audio file needed.
function playHukaSvipEntrySound() {
  if (!hukaBikeSoundEnabled) return;
  if (!hukaBikeAudioUnlocked || !hukaBikeAudioContext) {
    hukaPendingEntrySound = true;
    return;
  }
  const ctx = hukaBikeAudioContext;
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(0.22, now + 0.06);
  master.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);
  master.connect(ctx.destination);

  const engine = ctx.createOscillator();
  const engineGain = ctx.createGain();
  engine.type = "sawtooth";
  engine.frequency.setValueAtTime(75, now);
  engine.frequency.exponentialRampToValueAtTime(210, now + 0.48);
  engine.frequency.exponentialRampToValueAtTime(95, now + 1.45);
  engineGain.gain.setValueAtTime(0.0001, now);
  engineGain.gain.linearRampToValueAtTime(0.34, now + 0.08);
  engineGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
  engine.connect(engineGain).connect(master);
  engine.start(now);
  engine.stop(now + 1.55);

  const tone = ctx.createOscillator();
  const toneGain = ctx.createGain();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(520, now + 0.02);
  tone.frequency.exponentialRampToValueAtTime(180, now + 0.75);
  toneGain.gain.setValueAtTime(0.0001, now);
  toneGain.gain.linearRampToValueAtTime(0.2, now + 0.05);
  toneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.82);
  tone.connect(toneGain).connect(master);
  tone.start(now);
  tone.stop(now + 0.85);
}

function playHukaSvipEntryVideoAudio(video) {
  hukaActiveEntryVideos.add(video);
  // SVIP 5 uses the horse clip's own audio after a viewer gesture.
  if (video.classList.contains("huka-svip-bike-video--svip-5") || video.classList.contains("huka-svip-bike-video--svip-6") || video.classList.contains("huka-svip-bike-video--svip-7") || video.classList.contains("huka-svip-bike-video--svip-8") || video.classList.contains("huka-svip-bike-video--svip-9") || video.classList.contains("huka-svip-bike-video--svip-10") || video.classList.contains("huka-svip-bike-video--svip-11")) {
    video.muted = !hukaBikeAudioUnlocked;
    return;
  }
  video.muted = true;
  playHukaSvipEntrySound();
}

function showHukaSvipBikeEntry(member) {
  const level = Number(member?.svipLevel || 0);
  const until = Number(member?.svipUntil || 0);
  const memberId = String(member?.id ?? member?.userId ?? member?.profileId ?? "");
  if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].includes(level) || until <= Date.now() || !memberId) return;

  // Track entries per member, not once per room. Queue entries if another
  // member's animation is currently playing so SVIP 6 cannot be skipped.
  if (hukaSvipEntryShownMembers.has(memberId) || hukaSvipEntryPendingMembers.has(memberId)) return;
  hukaSvipEntryPendingMembers.add(memberId);

  const startEntry = () => {
    if (hukaBikeEntryBusy) {
      window.setTimeout(startEntry, 500);
      return;
    }
    const wait = 9000 - (Date.now() - hukaLastBikeEntryAt);
    if (wait > 0) {
      window.setTimeout(startEntry, wait);
      return;
    }
    hukaSvipEntryPendingMembers.delete(memberId);
    hukaSvipEntryShownMembers.add(memberId);

  const entryVideo = level === 1
    ? "/assets/1000003020-transparent.webm"
    : level === 2
      ? "/assets/1000003025-transparent.webm"
      : level === 3
        ? "/assets/1000003029-transparent.webm"
        : level === 4
          ? "/assets/1000003031.webm"
          : level === 5
            ? "/assets/1000003035.webm"
            : level === 6
              ? "/assets/SVIP6_Golden_Eagle_10s_sound_hover.mp4"
              : level === 7
                ? "/assets/Golden_dragon_royal_entry_animation_5185294a.mp4"
                : level === 8
                  ? "/assets/Golden_Phoenix_royal_entrance_an…_9688de39.mp4"
                  : level === 9
                    ? "/assets/Tiger_royal_entrance_video_2f6cd8f9.mp4"
                    : level === 10
                      ? "/assets/Golden_thunder_dragon_animation_8bc2f70b.mp4"
                      : "/assets/TA-2026-12-22-12-59-36-SVIP11–CEL.mp4";

  hukaLastBikeEntryAt = Date.now();
  hukaBikeEntryBusy = true;
  const overlay = document.createElement("div");
  overlay.className = "huka-svip-bike-entry";
  overlay.setAttribute("aria-label", `SVIP ${level} ${level === 1 ? "bike" : level === 2 ? "sports car" : level === 3 ? "helicopter" : level === 4 ? "private jet" : level === 5 ? "royal horse" : level === 6 ? "golden eagle" : level === 7 ? "golden dragon" : level === 8 ? "golden phoenix" : level === 9 ? "blue thunder emperor tiger" : level === 10 ? "thunder dragon lightning emperor" : "celestial emperor"} entry`);
  const video = document.createElement("video");
  video.className = `huka-svip-bike-video huka-svip-bike-video--svip-${level}`;
  video.src = entryVideo;
  video.autoplay = true;
  video.playsInline = true;
  video.preload = "auto";
  video.muted = level >= 5 ? !hukaBikeAudioUnlocked : true;
  if (video.muted) video.setAttribute("muted", "");
  else video.removeAttribute("muted");
  playHukaSvipEntryVideoAudio(video);
  video.addEventListener("ended", release, { once: true });
  video.addEventListener("error", release, { once: true });
  overlay.appendChild(video);
  document.body.appendChild(overlay);
  function release() {
    overlay.remove();
    hukaActiveEntryVideos.delete(video);
    hukaBikeEntryBusy = false;
  }
  video.play().catch(() => {
    video.muted = true;
    video.play().catch(release);
  });
  // SVIP 6 is a 10-second clip; leave a small buffer so it can finish.
  window.setTimeout(release, level >= 6 ? 12000 : 9000);
  };
  startEntry();
}

socket.on("svip-entry", member => {
  showHukaSvipBikeEntry(member);
});

socket.on("huka-level-up",showHukaLevelUp);

// Royal VIP entry chime. Each room client plays a short original tone when a
// qualifying member joins; browser audio policies may require prior user interaction.
let hukaVipEntryAudioContext=null;
function playHukaVipEntryChime(member){
  const level=Math.max(1,Number(member?.level)||1);
  if(level<10)return;
  try{
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;
    if(!AudioContextClass)return;
    hukaVipEntryAudioContext=hukaVipEntryAudioContext||new AudioContextClass();
    const ctx=hukaVipEntryAudioContext;
    if(ctx.state==="suspended")ctx.resume().catch(()=>{});
    const base=level>=100?880:level>=75?784:level>=50?698:level>=25?659:587;
    [1,1.25,1.5].forEach((ratio,index)=>{
      const osc=ctx.createOscillator(),gain=ctx.createGain();
      const start=ctx.currentTime+index*.13;
      osc.type="sine";osc.frequency.value=base*ratio;
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(.045,start+.025);
      gain.gain.exponentialRampToValueAtTime(.0001,start+.22);
      osc.connect(gain);gain.connect(ctx.destination);
      osc.start(start);osc.stop(start+.24);
    });
  }catch(error){/* Audio is optional and must never interrupt room joining. */}
}

socket.on("members-update", data => {
  const nextMembers = Array.isArray(data?.members) ? data.members : [];
  nextMembers.forEach(member=>{
    const memberId=String(member?.id??member?.userId??"");
    if(memberId && !hukaSeenRoomMemberIds.has(memberId)){
      if(Number(member?.equippedLevelEntrance)>0)showHukaLevelEntrance(member);
      if(member?.equippedVehicle)showHukaVehicleEntry(member);
      if(member?.equippedOwnerEntry)showHukaOwnerEntry(member);
      playHukaVipEntryChime(member);
    }
    if(memberId)hukaSeenRoomMemberIds.add(memberId);
  });
  currentMembers = nextMembers;
  applyRoomTheme(currentRoom?.theme || currentRoom?.roomTheme || "");

  // Fallback: play the joining user's SVIP entry from the room member snapshot.
  if (Array.isArray(currentMembers)) {
    const mySvipMember = currentMembers.find(member =>
      String(member?.id ?? member?.userId ?? member?.profileId ?? "") === String(userId)
    );
    if (mySvipMember) showHukaSvipBikeEntry(mySvipMember);
  }

  roomKickedUsers = Array.isArray(data?.kickedUsers) ? data.kickedUsers : roomKickedUsers;
  roomJoinedHistory = Array.isArray(data?.joinedHistory) ? data.joinedHistory : roomJoinedHistory;
  roomAdminsDirectory = Array.isArray(data?.roomAdmins) ? data.roomAdmins : roomAdminsDirectory;
  renderMembers();
  renderSeats();
  if (!$("roomMembersModal")?.classList.contains("hidden")) renderRoomMemberDirectory();
});


socket.on("seats-update", seats => {
  currentSeats = seats || [];
  renderSeats();
});

socket.on("seat-locks-update", locks => {
  currentSeatLocks = Array.isArray(locks) ? locks : [];
  renderSeats();
});

socket.on("room-seat-invite", async invite => {
  if (!invite?.token) return;
  const accepted = window.confirm((invite.fromName || "Room Admin") + " ne aapko Seat " + invite.seat + " par invite kiya hai. Kya aap baithna chahte hain?");
  const result = await emitWithReply("room-seat-invite-response", {token:invite.token,accept:accepted});
  if (!result.ok) toast(result.message || "Invitation process nahi ho paya.");
  else toast(accepted ? "Aap Seat " + invite.seat + " par baith gaye." : "Invitation decline kar di.");
});

socket.on("room-seat-invite-result", data => {
  toast(data?.accepted ? (data.userName + " ne Seat " + data.seat + " accept ki.") : (data?.message || (data?.userName + " ne invitation decline ki.")));
});

socket.on("room-settings-update", settings => {
  updateRoomSettings(settings);

  if (settings.dp !== undefined) {
    currentSettings.dp = settings.dp || "";

    if ($("roomDpPreview")) {
      $("roomDpPreview").src = settings.dp || "";
    }

    if ($("roomHeaderDp")) {
      $("roomHeaderDp").src = settings.dp || "";
    }
     
    if (currentRoom) {
      currentRoom.dp = settings.dp || "";
    }
  }
});

socket.on("room-message", message => {
  appendChatMessage(message);
});

socket.on("system-message", message => {
  appendSystemMessage(message);
});

socket.on("chat-cleared", data => {
  $("chatMessages").innerHTML = "";

  appendSystemMessage(
    "Chat cleared by " + data.by
  );
});

socket.on("emoji-event", data => {
  showEmojiEvent(data);
});

function showRoomVisualEffect(effect, title, subtitle) {
  const styles = {
    golden: ["👑", "Golden Glow"],
    heart: ["💖", "Love Effect"],
    star: ["🌟", "Star Effect"],
    butterfly: ["🦋", "Butterfly Effect"],
    firework: ["🎆", "Firework Effect"]
  };
  const item = styles[String(effect || "")];
  if (!item) return;
  const root = document.querySelector(".room-app");
  if (!root) return;
  const overlay = document.createElement("div");
  overlay.className = "huka-room-visual-effect";
  const icon = document.createElement("div");
  icon.className = "huka-room-visual-effect-icon";
  icon.textContent = item[0];
  const heading = document.createElement("strong");
  heading.textContent = title || item[1];
  const detail = document.createElement("span");
  detail.textContent = subtitle || "";
  overlay.append(icon, heading, detail);
  root.appendChild(overlay);
  window.setTimeout(() => overlay.remove(), 2600);
}

socket.on("room-entry-effect", data => {
  if (!data || String(data.roomId) !== String(roomId)) return;
  showRoomVisualEffect(data.effect, "Room Entry", String(data.userName || "User") + " entered the room");
});

socket.on("gift-event", event => {
  // The server emits to the sender's room only; keep a client-side room guard too.
  if (event?.roomId && String(event.roomId) !== String(roomId)) return;
  showLiveGiftAnimation(event);
  if (event?.roomGiftEffect && event.roomGiftEffect !== "none") {
    showRoomVisualEffect(event.roomGiftEffect, "Gift Effect", String(event.senderName || "User") + " sent " + String(event.giftName || "a gift"));
  }
});

socket.on("gift-ranking", ranking => {
  updateGiftRanking(ranking);
});

// ROCKET EVENT LIVE RANKING
socket.on("rocket-ranking", ranking => {
  updateRocketRanking(ranking);
});

socket.on("rocket-progress-update", data => {
  updateRocketProgress(data);
});

socket.on("rocket-launch", data => {
  const level = Number(data?.level) || 1;
  const overlay = document.getElementById("rocketFlightOverlay");
  if (overlay) {
    overlay.classList.remove("active");
    void overlay.offsetWidth;
    overlay.classList.add("active");
    setTimeout(() => {
      overlay.classList.remove("active");
    }, 10100);
  }
  toast("🚀 Rocket Lv." + level + " launched!");
});

socket.on("rocket-rewards", data => {
  const rewards = Array.isArray(data?.rewards) ? data.rewards : [];
  const mine = rewards.find(item => String(item.userId) === String(userId || ""));
  if (!mine) return;

  const parts = [
    "+" + Number(mine.amount || 0).toLocaleString("en-IN") + " Coins"
  ];
  if (Number(mine.exp) > 0) {
    parts.push("+" + Number(mine.exp).toLocaleString("en-IN") + " EXP");
  }
  if (mine.frameId) parts.push("1-Day Frame");
  if (mine.entryId) parts.push("1-Day Entry");

  toast("🎉 Rocket reward: " + parts.join(" • "));
});

// ROOM TROPHY SCORE UPDATE
socket.on("room-trophy-update", data => {
  const el = document.getElementById("roomTrophyScore");

  if (!el) return;

  el.textContent = Number(data?.score || 0).toLocaleString("en-IN");
});

socket.on("profile-update", profile => {
  currentCoins = Number(profile.coins || 0);

  updateCoins();
});

socket.on("inbox-data", messages => {
  renderInbox(messages);
});

socket.on("new-dm", message => {
  privateChatHistory.push(message);
  if (activePrivateChat && getPrivateChatPeer(message) === activePrivateChat.id) {
    renderPrivateChatThread();
  } else {
    toast("New private message from " + (message.from || "Huka User"));
  }
  if (!$("inboxModal").classList.contains("hidden")) loadInbox();
});

socket.on("mic-update", data => {
  const member = currentMembers.find(
    item => item.socketId === data.socketId
  );

  if (member) {
    member.micOn = data.micOn;
    renderMembers();
    renderSeats();
  }
});

socket.on("force-mute", data => {
  if (data.muted) {
    disableMicrophone();
    toast("Admin ne microphone mute kar diya.");
  }
});

socket.on("kicked-from-room", data => {
  toast(data.message || "You were removed from room.");

  setTimeout(exitRoom, 1500);
});

socket.on("locked-seats-update", seats => {
  appendSystemMessage(
    "Seat lock settings updated."
  );
});

socket.on("room-admins-update", admins => {
  appendSystemMessage(
    "Room admin list updated."
  );
});

socket.on("youtube-link", event => {
  showYoutubeLink(event);
});

/* ==========================================
   WEBRTC SOCKET EVENTS
========================================== */

socket.on("voice-existing-peers", peerIds => {
  (peerIds || []).forEach(peerId => {
    const pc = createPeer(peerId);
      
     if (micStream) {
     makeOffer(peerId, pc);
    }
  });
});

socket.on("voice-peer-joined", data => {
  if (!data?.socketId) return;

  createPeer(data.socketId);
});

socket.on("voice-offer", data => {
  receiveOffer(data);
});

socket.on("voice-answer", data => {
  receiveAnswer(data);
});

socket.on("voice-ice", data => {
  receiveIce(data);
});

socket.on("voice-peer-left", data => {
  if (data?.socketId) {
    removePeer(data.socketId);
  }
});


/* ==========================================
   CLEANUP
========================================== */

window.addEventListener("beforeunload", () => {
  if (micStream) {
    micStream.getTracks().forEach(track => track.stop());
  }

  closeAllPeers();
});

/* ==========================================
   HUKA HALF-SCREEN MEMBER PROFILE
   FOLLOW / UNFOLLOW + LIVE COUNTS
========================================== */

let activeMemberProfileId = "";
let activeMemberProfileFollowing = false;
let memberProfileRequestToken = 0;

function isMemberSVIPActive(member) {
  const level = Number(member?.svipLevel || 0);
  const until = Number(member?.svipUntil || 0);

  return level >= 1 && level <= 11 && until > Date.now();
}

function setProfileText(id, value, fallback = "Not set") {
  const element = $(id);

  if (!element) return;

  const text =
    value === undefined || value === null || value === ""
      ? fallback
      : String(value);

  element.textContent = text;
}

/* ==========================================
   FOLLOW BUTTON
========================================== */

function ensureMemberFollowButton() {
  const panel = document.querySelector(
    ".member-profile-panel"
  );

  if (!panel) return null;

  let actions = $("memberProfileFollowActions");

  if (!actions) {
    actions = document.createElement("div");

    actions.id = "memberProfileFollowActions";

    actions.style.display = "flex";
    actions.style.justifyContent = "center";
    actions.style.width = "100%";
    actions.style.marginTop = "20px";

    const button = document.createElement("button");

    button.id = "memberProfileFollowButton";
    button.type = "button";

    button.style.width = "85%";
    button.style.maxWidth = "280px";
    button.style.padding = "13px 20px";
    button.style.border = "none";
    button.style.borderRadius = "25px";
    button.style.background =
      "linear-gradient(135deg,#9333ea,#ec4899)";
    button.style.color = "#fff";
    button.style.fontSize = "15px";
    button.style.fontWeight = "bold";
    button.style.cursor = "pointer";

    button.textContent = "Follow";

    button.addEventListener("click", toggleMemberFollow);

    actions.appendChild(button);

    const stats = panel.querySelector(
      ".member-profile-stats"
    );

    if (stats) {
      stats.insertAdjacentElement("afterend", actions);
    } else {
      panel.appendChild(actions);
    }
  }

  return $("memberProfileFollowButton");
}

function updateMemberFollowButton() {
  const button = ensureMemberFollowButton();
  const actions = $("memberProfileFollowActions");
  ensureMemberBlockButton();
   
  if (!button || !actions) return;

  // Apni profile par Follow button nahi dikhega.
  if (
    String(activeMemberProfileId) === String(userId)
  ) {
    actions.style.display = "none";
    return;
  }

  actions.style.display = "flex";

  button.disabled = false;

  button.textContent = activeMemberProfileFollowing
    ? "✓ Following"
    : "＋ Follow";

  button.style.background = activeMemberProfileFollowing
    ? "linear-gradient(135deg,#64748b,#475569)"
    : "linear-gradient(135deg,#9333ea,#ec4899)";
}

/* ==========================================
   BLOCK USER BUTTON
========================================== */

function ensureMemberBlockButton() {
  const actions = $("memberProfileFollowActions");

  if (!actions) return null;

  let button = $("memberProfileBlockButton");

  if (button) return button;

  actions.style.gap = "10px";
  actions.style.flexWrap = "wrap";

  const followButton = $("memberProfileFollowButton");

  if (followButton) {
    followButton.style.width = "48%";
  }

  button = document.createElement("button");

  button.id = "memberProfileBlockButton";
  button.type = "button";
  button.textContent = "🚫 Block";

  button.style.cssText = `
    width:48%;
    padding:13px 10px;
    border:0;
    border-radius:25px;
    background:linear-gradient(135deg,#ef4444,#be123c);
    color:white;
    font-size:15px;
    font-weight:bold;
    cursor:pointer;
  `;

  button.addEventListener("click", toggleMemberBlock);

  actions.appendChild(button);

  return button;
}

async function toggleMemberBlock() {
  if (!activeMemberProfileId) return;

  if (String(activeMemberProfileId) === String(userId)) {
    return;
  }

  const button = $("memberProfileBlockButton");

  if (!button || button.disabled) return;

  if (!confirm("Kya aap is user ko block karna chahte hain?")) {
    return;
  }

  button.disabled = true;
  button.textContent = "Please wait...";

  const result = await emitWithReply("block-user", {
    userId: activeMemberProfileId
  });

  if (result.ok) {
    button.textContent = "✓ Blocked";
    toast("User Blocked Users list mein add ho gaya.");
  } else {
    button.disabled = false;
    button.textContent = "🚫 Block";
    toast(result.message || result.error || "Block nahi hua.");
  }
}

/* ==========================================
   FOLLOW / UNFOLLOW ACTION
========================================== */

async function toggleMemberFollow() {
  if (!activeMemberProfileId) return;

  if (
    String(activeMemberProfileId) === String(userId)
  ) {
    return;
  }

  const button = ensureMemberFollowButton();

  if (!button || button.disabled) return;

  button.disabled = true;
  button.textContent = "Please wait...";

  const result = await emitWithReply("follow-user", {
    userId: activeMemberProfileId
  });

  if (!result.ok) {
    button.disabled = false;

    updateMemberFollowButton();

    toast(result.message || result.error || "Follow failed.");

    return;
  }

  activeMemberProfileFollowing = Boolean(
    result.following
  );

  setProfileText(
    "memberProfileFollowers",
    result.followersCount ?? 0,
    "0"
  );

  setProfileText(
    "memberProfileFollowing",
    result.followingCount ?? 0,
    "0"
  );

  updateMemberFollowButton();

  toast(
    activeMemberProfileFollowing
      ? "You are now following this user."
      : "You unfollowed this user."
  );
}

/* ==========================================
   MINI PROFILE ROOM ACTIONS
========================================== */
function countryFlagEmoji(profile) {
  const direct=String(profile?.countryCode||profile?.country_code||"").trim().toUpperCase();
  const country=String(profile?.country||"").trim().toLowerCase();
  const known={india:"IN","united states":"US","usa":"US","united kingdom":"GB","uk":"GB","nepal":"NP","bangladesh":"BD","pakistan":"PK","sri lanka":"LK","uae":"AE","united arab emirates":"AE","canada":"CA","australia":"AU","japan":"JP","china":"CN","france":"FR","germany":"DE","italy":"IT","brazil":"BR","russia":"RU"};
  const code=/^[A-Z]{2}$/.test(direct)?direct:(known[country]||"");
  return code ? String.fromCodePoint(...[...code].map(ch=>127397+ch.charCodeAt(0))) : "";
}

function renderMiniProfileIdentity(profile) {
  const gender=String(profile?.gender||"").toLowerCase();
  const genderIcon=gender==="male"?"♂":gender==="female"?"♀":gender==="other"?"⚧":"";
  const genderNode=$("memberProfileGenderIcon");
  if(genderNode) genderNode.textContent=genderIcon ? genderIcon+" "+(profile.gender||"") : "";
  const level=Math.max(1,Math.min(100,Number(profile?.level)||1));
  const levelNode=$("memberProfileLevel");
  if(levelNode) levelNode.textContent="⭐ Level "+level;
  const countryNode=$("memberProfileCountry");
  if(countryNode){
    const flag=countryFlagEmoji(profile);
    const country=String(profile?.country||"").trim();
    countryNode.textContent=[flag,country||"Not set"].filter(Boolean).join(" ");
  }
  const medalsNode=$("memberProfileMedals");
  if(medalsNode){
    medalsNode.replaceChildren();
    const medals=Array.isArray(profile?.medals)?profile.medals.filter(item=>item&&item.earned):[];
    medals.slice(0,8).forEach(medal=>{
      const chip=document.createElement("span");
      chip.className="member-profile-medal";
      chip.textContent=[medal.icon||"🏅",medal.name||"Medal"].join(" ");
      chip.title=medal.description||medal.name||"Achievement medal";
      medalsNode.appendChild(chip);
    });
    if(!medals.length){
      const empty=document.createElement("span");empty.className="member-profile-medal locked";empty.textContent="🏅 No medals yet";medalsNode.appendChild(empty);
    }
  }
  const copy=$("memberProfileCopyId");
  if(copy){
    const displayId=String(profile?.displayId||profile?.id||"");
    copy.onclick=async()=>{
      if(!displayId || displayId==="Huka User"){toast("Huka ID is hidden.");return;}
      try{await navigator.clipboard.writeText(displayId);toast("Huka ID copied.");}
      catch(error){toast("Copy unavailable on this browser.");}
    };
  }
}

function isCurrentRoomOwnerOrAdmin() {
  if (!currentRoom) return false;
  const me=currentMembers.find(item=>String(item.id)===String(userId));
  return String(currentRoom.ownerId)===String(userId) || Boolean(me&&(me.isOwner||me.isAdmin));
}
function isCurrentRoomOwner() {
  return Boolean(currentRoom && String(currentRoom.ownerId) === String(userId));
}

function ensureMiniProfileOwnerMenu(member) {
  const panel=document.querySelector(".member-profile-panel");
  if(!panel) return;
  let button=$("memberProfileOwnerMenuButton");
  let menu=$("memberProfileOwnerMenu");
  if(!isCurrentRoomOwner() || !member || String(member.id)===String(userId) ||
     !currentMembers.some(item=>String(item.id)===String(member.id))) {
    button?.remove(); menu?.remove(); return;
  }
  if(!button) {
    if(getComputedStyle(panel).position==="static") panel.style.position="relative";
    button=document.createElement("button");
    button.id="memberProfileOwnerMenuButton"; button.type="button"; button.textContent="⋮";
    button.setAttribute("aria-label","Room Owner actions");
    button.style.cssText="position:absolute;top:56px;right:12px;width:38px;height:38px;border:0;border-radius:50%;background:#173d79;color:#fff;font-size:25px;font-weight:700;cursor:pointer;z-index:5";
    panel.appendChild(button);
    button.addEventListener("click",event=>{
      event.stopPropagation();
      const current=$("memberProfileOwnerMenu");
      if(current) current.remove(); else buildOwnerMenu(member,button);
    });
  }
  if(menu) menu.remove();
}

function buildOwnerMenu(member,button) {
  const panel=document.querySelector(".member-profile-panel");
  if(!panel || !isCurrentRoomOwner()) return;
  const menu=document.createElement("div"); menu.id="memberProfileOwnerMenu";
  menu.style.cssText="position:absolute;top:98px;right:12px;z-index:6;min-width:190px;padding:8px;background:#0b1d46;border:1px solid #5576c5;border-radius:12px;box-shadow:0 12px 30px #0008;display:grid;gap:6px";
  const isAdminTarget=roomAdminsDirectory.some(entry=>String(entry.userId)===String(member.id) && !entry.isOwner) || currentMembers.some(x=>String(x.id)===String(member.id)&&x.isAdmin);
  const action=(label,eventName,success,confirmText,disabled=false)=>{
    const b=document.createElement("button"); b.type="button"; b.textContent=label; b.disabled=disabled;
    b.style.cssText="width:100%;padding:10px;border:0;border-radius:8px;background:"+(disabled?"#475569":"#173d79")+";color:#fff;text-align:left;font-weight:700;cursor:"+(disabled?"not-allowed":"pointer")+";opacity:"+(disabled?".55":"1");
    b.addEventListener("click",async()=>{
      if(!isCurrentRoomOwner()){toast("Only the Room Owner can do this.");menu.remove();return;}
      if(confirmText && !confirm(confirmText)) return;
      b.disabled=true;
      const result=await emitWithReply(eventName,{userId:String(member.id)});
      toast(result.ok?success:(result.message||result.error||"Action nahi hui."));
      menu.remove();
      if(result.ok) ensureMiniProfileOwnerMenu({...member});
    });
    menu.appendChild(b);
  };
  action("Add Admin","add-room-admin","Admin added.","Is member ko Room Admin banana hai?",isAdminTarget);
  action("Remove Admin","remove-room-admin","Admin removed.","Is member ko Admin se hatana hai?",!isAdminTarget);
  action("Kick Member","kick-member","Member removed from room.","Is member ko room se kick karna hai?");
  action("Force Mute","force-mute","Member muted.","Is member ka mic mute karna hai?");
  const close=document.createElement("button");close.type="button";close.textContent="Cancel";
  close.style.cssText="padding:9px;border:0;border-radius:8px;background:#334155;color:#fff;cursor:pointer";
  close.addEventListener("click",()=>menu.remove());menu.appendChild(close);
  panel.appendChild(menu);
  button?.setAttribute("aria-expanded","true");
}

function ensureMiniProfileRoomActions(member) {
  const panel=document.querySelector(".member-profile-panel");
  if(!panel) return;
  const followButton=ensureMemberFollowButton();
  const followActions=$("memberProfileFollowActions");
  let actions=$("memberProfileRoomActions");
  if(!actions){
    actions=document.createElement("div");
    actions.id="memberProfileRoomActions";
    actions.style.cssText="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;width:100%;margin-top:14px";
    if(followActions) followActions.insertAdjacentElement("afterend",actions);
    else panel.appendChild(actions);
  }
  actions.replaceChildren();
  if(followButton){
    followButton.style.width="100%";
    followButton.style.maxWidth="none";
    followButton.style.margin="0";
    followButton.style.padding="10px 3px";
    followButton.style.fontSize="clamp(10px,2.8vw,13px)";
    followButton.style.whiteSpace="nowrap";
    actions.appendChild(followButton);
  }
  // Keep the existing Block action separate; the requested four primary actions stay on one row.
  if(followActions){
    followActions.style.display="flex";
    followActions.style.justifyContent="flex-end";
    followActions.style.width="100%";
    followActions.style.marginTop="8px";
  }
  let seatActions=$("memberProfileSeatActions");
  if(!seatActions){
    seatActions=document.createElement("div");
    seatActions.id="memberProfileSeatActions";
    seatActions.style.cssText="display:none;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;width:100%;margin-top:8px";
    actions.insertAdjacentElement("afterend",seatActions);
  }
  seatActions.replaceChildren();
  let inviteActions=$("memberProfileInviteActions");
  if(!inviteActions){
    inviteActions=document.createElement("div");
    inviteActions.id="memberProfileInviteActions";
    inviteActions.style.cssText="display:none;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;width:100%;margin-top:8px";
    seatActions.insertAdjacentElement("afterend",inviteActions);
  }
  inviteActions.replaceChildren();
  ensureMiniProfileOwnerMenu(member);
  document.getElementById("memberProfileSeatInvitePicker")?.remove();
  if(!member || String(member.id)===String(userId)){
    actions.style.display="none";
    seatActions.style.display="none";
    inviteActions.style.display="none";
    return;
  }
  actions.style.display="grid";
  const add=(row,label,handler,color="#173d79")=>{
    const button=document.createElement("button");
    button.type="button";
    button.textContent=label;
    button.style.cssText="min-width:0;width:100%;padding:10px 3px;border:0;border-radius:12px;background:"+color+";color:#fff;font-size:clamp(10px,2.8vw,13px);font-weight:700;white-space:nowrap;cursor:pointer";
    button.addEventListener("click",handler);
    row.appendChild(button);
    return button;
  };
  add(actions,"Private Chat",()=>openPrivateChat(member));
  add(actions,"@ Mention",()=>{
    const input=$("chatInput");
    if(input){input.value=(input.value?input.value+" ":"")+"@"+(member.name||"User")+" ";input.focus();}
    else toast("Chat input nahi mila.");
  });
  add(actions,"Gift",()=>{
    openGiftPanel();
    selectedGiftReceiver=String(member.id);
    updateGiftReceivers();
  });

  const isRoomStaff=isCurrentRoomOwnerOrAdmin() && currentMembers.some(item=>String(item.id)===String(member.id));
  const seatIndex=(currentSeats||[]).findIndex(seat=>{
    if(!seat)return false;
    if(String(seat.userId??seat.id??"")===String(member.id))return true;
    const occupant=currentMembers.find(item=>String(item.socketId||"")===String(seat.socketId||""));
    return Boolean(occupant&&String(occupant.id)===String(member.id));
  });
  if(!isRoomStaff){
    seatActions.style.display="none";
    inviteActions.style.display="none";
    return;
  }
  if(seatIndex<0){
    seatActions.style.display="none";
    inviteActions.style.display="grid";
    const freeSeats=(currentSeats||[]).map((seat,index)=>({seat,index})).filter(({seat,index})=>
      !seat && currentSeatLocks?.[index]!==true
    );
    if(freeSeats.length){
      freeSeats.forEach(({index})=>{
        add(inviteActions,"Invite · Mic "+(index+1),async()=>{
          const result=await emitWithReply("room-seat-invite",{seat:index+1,userId:String(member.id)});
          toast(result.ok?"Seat invitation sent.":(result.message||"Invite nahi bheja gaya."));
        },"#315b91");
      });
    }else{
      const empty=document.createElement("div");
      empty.textContent="No empty unlocked seat available.";
      empty.style.cssText="grid-column:1/-1;color:#cbd5e1;font-size:12px;padding:8px";
      inviteActions.appendChild(empty);
    }
    add(inviteActions,"Kick out",async()=>{
      if(!confirm((member.name||"User")+" ko poore room se kick karna hai?"))return;
      const result=await emitWithReply("kick-member",{userId:String(member.id)});
      toast(result.ok?"User room se kick ho gaya.":(result.message||"Kick nahi hua."));
      if(result.ok)closeMemberProfile();
    },"#a52b43");
    return;
  }

  inviteActions.style.display="none";
  seatActions.style.display="grid";
  const seatNumber=seatIndex+1;
  const occupant=currentMembers.find(item=>String(item.id)===String(member.id))||member;
  let isMuted=occupant.moderationMuted===true;
  const muteButton=add(seatActions,isMuted?"Unmute":"Mute",async()=>{
    const nextMuted=!isMuted;
    const result=await emitWithReply("room-seat-mic",{seat:seatNumber,muted:nextMuted});
    if(result.ok){
      isMuted=nextMuted;
      muteButton.textContent=isMuted?"Unmute":"Mute";
      occupant.moderationMuted=isMuted;
    }
    toast(result.ok?(nextMuted?"User muted.":"Mic restriction removed; user must turn their mic on."):(result.message||"Mic control failed."));
  },isMuted?"#475569":"#9a5b16");
  add(seatActions,"Leave",async()=>{
    if(!confirm((member.name||"User")+" ko Mic Seat se hatana hai?"))return;
    const result=await emitWithReply("room-seat-leave",{userId:String(member.id)});
    toast(result.ok?"User seat se hata diya gaya.":(result.message||"Seat se nahi hata."));
    if(result.ok){seatActions.style.display="none";renderSeats();}
  },"#475569");
  let locked=currentSeatLocks?.[seatIndex]===true;
  const lockButton=add(seatActions,locked?"Unlock":"Lock",async()=>{
    const nextLocked=!locked;
    const result=await emitWithReply("room-seat-lock",{seat:seatNumber,locked:nextLocked});
    if(result.ok){
      locked=nextLocked;
      lockButton.textContent=locked?"Unlock":"Lock";
      currentSeatLocks[seatIndex]=locked;
    }
    toast(result.ok?(nextLocked?"Seat locked.":"Seat unlocked."):(result.message||"Lock update failed."));
  },"#315b91");
  add(seatActions,"Kick out",async()=>{
    if(!confirm((member.name||"User")+" ko poore room se kick karna hai?"))return;
    const result=await emitWithReply("kick-member",{userId:String(member.id)});
    toast(result.ok?"User room se kick ho gaya.":(result.message||"Kick nahi hua."));
    if(result.ok)closeMemberProfile();
  },"#a52b43");
}

/* ==========================================
   OPEN MEMBER PROFILE
========================================== */

async function openMemberProfile(member) {
  hideModal("giftModal");
   
  if (!member) return;

  const overlay = $("memberProfileOverlay");
  const avatar = $("memberProfileAvatar");
  const avatarWrap = $("memberProfileAvatarWrap");
  const badge = $("memberProfileBadge");

  if (!overlay || !avatar || !avatarWrap) {
    toast("Profile popup HTML nahi mila.");
    return;
  }

  const targetId = String(member.id || "");

  if (!targetId) {
    toast("Member ID missing.");
    return;
  }

  activeMemberProfileId = targetId;
  ensureMiniProfileRoomActions(member);

  const requestToken = ++memberProfileRequestToken;

  const level = Number(member.svipLevel || 0);
  const activeSVIP = isMemberSVIPActive(member);

  // Avatar
  if (member.avatar) {
    avatar.src = member.avatar;
  } else {
    avatar.removeAttribute("src");
  }

  avatar.onerror = () => {
    avatar.removeAttribute("src");
    avatar.alt = "👤";
  };

  // SVIP border
  avatarWrap.className = "member-profile-avatar-wrap";

  if (activeSVIP) {
    avatarWrap.classList.add(`svip-glow-${level}`);
  }

  // Name and ID
  setProfileText(
    "memberProfileName",
    member.name,
    "Huka User"
  );

  setProfileText(
    "memberProfileId",
    `ID: ${member.displayId || (String(targetId) === "100001" ? "100" : targetId)}`,
    "ID: —"
  );

  // SVIP badge
  if (badge) {
    if (activeSVIP) {
      badge.textContent = `👑 SVIP ${level}`;
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }
  }

  // Initial member information
  setProfileText(
    "memberProfileBio",
    member.bio,
    "No bio added"
  );

  setProfileText("memberProfileCountry", member.country);
  renderMiniProfileIdentity(member);

  setProfileText(
    "memberProfileGender",
    member.gender
  );

  setProfileText(
    "memberProfileAge",
    member.age
  );

  setProfileText(
    "memberProfileFollowers",
    member.followersCount ?? 0,
    "0"
  );

  setProfileText(
    "memberProfileFollowing",
    member.followingCount ??
      (Array.isArray(member.following)
        ? member.following.length
        : 0),
    "0"
  );

  setProfileText(
    "memberProfileVisitors",
    member.visitors ?? member.visitorCount ?? 0,
    "0"
  );

  overlay.classList.remove("hidden");
  document.body.style.overflow = "hidden";

  const followButton = ensureMemberFollowButton();

  if (followButton) {
    followButton.disabled = true;
    followButton.textContent = "Loading...";
  }

  updateMemberFollowButton();

  // Fetch latest saved profile from server.
  const response = await emitWithReply("get-profile", {
    userId: targetId
  });

  // Ignore an older request if another profile was opened.
  if (
    requestToken !== memberProfileRequestToken ||
    activeMemberProfileId !== targetId
  ) {
    return;
  }

  if (!response.ok || !response.profile) {
    updateMemberFollowButton();

    toast(
      response.message ||
      response.error ||
      "Profile load nahi hua."
    );

    return;
  }

  const profile = response.profile;

  // Fresh profile information
  setProfileText(
    "memberProfileName",
    profile.name || member.name,
    "Huka User"
  );

  setProfileText(
    "memberProfileId",
    `ID: ${profile.displayId || (String(profile.id || targetId) === "100001" ? "100" : (profile.id || targetId))}`,
    "ID: —"
  );

  setProfileText(
    "memberProfileBio",
    profile.bio,
    "No bio added"
  );

  setProfileText("memberProfileCountry", profile.country);
  renderMiniProfileIdentity({...member,...profile,id:targetId});

  setProfileText(
    "memberProfileGender",
    profile.gender
  );

  setProfileText(
    "memberProfileAge",
    profile.age
  );

  setProfileText(
    "memberProfileFollowers",
    profile.followersCount ?? 0,
    "0"
  );

  setProfileText(
    "memberProfileFollowing",
    profile.followingCount ??
      (Array.isArray(profile.following)
        ? profile.following.length
        : 0),
    "0"
  );

  setProfileText(
    "memberProfileVisitors",
    profile.visitors ?? profile.visitorCount ?? 0,
    "0"
  );

  activeMemberProfileFollowing = Boolean(
    profile.isFollowing
  );

  ensureMiniProfileRoomActions({...member,...profile,id:targetId});
  updateMemberFollowButton();
}

/* ==========================================
   CLOSE PROFILE
========================================== */

function closeMemberProfile() {
  const overlay = $("memberProfileOverlay");

  if (overlay) {
    overlay.classList.add("hidden");
  }

  activeMemberProfileId = "";
  memberProfileRequestToken++;

  document.body.style.overflow = "";
}

window.closeMemberProfile = closeMemberProfile;

/* ==========================================
   LIVE FOLLOW COUNT UPDATES
========================================== */

socket.on("profile-follow-update", data => {
  if (!data || !data.profileId) return;

  if (
    String(data.profileId) !==
    String(activeMemberProfileId)
  ) {
    return;
  }

  if (data.followersCount !== undefined) {
    setProfileText(
      "memberProfileFollowers",
      data.followersCount,
      "0"
    );
  }

  if (data.followingCount !== undefined) {
    setProfileText(
      "memberProfileFollowing",
      data.followingCount,
      "0"
    );
  }
});

/* ==========================================
   CLOSE POPUP EVENTS
========================================== */

document.addEventListener("click", event => {
  const overlay = $("memberProfileOverlay");

  if (overlay && event.target === overlay) {
    closeMemberProfile();
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeMemberProfile();
  }
});

/* =====================================
   BOUNTY HUNTER - PAGE CONTROLS
===================================== */

function openBountyHunter() {
  const page = $("bountyHunterPage");
  if (!page) {
    toast("Bounty Hunter page nahi mila.");
    return;
  }
  page.classList.remove("hidden");
  page.scrollTop = 0;
  loadBountyHunter();
}

/* LOAD DAILY TASKS */

async function loadBountyHunter() {
  const result = await emitWithReply("get-bounty-hunter", {});

  if (!result || !result.ok) {
    toast(result?.message || "Unable to load tasks.");
    return;
  }

  renderBountyTasks(result.tasks || [], "bountyDailyTasks");

  renderBountyTasks(result.specialTasks || [], "bountySpecialTasks");
   
  renderBountyHistory(result.history || []);
  }

/* RENDER TASK CARDS */

function renderBountyTasks(tasks, containerId = "bountyDailyTasks") {
  const container = $(containerId);
  if (!container) return;

  container.innerHTML = "";

  tasks.forEach(task => {
    const progress = Math.min(
      Number(task.progress) || 0,
      Number(task.target) || 1
    );

    const percent = Math.min(
      100,
      (progress / task.target) * 100
    );

    const card = document.createElement("div");
    card.className = "bounty-task-card";

    const title = document.createElement("h3");
    title.textContent = task.name;

    const reward = document.createElement("p");
    reward.textContent = `🪙 ${task.reward.toLocaleString("en-IN")} Coins`;

    const progressText = document.createElement("p");
    progressText.textContent = `Progress: ${progress}/${task.target}`;

    const bar = document.createElement("div");
    bar.className = "bounty-progress";

    const fill = document.createElement("div");
    fill.className = "bounty-progress-fill";
    fill.style.width = percent + "%";

    bar.appendChild(fill);

const claim = document.createElement("button");
claim.className = "bounty-claim-btn";

claim.textContent = task.claimed
  ? "Claimed"
  : task.completed
    ? "Claim Reward"
    : "In Progress";

claim.disabled = !task.completed || task.claimed;

claim.addEventListener("click", async () => {

  const isSpecial = containerId === "bountySpecialTasks";

  const response = await emitWithReply(
    isSpecial
      ? "claim-bounty-special-task"
      : "claim-bounty-task",
    { taskId: task.id }
  );

  toast(
    response?.ok
      ? `🎉 ${response.reward.toLocaleString("en-IN")} Coins received!`
      : response?.message || "Claim failed."
  );

  if (response?.ok) {
    loadBountyHunter();
  }
});

    card.append(title, reward, progressText, bar, claim);
    container.appendChild(card);
  });
}

/* BOUNTY HUNTER TAB SWITCH */

document.querySelectorAll("[data-bounty-tab]").forEach(button => {
  button.addEventListener("click", () => {

    document.querySelectorAll("[data-bounty-tab]").forEach(btn => {
      btn.classList.remove("active");
    });

    button.classList.add("active");

    const tab = button.dataset.bountyTab;

    $("bountyDailyTasks").classList.toggle("hidden", tab !== "daily");
    $("bountySpecialTasks").classList.toggle("hidden", tab !== "special");
    $("bountyHistory").classList.toggle("hidden", tab !== "history");

  });
});

// UPDATE ROCKET EVENT TOP 3
function updateRocketRanking(ranking) {
  [1, 2, 3].forEach((position, index) => {
    const user = ranking?.[index];

    const name = $(`rocketTop${position}Name`);
    const avatar = $(`rocketTop${position}Avatar`);
    const score = $(`rocketTop${position}Score`);

    if (name) {
      name.textContent = user?.name || `Top ${position}`;
    }

    if (avatar) {
      avatar.src = user?.avatar || "";
      avatar.style.display = user?.avatar ? "block" : "none";
    }

    if (score) {
      score.textContent = user
        ? Number(user.points || 0).toLocaleString("en-IN")
        : "0";
    }
  });
}

function updateRocketProgress(data) {
  const points = Number(data?.points) || 0;
  const level = Number(
    document.getElementById("rocketSelectedLevel")?.textContent.replace("Lv.", "")
  ) || 1;

  const limits = [100000, 170000, 250000, 400000, 700000];
  const target = limits[level - 1];
  const percent = Math.min(100, (points / target) * 100);

  const fill = document.getElementById("rocketProgressFill");
  const text = document.getElementById("rocketProgressText");

  if (fill) fill.style.height = percent + "%";
  if (text) text.textContent = Math.floor(percent) + "%";
}


/* ==========================================
   ROOM MUSIC PLAYER
========================================== */

function canControlRoomMusic() {
  if (!currentRoom) return false;
  if (String(currentRoom.ownerId) === String(userId)) return true;
  const me = (currentMembers || []).find(member => String(member.id) === String(userId));
  return Boolean(me && (me.isOwner || me.isAdmin));
}

function renderRoomMusicPlaylist() {
  const list = $("roomMusicPlaylist");
  const adminControls = $("roomMusicAdminControls");
  if (!list) return;

  const allowed = canControlRoomMusic();
  if (adminControls) adminControls.classList.toggle("hidden", !allowed);
  list.innerHTML = "";

  if (!roomMusicPlaylist.length) {
    list.textContent = "No songs added yet.";
    return;
  }

  roomMusicPlaylist.forEach(song => {
    const row = document.createElement("div");
    row.className = "room-music-song" +
      (roomMusicState.songId === song.id && roomMusicState.status !== "stopped" ? " active" : "");

    const info = document.createElement("div");
    info.className = "room-music-song-info";
    const title = document.createElement("b");
    title.textContent = song.name || "Room Song";
    const added = document.createElement("small");
    added.textContent = "Added by " + (song.addedByName || "Room Admin");
    info.append(title, added);
    row.appendChild(info);

    if (allowed) {
      const play = document.createElement("button");
      play.type = "button";
      play.textContent = roomMusicState.songId === song.id && roomMusicState.status === "playing" ? "Playing" : "▶ Play";
      play.disabled = roomMusicState.songId === song.id && roomMusicState.status === "playing";
      play.addEventListener("click", async () => {
        const result = await emitWithReply("room-music-play", { songId: song.id });
        if (!result.ok) toast(result.message || "Music start nahi hua.");
      });
      row.appendChild(play);
    } else if (roomMusicState.songId === song.id && roomMusicState.status === "playing") {
      const now = document.createElement("small");
      now.textContent = "▶ Now Playing";
      row.appendChild(now);
    }
    list.appendChild(row);
  });
}

async function uploadRoomMusic() {
  if (!canControlRoomMusic()) {
    toast("Only Room Owner/Admin can upload music.");
    return;
  }
  const input = $("roomMusicFile");
  const file = input?.files?.[0];
  if (!file) return toast("Pehle offline song select karo.");
  if (file.size > 15 * 1024 * 1024) return toast("Song 15 MB se chhota hona chahiye.");

  const extension = (file.name.split(".").pop() || "").toLowerCase();
  const mimeFallback = {
    mp3:"audio/mpeg", m4a:"audio/mp4", aac:"audio/aac",
    wav:"audio/wav", ogg:"audio/ogg", webm:"audio/webm"
  };
  const mime = file.type || mimeFallback[extension];
  if (!mime) return toast("MP3, M4A, AAC, WAV, OGG ya WEBM song select karo.");

  const button = $("uploadRoomMusicButton");
  button.disabled = true;
  button.textContent = "Uploading...";
  try {
    const response = await fetch("/api/room-music/upload", {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Audio-Type": mime,
        "X-Room-Id": roomId,
        "X-Socket-Id": socket.id,
        "X-Song-Name": encodeURIComponent(file.name.replace(/\.[^.]+$/, ""))
      },
      body: file
    });
    const result = await response.json();
    if (!response.ok || !result.ok) {
      toast(result.message || "Song upload nahi hua.");
      return;
    }
    input.value = "";
    toast("🎵 Song room playlist mein add ho gaya.");
  } catch (error) {
    console.error("Room music upload:", error);
    toast("Upload failed. Dobara try karo.");
  } finally {
    button.disabled = false;
    button.textContent = "＋ Upload Song";
  }
}

function applyRoomMusicState(state) {
  if (!state) return;
  roomMusicState = state;
  const audio = $("roomMusicAudio");
  const status = $("roomMusicStatus");
  const enable = $("enableRoomMusicButton");
  if (!audio || !status) return;

  const song = roomMusicPlaylist.find(item => item.id === state.songId);
  if (state.status === "stopped" || !song) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    roomMusicSource = "";
    status.textContent = "No music playing";
    enable?.classList.add("hidden");
    renderRoomMusicPlaylist();
    return;
  }

  status.textContent = (state.status === "playing" ? "🎶 Now Playing: " : "⏸ Paused: ") + (song.name || "Room Song");
  const sourceChanged = roomMusicSource !== song.url;
  if (sourceChanged) {
    roomMusicSource = song.url;
    audio.src = song.url;
    audio.load();
  }

  const seekAndPlay = () => {
    const offset = state.status === "playing"
      ? Math.max(0, (Date.now() - Number(state.startedAt || Date.now())) / 1000)
      : Math.max(0, Number(state.currentTime) || 0);
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = Math.min(offset, Math.max(0, audio.duration - 0.25));
    }
    if (state.status === "playing") {
      const promise = audio.play();
      if (promise && promise.catch) {
        promise.then(() => enable?.classList.add("hidden"))
          .catch(() => enable?.classList.remove("hidden"));
      }
    } else {
      audio.pause();
      enable?.classList.add("hidden");
    }
  };

  if (audio.readyState >= 1 && sourceChanged === false) {
    seekAndPlay();
  } else {
    audio.addEventListener("loadedmetadata", seekAndPlay, { once: true });
  }
  renderRoomMusicPlaylist();
}


/* ONLINE SONG: official YouTube embed runs separately on each member device. */
function extractRoomYouTubeId(value) {
  try {
    const url = new URL(String(value || "").trim());
    const hosts = ["youtube.com","www.youtube.com","m.youtube.com","music.youtube.com","youtu.be","www.youtu.be"];
    if (url.protocol !== "https:" || !hosts.includes(url.hostname)) return "";
    let id = "";
    if (url.hostname.includes("youtu.be")) id = url.pathname.split("/").filter(Boolean)[0] || "";
    else if (url.pathname === "/watch") id = url.searchParams.get("v") || "";
    else { const p=url.pathname.split("/").filter(Boolean); if(["embed","shorts","live"].includes(p[0])) id=p[1]||""; }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
  } catch { return ""; }
}
function loadRoomYouTubeApi() {
  if (window.YT?.Player) return createRoomYouTubePlayer();
  if (roomYoutubeApiLoading) return;
  roomYoutubeApiLoading = true;
  const oldReady = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => { if(typeof oldReady==="function") oldReady(); createRoomYouTubePlayer(); };
  const script=document.createElement("script"); script.src="https://www.youtube.com/iframe_api"; script.async=true; document.head.appendChild(script);
}
function createRoomYouTubePlayer() {
  if(roomYoutubePlayer || !window.YT?.Player || !$("roomOnlineYoutubePlayer")) return;
  roomYoutubePlayer=new YT.Player("roomOnlineYoutubePlayer",{
    width:"100%",height:"220",videoId:"",
    playerVars:{controls:1,fs:canControlRoomMusic()?1:0,playsinline:1,rel:0,enablejsapi:1,origin:location.origin},
    events:{
      onReady:()=>{roomYoutubePlayerReady=true;applyRoomOnlineMusicState(roomOnlineMusicState);},
      onError:()=>{$("roomOnlineMusicStatus").textContent="This YouTube video cannot be played here.";},
      onAutoplayBlocked:()=> $("enableRoomOnlineMusicButton")?.classList.remove("hidden")
    }
  });
}
function roomOnlineMusicOffsetSeconds(state = roomOnlineMusicState) {
  if (state?.status !== "playing") return Math.max(0, Number(state?.currentTime) || 0);
  return Math.max(0, (Date.now() - Number(state.startedAt || Date.now())) / 1000);
}
function applyRoomOnlineMusicState(state) {
  if(!state)return; roomOnlineMusicState=state;
  const wrap=$("roomOnlineYoutubeWrap"), status=$("roomOnlineMusicStatus"), enable=$("enableRoomOnlineMusicButton");
  if(!wrap||!status)return;
  if(state.status==="stopped"||!state.videoId){
    wrap.classList.add("hidden");status.textContent="No online song shared";enable?.classList.add("hidden");
    if(roomYoutubePlayerReady)roomYoutubePlayer.stopVideo();
    roomYoutubeLoadedVideoId="";
    roomOnlineMusicLastModalVideoId="";
    roomYoutubeLastStartedAt=0;
    roomYoutubeNeedsResync=true;
    setRoomYoutubeMiniMode(false);
    return;
  }
  wrap.classList.remove("hidden");
  if(roomOnlineMusicLastModalVideoId!==state.videoId){
    roomOnlineMusicLastModalVideoId=state.videoId;
    if (canControlRoomMusic()) showModal("musicModal");
    else setRoomYoutubeMiniMode(true);
  }
  status.textContent="Online song shared by "+(state.sharedBy||"Room Admin")+(state.status==="paused"?" · Paused":state.status==="playing"?" · Playing":" · Ready");
  loadRoomYouTubeApi(); if(!roomYoutubePlayerReady)return;
  const offset = roomOnlineMusicOffsetSeconds(state);
  if(roomYoutubeLoadedVideoId!==state.videoId){
    roomYoutubeLoadedVideoId=state.videoId;
    roomYoutubePlayer.cueVideoById({videoId:state.videoId,startSeconds:offset});
    roomYoutubeLastStartedAt=Number(state.startedAt)||0;
    roomYoutubeNeedsResync=true;
  }
  const musicModalVisible=!$("musicModal")?.classList.contains("hidden");
  if(state.status==="playing"){
    if(roomYoutubeNeedsResync||roomYoutubeLastStartedAt!==(Number(state.startedAt)||0)){
      roomYoutubePlayer.seekTo(offset,true);
      roomYoutubeLastStartedAt=Number(state.startedAt)||0;
      roomYoutubeNeedsResync=false;
    }
    roomYoutubePlayer.playVideo();
    if(!musicModalVisible) setRoomYoutubeMiniMode(true);
    enable?.classList.remove("hidden");
  } else if(state.status==="paused"){
    roomYoutubePlayer.pauseVideo();
    roomYoutubeNeedsResync=true;
    enable?.classList.add("hidden");
    if(!musicModalVisible) setRoomYoutubeMiniMode(true);
  } else enable?.classList.remove("hidden");
}
$("shareRoomOnlineMusicButton")?.addEventListener("click",async()=>{
  if(!canControlRoomMusic())return toast("Only Room Owner/Admin can share online songs.");
  const url=$("roomOnlineMusicUrl")?.value.trim();if(!extractRoomYouTubeId(url))return toast("Valid YouTube song/video link paste karo.");
  const r=await emitWithReply("room-online-music-share",{url});if(!r.ok)return toast(r.message||"Online song share nahi hua.");
  $("roomOnlineMusicUrl").value="";toast("Online song room mein share ho gaya. Members Tap to listen kar sakte hain.");
});
$("playRoomOnlineMusicButton")?.addEventListener("click",async()=>{const r=await emitWithReply("room-online-music-play");if(!r.ok)toast(r.message||"Online song play nahi hua.");});
$("pauseRoomOnlineMusicButton")?.addEventListener("click",async()=>{const r=await emitWithReply("room-online-music-pause");if(!r.ok)toast(r.message||"Online song pause nahi hua.");});
$("stopRoomOnlineMusicButton")?.addEventListener("click",async()=>{const r=await emitWithReply("room-online-music-stop");if(!r.ok)toast(r.message||"Online song stop nahi hua.");});
$("enableRoomOnlineMusicButton")?.addEventListener("click",()=>{if(!roomYoutubePlayerReady)return loadRoomYouTubeApi();if(roomOnlineMusicState.status==="playing")roomYoutubePlayer.seekTo(roomOnlineMusicOffsetSeconds(),true);roomYoutubeNeedsResync=false;roomYoutubePlayer.playVideo();$("enableRoomOnlineMusicButton")?.classList.add("hidden");});
socket.on("room-online-music-state",applyRoomOnlineMusicState);

$("uploadRoomMusicButton")?.addEventListener("click", uploadRoomMusic);
$("pauseRoomMusicButton")?.addEventListener("click", async () => {
  const result = await emitWithReply("room-music-pause");
  if (!result.ok) toast(result.message || "Pause nahi hua.");
});
$("resumeRoomMusicButton")?.addEventListener("click", async () => {
  const result = await emitWithReply("room-music-resume");
  if (!result.ok) toast(result.message || "Resume nahi hua.");
});
$("stopRoomMusicButton")?.addEventListener("click", async () => {
  const result = await emitWithReply("room-music-stop");
  if (!result.ok) toast(result.message || "Music stop nahi hua.");
});
$("enableRoomMusicButton")?.addEventListener("click", () => {
  $("roomMusicAudio")?.play()
    .then(() => $("enableRoomMusicButton").classList.add("hidden"))
    .catch(() => toast("Browser audio playback allow nahi kar raha."));
});

$("roomMusicAudio")?.addEventListener("ended", () => {
  if (canControlRoomMusic()) socket.emit("room-music-stop");
});

socket.on("room-music-playlist", playlist => {
  roomMusicPlaylist = Array.isArray(playlist) ? playlist : [];
  renderRoomMusicPlaylist();
  applyRoomMusicState(roomMusicState);
});

socket.on("room-music-state", state => {
  applyRoomMusicState(state);
});



/* ==========================================
   HUKA SAFE MINI GAMES
========================================== */
let miniGameReactionTimer = null;
let miniGameReactionStart = 0;
let miniGameReactionReady = false;


// Delegate clicks from document because the Greedy Games HTML is
// placed after this script in room.html.
document.addEventListener("click", event => {
  const button = event.target.closest("#greedyGamesMenu [data-greedy-icon]");
  if (!button) return;

  if (button.dataset.greedyIcon === "Greedy Baby") {
    event.preventDefault();
    event.stopImmediatePropagation();
    openGreedyBabyScreen();
    return;
  }

  $("greedyGamesMenu")?.querySelectorAll(".greedy-game-tile").forEach(tile => {
    tile.classList.toggle("is-selected", tile === button);
    tile.setAttribute("aria-pressed", tile === button ? "true" : "false");
  });
  const status = $("greedyIconSelection");
  if (status) status.textContent = button.dataset.greedyIcon + " selected";
}, true);

function openGreedyBabyScreen() {
  loadGreedyBabyWallet();
  loadGreedyBabyPoints();
  $("greedyGamesMenu")?.classList.add("hidden");
  $("greedyIconSelection")?.classList.add("hidden");
  $("greedyMiniGameStage")?.classList.add("hidden");
  $("greedyBabyScreen")?.classList.remove("hidden");
}

async function loadGreedyBabyWallet() {
  const result = await emitWithReply("get-greedy-baby-wallet");
  if (!result?.ok) return;
  currentCoins = Number(result.coins || 0);
  updateCoins();
  const balance = $("greedyBabyCoinBalance");
  if (balance) balance.textContent = currentCoins.toLocaleString("en-IN");
}

async function loadGreedyBabyPoints() {
  const result = await emitWithReply("get-greedy-baby-points");
  if (!result?.ok) return;
  greedyBabyFreePoints = Number(result.points || 0);
  greedyBabyRoundHistory = (result.history || []).map(item => ({
    selected: item.selectedOption,
    result: item.winningOption,
    won: item.outcome === "WON",
    time: new Date(item.date || Date.now()).toLocaleTimeString("en-IN", {hour:"2-digit",minute:"2-digit"})
  }));
  updateGreedyBabyPoints();
  renderGreedyBabyHistory();
}

let greedyBabySelectedFood = "";
let greedyBabySelectedGoal = "100K";
let greedyBabyFreePoints = 0;
let greedyBabyMusicOn = true;
let greedyBabyRoundBusy = false;
let greedyBabyRoundHistory = [];
let greedyBabyCategory = "Salad";

function showGreedyBabyInfo(title, message) {
  const panel = $("greedyBabyInfo");
  if (!panel) { toast(message); return; }
  $("greedyBabyInfoTitle").textContent = title;
  $("greedyBabyInfoText").textContent = message;
  panel.classList.remove("hidden");
}
function closeGreedyBabyInfo() { $("greedyBabyInfo")?.classList.add("hidden"); }

function updateGreedyBabyPoints() {
  const points = $("greedyBabyPoints");
  if (points) points.textContent = greedyBabyFreePoints.toLocaleString("en-IN");
}
function renderGreedyBabyHistory() {
  const rows = greedyBabyRoundHistory.slice(0, 10).map(item =>
    item.time + " · " + item.selected + " → " + item.result + " · " +
    (item.won ? "+10 points" : "0 points")
  );
  const history = $("greedyBabyPointHistory");
  if (history) history.textContent = rows.join("\\n") || "No rounds yet";
}
function selectGreedyBabyFood(food) {
  if (greedyBabyRoundBusy) return;
  greedyBabySelectedFood = food;
  document.querySelectorAll("#greedyBabyScreen .gb-food").forEach(button => {
    const selected = button.getAttribute("onclick")?.includes("'" + food + "'");
    button.setAttribute("aria-pressed", String(!!selected));
    button.style.outline = selected ? "3px solid #fff" : "none";
    button.style.background = selected ? "rgba(255,255,255,.18)" : "transparent";
  });
  toast(food + " selected. Centre button dabakar round shuru karein.");
}
function selectGreedyBabyGoal(goal) {
  greedyBabySelectedGoal = goal;
  document.querySelectorAll("#greedyBabyScreen .gb-tier").forEach(button => {
    const selected = button.getAttribute("onclick")?.includes("'" + goal + "'");
    button.setAttribute("aria-pressed", String(!!selected));
    button.style.outline = selected ? "2px solid #fff" : "none";
  });
  toast(goal + " score milestone select hua.");
}
function toggleGreedyBabyMusic(button) {
  greedyBabyMusicOn = !greedyBabyMusicOn;
  button?.setAttribute("aria-pressed", String(greedyBabyMusicOn));
  if (button) {
    button.classList.toggle("is-active", greedyBabyMusicOn);
    button.title = greedyBabyMusicOn ? "Music setting ON" : "Music setting OFF";
  }
  showGreedyBabyInfo("Music", greedyBabyMusicOn
    ? "Music setting ON. Audio track abhi app mein connected nahi hai."
    : "Music setting OFF.");
}
function showGreedyBabyRecord() {
  const lines = greedyBabyRoundHistory.slice(0,10).map((item,index) =>
    (index+1)+". "+item.time+" · "+item.selected+" → "+item.result+" · "+(item.won ? "+10 points" : "0 points")
  );
  showGreedyBabyInfo("Game Record", lines.join("\\n") || "Abhi koi round record nahi hai.");
}
function showGreedyBabyResults() {
  showGreedyBabyInfo("Results",
    "Total points: "+greedyBabyFreePoints.toLocaleString("en-IN")+
    "\\nSelected milestone: "+greedyBabySelectedGoal+
    "\\n\\n"+(greedyBabyRoundHistory.slice(0,5).map(item=>item.selected+" → "+item.result).join("\\n") || "No results yet."));
}
function selectGreedyBabyCategory(category) {
  greedyBabyCategory = category;
  const saladButton = document.querySelector("#greedyBabyScreen .gb-salad");
  const pizzaButton = document.querySelector("#greedyBabyScreen .gb-pizza");
  [[saladButton, "Salad"], [pizzaButton, "Pizza"]].forEach(([button, name]) => {
    if (!button) return;
    const active = name === category;
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("is-active", active);
    button.style.outline = active ? "3px solid #fff" : "none";
    button.style.background = active ? "rgba(255,255,255,.16)" : "transparent";
  });
  toast(category + " collection selected.");
}
async function showGreedyBabyLeaderboard() {
  const result = await emitWithReply("get-greedy-baby-leaderboard");
  if (!result?.ok) {
    showGreedyBabyInfo("Leaderboard", result?.message || "Leaderboard load nahi hua.");
    return;
  }
  const rows = (result.leaderboard || []).map((item,index) =>
    (index+1)+". "+item.name+" — "+Number(item.points||0).toLocaleString("en-IN")+" pts"
  );
  showGreedyBabyInfo("Greedy Baby Leaderboard", rows.join("\\n") || "Abhi leaderboard khaali hai.");
}
async function playGreedyBabyFreeRound() {
  if (greedyBabyRoundBusy) return;
  if (!greedyBabySelectedFood) {
    toast("Pehle ek food option select karein.");
    return;
  }
  greedyBabyRoundBusy = true;
  const selected = greedyBabySelectedFood;
  const foodButtons = document.querySelectorAll("#greedyBabyScreen .gb-food");
  foodButtons.forEach(button => button.disabled = true);
  const center = document.querySelector("#greedyBabyScreen .gb-center");
  if (center) center.disabled = true;
  const resultBox = $("greedyBabyRoundResult");
  if (resultBox) resultBox.textContent = "Round shuru ho raha hai…";
  try {
    for (let seconds=3; seconds>0; seconds--) {
      toast("Round starts in "+seconds+"…");
      await new Promise(resolve=>setTimeout(resolve,650));
    }
    const roundId = "gb_"+Date.now()+"_"+Math.random().toString(36).slice(2,9);
    const result = await emitWithReply("play-greedy-baby-round", {option:selected,roundId});
    if (!result?.ok) {
      showGreedyBabyInfo("Round", result?.message || "Round complete nahi hua.");
      return;
    }
    greedyBabyFreePoints = Number(result.points || 0);
    greedyBabyRoundHistory.unshift({
      selected: result.selectedOption,
      result: result.winningOption,
      won: result.outcome === "WON",
      time: new Date(result.date || Date.now()).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})
    });
    greedyBabyRoundHistory = greedyBabyRoundHistory.slice(0,50);
    updateGreedyBabyPoints();
    renderGreedyBabyHistory();
    const message = "Your choice: "+result.selectedOption+
      "\\nResult: "+result.winningOption+
      "\\n"+(result.outcome==="WON" ? "+10 free-play points!" : "Is round mein points nahi mile.")+
      "\\nTotal points: "+greedyBabyFreePoints.toLocaleString("en-IN")+
      "\\nMilestone: "+greedyBabySelectedGoal+
      "\\nHuka coin balance gameplay se change nahi hota.";
    if (resultBox) resultBox.textContent = message;
    showGreedyBabyInfo("Round Result",message);
    greedyBabySelectedFood = "";
    document.querySelectorAll("#greedyBabyScreen .gb-food").forEach(button => {
      button.style.outline="none";
      button.style.background="transparent";
      button.setAttribute("aria-pressed","false");
    });
  } catch(error) {
    showGreedyBabyInfo("Connection", "Server se connection nahi hua. Dobara try karein.");
  } finally {
    greedyBabyRoundBusy=false;
    foodButtons.forEach(button=>button.disabled=false);
    if(center) center.disabled=false;
  }
}
window.showGreedyBabyInfo = showGreedyBabyInfo;
window.closeGreedyBabyInfo = closeGreedyBabyInfo;
window.selectGreedyBabyFood = selectGreedyBabyFood;
window.selectGreedyBabyGoal = selectGreedyBabyGoal;
window.toggleGreedyBabyMusic = toggleGreedyBabyMusic;
window.playGreedyBabyFreeRound = playGreedyBabyFreeRound;
window.showGreedyBabyRecord = showGreedyBabyRecord;
window.showGreedyBabyResults = showGreedyBabyResults;
window.selectGreedyBabyCategory = selectGreedyBabyCategory;
window.showGreedyBabyLeaderboard = showGreedyBabyLeaderboard;

function closeGreedyBabyScreen() {
  $("greedyBabyScreen")?.classList.add("hidden");
  $("greedyGamesMenu")?.classList.remove("hidden");
  $("greedyIconSelection")?.classList.remove("hidden");
}

window.openGreedyBabyScreen = openGreedyBabyScreen;
window.closeGreedyBabyScreen = closeGreedyBabyScreen;

function openGreedyGames() {
  const panel = $("greedyGamesPanel");
  if (!panel) return;
  panel.classList.remove("hidden");
  panel.setAttribute("aria-hidden", "false");
  $("greedyBabyScreen")?.classList.add("hidden");
  $("greedyGamesMenu")?.classList.remove("hidden");
  $("greedyIconSelection")?.classList.remove("hidden");
  $("greedyMiniGameStage")?.classList.add("hidden");
}
function closeGreedyGames() {
  const panel = $("greedyGamesPanel");
  if (!panel) return;
  panel.classList.add("hidden");
  panel.setAttribute("aria-hidden", "true");
  $("greedyBabyScreen")?.classList.add("hidden");
  clearTimeout(miniGameReactionTimer);
}
function showMiniGameStage(title, content) {
  $("greedyGamesMenu")?.classList.add("hidden");
  const stage = $("greedyMiniGameStage");
  if (!stage) return;
  stage.classList.remove("hidden");
  stage.innerHTML = '<button type="button" class="mini-game-back" onclick="backToMiniGames()">‹ All Games</button><h3>' + title + '</h3>' + content;
}
function backToMiniGames() {
  clearTimeout(miniGameReactionTimer);
  $("greedyMiniGameStage")?.classList.add("hidden");
  $("greedyGamesMenu")?.classList.remove("hidden");
}
$("greedyGamesMenu")?.addEventListener("click", event => {
  const button = event.target.closest("[data-mini-game]");
  if (!button) return;
  const game = button.dataset.miniGame;
  if (game === "memory") startMiniMemory();
  if (game === "tictactoe") startMiniTicTacToe();
  if (game === "reaction") startMiniReaction();
});

function startMiniMemory() {
  const values = ["🌟","🍀","🎈","🦋","🍉","🎸","🌟","🍀","🎈","🦋","🍉","🎸"];
  values.sort(() => Math.random() - .5);
  let first = null, lock = false, matched = 0;
  showMiniGameStage("Memory Match", '<p class="mini-game-status" id="miniMemoryStatus">Find all 6 pairs.</p><div class="mini-memory-grid">' +
    values.map((v,i)=>'<button type="button" class="mini-memory-card" data-index="'+i+'" data-value="'+v+'">?</button>').join("") +
    '</div><button type="button" class="mini-game-restart" onclick="startMiniMemory()">↻ Restart</button>');
  $("greedyMiniGameStage").querySelectorAll(".mini-memory-card").forEach(card => {
    card.addEventListener("click", () => {
      if (lock || card.disabled || card.textContent !== "?") return;
      card.textContent = card.dataset.value;
      card.classList.add("revealed");
      if (!first) { first = card; return; }
      if (first.dataset.value === card.dataset.value) {
        first.disabled = true; card.disabled = true; matched += 2; first = null;
        $("miniMemoryStatus").textContent = matched === 12 ? "🎉 Great job! All pairs found." : "Pairs found: " + (matched/2) + " / 6";
      } else {
        lock = true; const old = first; first = null;
        setTimeout(() => { old.textContent = "?"; card.textContent = "?"; old.classList.remove("revealed"); card.classList.remove("revealed"); lock = false; }, 650);
      }
    });
  });
}
function startMiniTicTacToe() {
  let cells = Array(9).fill(""), turn = "X", done = false;
  const draw = () => {
    const win = [[0,1,2],[3,4,5],[6,7,8]].some(()=>false);
    const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    const winner = lines.map(line => line.every(i=>cells[i] && cells[i]===cells[line[0]]) ? cells[line[0]] : "").find(Boolean);
    const status = winner ? "🎉 Player " + winner + " wins!" : cells.every(Boolean) ? "It's a draw!" : "Player " + turn + "'s turn";
    $("miniTicStatus").textContent = status;
    if (winner || cells.every(Boolean)) done = true;
    $("greedyMiniGameStage").querySelectorAll("[data-ttt-cell]").forEach((b,i)=>{ b.textContent=cells[i]; b.disabled=!!cells[i] || done; });
  };
  showMiniGameStage("Tic-Tac-Toe", '<p id="miniTicStatus" class="mini-game-status">Player X\'s turn</p><div class="mini-ttt-grid">' +
    cells.map((_,i)=>'<button type="button" data-ttt-cell="'+i+'"></button>').join("") +
    '</div><button type="button" class="mini-game-restart" id="miniTicRestart">↻ Restart</button>');
  $("greedyMiniGameStage").querySelectorAll("[data-ttt-cell]").forEach((b,i)=>b.addEventListener("click",()=>{if(done||cells[i])return;cells[i]=turn;turn=turn==="X"?"O":"X";draw();}));
  $("miniTicRestart").addEventListener("click",startMiniTicTacToe);
}
function startMiniReaction() {
  showMiniGameStage("Quick Tap", '<p class="mini-game-status" id="miniReactionStatus">Press Start, then tap when the panel turns green.</p><button type="button" class="mini-reaction-target" id="miniReactionTarget">Start</button>');
  const target = $("miniReactionTarget"), status = $("miniReactionStatus");
  target.addEventListener("click", () => {
    if (target.dataset.state === "waiting") {
      clearTimeout(miniGameReactionTimer); target.dataset.state = "early"; target.textContent = "Too soon!";
      status.textContent = "Wait for green next time. Press Restart.";
      return;
    }
    if (target.dataset.state === "ready") {
      const ms = Math.round(performance.now() - miniGameReactionStart);
      target.dataset.state = "done"; target.textContent = ms + " ms";
      status.textContent = "Your reaction time: " + ms + " ms";
      return;
    }
    target.dataset.state = "waiting"; target.textContent = "Wait...";
    status.textContent = "Get ready…";
    miniGameReactionTimer = setTimeout(() => {
      if (target.dataset.state !== "waiting") return;
      miniGameReactionStart = performance.now(); target.dataset.state = "ready";
      target.textContent = "TAP NOW!"; target.classList.add("is-ready");
    }, 1200 + Math.random() * 2600);
  });
  const restart = document.createElement("button");
  restart.type = "button"; restart.className = "mini-game-restart"; restart.textContent = "↻ Restart";
  restart.addEventListener("click", startMiniReaction);
  $("greedyMiniGameStage").appendChild(restart);
}

const HUKA_FIREBASE_CONFIG={apiKey:"AIzaSyCeVr9gsidV_0kPpDq1mc__QwLdvQu4p6w",authDomain:"huka-voice-chat.firebaseapp.com",projectId:"huka-voice-chat",storageBucket:"huka-voice-chat.firebasestorage.app",messagingSenderId:"99109803783",appId:"1:99109803783:web:d31f5232066e107399d7a2"};
if(!firebase.apps.length)firebase.initializeApp(HUKA_FIREBASE_CONFIG);
const hukaAuth=firebase.auth();let hukaIdToken="";
hukaAuth.onAuthStateChanged(async user=>{if(!user){window.location.replace("/login.html");return;}try{hukaIdToken=await user.getIdToken(true);socket.connect();}catch(e){window.location.replace("/login.html");}});
