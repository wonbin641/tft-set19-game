const fs = require("node:fs");
const path = require("node:path");
const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  net,
  protocol,
  shell,
} = require("electron");
const { startStaticServer } = require("./static-server.cjs");

/**
 * 창이 늘 쓰는 주소. 브라우저는 포트가 다르면 다른 사이트로 보고 저장소를 따로 만들기 때문에,
 * 실제로 잡은 포트가 바뀌어도 창의 주소는 그대로 둬야 AI 학습 기록과 저장한 판이 남습니다.
 */
const HOME_PORT = 51800;
const HOME_URL = `http://127.0.0.1:${HOME_PORT}/`;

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

/** 늘 쓰는 포트를 못 잡았을 때, 그 주소로 가는 요청을 실제 포트로 넘깁니다. */
function keepHomeOrigin(actualUrl) {
  if (protocol.isProtocolHandled("http")) return;
  protocol.handle("http", (request) => {
    if (!request.url.startsWith(HOME_URL)) {
      return net.fetch(request, { bypassCustomProtocolHandlers: true });
    }
    // 게임이 부르는 것은 모두 자기 파일을 읽는 GET 요청이라 주소만 바꿔 넘기면 됩니다.
    return net.fetch(actualUrl + request.url.slice(HOME_URL.length), {
      bypassCustomProtocolHandlers: true,
    });
  });
}

/** 켜지 못한 까닭을 창으로 알립니다. 자동 확인(--smoke-test)에서는 창을 띄우지 않습니다. */
function reportStartupFailure(err) {
  console.error("[TFT Set 19] 실행 실패:", err);
  if (!isSmokeTest) {
    const reason = err instanceof Error ? err.message : String(err);
    const code = err?.code ? ` (${err.code})` : "";
    dialog.showErrorBox(
      "게임을 켜지 못했어요",
      `${reason}${code}\n\n` +
        "프로그램을 다시 켜 보세요. 그래도 안 되면 컴퓨터를 다시 시작하거나, " +
        "백신이나 방화벽이 이 프로그램을 막고 있는지 확인해 주세요.",
    );
  }
  app.exit(1);
}

async function createMainWindow() {
  const distDir = path.join(__dirname, "..", "dist");
  const iconPath = path.join(__dirname, "..", "build", "icon.png");
  const ver = getAppVersion();

  if (!fs.existsSync(path.join(distDir, "index.html"))) {
    throw new Error(`게임 파일을 찾을 수 없습니다: ${distDir}`);
  }
  serverHandle = await startStaticServer(
    distDir,
    isSmokeTest ? [0] : [HOME_PORT, HOME_PORT + 1, HOME_PORT + 2, 0],
  );
  let windowUrl = serverHandle.url;
  if (!isSmokeTest && serverHandle.port !== HOME_PORT) {
    keepHomeOrigin(serverHandle.url);
    windowUrl = HOME_URL;
  }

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

  await win.loadURL(windowUrl);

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
  createMainWindow().catch(reportStartupFailure);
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
