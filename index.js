require("dotenv").config();

const express = require("express");
const { Client, GatewayIntentBits } = require("discord.js");
const fetch = (...args) =>
  import("node-fetch").then(({ default: fetch }) => fetch(...args));

/**
 * ENV
 */
const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const WP_API_URL = process.env.WP_API_URL;
const WP_API_SECRET = process.env.WP_API_SECRET;
const TIMEZONE = process.env.TIMEZONE || "Asia/Dhaka";

const ALLOWED = (process.env.ALLOWED_CHANNEL_IDS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

// Basic env validation (no crash, just log)
if (!DISCORD_BOT_TOKEN) console.log("Missing env: DISCORD_BOT_TOKEN");
if (!WP_API_URL) console.log("Missing env: WP_API_URL");
if (!WP_API_SECRET) console.log("Missing env: WP_API_SECRET");

/**
 * Render Web Service Port Binding (MUST for Web Service)
 */
const app = express();
const PORT = process.env.PORT || 4000;

app.get("/", (req, res) => res.send("OK"));
app.get("/healthz", (req, res) => res.send("OK"));

app.listen(PORT, "0.0.0.0", () => {
  console.log("HTTP server listening on port", PORT);
});

/**
 * Discord Client
 */
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

function parse(text) {
  const get = (k) => {
    const m = text.match(new RegExp(`^${k}\\s*:\\s*(\\d+)`, "im"));
    return m ? parseInt(m[1], 10) : null;
  };

  const dialed = get("Dialed");
  const received = get("Received");
  const confirmed = get("Confirmed");

  if (dialed === null || received === null || confirmed === null) return null;

  let note = "";
  const nm = text.match(/^Note\s*:\s*(.*)$/im);
  if (nm) note = (nm[1] || "").trim();

  return { dialed, received, confirmed, note };
}

client.on("messageCreate", async (msg) => {
  try {
    if (msg.author?.bot) return;
    if (!msg.guild) return;

    // Allowed channels filter
    if (ALLOWED.length && !ALLOWED.includes(msg.channel.id)) return;

    const parsed = parse(msg.content || "");
    if (!parsed) return;

    // Build payload
    const payload = {
      timezone: TIMEZONE,
      channel_id: msg.channel.id,
      message_id: msg.id,
      discord_user_id: msg.author.id,
      discord_username: msg.author.username,
      discord_display_name:
        msg.member?.displayName || msg.author.globalName || msg.author.username,
      ...parsed,
      raw_text: msg.content,
      created_at_iso: new Date(msg.createdTimestamp).toISOString(),
    };

    // POST to WordPress
    const res = await fetch(WP_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + WP_API_SECRET,
      },
      body: JSON.stringify(payload),
    });

    const txt = await res.text();

    if (!res.ok) {
      console.log("WP error:", res.status, txt);
      return;
    }

    console.log("Saved:", msg.id, res.status);
  } catch (e) {
    console.log("Error:", e?.message || e);
  }
});

client.once("ready", () => {
  console.log("Bot ready as", client.user?.tag);
});

client.login(DISCORD_BOT_TOKEN);
