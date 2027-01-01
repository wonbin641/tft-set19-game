const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow, Menu, ipcMain, shell } = require("electron");
const { startStaticServer } = require("./static-server.cjs");

app.setName("TFT Set 19 Prismatic Tour");

const isSmokeTest = process.argv.includes("--smoke-test");

let mainWindow = null;
let serverHandle = null;
let lanServerHandle = null;

function getAppVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf-8"));
    if (pkg.version) return pkg.version;
  } catch {
    // ignore
  }
  return "1.0.0";
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock && !isSmokeTest) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function buildAppMenu(win) {
  const ver = getAppVersion();
  const template = [
    {
      label: "게임",
      submenu: [
        { label: `TFT 세트 19: 프리즘 투어 v${ver}`, enabled: false },
        { type: "separator" },
        {
          label: "외부 브라우저(Chrome/Edge)에서 열기",
          accelerator: "CmdOrCtrl+Shift+B",
          click: () => {
            if (serverHandle?.url) void shell.openExternal(serverHandle.url);
          },
        },
        { type: "separator" },
        {
          label: "종료",
          accelerator: "Alt+F4",
          click: () => app.quit(),
        },
      ],
    },
    {
      label: "화면",
      submenu: [
        { role: "togglefullscreen", label: "전체 화면 전환 (F11)" },
        { type: "separator" },
        { role: "reload", label: "새로고침" },
        { role: "toggleDevTools", label: "개발자 도구" },
        { type: "separator" },
        { role: "resetZoom", label: "원래 배율" },
        { role: "zoomIn", label: "화면 확대" },
        { role: "zoomOut", label: "화면 축소" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createMainWindow() {
  const distDir = path.join(__dirname, "..", "dist");
  const iconPath = path.join(__dirname, "..", "build", "icon.png");
  const ver = getAppVersion();

  serverHandle = await startStaticServer(distDir, isSmokeTest ? [0] : [51800, 51801, 51802, 0]);

  const win = new BrowserWindow({
    width: 1540,
    height: 940,
    minWidth: 1180,
    minHeight: 720,
    title: `전략적 팀 전투 (TFT) — 세트 19: 프리즘 투어 (19.2b) v${ver}`,
    backgroundColor: "#070b12",
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: !isSmokeTest,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow = win;
  buildAppMenu(win);

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  await win.loadURL(serverHandle.url);

  if (isSmokeTest) {
    await new Promise((r) => setTimeout(r, 500));
    const title = await win.webContents.executeJavaScript("document.title");
    const rootHtmlLen = await win.webContents.executeJavaScript(
      "document.getElementById('root')?.innerHTML.length ?? 0",
    );
    const hasDesktop = await win.webContents.executeJavaScript("Boolean(window.tftDesktop?.isDesktop)");
    console.log(
      JSON.stringify({
        smokeOk: rootHtmlLen > 100,
        appVersion: ver,
        url: serverHandle.url,
        title,
        rootHtmlLen,
        hasDesktop,
      }),
    );
    setTimeout(() => app.quit(), 250);
  }
}

ipcMain.handle("desktop:open-browser", async () => {
  if (serverHandle?.url) {
    await shell.openExternal(serverHandle.url);
  }
});

ipcMain.handle("desktop:toggle-fullscreen", () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle("desktop:get-url", () => serverHandle?.url ?? "");
ipcMain.handle("desktop:get-version", () => getAppVersion());

ipcMain.handle("desktop:get-lan-status", () => ({
  enabled: Boolean(lanServerHandle),
  urls: lanServerHandle?.lanUrls ?? [],
}));

ipcMain.handle("desktop:toggle-lan-server", async (_ev, enable) => {
  if (!enable) {
    if (lanServerHandle) {
      await lanServerHandle.close();
      lanServerHandle = null;
    }
    return { enabled: false, urls: [] };
  }
  if (!lanServerHandle) {
    const distDir = path.join(__dirname, "..", "dist");
    lanServerHandle = await startStaticServer(distDir, [51880, 51881, 51882, 0], "0.0.0.0");
  }
  return {
    enabled: true,
    urls: lanServerHandle.lanUrls ?? [],
  };
});

app.whenReady().then(() => {
  createMainWindow().catch((err) => {
    console.error("[TFT Set 19] 실행 실패:", err);
    app.exit(1);
  });
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("before-quit", () => {
  if (lanServerHandle) {
    void lanServerHandle.close();
    lanServerHandle = null;
  }
  if (serverHandle) {
    void serverHandle.close();
    serverHandle = null;
  }
});
