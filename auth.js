import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

const auth = getAuth(initializeApp({
  apiKey: "AIzaSyAMeuwZb9YtHAeZbJ553Q5t3t-fQCn5RO4",
  authDomain: "my-wallet-c3518.firebaseapp.com",
  projectId: "my-wallet-c3518",
  appId: "1:44404085335:web:83cbd3b7d3eec55e7d8912"
}));

const screen = document.createElement("div");
screen.style.cssText = "position:fixed;inset:0;z-index:10;background:var(--bg);padding:60px 24px;overflow:auto";
screen.innerHTML = `
  <h1>My Wallet</h1>
  <input id="email" type="email" placeholder="Email">
  <input id="password" type="password" placeholder="Password (6 or more characters)">
  <button class="main" id="login">Log in</button>
  <button class="plain" id="signup">Create new account</button>
  <p id="authMessage" role="status">Please wait...</p>`;
document.body.append(screen);

const out = document.createElement("button");
out.className = "plain";
out.textContent = "Log out";
out.style.display = "block";
out.onclick = () => signOut(auth);
document.getElementById("home").append(out);

const say = text => document.getElementById("authMessage").textContent = text;

async function enter(action) {
  say("Please wait...");
  try {
    await action(auth, document.getElementById("email").value.trim(), document.getElementById("password").value);
    document.getElementById("password").value = "";
  } catch (error) {
    const messages = {
      "auth/invalid-email": "Enter a correct email address",
      "auth/email-already-in-use": "That email already has an account. Tap Log in",
      "auth/weak-password": "Use 6 or more characters",
      "auth/missing-password": "Enter your password",
      "auth/invalid-credential": "Wrong email or password"
    };
    say(messages[error.code] || "Could not connect. Try again");
  }
}
document.getElementById("login").onclick = () => enter(signInWithEmailAndPassword);
document.getElementById("signup").onclick = () => enter(createUserWithEmailAndPassword);

// Keeps a separate wallet for each account on this phone
function openWallet(id) {
  const owner = localStorage.getItem("owner");
  if (owner === id) return;
  localStorage.setItem("owner", id);
  if (!owner) return;
  for (const key of ["balanceNaira", "recordsNaira"]) {
    const old = localStorage.getItem(key);
    if (old !== null) localStorage.setItem(key + ":" + owner, old);
    const mine = localStorage.getItem(key + ":" + id);
    if (mine === null) localStorage.removeItem(key);
    else localStorage.setItem(key, mine);
  }
  location.reload();
}

onAuthStateChanged(auth, user => {
  if (user) openWallet(user.uid);
  screen.style.display = user ? "none" : "block";
  if (!user) say("");
});
