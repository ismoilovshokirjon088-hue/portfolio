/*
 * Vercel serverless function behind the /admin page.
 *
 * Environment variables (set in Vercel > Project > Settings > Environment Variables):
 *   ADMIN_PASSWORD  the password you type on /admin
 *   GITHUB_TOKEN    fine-grained token with "Contents: Read and write" on this one repository
 *   GITHUB_REPO     owner/name, for example ismoilovshokirjon088-hue/portfolio
 *   GITHUB_BRANCH   optional, defaults to main
 *
 * POST body: { password, action: "check" | "load" | "save" | "photo", content?, image? }
 * Saving commits content.json (or assets/photo.webp) to GitHub. Vercel then redeploys the site.
 */
const crypto = require("crypto");

const LANGS = ["uz", "ru", "en"];
const SECTION_KEYS = ["edu", "exp", "programs", "projects", "publications", "awards", "languages"];
const MAX_JSON_BYTES = 400 * 1024;
const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;

const fails = new Map(); // ip -> { n, t }  (best effort, resets when the function instance restarts)

function sha(s) { return crypto.createHash("sha256").update(String(s)).digest(); }
function sameSecret(a, b) { return crypto.timingSafeEqual(sha(a), sha(b)); }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function isUrl(v) { return typeof v === "string" && /^https?:\/\/[^\s]+$/i.test(v); }

function checkText(v, path, errors) {
  if (typeof v === "string") return;
  if (v && typeof v === "object" && !Array.isArray(v) && LANGS.every((l) => typeof v[l] === "string")) return;
  errors.push(path + ": text must be a string or {uz, ru, en}");
}

function validate(c, current) {
  const errors = [];
  if (!c || typeof c !== "object" || Array.isArray(c)) return ["content must be an object"];

  const ct = c.contact;
  if (!ct || typeof ct !== "object") errors.push("contact is missing");
  else {
    if (typeof ct.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ct.email)) errors.push("contact.email is not a valid email");
    if (typeof ct.phone !== "string" || !/^\+?[0-9]{7,15}$/.test(ct.phone)) errors.push("contact.phone must be digits with an optional +");
    if (typeof ct.phoneDisplay !== "string") errors.push("contact.phoneDisplay must be text");
    if (!isUrl(ct.telegram)) errors.push("contact.telegram must be an http(s) link");
    if (!isUrl(ct.linkedin)) errors.push("contact.linkedin must be an http(s) link");
  }

  if (!c.ui || typeof c.ui !== "object") errors.push("ui is missing");
  else {
    for (const l of LANGS) {
      const u = c.ui[l];
      if (!u || typeof u !== "object") { errors.push("ui." + l + " is missing"); continue; }
      for (const [k, v] of Object.entries(u)) {
        if (k === "typed") {
          if (!Array.isArray(v) || !v.length || !v.every((x) => typeof x === "string")) errors.push("ui." + l + ".typed must be a list of text");
        } else if (typeof v !== "string") errors.push("ui." + l + "." + k + " must be text");
      }
      const cu = current && current.ui && current.ui[l];
      if (cu) for (const k of Object.keys(cu)) if (!(k in u)) errors.push("ui." + l + "." + k + " was removed");
    }
  }

  for (const key of SECTION_KEYS) {
    const arr = c[key];
    if (!Array.isArray(arr)) { errors.push(key + " must be a list"); continue; }
    arr.forEach((it, i) => {
      const p = key + "[" + (i + 1) + "]";
      if (!it || typeof it !== "object" || Array.isArray(it)) { errors.push(p + " must be an object"); return; }
      if (key === "languages") {
        checkText(it.n, p + ".n", errors);
        if (!Array.isArray(it.v) || it.v.length !== 5 || !it.v.every((x) => /^(A1|A2|B1|B2|C1|C2)$/.test(x))) errors.push(p + ".v needs five levels (A1 to C2)");
        return;
      }
      checkText(it.t, p + ".t", errors);
      for (const f of ["o", "x"]) if (it[f] != null) checkText(it[f], p + "." + f, errors);
      for (const f of ["f", "to", "lbl", "c", "link"]) if (it[f] != null && typeof it[f] !== "string") errors.push(p + "." + f + " must be text");
      if (it.u != null && it.u !== "" && !isUrl(it.u)) errors.push(p + ".u must be an http(s) link");
      if (key === "exp" && !["acad", "ind", "remote"].includes(it.c)) errors.push(p + ".c must be acad, ind or remote");
    });
  }
  return errors;
}

function repoInfo() {
  const token = process.env.GITHUB_TOKEN, repo = process.env.GITHUB_REPO, password = process.env.ADMIN_PASSWORD;
  const missing = [];
  if (!token) missing.push("GITHUB_TOKEN");
  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) missing.push("GITHUB_REPO");
  if (!password) missing.push("ADMIN_PASSWORD");
  return { token, repo, password, branch: process.env.GITHUB_BRANCH || "main", missing };
}

async function gh(info, method, path, body) {
  const url = "https://api.github.com/repos/" + info.repo + "/contents/" + path;
  const res = await fetch(method === "GET" ? url + "?ref=" + encodeURIComponent(info.branch) : url, {
    method,
    headers: {
      Authorization: "Bearer " + info.token,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "portfolio-admin",
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch (e) {}
  return { status: res.status, data };
}

function githubError(r) {
  if (r.status === 401) return "GitHub token is invalid or expired";
  if (r.status === 403) return "GitHub token has no write access to this repository";
  if (r.status === 404) return "Repository or branch not found. Check GITHUB_REPO and GITHUB_BRANCH";
  return "GitHub error " + r.status + (r.data && r.data.message ? ": " + r.data.message : "");
}

async function readCurrent(info) {
  const r = await gh(info, "GET", "content.json");
  if (r.status !== 200) return { error: githubError(r) };
  const text = Buffer.from(r.data.content, "base64").toString("utf8");
  return { sha: r.data.sha, json: JSON.parse(text) };
}

async function commit(info, path, buffer, message) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const cur = await gh(info, "GET", path);
    const sha1 = cur.status === 200 ? cur.data.sha : undefined;
    if (cur.status !== 200 && cur.status !== 404) return { error: githubError(cur) };
    const put = await gh(info, "PUT", path, { message, content: buffer.toString("base64"), sha: sha1, branch: info.branch });
    if (put.status === 200 || put.status === 201) return { ok: true, commit: put.data.commit && put.data.commit.html_url };
    if (put.status === 409 || put.status === 422) continue; // changed meanwhile, read the new sha and retry
    return { error: githubError(put) };
  }
  return { error: "The file changed on GitHub while saving. Try again" };
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const info = repoInfo();

  if (req.method === "GET") {
    return res.status(200).json({ configured: info.missing.length === 0, missing: info.missing });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body !== "object") return res.status(400).json({ error: "Bad request" });

  if (info.missing.length) {
    return res.status(500).json({ error: "not_configured", message: "Missing environment variables: " + info.missing.join(", ") });
  }

  const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
  const rec = fails.get(ip);
  if (rec && rec.n >= 8 && Date.now() - rec.t < 10 * 60 * 1000) {
    return res.status(429).json({ error: "Too many wrong passwords. Wait 10 minutes" });
  }
  if (typeof body.password !== "string" || !sameSecret(body.password, info.password)) {
    fails.set(ip, { n: (rec && Date.now() - rec.t < 10 * 60 * 1000 ? rec.n : 0) + 1, t: Date.now() });
    await sleep(700);
    return res.status(401).json({ error: "Wrong password" });
  }
  fails.delete(ip);

  try {
    if (body.action === "check") return res.status(200).json({ ok: true });

    if (body.action === "load") {
      const cur = await readCurrent(info);
      if (cur.error) return res.status(502).json({ error: cur.error });
      return res.status(200).json({ ok: true, content: cur.json });
    }

    if (body.action === "save") {
      const text = JSON.stringify(body.content, null, 2) + "\n";
      if (Buffer.byteLength(text) > MAX_JSON_BYTES) return res.status(413).json({ error: "Content is too large" });
      const cur = await readCurrent(info);
      if (cur.error) return res.status(502).json({ error: cur.error });
      const errors = validate(body.content, cur.json);
      if (errors.length) return res.status(422).json({ error: "Please fix these fields", details: errors.slice(0, 12) });
      const r = await commit(info, "content.json", Buffer.from(text), "Update site content from admin panel");
      if (r.error) return res.status(502).json({ error: r.error });
      return res.status(200).json({ ok: true, commit: r.commit });
    }

    if (body.action === "photo") {
      const m = /^data:image\/webp;base64,([A-Za-z0-9+/=]+)$/.exec(body.image || "");
      if (!m) return res.status(400).json({ error: "Photo must be a WebP image" });
      const buf = Buffer.from(m[1], "base64");
      if (buf.length > MAX_IMAGE_BYTES) return res.status(413).json({ error: "Photo is too large (limit 1.5 MB)" });
      if (buf.slice(0, 4).toString() !== "RIFF" || buf.slice(8, 12).toString() !== "WEBP") return res.status(400).json({ error: "File is not a valid WebP" });
      const r = await commit(info, "assets/photo.webp", buf, "Update portrait from admin panel");
      if (r.error) return res.status(502).json({ error: r.error });
      return res.status(200).json({ ok: true, commit: r.commit });
    }

    return res.status(400).json({ error: "Unknown action" });
  } catch (e) {
    return res.status(500).json({ error: "Server error" });
  }
};
