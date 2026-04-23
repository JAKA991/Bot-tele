require("dotenv").config();

const TelegramBot = require("node-telegram-bot-api");
const fs = require("fs");
const path = require("path");

let OpenAI = null;
try {
  OpenAI = require("openai");
} catch {}

const token = process.env.TOKEN;
const OPENAI_KEY = process.env.OPENAI_KEY || "";
const OWNER_ID = Number(process.env.OWNER_ID || 0);
const BOT_NAME = process.env.BOT_NAME || "BOT BY SKY";

if (!token) {
  console.error("TOKEN belum diisi");
  process.exit(1);
}

const bot = new TelegramBot(token, { polling: true });
const openai = OPENAI_KEY && OpenAI ? new OpenAI({ apiKey: OPENAI_KEY }) : null;

const DB_FILE = path.join(__dirname, "settings.json");
const USERS_FILE = path.join(__dirname, "users.json");

const defaultDb = {
  botActive: true,
  aiMode: true,
  antiLink: true,
  antiSpam: true,
  welcome: true,
  goodbye: true,
  spam: {},
  strike: {}
};

let db = { ...defaultDb };

let statsDb = {
  users: [],
  groups: []
};

function loadDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf8");
      if (raw.trim()) db = { ...defaultDb, ...JSON.parse(raw) };
    } else {
      saveDB();
    }
  } catch (e) {
    console.log("Load DB error:", e.message);
    db = { ...defaultDb };
    saveDB();
  }
}

function saveDB() {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  } catch (e) {
    console.log("Save DB error:", e.message);
  }
}

function loadStats() {
  try {
    if (fs.existsSync(USERS_FILE)) {
      const raw = fs.readFileSync(USERS_FILE, "utf8");
      if (raw.trim()) {
        const parsed = JSON.parse(raw);
        statsDb.users = Array.isArray(parsed.users) ? parsed.users : [];
        statsDb.groups = Array.isArray(parsed.groups) ? parsed.groups : [];
      }
    } else {
      saveStats();
    }
  } catch (e) {
    console.log("Load stats error:", e.message);
    statsDb = { users: [], groups: [] };
    saveStats();
  }
}

function saveStats() {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(statsDb, null, 2));
  } catch (e) {
    console.log("Save stats error:", e.message);
  }
}

loadDB();
loadStats();

console.log("Bot owner only aktif 🔥");

bot.on("polling_error", (err) => {
  console.log("Polling error:", err.message);
});

function isOwner(id) {
  return id === OWNER_ID;
}

function addStrike(id) {
  if (!db.strike[id]) db.strike[id] = 0;
  db.strike[id]++;
  saveDB();
  return db.strike[id];
}

function trackUser(msg) {
  const userId = msg.from?.id;
  const chatId = msg.chat?.id;
  const chatType = msg.chat?.type;

  let changed = false;

  if (userId && !statsDb.users.includes(userId)) {
    statsDb.users.push(userId);
    changed = true;
  }

  if ((chatType === "group" || chatType === "supergroup") && chatId && !statsDb.groups.includes(chatId)) {
    statsDb.groups.push(chatId);
    changed = true;
  }

  if (changed) saveStats();
}

async function isTargetProtected(chatId, userId) {
  try {
    const member = await bot.getChatMember(chatId, userId);
    return ["creator", "administrator"].includes(member.status);
  } catch {
    return false;
  }
}

function getTargetFromCommand(msg, rawArg) {
  if (msg.reply_to_message?.from?.id) return msg.reply_to_message.from.id;
  if (rawArg && /^\d+$/.test(rawArg.trim())) return parseInt(rawArg.trim(), 10);
  return null;
}

function panelText() {
  return `⚙️ PANEL OWNER

🤖 Bot: ${db.botActive ? "ON" : "OFF"}
🧠 AI: ${db.aiMode ? "ON" : "OFF"}
🚫 AntiLink: ${db.antiLink ? "ON" : "OFF"}
🔇 AntiSpam: ${db.antiSpam ? "ON" : "OFF"}
👋 Welcome: ${db.welcome ? "ON" : "OFF"}
👋 Goodbye: ${db.goodbye ? "ON" : "OFF"}

OWNER COMMAND:
 /kick
 /mute
 /ban
 /unban ID
 /warn
 /strike
 /stats
 /users
 /groups
 /broadcast teks`;
}

function panelBtn() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: db.botActive ? "🔴 Matikan Bot" : "🟢 Nyalakan Bot", callback_data: "bot" }],
        [{ text: db.aiMode ? "🧠 AI OFF" : "🧠 AI ON", callback_data: "ai" }],
        [{ text: db.antiLink ? "🚫 AntiLink OFF" : "🚫 AntiLink ON", callback_data: "link" }],
        [{ text: db.antiSpam ? "🔇 AntiSpam OFF" : "🔇 AntiSpam ON", callback_data: "spam" }],
        [{ text: db.welcome ? "👋 Welcome OFF" : "👋 Welcome ON", callback_data: "welcome" }],
        [{ text: db.goodbye ? "👋 Goodbye OFF" : "👋 Goodbye ON", callback_data: "goodbye" }]
      ]
    }
  };
}

bot.onText(/\/start/, (msg) => {
  bot.sendMessage(msg.chat.id, `Bot aktif ✅\nKetik /menu`);
});

bot.onText(/\/menu/, (msg) => {
  if (!isOwner(msg.from.id)) {
    return bot.sendMessage(msg.chat.id, "❌ Khusus owner");
  }
  bot.sendMessage(msg.chat.id, panelText(), panelBtn());
});

bot.on("callback_query", async (q) => {
  if (!isOwner(q.from.id)) {
    return bot.answerCallbackQuery(q.id, {
      text: "Khusus owner",
      show_alert: true
    });
  }

  if (q.data === "bot") db.botActive = !db.botActive;
  if (q.data === "ai") db.aiMode = !db.aiMode;
  if (q.data === "link") db.antiLink = !db.antiLink;
  if (q.data === "spam") db.antiSpam = !db.antiSpam;
  if (q.data === "welcome") db.welcome = !db.welcome;
  if (q.data === "goodbye") db.goodbye = !db.goodbye;

  saveDB();

  try {
    await bot.editMessageText(panelText(), {
      chat_id: q.message.chat.id,
      message_id: q.message.message_id,
      ...panelBtn()
    });
  } catch (e) {
    console.log("Edit panel error:", e.message);
  }

  bot.answerCallbackQuery(q.id);
});

bot.onText(/\/groupid/, (msg) => {
  bot.sendMessage(msg.chat.id, `ID Grup: ${msg.chat.id}`);
});

bot.onText(/\/userid/, (msg) => {
  bot.sendMessage(msg.chat.id, `ID kamu: ${msg.from.id}`);
});

bot.onText(/\/stats/, (msg) => {
  if (!isOwner(msg.from.id)) {
    return bot.sendMessage(msg.chat.id, "❌ Khusus owner");
  }

  bot.sendMessage(
    msg.chat.id,
    `📊 Statistik Bot

👥 Total pengguna: ${statsDb.users.length}
🏘️ Total grup: ${statsDb.groups.length}
🤖 Bot: ${db.botActive ? "ON" : "OFF"}
🧠 AI: ${db.aiMode ? "ON" : "OFF"}
🚫 AntiLink: ${db.antiLink ? "ON" : "OFF"}
🔇 AntiSpam: ${db.antiSpam ? "ON" : "OFF"}
👋 Welcome: ${db.welcome ? "ON" : "OFF"}
👋 Goodbye: ${db.goodbye ? "ON" : "OFF"}`
  );
});

bot.onText(/\/users/, (msg) => {
  if (!isOwner(msg.from.id)) {
    return bot.sendMessage(msg.chat.id, "❌ Khusus owner");
  }
  bot.sendMessage(msg.chat.id, `👥 Total pengguna: ${statsDb.users.length}`);
});

bot.onText(/\/groups/, (msg) => {
  if (!isOwner(msg.from.id)) {
    return bot.sendMessage(msg.chat.id, "❌ Khusus owner");
  }
  bot.sendMessage(msg.chat.id, `🏘️ Total grup: ${statsDb.groups.length}`);
});

bot.onText(/\/broadcast (.+)/, async (msg, match) => {
  if (!isOwner(msg.from.id)) {
    return bot.sendMessage(msg.chat.id, "❌ Khusus owner");
  }

  const text = match[1];
  let sukses = 0;
  let gagal = 0;

  await bot.sendMessage(msg.chat.id, "🚀 Broadcast dimulai...");

  for (const userId of statsDb.users) {
    try {
      await bot.sendMessage(userId, text);
      sukses++;
      await new Promise((r) => setTimeout(r, 400));
    } catch {
      gagal++;
    }
  }

  bot.sendMessage(
    msg.chat.id,
    `✅ Broadcast selesai

📨 Berhasil: ${sukses}
❌ Gagal: ${gagal}`
  );
});

bot.onText(/\/kick(?:\s+(.+))?/, async (msg, match) => {
  if (!isOwner(msg.from.id)) {
    return bot.sendMessage(msg.chat.id, "❌ Khusus owner");
  }

  const chatId = msg.chat.id;
  const targetId = getTargetFromCommand(msg, match?.[1]);

  if (!targetId) return bot.sendMessage(chatId, "❌ Reply target atau pakai /kick ID");
  if (targetId === OWNER_ID) return bot.sendMessage(chatId, "❌ Tidak bisa kick owner");
  if (await isTargetProtected(chatId, targetId)) return bot.sendMessage(chatId, "❌ Tidak bisa kick admin/owner");

  try {
    await bot.banChatMember(chatId, targetId);
    setTimeout(async () => {
      try { await bot.unbanChatMember(chatId, targetId); } catch {}
    }, 3000);
    bot.sendMessage(chatId, `👢 User ${targetId} dikick`);
  } catch {
    bot.sendMessage(chatId, "❌ Gagal kick user");
  }
});

bot.onText(/\/mute(?:\s+(.+))?/, async (msg, match) => {
  if (!isOwner(msg.from.id)) {
    return bot.sendMessage(msg.chat.id, "❌ Khusus owner");
  }

  const chatId = msg.chat.id;
  const targetId = getTargetFromCommand(msg, match?.[1]);

  if (!targetId) return bot.sendMessage(chatId, "❌ Reply target atau pakai /mute ID");
  if (targetId === OWNER_ID) return bot.sendMessage(chatId, "❌ Tidak bisa mute owner");
  if (await isTargetProtected(chatId, targetId)) return bot.sendMessage(chatId, "❌ Tidak bisa mute admin/owner");

  try {
    await bot.restrictChatMember(chatId, targetId, { can_send_messages: false });
    setTimeout(async () => {
      try { await bot.restrictChatMember(chatId, targetId, { can_send_messages: true }); } catch {}
    }, 30000);
    bot.sendMessage(chatId, `🔇 User ${targetId} dimute 30 detik`);
  } catch {
    bot.sendMessage(chatId, "❌ Gagal mute user");
  }
});

bot.onText(/\/ban(?:\s+(.+))?/, async (msg, match) => {
  if (!isOwner(msg.from.id)) {
    return bot.sendMessage(msg.chat.id, "❌ Khusus owner");
  }

  const chatId = msg.chat.id;
  const targetId = getTargetFromCommand(msg, match?.[1]);

  if (!targetId) return bot.sendMessage(chatId, "❌ Reply target atau pakai /ban ID");
  if (targetId === OWNER_ID) return bot.sendMessage(chatId, "❌ Tidak bisa ban owner");
  if (await isTargetProtected(chatId, targetId)) return bot.sendMessage(chatId, "❌ Tidak bisa ban admin/owner");

  try {
    await bot.banChatMember(chatId, targetId);
    bot.sendMessage(chatId, `⛔ User ${targetId} diban permanen`);
  } catch {
    bot.sendMessage(chatId, "❌ Gagal ban user");
  }
});

bot.onText(/\/unban(?:\s+(.+))?/, async (msg, match) => {
  if (!isOwner(msg.from.id)) {
    return bot.sendMessage(msg.chat.id, "❌ Khusus owner");
  }

  const chatId = msg.chat.id;
  const raw = match?.[1]?.trim();

  if (!raw || !/^\d+$/.test(raw)) return bot.sendMessage(chatId, "❌ Pakai: /unban ID");

  try {
    await bot.unbanChatMember(chatId, parseInt(raw, 10));
    bot.sendMessage(chatId, `✅ User ${raw} di-unban`);
  } catch {
    bot.sendMessage(chatId, "❌ Gagal unban user");
  }
});bot.onText(/\/warn/, async (msg) => {
  if (!isOwner(msg.from.id)) {
    return bot.sendMessage(msg.chat.id, "❌ Khusus owner");
  }

  const chatId = msg.chat.id;
  if (!msg.reply_to_message?.from?.id) return bot.sendMessage(chatId, "❌ Reply target dulu");

  const targetId = msg.reply_to_message.from.id;

  if (targetId === OWNER_ID) return bot.sendMessage(chatId, "❌ Tidak bisa warn owner");
  if (await isTargetProtected(chatId, targetId)) return bot.sendMessage(chatId, "❌ Tidak bisa warn admin/owner");

  const s = addStrike(targetId);
  bot.sendMessage(chatId, `⚠️ Warn diberikan (${s}/3)`);

  if (s >= 3) {
    try {
      await bot.banChatMember(chatId, targetId);
      bot.sendMessage(chatId, "👢 Auto ban karena strike penuh");
    } catch {}
  }
});

bot.onText(/\/strike/, async (msg) => {
  if (!isOwner(msg.from.id)) {
    return bot.sendMessage(msg.chat.id, "❌ Khusus owner");
  }

  const chatId = msg.chat.id;

  if (msg.reply_to_message?.from?.id) {
    const targetId = msg.reply_to_message.from.id;
    return bot.sendMessage(chatId, `Strike user ${targetId}: ${db.strike[targetId] || 0}`);
  }

  return bot.sendMessage(chatId, `Strike kamu: ${db.strike[msg.from.id] || 0}`);
});

bot.on("new_chat_members", (msg) => {
  trackUser(msg);

  if (!db.botActive || !db.welcome) return;

  msg.new_chat_members.forEach((u) => {
    if (u.is_bot) return;
    bot.sendMessage(
      msg.chat.id,
      `Halo [${u.first_name}](tg://user?id=${u.id}) 👋`,
      { parse_mode: "Markdown" }
    );
  });
});

bot.on("left_chat_member", (msg) => {
  if (!db.botActive || !db.goodbye) return;

  const u = msg.left_chat_member;
  if (!u || u.is_bot) return;

  bot.sendMessage(
    msg.chat.id,
    `Bye [${u.first_name}](tg://user?id=${u.id}) 👋`,
    { parse_mode: "Markdown" }
  );
});

function fakeAI(text) {
  const t = text.toLowerCase().trim();

  if (t === "halo" || t === "hai" || t === "hi") return "Halo juga 👋";
  if (t.includes("siapa kamu")) return `Aku ${BOT_NAME} 🤖`;
  if (t.includes("apa kabar")) return "Baik dong, kamu gimana?";
  if (t.includes("menu")) return "Ketik /menu buat buka panel.";
  if (t.includes("help")) return "Coba tanya yang singkat dulu ya.";
  if (t.includes("terima kasih")) return "Sama-sama 😎";
  if (t.includes("bot")) return "Iya, aku standby di sini.";
  if (t.includes("grup")) return "Aku bisa bantu jaga grup juga.";
  return "Aku belum ngerti itu, coba jelasin lebih singkat ya.";
}

async function ai(text) {
  if (!openai) return fakeAI(text);

  try {
    const res = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `Kamu ${BOT_NAME}, jawab santai, jelas, singkat, dan tidak ngawur.`
        },
        {
          role: "user",
          content: text
        }
      ]
    });

    return res.choices[0].message.content;
  } catch (e) {
    console.log("AI ERROR DETAIL:");
    console.log("message:", e.message);
    console.log("status:", e.status);
    console.log("code:", e.code);
    console.log("type:", e.type);
    return fakeAI(text);
  }
}

bot.on("message", async (msg) => {
  trackUser(msg);

  if (!msg.text || msg.from.is_bot) return;
  if (!db.botActive) return;

  const text = msg.text.toLowerCase();
  const id = msg.from.id;
  const chat = msg.chat.id;

  if (text.startsWith("/")) return;

  if (db.antiLink && text.includes("http")) {
    try { await bot.deleteMessage(chat, msg.message_id); } catch {}

    const s = addStrike(id);
    bot.sendMessage(chat, `🚫 Link (${s}/3)`);

    if (s === 2) bot.sendMessage(chat, "⚠️ Warning terakhir");

    if (s >= 3) {
      try { await bot.banChatMember(chat, id); } catch {}
      bot.sendMessage(chat, "👢 Auto ban");
    }
    return;
  }

  if (db.antiSpam) {
    if (!db.spam[id]) db.spam[id] = 0;
    db.spam[id]++;
    saveDB();

    setTimeout(() => {
      db.spam[id] = 0;
      saveDB();
    }, 10000);

    if (db.spam[id] > 5) {
      const s = addStrike(id);
      bot.sendMessage(chat, `🔇 Spam (${s}/3)`);

      if (s === 2) bot.sendMessage(chat, "⚠️ Warning terakhir");

      if (s >= 3) {
        try { await bot.banChatMember(chat, id); } catch {}
        bot.sendMessage(chat, "👢 Auto ban");
      }
      return;
    }
  }

  if (db.aiMode) {
    const reply = await ai(text);
    return bot.sendMessage(chat, reply);
  }
});

process.on("SIGINT", () => {
  saveDB();
  saveStats();
  process.exit();
});

process.on("SIGTERM", () => {
  saveDB();
  saveStats();
  process.exit();
});
