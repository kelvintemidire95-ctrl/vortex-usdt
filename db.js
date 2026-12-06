// Simple built-in database (no MongoDB needed). Saves to data.json.
const fs = require("fs");
const cfg = require("./config");

const FILE = process.env.DATA_FILE || "./data.json";
let data = {};
let seq = 0, timer = null;
const clone = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { fs.writeFileSync(FILE + ".tmp", JSON.stringify(data)); fs.renameSync(FILE + ".tmp", FILE); } catch (e) { console.log("save error", e.message); }
  }, 400);
}
process.on("SIGTERM", () => { try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) {} process.exit(0); });

function match(doc, q) {
  return Object.keys(q || {}).every((k) => {
    const want = q[k], have = doc[k];
    if (want && typeof want === "object" && !Array.isArray(want)) {
      if ("$ne" in want) return Array.isArray(have) ? !have.includes(want.$ne) : have !== want.$ne;
      if ("$gte" in want) return have >= want.$gte;
      return true;
    }
    return have === want;
  });
}
function apply(doc, u) {
  Object.assign(doc, u.$set || {});
  for (const k in u.$inc || {}) doc[k] = (doc[k] || 0) + u.$inc[k];
  for (const k in u.$push || {}) (doc[k] = doc[k] || []).push(u.$push[k]);
}

class Coll {
  constructor(name) { this.name = name; if (!data[name]) data[name] = []; }
  get docs() { return data[this.name]; }
  async createIndex() {}
  async findOne(q) { return clone(this.docs.find((d) => match(d, q))) || null; }
  find(q) {
    let rows = this.docs.filter((d) => match(d, q));
    const cur = {
      sort(s) { rows = rows.slice().sort((a, b) => { for (const k in s) { if (a[k] === b[k]) continue; return (a[k] > b[k] ? 1 : -1) * s[k]; } return 0; }); return cur; },
      limit(n) { rows = rows.slice(0, n); return cur; },
      async toArray() { return clone(rows); }
    };
    return cur;
  }
  async countDocuments(q) { return this.docs.filter((d) => match(d, q)).length; }
  async insertOne(doc) {
    const d = clone(doc);
    if (d._id === undefined) d._id = String(Date.now()).padStart(15, "0") + String(++seq).padStart(6, "0");
    this.docs.push(d); save(); return { insertedId: d._id };
  }
  async updateOne(q, u, opts = {}) {
    let d = this.docs.find((x) => match(x, q));
    if (!d && opts.upsert) {
      d = {}; Object.keys(q).forEach((k) => { if (typeof q[k] !== "object") d[k] = q[k]; });
      if (d._id === undefined) d._id = String(Date.now()).padStart(15, "0") + String(++seq).padStart(6, "0");
      this.docs.push(d);
    }
    if (d) { apply(d, u); save(); }
    return { matchedCount: d ? 1 : 0 };
  }
  async findOneAndUpdate(q, u, opts = {}) {
    const d = this.docs.find((x) => match(x, q));
    if (!d) return null;
    const before = clone(d);
    apply(d, u); save();
    return opts.returnDocument === "after" ? clone(d) : before;
  }
  async deleteOne(q) { const i = this.docs.findIndex((d) => match(d, q)); if (i >= 0) { this.docs.splice(i, 1); save(); } }
}

const c = {};
async function connect() {
  try { data = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) { data = {}; }
  ["users", "tasks", "withdrawals", "proofs", "settings"].forEach((n) => (c[n] = new Coll(n)));
  console.log("Database ready");
}
async function getSettings() {
  const row = await c.settings.findOne({ _id: "main" });
  return { ...cfg.DEFAULTS, ...(row ? row.v : {}) };
}
async function setSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await c.settings.updateOne({ _id: "main" }, { $set: { v: next } }, { upsert: true });
  return next;
}
module.exports = { connect, c, getSettings, setSettings };
