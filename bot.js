require("dotenv").config();

const TelegramBot = require("node-telegram-bot-api");
const fs = require("fs");

const token = process.env.TOKEN;
const OWNER_ID = Number(process.env.OWNER_ID || 0);
const BOT_NAME = process.env.BOT_NAME || "BOT BY SKY";

if (!token) {
  console.error("TOKEN belum diisi");
  process.exit(1);
}

const bot = new TelegramBot(token, { polling: true });
const DB_FILE = "settings.json";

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

function loadDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf8");
      if (raw.trim()) db = { ...defaultDb, ...JSON.parse(raw) };
    } else {
      saveDB();
    }
  } catch {
    db = { ...defaultDb };
    saveDB();
  }
}

function saveDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

loadDB();

function addStrike(id) {
  if (!db.strike[id]) db.strike[id] = 0;
  db.strike[id]++;
  saveDB();
  return db.strike[id];
}

async function isAdmin(chatId, userId) {
  try {
    const member = await bot.getChatMember(chatId, userId);
    return ["administrator", "creator"].includes(member.status);
  } catch {
    return false;
  }
}

async function isAllowed(chatId, userId) {
  if (userId === OWNER_ID) return true;
  return await isAdmin(chatId, userId);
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
  return `⚙️ PANEL BOT

🤖 Bot: ${db.botActive ? "ON" : "OFF"}
🧠 AI: ${db.aiMode ? "ON" : "OFF"}
🚫 AntiLink: ${db.antiLink ? "ON" : "OFF"}
🔇 AntiSpam: ${db.antiSpam ? "ON" : "OFF"}
👋 Welcome: ${db.welcome ? "ON" : "OFF"}
👋 Goodbye: ${db.goodbye ? "ON" : "OFF"}`;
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

bot.onText(/\/menu/, async (msg) => {
  if (!(await isAllowed(msg.chat.id, msg.from.id))) {
    return bot.sendMessage(msg.chat.id, "❌ Hanya admin/owner");
  }
  bot.sendMessage(msg.chat.id, panelText(), panelBtn());
});

bot.on("callback_query", async (q) => {
  if (!(await isAllowed(q.message.chat.id, q.from.id))) {
    return bot.answerCallbackQuery(q.id, {
      text: "Hanya admin/owner",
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

  await bot.editMessageText(panelText(), {
    chat_id: q.message.chat.id,
    message_id: q.message.message_id,
    ...panelBtn()
  });

  bot.answerCallbackQuery(q.id);
});

bot.onText(/\/kick(?:\s+(.+))?/, async (msg, match) => {
  if (!(await isAllowed(msg.chat.id, msg.from.id))) return;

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
  if (!(await isAllowed(msg.chat.id, msg.from.id))) return;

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
  if (!(await isAllowed(msg.chat.id, msg.from.id))) return;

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
  if (!(await isAllowed(msg.chat.id, msg.from.id))) return;

  const raw = match?.[1]?.trim();
  if (!raw || !/^\d+$/.test(raw)) return bot.sendMessage(msg.chat.id, "❌ Pakai: /unban ID");

  try {
    await bot.unbanChatMember(msg.chat.id, parseInt(raw, 10));
    bot.sendMessage(msg.chat.id, `✅ User ${raw} di-unban`);
  } catch {
    bot.sendMessage(msg.chat.id, "❌ Gagal unban user");
  }
});

bot.onText(/\/warn/, async (msg) => {
  if (!(await isAllowed(msg.chat.id, msg.from.id))) return;
  if (!msg.reply_to_message?.from?.id) return bot.sendMessage(msg.chat.id, "❌ Reply target dulu");

  const targetId = msg.reply_to_message.from.id;
  const s = addStrike(targetId);
  bot.sendMessage(msg.chat.id, `⚠️ Warn diberikan (${s}/3)`);
});

bot.on("new_chat_members", (msg) => {
  if (!db.botActive || !db.welcome) return;
  msg.new_chat_members.forEach((u) => {
    if (u.is_bot) return;
    bot.sendMessage(msg.chat.id, `Halo ${u.first_name} 👋`);
  });
});

bot.on("left_chat_member", (msg) => {
  if (!db.botActive || !db.goodbye) return;
  const u = msg.left_chat_member;
  if (!u || u.is_bot) return;
  bot.sendMessage(msg.chat.id, `Bye ${u.first_name} 👋`);
});

function fakeAI(text) {
  const t = text.toLowerCase().trim();
  if (t === "halo" || t === "hai" || t === "hi") return "Halo juga 👋";
  if (t.includes("siapa kamu")) return `Aku ${BOT_NAME} 🤖`;
  if (t.includes("apa kabar")) return "Baik dong, kamu gimana?";
  if (t.includes("menu")) return "Ketik /menu buat buka panel.";
  return "Aku belum ngerti itu, coba jelasin lebih singkat ya.";
}

async function ai(text) {
  return fakeAI(text);
}

bot.on("message", async (msg) => {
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
      return;
    }
  }

  if (db.aiMode) {
    const reply = await ai(text);
    return bot.sendMessage(chat, reply);
  }
});
