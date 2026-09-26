// Electron 主进程:窗口 + 存档 IPC(Steam Cloud / 文件双写)+ steamworks 接线。
// 用 .cjs 而非 TS:package.json 是 type:module,Electron 打包走 CJS 最稳,主进程只是胶水层。
const { app, BrowserWindow, ipcMain, Menu } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const SAVE_KINDS = ["progress", "run", "settings"];
// Steam Cloud 侧的动态文件名(Remote Storage API,后台开启 Steam Cloud 即自动同步)
const CLOUD_PREFIX = "sanguo-rx";

let steam = null; // steamworks.js client;null = 纯本地模式(文件存档)
let steamworksModule = null; // require('steamworks.js') 结果,重启样板要用

function steamworksRestart(appId) {
  try {
    steamworksModule = steamworksModule || require("steamworks.js");
    return steamworksModule.restartAppIfNecessary(appId);
  } catch {
    return false;
  }
}

function initSteam() {
  // 只有显式给出 appid 才初始化(开发期可 STEAM_APPID=480 连 Steam 测试应用;
  // 不设则完全不碰 Steamworks,避免误以 Spacewar 身份写云)
  const appId = Number(process.env.STEAM_APPID || 0);
  if (!appId) return null;
  try {
    // steamworks.js 是 napi 原生模块;缺失/损坏时降级为文件存档,不让壳崩掉
    steamworksModule = steamworksModule || require("steamworks.js");
    const client = steamworksModule.init(appId);
    console.log(`[steam] init ok (appid=${appId})`);
    return client;
  } catch (e) {
    console.log(`[steam] init failed, falling back to file saves: ${e}`);
    return null;
  }
}

function savePath(kind) {
  return path.join(app.getPath("userData"), "sanguo-rx", `${kind}.json`);
}

function readFileSyncSafe(p) {
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return null;
  }
}

// steamworks.js 0.4:cloud/achievement/localplayer 全部是同步 API
function cloudRead(name) {
  if (!steam) return null;
  try {
    if (!steam.cloud.fileExists(name)) return null;
    const raw = steam.cloud.readFile(name);
    return typeof raw === "string" ? raw : Buffer.from(raw).toString("utf8");
  } catch {
    return null;
  }
}

function cloudWrite(name, json) {
  if (!steam) return false;
  try {
    return steam.cloud.writeFile(name, json);
  } catch {
    return false;
  }
}

function cloudDelete(name) {
  if (!steam) return;
  try {
    steam.cloud.deleteFile(name);
  } catch {
    // 云侧没有该文件也算成功
  }
}

// 读:云优先,云无档回落本地文件;云有档则刷新文件镜像
function readSave(kind) {
  const cloudJson = cloudRead(`${CLOUD_PREFIX}/${kind}.json`);
  if (cloudJson !== null) {
    const p = savePath(kind);
    if (readFileSyncSafe(p) !== cloudJson) {
      try {
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, cloudJson, "utf8");
      } catch {
        // 镜像写失败不影响返回
      }
    }
    return cloudJson;
  }
  return readFileSyncSafe(savePath(kind));
}

// 写:本地文件保底 + 云尽力(离线/无 Steam 时文件仍是完整存档)
function writeSave(kind, json) {
  if (!SAVE_KINDS.includes(kind) || typeof json !== "string") return false;
  try {
    const p = savePath(kind);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, json, "utf8");
  } catch {
    return false;
  }
  cloudWrite(`${CLOUD_PREFIX}/${kind}.json`, json);
  return true;
}

function clearSave(kind) {
  if (!SAVE_KINDS.includes(kind)) return false;
  try {
    fs.rmSync(savePath(kind), { force: true });
  } catch {
    // 忽略
  }
  cloudDelete(`${CLOUD_PREFIX}/${kind}.json`);
  return true;
}

function unlockAchievement(id) {
  if (!steam || typeof id !== "string") return false;
  try {
    return steam.achievement.activate(id);
  } catch {
    return false;
  }
}

function setRichPresence(status) {
  if (!steam || typeof status !== "string") return false;
  try {
    return steam.localplayer.setRichPresence("status", status);
  } catch {
    return false;
  }
}

function createWindow() {
  // 画布 480×270 整数倍缩放:1920×1080 = 恰好 4× 全屏铺满;小屏钳到工作区(整数倍逻辑由渲染层自算)
  const { screen } = require("electron");
  const wa = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({
    width: Math.min(1920, wa.width),
    height: Math.min(1080, wa.height),
    useContentSize: true,
    minWidth: 480,
    minHeight: 270,
    autoHideMenuBar: true,
    backgroundColor: "#262626",
    title: "碰碰三国",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  Menu.setApplicationMenu(null);
  // vite base:'./' 使 dist 可直接 file:// 打开(electron/ 在项目根,退一级即 dist)
  win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  return win;
}

function registerIpc() {
  ipcMain.handle("sanguo:save-read", (_ev, kind) => readSave(kind));
  ipcMain.handle("sanguo:save-write", (_ev, kind, json) => writeSave(kind, json));
  ipcMain.handle("sanguo:save-clear", (_ev, kind) => clearSave(kind));
  ipcMain.handle("sanguo:ach-unlock", (_ev, id) => unlockAchievement(id));
  ipcMain.handle("sanguo:rich-presence", (_ev, status) => setRichPresence(status));
}

const isSmoke = process.argv.includes("--smoke");

app.whenReady().then(() => {
  // 打包版:必须经 Steam 启动,否则交还给 Steam 重启(Steamworks 标准样板)
  const appId = Number(process.env.STEAM_APPID || 0);
  if (app.isPackaged && appId && steamworksRestart(appId)) {
    app.quit();
    return;
  }
  steam = initSteam();
  registerIpc();
  const win = createWindow();
  if (!isSmoke) return;
  // 冒烟自检:等渲染层起来后做一次 IPC 存档往返,打印结果并退出(CI/无头验收用)
  win.webContents.on("did-finish-load", () => {
    setTimeout(async () => {
      const state = await win.webContents
        .executeJavaScript(
          `(async () => {
            const b = window.sanguoSteam;
            let roundtrip = false;
            if (b) {
              try {
                await b.writeSave("settings", JSON.stringify({ smoke: 1 }));
                roundtrip = JSON.parse(await b.readSave("settings")).smoke === 1;
                await b.clearSave("settings");
              } catch (e) { roundtrip = String(e); }
            }
            return JSON.stringify({
              hasGame: typeof window.__game !== "undefined",
              hasBridge: !!b,
              roundtrip,
            });
          })()`,
        )
        .catch((e) => JSON.stringify({ error: String(e) }));
      console.log(`ELECTRON_SMOKE ${state}`);
      app.exit(0);
    }, 4000);
  });
});

app.on("window-all-closed", () => app.quit());
