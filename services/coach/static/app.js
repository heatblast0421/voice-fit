// Bolo Fit Coach: voice-first UI.
// Speech-to-text and text-to-speech run in the browser (Web Speech API);
// the server only sees the transcript.
(() => {
  "use strict";

  const STORAGE_KEY = "bolofit.v1"; // shared with the meal-logger module, see CONTRACT.md
  const PREF_KEY = "bolofit.coach.prefs";

  const $ = (id) => document.getElementById(id);
  const chat = $("chat");
  const live = $("live");
  const micBtn = $("micBtn");
  const speakerBtn = $("speakerBtn");

  // Onboarding asks only these 4: age, height, weight, target weight. Targets are calculated.
  const DEFAULT_PROFILE = {
    age: "", height_cm: "", weight_kg: "", goal_weight_kg: "",
    diet: "veg", conditions: [], target_kcal: null, target_protein: null,
  };
  const DROPPED_FIELDS = ["name", "sex", "activity"]; // no longer asked

  let foods = [];
  let history = []; // [{role, text}] last few turns for context
  let prefs = loadJSON(PREF_KEY, { lang: "hi-IN", speak: true });
  let state = loadState();

  // ------------------------------------------------------------ storage

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? { ...fallback, ...JSON.parse(raw) } : { ...fallback };
    } catch {
      return { ...fallback };
    }
  }

  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: keep in memory */ }
  }

  function loadState() {
    const s = loadJSON(STORAGE_KEY, { profile: DEFAULT_PROFILE, meals: [] });
    s.profile = { ...DEFAULT_PROFILE, ...(s.profile || {}) };
    for (const f of DROPPED_FIELDS) delete s.profile[f];
    s.meals = Array.isArray(s.meals) ? s.meals : [];
    return s;
  }

  function saveState() {
    saveJSON(STORAGE_KEY, state);
    render();
  }

  // Meals for today only (the logger may keep older days too).
  function todaysMeals() {
    const today = new Date().toDateString();
    return state.meals.filter((m) => {
      const d = new Date(m.time);
      return !isNaN(d) && d.toDateString() === today;
    });
  }

  // The meal logger (same origin) can update storage from another tab or fire this event in the same page.
  window.addEventListener("storage", (e) => { if (e.key === STORAGE_KEY) { state = loadState(); render(); } });
  window.addEventListener("bolofit:meals-updated", () => { state = loadState(); render(); });

  // ------------------------------------------------------------ rendering

  function totals(meals) {
    const t = { kcal: 0, protein: 0 };
    for (const m of meals) for (const i of m.items || []) {
      t.kcal += Number(i.kcal) || 0;
      t.protein += Number(i.protein) || 0;
    }
    return { kcal: Math.round(t.kcal), protein: Math.round(t.protein) };
  }

  function render() {
    document.body.classList.toggle("needs-setup", !profileComplete());
    const meals = todaysMeals();
    const t = totals(meals);
    const target = Number(state.profile.target_kcal) || 0;
    const left = target - t.kcal;
    $("statEaten").textContent = t.kcal;
    $("statLeft").textContent = !target ? "—" : left >= 0 ? left : `+${-left}`;
    $("statProtein").textContent = t.protein;
    $("statProteinTarget").textContent = state.profile.target_protein ? `/ ${state.profile.target_protein} g` : "/ — g";
    const bar = $("statBar");
    bar.style.width = target ? `${Math.min(100, (t.kcal / target) * 100)}%` : "0";
    bar.classList.toggle("over", !!target && left < 0);

    const list = $("mealList");
    list.innerHTML = "";
    if (!meals.length) {
      list.innerHTML = "<li><span>Abhi koi meal nahi. Sample day load karke test karein.</span></li>";
    }
    for (const m of meals) {
      const li = document.createElement("li");
      const time = new Date(m.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const items = (m.items || []).map((i) => `${i.qty ?? ""} ${i.unit ?? ""} ${i.name}`.trim()).join(", ");
      li.innerHTML = `<b>${escapeHtml(m.meal_type || "meal")}</b> <span>${time}</span><br>${escapeHtml(items)} <span>· ${totals([m]).kcal} kcal</span>`;
      list.appendChild(li);
    }

    const form = $("profileForm");
    for (const el of form.elements) {
      if (!el.name || document.activeElement === el) continue;
      const v = state.profile[el.name];
      el.value = el.name === "conditions" ? (v || []).join(", ") : (v ?? "");
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function addMsg(role, text, opts = {}) {
    const div = document.createElement("div");
    div.className = `msg ${role}${opts.guard ? " guard" : ""}${opts.thinking ? " thinking" : ""}`;
    div.textContent = text;
    if (role === "user" && opts.via) {
      const via = document.createElement("span");
      via.className = "via";
      via.textContent = opts.via === "voice" ? "🎤 aapne bola" : "⌨ type kiya";
      div.appendChild(via);
    }
    if (role === "coach" && !opts.thinking) {
      const meta = document.createElement("div");
      meta.className = "meta";
      const replay = document.createElement("button");
      replay.className = "replay";
      replay.textContent = "🔊 Dobara suno";
      replay.addEventListener("click", () => speak(opts.speak || text, opts.lang, true));
      meta.appendChild(replay);
      if (opts.tag) {
        const tag = document.createElement("span");
        tag.textContent = opts.tag;
        meta.appendChild(tag);
      }
      div.appendChild(meta);
    }
    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
    return div;
  }

  // ------------------------------------------------------------ talking to the coach

  function localISO(d = new Date()) {
    const off = -d.getTimezoneOffset();
    const sign = off >= 0 ? "+" : "-";
    const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(off / 60)}:${pad(off % 60)}`;
  }

  async function send(text, via) {
    text = (text || "").trim();
    if (!text) return;
    if (onboard.active) return onboardSend(text, via);
    if (!profileComplete()) {
      addMsg("user", text, { via });
      const msg = "Pehle 4 chhote sawaalon se aapka target set kar lete hain.";
      addMsg("coach", msg);
      speak(msg, "hi", false, () => startOnboarding());
      return;
    }
    addMsg("user", text, { via });
    const pending = addMsg("coach", "…", { thinking: true });
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          lang: prefs.lang.startsWith("hi") ? "hi" : "en",
          profile: state.profile,
          meals: todaysMeals(),
          now: localISO(),
          history,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const r = await res.json();
      pending.remove();
      const tag = r.guardrail ? `🛡 ${r.guardrail.replace("_", " ")}` : (r.source === "ai" ? "AI" : "rules");
      addMsg("coach", r.text, { speak: r.speak, lang: r.lang, guard: !!r.guardrail, tag });
      history.push({ role: "user", text }, { role: "assistant", text: r.text });
      history = history.slice(-6);
      speak(r.speak, r.lang);
    } catch (err) {
      pending.remove();
      const msg = "Server se jawab nahi aaya. Internet ya server check karein, phir dobara koshish karein.";
      addMsg("coach", msg, { guard: true });
      speak(msg, "hi");
    }
  }

  // ------------------------------------------------------------ text-to-speech

  let voices = [];
  function loadVoices() { voices = window.speechSynthesis ? speechSynthesis.getVoices() : []; }
  if (window.speechSynthesis) {
    loadVoices();
    speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
  }

  function pickVoice(lang) {
    const want = lang === "en" ? ["en-IN", "en-GB", "en-US", "en"] : ["hi-IN", "en-IN", "en"];
    for (const code of want) {
      const exact = voices.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith(code.toLowerCase()));
      if (exact.length) return exact.find((v) => /google/i.test(v.name)) || exact[0];
    }
    return null;
  }

  // Voice: Sarvam AI (Bulbul v4 flash, Ritu) through /api/tts when the server has a key,
  // otherwise the browser's own speechSynthesis. Sarvam errors fall back to the browser voice.
  let ttsMode = "browser";
  let speakToken = 0;      // bumps on every new reply or interruption
  let currentAudio = null;
  let ttsAbort = null;

  // onEnd runs after the reply has been spoken (used to auto-start the mic during onboarding).
  function speak(text, lang = "hi", force = false, onEnd = null) {
    if (!text || (!prefs.speak && !force)) {
      if (onEnd) setTimeout(onEnd, 400);
      return;
    }
    stopSpeaking();
    const token = ++speakToken;
    const done = () => {
      if (token !== speakToken) return; // interrupted by the user or a newer reply
      currentAudio = null;
      if (onEnd) onEnd();
    };
    if (ttsMode === "sarvam") {
      sarvamSpeak(text, lang, token, done).then((ok) => {
        if (!ok && token === speakToken) browserSpeak(text, lang, done);
      });
    } else {
      browserSpeak(text, lang, done);
    }
  }

  async function sarvamSpeak(text, lang, token, done) {
    try {
      ttsAbort = new AbortController();
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang }),
        signal: ttsAbort.signal,
      });
      if (token !== speakToken) return true; // stopped while loading: stay quiet
      if (res.status !== 200) return false;
      const url = URL.createObjectURL(await res.blob());
      if (token !== speakToken) { URL.revokeObjectURL(url); return true; }
      const audio = new Audio(url);
      const finish = () => { URL.revokeObjectURL(url); done(); };
      audio.onended = finish;
      audio.onerror = finish;
      currentAudio = audio;
      await audio.play(); // throws if the browser blocks autoplay
      return true;
    } catch (e) {
      if (e.name === "AbortError") return true;
      currentAudio = null;
      return false;
    }
  }

  function browserSpeak(text, lang, done) {
    if (!window.speechSynthesis) { setTimeout(done, 400); return; }
    const u = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(lang);
    if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = lang === "en" ? "en-IN" : "hi-IN"; }
    u.rate = 1.0;
    u.onend = done;
    speechSynthesis.speak(u);
  }

  function stopSpeaking() {
    speakToken++;
    if (ttsAbort) { ttsAbort.abort(); ttsAbort = null; }
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    if (window.speechSynthesis) speechSynthesis.cancel();
  }

  // ------------------------------------------------------------ speech-to-text

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  let listening = false;
  let finalText = "";
  let hadError = false;

  function setLive(text, cls = "") {
    live.textContent = text;
    live.className = `live ${cls}`;
  }

  // Voice input: Sarvam Saarika (record WAV here, transcribe on the server) when the server has a
  // key; otherwise Chrome's built-in recognition. Saarika also works in Safari and Firefox.
  let sttMode = "browser";
  let recorder = null;     // the active Sarvam recording, if any
  let transcribing = false;

  function startListening() {
    if (listening || transcribing) return;
    if (sttMode === "sarvam" && navigator.mediaDevices?.getUserMedia && window.AudioContext) {
      startSarvamListening();
    } else {
      startBrowserListening();
    }
  }

  function setMicState(on) {
    listening = on;
    micBtn.classList.toggle("listening", on);
    micBtn.setAttribute("aria-label", on ? "Rokne ke liye dabaiye" : "Bolne ke liye dabaiye");
    if (!on) micBtn.style.removeProperty("--level");
  }

  const VAD = {
    speechRms: 0.02,      // louder than this counts as speech (after the browser's auto gain)
    endSilenceMs: 1200,   // stop this long after the user stops talking
    noSpeechMs: 7000,     // give up if nothing is said
    maxMs: 25000,         // hard limit per turn
  };

  async function startSarvamListening() {
    stopSpeaking(); // barge-in
    setMicState(true);
    setLive(prefs.lang.startsWith("hi") ? "Sun rahi hoon… boliye" : "Listening… go ahead", "listening");
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (e) {
      setMicState(false);
      if (e.name === "NotAllowedError" || e.name === "SecurityError") {
        setLive("Mic ki permission nahi mili. Browser settings mein allow karein, ya type karein.", "error");
      } else if (e.name === "NotFoundError") {
        setLive("Mic nahi mila. Mic connect karke dobara koshish karein.", "error");
      } else if (SR) {
        sttMode = "browser";
        startBrowserListening();
      } else {
        setLive("Mic shuru nahi hua. Type karke poochiye.", "error");
      }
      return;
    }

    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    const chunks = [];
    const started = performance.now();
    let heardSpeech = false;
    let lastSpeech = 0;
    let finished = false;

    // ScriptProcessor is old but works in every browser without a separate worklet file.
    const node = ctx.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = (e) => {
      if (finished) return;
      const data = new Float32Array(e.inputBuffer.getChannelData(0));
      chunks.push(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
      const rms = Math.sqrt(sum / data.length);
      const now = performance.now();
      micBtn.style.setProperty("--level", Math.min(1, rms * 12).toFixed(2));
      if (rms > VAD.speechRms) { heardSpeech = true; lastSpeech = now; }
      if (heardSpeech && now - lastSpeech > VAD.endSilenceMs) finish(true);
      else if (!heardSpeech && now - started > VAD.noSpeechMs) finish(false);
      else if (now - started > VAD.maxMs) finish(true);
    };
    source.connect(node);
    node.connect(ctx.destination); // needed for onaudioprocess to fire; the output is silent

    function finish(send) {
      if (finished) return;
      finished = true;
      recorder = null;
      node.disconnect();
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      const rate = ctx.sampleRate;
      ctx.close();
      setMicState(false);
      if (!send) {
        setLive("Kuch sunai nahi diya. Mic dabakar phir boliye.", "error");
        speak("Kuch sunai nahi diya, phir se boliye.", "hi");
        return;
      }
      transcribeWithSarvam(encodeWav(downsample(chunks, rate, 16000), 16000));
    }
    recorder = { stop: () => finish(heardSpeech || performance.now() - started > 800) };
  }

  // Float32 chunks at the mic's rate → one Float32Array at 16 kHz (average of each window).
  function downsample(chunks, fromRate, toRate) {
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const input = new Float32Array(total);
    let offset = 0;
    for (const c of chunks) { input.set(c, offset); offset += c.length; }
    if (fromRate === toRate) return input;
    const ratio = fromRate / toRate;
    const out = new Float32Array(Math.floor(total / ratio));
    for (let i = 0; i < out.length; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(total, Math.floor((i + 1) * ratio));
      let sum = 0;
      for (let j = start; j < end; j++) sum += input[j];
      out[i] = sum / Math.max(1, end - start);
    }
    return out;
  }

  // 16-bit PCM mono WAV.
  function encodeWav(samples, rate) {
    const buf = new ArrayBuffer(44 + samples.length * 2);
    const v = new DataView(buf);
    const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); str(8, "WAVE");
    str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, "data"); v.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
      const x = Math.max(-1, Math.min(1, samples[i]));
      v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
    }
    return new Blob([buf], { type: "audio/wav" });
  }

  async function transcribeWithSarvam(wav) {
    transcribing = true;
    micBtn.disabled = true;
    setLive(prefs.lang.startsWith("hi") ? "Samajh rahi hoon…" : "Getting that…", "listening");
    const lang = prefs.lang.startsWith("hi") ? "hi" : "en";
    try {
      const res = await fetch(`/api/stt?lang=${lang}`, { method: "POST", headers: { "Content-Type": "audio/wav" }, body: wav });
      if (res.status === 200) {
        const r = await res.json();
        if (r.text) {
          setLive("");
          send(r.text, "voice");
        } else {
          setLive("Kuch sunai nahi diya. Mic dabakar phir boliye.", "error");
        }
        return;
      }
      // 204: the server could not use Sarvam. Switch to Chrome's recognition for the next turns.
      if (SR) sttMode = "browser";
      setLive("Awaaz samajh nahi aayi. Mic dabakar dobara boliye, ya type karein.", "error");
    } catch {
      setLive("Server se jawab nahi aaya. Dobara boliye, ya type karein.", "error");
    } finally {
      transcribing = false;
      micBtn.disabled = false;
    }
  }

  function startBrowserListening() {
    if (!SR) {
      setLive("Is browser mein voice input nahi chalta. Chrome mein kholiye, ya neeche type karein.", "error");
      $("typeInput").focus();
      return;
    }
    if (listening) return;
    stopSpeaking(); // barge-in: stop talking when the user taps the mic
    listening = true;
    rec = new SR();
    rec.lang = prefs.lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    finalText = "";
    hadError = false;

    rec.onstart = () => {
      listening = true;
      micBtn.classList.add("listening");
      micBtn.setAttribute("aria-label", "Rokne ke liye dabaiye");
      setLive(prefs.lang.startsWith("hi") ? "Sun rahi hoon… boliye" : "Listening… go ahead", "listening");
    };
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      setLive(finalText + interim, "listening"); // live transcription
    };
    rec.onerror = (e) => {
      hadError = true;
      const messages = {
        "no-speech": "Kuch sunai nahi diya. Phone paas laakar phir boliye.",
        "audio-capture": "Mic nahi mila. Mic connect karke dobara koshish karein.",
        "not-allowed": "Mic ki permission nahi mili. Browser settings mein allow karein, ya type karein.",
        "network": "Voice recognition ke liye internet chahiye (Chrome). Abhi type karke poochiye.",
        "aborted": "",
      };
      const msg = messages[e.error] ?? `Voice error: ${e.error}. Type karke poochiye.`;
      if (msg) {
        setLive(msg, "error");
        if (e.error === "no-speech") speak("Kuch sunai nahi diya, phir se boliye.", "hi");
      }
    };
    rec.onend = () => {
      listening = false;
      micBtn.classList.remove("listening");
      micBtn.setAttribute("aria-label", "Bolne ke liye dabaiye");
      const text = finalText.trim();
      if (text) {
        setLive("");
        send(text, "voice");
      } else if (!hadError) {
        setLive("Kuch sunai nahi diya. Mic dabakar phir boliye.", "error");
      }
    };
    try { rec.start(); } catch { listening = false; setLive("Mic shuru nahi hua. Dobara dabaiye.", "error"); }
  }

  function stopListening() {
    if (recorder) recorder.stop();
    else if (rec && listening) rec.stop();
  }

  function micPressed() {
    if (transcribing) return;
    if (listening) return stopListening();
    if (!onboard.active && !profileComplete()) return startOnboarding(); // first tap starts voice setup
    startListening();
  }

  micBtn.addEventListener("click", micPressed);
  // Spacebar = push to talk (when not typing).
  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" && !e.repeat && !["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(document.activeElement.tagName)) {
      e.preventDefault();
      micPressed();
    }
  });

  // ------------------------------------------------------------ voice onboarding
  // Asks age, height, weight and target weight one at a time. After each spoken
  // question the mic turns on by itself, so the user only has to talk.

  const ONBOARD_STEPS = ["age", "height_cm", "weight_kg", "goal_weight_kg", "confirm"];
  const onboard = { active: false, step: null, profile: {} };

  function profileComplete() {
    const p = state.profile;
    return ["age", "height_cm", "weight_kg", "goal_weight_kg"].every((k) => p[k] !== "" && p[k] != null) && !!p.target_kcal;
  }

  function setOnboarding(on) {
    onboard.active = on;
    document.body.classList.toggle("onboarding", on);
    renderDots();
  }

  function renderDots() {
    const dots = $("stepDots");
    if (!onboard.active) { dots.innerHTML = ""; return; }
    const idx = Math.max(0, ONBOARD_STEPS.indexOf(onboard.step === "fix" ? "confirm" : onboard.step));
    dots.innerHTML = ONBOARD_STEPS.map((_, i) => `<span class="${i <= idx ? "on" : ""}"></span>`).join("");
  }

  async function onboardCall(step, answer) {
    const res = await fetch("/api/onboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step, answer, profile: onboard.profile, lang: prefs.lang.startsWith("hi") ? "hi" : "en" }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function startOnboarding() {
    document.querySelectorAll(".start-btn").forEach((b) => b.remove());
    onboard.profile = {};
    setOnboarding(true);
    try {
      handleOnboard(await onboardCall("start", ""));
    } catch {
      setOnboarding(false);
      addMsg("coach", "Server se jawab nahi aaya. Thodi der baad dobara koshish karein.", { guard: true });
    }
  }

  function handleOnboard(r) {
    onboard.step = r.step;
    onboard.profile = r.profile || {};
    renderDots();
    addMsg("coach", r.text, { speak: r.speak, lang: r.lang, guard: !!r.guardrail, tag: r.done ? "setup ho gaya" : "setup" });
    if (r.done) {
      Object.assign(state.profile, r.profile);
      setOnboarding(false);
      setLive("");
      saveState();
      recomputeTargets();
      speak(r.speak, r.lang);
      return;
    }
    // Ask, then listen automatically.
    speak(r.speak, r.lang, false, () => { if (onboard.active) startListening(); });
  }

  async function onboardSend(text, via) {
    addMsg("user", text, { via });
    const pending = addMsg("coach", "…", { thinking: true });
    try {
      const r = await onboardCall(onboard.step, text);
      pending.remove();
      handleOnboard(r);
    } catch {
      pending.remove();
      const msg = "Server se jawab nahi aaya. Dobara boliye.";
      addMsg("coach", msg, { guard: true });
      speak(msg, "hi");
    }
  }

  $("redoOnboardBtn").addEventListener("click", () => {
    $("settings").hidden = true;
    $("settingsBtn").setAttribute("aria-expanded", "false");
    startOnboarding();
  });

  // ------------------------------------------------------------ controls

  document.querySelectorAll(".seg").forEach((b) => {
    b.classList.toggle("active", b.dataset.lang === prefs.lang);
    b.addEventListener("click", () => {
      prefs.lang = b.dataset.lang;
      saveJSON(PREF_KEY, prefs);
      document.querySelectorAll(".seg").forEach((x) => x.classList.toggle("active", x === b));
    });
  });

  function syncSpeaker() {
    speakerBtn.textContent = prefs.speak ? "🔊" : "🔇";
    speakerBtn.setAttribute("aria-pressed", String(prefs.speak));
    speakerBtn.setAttribute("aria-label", prefs.speak ? "Awaaz band karein" : "Awaaz chalu karein");
  }
  speakerBtn.addEventListener("click", () => {
    prefs.speak = !prefs.speak;
    saveJSON(PREF_KEY, prefs);
    if (!prefs.speak) stopSpeaking();
    syncSpeaker();
  });

  $("typeForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("typeInput");
    send(input.value, "text");
    input.value = "";
  });

  $("chips").addEventListener("click", (e) => {
    if (e.target.classList.contains("chip")) send(e.target.textContent, "text");
  });

  $("settingsBtn").addEventListener("click", () => {
    const panel = $("settings");
    panel.hidden = !panel.hidden;
    $("settingsBtn").setAttribute("aria-expanded", String(!panel.hidden));
  });

  $("profileForm").addEventListener("input", (e) => {
    const el = e.target;
    if (!el.name) return;
    let v = el.value;
    if (el.type === "number") v = v === "" ? "" : Number(v);
    if (el.name === "conditions") v = v.split(",").map((s) => s.trim()).filter(Boolean);
    state.profile[el.name] = v;
    if (el.name === "diet") state.profile.jain = v === "jain";
    saveState();
    scheduleTargets();
  });

  // Targets are calculated on the server from the user's details (Mifflin-St Jeor + safety limits).
  let targetsTimer = null;
  function scheduleTargets() {
    clearTimeout(targetsTimer);
    targetsTimer = setTimeout(recomputeTargets, 300);
  }

  const FIELD_NAMES = { age: "age", height_cm: "height", weight_kg: "weight", goal_weight_kg: "goal weight" };

  async function recomputeTargets() {
    const box = $("targetsBox");
    let r;
    try {
      const res = await fetch("/api/targets", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(state.profile),
      });
      r = await res.json();
    } catch {
      box.textContent = "Target calculate nahi ho paya. Server check karein.";
      return false;
    }
    if (!r.complete) {
      state.profile.target_kcal = null;
      state.profile.target_protein = null;
      const missing = r.missing.map((f) => FIELD_NAMES[f] || f).join(", ");
      box.innerHTML = `Target ke liye ye chahiye: <b>${escapeHtml(missing)}</b>. Mic dabaiye, main pooch leti hoon.`;
      saveState();
      return false;
    }
    state.profile.target_kcal = r.target_kcal;
    state.profile.target_protein = r.target_protein;
    saveState();

    const p = state.profile;
    const goalText = {
      lose: `Weight kam karna: ${p.weight_kg} se ${r.goal_weight_kg} kg, lagbhag ${r.weeks_to_goal} hafte`,
      gain: `Weight badhana: ${p.weight_kg} se ${r.goal_weight_kg} kg, lagbhag ${r.weeks_to_goal} hafte`,
      maintain: "Abhi ka weight maintain karna",
    }[r.mode];
    const warnings = {
      goal_below_healthy_bmi: `Target weight healthy BMI se kam tha, isliye ${r.goal_weight_kg} kg rakha hai.`,
      no_deficit_safety: "Safety ke liye abhi calorie deficit nahi rakha (age, pregnancy ya BMI). Doctor se salah lein.",
      raised_to_floor: "Target ko safe minimum tak rakha gaya hai.",
    };
    box.innerHTML =
      `<span class="big">Roz ${r.target_kcal} kcal · ${r.target_protein} g protein</span>` +
      `${escapeHtml(goalText)}` +
      r.notes.map((n) => warnings[n] ? `<span class="warn">${escapeHtml(warnings[n])}</span>` : "").join("") +
      `<span class="small">BMR ${r.bmr} · Maintenance ${r.tdee} kcal · BMI ${r.bmi}. Mifflin-St Jeor formula, deficit max 500 kcal/din.</span>`;
    return true;
  }

  function item(id, qty) {
    const f = foods.find((x) => x.id === id);
    if (!f) return null;
    const r = (x) => Math.round(x * qty * 10) / 10;
    return { food_id: f.id, name: f.name, qty, unit: f.unit, kcal: r(f.kcal), protein: r(f.protein), carbs: r(f.carbs), fat: r(f.fat) };
  }

  $("sampleBtn").addEventListener("click", () => {
    const now = new Date();
    const at = (h, m) => { const d = new Date(now); d.setHours(h, m, 0, 0); return d; };
    const lunchTime = new Date(now.getTime() - 25 * 60 * 1000); // 25 min ago, so "after meal" questions make sense
    const breakfast = at(8, 30) < lunchTime ? at(8, 30) : new Date(lunchTime.getTime() - 4 * 3600 * 1000);
    state.meals = [
      { id: "sample-1", time: localISO(breakfast), meal_type: "breakfast", source: "sample", items: [item("poha", 1), item("chai", 1)].filter(Boolean) },
      { id: "sample-2", time: localISO(lunchTime), meal_type: "lunch", source: "sample", items: [item("roti", 2), item("ghee", 1), item("dal", 1), item("bhindi", 0.5)].filter(Boolean) },
    ];
    saveState();
    addMsg("coach", "Sample day load ho gaya: nashte mein poha aur chai, abhi 25 minute pehle 2 roti ghee ke saath, dal aur bhindi. Ab sawaal poochiye!", { tag: "test data" });
  });

  $("clearBtn").addEventListener("click", () => {
    state.meals = [];
    saveState();
  });

  // ------------------------------------------------------------ start

  async function init() {
    syncSpeaker();
    render();
    try {
      foods = (await (await fetch("/api/foods")).json()).foods;
    } catch { foods = []; }
    let health = { llm: false };
    try { health = await (await fetch("/api/health")).json(); } catch { /* offline */ }
    ttsMode = health.tts === "sarvam" ? "sarvam" : "browser";
    sttMode = health.stt === "sarvam" ? "sarvam" : "browser";
    const complete = await recomputeTargets();
    const tag = (health.llm ? "AI on" : "rules only") + (sttMode === "sarvam" ? " · Saarika STT" : "") + (ttsMode === "sarvam" ? " · Ritu voice" : "");
    const aiNote = health.llm ? "" : "\n\n(AI key set nahi hai: common sawaal chalenge.)";
    if (complete) {
      addMsg("coach",
        `Namaste! Main aapka Bolo Fit Coach hoon. Mic dabaiye aur poochiye, jaise "Aaj kitni calories bachi?" ya "Khane ke baad kya exercise karun?"` + aiNote,
        { tag });
    } else {
      const div = addMsg("coach",
        "Namaste! Main aapka Bolo Fit Coach hoon. Shuru karne ke liye main aapse 4 chhote sawaal poochungi: umar, height, weight aur target weight. Bas bolkar jawab dijiye." + aiNote,
        { tag });
      const btn = document.createElement("button");
      btn.className = "start-btn";
      btn.innerHTML = "🎤 Shuru karein";
      btn.addEventListener("click", startOnboarding);
      div.insertBefore(btn, div.querySelector(".meta"));
    }
    const canRecord = sttMode === "sarvam" && navigator.mediaDevices?.getUserMedia && window.AudioContext;
    if (!SR && !canRecord) setLive("Voice input ke liye Chrome use karein. Abhi type karke test kar sakte hain.", "error");
  }

  init();
})();
