# Setup Guide — Step by Step

This guide is for anyone who wants to run the CPQ Profitability Analyzer without a developer background.

---

## What you need

- A Windows PC (Mac instructions are the same except Step 1)
- Access to the corporate VPN
- Node.js installed (free, one-time setup — see Step 1)

---

## Step 1 — Install Node.js (one time only)

1. Go to **https://nodejs.org**
2. Click the **LTS** download button (the one labelled "Recommended for most users")
3. Run the installer — click Next through all the defaults
4. When it finishes, open **Command Prompt** (press `Win + R`, type `cmd`, press Enter)
5. Type `node --version` and press Enter — you should see something like `v20.11.0`

If you see a version number, Node.js is installed. Move to Step 2.

---

## Step 2 — Get the project files

Unzip the `cpq-profitability.zip` file into a folder on your computer, for example:

```
C:\Projects\cpq-profitability\
```

You should see these files inside:
```
README.md
SETUP.md          ← this file
package.json
start.js
proxy_server.js
environments.json
public\
  cpq.html
  callback.html
```

---

## Step 3 — Configure environments (one time only)

Open `environments.json` in any text editor (Notepad is fine).

You will see entries like:

```json
[
  {
    "name": "Integration (fall25)",
    "host": "int-fall25.comviva.com",
    "realm": "int-fall25",
    "clientId": "catalog-spa"
  }
]
```

Add or edit entries to match your actual Comviva environments. Each entry needs:

| Field | What it is | Example |
|---|---|---|
| `name` | Display name in the dropdown | `"Production"` |
| `host` | Server hostname | `"prod.comviva.com"` |
| `realm` | Keycloak realm name | `"prod"` |
| `clientId` | Keycloak client ID | `"catalog-spa"` |

Save the file when done.

---

## Step 4 — Install dependencies (one time only)

1. Open **Command Prompt**
2. Navigate to the project folder:
   ```
   cd C:\Projects\cpq-profitability
   ```
3. Run:
   ```
   npm install
   ```
4. Wait for it to finish (usually under 30 seconds)

---

## Step 5 — Start the server

Every time you want to use the tool:

1. Open **Command Prompt**
2. Navigate to the project folder:
   ```
   cd C:\Projects\cpq-profitability
   ```
3. Run:
   ```
   npm start
   ```
4. You will see:
   ```
   ================================================
    CPQ Profitability Analyzer  |  Proxy Server
   ================================================

   Environments loaded: 3
   Proxy running at http://localhost:8765
   Press Ctrl+C to stop.
   ```

Keep this window open while using the tool.

---

## Step 6 — Open in browser

Open **Chrome** or **Edge** and go to:

```
http://localhost:8765
```

---

## Step 7 — Sign in

1. Select your environment from the dropdown
2. Enter your **Keycloak username and password**
3. Click **Sign in with Keycloak**
4. Enter a **Quote ID** (e.g. `QU260326_52ac76f2`)
5. Click **Load ↵**

---

## Step 8 — Stop the server

When you are done, go back to the Command Prompt window and press **Ctrl + C**.

---

## Troubleshooting

**"npm is not recognized"**
Node.js is not installed correctly. Repeat Step 1, making sure to restart Command Prompt after installation.

**"Cannot connect" or page does not load**
Make sure you ran `npm start` and the terminal window is still open.

**"Login failed"**
- Check you are connected to the corporate VPN
- Check your username and password are correct for the selected environment

**Numbers show `—` or `⚠ Not in catalog`**
The cost for one or more products has not been configured in the pricing catalog. Enable the **"Estimate missing cost = Revenue"** toggle on the Overview tab — this will show 0% margin for those items as a signal to fix the catalog.

**"HTTP 401"**
Your session token has expired. Click **Sign out** and log in again.

---

## Changing the port

If port 8765 is already in use on your computer:

1. Open the `.env` file in the project folder (create it if it does not exist — copy from `.env.example`)
2. Change `PORT=8765` to any available port, e.g. `PORT=9000`
3. Restart the server (`Ctrl+C` then `npm start`)
4. Open `http://localhost:9000` in your browser
