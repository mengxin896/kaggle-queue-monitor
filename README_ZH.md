[English](./README.md) | 简体中文

# Kaggle 排队实时排名监控助手

一个轻量、零依赖的油猴（Tampermonkey / Violentmonkey）脚本，用于在 Kaggle 网页版**实时监控多个 TPU / GPU 实例的排队名次**、**智能预估剩余排队时间（ETA）**，并在排队到达指定阈值或进入运行状态时自动发送**多渠道外部推送提醒**。

---

## ✨ 核心功能

- **多途径实时捕获排名**：拦截 Kaggle 会话接口与 Firestore 实时数据流（配合主动轮询与页面 DOM 精准提取兜底），无需死盯弹窗即可看到实时 `#名次`。
- **多实例聚合监控**：在右下角可拖拽悬浮面板中统一展示账号下所有排队/运行中的 Notebook，并通过 `localStorage` 实现多标签页状态同步。
- **智能平滑预估耗时（ETA）**：结合 **65% 近期窗口速度 + 35% 全局平均速度** 估算剩余等待时间与预计就绪时刻；若队列长时间停滞，速率会自然衰减并提示“放缓”。
- **标签页标题动态提示**：在浏览器标签页直接显示当前排队名次与预估耗时（如 `[排队 #42 约25分] Kaggle`）。
- **阈值提前提醒 + 就绪提醒**：
  - 本地桌面弹窗通知 + 提示音。
  - 支持设置提前阈值（如 `排名 ≤ 50`）与正式 `RUNNING` 双阶段自动推送。
- **中英双语自适应**：默认按浏览器语言自动切换中/英文界面，也支持点击面板右上角 `EN / 中` 按钮一键切换。

---

## 🚀 安装方法

1. 在浏览器中安装用户脚本管理器：
   - [Tampermonkey（篡改猴）](https://www.tampermonkey.net/)（Chrome / Edge / Firefox / Safari）
   - [Violentmonkey（暴力猴）](https://violentmonkey.github.io/)（Chrome / Edge / Firefox）
2. 点击下方一键安装链接（或直接打开本仓库中的 [`kaggle-queue-monitor.user.js`](./kaggle-queue-monitor.user.js)），在脚本管理器中点击 **安装**：
   - 👉 **[一键安装 Kaggle Queue Monitor（Raw 直链）](https://raw.githubusercontent.com/mengxin896/kaggle-queue-monitor/main/kaggle-queue-monitor.user.js)**
3. 打开任意 Kaggle Notebook 页面（`/code/...`）并启动 TPU 或 GPU 会话，右下角会自动出现悬浮监控面板。

---

## 🔔 支持的推送渠道

点击悬浮面板顶部的 **推送**（`Alerts`）按钮即可配置：

| 渠道 | 目标字段 | 附加字段 | 说明 |
| --- | --- | --- | --- |
| **PushPlus** | PushPlus Token | 留空发微信；填 `mail` 发绑定邮箱 | 国内微信/邮件推送非常方便 |
| **Resend** | Resend API Key (`re_...`) | 收件人邮箱 | 直接发送真实邮件通知 |
| **Server酱** | SendKey (`SCT...`) | — | 微信推送通知 |
| **Bark** | Bark 推送地址 (`https://api.day.app/你的Key`) | — | iPhone / iOS 原生极速推送 |
| **ntfy** | 频道名或完整 URL | — | 免费开源跨平台推送，公共频道免注册 |
| **自定义 Webhook** | Webhook URL (`POST JSON`) | — | 已内置适配 **Discord**、**Slack**，同时兼容飞书、钉钉、企业微信、IFTTT 等 |

---

## 📊 预估排队耗时（ETA）原理

1. 脚本会为每个排队中的实例记录名次变化轨迹 `posHistory`（最多保留 80 个采样点；若检测到名次异常大幅倒退会自动重置）。
2. 当观测到名次至少前进 1 名后，开始计算：
   - **全局平均速率**：入队以来累计前进名次 ÷ 总耗时。
   - **近期窗口速率**：优先取 3~20 分钟内的近期变化速率。
   - **加权融合速率**：`0.65 × 近期速率 + 0.35 × 全局速率`。
3. 若连续超过 10 分钟未前进，面板会以黄色标注 **放缓** 并持续衰减速率，避免给出失真的乐观预估。

---

## 🔒 隐私与安全说明

- **纯本地存储**：所有实例状态、从当前 Kaggle 会话提取的鉴权信息以及你的推送 Token/Webhook 均仅保存在你自己的浏览器 `localStorage` 中。
- **无任何第三方统计或中转服务器**：脚本不会向作者或任何第三方服务器上报你的账号信息。
- **关于 `@connect *` 权限**：油猴脚本使用 `GM_xmlhttpRequest` 发送外部推送时必须声明允许跨域的目标域名；配置 `@connect *` 是为了让用户能自由填写自建 Bark、ntfy 或任意企业内部/自定义 Webhook 地址。

---

## ❓ 常见问题

**Q：刚入队时为什么显示“正在测速估算...”？**  
A：因为需要至少观测到 1 次名次前进（例如 `#300 → #299`）才能计算出推进速度；当累计前进 3 名以上时预估会更稳定。

**Q：浏览器切到后台后刷新变慢怎么办？**  
A：浏览器会对后台标签页的定时器降频。你可以随时点击面板上的 **刷新** 立即同步，或将任一 Kaggle 标签页放在未最小化的窗口中。

**Q：配置保存在哪里？**  
A：保存在浏览器的 `localStorage` 中（键名前缀为 `kaggle_queue_monitor_*`）。

---

## 📄 开源协议

[MIT License](./LICENSE)
