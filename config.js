// Vortex USDT - config.js
// Secrets come from Render environment variables. Defaults below can be
// changed later from the admin panel (stored in MongoDB).

module.exports = {
  // ---- Environment (set these on Render) ----
  BOT_TOKEN: process.env.BOT_TOKEN || "",
  BOT_USERNAME: process.env.BOT_USERNAME || "VortexUSDTBot",
  APP_URL: process.env.APP_URL || "",            // your Render URL
  MONGO_URI: process.env.MONGO_URI || "",
  ADMIN_IDS: (process.env.ADMIN_IDS || "").split(",").filter(Boolean).map(Number),
  ADMIN_KEY: process.env.ADMIN_KEY || "change-me", // password for /admin.html
  PAYOUT_API_KEY: process.env.PAYOUT_API_KEY || "",
  PORT: process.env.PORT || 3000,

  // ---- Channels ----
  OFFICIAL_CHANNEL: "@TGKYROUPDATESS",
  PAYOUT_CHANNEL: "@TGCRYPTOUPDATEZ",
  CHAT_GROUP: "https://t.me/TGCRYPTOUPDATEZZ",
  // Users must join these before using the bot/app (bot must be ADMIN in each)
  FORCE_JOIN: ["@TGKYROUPDATESS", "@TGCRYPTOUPDATEZ"],

  // ---- AdsGram ----
  ADSGRAM_BLOCK_ID: process.env.ADSGRAM_BLOCK_ID || "",

  // ---- Default rewards (editable in admin) ----
  DEFAULTS: {
    adReward: 0.15,           // USDT per ad
    dailyAdLimit: 35,         // ads per day
    streakReward: 0.25,       // daily check-in (needs 1 ad)
    referralReward: 1.0,      // USDT per qualified invite
    referralAdsRequired: 20,  // ads friend must watch
    minWithdraw: 10,
    maxWithdraw: 20,
    withdrawFee: 0.8,
    withdrawNeedsReferrals: 7,
    withdrawNeedsDailyAds: 15,
    networks: ["TRC20", "TON", "BEP20"]
  }
};
