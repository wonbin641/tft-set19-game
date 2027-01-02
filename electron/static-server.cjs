const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".cjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function createStaticServer(distDir) {
  const root = path.resolve(distDir);
  return http.createServer((req, res) => {
    try {
      const urlPath = (req.url || "/").split("?")[0];
      const decoded = decodeURIComponent(urlPath);
      const rel = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
      let filePath = path.resolve(root, rel);

      if (!filePath.startsWith(root + path.sep) && filePath !== root) {
        res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Forbidden");
        return;
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        if (!path.extname(rel)) {
          filePath = path.join(root, "index.html");
        } else {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Not Found");
          return;
        }
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";
      const isImmutable = rel.startsWith("assets/") && ext !== ".html";

      res.writeHead(200, {
        "Content-Type": contentType,
        "Cache-Control": isImmutable ? "public, max-age=31536000, immutable" : "no-cache",
      });
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(`Server Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  });
}

function listenOnPort(server, port, host = "127.0.0.1") {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off("listening", onListening);
      reject(err);
    };
    const onListening = () => {
      server.off("error", onError);
      const addr = server.address();
      resolve(typeof addr === "object" && addr ? addr.port : port);
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, host);
  });
}

function getLocalLanIpv4List() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(nets)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (item && item.family === "IPv4" && !item.internal && item.address) {
        ips.push(item.address);
      }
    }
  }
  return ips;
}

/**
 * 다음 포트로 넘어가도 되는 오류.
 * EADDRINUSE 는 다른 프로그램이 쓰는 중, EACCES 는 윈도우가 예약해 막아 둔 포트입니다.
 */
const TRY_NEXT_PORT = new Set(["EADDRINUSE", "EACCES"]);

async function startStaticServer(distDir, preferredPorts = [51800, 51801, 51802, 0], host = "127.0.0.1") {
  const server = createStaticServer(distDir);
  let boundPort = null;
  let lastError = null;
  for (const port of preferredPorts) {
    try {
      boundPort = await listenOnPort(server, port, host);
      break;
    } catch (err) {
      lastError = err;
      if (!TRY_NEXT_PORT.has(err?.code)) throw err;
    }
  }
  if (boundPort === null) {
    throw lastError || new Error("로컬 게임 서버 포트를 바인딩하지 못했습니다.");
  }
  const lanUrls =
    host === "0.0.0.0"
      ? getLocalLanIpv4List().map((ip) => `http://${ip}:${boundPort}/`)
      : [];
  return {
    server,
    port: boundPort,
    url: `http://127.0.0.1:${boundPort}/`,
    lanUrls,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

module.exports = { startStaticServer, getLocalLanIpv4List };
