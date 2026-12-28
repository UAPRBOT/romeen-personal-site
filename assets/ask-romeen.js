(() => {
  if (window.__askRomeenMounted) return;
  window.__askRomeenMounted = true;

  const scriptEl = document.currentScript;
  const endpoint =
    scriptEl?.getAttribute("data-endpoint") || "https://ai.romeenkhakzad.com/chat";
  const ttsEndpoint =
    scriptEl?.getAttribute("data-tts-endpoint") || "https://ai.romeenkhakzad.com/tts";
  const demoMode = scriptEl?.getAttribute("data-demo") === "true";

  const STARTERS = [
    "What is Romeen's sales leadership background?",
    "Tell me about his workforce dashboards",
    "How do I get in touch?",
  ];

  const DEMO_ANSWERS = {
    "What is Romeen's sales leadership background?":
      "Romeen Khakzad is Vice President of Sales at Recruitics with 15+ years in B2B SaaS, talent acquisition technology, and healthcare technology. Previously at ZipRecruiter, he was the fifth enterprise sales hire, earned two promotions, led 11 account managers across a $30M portfolio of 400 enterprise clients, delivered 30% annual growth for four consecutive years, and improved client retention from 85% to 97%. Earlier leadership roles include CareerBuilder, Sequence Health (40 professionals across three countries), Azalea Health, and TriZetto Provider Solutions.",
    "Tell me about his workforce dashboards":
      "Romeen built two public interactive workforce analytics dashboards:\n\n• Automotive Technician Workforce Analytics: https://romeenkhakzad.com/auto-tech-dashboard/\n• Registered Nurse Workforce Analytics: https://romeenkhakzad.com/rn-dashboard/\n\nBoth explore workforce availability, hiring demand, recruitment costs, and geographic or regional labor market trends.",
    "How do I get in touch?":
      "Romeen enjoys conversations about enterprise sales, artificial intelligence, healthcare technology, and the future of hiring. The best way to reach him is on LinkedIn: https://www.linkedin.com/in/romeen-khakzad-73614349",
  };

  const CSS_VERSION = "20261228c";
  // Listen stays available; the TTS endpoint returns 503 until voice playback is live.
  const ASK_ROMEEN_VOICE_ENABLED = true;
  const TTS_MAX_CHARS = 1200;
  const LAUNCH_PROMPTS = [
    "How I lead enterprise sales teams",
    "How I use AI in GTM",
    "My career in healthcare TA",
  ];
  function versionedCssHref(href) {
    const raw = href || "assets/ask-romeen.css";
    if (/[?&]v=/.test(raw)) return raw;
    return raw + (raw.includes("?") ? "&" : "?") + "v=" + CSS_VERSION;
  }

  const host = document.createElement("div");
  host.id = "ask-romeen-ai-root";
  host.hidden = true;
  document.body.appendChild(host);
  document.documentElement.classList.add("has-ask-romeen");
  document.body.classList.add("has-ask-romeen");
  const shadow = host.attachShadow({ mode: "open" });

  const styleLink = document.createElement("link");
  styleLink.rel = "stylesheet";
  styleLink.href = versionedCssHref(scriptEl?.getAttribute("data-css"));
  styleLink.addEventListener("load", () => revealHost());
  styleLink.addEventListener("error", () => revealHost());

  const container = document.createElement("div");
  container.innerHTML = `
    <div class="ask-dock">
      <div class="ask-pills" role="group" aria-label="Ask Romeen starter questions">
        ${LAUNCH_PROMPTS.map((q) => `<button class="ask-pill" type="button">${q}</button>`).join("")}
      </div>
      <button class="launcher" type="button" aria-label="Talk with Romeen's AI" aria-expanded="false">
        <span class="launcher-lottie" aria-hidden="true"><span class="launcher-lottie__fallback"></span></span>
        <span class="launcher-label">Talk with Romeen's AI</span>
      </button>
    </div>
    <section class="drawer" role="dialog" aria-label="Talk with Romeen's AI" aria-hidden="true" hidden>
      <header class="header">
        <div class="header-left">
          <div class="avatar" aria-hidden="true">RK</div>
          <div class="header-text">
            <div class="title">Ask Romeen's AI</div>
            <div class="subtitle">Have a conversation with Romeen's AI by text or voice.</div>
          </div>
        </div>
        <button class="close-btn" type="button" aria-label="Close chat">&times;</button>
      </header>
      <div class="messages" aria-live="polite"></div>
      <form class="composer">
        <div class="input-row">
          <input class="input" type="text" maxlength="500" placeholder="Ask about Romeen's experience or projects..." autocomplete="off" />
          <button class="send-btn" type="submit">Send</button>
        </div>
        <p class="mic-note" hidden></p>
        <div class="footer">
          <span>Powered by Grok · Grounded in public profile</span>
          <a href="https://www.linkedin.com/in/romeen-khakzad-73614349" target="_blank" rel="noopener noreferrer">LinkedIn</a>
        </div>
        <p class="voice-note">AI voice trained on Romeen's voice.</p>
      </form>
    </section>
  `;

  shadow.appendChild(styleLink);
  shadow.appendChild(container);

  const launcher = shadow.querySelector(".launcher");
  const drawer = shadow.querySelector(".drawer");
  const closeBtn = shadow.querySelector(".close-btn");
  const messagesEl = shadow.querySelector(".messages");
  const form = shadow.querySelector(".composer");
  const input = shadow.querySelector(".input");
  const sendBtn = shadow.querySelector(".send-btn");
  const inputRow = shadow.querySelector(".input-row");
  const micNote = shadow.querySelector(".mic-note");
  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
  let micBtn = null;
  let recognition = null;
  let listening = false;
  let speechBase = "";

  const history = [];
  let busy = false;
  let chipsEl = null;
  let cssReady = false;
  let pendingOpen = false;
  let closeTimer = 0;
  const CLOSE_MS = 240;
  const blobUrls = new Set();
  const ttsCache = new WeakMap();
  let activePlayback = null;
  let ttsRequestId = 0;

  drawer.hidden = true;

  function appendSafeText(parent, text) {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts = text.split(urlRegex);
    for (const part of parts) {
      if (part.startsWith("http://") || part.startsWith("https://")) {
        const cleanUrl = part.replace(/[.,);]+$/, "");
        const trailing = part.slice(cleanUrl.length);
        const a = document.createElement("a");
        a.href = cleanUrl;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = cleanUrl;
        parent.appendChild(a);
        if (trailing) parent.appendChild(document.createTextNode(trailing));
      } else {
        parent.appendChild(document.createTextNode(part));
      }
    }
  }

  function svgEl(name, attrs) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, value);
    }
    return el;
  }

  function speakerIcon() {
    const svg = svgEl("svg", {
      viewBox: "0 0 16 16",
      width: "13",
      height: "13",
      "aria-hidden": "true",
      focusable: "false",
    });
    svg.appendChild(
      svgEl("path", {
        fill: "currentColor",
        d: "M2.2 6.1h2.1L7.6 3.4c.4-.3 1-.1 1 .4v8.4c0 .5-.6.7-1 .4L4.3 9.9H2.2c-.4 0-.7-.3-.7-.7V6.8c0-.4.3-.7.7-.7zm8.1.3c.3-.3.8-.3 1.1 0 1.2 1.2 1.2 3.1 0 4.3-.3.3-.8.3-1.1 0s-.3-.8 0-1.1c.6-.6.6-1.5 0-2.1-.3-.3-.3-.8 0-1.1zm2.1-2.1c.3-.3.8-.3 1.1 0 2.3 2.3 2.3 6.1 0 8.4-.3.3-.8.3-1.1 0s-.3-.8 0-1.1c1.7-1.7 1.7-4.5 0-6.2-.3-.3-.3-.8 0-1.1z",
      })
    );
    return svg;
  }

  function stopIcon() {
    const svg = svgEl("svg", {
      viewBox: "0 0 16 16",
      width: "13",
      height: "13",
      "aria-hidden": "true",
      focusable: "false",
    });
    svg.appendChild(
      svgEl("rect", {
        x: "4",
        y: "4",
        width: "8",
        height: "8",
        rx: "1.2",
        fill: "currentColor",
      })
    );
    return svg;
  }

  function setListenButtonIdle(button) {
    button.disabled = false;
    button.classList.remove("is-playing", "is-loading");
    button.setAttribute("aria-label", "Listen to this reply");
    button.replaceChildren(speakerIcon(), document.createTextNode("Listen"));
  }

  function setListenButtonLoading(button) {
    button.disabled = true;
    button.classList.remove("is-playing");
    button.classList.add("is-loading");
    button.setAttribute("aria-label", "Loading audio");
    button.replaceChildren(document.createTextNode("Loading audio..."));
  }

  function setListenButtonPlaying(button) {
    button.disabled = false;
    button.classList.remove("is-loading");
    button.classList.add("is-playing");
    button.setAttribute("aria-label", "Stop playback");
    button.replaceChildren(stopIcon(), document.createTextNode("Stop"));
  }

  function clearStatus(statusEl) {
    if (!statusEl) return;
    statusEl.textContent = "";
    statusEl.classList.remove("is-error");
  }

  function showStatus(statusEl, message) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.add("is-error");
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function stopActivePlayback() {
    if (!activePlayback) return;
    const { audio, button, statusEl } = activePlayback;
    audio.pause();
    audio.removeAttribute("src");
    try {
      audio.load();
    } catch {}
    setListenButtonIdle(button);
    clearStatus(statusEl);
    activePlayback = null;
  }

  function revokeBlobUrls() {
    ttsRequestId += 1;
    stopActivePlayback();
    for (const url of blobUrls) {
      URL.revokeObjectURL(url);
    }
    blobUrls.clear();
  }

  function trimForTts(text) {
    const raw = String(text || "").trim();
    if (raw.length <= TTS_MAX_CHARS) return raw;
    const slice = raw.slice(0, TTS_MAX_CHARS);
    const sentenceEnd = Math.max(
      slice.lastIndexOf(". "),
      slice.lastIndexOf("! "),
      slice.lastIndexOf("? "),
      slice.lastIndexOf(".\n"),
      slice.lastIndexOf("!\n"),
      slice.lastIndexOf("?\n")
    );
    if (sentenceEnd >= 80) return slice.slice(0, sentenceEnd + 1).trim();
    const lastBreak = Math.max(slice.lastIndexOf(" "), slice.lastIndexOf("\n"));
    if (lastBreak >= 80) return slice.slice(0, lastBreak).trim();
    return slice.trim();
  }

  function ttsErrorMessage(status) {
    if (status === 503) return "Voice playback is not enabled yet.";
    if (status === 429) return "Voice limit reached for now. You can keep chatting in text.";
    return "Audio playback unavailable right now.";
  }

  async function playCachedAudio(bubble, button, statusEl, blobUrl) {
    stopActivePlayback();
    const audio = new Audio(blobUrl);
    activePlayback = { audio, button, statusEl, bubble };
    setListenButtonPlaying(button);
    clearStatus(statusEl);

    const finish = () => {
      if (activePlayback && activePlayback.audio === audio) {
        setListenButtonIdle(button);
        activePlayback = null;
      }
    };

    audio.addEventListener("ended", finish);
    audio.addEventListener("error", () => {
      if (activePlayback && activePlayback.audio === audio) {
        setListenButtonIdle(button);
        showStatus(statusEl, "Audio playback unavailable right now.");
        activePlayback = null;
      }
    });

    try {
      await audio.play();
    } catch {
      if (activePlayback && activePlayback.audio === audio) {
        setListenButtonIdle(button);
        showStatus(statusEl, "Audio playback unavailable right now.");
        activePlayback = null;
      }
    }
  }

  async function onListenClick(bubble, button, statusEl, text) {
    if (!ASK_ROMEEN_VOICE_ENABLED || button.disabled) return;
    if (activePlayback && activePlayback.button === button) {
      stopActivePlayback();
      return;
    }

    const cached = ttsCache.get(bubble);
    if (cached) {
      await playCachedAudio(bubble, button, statusEl, cached);
      return;
    }

    const requestId = ++ttsRequestId;
    stopActivePlayback();
    clearStatus(statusEl);
    setListenButtonLoading(button);

    try {
      const res = await fetch(ttsEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimForTts(text) }),
      });
      if (!res.ok) {
        const err = new Error(ttsErrorMessage(res.status));
        err.status = res.status;
        throw err;
      }
      const blob = await res.blob();
      if (!blob || blob.size === 0) {
        throw new Error("Audio playback unavailable right now.");
      }
      const blobUrl = URL.createObjectURL(blob);
      blobUrls.add(blobUrl);
      ttsCache.set(bubble, blobUrl);

      if (requestId !== ttsRequestId) {
        setListenButtonIdle(button);
        return;
      }
      await playCachedAudio(bubble, button, statusEl, blobUrl);
    } catch (err) {
      if (requestId !== ttsRequestId) {
        setListenButtonIdle(button);
        return;
      }
      setListenButtonIdle(button);
      showStatus(
        statusEl,
        (err && err.message) || "Audio playback unavailable right now."
      );
    }
  }

  function attachListenControls(bubble, text) {
    if (!ASK_ROMEEN_VOICE_ENABLED) return;
    const row = document.createElement("div");
    row.className = "listen-row";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "listen-btn";
    setListenButtonIdle(button);

    const statusEl = document.createElement("div");
    statusEl.className = "listen-status";
    statusEl.setAttribute("role", "status");

    button.addEventListener("click", () => {
      onListenClick(bubble, button, statusEl, text);
    });

    row.appendChild(button);
    row.appendChild(statusEl);
    bubble.appendChild(row);
  }

  function addMessage(role, text) {
    const bubble = document.createElement("div");
    bubble.className = "msg " + role;
    const textEl = document.createElement("div");
    textEl.className = "msg-text";
    appendSafeText(textEl, text);
    bubble.appendChild(textEl);
    if (role === "assistant") {
      attachListenControls(bubble, text);
    }
    messagesEl.appendChild(bubble);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return bubble;
  }

  function addTyping() {
    const bubble = document.createElement("div");
    bubble.className = "msg assistant";
    bubble.innerHTML = '<span class="typing"><span></span><span></span><span></span></span>';
    messagesEl.appendChild(bubble);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return bubble;
  }

  function renderWelcome() {
    addMessage(
      "assistant",
      "Hi, I am Romeen's public profile assistant. Ask me about his sales leadership background, interactive workforce dashboards, or how to connect."
    );
    chipsEl = document.createElement("div");
    chipsEl.className = "chips";
    for (const q of STARTERS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.textContent = q;
      btn.addEventListener("click", () => sendQuestion(q));
      chipsEl.appendChild(btn);
    }
    messagesEl.appendChild(chipsEl);
  }

  function revealHost() {
    if (cssReady) return;
    cssReady = true;
    host.hidden = false;
    if (pendingOpen) {
      pendingOpen = false;
      setOpen(true);
    }
  }

  function micIcon() {
    const svg = svgEl("svg", {
      viewBox: "0 0 16 16",
      width: "15",
      height: "15",
      "aria-hidden": "true",
      focusable: "false",
    });
    svg.appendChild(
      svgEl("path", {
        fill: "currentColor",
        d: "M8 1.6c1.3 0 2.3 1 2.3 2.3v3.4c0 1.3-1 2.3-2.3 2.3s-2.3-1-2.3-2.3V3.9C5.7 2.6 6.7 1.6 8 1.6zm-3.7 5.6c.3 0 .6.3.6.6 0 1.7 1.4 3.1 3.1 3.1s3.1-1.4 3.1-3.1c0-.3.3-.6.6-.6s.6.3.6.6c0 2.1-1.5 3.8-3.5 4.2v1.3h1.5c.3 0 .6.3.6.6s-.3.6-.6.6H5.7c-.3 0-.6-.3-.6-.6s.3-.6.6-.6H7.2V12c-2-.4-3.5-2.1-3.5-4.2 0-.3.3-.6.6-.6z",
      })
    );
    return svg;
  }

  function showMicNote(message) {
    micNote.hidden = false;
    micNote.textContent = message;
  }

  function clearMicNote() {
    micNote.hidden = true;
    micNote.textContent = "";
  }

  function setMicIdle() {
    listening = false;
    if (!micBtn) return;
    micBtn.classList.remove("is-listening");
    micBtn.setAttribute("aria-pressed", "false");
    micBtn.setAttribute("aria-label", "Speak your question");
  }

  function setMicListening() {
    listening = true;
    if (!micBtn) return;
    micBtn.classList.add("is-listening");
    micBtn.setAttribute("aria-pressed", "true");
    micBtn.setAttribute("aria-label", "Stop listening");
  }

  function stopListening() {
    if (!recognition || !listening) {
      setMicIdle();
      return;
    }
    try {
      recognition.stop();
    } catch {}
    setMicIdle();
  }

  function applySpeechTranscript(event) {
    let spoken = "";
    for (let i = 0; i < event.results.length; i += 1) {
      spoken += event.results[i][0].transcript;
    }
    const next = (speechBase ? speechBase + " " : "") + spoken.trim();
    input.value = next.slice(0, 500);
  }

  function setupSpeechInput() {
    if (typeof SpeechRecognitionCtor !== "function") return;

    micBtn = document.createElement("button");
    micBtn.type = "button";
    micBtn.className = "mic-btn";
    micBtn.setAttribute("aria-label", "Speak your question");
    micBtn.setAttribute("aria-pressed", "false");
    micBtn.appendChild(micIcon());
    inputRow.insertBefore(micBtn, sendBtn);

    recognition = new SpeechRecognitionCtor();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.maxAlternatives = 1;

    recognition.addEventListener("result", (event) => {
      applySpeechTranscript(event);
    });

    recognition.addEventListener("error", (event) => {
      const code = event && event.error;
      if (code === "not-allowed" || code === "service-not-allowed") {
        showMicNote("Microphone access was blocked. You can still type your question.");
      } else if (code === "no-speech") {
        showMicNote("No speech was heard. You can still type your question.");
      } else if (code !== "aborted") {
        showMicNote("Voice input is unavailable right now. You can still type your question.");
      }
      setMicIdle();
    });

    recognition.addEventListener("end", () => {
      setMicIdle();
    });

    micBtn.addEventListener("click", () => {
      if (listening) {
        stopListening();
        return;
      }
      clearMicNote();
      stopActivePlayback();
      speechBase = input.value.trim();
      try {
        recognition.start();
        setMicListening();
        input.focus();
      } catch {
        setMicIdle();
        showMicNote("Voice input is unavailable right now. You can still type your question.");
      }
    });
  }

  function setOpen(next) {
    if (!cssReady) {
      pendingOpen = !!next;
      return;
    }
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = 0;
    }
    if (next) {
      drawer.hidden = false;
      void drawer.offsetWidth;
      drawer.classList.add("open");
      host.classList.add("is-open");
    } else {
      stopListening();
      if (ASK_ROMEEN_VOICE_ENABLED) stopActivePlayback();
      host.classList.remove("is-open");
      drawer.classList.remove("open");
      closeTimer = setTimeout(() => {
        if (!drawer.classList.contains("open")) drawer.hidden = true;
        closeTimer = 0;
      }, CLOSE_MS);
    }
    drawer.setAttribute("aria-hidden", String(!next));
    launcher.setAttribute("aria-expanded", String(next));
    if (next) {
      setTimeout(() => input.focus(), 120);
    }
  }

  async function sendQuestion(questionText) {
    const q = questionText.trim();
    if (!q || busy) return;
    if (chipsEl) {
      chipsEl.remove();
      chipsEl = null;
    }

    try {
      if (typeof window.gtag === "function") {
        window.gtag("event", "ask_romeen_question", {
          page_path: window.location.pathname,
          is_followup: history.length > 0,
        });
      }
    } catch {}

    busy = true;
    sendBtn.disabled = true;
    input.value = "";
    addMessage("user", q);

    const typingBubble = addTyping();
    try {
      let replyText = "";
      if (demoMode) {
        await new Promise((r) => setTimeout(r, 280));
        replyText =
          DEMO_ANSWERS[q] ||
          "In live mode, this question is answered by Grok using Romeen's public profile files (/llms-full.txt and /resume.json). Connect with Romeen on LinkedIn: https://www.linkedin.com/in/romeen-khakzad-73614349";
      } else {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: q, history: history.slice(-6) }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Unable to reach the assistant right now.");
        }
        replyText = data.reply || "No response received.";
      }

      typingBubble.remove();
      addMessage("assistant", replyText);
      history.push({ role: "user", content: q }, { role: "assistant", content: replyText });
    } catch (err) {
      typingBubble.remove();
      addMessage(
        "assistant",
        (err && err.message) ||
          "Something went wrong. You can reach Romeen directly on LinkedIn: https://www.linkedin.com/in/romeen-khakzad-73614349"
      );
    } finally {
      busy = false;
      sendBtn.disabled = false;
      input.focus();
    }
  }

  launcher.addEventListener("click", () => {
    const isOpen = drawer.classList.contains("open");
    setOpen(!isOpen);
  });

  shadow.querySelectorAll(".ask-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      const question = (pill.textContent || "").trim();
      if (!question) return;
      setOpen(true);
      sendQuestion(question);
    });
  });

  closeBtn.addEventListener("click", () => setOpen(false));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drawer.classList.contains("open")) {
      setOpen(false);
    }
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    stopListening();
    sendQuestion(input.value);
  });

  window.addEventListener("pagehide", () => {
    stopListening();
    revokeBlobUrls();
  });
  window.addEventListener("beforeunload", () => {
    stopListening();
    revokeBlobUrls();
  });

  setupSpeechInput();
  renderWelcome();

  window.AskRomeenAI = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    ask: (q) => {
      setOpen(true);
      return sendQuestion(q);
    },
    clear: () => {
      stopListening();
      revokeBlobUrls();
      history.length = 0;
      messagesEl.replaceChildren();
      renderWelcome();
    },
  };

  if (styleLink.sheet) revealHost();
  setTimeout(revealHost, 1800);
})();
