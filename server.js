const http = require("http");
const fs = require("fs");
const path = require("path");

const port = Number(process.env.PORT || 4173);
const root = __dirname;
const rankingFile = path.join(root, "ranking.json");

function readRanking() {
  try {
    return JSON.parse(fs.readFileSync(rankingFile, "utf8"));
  } catch (error) {
    return [];
  }
}

function writeRanking(ranking) {
  fs.writeFileSync(rankingFile, JSON.stringify(ranking, null, 2), "utf8");
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(value));
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

  if (request.method === "GET" && url.pathname === "/health") {
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/ranking") {
    const ranking = readRanking()
      .sort((a, b) => b.percentage - a.percentage || b.correct - a.correct ||
        String(a.updatedAt || "").localeCompare(String(b.updatedAt || "")))
      .slice(0, 50);
    sendJson(response, 200, ranking);
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/scores") {
    let body = "";
    request.on("data", chunk => {
      body += chunk;
      if (body.length > 4096) request.destroy();
    });
    request.on("end", () => {
      try {
        const data = JSON.parse(body);
        const name = String(data.name || "Jogador").trim().replace(/\s+/g, " ").slice(0, 24);
        const percentage = Math.max(0, Math.min(100, Math.round(Number(data.percentage) || 0)));
        const correct = Math.max(0, Math.round(Number(data.correct) || 0));
        const total = Math.max(1, Math.round(Number(data.total) || 1));
        const ranking = readRanking();
        const existing = ranking.find(entry => entry.name.toLowerCase() === name.toLowerCase());

        if (existing) {
          existing.percentage = Math.max(existing.percentage, percentage);
          existing.correct = Math.max(existing.correct, correct);
          existing.total = total;
          existing.updatedAt = new Date().toISOString();
        } else {
          ranking.push({ name: name || "Jogador", percentage, correct, total, updatedAt: new Date().toISOString() });
        }
        writeRanking(ranking);
        sendJson(response, 201, { ok: true });
      } catch (error) {
        sendJson(response, 400, { error: "Dados inválidos" });
      }
    });
    return;
  }

  let pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  pathname = pathname.replace(/^\/+/, "");
  const file = path.resolve(root, pathname);
  if (!file.startsWith(root + path.sep)) {
    response.writeHead(403);
    response.end("Acesso negado");
    return;
  }
  fs.readFile(file, (error, content) => {
    if (error) {
      response.writeHead(404);
      response.end("Não encontrado");
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
    response.writeHead(200, { "Content-Type": `${types[ext] || "application/octet-stream"}; charset=utf-8` });
    response.end(content);
  });
});

server.listen(port, "0.0.0.0", () => {
  console.log(`História em Jogo disponível em http://localhost:${port}`);
});
