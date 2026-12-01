English | [简体中文](./README_ZH.md)

# Kaggle Queue Monitor

A lightweight, zero-dependency Tampermonkey/Violentmonkey userscript for monitoring **Kaggle TPU & GPU queue ranks in real time**, estimating **remaining wait time (ETA)**, and sending **threshold or ready push notifications** across multiple notebooks.

---

## ✨ Features

- **Real-Time Rank Tracking**: Intercepts Kaggle session APIs and Firestore streams (plus active polling & DOM fallback) to show your live `#position` even when Kaggle's native modal isn't focused.
- **Multi-Instance Aggregation**: Monitor all queued and running notebooks from one draggable floating panel, synchronized across browser tabs via `localStorage`.
- **Smart ETA Estimation**: Estimates remaining queue time and clock arrival time using a weighted moving speed (**65% recent window + 35% overall average**) so sudden stalls or speed-ups are reflected accurately.
- **Tab Title Live Preview**: Displays the current queue rank and ETA right in the browser tab title (e.g. `[Queue #42 ~25m] Kaggle`).
- **Threshold & Ready Alerts**:
  - Local desktop notifications + Web Audio chime.
  - External push notifications when rank reaches your threshold (e.g., `<= 50`) **and** when the session enters `RUNNING`.
- **Bilingual UI (EN / 中文)**: Automatically detects browser language and provides a one-click `EN / 中` toggle in the panel header.

---

## 🚀 Installation

1. Install a userscript manager in your browser:
   - [Tampermonkey](https://www.tampermonkey.net/) (Chrome / Edge / Firefox / Safari)
   - [Violentmonkey](https://violentmonkey.github.io/) (Chrome / Edge / Firefox)
2. Click the one-click install link below (or open [`kaggle-queue-monitor.user.js`](./kaggle-queue-monitor.user.js) directly) and click **Install**:
   - 👉 **[Install Kaggle Queue Monitor (Raw)](https://raw.githubusercontent.com/mengxin896/kaggle-queue-monitor/main/kaggle-queue-monitor.user.js)**
3. Open any Kaggle Notebook (`/code/...`) and start a TPU or GPU session. The floating monitor panel will appear at the bottom-right corner.

---

## 🔔 Supported Push Channels

Click **Alerts** (`推送`) on the floating panel to configure:

| Channel | Target Field | Extra Field | Notes |
| --- | --- | --- | --- |
| **ntfy** | Topic name or full URL | — | Free, open-source, no account required for public topics |
| **Bark** | Bark push URL (`https://api.day.app/<key>`) | — | Instant iOS push notifications |
| **Resend** | Resend API Key (`re_...`) | Recipient email | Sends real emails via Resend API |
| **PushPlus** | PushPlus Token | Empty = WeChat, `mail` = Email | Popular WeChat / Email push service |
| **ServerChan** | ServerChan SendKey (`SCT...`) | — | WeChat push notifications |
| **Custom Webhook** | Webhook URL (`POST JSON`) | — | Built-in format support for **Discord**, **Slack**, Lark/Feishu, DingTalk, WeCom, IFTTT |

---

## 📊 How ETA Estimation Works

1. Every rank change is recorded with a timestamp in `posHistory` (up to 80 checkpoints, resetting automatically if the queue rank jumps backward significantly).
2. Once at least one rank improvement is observed, the script computes:
   - **Overall rate**: total positions moved since entering the queue divided by total elapsed time.
   - **Recent rate**: positions moved over a 3–20 minute trailing window.
   - **Blended rate**: `0.65 * recentRate + 0.35 * overallRate`.
3. If no progress is observed for over 10 minutes, the indicator marks the speed as **Slowed** in amber so you won't be misled by stale averages.

---

## 🔒 Privacy & Security

- **100% Local Storage**: All session states, Firestore auth tokens captured from your active Kaggle tab, and push credentials are stored strictly inside your own browser's `localStorage`.
- **No Third-Party Tracking**: The script never sends your Kaggle data or credentials to any developer-owned server.
- **Why `@connect *` is declared**: Tampermonkey requires `@connect` permissions for `GM_xmlhttpRequest` to bypass CORS when sending alerts. Using `@connect *` allows users to point **Custom Webhook**, **Bark**, or **ntfy** to self-hosted or arbitrary custom domains.

---

## ❓ FAQ

**Q: Why does it say "Estimating speed..." at the beginning?**  
A: ETA calculation requires observing at least one rank decrease (`#N -> #(N-1)`). As soon as the queue moves by 1 position, the ETA appears and becomes smoother after 3+ moves.

**Q: Why do background tabs sometimes update slower?**  
A: Modern browsers throttle JavaScript timers in hidden tabs. Clicking **Refresh** updates immediately, or keep one Kaggle tab in a non-minimized window for continuous 6-second polling.

**Q: Where are settings stored?**  
A: In `localStorage` under keys prefixed with `kaggle_queue_monitor_*`.

---

## 📄 License

[MIT License](./LICENSE)
