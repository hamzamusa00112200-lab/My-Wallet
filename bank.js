import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, collection, query, where, onSnapshot, writeBatch, increment, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyAMeuwZb9YtHAeZbJ553Q5t3t-fQCn5RO4",
  authDomain: "my-wallet-c3518.firebaseapp.com",
  projectId: "my-wallet-c3518",
  appId: "1:44404085335:web:83cbd3b7d3eec55e7d8912"
});
const auth = getAuth(app), db = getFirestore(app);
const get = id => document.getElementById(id);
let stops = [];

const screen = document.createElement("div");
screen.style.cssText = "position:fixed;inset:0;z-index:10;background:var(--bg);padding:60px 24px;overflow:auto";
screen.innerHTML = `<h1>My Wallet</h1>
  <input id="email" type="email" placeholder="Email">
  <input id="password" type="password" placeholder="Password (6 or more characters)">
  <button class="main" id="login">Log in</button>
  <button class="plain" id="signup">Create new account</button>
  <p id="authMessage" role="status">Please wait...</p>`;
document.body.append(screen);
const say = text => get("authMessage").textContent = text;

async function enter(action) {
  say("Please wait...");
  try {
    await action(auth, get("email").value.trim(), get("password").value);
    get("password").value = "";
  } catch (e) { say("Check your email and password (6 or more characters)"); }
}
get("login").onclick = () => enter(signInWithEmailAndPassword);
get("signup").onclick = () => enter(createUserWithEmailAndPassword);

const style = document.createElement("style");
style.textContent = "li{white-space:pre-line}";
document.head.append(style);
const numberLine = document.createElement("p");
document.querySelector("header").append(numberLine);
document.querySelector("#home .plain").style.display = "none";
const out = document.createElement("button");
out.className = "plain";
out.textContent = "Log out";
out.onclick = () => signOut(auth);
get("home").append(out);
get("receiver").placeholder = "Account number or email";

// A 10-digit practice number made from the user's ID
function accountNumber(uid) {
  let h = 0;
  for (const c of uid) h = (h * 31 + c.charCodeAt(0)) % 9000000000;
  return String(1000000000 + h);
}

async function open(user) {
  const number = accountNumber(user.uid);
  const mine = doc(db, "users", user.uid), mail = doc(db, "emails", user.email);
  const account = doc(db, "accounts", number);
  if (!(await getDoc(mine)).exists()) await setDoc(mine, { balance: 10000, lastTx: "" });
  if (!(await getDoc(mail)).exists()) await setDoc(mail, { uid: user.uid });
  if (!(await getDoc(account)).exists()) await setDoc(account, { uid: user.uid, email: user.email });
  numberLine.textContent = "Account number: " + number;

  stops.push(onSnapshot(mine, snap => {
    balance = snap.data().balance;
    draw();
    screen.style.display = "none";
  }));

  const list = query(collection(db, "transfers"), where("people", "array-contains", user.uid));
  stops.push(onSnapshot(list, snap => {
    records = snap.docs.map(d => d.data({ serverTimestamps: "estimate" }))
      .sort((a, b) => a.at.toMillis() - b.at.toMillis())
      .map(t => (t.from === user.uid
        ? "Sent " + naira(t.amount) + " to " + t.toEmail
        : "Received " + naira(t.amount) + " from " + t.fromEmail)
        + "\n" + t.at.toDate().toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }));
    draw();
  }));
}

window.sendMoney = async () => {
  const me = auth.currentUser;
  const typed = get("receiver").value.trim().toLowerCase();
  const amount = Number(get("amount").value);
  const note = text => get("message").textContent = text;
  const button = document.querySelector("#send .main");
  if (!typed || typed.includes("/")) return note("Enter an account number or email");
  if (!Number.isInteger(amount) || amount <= 0) return note("Enter a whole amount above 0");
  if (amount > balance) return note("Not enough money");

  button.disabled = true;
  note("Sending...");
  try {
    const byNumber = /^\d{10}$/.test(typed);
    const found = await getDoc(doc(db, byNumber ? "accounts" : "emails", typed));
    if (!found.exists()) return note("No wallet found");
    const to = found.data().uid;
    const toEmail = byNumber ? found.data().email : typed;
    if (to === me.uid) return note("You can't send to yourself");
    const tx = doc(collection(db, "transfers"));
    const batch = writeBatch(db);
    batch.set(tx, { from: me.uid, to, fromEmail: me.email, toEmail, amount,
      at: serverTimestamp(), people: [me.uid, to] });
    batch.update(doc(db, "users", me.uid), { balance: increment(-amount), lastTx: tx.id });
    batch.update(doc(db, "users", to), { balance: increment(amount), lastTx: tx.id });
    await batch.commit();
    get("receiver").value = get("amount").value = "";
    note("Sent " + naira(amount) + " to " + toEmail);
  } catch (e) {
    note("Payment failed. Try again");
  } finally {
    button.disabled = false;
  }
};

onAuthStateChanged(auth, user => {
  stops.forEach(stop => stop());
  stops = [];
  numberLine.textContent = "";
  screen.style.display = "block";
  if (!user) return say("");
  say("Opening your wallet...");
  open(user).catch(() => say("Could not open your wallet. Check your internet and reload"));
});
// Green and white design
{
  const look = document.createElement("style");
  look.textContent = `
    :root{color-scheme:light;--bg:#fff;--card:#f0f8f3;--ink:#10251c;--soft:#557064;--green:#08633f;--line:#cfe5d8}
    header{margin:16px;border-radius:24px}
    #balance{color:#fff}
    body.hide #balance{font-size:0}
    body.hide #balance::after{content:"₦ ••••";font-size:40px}
    #home .main{display:none}
    .small{background:#fff;color:#08633f;border:0;border-radius:20px;padding:8px 14px;margin:10px 8px 0 0;font-weight:700}
    .quick{display:flex;gap:10px}
    .quick button{flex:1;background:var(--card);color:var(--green);border:1px solid var(--line);border-radius:16px;padding:16px 4px;font-weight:700;font-size:15px}
    li b{display:block;font-size:20px}
    li.in b{color:#0a8a4a}
    li.out b{color:#c62828}
    li small{color:var(--soft)}`;
  document.head.append(look);

  const button = (text, action, className) => {
    const b = document.createElement("button");
    b.textContent = text;
    b.className = className || "";
    b.onclick = action;
    return b;
  };
  const myNumber = () => numberLine.textContent.replace(/\D/g, "");
  const copy = () => navigator.clipboard.writeText(myNumber());

  const hide = button("Hide balance", () => {
    hide.textContent = document.body.classList.toggle("hide") ? "Show balance" : "Hide balance";
  }, "small");
  const copyButton = button("Copy number", () => {
    copy();
    copyButton.textContent = "Copied!";
    setTimeout(() => copyButton.textContent = "Copy number", 1500);
  }, "small");
  document.querySelector("header").append(hide, copyButton);

  const receive = document.createElement("p");
  const quick = document.createElement("div");
  quick.className = "quick";
  quick.append(
    button("💸 Send", () => show("send")),
    button("📥 Receive", () => {
      receive.textContent = receive.textContent ? "" : "Give your friend this account number: " + myNumber();
    }),
    button("🧾 History", () => show("history"))
  );
  get("home").prepend(quick, receive);

  const paint = list => {
    for (const li of list.children) {
      const m = li.textContent.match(/^(Sent|Received) (₦[\d,.]+) (?:to|from) (.+)\n(.+)$/);
      if (!m) continue;
      const amount = document.createElement("b");
      const who = document.createElement("div");
      const when = document.createElement("small");
      const received = m[1] === "Received";
      amount.textContent = (received ? "+ " : "− ") + m[2];
      who.textContent = (received ? "From " : "To ") + m[3];
      when.textContent = m[4];
      li.className = received ? "in" : "out";
      li.replaceChildren(amount, who, when);
    }
  };
  for (const id of ["recent", "all"]) {
    new MutationObserver(() => paint(get(id))).observe(get(id), { childList: true });
    paint(get(id));
  }

  const send = window.sendMoney;
  window.sendMoney = () => {
    const to = get("receiver").value.trim();
    const amount = Number(get("amount").value);
    if (to && amount > 0 && !confirm("Send " + naira(amount) + " to " + to + "?")) return;
    send();
  };
}
// Our own confirmation box
{
  const ask = document.createElement("dialog");
  ask.style.cssText = "border:0;border-radius:20px;padding:24px;width:85%;background:#fff;color:#10251c";
  ask.innerHTML = `<h2>My Wallet</h2><p></p>
    <form method="dialog">
      <button class="main" value="yes">Send</button>
      <button class="plain" value="no">Cancel</button>
    </form>`;
  document.body.append(ask);

  const checked = window.sendMoney;
  const go = () => {
    const old = window.confirm;
    window.confirm = () => true;
    checked();
    window.confirm = old;
  };
  ask.onclose = () => { if (ask.returnValue === "yes") go(); };
  window.sendMoney = () => {
    const to = get("receiver").value.trim();
    const amount = Number(get("amount").value);
    if (!to || !(amount > 0)) return go();
    ask.querySelector("p").textContent = "Send " + naira(amount) + " to " + to + "?";
    ask.returnValue = "";
    ask.showModal();
  };
}
// Send by account number only
{
  const box = get("receiver");
  box.placeholder = "Account number";
  box.inputMode = "numeric";
  box.maxLength = 10;

  const next = window.sendMoney;
  window.sendMoney = () => {
    if (!/^\d{10}$/.test(box.value.trim())) {
      get("message").textContent = "Enter a 10-digit account number";
      return;
    }
    next();
  };
}
// Show account numbers instead of emails
{
  async function swap(element) {
    const match = element.textContent.match(/^(.*?(?:To|From|to) )(\S+@\S+)$/);
    if (!match) return;
    const found = await getDoc(doc(db, "emails", match[2]));
    if (found.exists()) element.textContent = match[1] + accountNumber(found.data().uid);
  }
  const fix = area => area.querySelectorAll("li div").forEach(swap);
  for (const id of ["recent", "all"]) {
    new MutationObserver(() => fix(get(id))).observe(get(id), { childList: true, subtree: true });
    fix(get(id));
  }
  new MutationObserver(() => swap(get("message"))).observe(get("message"), { childList: true });
}
// No pull-to-refresh
{
  const stop = document.createElement("style");
  stop.textContent = "*{overscroll-behavior-y:none}";
  document.head.append(stop);
}
// Log in again every time you leave the app
import { setPersistence, inMemoryPersistence } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
setPersistence(auth, inMemoryPersistence);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  document.querySelector("dialog")?.close("no");
  screen.style.display = "block";
  signOut(auth);
});
// Forgot password and 4-digit transaction PIN
import { sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
{
  const forgot = document.createElement("button");
  forgot.className = "plain";
  forgot.textContent = "Forgot password?";
  forgot.style.display = "block";
  forgot.onclick = async () => {
    const email = get("email").value.trim();
    if (!email) return say("Type your email first");
    try {
      await sendPasswordResetEmail(auth, email);
      say("If that email has an account, a reset link was sent. Check Spam too");
    } catch (e) { say("Could not send. Check the email and your internet"); }
  };
  get("signup").after(forgot);

  const ask = document.querySelector("dialog");
  const form = ask.querySelector("form");
  const label = document.createElement("p");
  const pin = document.createElement("input");
  pin.type = "password";
  pin.inputMode = "numeric";
  pin.maxLength = 4;
  form.prepend(label, pin);

  const forgotPin = document.createElement("button");
  forgotPin.type = "button";
  forgotPin.className = "plain";
  forgotPin.textContent = "Forgot PIN?";
  forgotPin.style.display = "block";
  form.append(forgotPin);

  const key = () => "pin:" + auth.currentUser.uid;
  async function hash(text) {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(auth.currentUser.uid + text));
    return Array.from(new Uint8Array(bytes)).join(",");
  }

  new MutationObserver(() => {
    if (!ask.open) return;
    pin.value = "";
    label.textContent = localStorage.getItem(key()) ? "Enter your PIN" : "Create a 4-digit PIN and remember it";
  }).observe(ask, { attributes: true, attributeFilter: ["open"] });

  const sendButton = form.querySelector(".main");
  sendButton.type = "button";
  sendButton.onclick = async () => {
    if (!/^\d{4}$/.test(pin.value)) return label.textContent = "Enter 4 numbers";
    const typed = await hash(pin.value);
    const saved = localStorage.getItem(key());
    if (saved && saved !== typed) return label.textContent = "Wrong PIN";
    localStorage.setItem(key(), typed);
    ask.close("yes");
  };

  // Forgot PIN: log in with your password again, then create a new one
  forgotPin.onclick = () => {
    localStorage.setItem("resetPin", auth.currentUser.uid);
    ask.close("no");
    signOut(auth);
  };
  onAuthStateChanged(auth, user => {
    if (user && localStorage.getItem("resetPin") === user.uid) {
      localStorage.removeItem("pin:" + user.uid);
      localStorage.removeItem("resetPin");
    }
  });
}
// Full wallet layout
import { updateProfile } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
{
  const make = (tag, html, cls) => {
    const e = document.createElement(tag);
    e.innerHTML = html;
    if (cls) e.className = cls;
    return e;
  };
  document.head.append(make("style", `
    .quick button{background:none;border:0;color:var(--ink);font-size:14px}
    .quick span,.grid span{display:flex;align-items:center;justify-content:center;width:56px;height:56px;margin:0 auto 6px;border-radius:50%;font-size:26px;background:var(--card)}
    .quick span{background:var(--green)}
    .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;border:1px solid var(--line);border-radius:20px;padding:16px 4px}
    .grid button{background:none;border:0;color:var(--ink);font-size:13px}
    h2 .small{float:right;font-size:14px;margin:0}
    li.in,li.out{display:grid;grid-template-columns:44px 1fr auto;column-gap:10px;align-items:center}
    li.in::before,li.out::before{grid-area:1/1/3/2;font-size:28px;content:"📤"}
    li.in::before{content:"📥"}
    li div{grid-area:1/2}
    li small{grid-area:2/2}
    li b{grid-area:1/3/3/4;font-size:15px}
    nav button[data-tab="send"]{display:none}`));

  const hello = make("p", "Hello");
  document.querySelector("header").prepend(hello);

  const icons = [["💸", "Transfer"], ["📥", "Receive"], ["🧾", "History"]];
  document.querySelectorAll(".quick button").forEach((b, i) => {
    b.innerHTML = `<span>${icons[i][0]}</span>${icons[i][1]}`;
  });

  const soon = make("p", "");
  const grid = make("div", "", "grid");
  for (const [icon, name] of [["📱", "Airtime"], ["📶", "Data"], ["💡", "Bills"], ["🏦", "Savings"]]) {
    const b = make("button", `<span>${icon}</span>${name}`);
    b.onclick = () => soon.textContent = name + ": coming soon";
    grid.append(b);
  }

  const title = get("recent").previousElementSibling;
  title.textContent = "Transactions";
  const all = make("button", "View All", "small");
  all.onclick = () => show("history");
  title.append(all);
  title.before(grid, soon);

  const me = make("section", `<h2>Me</h2>
    <input id="name" placeholder="Your name">
    <button class="main" id="saveName">Save name</button>
    <p id="about" style="white-space:pre-line"></p>`);
  me.id = "me";
  me.hidden = true;
  document.querySelector("main").append(me);
  me.append(out);

  const tab = make("button", "<span>👤</span>Me");
  tab.dataset.tab = "me";
  tab.onclick = () => show("me");
  document.querySelector("nav").append(tab);

  const oldShow = window.show;
  window.show = name => {
    oldShow(name);
    me.hidden = name !== "me";
  };

  const greet = user => {
    hello.textContent = "Hello, " + (user.displayName || "there");
    get("name").value = user.displayName || "";
    get("about").textContent = "Email: " + user.email + "\nAccount number: " + accountNumber(user.uid);
  };
  get("saveName").onclick = async () => {
    await updateProfile(auth.currentUser, { displayName: get("name").value.trim() });
    greet(auth.currentUser);
    get("saveName").textContent = "Saved!";
    setTimeout(() => get("saveName").textContent = "Save name", 1500);
  };
  onAuthStateChanged(auth, user => {
    if (user) greet(user);
    else show("home");
  });
}
// Show the receiver's name before sending
{
  const saveMyName = name => setDoc(doc(db, "names", auth.currentUser.uid), { name: name.trim().slice(0, 40) });
  onAuthStateChanged(auth, user => {
    if (user?.displayName) saveMyName(user.displayName);
  });
  get("saveName").addEventListener("click", () => saveMyName(get("name").value));

  const ask = document.querySelector("dialog");
  const text = ask.querySelector("p");
  const sendButton = ask.querySelector(".main");
  new MutationObserver(async () => {
    if (!ask.open) return;
    const number = get("receiver").value.trim();
    const money = naira(Number(get("amount").value));
    sendButton.disabled = true;
    text.textContent = "Checking account...";
    try {
      const found = await getDoc(doc(db, "accounts", number));
      if (!found.exists()) return text.textContent = "No wallet found for " + number;
      const person = await getDoc(doc(db, "names", found.data().uid));
      const name = person.exists() && person.data().name ? person.data().name : "Name not set";
      text.textContent = "Send " + money + " to " + name + " (" + number + ")?";
      sendButton.disabled = false;
    } catch (e) {
      text.textContent = "Could not check the account. Try again";
    }
  }).observe(ask, { attributes: true, attributeFilter: ["open"] });
}
