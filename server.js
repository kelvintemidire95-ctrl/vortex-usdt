const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const fetch = require("node-fetch");
const TelegramBot = require("node-telegram-bot-api");
const cfg = require("./config");
const { connect, c, getSettings, setSettings } = require("./db");

const app = express();
app.use(cors());
app.use(express.json({ limit: "4mb" }));
// Works whether index.html / admin.html are in a "public" folder or in the main folder
const fs = require("fs");
const pub = (f) => (fs.existsSync(__dirname + "/public/" + f) ? __dirname + "/public/" + f : __dirname + "/" + f);
app.get(["/", "/index.html"], (q, r) => r.sendFile(pub("index.html")));
app.get(["/admin", "/admin/", "/admin.html"], (q, r) => r.sendFile(pub("admin.html")));
app.use(express.static(__dirname + "/public"));

const bot = new TelegramBot(cfg.BOT_TOKEN, { polling: true });
const today = () => new Date().toISOString().slice(0, 10);
const r2 = (n) => Math.round(n * 100) / 100;
const hashPin = (p) => crypto.createHash("sha256").update("vx" + p).digest("hex");

// ---------- Telegram auth ----------
function verify(initData) {
  try {
    const p = new URLSearchParams(initData);
    const hash = p.get("hash");
    p.delete("hash");
    const str = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
    const secret = crypto.createHmac("sha256", "WebAppData").update(cfg.BOT_TOKEN).digest();
    const calc = crypto.createHmac("sha256", secret).update(str).digest("hex");
    if (calc !== hash) return null;
    if (Date.now() / 1000 - Number(p.get("auth_date")) > 86400) return null;
    return JSON.parse(p.get("user"));
  } catch (e) { return null; }
}

async function auth(req, res, next) {
  const u = verify(req.headers["x-init-data"] || "");
  if (!u) return res.status(401).json({ error: "Unauthorized" });
  let user = await c.users.findOne({ id: u.id });
  if (!user) {
    user = {
      id: u.id, balance: 0, lifetime: 0, ads: 0, adsToday: 0, adsDay: today(), lastAd: 0,
      streak: 0, lastStreakDay: "", refBy: null, refs: 0, invited: 0, refCredited: false,
      wallets: {}, pinHash: null, done: [], withdrawn: 0, banned: false, created: new Date()
    };
    await c.users.insertOne(user);
  }
  if (user.banned) return res.status(403).json({ error: "Banned" });
  const nj = await notJoined(u.id);
  if (nj.length) return res.status(403).json({ error: "join", channels: nj });
  if (user.adsDay !== today()) {
    user.adsDay = today(); user.adsToday = 0;
    await c.users.updateOne({ id: u.id }, { $set: { adsDay: today(), adsToday: 0 } });
  }
  await c.users.updateOne({ id: u.id }, { $set: { username: u.username || "", name: u.first_name || "", photo: u.photo_url || "" } });
  user.username = u.username || ""; user.name = u.first_name || ""; user.photo = u.photo_url || "";
  req.user = user;
  next();
}

const safe = (u) => ({
  id: u.id, name: u.name, username: u.username, photo: u.photo, balance: r2(u.balance), lifetime: r2(u.lifetime),
  ads: u.ads, adsToday: u.adsToday, streak: u.streak, streakDone: u.lastStreakDay === today(),
  refs: u.refs, invited: u.invited, wallets: u.wallets, hasPin: !!u.pinHash, done: u.done, withdrawn: r2(u.withdrawn || 0)
});

// ---------- Bot ----------
bot.onText(/\/start(?: (.+))?/, async (msg, m) => {
  const id = msg.from.id;
  const param = m[1] || "";
  const exists = await c.users.findOne({ id });
  if (!exists && param.startsWith("ref_")) {
    const ref = Number(param.slice(4));
    if (ref && ref !== id && (await c.users.findOne({ id: ref }))) {
      await c.users.insertOne({
        id, balance: 0, lifetime: 0, ads: 0, adsToday: 0, adsDay: today(), lastAd: 0, streak: 0,
        lastStreakDay: "", refBy: ref, refs: 0, invited: 0, refCredited: false, wallets: {},
        pinHash: null, done: [], withdrawn: 0, banned: false, created: new Date()
      });
      await c.users.updateOne({ id: ref }, { $inc: { invited: 1 } });
    }
  }
  await gate(id);
});

// ---------- /admin command (admins only) ----------
bot.onText(/^\/admin/, (msg) => {
  if (!cfg.ADMIN_IDS.includes(msg.from.id)) return;
  bot.sendMessage(msg.chat.id, "🛠 <b>Admin Panel</b>\n\nTap the button and log in with your ADMIN_KEY.", {
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: [[{ text: "Open Admin Panel", url: cfg.APP_URL + "/admin" }]] }
  });
});

// ---------- Force join ----------
const joinedCache = new Map();
async function notJoined(uid) {
  const hit = joinedCache.get(uid);
  if (hit && Date.now() - hit < 300000) return [];
  const out = [];
  for (const ch of cfg.FORCE_JOIN) {
    try {
      const m = await bot.getChatMember(ch, uid);
      if (!["member", "administrator", "creator"].includes(m.status)) out.push(ch);
    } catch (e) { console.log("join check failed for", ch, e.message); }
  }
  if (out.length) joinedCache.delete(uid); else joinedCache.set(uid, Date.now());
  return out;
}

function welcome(id) {
  return bot.sendMessage(id,
    "💎 <b>Welcome to Vortex USDT</b>\n\n" +
    "Watch ads, complete tasks, invite friends and withdraw <b>USDT</b> straight to your own wallet.\n\n" +
    "👇 Tap the button below to start earning.", {
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: [
      [{ text: "🚀 Open Vortex USDT", web_app: { url: cfg.APP_URL } }],
      [{ text: "📢 Official Channel", url: "https://t.me/" + cfg.OFFICIAL_CHANNEL.slice(1) },
       { text: "💸 Payouts", url: "https://t.me/" + cfg.PAYOUT_CHANNEL.slice(1) }]
    ] }
  });
}

async function gate(id) {
  const nj = await notJoined(id);
  if (!nj.length) return welcome(id);
  return bot.sendMessage(id,
    "⚠️ <b>Join our channels to continue</b>\n\nJoin all channels below, then tap <b>✅ I've Joined</b>.", {
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: [
      ...nj.map((ch) => [{ text: "📢 Join " + ch, url: "https://t.me/" + ch.slice(1) }]),
      [{ text: "✅ I've Joined", callback_data: "check_join" }]
    ] }
  });
}

bot.on("callback_query", async (q) => {
  if (q.data !== "check_join") return;
  joinedCache.delete(q.from.id);
  const nj = await notJoined(q.from.id);
  if (nj.length) return bot.answerCallbackQuery(q.id, { text: "❌ You have not joined all channels yet", show_alert: true });
  bot.answerCallbackQuery(q.id).catch(() => {});
  bot.deleteMessage(q.message.chat.id, q.message.message_id).catch(() => {});
  welcome(q.from.id);
});

// ---------- User API ----------
app.get("/api/config", async (req, res) => {
  const s = await getSettings();
  res.json({ blockId: cfg.ADSGRAM_BLOCK_ID, bot: cfg.BOT_USERNAME, official: cfg.OFFICIAL_CHANNEL, payout: cfg.PAYOUT_CHANNEL, chat: cfg.CHAT_GROUP, s });
});

app.post("/api/me", auth, async (req, res) => {
  const tasks = await c.tasks.find({ active: true }).sort({ pinned: -1, _id: -1 }).toArray();
  const wd = await c.withdrawals.find({ uid: req.user.id }).sort({ _id: -1 }).limit(30).toArray();
  res.json({ user: safe(req.user), tasks, withdrawals: wd, settings: await getSettings() });
});

app.post("/api/ad/complete", auth, async (req, res) => {
  const s = await getSettings(); const u = req.user;
  if (u.adsToday >= s.dailyAdLimit) return res.json({ error: "Daily ad limit reached" });
  if (Date.now() - u.lastAd < 15000) return res.json({ error: "Please wait a moment" });
  const upd = await c.users.findOneAndUpdate({ id: u.id }, {
    $inc: { balance: s.adReward, lifetime: s.adReward, ads: 1, adsToday: 1 }, $set: { lastAd: Date.now() }
  }, { returnDocument: "after" });
  const nu = upd.value || upd;
  // credit referrer once friend reaches required ads
  if (nu.refBy && !nu.refCredited && nu.ads >= s.referralAdsRequired) {
    await c.users.updateOne({ id: nu.id }, { $set: { refCredited: true } });
    await c.users.updateOne({ id: nu.refBy }, { $inc: { balance: s.referralReward, lifetime: s.referralReward, refs: 1 } });
    bot.sendMessage(nu.refBy, `🎉 A friend qualified! +${s.referralReward} USDT added.`).catch(() => {});
  }
  res.json({ ok: true, user: safe(nu) });
});

app.post("/api/streak", auth, async (req, res) => {
  const s = await getSettings(); const u = req.user;
  if (u.lastStreakDay === today()) return res.json({ error: "Already claimed today" });
  if (u.adsToday < 1) return res.json({ error: "Watch 1 ad first" });
  const y = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const streak = u.lastStreakDay === y ? u.streak + 1 : 1;
  const upd = await c.users.findOneAndUpdate({ id: u.id }, {
    $inc: { balance: s.streakReward, lifetime: s.streakReward }, $set: { streak, lastStreakDay: today() }
  }, { returnDocument: "after" });
  res.json({ ok: true, user: safe(upd.value || upd) });
});

app.post("/api/task/verify", auth, async (req, res) => {
  const u = req.user; const t = await c.tasks.findOne({ tid: req.body.tid, active: true });
  if (!t) return res.json({ error: "Task not found" });
  if (u.done.includes(t.tid)) return res.json({ error: "Already completed" });
  if (t.type === "telegram" && t.chat) {
    try {
      const m = await bot.getChatMember(t.chat, u.id);
      if (!["member", "administrator", "creator"].includes(m.status)) return res.json({ error: "Join first, then verify" });
    } catch (e) { return res.json({ error: "Could not verify. Make sure the bot is admin of the channel." }); }
  } else if (t.proof) return res.json({ error: "Upload proof for this task" });
  const upd = await c.users.findOneAndUpdate({ id: u.id, done: { $ne: t.tid } }, {
    $inc: { balance: t.reward, lifetime: t.reward }, $push: { done: t.tid }
  }, { returnDocument: "after" });
  if (!(upd.value || upd)) return res.json({ error: "Already completed" });
  res.json({ ok: true, user: safe(upd.value || upd) });
});

app.post("/api/task/proof", auth, async (req, res) => {
  const u = req.user; const { tid, image } = req.body;
  const t = await c.tasks.findOne({ tid, active: true });
  if (!t || !t.proof) return res.json({ error: "Invalid task" });
  if (u.done.includes(tid)) return res.json({ error: "Already completed" });
  if (await c.proofs.findOne({ uid: u.id, tid, status: "pending" })) return res.json({ error: "Proof already submitted" });
  if (!image || image.length > 3500000) return res.json({ error: "Image too large" });
  await c.proofs.insertOne({ uid: u.id, username: u.username, tid, title: t.title, reward: t.reward, image, status: "pending", at: new Date() });
  res.json({ ok: true, message: "Proof submitted for review" });
});

app.post("/api/wallet", auth, async (req, res) => {
  const { TRC20 = "", TON = "", BEP20 = "" } = req.body;
  const bad = (v, re) => v && !re.test(v);
  if (bad(TRC20, /^T[1-9A-HJ-NP-Za-km-z]{33}$/)) return res.json({ error: "Invalid TRC20 address" });
  if (bad(TON, /^(UQ|EQ)[A-Za-z0-9_-]{46}$/)) return res.json({ error: "Invalid TON address" });
  if (bad(BEP20, /^0x[a-fA-F0-9]{40}$/)) return res.json({ error: "Invalid BEP20 address" });
  await c.users.updateOne({ id: req.user.id }, { $set: { wallets: { TRC20, TON, BEP20 } } });
  res.json({ ok: true });
});

app.post("/api/pin", auth, async (req, res) => {
  const { pin } = req.body;
  if (req.user.pinHash) return res.json({ error: "PIN already set" });
  if (!/^\d{4}$/.test(pin || "")) return res.json({ error: "PIN must be 4 digits" });
  await c.users.updateOne({ id: req.user.id }, { $set: { pinHash: hashPin(pin) } });
  res.json({ ok: true });
});

// ---------- Auto payout (adapter) ----------
// Edit this function to match your payout provider's API.
async function sendPayout({ amount, network, address }) {
  const r = await fetch(process.env.PAYOUT_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + cfg.PAYOUT_API_KEY },
    body: JSON.stringify({ amount, currency: "USDT", network, address })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || "Payout failed");
  return j;
}

const mask = (a) => a.slice(0, 6) + "..." + a.slice(-5);
const tags = { BEP20: "#Bsc", TON: "#Ton", TRC20: "#Tron" };

app.post("/api/withdraw", auth, async (req, res) => {
  const s = await getSettings(); const u = req.user;
  const { amount, network, pin } = req.body; const amt = r2(Number(amount));
  if (!u.pinHash) return res.json({ error: "Set your PIN first" });
  if (hashPin(String(pin)) !== u.pinHash) return res.json({ error: "Wrong PIN" });
  if (!s.networks.includes(network)) return res.json({ error: "Invalid network" });
  const addr = (u.wallets || {})[network];
  if (!addr) return res.json({ error: `Save your ${network} address first` });
  if (!(amt >= s.minWithdraw && amt <= s.maxWithdraw)) return res.json({ error: `Amount must be ${s.minWithdraw} - ${s.maxWithdraw} USDT` });
  if (u.refs < s.withdrawNeedsReferrals) return res.json({ error: `Need ${s.withdrawNeedsReferrals} qualified referrals (${u.refs}/${s.withdrawNeedsReferrals})` });
  if (u.adsToday < s.withdrawNeedsDailyAds) return res.json({ error: `Watch ${s.withdrawNeedsDailyAds} ads today (${u.adsToday}/${s.withdrawNeedsDailyAds})` });
  const lock = await c.users.findOneAndUpdate({ id: u.id, balance: { $gte: amt } }, { $inc: { balance: -amt } });
  if (!(lock.value || lock)) return res.json({ error: "Insufficient balance" });
  const net = r2(amt - s.withdrawFee);
  const w = { uid: u.id, amount: amt, net, fee: s.withdrawFee, network, address: addr, status: "confirming", at: new Date() };
  const ins = await c.withdrawals.insertOne(w);
  try {
    // Manual mode when PAYOUT_API_URL is not set: admin pays by hand
    if (process.env.PAYOUT_API_URL) await sendPayout({ amount: net, network, address: addr });
    const adminMsg = `💸 <b>PAY THIS USER NOW</b>\n\n👤 User: ${u.name} (@${u.username || "-"})\n🆔 ID: <code>${u.id}</code>\n💰 Send: <b>${net.toFixed(2)} USDT</b>\n🌐 Network: ${network}\n📥 Address:\n<code>${addr}</code>`;
    cfg.ADMIN_IDS.forEach((a) => bot.sendMessage(a, adminMsg, { parse_mode: "HTML" }).catch(() => {}));
    await c.withdrawals.updateOne({ _id: ins.insertedId }, { $set: { status: "completed" } });
    await c.users.updateOne({ id: u.id }, { $inc: { withdrawn: net } });
    const text = `<b>VORTEX USDT WITHDRAWAL</b>\n💥 New Successful Payout\n🤖 Bot: @${cfg.BOT_USERNAME}\n💰 Amount: ${net.toFixed(2)} USDT\n🌐 Network: ${network} ${tags[network]}\n📥 Receiver: <code>${mask(addr)}</code>`;
    bot.sendMessage(cfg.PAYOUT_CHANNEL, text, {
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: [[{ text: "Open Vortex USDT", url: "https://t.me/" + cfg.BOT_USERNAME }]] }
    }).catch(() => {});
    res.json({ ok: true, message: `${net.toFixed(2)} USDT sent!` });
  } catch (e) {
    await c.users.updateOne({ id: u.id }, { $inc: { balance: amt } });
    await c.withdrawals.updateOne({ _id: ins.insertedId }, { $set: { status: "failed" } });
    res.json({ error: "Payout failed, balance refunded" });
  }
});

// ---------- Admin API ----------
const admin = (req, res, next) =>
  req.headers["x-admin-key"] === cfg.ADMIN_KEY ? next() : res.status(401).json({ error: "Bad key" });

app.get("/api/admin/overview", admin, async (req, res) => {
  res.json({
    settings: await getSettings(),
    tasks: await c.tasks.find().sort({ _id: -1 }).toArray(),
    proofs: await c.proofs.find({ status: "pending" }).sort({ _id: -1 }).limit(50).toArray(),
    users: await c.users.countDocuments(),
    paid: (await c.withdrawals.find({ status: "completed" }).toArray()).reduce((a, w) => a + w.net, 0)
  });
});

app.post("/api/admin/settings", admin, async (req, res) => {
  const nums = ["adReward", "dailyAdLimit", "streakReward", "referralReward", "referralAdsRequired",
    "minWithdraw", "maxWithdraw", "withdrawFee", "withdrawNeedsReferrals", "withdrawNeedsDailyAds"];
  const patch = {};
  nums.forEach((k) => { if (req.body[k] !== undefined && !isNaN(Number(req.body[k]))) patch[k] = Number(req.body[k]); });
  res.json({ ok: true, settings: await setSettings(patch) });
});

app.post("/api/admin/task", admin, async (req, res) => {
  const b = req.body;
  const t = {
    tid: b.tid || "t" + Date.now(), title: b.title, desc: b.desc || "", type: b.type || "telegram",
    url: b.url || "", chat: b.chat || "", reward: Number(b.reward) || 0.2,
    pinned: !!b.pinned, proof: b.type === "website" ? !!b.proof : false, active: b.active !== false
  };
  if (!t.title) return res.json({ error: "Title required" });
  await c.tasks.updateOne({ tid: t.tid }, { $set: t }, { upsert: true });
  res.json({ ok: true });
});

app.post("/api/admin/task/delete", admin, async (req, res) => {
  await c.tasks.deleteOne({ tid: req.body.tid });
  res.json({ ok: true });
});

app.post("/api/admin/proof", admin, async (req, res) => {
  const { id, approve } = req.body;
  const p = await c.proofs.findOne({ _id: id, status: "pending" });
  if (!p) return res.json({ error: "Not found" });
  if (approve) {
    await c.users.updateOne({ id: p.uid, done: { $ne: p.tid } }, { $inc: { balance: p.reward, lifetime: p.reward }, $push: { done: p.tid } });
    bot.sendMessage(p.uid, `✅ Task approved: ${p.title} (+${p.reward} USDT)`).catch(() => {});
  } else bot.sendMessage(p.uid, `❌ Proof rejected for: ${p.title}`).catch(() => {});
  await c.proofs.updateOne({ _id: p._id }, { $set: { status: approve ? "approved" : "rejected" } });
  res.json({ ok: true });
});

connect().then(() => app.listen(cfg.PORT, () => console.log("Vortex USDT running on " + cfg.PORT)));
