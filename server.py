import os, json, hmac, hashlib, sqlite3, threading, time
from urllib.parse import parse_qsl
from flask import Flask, request, jsonify, send_from_directory
import telebot
from telebot import types

TOKEN = os.environ["BOT_TOKEN"]
ADMINS = [int(x) for x in os.environ.get("ADMIN_IDS", "").split(",") if x.strip()]
URL = os.environ.get("WEBAPP_URL", "")
bot = telebot.TeleBot(TOKEN, parse_mode="HTML")
app = Flask(__name__, static_folder=None)
db = sqlite3.connect(os.environ.get("DB_PATH", "vortex.db"), check_same_thread=False)
L = threading.Lock()
db.executescript("""
create table if not exists users(uid integer primary key, state text default '{}', adj text default '{}', ref integer, banned integer default 0, ts integer);
create table if not exists kv(k text primary key, v text);
create table if not exists wd(id integer primary key autoincrement, uid integer, amt real, net text, addr text, st text default 'pending', ts integer);
create table if not exists used(uid integer, code text, primary key(uid, code));
""")

DEF = {"bot": os.environ.get("BOT_USERNAME", "VortexUSDTBot"), "min": 1, "max": 20, "fee": 0.10,
       "needRefs": 0, "needTasks": 2, "joinBonus": 0.05, "taskBonus": 0.03, "daily": 0.02,
       "codes": {"WELCOME": 0.05},
       "tasks": [
           {"id": 1, "k": "tg", "t": "Join Official Channel", "d": "Join our official channel, then verify.", "r": 0.05, "url": "https://t.me/TGKYROUPDATESS", "chat": "@TGKYROUPDATESS"},
           {"id": 2, "k": "tg", "t": "Join Chat Group", "d": "Join the community chat, then verify.", "r": 0.05, "url": "https://t.me/TGCRYPTOUPDATEZZ", "chat": "@TGCRYPTOUPDATEZZ"},
           {"id": 6, "k": "tg", "t": "Join Payout Channel", "d": "Join the payout proof channel, then verify.", "r": 0.05, "url": "https://t.me/TGCRYPTOUPDATEZ", "chat": "@TGCRYPTOUPDATEZ"}]}


def ex(sql, a=()):
    with L:
        c = db.execute(sql, a); db.commit(); return c


def q(sql, a=(), one=False):
    r = ex(sql, a).fetchall()
    return (r[0] if r else None) if one else r


def cfg():
    r = q("select v from kv where k='cfg'", one=True)
    c = json.loads(json.dumps(DEF))
    if r: c.update(json.loads(r[0]))
    return c


def setcfg(c): ex("insert or replace into kv values('cfg',?)", (json.dumps(c),))


def ensure(uid, ref=None):
    if q("select 1 from users where uid=?", (uid,), True): return False
    ex("insert into users(uid,ref,ts) values(?,?,?)", (uid, ref, int(time.time()))); return True


def credit(uid, bal=0, inv=0):
    r = q("select adj from users where uid=?", (uid,), True)
    if not r: return
    a = json.loads(r[0]); a["bal"] = a.get("bal", 0) + bal; a["inv"] = a.get("inv", 0) + inv
    if inv: a["refE"] = a.get("refE", 0) + bal
    ex("update users set adj=? where uid=?", (json.dumps(a), uid))


def auth(init):
    try:
        d = dict(parse_qsl(init)); h = d.pop("hash")
        s = "\n".join(f"{k}={v}" for k, v in sorted(d.items()))
        k = hmac.new(b"WebAppData", TOKEN.encode(), hashlib.sha256).digest()
        if hmac.new(k, s.encode(), hashlib.sha256).hexdigest() != h: return None
        return json.loads(d["user"])["id"]
    except Exception:
        return None


def body():
    b = request.get_json(silent=True) or {}
    return b, auth(b.get("initData", ""))


def banned(uid):
    r = q("select banned from users where uid=?", (uid,), True)
    return bool(r and r[0])


# ---------- API ----------
@app.route("/")
def index(): return send_from_directory(".", "index.html")


@app.route("/<f>")
def assets(f):
    if f in ("style.css", "app.js"): return send_from_directory(".", f)
    return "Not found", 404


@app.route("/api/config")
def api_config():
    c = cfg(); c.pop("codes", None); return jsonify(c)


@app.route("/api/me", methods=["POST"])
def api_me():
    b, uid = body()
    if not uid: return jsonify(err="auth"), 401
    ensure(uid)
    st, adj, ban = q("select state,adj,banned from users where uid=?", (uid,), True)
    st, adj = json.loads(st), json.loads(adj)
    if adj:
        st["bal"] = st.get("bal", 0) + adj.get("bal", 0)
        if adj.get("bal", 0) > 0: st["life"] = st.get("life", 0) + adj["bal"]
        st["inv"] = st.get("inv", 0) + adj.get("inv", 0)
        st["refE"] = st.get("refE", 0) + adj.get("refE", 0)
        ex("update users set state=?, adj='{}' where uid=?", (json.dumps(st), uid))
    fee = cfg()["fee"]
    wd = [[round(r[0] - fee, 2), r[1], time.strftime("%x", time.localtime(r[2])), r[3]]
          for r in q("select amt,net,ts,st from wd where uid=? order by id desc limit 30", (uid,))]
    return jsonify(state=st, wd=wd, banned=bool(ban))


@app.route("/api/save", methods=["POST"])
def api_save():
    b, uid = body()
    if not uid: return jsonify(err="auth"), 401
    st = b.get("state") or {}
    st.pop("hist", None)
    ex("update users set state=? where uid=?", (json.dumps(st), uid))
    return jsonify(ok=True)


@app.route("/api/verify", methods=["POST"])
def api_verify():
    b, uid = body()
    if not uid or banned(uid): return jsonify(ok=False)
    t = next((x for x in cfg()["tasks"] if x["id"] == b.get("tid")), None)
    if not t: return jsonify(ok=False)
    if not t.get("chat"): return jsonify(ok=True)
    try:
        return jsonify(ok=bot.get_chat_member(t["chat"], uid).status in ("member", "administrator", "creator"))
    except Exception:
        return jsonify(ok=False)


@app.route("/api/redeem", methods=["POST"])
def api_redeem():
    b, uid = body()
    if not uid or banned(uid): return jsonify(ok=False, err="Not allowed")
    code = str(b.get("code", "")).strip().upper()
    amt = cfg()["codes"].get(code)
    if not amt: return jsonify(ok=False, err="Invalid code")
    if q("select 1 from used where uid=? and code=?", (uid, code), True): return jsonify(ok=False, err="Code already used")
    ex("insert into used values(?,?)", (uid, code))
    return jsonify(ok=True, amt=amt)


@app.route("/api/withdraw", methods=["POST"])
def api_withdraw():
    b, uid = body()
    c = cfg()
    if not uid or banned(uid): return jsonify(ok=False, err="Not allowed")
    try: a = float(b.get("amount"))
    except Exception: return jsonify(ok=False, err="Bad amount")
    if a < c["min"] or a > c["max"]: return jsonify(ok=False, err="Amount out of range")
    st = json.loads(q("select state from users where uid=?", (uid,), True)[0])
    if a > st.get("bal", 0) + 1e-9: return jsonify(ok=False, err="Insufficient balance")
    wid = ex("insert into wd(uid,amt,net,addr,ts) values(?,?,?,?,?)", (uid, a, b.get("net"), b.get("addr"), int(time.time()))).lastrowid
    st["bal"] = st.get("bal", 0) - a
    ex("update users set state=? where uid=?", (json.dumps(st), uid))
    kb = types.InlineKeyboardMarkup()
    kb.add(types.InlineKeyboardButton("✅ Approve", callback_data=f"w:ok:{wid}"), types.InlineKeyboardButton("❌ Reject", callback_data=f"w:no:{wid}"))
    for ad in ADMINS:
        try: bot.send_message(ad, f"💸 <b>New withdrawal #{wid}</b>\nUser: <code>{uid}</code>\nAmount: {a:.2f} USDT (net {a - c['fee']:.2f})\nNetwork: {b.get('net')}\nAddress: <code>{b.get('addr')}</code>", reply_markup=kb)
        except Exception: pass
    return jsonify(ok=True, id=wid)


# ---------- BOT ----------
def is_admin(m): return m.from_user.id in ADMINS


@bot.message_handler(commands=["start"])
def start(m):
    p = m.text.split()
    ref = int(p[1][4:]) if len(p) > 1 and p[1].startswith("ref_") and p[1][4:].isdigit() else None
    if ref == m.from_user.id: ref = None
    new = ensure(m.from_user.id, ref)
    if new and ref and q("select 1 from users where uid=?", (ref,), True):
        credit(ref, cfg()["joinBonus"], 1)
        try: bot.send_message(ref, f"🎉 A friend joined! +{cfg()['joinBonus']:.2f} USDT")
        except Exception: pass
    kb = types.InlineKeyboardMarkup()
    kb.add(types.InlineKeyboardButton("Open Vortex USDT", web_app=types.WebAppInfo(URL)))
    bot.send_message(m.chat.id, f"Welcome to <b>Vortex USDT</b>, {m.from_user.first_name}!\n\nComplete tasks, invite friends and withdraw USDT to TRC20, TON or BEP20.", reply_markup=kb)


def panel():
    kb = types.InlineKeyboardMarkup(row_width=2)
    for t, d in [("📊 Stats", "stats"), ("💸 Withdrawals", "wd"), ("📢 Broadcast", "bc"), ("➕ Add task", "addtask"),
                 ("🗑 Delete task", "deltask"), ("🎁 Gift codes", "codes"), ("⚙️ Settings", "set"),
                 ("💰 Add/Remove balance", "bal"), ("🚫 Ban/Unban", "ban"), ("👤 User info", "info")]:
        kb.add(types.InlineKeyboardButton(t, callback_data="a:" + d))
    return kb


@bot.message_handler(commands=["admin"])
def admin(m):
    if is_admin(m): bot.send_message(m.chat.id, "🛠 <b>Vortex USDT Admin Panel</b>", reply_markup=panel())


def ask(c, text, fn):
    msg = bot.send_message(c.message.chat.id, text); bot.register_next_step_handler(msg, fn)


@bot.callback_query_handler(func=lambda c: c.from_user.id in ADMINS)
def cb(c):
    k = c.data.split(":"); bot.answer_callback_query(c.id); ch = c.message.chat.id
    if k[0] == "w":
        r = q("select uid,amt,st from wd where id=?", (k[2],), True)
        if not r or r[2] != "pending": return bot.send_message(ch, "Already handled.")
        uid, amt, _ = r
        if k[1] == "ok":
            ex("update wd set st='paid' where id=?", (k[2],)); bot.send_message(ch, f"✅ #{k[2]} marked paid.")
            try: bot.send_message(uid, f"✅ Your withdrawal of {amt - cfg()['fee']:.2f} USDT was paid.")
            except Exception: pass
        else:
            ex("update wd set st='rejected' where id=?", (k[2],)); credit(uid, amt); bot.send_message(ch, f"❌ #{k[2]} rejected and refunded.")
            try: bot.send_message(uid, f"❌ Your withdrawal of {amt:.2f} USDT was rejected and refunded.")
            except Exception: pass
        return
    a = k[1]; C = cfg()
    if k[0] == "d":
        C["tasks"] = [t for t in C["tasks"] if str(t["id"]) != a]; setcfg(C); return bot.send_message(ch, "🗑 Task deleted.")
    if k[0] == "s":
        return ask(c, f"Send new value for <b>{a}</b> (current: {C.get(a)})", lambda m: setval(m, a))
    if a == "stats":
        n = q("select count(*) from users", one=True)[0]; t = q("select count(*) from users where ts>?", (time.time() - 86400,), True)[0]
        p = q("select count(*),coalesce(sum(amt),0) from wd where st='pending'", one=True); d = q("select count(*),coalesce(sum(amt),0) from wd where st='paid'", one=True)
        bot.send_message(ch, f"📊 <b>Stats</b>\nUsers: {n} (+{t} today)\nPending withdrawals: {p[0]} ({p[1]:.2f} USDT)\nPaid: {d[0]} ({d[1]:.2f} USDT)\nTasks: {len(C['tasks'])} · Codes: {len(C['codes'])}")
    elif a == "wd":
        rows = q("select id,uid,amt,net,addr from wd where st='pending' order by id limit 10")
        if not rows: bot.send_message(ch, "No pending withdrawals.")
        for i, u, am, n, ad in rows:
            kb = types.InlineKeyboardMarkup(); kb.add(types.InlineKeyboardButton("✅ Approve", callback_data=f"w:ok:{i}"), types.InlineKeyboardButton("❌ Reject", callback_data=f"w:no:{i}"))
            bot.send_message(ch, f"💸 #{i} · user <code>{u}</code>\n{am:.2f} USDT · {n}\n<code>{ad}</code>", reply_markup=kb)
    elif a == "bc": ask(c, "Send the broadcast message:", broadcast)
    elif a == "addtask": ask(c, "Send:\n<code>kind|title|description|reward|url|@chat</code>\nkind = tg or web. @chat is optional (bot must be admin there to verify joins).", addtask)
    elif a == "deltask":
        kb = types.InlineKeyboardMarkup()
        for t in C["tasks"]: kb.add(types.InlineKeyboardButton(f"{t['id']} · {t['t']}", callback_data=f"d:{t['id']}"))
        bot.send_message(ch, "Pick a task to delete:", reply_markup=kb)
    elif a == "codes": ask(c, "Codes: " + (", ".join(f"{x}={y}" for x, y in C["codes"].items()) or "none") + "\n\nSend <code>CODE amount</code> to add or update. Send <code>CODE 0</code> to delete.", addcode)
    elif a == "set":
        kb = types.InlineKeyboardMarkup(row_width=3)
        for x in ["min", "max", "fee", "joinBonus", "taskBonus", "daily", "needRefs", "needTasks", "bot"]: kb.add(types.InlineKeyboardButton(f"{x}: {C[x]}", callback_data="s:" + x))
        bot.send_message(ch, "⚙️ Settings:", reply_markup=kb)
    elif a == "bal": ask(c, "Send <code>user_id amount</code> (negative to deduct):", balance)
    elif a == "ban": ask(c, "Send the user id to ban/unban:", ban)
    elif a == "info": ask(c, "Send the user id:", info)


def setval(m, key):
    C = cfg()
    try: C[key] = m.text.strip().lstrip("@") if key == "bot" else float(m.text)
    except Exception: return bot.reply_to(m, "Invalid value.")
    setcfg(C); bot.reply_to(m, f"✅ {key} = {C[key]}")


def broadcast(m):
    ok = 0
    for (u,) in q("select uid from users where banned=0"):
        try: bot.copy_message(u, m.chat.id, m.message_id); ok += 1; time.sleep(0.05)
        except Exception: pass
    bot.reply_to(m, f"📢 Sent to {ok} users.")


def addtask(m):
    try:
        p = [x.strip() for x in m.text.split("|")]; C = cfg()
        t = {"id": max([x["id"] for x in C["tasks"]] + [0]) + 1, "k": p[0], "t": p[1], "d": p[2], "r": float(p[3]), "url": p[4]}
        if len(p) > 5 and p[5]: t["chat"] = p[5]
        C["tasks"].append(t); setcfg(C); bot.reply_to(m, f"✅ Task #{t['id']} added.")
    except Exception: bot.reply_to(m, "Wrong format.")


def addcode(m):
    try:
        c, a = m.text.split(); C = cfg(); c = c.upper()
        if float(a) == 0: C["codes"].pop(c, None)
        else: C["codes"][c] = float(a)
        setcfg(C); bot.reply_to(m, "✅ Codes updated.")
    except Exception: bot.reply_to(m, "Wrong format.")


def balance(m):
    try:
        u, a = m.text.split(); credit(int(u), float(a)); bot.reply_to(m, f"✅ {a} USDT applied to {u}.")
    except Exception: bot.reply_to(m, "Wrong format.")


def ban(m):
    try:
        u = int(m.text); r = q("select banned from users where uid=?", (u,), True)
        if not r: return bot.reply_to(m, "User not found.")
        ex("update users set banned=? where uid=?", (0 if r[0] else 1, u)); bot.reply_to(m, "✅ Unbanned." if r[0] else "🚫 Banned.")
    except Exception: bot.reply_to(m, "Wrong id.")


def info(m):
    try:
        u = int(m.text); r = q("select state,ref,banned from users where uid=?", (u,), True)
        if not r: return bot.reply_to(m, "User not found.")
        s = json.loads(r[0])
        bot.reply_to(m, f"👤 <code>{u}</code>\nBalance: {s.get('bal', 0):.2f}\nLifetime: {s.get('life', 0):.2f}\nTasks: {len(s.get('done', []))}\nInvited: {s.get('inv', 0)}\nReferred by: {r[1]}\nBanned: {bool(r[2])}")
    except Exception: bot.reply_to(m, "Wrong id.")


if __name__ == "__main__":
    threading.Thread(target=bot.infinity_polling, daemon=True).start()
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 10000)))
