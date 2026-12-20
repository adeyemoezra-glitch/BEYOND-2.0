require("dotenv").config();
const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const path = require("path");
const fs = require("fs");
const { getAIConfig, createChatCompletion } = require("./src/ai/provider");
const { initialDifficultyState, buildHint, recordDeductionAttempt } = require("./src/engine/adaptive");
const CASE_CATALOG = require("./src/case-catalog");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const production = process.env.NODE_ENV === "production";
const dataDir = path.join(__dirname, "data");
fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, "beyond.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS progress (
  user_id INTEGER PRIMARY KEY,
  state_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  character_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
`);

const initialState = () => ({
  caseId: "forgotten-city",
  visited: ["harbour"],
  clues: [],
  flags: {},
  notes: [],
  ending: null,
  difficulty: initialDifficultyState(),
  updatedAt: new Date().toISOString()
});

const CASE = {
  id: "forgotten-city",
  title: "The Forgotten City",
  chapter: "Chapter 01 · The Missing Cartographer",
  intro: "Cartographer Elias Voss vanished from the harbour district. His boat was found untouched, his final map altered, and the city's clock stopped at an impossible hour.",
  truth: {
    culprit: "Elias Voss",
    explanation: "Elias staged his disappearance to hide beneath the old city while protecting a map that reveals a sealed archive. The evidence points to the underground passage, not an attack at the harbour."
  },
  locations: [
    { id: "harbour", name: "The Harbour", desc: "A quiet stretch of docks. Elias's boat sits exactly where it was left.", actions: [
      { id: "boat", title: "Inspect the untouched boat", clue: "untouched-boat", text: "The boat is secured and dry. Nothing suggests a hurried departure." }
    ]},
    { id: "market", name: "Night Market", desc: "Lanterns glow over narrow stalls. Traders remember an unusual visitor.", actions: [
      { id: "lantern", title: "Examine the blue lantern", clue: "blue-lantern", text: "A blue lantern has fresh wax beneath it. Someone used it recently to mark a route." }
    ]},
    { id: "clocktower", name: "The Clocktower", desc: "The city clock has stopped, though its mechanism is still running.", actions: [
      { id: "clock", title: "Inspect the frozen clock", clue: "frozen-clock", text: "The hands were deliberately held in place. The stopped time is a signal, not a malfunction." }
    ]},
    { id: "archive", name: "The Map Room", desc: "A cramped room where Elias's last map was kept.", actions: [
      { id: "map", title: "Compare the altered map", clue: "altered-map", text: "A section of the map has been changed. A faint mark connects the old well to a passage beneath the city." }
    ]},
    { id: "underground", name: "The Underground", desc: "A stone passage beneath the city. The blue lantern mark appears again.", locked: true, actions: [
      { id: "trace", title: "Follow the marked passage", clue: "hidden-passage", text: "The passage leads to a concealed room. Someone has been living here recently, and a fresh copy of Elias's map is on the table." }
    ]}
  ],
  hints: [
    { text: "Start by checking whether the harbour evidence supports the idea that Elias left by boat." },
    { text: "Compare the blue lantern with the altered map. Both point toward a route rather than a departure." },
    { text: "The strongest explanation must account for the untouched boat, the route marker and the altered map together." }
  ],
  characters: [
    { id: "jonas", name: "Jonas", role: "Harbourmaster", tone: "Cautious, practical, protective of the harbour", knowledge: "He saw Elias's boat before dawn and confirms it was not used to leave. He does not know where Elias went." },
    { id: "mira", name: "Mira", role: "Market vendor", tone: "Observant, quick-witted, wary of rumours", knowledge: "She noticed a grey-coated visitor carrying a blue lantern toward the old well. She did not see their face." },
    { id: "visitor", name: "The Grey-Coated Visitor", role: "Unknown visitor", tone: "Guarded, indirect, evasive but not hostile", knowledge: "The visitor knows the blue lantern is a route marker. They will only discuss it after the player finds the altered map." }
  ]
};

function freshState() { return initialState(); }
function getState(userId) {
  const row = db.prepare("SELECT state_json FROM progress WHERE user_id = ?").get(userId);
  if (!row) return freshState();
  try { return JSON.parse(row.state_json); } catch { return freshState(); }
}
function saveState(userId, state) {
  state.updatedAt = new Date().toISOString();
  db.prepare(`INSERT INTO progress(user_id,state_json,updated_at) VALUES(?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET state_json=excluded.state_json, updated_at=CURRENT_TIMESTAMP`)
    .run(userId, JSON.stringify(state));
}
function safeUser(user) { return { id: user.id, username: user.username, email: user.email }; }
function auth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Please sign in to continue." });
  next();
}
function publicCase(state) {
  return {
    id: CASE.id, title: CASE.title, chapter: CASE.chapter, intro: CASE.intro,
    locations: CASE.locations.map(l => ({ id:l.id, name:l.name, desc:l.desc, locked:l.locked && !(state.clues.includes("altered-map") && state.clues.includes("blue-lantern")), actions:l.actions })),
    characters: CASE.characters.map(c => ({ id:c.id, name:c.name, role:c.role }))
  };
}
function addClue(state, clue) {
  if (!state.clues.includes(clue)) state.clues.push(clue);
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "40kb" }));
app.use(session({
  store: new SQLiteStore({ db: "sessions.sqlite", dir: dataDir }),
  secret: process.env.SESSION_SECRET || "development-only-change-this-secret",
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: production, maxAge: 1000 * 60 * 60 * 24 * 14 }
}));
app.use(express.static(path.join(__dirname, "public")));

app.post("/api/register", async (req, res) => {
  const { username, email, password } = req.body || {};
  if (!username || !email || !password || String(username).trim().length < 3 || String(password).length < 8)
    return res.status(400).json({ error: "Use a username of at least 3 characters, a valid email and a password of at least 8 characters." });
  const cleanUser = String(username).trim().slice(0, 24);
  const cleanEmail = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ error: "Enter a valid email address." });
  try {
    const hash = await bcrypt.hash(String(password), 12);
    const info = db.prepare("INSERT INTO users(username,email,password_hash) VALUES(?,?,?)").run(cleanUser, cleanEmail, hash);
    req.session.userId = Number(info.lastInsertRowid);
    saveState(req.session.userId, freshState());
    res.json({ user: { id: Number(info.lastInsertRowid), username: cleanUser, email: cleanEmail } });
  } catch (e) {
    res.status(409).json({ error: "That username or email is already registered." });
  }
});
app.post("/api/login", async (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(String(email || "").trim().toLowerCase());
  if (!user || !(await bcrypt.compare(String(password || ""), user.password_hash)))
    return res.status(401).json({ error: "Email or password is incorrect." });
  req.session.userId = user.id;
  res.json({ user: safeUser(user) });
});
app.post("/api/logout", auth, (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get("/api/me", (req, res) => {
  if (!req.session.userId) return res.json({ user: null });
  const user = db.prepare("SELECT id,username,email FROM users WHERE id=?").get(req.session.userId);
  res.json({ user: user || null });
});
app.get("/api/game", auth, (req, res) => {
  const state = getState(req.session.userId);
  res.json({ case: publicCase(state), state, caseCatalog: CASE_CATALOG, aiEnabled: Boolean(getAIConfig().apiKey), aiProvider: getAIConfig().provider });
});
app.post("/api/action", auth, (req, res) => {
  const { locationId, actionId } = req.body || {};
  const state = getState(req.session.userId);
  const location = CASE.locations.find(l => l.id === locationId);
  if (!location) return res.status(404).json({ error: "Location not found." });
  const undergroundUnlocked = state.clues.includes("altered-map") && state.clues.includes("blue-lantern");
  if (location.locked && !undergroundUnlocked) return res.status(403).json({ error: "That location is still locked. Find the map and lantern clues first." });
  const action = location.actions.find(a => a.id === actionId);
  if (!action) return res.status(404).json({ error: "Action not found." });
  if (!state.visited.includes(locationId)) state.visited.push(locationId);
  const already = state.clues.includes(action.clue);
  addClue(state, action.clue);
  saveState(req.session.userId, state);
  res.json({ state, result: already ? "You have already recorded this evidence." : action.text, newClue: !already, unlocked: state.clues.includes("altered-map") && state.clues.includes("blue-lantern") });
});
app.post("/api/visit", auth, (req, res) => {
  const state = getState(req.session.userId);
  const id = req.body?.locationId;
  const loc = CASE.locations.find(l => l.id === id);
  if (!loc) return res.status(404).json({ error: "Location not found." });
  if (loc.locked && !(state.clues.includes("altered-map") && state.clues.includes("blue-lantern")))
    return res.status(403).json({ error: "Find the altered map and blue lantern first." });
  if (!state.visited.includes(id)) state.visited.push(id);
  saveState(req.session.userId, state);
  res.json({ state });
});
app.post("/api/notes", auth, (req, res) => {
  const note = String(req.body?.note || "").trim().slice(0, 500);
  if (!note) return res.status(400).json({ error: "Write a note first." });
  const state = getState(req.session.userId);
  state.notes.unshift({ id: Date.now(), text: note });
  state.notes = state.notes.slice(0, 30);
  saveState(req.session.userId, state);
  res.json({ state });
});
app.post("/api/deduce", auth, (req, res) => {
  const state = getState(req.session.userId);
  const suspect = String(req.body?.suspect || "");
  const theory = String(req.body?.theory || "");
  if (state.clues.length < 3) return res.status(400).json({ error: "Gather at least three clues before submitting a deduction." });
  const correct = suspect === CASE.truth.culprit && theory === "staged";
  recordDeductionAttempt(state, correct);
  state.ending = correct ? "solved" : "incomplete";
  saveState(req.session.userId, state);
  res.json({ correct, state, message: correct ? "Case solved. Your evidence supports the conclusion that Elias staged his disappearance and is hiding beneath the city." : "Your theory does not yet fit all the evidence. Revisit the clues and test another explanation." });
});
app.post("/api/hint", auth, (req, res) => {
  const state = getState(req.session.userId);
  const result = buildHint(state, CASE);
  state.difficulty ||= initialDifficultyState();
  state.difficulty.lastHintAt = new Date().toISOString();
  saveState(req.session.userId, state);
  res.json({ ...result, state });
});
app.get("/api/cases", auth, (req, res) => res.json({ cases: CASE_CATALOG }));

app.post("/api/reset", auth, (req, res) => {
  const state = freshState();
  saveState(req.session.userId, state);
  res.json({ state, case: publicCase(state) });
});

const fallbackReply = (character, message, state) => {
  const q = message.toLowerCase();
  if (character.id === "jonas") {
    if (q.includes("boat") || q.includes("harbour")) return "The boat was still secured when I checked. No one sailed away in it. I can tell you that much.";
    return "I keep the harbour running. I saw no sign of a struggle, and I would rather not turn a quiet dock into a rumour mill.";
  }
  if (character.id === "mira") {
    if (q.includes("lantern") || q.includes("blue")) return "Blue light, yes. I saw it near the old well. The person carrying it kept their head down.";
    return "People pass through the market every night. I remember the ones who behave as if they do not want to be remembered.";
  }
  if (!state.clues.includes("altered-map")) return "I have no reason to speak about the old routes. Find out what was changed on Elias's map first.";
  return "The lantern marks a path, not a person. Follow the mark beneath the old well. That is all I will say for now.";
};

app.post("/api/chat", auth, async (req, res) => {
  const { characterId, message } = req.body || {};
  const text = String(message || "").trim().slice(0, 700);
  const character = CASE.characters.find(c => c.id === characterId);
  if (!character || !text) return res.status(400).json({ error: "Choose a character and enter a message." });
  const userId = req.session.userId;
  const state = getState(userId);
  db.prepare("INSERT INTO chat_messages(user_id,character_id,role,content) VALUES(?,?,?,?)").run(userId, characterId, "user", text);

  let reply = fallbackReply(character, text, state);
  let aiUsed = false;
  const config = getAIConfig();
  if (config.apiKey) {
    const history = db.prepare("SELECT role,content FROM chat_messages WHERE user_id=? AND character_id=? ORDER BY id DESC LIMIT 10").all(userId, characterId).reverse();
    const system = `You are ${character.name}, ${character.role}, in an original fictional detective mystery. Personality: ${character.tone}. Your knowledge boundary: ${character.knowledge}. Current player evidence: ${state.clues.join(", ") || "none"}. Canonical case facts: Elias Voss staged his disappearance and is hiding beneath the city; the untouched boat means he did not sail away; the blue lantern marks a route; the altered map points to a hidden underground passage. Stay in character, answer naturally in 1-4 short sentences, do not invent evidence, do not reveal facts your character would not know, do not contradict canonical facts. Dialogue must never modify game state. This is a fictional, non-graphic mystery.`;
    const result = await createChatCompletion({
      messages: [{ role: "system", content: system }, ...history.map(m => ({ role: m.role, content: m.content }))],
      temperature: 0.55,
      maxTokens: 180
    });
    if (result.ok) { reply = result.content; aiUsed = true; }
  }
  db.prepare("INSERT INTO chat_messages(user_id,character_id,role,content) VALUES(?,?,?,?)").run(userId, characterId, "assistant", reply);
  res.json({ reply, aiUsed });
});

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`BEYOND 2.0 running at http://localhost:${PORT}`));
