require("dotenv").config();
const { Client, GatewayIntentBits } = require("discord.js");
const fetch = (...args) => import('node-fetch').then(({default: fetch}) => fetch(...args));

const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const WP_API_URL = process.env.WP_API_URL;
const WP_API_SECRET = process.env.WP_API_SECRET;
const TIMEZONE = process.env.TIMEZONE || "Asia/Dhaka";

const ALLOWED = (process.env.ALLOWED_CHANNEL_IDS || "")
  .split(",")
  .map(s => s.trim())
  .filter(Boolean);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

function parse(text){
  const get = (k)=>{
    const m = text.match(new RegExp(`^${k}\\s*:\\s*(\\d+)`, "im"));
    return m ? parseInt(m[1],10) : null;
  };
  const dialed = get("Dialed");
  const received = get("Received");
  const confirmed = get("Confirmed");
  if(dialed===null || received===null || confirmed===null) return null;

  let note="";
  const nm = text.match(/^Note\s*:\s*(.*)$/im);
  if(nm) note = nm[1].trim();

  return {dialed,received,confirmed,note};
}

client.on("messageCreate", async msg=>{
  if(msg.author.bot) return;
  if(!msg.guild) return;
  if(ALLOWED.length && !ALLOWED.includes(msg.channel.id)) return;

  const parsed = parse(msg.content);
  if(!parsed) return;

  const payload = {
    channel_id: msg.channel.id,
    message_id: msg.id,
    discord_user_id: msg.author.id,
    discord_username: msg.author.username,
    ...parsed,
    raw_text: msg.content
  };

  try{
    await fetch(WP_API_URL,{
      method:"POST",
      headers:{
        "Content-Type":"application/json",
        "Authorization":"Bearer "+WP_API_SECRET
      },
      body: JSON.stringify(payload)
    });
    console.log("Saved:", msg.id);
  }catch(e){
    console.log("Error:", e.message);
  }
});

client.once("ready", ()=>console.log("Bot ready"));
client.login(DISCORD_BOT_TOKEN);