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

document.querySelector("#home .plain").style.display = "none";
const out = document.createElement("button");
out.className = "plain";
out.textContent = "Log out";
out.onclick = () => signOut(auth);
get("home").append(out);
get("receiver").type = "email";
get("receiver").placeholder = "Friend's email";

async function open(user) {
  const mine = doc(db, "users", user.uid), mail = doc(db, "emails", user.email);
  if (!(await getDoc(mine)).exists()) await setDoc(mine, { balance: 10000, lastTx: "" });
  if (!(await getDoc(mail)).exists()) await setDoc(mail, { uid: user.uid });

  stops.push(onSnapshot(mine, snap => {
    balance = snap.data().balance;
    draw();
    screen.style.display = "none";
  }));

  const list = query(collection(db, "transfers"), where("people", "array-contains", user.uid));
  stops.push(onSnapshot(list, snap => {
    records = snap.docs.map(d => d.data({ serverTimestamps: "estimate" }))
      .sort((a, b) => a.at.toMillis() - b.at.toMillis())
      .map(t => t.from === user.uid
        ? "Sent " + naira(t.amount) + " to " + t.toEmail
        : "Received " + naira(t.amount) + " from " + t.fromEmail);
    draw();
  }));
}

window.sendMoney = async () => {
  const me = auth.currentUser;
  const toEmail = get("receiver").value.trim().toLowerCase();
  const amount = Number(get("amount").value);
  const note = text => get("message").textContent = text;
  const button = document.querySelector("#send .main");
  if (!toEmail || toEmail.includes("/")) return note("Enter your friend's email");
  if (toEmail === me.email) return note("You can't send to yourself");
  if (!Number.isInteger(amount) || amount <= 0) return note("Enter a whole amount above 0");
  if (amount > balance) return note("Not enough money");

  button.disabled = true;
  note("Sending...");
  try {
    const friend = await getDoc(doc(db, "emails", toEmail));
    if (!friend.exists()) return note("No wallet uses that email");
    const to = friend.data().uid;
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
  screen.style.display = "block";
  if (!user) return say("");
  say("Opening your wallet...");
  open(user).catch(() => say("Could not open your wallet. Check your internet and reload"));
});
