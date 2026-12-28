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
      "Romeen built two public interactive workforce analytics dashboards:\n\n• Automotive Technician Workforce Analytics: https://romeenkhakzad.com/auto-tech-dashboard/\n• Registered Nurse Workforce Analytics: https://romeenkhakzad.com/rn-dashboard/\n\nBoth explore workforce availability, hiring demand, recruitment costs, and geographic or regional labor market trends.",
    "How do I get in touch?":
      "Romeen enjoys conversations about enterprise sales, artificial intelligence, healthcare technology, and the future of hiring. The best way to reach him is on LinkedIn: https://www.linkedin.com/in/romeen-khakzad-73614349",
  };

  const CSS_VERSION = "20261228a";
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
    <button class="launcher" type="button" aria-label="Open Ask Romeen's AI chat" aria-expanded="false">
      <span class="launcher-lottie" aria-hidden="true"><span class="launcher-lottie__fallback"></span></span>
      <span class="launcher-label launcher-label--full">Ask Romeen's AI</span>
      <span class="launcher-label launcher-label--short">Ask</span>
    </button>
    <section class="drawer" role="dialog" aria-label="Ask Romeen's AI" aria-hidden="true" hidden>
      <header class="header">
        <div class="header-left">
          <div class="avatar" aria-hidden="true">RK</div>
          <div class="header-text">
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

  shadow.appendChild(styleLink);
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
  let cssReady = false;
  let pendingOpen = false;
  let closeTimer = 0;
  const CLOSE_MS = 240;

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

  function revealHost() {
    if (cssReady) return;
    cssReady = true;
    host.hidden = false;
    if (pendingOpen) {
      pendingOpen = false;
      setOpen(true);
    }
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
    } else {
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

  if (styleLink.sheet) revealHost();
  setTimeout(revealHost, 1800);
})();
