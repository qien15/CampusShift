import { firebaseConfig } from "./firebase-config.js";

const byId = (id) => document.getElementById(id);
const view = byId("cloud-view");
const show = (markup) => {
  view.innerHTML = markup;
  view.setAttribute("aria-busy", "false");
};
const pill = (label) =>
  `<span class="pill" data-status="${escape(label)}">${escape(label)}</span>`;
const empty = (title, detail) =>
  `<div class="empty"><strong>${title}</strong>${detail}</div>`;
const authLayout = (content) => `<div class="auth-layout">
  <section class="hero">
    <div><h1>Find your next shift.</h1><p>Find part-time work as a student, or publish shifts and manage applicants as an employer.</p></div>
    <ul class="hero-flow"><li>Browse available shifts</li><li>Apply and track your status</li><li>Manage shifts with your team</li></ul>
  </section>
  <section class="panel auth-panel">${content}</section>
</div>`;
const status = (message) => { byId("cloud-status").textContent = message; };
const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const dateFormat = new Intl.DateTimeFormat("en-MY", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kuala_Lumpur",
});
const clock = new Intl.DateTimeFormat("en-MY", {
  timeStyle: "short", timeZone: "Asia/Kuala_Lumpur",
});
const errorText = (error) => ({
  "auth/invalid-credential": "Check your email and password.",
  "auth/email-already-in-use": "This email already has an account. Choose Sign in.",
  "auth/weak-password": "Use a password with at least six characters.",
  "auth/operation-not-allowed": "Enable Email/Password sign-in in your Firebase project.",
  "permission-denied": "You do not have access, or the shift was changed. Check your workspace and try again.",
})[error.code] || error.message;

const catalog = byId("catalog");
const shell = catalog.parentNode;
const exampleFilter = byId("example-location");
exampleFilter.add(new Option("All locations", ""));
for (const location of [...new Set(campusExamples.map(item => item.location))].sort()) {
  exampleFilter.add(new Option(location, location));
}
function drawExamples() {
  byId("example-list").innerHTML = campusExamples.filter(item =>
    !exampleFilter.value || item.location === exampleFilter.value
  ).map(item => `<article class="card">
    <div class="card-heading"><h3>${escape(item.title)}</h3>${pill("Example")}</div>
    <p>${escape(item.location)} · ${exampleDate(item.offset)} · ${item.start}–${item.end}</p>
    <p>${escape(item.description)}</p><strong>RM${item.rate} / hour</strong>
  </article>`).join("");
}
exampleFilter.onchange = drawExamples;
drawExamples();

function handle(action) {
  return async (event) => {
    event.preventDefault();
    const button = event.submitter || event.currentTarget;
    if (button.disabled) return;
    button.disabled = true;
    try { await action(event); }
    catch (error) { status(errorText(error)); }
    finally { button.disabled = false; }
  };
}

async function start() {
  if (!["apiKey", "authDomain", "projectId", "appId"].every((key) => firebaseConfig[key])) {
    show(authLayout('<h2>Connect Firebase</h2><p class="muted">Add your Firebase web configuration to <code>public/firebase-config.js</code> to sign in.</p>'));
    return;
  }
  const sdk = "https://www.gstatic.com/firebasejs/13.4.0/";
  const [appSdk, authSdk, db] = await Promise.all([
    import(sdk + "firebase-app.js"),
    import(sdk + "firebase-auth.js"),
    import(sdk + "firebase-firestore.js"),
  ]);
  const app = appSdk.initializeApp(firebaseConfig);
  const auth = authSdk.getAuth(app);
  const firestore = db.getFirestore(app);
  const doc = (collection, id) => db.doc(firestore, collection, id);
  const shifts = db.collection(firestore, "shifts");
  const applications = db.collection(firestore, "applications");
  const staff = (owner, uid) => db.doc(firestore, "companies", owner, "staff", uid);

  let subscriptions = [];
  let generation = 0;
  function disconnect() {
    subscriptions.forEach((unsubscribe) => unsubscribe());
    subscriptions = [];
  }

  function accountForm(mode = "signin", focusHeading = false) {
    const registering = mode === "register";
    const title = registering ? "Create your account" : "Sign in to CampusShift";
    const description = registering
      ? "Use your email and choose a password with at least six characters."
      : "Use your CampusShift email and password.";
    const action = registering ? "Create account" : "Sign in";
    status("");
    show(authLayout(`<h2 id="account-title" tabindex="-1">${title}</h2>
      <p class="muted">${description}</p>
      <form id="account-form" aria-labelledby="account-title">
        <label>Email<input name="email" type="email" autocomplete="email" required></label>
        <label>Password<input name="password" type="password" autocomplete="${registering ? "new-password" : "current-password"}" required ${registering ? 'minlength="6"' : ""}></label>
        ${registering ? '<label>Confirm password<input name="confirmation" type="password" autocomplete="new-password" required minlength="6"></label>' : ""}
        <div class="actions"><button type="submit" class="primary">${action}</button></div>
      </form>
      ${registering ? "" : '<button type="button" id="reset-password">Forgot password?</button>'}
      <p class="account-switch">
        ${registering ? "Already have an account?" : "New to CampusShift?"}
        <button type="button" id="switch-account">${registering ? "Back to sign in" : "Create account"}</button>
      </p>`));
    if (focusHeading) byId("account-title").focus();

    if (!registering) byId("reset-password").onclick = handle(async () => {
      const email = byId("account-form").elements.email;
      if (!email.reportValidity()) return;
      await authSdk.sendPasswordResetEmail(auth, email.value.trim());
      status("If this email has an account, check your inbox for a password reset link.");
    });
    const switchButton = byId("switch-account");
    switchButton.onclick = () => accountForm(registering ? "signin" : "register", true);
    byId("account-form").onsubmit = handle(async (event) => {
      const fields = new FormData(event.currentTarget);
      const email = fields.get("email").trim();
      const password = fields.get("password");
      if (registering && password !== fields.get("confirmation")) {
        event.currentTarget.elements.confirmation.focus();
        throw Error("Passwords do not match. Enter the same password in both fields.");
      }
      status("");
      switchButton.disabled = true;
      try {
        if (registering) await authSdk.createUserWithEmailAndPassword(auth, email, password);
        else await authSdk.signInWithEmailAndPassword(auth, email, password);
      } finally {
        switchButton.disabled = false;
      }
    });
  }

  function createProfile(user) {
    show(authLayout(`<h2>Set up your profile</h2><p class="muted">Choose how you will use CampusShift.</p>
      <form id="setup">
        <label>Display name<input name="name" required maxlength="100"></label>
        <label>Account type<select name="role"><option value="student">Student</option><option value="employer">Employer / staff</option></select></label>
        <button class="primary">Continue</button>
      </form>`));
    byId("setup").onsubmit = handle(async (event) => {
      const { name, role } = Object.fromEntries(new FormData(event.currentTarget));
      const profile = { name: name.trim(), role };
      if (!profile.name) throw Error("Enter a display name.");
      await db.setDoc(doc("profiles", user.uid), profile);
      workspace(user, profile, user.uid);
    });
  }

  function workspace(user, profile, owner) {
    disconnect();
    status("");
    const employer = profile.role === "employer";
    let shiftRows = [], applicationRows = [];
    let shiftsReady = false, applicationsReady = false;
    const shiftTitle = employer ? "Company shifts" : "Available shifts";
    const applicationTitle = employer ? "Applicant review" : "My applications";
    const pages = [["browse", shiftTitle], ["reviews", applicationTitle], ["schedule", employer ? "Confirmed roster" : "My schedule"]];
    if (employer) pages.push(["publish", "Post a shift"], ["team", "Team access"]);
    byId("identity").textContent = profile.name + (employer ? " · Employer" : " · Student");
    show(`<div class="stack">
      <section class="hero"><h1>${employer ? "Manage your shifts." : "Find your next shift."}</h1>
        <p>${employer ? "Post shifts and review student applications." : "Find a shift that suits you and track your applications."}</p>
      </section>
      <div id="stats" class="stats-grid"></div>
      <nav class="tabs" aria-label="Workspace sections">
        ${pages.map(([id, label]) => `<button type="button" data-section="${id}" aria-controls="section-${id}">${label}</button>`).join("")}
      </nav>
      <section class="panel" id="section-browse">
        <div class="panel-heading"><h2>${shiftTitle}</h2><label>Location<select id="cloud-location"><option value="">All locations</option></select></label></div>
        <div class="shift-filters">
          <label>Shift date<input type="date" id="shift-date"></label>
          <label>Available from<input type="time" id="available-from"></label>
          <label>Available until<input type="time" id="available-until"></label>
          <label>Minimum RM / hour<input type="number" min="0" step="0.50" id="min-rate"></label>
          <button type="button" id="clear-filters">Clear filters</button>
        </div>
        <div id="shift-list" class="card-list">Loading shifts…</div>
      </section>
      <section class="panel" id="section-schedule" hidden><h2>${employer ? "Confirmed roster" : "My schedule"}</h2><div id="schedule-list" class="card-list">Loading confirmed shifts…</div></section>
      <section class="panel" id="section-reviews" hidden>
        <div class="panel-heading"><h2>${applicationTitle}</h2><label>Status<select id="cloud-app-status"><option value="">All statuses</option><option>Pending</option><option>Confirmed</option><option>Declined</option><option>Cancelled</option></select></label></div>
        <div id="application-list" class="card-list">Loading applications…</div>
      </section>
      ${employer ? `<section class="panel" id="section-publish" hidden><h2>Post a shift</h2><p class="muted">Set the shift time, location and number of openings.</p>
        <label>Start with an example<select id="shift-example"><option value="">Choose a shift template</option>${campusExamples.map(item => `<option value="${item.id}">${item.title} · ${item.location}</option>`).join("")}</select></label>
        <form id="post-shift" class="editor-form">
        <label>Position<input name="title" maxlength="100" required></label>
        <label>Reporting location<input name="location" maxlength="150" required></label>
        <label>Date (Malaysia time)<input name="date" type="date" required></label>
        <label>Starts<input name="start" type="time" required></label>
        <label>Ends<input name="end" type="time" required></label>
        <label>Hourly pay (RM)<input name="rate" type="number" min="0.01" max="10000" step="0.01" required></label>
        <label>Openings<input name="capacity" type="number" min="1" max="500" required></label>
        <button class="primary">Publish shift</button>
      </form>
      </section>
      <section class="panel" id="section-team" hidden><h2>Team access</h2>
        <p class="muted">Your account ID <code>${escape(user.uid)}</code></p>
        <form id="switch-workspace" class="editor-form"><label>Company workspace ID<input name="owner" value="${escape(owner)}" required></label><button>Open workspace</button></form>
        ${owner === user.uid ? `<form id="add-staff" class="editor-form"><label>Staff account ID<input name="uid" required></label><div class="actions"><button value="add">Add staff member</button><button value="remove">Remove staff member</button></div></form>` : ""}
      </section>` : ""}
    </div>`);

    const examples = document.createElement("details");
    examples.innerHTML = "<summary>View example shifts</summary>";
    examples.append(catalog);
    byId("section-browse").append(examples);
    function showSection(id) {
      for (const [pageId] of pages) {
        byId("section-" + pageId).hidden = pageId !== id;
        view.querySelector(`[data-section="${pageId}"]`).setAttribute("aria-pressed", String(pageId === id));
      }
    }
    for (const button of view.querySelectorAll("[data-section]")) {
      button.onclick = () => showSection(button.dataset.section);
    }
    showSection("browse");
    if (employer) byId("shift-example").onchange = event => {
      const item = campusExamples.find(example => example.id === event.target.value);
      if (!item) return;
      const form = byId("post-shift");
      for (const name of ["title","location","start","end","rate","capacity"]) {
        form.elements.namedItem(name).value = item[name];
      }
      form.elements.namedItem("date").value = exampleDate(item.offset);
    };

    function openShifts() {
      return shiftRows.filter((shift) => !shift.closed && shift.start.toMillis() > Date.now());
    }
    function confirmedFor(shift) {
      return applicationRows.filter(a => a.status === "Confirmed" && a.shiftId === shift.id);
    }
    function overlapsConfirmed(shift) {
      return !employer && shiftRows.some(other => other.id !== shift.id && confirmedFor(other).length &&
        other.start.toMillis() < shift.end.toMillis() && shift.start.toMillis() < other.end.toMillis());
    }
    function drawSchedule() {
      if (!applicationsReady || !shiftsReady) return;
      const rows = shiftRows.filter(s => s.end.toMillis() > Date.now() && confirmedFor(s).length);
      byId("schedule-list").innerHTML = rows.map(s => `<article class="card"><h3>${escape(s.title)}</h3>
        <p>${dateFormat.format(s.start.toDate())}–${clock.format(s.end.toDate())} · ${escape(s.location)}</p>
        <p>${employer ? confirmedFor(s).map(a => escape(a.name)).join(", ") : escape(s.company)}</p></article>`).join("") ||
        empty("No upcoming confirmed shifts", employer ? "Confirmed students will appear here by shift." : "Your reporting time and location will appear here after confirmation.");
    }
    function drawStats() {
      drawSchedule();
      const cards = [
        [shiftsReady ? openShifts().filter(s => s.filled < s.capacity).length : "–", employer ? "Open shifts" : "Available shifts"],
        [applicationsReady ? applicationRows.filter((row) => row.status === "Pending").length : "–", "Pending applications"],
        [applicationsReady ? applicationRows.filter((row) => row.status === "Confirmed").length : "–", "Confirmed applications"],
      ];
      byId("stats").innerHTML = cards.map(([count, label]) =>
        `<div class="stat-card"><strong>${count}</strong><span>${label}</span></div>`).join("");
    }
    drawStats();

    function drawShifts() {
      if (!shiftsReady) return;
      const filter = byId("cloud-location");
      const previousLocation = filter.value;
      const visibleShifts = employer ? shiftRows : openShifts();
      const locations = [...new Set(visibleShifts.map((shift) => shift.location))].sort();
      filter.replaceChildren(new Option("All locations", ""), ...locations.map((location) => new Option(location, location)));
      if (locations.includes(previousLocation)) filter.value = previousLocation;
      const rows = visibleShifts.filter(shift => matchesShiftFilters(shift, {
        location: filter.value, date: byId("shift-date").value, from: byId("available-from").value,
        until: byId("available-until").value, rate: Number(byId("min-rate").value)
      }));
      byId("shift-list").innerHTML = rows.length ? rows.map((shift) => {
        const previous = applicationRows.find((application) => application.shiftId === shift.id);
        const conflict = overlapsConfirmed(shift);
        const remaining = shift.capacity - shift.filled;
        const state = shift.closed ? "Closed" : shift.start.toMillis() <= Date.now() ? "Started" : remaining ? "Open" : "Full";
        return `<article class="card">
          <div class="card-heading"><h3>${escape(shift.title)}</h3>${pill(state)}</div>
          <div class="details"><p>${escape(shift.company)} · ${escape(shift.location)}</p>
            <p>${dateFormat.format(shift.start.toDate())}–${clock.format(shift.end.toDate())}</p></div>
          <p><strong>RM${shift.rate}</strong><small> / hour · estimated RM${((shift.end.toMillis()-shift.start.toMillis())/3600000*shift.rate).toFixed(2)} before breaks</small></p>
          ${conflict ? pill("Overlaps a confirmed shift") : ""}
          <progress class="capacity" value="${shift.filled}" max="${shift.capacity}" aria-label="Filled openings"></progress>
          <small>${remaining} of ${shift.capacity} openings left</small>
          <div class="actions">${employer ? `<button data-close="${escape(shift.id)}">${shift.closed ? "Reopen" : "Close shift"}</button>`
          : `<button class="primary" data-apply="${escape(shift.id)}" ${previous || conflict || !remaining || !applicationsReady ? "disabled" : ""}>${previous ? escape(previous.status) : conflict ? "Time conflict" : remaining ? "Apply for shift" : "Full"}</button>`}</div>
        </article>`;
      }).join("") : visibleShifts.length ? empty("No shifts match these filters", "Change the time, location or pay range, or clear filters.") : empty("No shifts yet", employer
        ? '<button class="primary" id="empty-publish">Post a shift</button>'
        : "Open shifts will appear here once an employer publishes them.");
      const publish = byId("empty-publish");
      if (publish) publish.onclick = () => showSection("publish");
      for (const button of view.querySelectorAll("[data-close]")) button.onclick = handle(async () => {
        const shift = shiftRows.find((row) => row.id === button.dataset.close);
        await db.updateDoc(doc("shifts", shift.id), { closed: !shift.closed });
        status(shift.closed ? "Shift reopened." : "Shift closed.");
      });
      for (const button of view.querySelectorAll("[data-apply]")) button.onclick = handle(async () => {
        const shiftId = button.dataset.apply;
        const application = doc("applications", shiftId + "~" + user.uid);
        await db.runTransaction(firestore, async (transaction) => {
          const shift = (await transaction.get(doc("shifts", shiftId))).data();
          const existing = await transaction.get(application);
          if (existing.exists()) throw Error("You already applied for this shift.");
          if (!shift || shift.closed || shift.start.toMillis() <= Date.now() || shift.filled >= shift.capacity) {
            throw Error("This shift is no longer accepting applications.");
          }
          transaction.set(application, {
            shiftId, owner: shift.owner, student: user.uid, name: profile.name,
            status: "Pending", created: db.serverTimestamp(),
          });
        });
        status("Application sent.");
      });
    }

    function drawApplications() {
      if (!applicationsReady) return;
      const filter = byId("cloud-app-status").value;
      const rows = applicationRows.filter((application) => !filter || application.status === filter);
      byId("application-list").innerHTML = rows.length ? rows.map((application) => {
        const shift = shiftRows.find((row) => row.id === application.shiftId);
        const id = escape(application.id);
        return `<article class="card"><div class="card-heading"><h3>${escape(shift?.title || "Shift")}</h3>${pill(application.status)}</div>
          ${employer ? `<p>${escape(application.name)}</p>` : ""}
          ${shift ? `<p>${dateFormat.format(shift.start.toDate())} · ${escape(shift.location)}</p>` : ""}
          ${application.status === "Pending" ? employer
            ? `<div class="actions"><button data-confirm="${id}">Confirm</button><button data-decline="${id}">Decline</button></div>`
            : `<button data-cancel="${id}">Cancel application</button>` : ""}
        </article>`;
      }).join("") : empty(filter ? "No matching applications" : "No applications yet", filter ? "Choose another status to see more." : employer ? "Applications will appear here when students apply." : "Find a shift and apply to start tracking it here.");
      for (const button of view.querySelectorAll("[data-confirm]")) button.onclick = handle(async () => {
        const applicationRef = doc("applications", button.dataset.confirm);
        await db.runTransaction(firestore, async (transaction) => {
          const application = (await transaction.get(applicationRef)).data();
          if (!application || application.status !== "Pending") throw Error("This application was already reviewed.");
          const shiftRef = doc("shifts", application.shiftId);
          const shift = (await transaction.get(shiftRef)).data();
          if (!shift || shift.closed || shift.start.toMillis() <= Date.now()) throw Error("This shift is closed or has started.");
          if (shift.filled >= shift.capacity) throw Error("All openings are already filled.");
          transaction.update(shiftRef, { filled: shift.filled + 1, lastConfirmation: applicationRef.id });
          transaction.update(applicationRef, { status: "Confirmed" });
        });
        status("Applicant confirmed.");
      });
      for (const [key, next] of [["decline", "Declined"], ["cancel", "Cancelled"]]) {
        for (const button of view.querySelectorAll(`[data-${key}]`)) button.onclick = handle(async () => {
          await db.updateDoc(doc("applications", button.dataset[key]), { status: next });
          status("Application updated.");
        });
      }
    }

    const filterIds = ["shift-date", "available-from", "available-until", "min-rate"];
    for (const id of filterIds) byId(id).oninput = drawShifts;
    byId("clear-filters").onclick = () => {
      for (const id of [...filterIds,"cloud-location"]) byId(id).value = "";
      drawShifts();
    };
    byId("cloud-location").onchange = drawShifts;
    byId("cloud-app-status").onchange = drawApplications;
    if (employer) {
      byId("switch-workspace").onsubmit = handle(async (event) => {
        const next = String(new FormData(event.currentTarget).get("owner")).trim();
        if (!next || next.includes("/")) throw Error("Enter a valid workspace ID.");
        if (next !== user.uid && !(await db.getDoc(staff(next, user.uid))).exists()) {
          throw Error("The company owner must add your staff account first.");
        }
        workspace(user, profile, next);
      });
      if (byId("add-staff")) byId("add-staff").onsubmit = handle(async (event) => {
        const uid = String(new FormData(event.currentTarget).get("uid")).trim();
        if (!uid || uid.includes("/") || uid === user.uid) throw Error("Enter a valid staff account ID.");
        const membership = staff(user.uid, uid);
        if (event.submitter?.value === "remove") {
          await db.deleteDoc(membership);
          status("Staff access removed.");
        } else if (!(await db.getDoc(membership)).exists()) {
          await db.setDoc(membership, {});
          status("Staff added. Share your company workspace ID with them.");
        } else {
          status("This account already has staff access.");
        }
        event.target.reset();
      });
      byId("post-shift").onsubmit = handle(async (event) => {
        const form = event.currentTarget;
        const fields = Object.fromEntries(new FormData(form));
        const start = new Date(fields.date + "T" + fields.start + ":00+08:00");
        const end = new Date(fields.date + "T" + fields.end + ":00+08:00");
        if (!(start > new Date() && end > start)) throw Error("Choose a future shift with the end after the start.");
        await db.addDoc(shifts, {
          owner, company: profile.name, title: fields.title.trim(), location: fields.location.trim(),
          start: db.Timestamp.fromDate(start), end: db.Timestamp.fromDate(end),
          rate: Number(fields.rate), capacity: Number(fields.capacity),
          filled: 0, closed: false, lastConfirmation: "",
        });
        form.reset();
        showSection("browse");
        status("Shift published.");
      });
    }

    const errors = (error) => status(errorText(error));
    subscriptions.push(db.onSnapshot(
      employer ? db.query(shifts, db.where("owner", "==", owner)) : shifts,
      (snap) => {
        shiftsReady = true;
        shiftRows = snap.docs.map((entry) => ({ ...entry.data(), id: entry.id }));
        shiftRows.sort((a, b) => a.start.toMillis() - b.start.toMillis());
        drawShifts();
        drawApplications();
        drawStats();
      }, errors));
    subscriptions.push(db.onSnapshot(
      db.query(applications, db.where(employer ? "owner" : "student", "==", employer ? owner : user.uid)),
      (snap) => {
        applicationsReady = true;
        applicationRows = snap.docs.map((entry) => ({ ...entry.data(), id: entry.id }));
        drawApplications();
        drawShifts();
        drawStats();
      }, errors));
  }

  byId("signout").onclick = handle(() => authSdk.signOut(auth));
  authSdk.onAuthStateChanged(auth, async (user) => {
    disconnect();
    shell.append(catalog);
    const current = ++generation;
    byId("signout").hidden = !user;
    status("");
    if (!user) {
      byId("identity").textContent = "";
      accountForm();
      return;
    }
    view.textContent = "Loading your profile…";
    try {
      const profile = await db.getDoc(doc("profiles", user.uid));
      if (current !== generation) return;
      if (profile.exists()) workspace(user, profile.data(), user.uid);
      else createProfile(user);
    } catch (error) {
      if (current !== generation) return;
      show('<section class="panel"><h2>Could not load your profile</h2><p>Check your connection and try again.</p><button id="retry-profile">Try again</button></section>');
      byId("retry-profile").onclick = () => location.reload();
      status(errorText(error));
    }
  });
}

start().catch((error) => {
  show('<section class="panel"><h2>Could not open CampusShift</h2><p>Check your connection and refresh the page.</p></section>');
  status(errorText(error));
});
