const { MongoClient } = require("mongodb");
const cfg = require("./config");

let db;
const c = {};

async function connect() {
  const client = new MongoClient(cfg.MONGO_URI);
  await client.connect();
  db = client.db("vortex_usdt");
  c.users = db.collection("users");
  c.tasks = db.collection("tasks");
  c.withdrawals = db.collection("withdrawals");
  c.proofs = db.collection("proofs");
  c.settings = db.collection("settings");
  await c.users.createIndex({ id: 1 }, { unique: true });
  await c.tasks.createIndex({ tid: 1 }, { unique: true });
  console.log("MongoDB connected");
}

async function getSettings() {
  const row = await c.settings.findOne({ _id: "main" });
  return { ...cfg.DEFAULTS, ...(row ? row.v : {}) };
}

async function setSettings(patch) {
  const cur = await getSettings();
  const next = { ...cur, ...patch };
  await c.settings.updateOne({ _id: "main" }, { $set: { v: next } }, { upsert: true });
  return next;
}

module.exports = { connect, c, getSettings, setSettings };
