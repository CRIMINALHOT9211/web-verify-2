"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const code = query.get("c");                                   // set on the return page
  const token = new URLSearchParams(location.hash.slice(1)).get("s"); // set on the start page
  let tick = null, poll = null, busy = false;

  async function api(path, body) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 30000);
    try {
      const r = await fetch("/api/" + path, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body), signal: ctl.signal, cache: "no-store", credentials: "omit",
      });
      if (r.status === 429) return { state: "slow_down" };
      if (!r.ok) return { state: "network" };
      return await r.json();
    } catch (e) {
      return { state: "network" };
    } finally {
      clearTimeout(timer);
    }
  }

  const ENDINGS = {
    invalid: ["🚫", "SESSION NOT VALID", "This verification session is no longer valid. Go back to the bot and generate a new link."],
    used: ["🚫", "SESSION ALREADY USED", "This verification session has already been used. Generate a fresh link in the bot."],
    expired: ["⌛", "SESSION EXPIRED", "This link has expired. Go back to the bot and generate a new one."],
    failed: ["⚠️", "VERIFICATION NOT COMPLETED", "We could not confirm this verification. Generate a new link in the bot and complete every step."],
    disabled: ["⏸️", "TEMPORARILY UNAVAILABLE", "Free access is not available right now. Please try later."],
    restricted: ["🚫", "ACCESS TEMPORARILY RESTRICTED", "Verification is restricted for this account. Please try again later."],
    premium: ["👑", "YOU ARE ALREADY PREMIUM", "Your paid plan is active. No verification is needed."],
  };

  function show(...ids) {
    for (const id of ["spinner", "captcha", "startBtn", "continueBtn", "telegramBtn", "retryBtn", "steps", "timer"])
      $(id).hidden = !ids.includes(id);
  }
  function text(icon, title, msg, tone) {
    $("icon").textContent = icon;
    $("title").textContent = title;
    $("msg").textContent = msg;
    $("msg").className = "msg" + (tone ? " " + tone : "");
  }
  function step(n) {
    [1, 2, 3].forEach((i) => { $("s" + i).className = i < n ? "done" : i === n ? "on" : ""; });
  }
  function countdown(seconds) {
    clearInterval(tick);
    const end = Date.now() + Math.min(seconds, 600) * 1000;
    const draw = () => {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000));
      $("clock").textContent = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
      if (!left) { clearInterval(tick); end_("expired"); }
    };
    tick = setInterval(draw, 1000);
    draw();
  }
  function end_(state) {
    clearInterval(tick); clearTimeout(poll);
    const [icon, title, msg] = ENDINGS[state] || ENDINGS.invalid;
    show(); text(icon, title, msg, state === "premium" ? "good" : "bad");
  }
  function retry(msg, action) {
    show("retryBtn", "timer");
    if ($("clock").textContent === "10:00") $("timer").hidden = true;
    text("📡", "CONNECTION PROBLEM", msg, "bad");
    $("retryBtn").onclick = action;
  }

  function render(d, again) {
    $("testBadge").hidden = !d.test_mode;
    if (d.state === "network") return retry("We could not reach the server. Your session is safe — try again.", again);
    if (d.state === "slow_down") return retry("Too many requests. Wait a minute, then try again.", again);
    if (d.state === "service_error") return retry("The link service is not responding right now. Please try again shortly.", again);
    if (d.expires_in !== undefined && !ENDINGS[d.state]) countdown(d.expires_in);
    if (d.state === "need_human") {
      step(1);
      if (d.image) {
        $("captchaImg").src = d.image;
        $("answer").value = "";
        show("captcha", "steps", "timer");
        text("🧩", "HUMAN VERIFICATION", d.wrong ? "That did not match. Here is a new code." : "Step 1: type the characters you see.", d.wrong ? "bad" : "");
      } else {
        show("startBtn", "steps", "timer");
        text("🛡️", "PRIME GHOST VERIFICATION", "Complete the verification process to unlock temporary SRC access.");
        if (d.wrong) loadCaptcha(true);
      }
      return;
    }
    if (d.state === "ready") {
      step(2); show("continueBtn", "steps", "timer");
      return text("✅", "HUMAN CHECK PASSED", "Step 2: continue and complete every step on the next pages.", "good");
    }
    if (d.state === "waiting") {
      step(2); show("spinner", "steps", "timer");
      text("⏳", "CONFIRMING COMPLETION", "Waiting for confirmation. Keep this page open.");
      clearTimeout(poll); poll = setTimeout(checkReturn, 4000);
      return;
    }
    if (d.state === "completed") {
      step(3);
      if (d.telegram_url && d.telegram_url.startsWith("https://t.me/")) {
        $("telegramBtn").href = d.telegram_url;
        show("telegramBtn", "steps", "timer");
        return text("🎉", "VERIFICATION COMPLETE", "Step 3: open Telegram and press START to activate your access.", "good");
      }
      show("steps", "timer");
      return text("✅", "ALREADY COMPLETED", "Use the page you were returned to, and open Telegram from there.", "good");
    }
    end_(d.state);
  }

  async function once(fn) {
    if (busy) return;           // a double tap must not send twice
    busy = true;
    try { await fn(); } finally { busy = false; }
  }

  async function loadCaptcha(wrong) {
    show("spinner", "steps", "timer");
    const d = await api("challenge", { token });
    if (wrong) d.wrong = true;
    render(d, () => once(() => loadCaptcha(wrong)));
    if (d.image) $("answer").focus();
  }
  async function loadStatus() {
    show("spinner");
    text("🛡️", "PRIME GHOST VERIFICATION", "Checking your session…");
    render(await api("session", { token }), () => once(loadStatus));
  }
  async function checkReturn() {
    const d = await api("return", { code });
    render(d, () => once(checkReturn));
  }

  $("startBtn").onclick = () => once(() => loadCaptcha(false));
  $("newCode").onclick = () => once(() => loadCaptcha(false));
  $("captcha").onsubmit = (e) => {
    e.preventDefault();
    const answer = $("answer").value.trim();
    if (!answer) return $("answer").focus();
    once(async () => {
      $("verifyBtn").disabled = true;
      const d = await api("human", { token, answer });
      $("verifyBtn").disabled = false;
      if (d.state === "need_human" && d.wrong) { busy = false; return loadCaptcha(true); }
      render(d, () => once(loadStatus));
    });
  };
  $("continueBtn").onclick = () => once(async () => {
    $("continueBtn").disabled = true;
    const d = await api("continue", { token });
    $("continueBtn").disabled = false;
    if (d.state === "ready" && d.url && d.url.startsWith("https://")) return location.assign(d.url);
    render(d, () => once(loadStatus));
  });

  // Returning with the browser Back button only re-reads the session; it is never penalised.
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) { busy = false; $("continueBtn").disabled = false; code ? checkReturn() : token && loadStatus(); }
  });
  window.addEventListener("hashchange", () => location.reload());

  if (code) { show("spinner"); once(checkReturn); }
  else if (token) once(loadStatus);
  else end_("invalid");
})();
