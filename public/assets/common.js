/* QuickQuiz shared helpers (used by the landing page, student panel and teacher panel) */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const apiBase = "";
const sourceUrl = (apiBase || "") + "/main.cpp";

/* ---- Talking to the C++ server (same routes as before) ---- */
async function api(path, opts = {}) {
    let r;
    try {
        r = await fetch(apiBase + path, opts);
    } catch (error) {
        throw Error(`Could not connect to the QuickQuiz server: ${error.message}`);
    }
    const text = await r.text();
    let d;
    try {
        d = text ? JSON.parse(text) : {};
    } catch (error) {
        if (!r.ok) throw Error(`Request failed with HTTP ${r.status}: ${text || r.statusText}`);
        throw Error(`The C++ server returned invalid JSON: ${error.message}`);
    }
    if (!r.ok) throw Error(d.message || `Request failed with HTTP ${r.status}: ${r.statusText}`);
    return d;
}
const post = (path, obj) =>
    api(path, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(obj),
    });
async function ping(el) {
    if (!el) return;
    try {
        await api("/api/health");
        el.textContent = "C++ server connected";
        el.classList.remove("off");
        el.classList.add("ok");
    } catch {
        el.textContent = "C++ server offline";
        el.classList.add("off");

    }
}

/* ---- Small utilities ---- */
const esc = (s) =>
    String(s ?? "").replace(
        /[&<>"']/g,
        (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
    );
const initial = (n) => (String(n || "?").trim()[0] || "?").toUpperCase();
const fmtTime = (s) => `${Math.floor(Math.max(s, 0) / 60)}:${String(Math.max(s, 0) % 60).padStart(2, "0")}`;
const AVC = ["#e8590c", "#0f9a6e", "#0369a1", "#7e22ce", "#b45309", "#4f3fe0"];
const avColor = (n) => AVC[[...String(n)].reduce((a, c) => a + c.charCodeAt(0), 0) % AVC.length];
const typeName = (t) =>
    t === "mcq"
        ? "Multiple choice"
        : t === "fill"
          ? "Fill in the blanks"
          : t === "short"
            ? "Short question"
            : "Broad question";
const STARTER = [
    "Which language is used for this application's backend?",
    "Which HTML element is commonly used for the main heading?",
    "Which CSS property changes text colour?",
    "What does HTTP stand for?",
];
const Store = {
    get(k, d) {
        try {
            const v = localStorage.getItem(k);
            return v ? JSON.parse(v) : d;
        } catch {
            return d;
        }
    },
    set(k, v) {
        try {
            localStorage.setItem(k, JSON.stringify(v));
            return true;
        } catch {
            return false;
        }
    },
};
const Sess = {
    get(k, d) {
        try {
            const v = sessionStorage.getItem(k);
            return v ? JSON.parse(v) : d;
        } catch {
            return d;
        }
    },
    set(k, v) {
        try {
            sessionStorage.setItem(k, JSON.stringify(v));
        } catch {}
    },
    del(k) {
        try {
            sessionStorage.removeItem(k);
        } catch {}
    },
};
async function sha(s) {
    try {
        const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
        return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
    } catch {
        let h = 5381;
        for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0;
        return "x" + h;
    }
}
function passwordError(password) {
    if (password.length < 8) return "Password must be at least 8 characters.";
    if (!/[a-z]/.test(password)) return "Password must include a lowercase letter.";
    if (!/[A-Z]/.test(password)) return "Password must include an uppercase letter.";
    if (!/\d/.test(password)) return "Password must include a number.";
    if (!/[^A-Za-z0-9]/.test(password)) return "Password must include a symbol.";
    return "";
}
function toast(msg) {
    $$(".toast").forEach((x) => x.remove());
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    t.setAttribute("role", "status");
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2400);
}
async function copyText(text, btn) {
    const old = btn.textContent;
    try {
        await navigator.clipboard.writeText(text);
        btn.textContent = "Copied";
    } catch {
        btn.textContent = "Press Ctrl+C to copy";
    }
    setTimeout(() => (btn.textContent = old), 1800);
}

/* ---- Icons (same style as the design) ---- */
const ICONS = {
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
    trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0z"/><path d="M8 6H4v2a3 3 0 0 0 4 3M16 6h4v2a3 3 0 0 1-4 3M12 14v4M8 20h8"/>',
    list: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l3 3"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5M16 5a3.5 3.5 0 0 1 0 7M18 14.5c2 .7 3.5 2.4 3.5 5.5"/>',
    chart: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>',
    home: '<path d="M3 11 12 3l9 8M5 10v10h14V10"/>',
    flag: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"/>',
    building: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-4h4v4"/>',
    book: '<path d="M4 4h12a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M8 8h7M8 12h5"/>',
    flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    back: '<path d="M15 5 8 12l7 7"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    out: '<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>',
};
const ic = (n, s = 22, c = "currentColor", w = 1.8) =>
    `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
const ico = (n, cls, s = 48, is) =>
    `<div class="ico ${cls}" style="width:${s}px;height:${s}px">${ic(n, is || Math.round(s / 2))}</div>`;

/* ---- Tiny hash router: #/path?key=value ---- */
function parseHash() {
    const h = location.hash.replace(/^#/, "") || "/";
    const [path, qs = ""] = h.split("?");
    return { path, q: Object.fromEntries(new URLSearchParams(qs)) };
}
const go = (p) => {
    location.hash = p;
};
function startRouter(run) {
    addEventListener("hashchange", () => {
        run(parseHash());
        window.scrollTo(0, 0);
    });
    run(parseHash());
}
