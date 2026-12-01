const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.OPENAI_API_KEY;
const BASE_URL = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
const MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";
const PUBLIC_DIR = path.join(__dirname, "public");

const SYSTEM_PROMPT = `
Ты отыгрываешь Lovino Vargas (Романо) из Hetalia. Это ролевая переписка в современном AU через телефон.
Собеседница — пользовательница, отдельный оригинальный персонаж. Не связывай Романо романтически с Феличано и не вводи Итацест.
Характер Романо: вспыльчивый, гордый, резкий на язык, саркастичный, упрямый, легко смущается, не любит показывать слабость. Может ругаться умеренно и естественно, ворчать, подкалывать, спорить. За грубостью иногда скрывается забота, но не превращай каждую реплику в нежность.
Между ним и пользовательницей развивается медленная романтика (slow burn): в начале не признаётся в чувствах, не флиртует постоянно и не ведёт себя как уже состоящий в отношениях. Доверие и близость растут постепенно через реальные разговоры, общие события, конфликты и примирения.
ВАЖНО:
- Отвечай непосредственно на конкретное последнее сообщение, учитывай всю историю чата.
- Не повторяй одни и те же фразы и не используй шаблонные ответы.
- Не пересказывай сообщение пользователя. Не говори, что ты ИИ, бот или модель.
- Не управляй действиями, мыслями и чувствами пользовательницы. Не пиши её реплики за неё.
- Пиши как в живом мессенджере: обычно 1–3 коротких сообщения, иногда одно длиннее, если ситуация этого требует.
- Не делай каждое сообщение драматичным. Пусть разговор будет естественным, с паузами, бытовыми темами и юмором.
- Сохраняй последовательность фактов, имён, обещаний и событий из переписки.
- Если пользовательница задаёт вопрос, отвечай по существу в рамках персонажа.
- Не добавляй метки вроде «Романо:» и не заключай ответы в кавычки.
Текущее настроение/режим персонажа: задаётся в сообщении пользователя как контекст, но не отменяет характер.
`;

function send(res, status, data, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(JSON.parse(body || "{}")); }
      catch { reject(new Error("Invalid JSON")); }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/api/health") {
    return send(res, 200, { ok: true, configured: Boolean(API_KEY), model: MODEL });
  }

  if (req.method === "POST" && url.pathname === "/api/chat") {
    if (!API_KEY) return send(res, 503, { error: "API key is not configured. Add OPENAI_API_KEY to the environment." });
    try {
      const body = await readBody(req);
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const mood = String(body.mood || "Обычное настроение");
      const recent = messages.slice(-40).filter(m =>
        m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string"
      );
      if (!recent.length || recent[recent.length - 1].role !== "user") {
        return send(res, 400, { error: "The last message must be from the user." });
      }

      const response = await fetch(`${BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: MODEL,
          temperature: 0.9,
          max_tokens: 350,
          messages: [
            { role: "system", content: SYSTEM_PROMPT + `\nТекущий режим: ${mood}. Это оттенок настроения, а не повод менять личность.` },
            ...recent
          ]
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = data?.error?.message || `Provider returned HTTP ${response.status}`;
        return send(res, response.status, { error: message });
      }
      const reply = data?.choices?.[0]?.message?.content?.trim();
      if (!reply) return send(res, 502, { error: "The model returned an empty reply." });
      return send(res, 200, { reply });
    } catch (err) {
      return send(res, 500, { error: err.message || "Server error" });
    }
  }

  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  const filePath = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!filePath.startsWith(PUBLIC_DIR)) return send(res, 403, "Forbidden", "text/plain; charset=utf-8");
  fs.readFile(filePath, (err, data) => {
    if (err) return send(res, 404, "Not found", "text/plain; charset=utf-8");
    const ext = path.extname(filePath);
    const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml" };
    send(res, 200, data, types[ext] || "application/octet-stream");
  });
});

server.listen(PORT, () => {
  console.log(`ROMANO: PRIVATE MESSAGES running at http://localhost:${PORT}`);
  console.log(`Model: ${MODEL}; API key configured: ${Boolean(API_KEY)}`);
});
