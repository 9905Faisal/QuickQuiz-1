/* QuickQuiz - Teacher portal */
const TKEY = "qq_teachers",
    TSES = "qq_teacher_session";
let me = null,
    pass = "";
const app = $("#app");
const profiles = () => Store.get(TKEY, {});
const session = () => {
    const saved = Sess.get(TSES, null);
    me = saved ? profiles()[saved.email] || null : null;
    pass = me ? "1234" : "";
    return me;
};
const page = (h) => {
    document.body.classList.remove("auth");
    document.body.classList.remove("teacher-register");
    app.innerHTML = `<div class="t-main-inner">${h}</div>`;
};
const shell = (h) => page(h);
const head = (title, description, actions = "") =>
    `<div class="head"><div><h1>${title}</h1><p>${description}</p></div>${actions}</div>`;
const pct = (s) => (s.total ? Math.round((s.score / s.total) * 100) : 0);
const roomsKey = () => `qq_teacher_rooms_${me ? me.email : "guest"}`;
const getRooms = () => Store.get(roomsKey(), []);
const shareLink = (code) =>
    `${location.origin}${location.pathname.replace(/\/teacher\/.*$/, "/student/index.html")}#/take?code=${encodeURIComponent(code)}`;

/* ---------- Menu ---------- */
const NAV = [
    ["home", "Dashboard", "/home"],
    ["list", "Question bank", "/bank"],
    ["cap", "Exams", "/exams"],
    ["users", "Students", "/students"],
    ["chart", "Results", "/results"],
];
const TABS = [
    ["home", "Home", "/home"],
    ["list", "Questions", "/bank"],
    ["cap", "Exams", "/exams"],
    ["chart", "Results", "/results"],
    ["user", "Profile", "/profile"],
];
const ACTIVE = { "/create": "/exams" };
function chrome(path) {
    const a = ACTIVE[path] || path;
    $("#tNav").innerHTML = NAV.map(
        ([i, t, p]) => `<a href="#${p}" class="${a === p ? "on" : ""}">${ic(i, 20)}${t}</a>`
    ).join("");
    $("#tabbar").innerHTML = TABS.map(
        ([i, t, p]) => `<a href="#${p}" class="${a === p ? "on" : ""}">${ic(i, 24)}${t}</a>`
    ).join("");
    $("#tAv").textContent = initial(me.name);
    $("#tName").textContent = me.name;
}

/* ---------- Login / register ---------- */
function authPage(mode) {
    document.body.classList.add("auth");
    document.body.classList.toggle("teacher-register", mode === "register");
    const login = mode === "login";
    const f = (ico, label, name, ph, type = "text") =>
        `<label class="field">${label}<span class="in">${ic(ico, 20)}<input name="${name}" type="${type}" placeholder="${ph}" required autocomplete="${type === "password" ? (login ? "current-password" : "new-password") : name}"></span></label>`;
    const form = login
        ? `
    <h1>Welcome back</h1><p class="sub">Log in to manage your questions and exams.</p>
    <div class="tabs2" style="margin-bottom:20px"><a href="../student/index.html#/login">Student</a><span class="on">Teacher</span></div>
    <form class="form" id="authForm">${f("mail", "Email", "email", "you@school.com", "email")}${f("lock", "Teacher password", "password", "Enter your password", "password")}
    <p class="msg err" id="msg" role="alert"></p><button class="btn primary block">Log in</button>
    <p class="auth-foot">New here? <a class="linkbtn" href="#/register">Create teacher account</a></p></form>`
        : `
    <h1>Create teacher account</h1><p class="sub">Set up your classroom in a minute.</p>
    <form class="form" id="authForm"><div class="cols">${f("user", "Full name", "name", "Your name")}${f("mail", "Email", "email", "you@school.com", "email")}</div>
    <div class="cols">${f("building", "School / Institute", "school", "Institution name")}${f("book", "Subject", "subject", "e.g. Physics")}</div>
    <div class="cols">${f("lock", "Teacher password", "password", "Create strong password", "password")}${f("lock", "Confirm password", "password2", "Repeat password", "password")}</div>
    <p class="password-hint">Use 8+ characters with uppercase, lowercase, a number, and a symbol.</p>
    <p class="msg err" id="msg" role="alert"></p><button class="btn primary block">Create account</button>
    <p class="auth-foot">Already registered? <a class="linkbtn" href="#/login">Log in</a></p></form>`;
    app.innerHTML = `<div class="auth"><aside class="auth-brand"><a class="logo inv" href="../index.html"><b>Q</b> QuickQuiz</a>
    <div class="ftiles"><span class="ftile b">${ic("book", 30, "#fff")}</span><span class="ftile a">${ic("cap", 28, "#fff")}</span><span class="ftile">${ic("check", 30, "#fff")}</span></div>
    <div class="auth-copy"><h2>Teach smarter.<br>Test faster.</h2><ul><li>${ic("check", 22, "#ffd0c4")}Create unlimited questions</li><li>${ic("check", 22, "#ffd0c4")}Share exams with a code</li><li>${ic("check", 22, "#ffd0c4")}See every student's result</li></ul></div></aside>
    <section class="auth-form"><div class="auth-box${login ? "" : " register-box"}">${form}</div></section></div>`;
    $("#authForm").onsubmit = async (e) => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(e.target)),
            m = $("#msg"),
            b = e.target.querySelector("button");
        const email = d.email.trim().toLowerCase();
        m.textContent = "";
        if (!login && d.password !== d.password2) {
            m.textContent = "The two passwords do not match.";
            return;
        }
        if (!login) {
            const weakPassword = passwordError(d.password);
            if (weakPassword) {
                m.textContent = weakPassword;
                return;
            }
        }
        b.disabled = true;
        try {
            const all = profiles();
            if (login) {
                const profile = all[email];
                if (!profile || !profile.hash) {
                    m.textContent = "No teacher account with this email on this device. Create an account first.";
                    b.disabled = false;
                    return;
                }
                if (profile.hash !== (await sha(d.password))) {
                    m.textContent = "Wrong password. Please try again.";
                    b.disabled = false;
                    return;
                }
                pass = "1234";
            } else {
                if (all[email]) {
                    m.textContent = "This email already has an account. Log in instead.";
                    b.disabled = false;
                    return;
                }
                all[email] = {
                    name: d.name.trim(),
                    email,
                    school: d.school.trim(),
                    subject: d.subject.trim(),
                    hash: await sha(d.password),
                };
                pass = "1234";
            }
            Store.set(TKEY, all);
            Sess.set(TSES, { email });
            go("/home");
        } catch (err) {
            m.textContent = err.message;
        }
        b.disabled = false;
    };
}

/* ---------- Rooms (exams) ---------- */
async function loadRooms() {
    return Promise.all(
        getRooms().map(async (r) => {
            try {
                const d = await api(`/api/rooms/${encodeURIComponent(r.code)}/results`);
                return { ...r, live: true, subs: d.results };
            } catch {
                return { ...r, live: false, subs: [] };
            }
        })
    );
}
const statusPill = (r) => (r.live ? '<span class="pill good">Live</span>' : '<span class="pill mute">Closed</span>');

/* ---------- Dashboard ---------- */
async function viewHome() {
    shell(head("Welcome back, " + esc(me.name.split(" ")[0]), "Loading your exams…"));
    const rooms = await loadRooms(),
        subs = rooms.flatMap((r) => r.subs.map((s) => ({ ...s, room: r.title }))).reverse();
    const avg = subs.length ? Math.round(subs.reduce((a, s) => a + pct(s), 0) / subs.length) + "%" : "—",
        live = rooms.filter((r) => r.live).length;
    const st = (i, c, v, l) => `<div class="card stat">${ico(i, c)}<div><b>${v}</b><span>${l}</span></div></div>`;
    const qa = (h, i, c, t, d) => `<a class="card" href="${h}">${ico(i, c)}<b>${t}</b><span>${d}</span></a>`;
    shell(`${head("Welcome back, " + esc(me.name.split(" ")[0]), `You have ${live} live exam${live === 1 ? "" : "s"} and ${subs.length} submission${subs.length === 1 ? "" : "s"}.`, `<a class="btn primary" href="#/create">+ Create exam</a>`)}
    <div class="stats three">${st("cap", "violet", rooms.length, "Exams created")}${st("users", "mint", subs.length, "Students submitted")}${st("chart", "peach", avg, "Average score")}</div>
    <div class="qa">${qa("#/create", "plus", "violet", "Create exam", "Set up a new timed exam")}${qa("#/create", "list", "peach", "Add questions", "Build your question bank")}${qa("#/results", "chart", "mint", "View results", "Check student scores")}</div>
    <div class="g2"><div class="card"><div class="card-head"><h3>Your exams</h3><a class="linkbtn" href="#/exams">View all →</a></div>
      ${
          rooms.length
              ? [...rooms]
                    .reverse()
                    .slice(0, 4)
                    .map(
                        (r) =>
                            `<div class="item">${ico("cap", "violet", 44)}<div class="grow"><b>${esc(r.title)}</b><small>Code <b style="display:inline;color:#4f3fe0">${esc(r.code)}</b> · ${r.subs.length} submitted</small></div>${statusPill(r)}</div>`
                    )
                    .join("")
              : '<div class="empty"><b>No exams yet</b>Create your first exam room to get a code.</div>'
      }</div>
    <div class="card"><div class="card-head"><h3>Recent activity</h3></div>
      ${
          subs.length
              ? subs
                    .slice(0, 5)
                    .map(
                        (s) =>
                            `<div class="item"><span class="avatar" style="background:${avColor(s.name)};width:36px;height:36px">${esc(initial(s.name))}</span><div class="grow"><b>${esc(s.name)}</b><small>Submitted ${esc(s.room)}</small></div><span class="pill vio">${s.score}/${s.total}</span></div>`
                    )
                    .join("")
              : '<div class="empty">Submissions will show up here.</div>'
      }</div></div>`);
}

/* ---------- Question bank ---------- */
async function viewBank() {
    shell(head("Question bank", "Loading…"));
    let all;
    try {
        all = (await api("/api/questions")).questions;
    } catch (e) {
        shell(`<div class="card empty"><b>Can't reach the C++ server</b>${esc(e.message)}</div>`);
        return;
    }
    let f = "all",
        s = "";
    const draw = () => {
        const list = all.filter(
            (x) => (f === "all" || x.type === f) && x.question.toLowerCase().includes(s.toLowerCase())
        );
        const chip = (k, l) =>
            `<button class="chip ${f === k ? "on" : ""}" data-f="${k}">${l} (${k === "all" ? all.length : all.filter((x) => x.type === k).length})</button>`;
        shell(`${head("Question bank", "Every question students can answer.", `<a class="btn primary" href="#/create">+ Add question</a>`)}
      <div class="chips" style="margin-bottom:18px">${chip("all", "All")}${chip("mcq", "Multiple choice")}${chip("fill", "Fill in the blanks")}${chip("short", "Short")}${chip("broad", "Broad")}<label class="search" style="margin-left:auto">${ic("search", 18)}<input id="srch" placeholder="Search questions" aria-label="Search questions" value="${esc(s)}"></label></div>
      <div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Question</th><th>Type</th><th>Source</th></tr></thead><tbody>
      ${list.map((x, i) => `<tr><td><b style="color:#4f3fe0">${i + 1}</b></td><td><b>${esc(x.question)}</b>${x.type === "mcq" ? `<div class="muted" style="font-size:13px">${x.options.map((o, k) => String.fromCharCode(65 + k) + ". " + esc(o)).join(" · ")}</div>` : ""}</td><td><span class="pill vio">${typeName(x.type)}</span></td><td>${STARTER.includes(x.question) ? '<span class="pill mute">Starter</span>' : '<span class="pill good">Yours</span>'}</td></tr>`).join("") || '<tr><td colspan="4"><div class="empty">No questions match.</div></td></tr>'}
      </tbody></table></div></div>`);
        $$("[data-f]").forEach(
            (b) =>
                (b.onclick = () => {
                    f = b.dataset.f;
                    draw();
                })
        );
        $("#srch").oninput = (e) => {
            s = e.target.value;
            const p = e.target.selectionStart;
            draw();
            const n = $("#srch");
            n.focus();
            n.setSelectionRange(p, p);
        };
    };
    draw();
}

/* ---------- Create exam + add questions ---------- */
async function viewCreate() {
    shell(
        head(
            "Create exam",
            "Set details, add questions, then share the code.",
            `<button class="btn primary" id="publish">Publish exam</button>`
        ) +
            `
    <div class="g2"><div class="stack">
      <div class="card exam-details"><h3 style="margin-bottom:14px">Exam details</h3><div class="cols" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        <label class="field">Exam title<span class="in"><input id="etitle" value="Classroom Exam"></span></label>
        <label class="field">Time limit (minutes)<span class="in"><input id="edur" type="number" min="1" max="180" value="15"></span></label></div>
        <label class="field" style="margin-top:16px">Teacher password<span class="in"><input id="teacherPassword" type="password" placeholder="Re-enter your teacher password" autocomplete="current-password" aria-describedby="teacherPasswordNote" required></span></label>
        <p class="msg" id="teacherPasswordNote" aria-live="polite">Confirm your password before saving questions or publishing this exam.</p></div>
      <form class="card form" id="qForm"><div class="card-head" style="margin:0"><h3>Add a question</h3><span class="pill vio" id="qTypeTag"></span></div>
        <label class="field">Question type<span class="in"><select id="qType" name="type"><option value="mcq">Multiple choice (MCQ)</option><option value="fill">Fill in the blanks</option><option value="short">Short question</option><option value="broad">Broad question</option></select></span></label>
        <label class="field">Question<span class="in"><input name="question" placeholder="Enter your question" required></span></label>
        <div id="mcqBox" class="form" style="gap:10px">${[1, 2, 3, 4].map((n) => `<div class="opt-edit" data-n="${n}"><b>${"ABCD"[n - 1]}</b><input type="text" name="option${n}" placeholder="Option ${"ABCD"[n - 1]}" aria-label="Option ${"ABCD"[n - 1]}"><label><input type="radio" name="answer" value="${n}" ${n === 1 ? "checked" : ""}> Correct</label></div>`).join("")}</div>
        <div id="fillBox" class="hidden fillbox"><label class="field">Correct answer<span class="in"><input name="correctText" placeholder="Enter the correct answer"></span></label></div>
        <p class="msg" id="qNote"></p><div><button class="btn primary">Save question</button></div></form></div>
    <div class="stack"><div class="card grad" id="codeCard"><p class="kicker" style="color:#ffd0c4">Exam code</p><div class="big-code" id="bigCode">——</div>
      <p style="color:#e0dcff" id="codeHelp">Your code appears here after you publish. Students enter it in the Exam Room.</p><div class="actions" id="codeBtns"></div></div>
      <div class="card"><div class="card-head"><h3>Questions in this exam</h3><span class="pill vio" id="qCount"></span></div><div id="qList"></div></div></div></div>`
    );
    const refresh = async () => {
        try {
            const qs = (await api("/api/questions")).questions.filter((x) => !STARTER.includes(x.question));
            $("#qCount").textContent = qs.length;
            $("#qList").innerHTML = qs.length
                ? qs
                      .map(
                          (x, i) =>
                              `<div class="item"><span class="pill vio">${i + 1}</span><div class="grow"><b>${esc(x.question)}</b><small>${typeName(x.type)}</small></div></div>`
                      )
                      .join("")
                : '<div class="empty"><b>No questions yet</b>Add one with the form to start.</div>';
        } catch (e) {
            $("#qList").innerHTML = `<p class="msg err">${esc(e.message)}</p>`;
        }
    };
    const sync = () => {
        const t = $("#qType").value;
        $("#mcqBox").classList.toggle("hidden", t !== "mcq");
        $("#fillBox").classList.toggle("hidden", t !== "fill");
        $$('input[name^="option"]', $("#mcqBox")).forEach((input) => (input.required = t === "mcq"));
        $$('input[name="answer"]', $("#mcqBox")).forEach((input) => (input.required = t === "mcq"));
        $('input[name="correctText"]', $("#fillBox")).required = t === "fill";
        $("#qTypeTag").textContent = typeName(t);
        $("#qNote").textContent =
            t === "short" || t === "broad" ? "Short and broad answers are sent to you for review." : "";
    };
    $("#qType").onchange = sync;
    $("#teacherPassword").oninput = () => {
        $("#teacherPasswordNote").textContent = "";
        $("#teacherPasswordNote").className = "msg";
    };
    const verifyTeacherPassword = async () => {
        const input = $("#teacherPassword");
        const note = $("#teacherPasswordNote");
        const showError = (message) => {
            note.textContent = message;
            note.className = "msg err";
            input.focus();
            return false;
        };
        if (!input.value) return showError("Enter your teacher password to continue.");
        if (!me || !me.hash) return showError("Your teacher account could not be verified. Please log in again.");
        if ((await sha(input.value)) !== me.hash) return showError("Incorrect teacher password.");
        note.textContent = "";
        note.className = "msg";
        return true;
    };
    sync();
    refresh();
    $("#qForm").onsubmit = async (e) => {
        e.preventDefault();
        if (!(await verifyTeacherPassword())) return;
        const form = e.currentTarget;
        const d = Object.fromEntries(new FormData(form));
        d.type = $("#qType").value;
        d.question = form.elements.namedItem("question").value.trim();
        if (d.type === "mcq") {
            [1, 2, 3, 4].forEach((n) => {
                d[`option${n}`] = form.elements.namedItem(`option${n}`).value.trim();
            });
            d.answer = form.querySelector('input[name="answer"]:checked')?.value || "";
        } else if (d.type === "fill") {
            d.correctText = form.elements.namedItem("correctText").value.trim();
        }
        const note = $("#qNote");
        note.textContent = "";
        note.className = "msg";
        if (!d.question || (d.type === "mcq" && [1, 2, 3, 4].some((n) => !d[`option${n}`] || !d.answer)) ||
            (d.type === "fill" && !d.correctText)) {
            note.textContent = "Complete the question and all required fields for this question type.";
            note.className = "msg err";
            return;
        }
        try {
            const r = await post("/api/questions", d);
            $("#teacherPassword").value = "";
            toast(r.message || "Question added.");
            const t = $("#qType").value;
            e.target.reset();
            $("#qType").value = t;
            sync();
            refresh();
        } catch (err) {
            $("#qNote").textContent = err.message;
            $("#qNote").className = "msg err";
        }
    };
    $("#publish").onclick = async () => {
        const b = $("#publish");
        b.disabled = true;
        try {
            if (!(await verifyTeacherPassword())) {
                b.disabled = false;
                return;
            }
            const r = await post("/api/rooms", {
                title: $("#etitle").value.trim() || "Classroom Exam",
                duration: $("#edur").value || 15,
            });
            $("#teacherPassword").value = "";
            const rooms = getRooms();
            rooms.push({ code: r.code, title: r.title, duration: r.duration, created: Date.now() });
            Store.set(roomsKey(), rooms);
            $("#bigCode").textContent = r.code;
            $("#codeHelp").textContent = `${r.title} · ${r.duration} minutes. Share this code with your students.`;
            $("#codeBtns").innerHTML =
                `<button class="btn white small" id="cc">Copy code</button><button class="btn glass small" id="cl">${ic("link", 16)} Copy link</button>`;
            $("#cc").onclick = (e) => copyText(r.code, e.currentTarget);
            $("#cl").onclick = (e) => copyText(shareLink(r.code), e.currentTarget);
            toast("Exam published.");
        } catch (err) {
            toast(err.message);
        }
        b.disabled = false;
    };
}

/* ---------- Exams list ---------- */
async function viewExams() {
    shell(head("Exams", "Loading…"));
    const rooms = await loadRooms();
    shell(`${head("Exams", "Rooms you created on this computer.", `<a class="btn primary" href="#/create">+ Create exam</a>`)}
    <div class="card">${
        rooms.length
            ? [...rooms]
                  .reverse()
                  .map(
                      (r) =>
                          `<div class="item">${ico("cap", "violet", 44)}<div class="grow"><b>${esc(r.title)}</b><small>Code <b style="display:inline;color:#4f3fe0">${esc(r.code)}</b> · ${r.duration} min · ${r.subs.length} submitted</small></div>${statusPill(r)}<a class="btn line small" href="#/results?code=${esc(r.code)}">Results</a><button class="btn line small" data-link="${esc(r.code)}">Copy link</button></div>`
                  )
                  .join("")
            : '<div class="empty"><b>No exams yet</b>Create an exam room to get a code you can share.</div>'
    }</div>`);
    $$("[data-link]").forEach((b) => (b.onclick = () => copyText(shareLink(b.dataset.link), b)));
}

/* ---------- Results ---------- */
async function viewResults(q) {
    const rooms = getRooms(),
        code = (q.code || (rooms.length ? rooms[rooms.length - 1].code : "")).toUpperCase();
    shell(`${head("Results", "Check how your students did.")}
    <form class="card form" id="rf" style="flex-direction:row;align-items:flex-end;flex-wrap:wrap;margin-bottom:24px"><label class="field" style="flex:1;min-width:220px">Exam room code<span class="in"><input id="rc" maxlength="6" value="${esc(code)}" placeholder="e.g. A4K9PX" style="text-transform:uppercase"></span></label>
      ${
          rooms.length
              ? `<label class="field" style="min-width:200px">Your exams<span class="in"><select id="rs"><option value="">Choose…</option>${[
                    ...rooms,
                ]
                    .reverse()
                    .map((r) => `<option value="${esc(r.code)}">${esc(r.title)} (${esc(r.code)})</option>`)
                    .join("")}</select></span></label>`
              : ""
      }
      <button class="btn primary">Show results</button></form><div id="out"></div>`);
    const load = async () => {
        const c = $("#rc").value.trim().toUpperCase();
        if (!c) {
            $("#out").innerHTML =
                '<div class="card empty"><b>Enter a room code</b>Create a room, share its code, then view submissions here.</div>';
            return;
        }
        try {
            const d = await api(`/api/rooms/${encodeURIComponent(c)}/results`);
            const list = [...d.results].sort((a, b) => b.score - a.score);
            if (!list.length) {
                $("#out").innerHTML =
                    '<div class="card empty"><b>No student submissions yet</b>Results appear as soon as students submit.</div>';
                return;
            }
            const ps = list.map(pct),
                avg = Math.round(ps.reduce((a, b) => a + b, 0) / ps.length);
            const st = (i, c, v, l) =>
                `<div class="card stat">${ico(i, c)}<div><b>${v}</b><span>${l}</span></div></div>`;
            $("#out").innerHTML =
                `<div class="stats">${st("users", "violet", list.length, "Submitted")}${st("chart", "mint", avg + "%", "Average score")}${st("trophy", "amber", Math.max(...ps) + "%", "Highest score")}${st("flag", "peach", Math.min(...ps) + "%", "Lowest score")}</div>
        <div class="card"><div class="card-head"><h3>${esc(d.title)} · Student results</h3></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Rank</th><th>Student</th><th>Score</th><th>Percent</th><th>Answers</th></tr></thead><tbody>
        ${list.map((s, i) => `<tr><td><b style="color:#4f3fe0">#${i + 1}</b></td><td><span class="who"><i style="background:${avColor(s.name)}">${esc(initial(s.name))}</i>${esc(s.name)}</span></td><td><span class="pill ${pct(s) >= 60 ? "good" : "warn"}">${s.score} / ${s.total}</span></td><td>${pct(s)}%</td><td><details><summary style="cursor:pointer;color:#4f3fe0;font-weight:700">View</summary><span class="muted" style="font-size:13px;word-break:break-word">${esc(s.answers || "No answers recorded")}</span></details></td></tr>`).join("")}</tbody></table></div></div>`;
        } catch (e) {
            $("#out").innerHTML = `<div class="card empty"><b>Can't load results</b>${esc(e.message)}</div>`;
        }
    };
    $("#rf").onsubmit = (e) => {
        e.preventDefault();
        load();
    };
    if ($("#rs"))
        $("#rs").onchange = (e) => {
            if (e.target.value) {
                $("#rc").value = e.target.value;
                load();
            }
        };
    load();
}

/* ---------- Students ---------- */
async function viewStudents() {
    shell(head("Students", "Loading…"));
    const rooms = await loadRooms(),
        m = new Map();
    rooms.forEach((r) =>
        r.subs.forEach((s) => {
            const o = m.get(s.name) || { name: s.name, n: 0, sum: 0, best: 0 };
            o.n++;
            o.sum += pct(s);
            o.best = Math.max(o.best, pct(s));
            m.set(s.name, o);
        })
    );
    const list = [...m.values()].sort((a, b) => b.sum / b.n - a.sum / a.n);
    shell(
        `${head("Students", "Everyone who submitted one of your exams.")}<div class="card">${list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Student</th><th>Exams taken</th><th>Average</th><th>Best</th></tr></thead><tbody>${list.map((s) => `<tr><td><span class="who"><i style="background:${avColor(s.name)}">${esc(initial(s.name))}</i>${esc(s.name)}</span></td><td>${s.n}</td><td><span class="pill vio">${Math.round(s.sum / s.n)}%</span></td><td>${s.best}%</td></tr>`).join("")}</tbody></table></div>` : '<div class="empty"><b>No students yet</b>Students appear after they submit one of your exams.</div>'}</div>`
    );
}

/* ---------- Profile ---------- */
function viewProfile() {
    shell(`<div class="card" style="max-width:560px;margin:0 auto;text-align:center"><div class="avatar" style="width:84px;height:84px;font-size:34px;margin:0 auto 14px;background:#ff7a59">${esc(initial(me.name))}</div>
    <h1 style="font-size:28px;font-weight:800">${esc(me.name)}</h1><p class="muted">${esc(me.email)}</p>
    <p class="muted" style="margin-top:6px">${esc([me.subject, me.school].filter(Boolean).join(" · "))}</p>
    <div class="form" style="margin-top:22px"><a class="btn line block" href="../student/index.html#/login">Open student portal</a><button class="btn dark block" id="out">${ic("out", 20)} Log out</button></div></div>`);
    $("#out").onclick = () => {
        Sess.del(TSES);
        me = null;
        pass = "";
        go("/login");
    };
}

/* ---------- Start ---------- */
const PUB = ["/login", "/register"];
const VIEWS = {
    "/login": () => authPage("login"),
    "/register": () => authPage("register"),
    "/home": viewHome,
    "/bank": viewBank,
    "/create": viewCreate,
    "/exams": viewExams,
    "/results": viewResults,
    "/students": viewStudents,
    "/profile": viewProfile,
};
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