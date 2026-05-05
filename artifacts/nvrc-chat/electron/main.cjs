"use strict";
const { app, BrowserWindow, protocol, net, shell, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");

const isDev = process.env.NODE_ENV === "development";
const DIST_DIR = path.join(__dirname, "..", "dist", "standalone");

const PROXY_MAP = {
  "/nim-api":     { target: "https://integrate.api.nvidia.com", strip: "/nim-api" },
  "/nim-poll":    { target: "https://api.nvcf.nvidia.com",      strip: "/nim-poll" },
  "/deepseek-api":{ target: "https://api.deepseek.com",         strip: "/deepseek-api" },
  "/moonshot-api":{ target: "https://api.moonshot.ai",          strip: "/moonshot-api" },
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      secure: true,
      standard: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    ".html": "text/html",
    ".js":   "application/javascript",
    ".mjs":  "application/javascript",
    ".css":  "text/css",
    ".svg":  "image/svg+xml",
    ".png":  "image/png",
    ".jpg":  "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif":  "image/gif",
    ".ico":  "image/x-icon",
    ".woff": "font/woff",
    ".woff2":"font/woff2",
    ".ttf":  "font/ttf",
    ".json": "application/json",
    ".webp": "image/webp",
  };
  return map[ext] || "application/octet-stream";
}

async function proxyRequest(targetUrl, originalRequest) {
  try {
    const headers = {};
    for (const [k, v] of Object.entries(originalRequest.headers || {})) {
      if (k.toLowerCase() === "host") continue;
      headers[k] = v;
    }
    headers["origin"] = targetUrl.origin;

    const fetchOptions = {
      method: originalRequest.method || "GET",
      headers,
    };

    if (originalRequest.method !== "GET" && originalRequest.method !== "HEAD") {
      const chunks = [];
      const body = originalRequest.body;
      if (body) {
        const reader = body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
        }
        if (chunks.length > 0) {
          fetchOptions.body = Buffer.concat(chunks.map((c) => Buffer.from(c)));
        }
      }
    }

    const res = await net.fetch(targetUrl.toString(), fetchOptions);
    const responseHeaders = {};
    res.headers.forEach((v, k) => { responseHeaders[k] = v; });
    responseHeaders["access-control-allow-origin"] = "*";
    responseHeaders["access-control-allow-headers"] = "*";
    responseHeaders["access-control-allow-methods"] = "GET,POST,PUT,DELETE,OPTIONS";

    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    console.error("[proxy] error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 502,
      headers: { "content-type": "application/json" },
    });
  }
}

function handleAppProtocol(request) {
  const urlObj = new URL(request.url);
  const pathname = urlObj.pathname;

  for (const [prefix, cfg] of Object.entries(PROXY_MAP)) {
    if (pathname.startsWith(prefix)) {
      const targetPath = pathname.replace(prefix, cfg.strip === prefix ? "" : cfg.strip) || "/";
      const targetUrl = new URL(targetPath + urlObj.search, cfg.target);
      return proxyRequest(targetUrl, request);
    }
  }

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
      },
    });
  }

  let filePath = path.join(DIST_DIR, pathname);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    const withIndex = path.join(filePath, "index.html");
    filePath = fs.existsSync(withIndex) ? withIndex : path.join(DIST_DIR, "index.html");
  }

  try {
    const data = fs.readFileSync(filePath);
    return new Response(data, {
      status: 200,
      headers: { "content-type": getMimeType(filePath) },
    });
  } catch {
    return new Response("<h1>Not Found</h1>", {
      status: 404,
      headers: { "content-type": "text/html" },
    });
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#0a0a0a",
    title: "NCHAT Forge Studio",
    icon: path.join(__dirname, "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    show: false,
  });

  win.once("ready-to-show", () => win.show());

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  if (isDev) {
    const devPort = process.env.ELECTRON_DEV_PORT || 5173;
    win.loadURL(`http://localhost:${devPort}`);
    win.webContents.openDevTools();
  } else {
    win.loadURL("app://localhost/");
  }

  return win;
}

app.whenReady().then(() => {
  protocol.handle("app", handleAppProtocol);
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("get-version", () => app.getVersion());
ipcMain.handle("get-platform", () => process.platform);
ipcMain.handle("open-external", (_, url) => shell.openExternal(url));
