# ChatWave — WhatsApp-style messaging app

A full-stack real-time messaging app:
- **Backend:** Node.js + Express + Socket.io
- **Database:** Lightweight JSON file store (`data.json`) — zero native dependencies, so it runs anywhere, including Termux
- **Frontend:** Plain HTML/CSS/JS (no build step needed)

Features: register/login (JWT auth), contact list, 1-on-1 real-time chat, message history, online/offline presence, typing indicators, delivered/read receipts (✓ / ✓✓).

---

## Running on Termux (Android)

### 1. Install Termux
Install Termux from **F-Droid** (recommended — the Play Store version is outdated):
https://f-droid.org/packages/com.termux/

### 2. Update packages and install Node.js
Open Termux and run:
```bash
pkg update -y && pkg upgrade -y
pkg install -y nodejs-lts git
```
Verify install:
```bash
node -v
npm -v
```

### 3. Get the project onto your phone
**Option A — copy via storage** (if you downloaded the project zip to your phone):
```bash
termux-setup-storage
cd ~
unzip /sdcard/Download/whatsapp-clone.zip -d ~/
cd ~/whatsapp-clone
```

**Option B — clone from GitHub** (if you push this project to a repo first):
```bash
git clone https://github.com/<your-username>/whatsapp-clone.git
cd whatsapp-clone
```

### 4. Install dependencies
```bash
npm install
```
This installs Express, Socket.io, JWT, bcrypt (pure-JS version), etc. — all pure JavaScript, so this works without any extra build tools.

### 5. (Optional) Set your own JWT secret
Edit the `.env` file:
```bash
nano .env
```
Change `JWT_SECRET` to a long random string, then save (`Ctrl+O`, Enter, `Ctrl+X`).

### 6. Start the server
```bash
npm start
```
You should see:
```
✅ Server running at http://localhost:3000
```

### 7. Open the app
On the same phone, open a browser and go to:
```
http://localhost:3000
```

### 8. Use it from other devices on the same Wi-Fi
1. Find your phone's local IP address:
   ```bash
   ifconfig | grep -A1 wlan0
   ```
   (look for the `inet` address, e.g. `192.168.1.42`)
2. On another device connected to the **same Wi-Fi**, open:
   ```
   http://192.168.1.42:3000
   ```
3. Register a second account there and start chatting — messages sync in real time via Socket.io.

### 9. Keep it running in the background
Termux pauses background apps to save battery. To keep the server alive:
```bash
termux-wake-lock
```
Then start the server with `nohup` so it survives if you switch apps:
```bash
nohup npm start > server.log 2>&1 &
```
To stop it later:
```bash
pkill -f "node server.js"
```

### 10. (Optional) Access from outside your Wi-Fi
To let people outside your local network connect, use a tunnel like `cloudflared` or `ngrok`:
```bash
pkg install -y cloudflared
cloudflared tunnel --url http://localhost:3000
```
This prints a public `https://...trycloudflare.com` URL you can share temporarily.

---

## Running on a regular computer (Windows/Mac/Linux)

```bash
cd whatsapp-clone
npm install
npm start
```
Then open `http://localhost:3000` in your browser.

---

## Project structure
```
whatsapp-clone/
├── server.js          # Express + Socket.io server
├── db/store.js         # JSON file database
├── routes/             # REST API (auth, users, conversations, messages)
├── middleware/auth.js   # JWT auth
├── public/              # Frontend (HTML/CSS/JS)
├── .env                 # Config (port, JWT secret)
└── data.json            # Created automatically on first run
```

## Notes
- All data is stored in `data.json` in the project folder. Delete this file to reset the app.
- Passwords are hashed with bcrypt before storage.
- This is a starter/demo app — for production use, add HTTPS, rate limiting, and a proper database (e.g. PostgreSQL).
