(() => {
  if (window.__askRomeenMounted) return;
  window.__askRomeenMounted = true;

  const scriptEl = document.currentScript;
  const endpoint =
    scriptEl?.getAttribute("data-endpoint") || "https://ai.romeenkhakzad.com/chat";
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
      "Romeen built two public interactive workforce analytics dashboards covering US states and metro areas from 2013 to 2026:\n\n• Auto Technician Workforce Analytics Dashboard: https://uaprbot.github.io/auto-tech-dashboard/\n• RN Workforce Analytics Dashboard: https://uaprbot.github.io/rn-dashboard/\n\nBoth explore cost per hire, workforce supply and demand, recruiting channel reach, and cost per application.",
    "How do I get in touch?":
      "Romeen welcomes conversations around enterprise growth, sales leadership, emerging technologies, and the future of business. The best way to reach him is on LinkedIn: https://www.linkedin.com/in/romeen-khakzad-73614349",
  };

  const host = document.createElement("div");
  host.id = "ask-romeen-ai-root";
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    :host {
      --obsidian: #0C1015;
      --panel: #141A22;
      --slate: #1B222C;
      --ivory: #F4F2ED;
      --ink2: #D9DDE3;
      --titanium: #A0A8B5;
      --faint: #8A93A1;
      --gold: #C5AD82;
      --gold-hover: #D6C29E;
      --line: rgba(244, 242, 237, 0.10);
      --line2: rgba(244, 242, 237, 0.20);
      --display: "Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif;
      --sans: "Geist", "Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --mono: "Geist Mono", "JetBrains Mono", ui-monospace, Menlo, monospace;
      all: initial;
      font-family: var(--sans);
      color: var(--ivory);
    }

    * { box-sizing: border-box; }

    .launcher {
      position: fixed;
      right: 24px;
      bottom: 24px;
      z-index: 2147483000;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 12px 18px;
      border-radius: 999px;
      background: rgba(12, 16, 21, 0.88);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid rgba(197, 173, 130, 0.52);
      color: var(--ivory);
      font-family: var(--sans);
      font-size: 14px;
      font-weight: 500;
      letter-spacing: 0.01em;
      cursor: pointer;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(197, 173, 130, 0.12) inset;
      transition: transform 0.2s cubic-bezier(.2,.8,.2,1), border-color 0.2s ease, background 0.2s ease;
    }

    .launcher:hover {
      transform: translateY(-2px);
      border-color: var(--gold-hover);
      background: rgba(20, 26, 34, 0.96);
    }

    .launcher-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--gold);
      box-shadow: 0 0 10px rgba(197, 173, 130, 0.75);
      flex-shrink: 0;
    }

    .drawer {
      position: fixed;
      right: 24px;
      bottom: 84px;
      z-index: 2147483001;
      width: 392px;
      max-width: calc(100vw - 32px);
      height: 560px;
      max-height: calc(100vh - 116px);
      display: flex;
      flex-direction: column;
      background: var(--panel);
      border: 1px solid var(--line2);
      border-radius: 18px;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.62), 0 0 0 1px rgba(197, 173, 130, 0.14);
      overflow: hidden;
      opacity: 0;
      transform: translateY(14px) scale(0.98);
      pointer-events: none;
      transition: opacity 0.22s ease, transform 0.22s cubic-bezier(.2,.8,.2,1);
    }

    .drawer.open {
      opacity: 1;
      transform: translateY(0) scale(1);
      pointer-events: auto;
    }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 15px 16px;
      background: var(--obsidian);
      border-bottom: 1px solid var(--line);
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 11px;
      min-width: 0;
    }

    .avatar {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: linear-gradient(145deg, #1B222C 0%, #0C1015 100%);
      border: 1px solid rgba(197, 173, 130, 0.45);
      color: var(--gold);
      font-family: var(--display);
      font-size: 13px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      letter-spacing: 0.04em;
      flex-shrink: 0;
    }

    .title {
      font-family: var(--display);
      font-size: 15px;
      font-weight: 600;
      color: var(--ivory);
      line-height: 1.2;
    }

    .subtitle {
      font-family: var(--mono);
      font-size: 11px;
      color: var(--titanium);
      margin-top: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .close-btn {
      width: 30px;
      height: 30px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--titanium);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      line-height: 1;
      transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
    }

    .close-btn:hover {
      background: var(--slate);
      color: var(--ivory);
      border-color: var(--line);
    }

    .messages {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      scrollbar-width: thin;
      scrollbar-color: rgba(197, 173, 130, 0.25) transparent;
    }

    .msg {
      max-width: 88%;
      padding: 11px 14px;
      border-radius: 14px;
      font-size: 13.5px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-wrap: break-word;
    }

    .msg.assistant {
      align-self: flex-start;
      background: var(--slate);
      border: 1px solid var(--line);
      color: var(--ink2);
      border-bottom-left-radius: 5px;
    }

    .msg.user {
      align-self: flex-end;
      background: var(--gold);
      color: var(--obsidian);
      font-weight: 500;
      border-bottom-right-radius: 5px;
    }

    .msg a {
      color: var(--gold-hover);
      text-decoration: underline;
      text-underline-offset: 2px;
    }

    .msg.user a {
      color: var(--obsidian);
    }

    .chips {
      display: flex;
      flex-direction: column;
      gap: 7px;
      margin-top: 4px;
    }

    .chip {
      text-align: left;
      padding: 9px 12px;
      border-radius: 11px;
      background: rgba(12, 16, 21, 0.65);
      border: 1px solid rgba(197, 173, 130, 0.28);
      color: var(--ivory);
      font-family: var(--sans);
      font-size: 12.5px;
      line-height: 1.35;
      cursor: pointer;
      transition: border-color 0.15s ease, background 0.15s ease, transform 0.15s ease;
    }

    .chip:hover {
      border-color: var(--gold);
      background: rgba(197, 173, 130, 0.10);
      transform: translateX(2px);
    }

    .composer {
      padding: 12px 14px 10px;
      background: var(--obsidian);
      border-top: 1px solid var(--line);
    }

    .input-row {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    .input {
      flex: 1;
      background: var(--slate);
      border: 1px solid var(--line2);
      border-radius: 11px;
      padding: 10px 12px;
      color: var(--ivory);
      font-family: var(--sans);
      font-size: 13.5px;
      outline: none;
      transition: border-color 0.15s ease;
    }

    .input::placeholder {
      color: var(--faint);
    }

    .input:focus {
      border-color: var(--gold);
    }

    .send-btn {
      padding: 10px 14px;
      border-radius: 11px;
      border: none;
      background: var(--gold);
      color: var(--obsidian);
      font-family: var(--sans);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease, opacity 0.15s ease;
      flex-shrink: 0;
    }

    .send-btn:hover:not(:disabled) {
      background: var(--gold-hover);
    }

    .send-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 8px;
      font-family: var(--mono);
      font-size: 10.5px;
      color: var(--faint);
    }

    .footer a {
      color: var(--gold);
      text-decoration: none;
    }

    .footer a:hover {
      text-decoration: underline;
    }

    .typing {
      display: inline-flex;
      gap: 4px;
      align-items: center;
      padding: 4px 2px;
    }

    .typing span {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--gold);
      opacity: 0.45;
      animation: rkPulse 1.1s infinite ease-in-out;
    }

    .typing span:nth-child(2) { animation-delay: 0.18s; }
    .typing span:nth-child(3) { animation-delay: 0.36s; }

    @keyframes rkPulse {
      0%, 80%, 100% { opacity: 0.3; transform: scale(0.85); }
      40% { opacity: 1; transform: scale(1); }
    }

    @media (max-width: 520px) {
      .launcher {
        right: 16px;
        bottom: 16px;
        padding: 11px 16px;
        font-size: 13.5px;
      }
      .drawer {
        right: 0;
        left: 0;
        bottom: 0;
        width: 100%;
        max-width: 100%;
        height: 82vh;
        max-height: 82vh;
        border-radius: 18px 18px 0 0;
      }
    }
  `;

  const container = document.createElement("div");
  container.innerHTML = `
    <button class="launcher" type="button" aria-label="Open Ask Romeen's AI chat" aria-expanded="false">
      <span class="launcher-dot" aria-hidden="true"></span>
      <span>Ask Romeen's AI</span>
    </button>
    <section class="drawer" role="dialog" aria-label="Ask Romeen's AI" aria-hidden="true">
      <header class="header">
        <div class="header-left">
          <div class="avatar" aria-hidden="true">RK</div>
          <div style="min-width:0">
            <div class="title">Ask Romeen's AI</div>
            <div class="subtitle">Public profile assistant · Grok</div>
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
        <div class="footer">
          <span>Powered by Grok · Grounded in public profile</span>
          <a href="https://www.linkedin.com/in/romeen-khakzad-73614349" target="_blank" rel="noopener noreferrer">LinkedIn</a>
        </div>
      </form>
    </section>
  `;

  shadow.appendChild(style);
  shadow.appendChild(container);

  const launcher = shadow.querySelector(".launcher");
  const drawer = shadow.querySelector(".drawer");
  const closeBtn = shadow.querySelector(".close-btn");
  const messagesEl = shadow.querySelector(".messages");
  const form = shadow.querySelector(".composer");
  const input = shadow.querySelector(".input");
  const sendBtn = shadow.querySelector(".send-btn");

  const history = [];
  let busy = false;
  let chipsEl = null;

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

  function addMessage(role, text) {
    const bubble = document.createElement("div");
    bubble.className = "msg " + role;
    appendSafeText(bubble, text);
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

  function setOpen(next) {
    drawer.classList.toggle("open", next);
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

  closeBtn.addEventListener("click", () => setOpen(false));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drawer.classList.contains("open")) {
      setOpen(false);
    }
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    sendQuestion(input.value);
  });

  renderWelcome();

  window.AskRomeenAI = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    ask: (q) => {
      setOpen(true);
      return sendQuestion(q);
    },
  };
})();
