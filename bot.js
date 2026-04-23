require("dotenv").config();

const TelegramBot = require("node-telegram-bot-api");
const OpenAI = require("openai");
const fs = require("fs");

// ===== ENV =====
const token = process.env.TOKEN;
const OPENAI_KEY = process.env.OPENAI_KEY || "";
const OWNER_ID = Number(process.env.OWNER_ID || 0);
const BOT_NAME = process.env.BOT_NAME || "BOT";

if (!token) {
  console.error("TOKEN belum diisi");
  process.exit(1);
}

const bot = new TelegramBot(token, { polling: true });
const openai = OPENAI_KEY ? new OpenAI({ apiKey: OPENAI_KEY }) : null;

console.log("Bot online 🔥");

// ===== SIMPLE AI GRATIS =====
function fakeAI(text) {
  text = text.toLowerCase();

  if (text.includes("halo")) return "Halo juga 👋";
  if (text.includes("siapa kamu")) return `Aku ${BOT_NAME}`;
  if (text.includes("menu")) return "Ketik /menu";
  if (text.includes("terima kasih")) return "Sama-sama 😎";

  return "Aku belum ngerti 🤖";
}

// ===== AI COMBINE =====
async function ai(text) {
  if (!openai) return fakeAI(text);

  try {
    const res = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: text }]
    });

    return res.choices[0].message.content;
  } catch {
    return fakeAI(text);
  }
}

// ===== MENU =====
bot.onText(/\/menu/, (msg) => {
  bot.sendMessage(msg.chat.id, `🤖 ${BOT_NAME}

Command:
/kick (reply)
/mute (reply)
/ban (reply)
/unban ID
`);
});

// ===== KICK =====
bot.onText(/\/kick/, async (msg) => {
  if (!msg.reply_to_message) return;

  const id = msg.reply_to_message.from.id;

  try {
    await bot.banChatMember(msg.chat.id, id);
    setTimeout(() => bot.unbanChatMember(msg.chat.id, id), 3000);

    bot.sendMessage(msg.chat.id, "👢 dikick");
  } catch {
    bot.sendMessage(msg.chat.id, "❌ gagal");
  }
});

// ===== MUTE =====
bot.onText(/\/mute/, async (msg) => {
  if (!msg.reply_to_message) return;

  const id = msg.reply_to_message.from.id;

  await bot.restrictChatMember(msg.chat.id, id, {
    can_send_messages: false
  });

  setTimeout(() => {
    bot.restrictChatMember(msg.chat.id, id, {
      can_send_messages: true
    });
  }, 30000);

  bot.sendMessage(msg.chat.id, "🔇 muted");
});

// ===== BAN =====
bot.onText(/\/ban/, async (msg) => {
  if (!msg.reply_to_message) return;

  const id = msg.reply_to_message.from.id;

  await bot.banChatMember(msg.chat.id, id);
  bot.sendMessage(msg.chat.id, "⛔ banned");
});

// ===== UNBAN =====
bot.onText(/\/unban (.+)/, async (msg, match) => {
  const id = match[1];

  await bot.unbanChatMember(msg.chat.id, id);
  bot.sendMessage(msg.chat.id, "✅ unban");
});

// ===== MESSAGE =====
bot.on("message", async (msg) => {
  if (!msg.text || msg.text.startsWith("/")) return;

  const reply = await ai(msg.text);
  bot.sendMessage(msg.chat.id, reply);
});
