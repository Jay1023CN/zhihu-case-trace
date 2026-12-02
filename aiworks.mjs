import {createHash, randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {pathToFileURL} from "node:url";

const callbackPath = "/api/zhihu/callback";
const stateName = "__Host-zhihu-state";
const sessionName = "__Host-zhihu-session";
const seconds = () => Math.floor(Date.now() / 1000);
const randomId = () => randomBytes(32).toString("base64url");
const cookie = (name, value, lifetime) => `${name}=${value}; Path=/; Max-Age=${lifetime}; Secure; HttpOnly; SameSite=Lax`;
const text = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";

function config(env) {
  const {ZHIHU_OAUTH_APP_ID: id, ZHIHU_OAUTH_APP_KEY: key, ZHIHU_OAUTH_REDIRECT_URI: redirect, ZHIHU_ACCESS_SECRET: secret} = env;
  if (!id && !key && !redirect) return null;
  if (!id || !key || !redirect || !secret) throw new Error("知乎收藏导入需要 App ID、App Key、回调地址和 Access Secret。");
  const url = new URL(redirect);
  if (url.protocol !== "https:" || url.pathname !== callbackPath || url.username || url.password || url.hash ||
      ["state", "authorization_code", "code"].some(name => url.searchParams.has(name))) {
    throw new Error(`知乎 OAuth 回调必须是已登记的 HTTPS ${callbackPath} 地址。`);
  }
  return {id, key, redirect, secret, origin: url.origin};
}

function formatCollections(items) {
  return items.flatMap(item => {
    if (item.IsPublic !== true || typeof item.Url !== "string") return [];
    const id = /^https:\/\/(?:www\.)?zhihu\.com\/collection\/(\d{1,19})(?:[/?#]|$)/.exec(item.Url)?.[1];
    const title = text(item.Title, 200);
    return id && title ? [{id, title}] : [];
  });
}

function formatDocuments(items) {
  return items.flatMap(item => {
    const url = text(item.Url, 1000);
    const title = text(item.Title, 200);
    const summary = text(item.Summary, 5000);
    return ["answer", "article"].includes(item.ContentType) && title && summary && /^https:\/\/(?:www\.|zhuanlan\.)?zhihu\.com\/[^\s]+$/u.test(url)
      ? [{url, title, summary, author: text(item.Author?.Name, 100)}] : [];
  });
}

export function createApp(env = process.env, upstream = fetch) {
  const oauth = config(env);
  const sessions = new Map();
  let html = readFileSync(new URL("./dist/index.html", import.meta.url), "utf8");
  if (oauth) html = html.replace("<html ", '<html data-zhihu-collections="enabled" ');
  const scriptHashes = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
    .map(([, body]) => `'sha256-${createHash("sha256").update(body).digest("base64")}'`).join(" ");
  const notices = readFileSync(new URL("./dist/docs/interface-licenses.txt", import.meta.url));

  function json(res, status, body) {
    res.writeHead(status, {"Content-Type": "application/json; charset=utf-8"});
    res.end(JSON.stringify(body));
  }

  function redirect(res, url) {
    res.writeHead(303, {Location: url});
    res.end();
  }

  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const url = new URL(req.url, "http://localhost");
    const path = url.pathname;

    if (req.method === "GET" && (path === "/" || path === "/index.html")) {
      res.writeHead(200, {"Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": `default-src 'none'; script-src ${scriptHashes}; style-src 'unsafe-inline'; img-src data: 'self'; font-src data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self' https://www.zhihu.com`});
      return res.end(html);
    }
    if (req.method === "GET" && path === "/docs/interface-licenses.txt") {
      res.writeHead(200, {"Content-Type": "text/plain; charset=utf-8"});
      return res.end(notices);
    }
    if (!oauth || !path.startsWith("/api/zhihu/")) return json(res, 404, {error: "页面不存在。"});

    const cookies = new Map((req.headers.cookie || "").split(/;\s*/).map(entry => entry.split("=", 2)));
    const sessionId = cookies.get(sessionName);

    try {
      if (req.method === "GET" && path === "/api/zhihu/login") {
        const state = randomId();
        const query = new URLSearchParams({app_id: oauth.id, redirect_uri: oauth.redirect, response_type: "code", state});
        res.setHeader("Set-Cookie", cookie(stateName, state, 300));
        return redirect(res, "https://openapi.zhihu.com/authorize?" + query);
      }
      if (req.method === "GET" && path === callbackPath) {
        const state = url.searchParams.get("state");
        const code = url.searchParams.get("authorization_code") || url.searchParams.get("code");
        const cleared = cookie(stateName, "", 0);
        res.setHeader("Set-Cookie", cleared);
        if (!state || state !== cookies.get(stateName) || !code) return redirect(res, "/?zhihu=unverified");
        const response = await upstream("https://openapi.zhihu.com/access_token", {
          method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
          body: new URLSearchParams({app_id: oauth.id, app_key: oauth.key, redirect_uri: oauth.redirect,
            grant_type: "authorization_code", code})
        });
        const {access_token: token, expires_in: lifetime} = await response.json();
        if (!response.ok || typeof token !== "string" || !token || !Number.isSafeInteger(lifetime) || lifetime < 1) {
          return redirect(res, "/?zhihu=failed");
        }
        sessions.delete(sessionId);
        const freshId = randomId();
        sessions.set(freshId, {token, expires: seconds() + lifetime, folders: new Set()});
        res.setHeader("Set-Cookie", [cleared, cookie(sessionName, freshId, lifetime)]);
        return redirect(res, "/?zhihu=ready");
      }
      if (req.method === "POST" && path === "/api/zhihu/logout") {
        if (req.headers.origin !== oauth.origin) return json(res, 403, {error: "请在本站退出知乎登录。"});
        sessions.delete(sessionId);
        res.setHeader("Set-Cookie", cookie(sessionName, "", 0));
        return json(res, 200, {});
      }
      if (req.method !== "GET" || path !== "/api/zhihu/collections") return json(res, 404, {error: "页面不存在。"});
      const session = sessions.get(sessionId);
      if (!session || session.expires <= seconds()) {
        sessions.delete(sessionId);
        return json(res, 401, {error: "请先用知乎账号授权。"});
      }
      const folder = url.searchParams.get("folder");
      if (folder !== null && !session.folders.has(folder)) return json(res, 400, {error: "请从已授权的公开收藏夹中选择。"});

      const endpoint = folder ? "favlist_contents" : "favlists";
      const query = new URLSearchParams({Limit: "50"});
      if (folder) query.set("FavlistUrlToken", folder);
      const response = await upstream(`https://developer.zhihu.com/api/v1/user/${endpoint}?${query}`, {
        redirect: "error", signal: AbortSignal.timeout(10000), headers: {Authorization: `Bearer ${oauth.secret}`,
          "X-OAuth-Token": session.token, "X-Request-Timestamp": String(seconds())}
      });
      const data = await response.json();
      if ([401, 403].includes(response.status) || Number(data.Code) === 20001) {
        sessions.delete(sessionId);
        res.setHeader("Set-Cookie", cookie(sessionName, "", 0));
        return json(res, 401, {error: "知乎未接受当前授权，请重新登录。"});
      }
      if (response.status === 429 || [30001, 30002].includes(Number(data.Code))) {
        return json(res, 429, {error: "知乎收藏接口已限流或额度不足。"});
      }
      if (!response.ok || String(data.Code) !== "0" || !Array.isArray(data.Data?.Items)) {
        return json(res, 502, {error: "知乎未返回可用的收藏数据。"});
      }
      if (folder) return json(res, 200, {documents: formatDocuments(data.Data.Items)});
      const folders = formatCollections(data.Data.Items);
      session.folders = new Set(folders.map(item => item.id));
      return json(res, 200, {folders});
    } catch {
      if (path === callbackPath) return redirect(res, "/?zhihu=failed");
      return json(res, 502, {error: "无法读取知乎收藏，请稍后再试。"});
    }
  });
  const cleanup = setInterval(() => {
    for (const [id, session] of sessions) if (session.expires <= seconds()) sessions.delete(id);
  }, 60000).unref();
  server.once("close", () => clearInterval(cleanup));
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(Number(process.env.PORT || 3000), "0.0.0.0");
}
