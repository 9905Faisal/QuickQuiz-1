/* QuickQuiz — Student portal
   Quiz and exam data come from the C++ server. Student accounts, points and history
   are kept in this browser (the C++ server has no user accounts). */
const KEY = "qq_students",
    SES = "qq_student_session",
    PTS = 10;
let me = null,
    QZ = null,
    EX = null;
const app = $("#app");
const profiles = () => Store.get(KEY, {});
const saveMe = () => {
    const p = profiles();
    p[me.email] = me;
    Store.set(KEY, p);
};
const session = () => {
    const em = Store.get(SES, null);
    me = em ? profiles()[em] || null : null;
    return me;
};
const page = (h) => {
    document.body.classList.remove("auth");
    app.innerHTML = `<div class="s-main">${h}</div>`;
};
const dateOf = (t) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const ranking = () => Object.values(profiles()).sort((a, b) => b.points - a.points);

/* ---------- Menu / chrome ---------- */
const NAV = [
    ["home", "Home", "/home"],
    ["pencil", "Quizzes", "/quiz"],
    ["cap", "Exams", "/exams"],
    ["trophy", "Leaderboard", "/ranks"],
    ["chart", "Results", "/result"],
];
const TABS = [
    ["home", "Home", "/home"],
    ["pencil", "Quizzes", "/quiz"],
    ["cap", "Exams", "/exams"],
    ["trophy", "Ranks", "/ranks"],
    ["user", "Profile", "/profile"],
];
const ACTIVE = { "/take": "/exams" };
function pts() {
    const e = $("#ptsBadge");
    if (e && me) e.textContent = "★ " + me.points + " pts";
}
function chrome(path) {
    const a = ACTIVE[path] || path;
    $("#sMenu").innerHTML = NAV.map(([i, t, p]) => `<a href="#${p}" class="${a === p ? "on" : ""}">${t}</a>`).join("");
    $("#tabbar").innerHTML = TABS.map(
        ([i, t, p]) => `<a href="#${p}" class="${a === p ? "on" : ""}">${ic(i, 24)}${t}</a>`
    ).join("");
    $("#avatar").textContent = initial(me.name);
    pts();
}

/* ---------- Login / register ---------- */
function authPage(mode) {
    document.body.classList.add("auth");
    const login = mode === "login";
    const field = (ico, label, name, ph, type = "text") =>
        `<label class="field">${label}<span class="in">${ic(ico, 20)}<input name="${name}" type="${type}" placeholder="${ph}" required autocomplete="${type === "password" ? (login ? "current-password" : "new-password") : name}"></span></label>`;
    const form = login
        ? `
    <h1>Welcome back</h1><p class="sub">Log in to continue your learning.</p>
    <div class="tabs2" style="margin-bottom:20px"><span class="on">Student</span><a href="../teacher/index.html#/login">Teacher</a></div>
    <form class="form" id="authForm">${field("mail", "Email", "email", "you@school.com", "email")}${field("lock", "Password", "password", "Enter your password", "password")}
    <p class="msg err" id="msg" role="alert"></p><button class="btn primary block">Log in</button>
    <p class="auth-foot">New here? <a class="linkbtn" href="#/register">Create an account</a></p></form>`
        : `
    <h1>Create student account</h1><p class="sub">Start collecting points in a minute.</p>
    <form class="form" id="authForm">${field("user", "Full name", "name", "Your name")}${field("mail", "Email", "email", "you@school.com", "email")}
    <div class="cols">${field("lock", "Password", "password", "Create password", "password")}${field("lock", "Confirm password", "password2", "Repeat password", "password")}</div>
    <p class="password-hint">Use 8+ characters with uppercase, lowercase, a number, and a symbol.</p>
    <p class="msg err" id="msg" role="alert"></p><button class="btn primary block">Create account</button>
    <p class="auth-foot">Already registered? <a class="linkbtn" href="#/login">Log in</a></p>
    <p class="auth-foot" style="font-size:13px">Your account and points are saved in this browser on this device.</p></form>`;
    app.innerHTML = `<div class="auth"><aside class="auth-brand"><a class="logo inv" href="../index.html"><b>Q</b> QuickQuiz</a>
    <div class="ftiles"><span class="ftile b">${ic("book", 30, "#fff")}</span><span class="ftile a">${ic("trophy", 28, "#fff")}</span><span class="ftile">${ic("check", 30, "#fff")}</span></div>
    <div class="auth-copy"><h2>Practice.<br>Participate.<br>Progress.</h2><p>Join quizzes, take teacher exams and track your results in one place.</p></div></aside>
    <section class="auth-form"><div class="auth-box">${form}</div></section></div>`;
    $("#authForm").onsubmit = async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target)),
            m = $("#msg");
        const email = f.email.trim().toLowerCase(),
            all = profiles();
        if (login) {
            const p = all[email];
            if (!p) {
                m.textContent = "No student account with this email on this device. Create an account first.";
                return;
            }
            if (p.hash !== (await sha(f.password))) {
                m.textContent = "Wrong password. Please try again.";
                return;
            }
        } else {
            const weakPassword = passwordError(f.password);
            if (weakPassword) {
                m.textContent = weakPassword;
                return;
            }
            if (f.password !== f.password2) {
                m.textContent = "The two passwords do not match.";
                return;
            }
            if (all[email]) {
                m.textContent = "This email already has an account. Log in instead.";
                return;
            }
            all[email] = {
                name: f.name.trim(),
                email,
                hash: await sha(f.password),
                points: 0,
                quizzes: 0,
                exams: 0,
                streak: 0,
                bestRank: null,
                history: [],
                last: null,
                created: Date.now(),
            };
            if (!Store.set(KEY, all)) {
                m.textContent = "This browser blocked saving. Allow site data and try again.";
                return;
            }
        }
        Store.set(SES, email);
        go("/home");
    };
}

/* ---------- Home ---------- */
const stat = (i, c, v, l) => `<div class="card stat">${ico(i, c)}<div><b>${v}</b><span>${l}</span></div></div>`;
const rankList = (n = 5) => {
    const r = ranking().slice(0, n);
    return r.length
        ? r
              .map(
                  (p, i) =>
                      `<div class="rank-row ${p.email === me.email ? "me" : ""}"><span class="n">${i + 1}</span><span class="av" style="background:${avColor(p.name)}">${esc(initial(p.name))}</span><span class="nm">${esc(p.email === me.email ? "You" : p.name)}</span><span class="pt">${p.points}</span></div>`
              )
              .join("")
        : '<div class="empty">No players yet.</div>';
};
function viewHome() {
    const hist = [...me.history].reverse().slice(0, 3);
    const types = [
        ["mcq", "Multiple choice", "pencil", "violet"],
        ["fill", "Fill in the blanks", "list", "sky"],
        ["short", "Short questions", "flame", "amber"],
        ["broad", "Broad questions", "book", "peach"],
    ];
    page(`<div class="page-head"><div><h1>Hi, ${esc(me.name.split(" ")[0])}</h1><p>Ready for your next quiz?</p></div><a class="btn primary" href="#/quiz">Play a quiz →</a></div>
  <div class="stats">${stat("star", "amber", me.points, "Total points")}${stat("pencil", "violet", me.quizzes, "Quizzes played")}${stat("cap", "mint", me.exams, "Exams taken")}${stat("trophy", "peach", me.bestRank ? "#" + me.bestRank : "—", "Best exam rank")}</div>
  <div class="g3">
    <div class="card join-card"><p class="kicker" style="color:#ffd0c4">Join an exam</p><h3 style="font-size:24px;margin:8px 0 14px">Have a room code?</h3>
      <form id="quickJoin" class="form"><label class="field"><span class="in" style="background:rgba(255,255,255,.16);border-color:transparent"><input id="qc" class="qc" maxlength="6" placeholder="Enter code, e.g. A4K9PX" aria-label="Room code"></span></label><button class="btn white block">Join exam →</button></form></div>
    <div class="card"><div class="card-head"><h3>Recent results</h3><a class="linkbtn" href="#/result">View all</a></div>
      ${hist.length ? hist.map((h) => `<div class="item">${ico(h.kind === "Exam" ? "cap" : "pencil", h.kind === "Exam" ? "mint" : "violet", 42)}<div class="grow"><b>${esc(h.title)}</b><small>${h.kind} · ${dateOf(h.date)}</small></div><span class="pill ${h.pct >= 60 ? "good" : "warn"}">${h.total ? h.score + "/" + h.total : "Sent"}</span></div>`).join("") : '<div class="empty"><b>No results yet</b>Play a quiz to see your scores here.</div>'}</div>
    <div class="card"><div class="card-head"><h3>Top players</h3></div>${rankList(5)}</div>
  </div>
  <h3 style="font-size:20px;margin:30px 0 14px">Practice by question type</h3>
  <div class="cats">${types.map(([k, l, i, c]) => `<a class="cat ${c}" href="#/quiz?type=${k}">${ic(i, 26)}${l}</a>`).join("")}</div>`);
    $("#quickJoin").onsubmit = (e) => {
        e.preventDefault();
        go("/exams?code=" + encodeURIComponent($("#qc").value.trim().toUpperCase()));
    };
}

/* ---------- General quiz (one question at a time) ---------- */
async function viewQuiz(q) {
    page('<p class="msg">Loading questions…</p>');
    let all;
    try {
        all = (await api("/api/questions")).questions;
    } catch (e) {
        page(
            `<div class="card empty"><b>Can't reach the C++ server</b>${esc(e.message)} Make sure the server window is running.</div>`
        );
        return;
    }
    const type = q.type || "all";
    QZ = {
        list: all.filter((x) => type === "all" || x.type === type),
        type,
        i: 0,
        score: 0,
        done: false,
        counted: false,
        answered: false,
    };
    drawQuiz();
}
function streakCard() {
    return `<div class="card grad streak">${ic("flame", 36, "#ffd0c4")}<div><b>${me.streak} in a row!</b><span>Keep your streak going</span></div></div>`;
}
function drawQuiz() {
    const Z = QZ,
        total = Z.list.length;
    const chips = [
        ["all", "All"],
        ["mcq", "Multiple choice"],
        ["fill", "Fill in the blanks"],
        ["short", "Short"],
        ["broad", "Broad"],
    ]
        .map(
            ([k, l]) =>
                `<a class="chip ${Z.type === k ? "on" : ""}" href="#/quiz${k === "all" ? "" : "?type=" + k}">${l}</a>`
        )
        .join("");
    let main;
    if (!total)
        main =
            '<div class="card empty"><b>No questions here yet</b>Ask your teacher to add some, or pick another type.</div>';
    else if (Z.i >= total) {
        const gradable = Z.list.filter((x) => x.type === "mcq" || x.type === "fill").length,
            pct = gradable ? Math.round((Z.score / gradable) * 100) : 0;
        if (!Z.counted) {
            Z.counted = true;
            me.quizzes++;
            me.history.push({
                kind: "Quiz",
                title: "General quiz",
                score: Z.score,
                total: gradable,
                pct,
                date: Date.now(),
            });
            saveMe();
        }
        main = `<div class="card qcard" style="text-align:center"><p class="kicker">Quiz finished</p><h2 class="qtext" style="margin:6px 0">Well done!</h2>
      ${gradable ? `<div class="ring" style="--pct:${pct}"><div><b>${pct}%</b><span>${Z.score} / ${gradable}</span></div></div><p class="muted">You earned <b>${Z.score * PTS} points</b> in this quiz.</p>` : '<p class="muted">Your answers were sent for teacher review.</p>'}
      <div class="qfoot" style="justify-content:center"><a class="btn line" href="#/home">Home</a><button class="btn primary" id="again">Play again</button></div></div>`;
    } else {
        const x = Z.list[Z.i];
        let body;
        if (x.type === "mcq")
            body = `<div class="opts">${x.options.map((o, i) => `<button class="opt" data-i="${i}"><span class="l">${String.fromCharCode(65 + i)}</span><span>${esc(o)}</span></button>`).join("")}</div>`;
        else
            body = `<div class="form">${x.type === "broad" ? '<textarea class="textin" id="ta" placeholder="Write your answer here"></textarea>' : `<input class="textin" id="ta" placeholder="${x.type === "fill" ? "Enter the missing word/words" : "Write a short answer"}">`}<div><button class="btn primary" id="send">Submit answer</button></div></div>`;
        main = `<div class="card qcard"><div class="qmeta"><span>Question ${Z.i + 1} of ${total} · ${typeName(x.type)}</span></div><div class="bar"><i style="width:${(Z.i / total) * 100}%"></i></div>
      <h2 class="qtext">${esc(x.question)}</h2>${body}<p class="feedback" id="fb" role="status"></p>
      <div class="qfoot"><button class="btn line" id="skip">Skip</button><button class="btn primary hidden" id="next">${Z.i + 1 === total ? "See results" : "Next question →"}</button></div></div>`;
    }
    page(`<div class="page-head"><div><h1>Quiz</h1><p>Answer one question at a time.</p></div><div class="chips">${chips}</div></div>
    <div class="qwrap"><div>${main}</div><div class="stack"><div class="card"><div class="card-head"><h3>Leaderboard</h3><span class="pill vio">This device</span></div>${rankList(5)}</div>${streakCard()}</div></div>`);
    if (Z.i < total && total) {
        const x = Z.list[Z.i],
            fb = $("#fb");
        const finish = (res, right) => {
            Z.answered = true;
            $("#skip").classList.add("hidden");
            $("#next").classList.remove("hidden");
            fb.textContent = res.message;
            fb.className = "feedback " + (x.type === "short" || x.type === "broad" ? "" : right ? "good" : "bad");
            if (x.type === "mcq" || x.type === "fill") {
                if (right) {
                    Z.score++;
                    me.points += PTS;
                    me.streak++;
                } else me.streak = 0;
                saveMe();
                pts();
            }
        };
        if (x.type === "mcq")
            $$(".opt").forEach(
                (b) =>
                    (b.onclick = async () => {
                        try {
                            const r = await post("/api/submit", { id: x.id, choice: b.dataset.i });
                            $$(".opt").forEach((o) => (o.disabled = true));
                            if (r.correct) b.classList.add("good");
                            else {
                                b.classList.add("bad");
                                $$(".opt")[r.correctAnswer]?.classList.add("good");
                            }
                            finish(r, r.correct);
                        } catch (e) {
                            fb.textContent = e.message;
                            fb.className = "feedback bad";
                        }
                    })
            );
        else
            $("#send").onclick = async () => {
                const v = $("#ta").value.trim();
                if (!v) {
                    fb.textContent = "Please enter an answer.";
                    return;
                }
                try {
                    const r = await post("/api/submit", { id: x.id, answer: v });
                    $("#ta").disabled = true;
                    $("#send").disabled = true;
                    finish(r, r.correct);
                } catch (e) {
                    fb.textContent = e.message;
                    fb.className = "feedback bad";
                }
            };
        const nextQ = () => {
            Z.i++;
            drawQuiz();
            window.scrollTo(0, 0);
        };
        $("#next").onclick = nextQ;
        $("#skip").onclick = nextQ;
    }
    if ($("#again"))
        $("#again").onclick = () => {
            Z.i = 0;
            Z.score = 0;
            Z.counted = false;
            drawQuiz();
        };
}

/* ---------- Join an exam ---------- */
function codeBoxes() {
    const wrap = $("#codes"),
        boxes = $$("input", wrap);
    boxes.forEach((b, i) => {
        b.oninput = () => {
            b.value = b.value
                .replace(/[^A-Za-z0-9]/g, "")
                .toUpperCase()
                .slice(-1);
            if (b.value && boxes[i + 1]) boxes[i + 1].focus();
        };
        b.onkeydown = (e) => {
            if (e.key === "Backspace" && !b.value && boxes[i - 1]) boxes[i - 1].focus();
        };
        b.onpaste = (e) => {
            e.preventDefault();
            const t = (e.clipboardData.getData("text") || "")
                .replace(/[^A-Za-z0-9]/g, "")
                .toUpperCase()
                .slice(0, 6);
            [...t].forEach((c, k) => {
                if (boxes[k]) boxes[k].value = c;
            });
            boxes[Math.min(t.length, 5)].focus();
        };
    });
    return {
        get: () => boxes.map((b) => b.value).join(""),
        set: (c) => [...c.slice(0, 6)].forEach((ch, k) => (boxes[k].value = ch)),
    };
}
function viewExams(q) {
    page(`<div class="card" style="max-width:640px;margin:10px auto 0;padding:40px;text-align:center"><div style="display:flex;justify-content:center;margin-bottom:14px">${ico("key", "violet", 68, 34)}</div>
    <h1 style="font-size:32px;font-weight:800">Join an exam</h1><p class="muted" style="margin:8px 0 22px">Enter the room code your teacher shared.</p>
    <div class="codes" id="codes" role="group" aria-label="Room code">${[0, 1, 2, 3, 4, 5].map((i) => `<input maxlength="1" placeholder="·" aria-label="Code character ${i + 1}" autocomplete="off">`).join("")}</div>
    <p class="msg err" id="jm" style="margin:14px 0" role="alert"></p>
    <button class="btn primary" id="find" style="min-width:260px">Find exam →</button>
    <div id="found" style="margin-top:18px"></div>
    <ul class="muted" style="list-style:none;padding:0;margin:26px 0 0;display:grid;gap:8px;font-size:14px;text-align:left"><li>${ic("clock", 16, "#4f3fe0")} Your timer starts as soon as the exam opens.</li><li>${ic("check", 16, "#4f3fe0")} Your exam is sent automatically when time runs out.</li></ul></div>`);
    const cb = codeBoxes();
    const find = async () => {
        const code = cb.get();
        $("#jm").textContent = "";
        $("#found").innerHTML = "";
        if (code.length < 6) {
            $("#jm").textContent = "Enter all 6 characters of the room code.";
            return;
        }
        $("#find").disabled = true;
        try {
            const d = await api("/api/rooms/" + encodeURIComponent(code));
            $("#found").innerHTML =
                `<div class="found">${ic("check", 28, "#0f7a58")}<div style="flex:1"><b>${esc(d.title)}</b><div style="font-size:14px">${d.questions.length} questions · ${d.duration} min</div></div><button class="btn green small" id="start">Start exam</button></div>`;
            $("#start").onclick = () => startExam(d);
        } catch (e) {
            $("#jm").textContent = e.message;
        }
        $("#find").disabled = false;
    };
    $("#find").onclick = find;
    if (q.code) {
        cb.set(q.code.toUpperCase());
        if (q.code.length >= 6) find();
    }
}

/* ---------- Taking the exam ---------- */
function startExam(d) {
    if (!d.questions.length) {
        $("#jm").textContent = "This exam has no questions yet.";
        return;
    }
    clearInterval(EX && EX.t);
    EX = { data: d, i: 0, ans: {}, flags: new Set(), remaining: d.duration * 60, start: Date.now(), sent: false };
    EX.t = setInterval(tick, 1000);
    go("/take");
}
function tick() {
    EX.remaining--;
    const t = $("#tt");
    if (t) {
        t.textContent = fmtTime(EX.remaining);
        $("#timer").classList.toggle("warn", EX.remaining <= 60);
    }
    if (EX.remaining <= 0) {
        clearInterval(EX.t);
        submitExam(true);
    }
}
const has = (id) => EX.ans[id] !== undefined && String(EX.ans[id]).trim() !== "";
function viewTake() {
    if (!EX) {
        go("/exams");
        return;
    }
    const d = EX.data,
        qs = d.questions,
        x = qs[EX.i],
        last = EX.i === qs.length - 1,
        flagged = EX.flags.has(x.id);
    let body;
    if (x.type === "mcq")
        body = `<div class="opts">${x.options.map((o, j) => `<button class="opt ${String(EX.ans[x.id]) === String(j) ? "sel" : ""}" data-j="${j}"><span class="l">${String.fromCharCode(65 + j)}</span><span>${esc(o)}</span></button>`).join("")}</div>`;
    else if (x.type === "broad")
        body = `<textarea class="textin" id="ta" placeholder="Write your answer here">${esc(EX.ans[x.id] || "")}</textarea>`;
    else
        body = `<input class="textin" id="ta" placeholder="${x.type === "fill" ? "Enter the missing word/words" : "Write a short answer"}" value="${esc(EX.ans[x.id] || "")}">`;
    const nav = qs
        .map(
            (q, k) =>
                `<button data-k="${k}" class="${k === EX.i ? "cur" : has(q.id) ? "done" : ""} ${EX.flags.has(q.id) ? "flag" : ""}" aria-label="Question ${k + 1}">${k + 1}</button>`
        )
        .join("");
    const answered = qs.filter((q) => has(q.id)).length;
    page(`<div class="exam-top"><div><h1>${esc(d.title)}</h1><p>Room ${esc(d.code)} · ${qs.length} questions</p></div>
    <div style="display:flex;gap:12px;align-items:center"><span class="timer ${EX.remaining <= 60 ? "warn" : ""}" id="timer">${ic("clock", 20)}<span id="tt">${fmtTime(EX.remaining)}</span></span><button class="btn green small" id="submit">Submit exam</button></div></div>
    <div class="qwrap"><div class="card qcard"><div class="qmeta"><span>Question ${EX.i + 1} of ${qs.length} · ${typeName(x.type)}</span><button class="flagbtn" id="flag">${ic("flag", 18)} ${flagged ? "Flagged for review" : "Flag for review"}</button></div>
      <div class="bar"><i style="width:${((EX.i + 1) / qs.length) * 100}%"></i></div><h2 class="qtext">${esc(x.question)}</h2>${body}
      <div class="qfoot"><button class="btn line" id="prev" ${EX.i === 0 ? "disabled" : ""}>← Previous</button><button class="btn primary" id="next">${last ? "Review &amp; submit" : "Save &amp; next →"}</button></div></div>
    <aside class="card exam-side"><h3>Question navigator</h3><div class="navg">${nav}</div>
      <div class="legend"><span><i style="background:#4f3fe0"></i>Answered</span><span><i style="background:#f5b73b"></i>Flagged</span><span><i style="background:#e4e0ff"></i>Not answered</span></div>
      <p class="muted" style="margin-top:16px;padding:14px;border-radius:12px;background:#f6f5ff;font-size:14px"><b style="color:#14122b">${answered} of ${qs.length}</b> answered.</p></aside></div>`);
    $$(".opt").forEach(
        (b) =>
            (b.onclick = () => {
                EX.ans[x.id] = b.dataset.j;
                viewTake();
            })
    );
    if ($("#ta"))
        $("#ta").oninput = (e) => {
            EX.ans[x.id] = e.target.value;
        };
    $("#flag").onclick = () => {
        flagged ? EX.flags.delete(x.id) : EX.flags.add(x.id);
        viewTake();
    };
    $("#prev").onclick = () => {
        EX.i--;
        viewTake();
    };
    $("#next").onclick = () => {
        if (last) submitExam(false);
        else {
            EX.i++;
            viewTake();
        }
    };
    $$(".navg button").forEach(
        (b) =>
            (b.onclick = () => {
                EX.i = +b.dataset.k;
                viewTake();
            })
    );
    $("#submit").onclick = () => submitExam(false);
}
async function submitExam(auto) {
    if (!EX || EX.sent) return;
    const qs = EX.data.questions,
        blank = qs.filter((q) => !has(q.id)).length;
    if (
        !auto &&
        !confirm(blank ? `Submit your exam now? ${blank} question(s) are not answered.` : "Submit your exam now?")
    )
        return;
    EX.sent = true;
    clearInterval(EX.t);
    const answers = qs
        .filter((q) => has(q.id))
        .map((q) => `${q.id}:${String(EX.ans[q.id]).trim().replace(/;/g, ",")}`)
        .join(";");
    try {
        const code = EX.data.code,
            r = await post(`/api/rooms/${code}/submit`, { name: me.name, answers });
        let rank = null,
            of = null;
        try {
            const all = (await api(`/api/rooms/${code}/results`)).results;
            of = all.length;
            rank = 1 + all.filter((s) => s.score > r.score).length;
        } catch {}
        const review = qs.map((q) => ({
            text: q.question,
            type: q.type,
            yours: !has(q.id) ? "" : q.type === "mcq" ? q.options[+EX.ans[q.id]] : String(EX.ans[q.id]).trim(),
        }));
        const total = Number(r.total),
            score = Number(r.score),
            pct = total ? Math.round((score / total) * 100) : 0;
        me.last = {
            title: EX.data.title,
            code,
            score,
            total,
            pct,
            rank,
            of,
            review,
            seconds: Math.round((Date.now() - EX.start) / 1000),
            date: Date.now(),
            auto,
        };
        me.points += PTS * score;
        me.exams++;
        if (rank && (!me.bestRank || rank < me.bestRank)) me.bestRank = rank;
        me.history.push({ kind: "Exam", title: EX.data.title, score, total, pct, date: Date.now() });
        saveMe();
        EX = null;
        go("/result");
    } catch (e) {
        EX.sent = false;
        EX.t = setInterval(tick, 1000);
        alert(e.message);
    }
}
addEventListener("beforeunload", (e) => {
    if (EX && !EX.sent) {
        e.preventDefault();
        e.returnValue = "";
    }
});

/* ---------- Result and review ---------- */
function downloadCertificate(L) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700" viewBox="0 0 1000 700"><rect width="1000" height="700" fill="#f6f5ff"/><rect x="30" y="30" width="940" height="640" rx="24" fill="#fff" stroke="#4f3fe0" stroke-width="6"/><g font-family="Arial,Helvetica,sans-serif" text-anchor="middle"><text x="500" y="130" font-size="26" fill="#4f3fe0" font-weight="700" letter-spacing="6">QUICKQUIZ</text><text x="500" y="220" font-size="52" fill="#14122b" font-weight="800">Certificate of Participation</text><text x="500" y="285" font-size="22" fill="#5b5878">This is to certify that</text><text x="500" y="365" font-size="56" fill="#4f3fe0" font-weight="800">${esc(me.name)}</text><text x="500" y="430" font-size="22" fill="#5b5878">completed the exam</text><text x="500" y="485" font-size="36" fill="#14122b" font-weight="700">${esc(L.title)}</text><text x="500" y="545" font-size="26" fill="#14122b">Score: ${L.score} / ${L.total} (${L.pct}%)</text><text x="500" y="610" font-size="18" fill="#5b5878">${new Date(L.date).toLocaleDateString()}</text></g></svg>`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    a.download = "QuickQuiz-certificate.svg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function viewResult() {
    const L = me.last,
        hist = [...me.history].reverse().slice(0, 8);
    const histCard = `<div class="card" style="margin-top:24px"><div class="card-head"><h3>Previous results</h3></div>${hist.length ? hist.map((h) => `<div class="item">${ico(h.kind === "Exam" ? "cap" : "pencil", h.kind === "Exam" ? "mint" : "violet", 42)}<div class="grow"><b>${esc(h.title)}</b><small>${h.kind} · ${dateOf(h.date)}</small></div><span class="pill ${h.pct >= 60 ? "good" : "warn"}">${h.total ? h.score + " / " + h.total + " · " + h.pct + "%" : "Sent"}</span></div>`).join("") : '<div class="empty"><b>No results yet</b>Finish a quiz or an exam to see it here.</div>'}</div>`;
    if (!L) {
        page(`<div class="page-head"><div><h1>Results</h1><p>Your quiz and exam scores.</p></div></div>${histCard}`);
        return;
    }
    const reviewN = L.review.filter((r) => r.type === "short" || r.type === "broad").length,
        missed = Math.max(L.total - L.score - reviewN, 0);
    page(`<div class="g2 rl"><div class="card" style="text-align:center"><h2 style="font-size:26px;font-weight:800">${L.auto ? "Time is up!" : "Well done!"}</h2><p class="muted">${esc(L.title)}</p>
    <div class="ring" style="--pct:${L.pct}"><div><b>${L.pct}%</b><span>${L.score} / ${L.total}</span></div></div>
    <div class="trio"><div><b style="color:#0f7a58">${L.score}</b><span>Correct</span></div><div><b style="color:#c2410c">${missed}</b><span>Missed</span></div><div><b style="color:#4f3fe0">${Math.max(1, Math.round(L.seconds / 60))}m</b><span>Time</span></div></div>
    ${L.rank ? `<p style="margin-bottom:18px"><span class="pill vio">Rank #${L.rank} of ${L.of}</span></p>` : ""}
    <button class="btn primary block" id="cert">${ic("download", 20)} Download certificate</button></div>
    <div class="card"><div class="card-head"><h3>Answer review</h3><span class="pill mute">${reviewN ? reviewN + " sent to teacher" : "Auto-graded"}</span></div>
    ${L.review.map((r, i) => `<div class="review"><div class="ico sm ${r.yours ? "violet" : "rose"}">${ic(r.yours ? "check" : "x", 20)}</div><div class="grow"><b>Q${i + 1}. ${esc(r.text)}</b><small>${r.yours ? "Your answer: " + esc(r.yours) : "Not answered"}</small></div>${r.type === "short" || r.type === "broad" ? '<span class="pill warn">For review</span>' : ""}</div>`).join("")}</div></div>${histCard}`);
    $("#cert").onclick = () => downloadCertificate(L);
}

/* ---------- Leaderboard ---------- */
async function viewRanks() {
    const code = me.last?.code || "";
    page(`<div class="page-head"><div><h1>Leaderboard</h1><p>See who is ahead.</p></div></div>
    <div class="g2 half"><div class="card"><div class="card-head"><h3>Players on this device</h3><span class="pill vio">By points</span></div>${rankList(10)}</div>
    <div class="card"><div class="card-head"><h3>Exam room standings</h3></div><form id="rf" class="form" style="flex-direction:row;gap:10px;margin-bottom:12px"><label class="field" style="flex:1"><span class="in"><input id="rc" maxlength="6" value="${esc(code)}" placeholder="Room code" aria-label="Room code" style="text-transform:uppercase"></span></label><button class="btn primary small">Show</button></form><div id="rs"></div></div></div>`);
    const load = async () => {
        const c = $("#rc").value.trim().toUpperCase();
        if (!c) {
            $("#rs").innerHTML = '<div class="empty">Enter a room code to see its standings.</div>';
            return;
        }
        try {
            const r = await api(`/api/rooms/${encodeURIComponent(c)}/results`);
            const list = [...r.results].sort((a, b) => b.score - a.score);
            $("#rs").innerHTML = list.length
                ? list
                      .map(
                          (s, i) =>
                              `<div class="rank-row ${s.name === me.name ? "me" : ""}"><span class="n">${i + 1}</span><span class="av" style="background:${avColor(s.name)}">${esc(initial(s.name))}</span><span class="nm">${esc(s.name)}</span><span class="pt">${s.score} / ${s.total}</span></div>`
                      )
                      .join("")
                : '<div class="empty">No one has submitted yet.</div>';
        } catch (e) {
            $("#rs").innerHTML = `<p class="msg err">${esc(e.message)}</p>`;
        }
    };
    $("#rf").onsubmit = (e) => {
        e.preventDefault();
        load();
    };
    load();
}

/* ---------- Profile ---------- */
function viewProfile() {
    page(`<div class="card" style="max-width:560px;margin:0 auto;text-align:center"><div class="avatar" style="width:84px;height:84px;font-size:34px;margin:0 auto 14px">${esc(initial(me.name))}</div>
    <h1 style="font-size:28px;font-weight:800">${esc(me.name)}</h1><p class="muted">${esc(me.email)}</p>
    <div class="trio"><div><b>${me.points}</b><span>Points</span></div><div><b>${me.quizzes}</b><span>Quizzes</span></div><div><b>${me.exams}</b><span>Exams</span></div></div>
    <div class="form"><a class="btn line block" href="../teacher/index.html#/login">Open teacher portal</a><button class="btn dark block" id="out">${ic("out", 20)} Log out</button></div></div>`);
    $("#out").onclick = () => {
        Store.set(SES, null);
        me = null;
        go("/login");
    };
}

/* ---------- Start ---------- */
const PUB = ["/login", "/register"];
const VIEWS = {
    "/login": () => authPage("login"),
    "/register": () => authPage("register"),
    "/home": viewHome,
    "/quiz": viewQuiz,
    "/exams": viewExams,
    "/take": viewTake,
    "/result": viewResult,
    "/ranks": viewRanks,
    "/profile": viewProfile,
};
ping($("#serverState"));
startRouter(({ path, q }) => {
    session();
    if (!VIEWS[path]) {
        go(me ? "/home" : "/login");
        return;
    }
    if (!me && !PUB.includes(path)) {
        go("/login");
        return;
    }
    if (me && PUB.includes(path)) {
        go("/home");
        return;
    }
    VIEWS[path](q);
    if (!PUB.includes(path)) chrome(path);
});
