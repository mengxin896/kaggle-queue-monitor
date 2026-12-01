// ==UserScript==
// @name         Kaggle Queue Monitor (Multi-Instance + Push Alerts + ETA)
// @name:zh-CN   Kaggle 排队实时排名监控助手（多实例 + 推送提醒 + 预估耗时版）
// @namespace    https://www.kaggle.com/
// @version      1.7.1
// @description  Real-time multi-instance TPU/GPU queue rank monitor with ETA estimation and threshold/ready push alerts (PushPlus, ServerChan, Bark, ntfy, Resend, Discord/Slack/Webhook) for Kaggle.
// @description:zh-CN 在 Kaggle 网页版常驻监控多个 TPU/GPU 排队实例的实时排名、进度与预估排队耗时，支持排队到达指定名次（如50）或运行就绪时自动发送微信/邮件/Bark/ntfy/Discord/Webhook推送提醒
// @author       Nainai
// @license      MIT
// @match        https://www.kaggle.com/*
// @match        https://kaggle.com/*
// @match        https://*.kaggle.net/*
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @connect      *
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  const win = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const IS_TOP = win.top === win.self;
  const MSG_TYPE = '__KQM_BRIDGE_V2__';

  // ==================== 配置项 ====================
  const POLL_INTERVAL_MS = 6000;
  const STORAGE_KEY_INSTANCES = 'kaggle_queue_monitor_instances_v3';
  const STORAGE_KEY_FS_CFG = 'kaggle_queue_monitor_fs_cfg_v1';
  const STORAGE_KEY_PUSH_CFG = 'kaggle_queue_monitor_push_cfg_v1';
  const STORAGE_KEY_UI_CFG = 'kaggle_queue_monitor_ui_cfg_v1';
  const MAX_DEBUG_LOGS = 25;
  const MAX_POS_HISTORY = 80;

  const POS_KEYS = [
    'queueposition', 'positioninqueue', 'queuerank', 'placeinqueue',
    'queueindex', 'rankinqueue', 'tpuqueueposition', 'gpuqueueposition',
    'waitposition', 'lineposition', 'waitlistposition', 'queuedepth',
    'aheadofyou', 'numahead'
  ];
  const TOTAL_KEYS = [
    'queuelength', 'queuesize', 'totalinqueue', 'queuetotal', 'queuecount'
  ];
  const STATUS_KEYS = [
    'sessionstatus', 'kernelstatus', 'status', 'state', 'runstatus', 'vmstatus'
  ];

  // ==================== 中英双语字典 ====================
  const I18N = {
    zh: {
      panelTitle: 'Kaggle 排队监控',
      monitoring: '监听中',
      queuedCount: '排队 {n}',
      runningCount: '运行 {n}',
      alertsBtn: '推送',
      alertsBtnEnabled: '推送≤{n}',
      alertsTitle: '推送提醒设置',
      refreshBtn: '刷新',
      refreshTitle: '立即刷新全部实例',
      toggleTitle: '折叠/展开',
      langSwitchBtn: 'EN',
      langSwitchTitle: 'Switch to English',
      clearDoneBtn: '清理已结束',
      clearAllBtn: '清空列表',
      copyDebugBtn: '复制调试',
      emptyHint: '暂未捕获到活跃或排队实例，点“刷新”即可拉取当前账号所有会话',
      statusRunning: '运行中',
      statusQueued: '排队中',
      removeInstanceTitle: '移除此实例',
      readyText: '已就绪',
      allocatedText: '已分配算力',
      totalWaitedLabel: '共排队 {duration}',
      startMovedLabel: '起点 #{start} · 进{moved}',
      startOnlyLabel: '起点 #{start}',
      etaEstimating: '正在测速估算...',
      etaStalled: '队列暂未前进...',
      etaPrefix: '⏱ 预计{approx}{duration}{clock}',
      etaApprox: '约',
      etaSlowedRate: '放缓 · {rate}',
      waitedShort: '已等{duration}',
      justQueued: '刚入队',
      discoveredFallback: '已发现',
      firestoreDirect: 'Firestore直连',
      logsCount: '日志:{n}',
      sourceFirestoreRealtime: 'Firestore实时',
      sourceManualCheck: '手动直查',
      sourceFirestorePoll: 'Firestore轮询',
      sourceDomExtract: '页面精准提取',
      durLess1mCompact: '<1分',
      durLess1mFull: '不到1分钟',
      durMinCompact: '{m}分',
      durMinFull: '{m}分钟',
      durHourMinCompact: '{h}时{m}分',
      durHourCompact: '{h}小时',
      durHourMinFull: '{h}小时{m}分',
      durHourFull: '{h}小时',
      durOver72h: '>72小时',
      clockNextDay: '次日{hm}',
      ratePosPerMin: '{val}名/分',
      rateHourPerPos: '{val}时/名',
      rateMinPerPos: '{val}分/名',
      tabRunning: '[运行中] {base}',
      tabSingleQueued: '[排队 #{pos}{eta}] {base}',
      tabCurrentQueued: '[本页#{pos}{eta} · 共{total}个排队] {base}',
      tabMultiQueued: '[{total}个排队 最前#{pos}{eta}] {base}',
      tabEtaTag: ' 约{duration}',
      enableExternalPush: '启用外部推送',
      rankThresholdLabel: '排名 ≤',
      pushChannelLabel: '推送渠道',
      chPushplus: 'PushPlus（微信 / 邮箱推送）',
      chResend: 'Resend（直接发真实邮件）',
      chServerchan: 'Server酱（微信推送）',
      chBark: 'Bark（iPhone 推送）',
      chNtfy: 'ntfy（免费跨平台推送）',
      chWebhook: '自定义 Webhook（Discord/Slack/飞书/钉钉等）',
      lblPushplusTarget: 'PushPlus Token',
      phPushplusTarget: '填入 PushPlus 官网获取的 Token',
      lblPushplusExtra: '发送通道（留空发微信，填 mail 发绑定邮箱）',
      phPushplusExtra: '留空=微信，填 mail=发邮件',
      lblResendTarget: 'Resend API Key (re_...)',
      phResendTarget: 're_xxxxxxxxxxxx',
      lblResendExtra: '收件人邮箱',
      phResendExtra: 'yourname@example.com',
      lblServerchanTarget: 'Server酱 SendKey',
      phServerchanTarget: 'SCTxxxxxxxxx',
      lblBarkTarget: 'Bark 推送地址',
      phBarkTarget: 'https://api.day.app/你的Key',
      lblNtfyTarget: 'ntfy 频道名或完整 URL',
      phNtfyTarget: 'my-kaggle-queue-123',
      lblWebhookTarget: 'Webhook URL (POST JSON)',
      phWebhookTarget: 'https://discord.com/api/webhooks/... 或其他 URL',
      saveCfgBtn: '保存配置',
      testPushBtn: '发送测试推送',
      hintSaved: '推送配置已保存（排名 ≤ {n} 时提醒）',
      testPushTitle: 'Kaggle 监控测试通知',
      testPushBody: '恭喜！推送通道 ({channel}) 配置成功啦，排名 ≤ {threshold} 时会自动提醒你喵~',
      hintCopied: '已复制 {count} 个实例与 {logs} 条日志',
      hintLoggedToConsole: '已输出到 F12 控制台',
      errMissingTarget: '错误：请先填写 Token / Webhook URL',
      errMissingEmail: '错误：Resend 邮件模式需要填写收件人邮箱',
      errNetFail: '网络请求失败 ({detail})',
      errTimeout: '请求超时(15s)',
      pushSending: '正在通过 {channel} 发送测试推送...',
      pushSuccess: '发送成功 (HTTP {status})',
      pushFail: '发送失败 (HTTP {status}): {preview}',
      pushSendErr: '发送报错：{msg}',
      alertThresholdTitle: 'Kaggle 排队快到了：#{pos} ({name})',
      alertThresholdEta: '\n预估还需：约 {duration}{clock}',
      alertThresholdClock: '（预计 {clock} 就绪）',
      alertThresholdBody: '实例「{name}」{acc} 当前已排到第 #{pos} 名（已达到设定阈值 <= {threshold}）！{etaLine}\n页面地址：{url}\n时间：{time}',
      alertRunningTitle: 'Kaggle 已就绪：{name}',
      alertRunningWaited: '\n本次排队耗时：{duration}',
      alertRunningBody: '实例「{name}」{acc} 已分配算力并进入 RUNNING 状态，快回来看一眼吧！{waitedInfo}\n页面地址：{url}\n时间：{time}'
    },
    en: {
      panelTitle: 'Kaggle Queue Monitor',
      monitoring: 'Monitoring',
      queuedCount: 'Queued {n}',
      runningCount: 'Running {n}',
      alertsBtn: 'Alerts',
      alertsBtnEnabled: 'Alerts≤{n}',
      alertsTitle: 'Push Notification Settings',
      refreshBtn: 'Refresh',
      refreshTitle: 'Refresh all instances now',
      toggleTitle: 'Collapse / Expand',
      langSwitchBtn: '中',
      langSwitchTitle: '切换到中文',
      clearDoneBtn: 'Clear Ended',
      clearAllBtn: 'Clear All',
      copyDebugBtn: 'Copy Debug',
      emptyHint: 'No active or queued sessions captured yet. Click "Refresh" to fetch current sessions.',
      statusRunning: 'Running',
      statusQueued: 'Queued',
      removeInstanceTitle: 'Remove this instance',
      readyText: 'Ready',
      allocatedText: 'Allocated',
      totalWaitedLabel: 'Waited {duration}',
      startMovedLabel: 'Start #{start} · -{moved}',
      startOnlyLabel: 'Start #{start}',
      etaEstimating: 'Estimating speed...',
      etaStalled: 'Queue stalled...',
      etaPrefix: '⏱ ETA {approx}{duration}{clock}',
      etaApprox: '~',
      etaSlowedRate: 'Slowed · {rate}',
      waitedShort: 'Waited {duration}',
      justQueued: 'Just queued',
      discoveredFallback: 'Detected',
      firestoreDirect: 'Firestore Direct',
      logsCount: 'Logs:{n}',
      sourceFirestoreRealtime: 'Firestore Live',
      sourceManualCheck: 'Manual Poll',
      sourceFirestorePoll: 'Firestore Poll',
      sourceDomExtract: 'DOM Extract',
      durLess1mCompact: '<1m',
      durLess1mFull: '<1 min',
      durMinCompact: '{m}m',
      durMinFull: '{m} min',
      durHourMinCompact: '{h}h{m}m',
      durHourCompact: '{h}h',
      durHourMinFull: '{h}h {m}m',
      durHourFull: '{h}h',
      durOver72h: '>72h',
      clockNextDay: 'Next day {hm}',
      ratePosPerMin: '{val} pos/min',
      rateHourPerPos: '{val} h/pos',
      rateMinPerPos: '{val} min/pos',
      tabRunning: '[Running] {base}',
      tabSingleQueued: '[Queue #{pos}{eta}] {base}',
      tabCurrentQueued: '[Here#{pos}{eta} · {total} queued] {base}',
      tabMultiQueued: '[{total} queued · Best#{pos}{eta}] {base}',
      tabEtaTag: ' ~{duration}',
      enableExternalPush: 'Enable External Push',
      rankThresholdLabel: 'Rank ≤',
      pushChannelLabel: 'Push Channel',
      chPushplus: 'PushPlus (WeChat / Email)',
      chResend: 'Resend (Direct Email)',
      chServerchan: 'ServerChan (WeChat)',
      chBark: 'Bark (iOS Push)',
      chNtfy: 'ntfy (Free Cross-Platform)',
      chWebhook: 'Custom Webhook (Discord / Slack / Lark / etc.)',
      lblPushplusTarget: 'PushPlus Token',
      phPushplusTarget: 'Enter your PushPlus Token',
      lblPushplusExtra: 'Channel (empty = WeChat, "mail" = Email)',
      phPushplusExtra: 'Empty = WeChat, mail = Email',
      lblResendTarget: 'Resend API Key (re_...)',
      phResendTarget: 're_xxxxxxxxxxxx',
      lblResendExtra: 'Recipient Email',
      phResendExtra: 'yourname@example.com',
      lblServerchanTarget: 'ServerChan SendKey',
      phServerchanTarget: 'SCTxxxxxxxxx',
      lblBarkTarget: 'Bark Push URL',
      phBarkTarget: 'https://api.day.app/your_key',
      lblNtfyTarget: 'ntfy Topic or Full URL',
      phNtfyTarget: 'my-kaggle-queue-123',
      lblWebhookTarget: 'Webhook URL (POST JSON)',
      phWebhookTarget: 'https://discord.com/api/webhooks/... or custom URL',
      saveCfgBtn: 'Save Config',
      testPushBtn: 'Send Test Push',
      hintSaved: 'Push settings saved (alert when rank ≤ {n})',
      testPushTitle: 'Kaggle Monitor Test Alert',
      testPushBody: 'Awesome! Channel ({channel}) is working. You will be notified when queue rank ≤ {threshold}.',
      hintCopied: 'Copied {count} instance(s) and {logs} log(s)',
      hintLoggedToConsole: 'Dumped to DevTools Console (F12)',
      errMissingTarget: 'Error: Please enter a Token / Webhook URL first',
      errMissingEmail: 'Error: Recipient email is required for Resend',
      errNetFail: 'Network error ({detail})',
      errTimeout: 'Request timeout (15s)',
      pushSending: 'Sending test push via {channel}...',
      pushSuccess: 'Sent successfully (HTTP {status})',
      pushFail: 'Send failed (HTTP {status}): {preview}',
      pushSendErr: 'Send error: {msg}',
      alertThresholdTitle: 'Kaggle Queue Almost Ready: #{pos} ({name})',
      alertThresholdEta: '\nEstimated wait: ~{duration}{clock}',
      alertThresholdClock: ' (ETA {clock})',
      alertThresholdBody: 'Instance "{name}"{acc} has reached queue rank #{pos} (threshold <= {threshold})!{etaLine}\nURL: {url}\nTime: {time}',
      alertRunningTitle: 'Kaggle Session Ready: {name}',
      alertRunningWaited: '\nTotal queue time: {duration}',
      alertRunningBody: 'Instance "{name}"{acc} has been allocated and is now RUNNING!{waitedInfo}\nURL: {url}\nTime: {time}'
    }
  };

  // ==================== 网络拦截（挂在页面主环境 win 上） ====================
  function looksInterestingUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return /firestore\.googleapis\.com|\/api\/i\/kernels\.KernelsService\/(ListKernelSessions|CreateKernelSession|CancelKernelSession|UpdateUserKernelFirestoreAuth|GetKernelSession)/i.test(url);
  }

  function sendToTop(payload) {
    if (IS_TOP) {
      handleBridgeMessage(payload);
    } else {
      try {
        win.top.postMessage({ type: MSG_TYPE, ...payload }, '*');
      } catch (_) {}
    }
  }

  async function tapFetchResponse(url, reqMeta, resp) {
    const isFirestore = /firestore\.googleapis\.com/i.test(url);
    try {
      const cloned = resp.clone();
      if (isFirestore && cloned.body && cloned.body.getReader) {
        const reader = cloned.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buf = '';
        while (true) {
          const { done, value } = await reader.read();
          if (value) {
            buf += decoder.decode(value, { stream: true });
            if (buf.length > 0) {
              sendToTop({ kind: 'firestore_chunk', url, text: buf });
              buf = buf.length > 8192 ? buf.slice(-2048) : '';
            }
          }
          if (done) break;
        }
        return;
      }
      const text = await cloned.text();
      sendToTop({
        kind: isFirestore ? 'firestore_chunk' : 'api_json',
        url,
        reqMeta,
        text
      });
    } catch (_) {}
  }

  const origFetch = win.fetch;
  if (typeof origFetch === 'function') {
    win.fetch = async function (...args) {
      const [input, init] = args;
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const method = (init && init.method) || (typeof input === 'object' && input && input.method) || 'GET';
      const body = (init && typeof init.body === 'string') ? init.body : null;

      const resp = await origFetch.apply(this, args);
      if (looksInterestingUrl(url)) {
        tapFetchResponse(url, { url, method, body }, resp);
      }
      return resp;
    };
  }

  const origXhrOpen = win.XMLHttpRequest.prototype.open;
  const origXhrSend = win.XMLHttpRequest.prototype.send;
  win.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__kqm_meta = { method, url: String(url || ''), lastLen: 0 };
    return origXhrOpen.call(this, method, url, ...rest);
  };
  win.XMLHttpRequest.prototype.send = function (body) {
    if (this.__kqm_meta && looksInterestingUrl(this.__kqm_meta.url)) {
      const meta = this.__kqm_meta;
      meta.body = typeof body === 'string' ? body : null;
      const isFirestore = /firestore\.googleapis\.com/i.test(meta.url);

      if (isFirestore) {
        this.addEventListener('progress', () => {
          try {
            const full = this.responseText || '';
            if (full.length > meta.lastLen) {
              const chunk = full.slice(Math.max(0, meta.lastLen - 512));
              meta.lastLen = full.length;
              sendToTop({ kind: 'firestore_chunk', url: meta.url, text: chunk });
            }
          } catch (_) {}
        });
      }
      this.addEventListener('load', () => {
        try {
          sendToTop({
            kind: isFirestore ? 'firestore_chunk' : 'api_json',
            url: meta.url,
            reqMeta: { url: meta.url, method: meta.method, body: meta.body },
            text: this.responseText || ''
          });
        } catch (_) {}
      });
    }
    return origXhrSend.call(this, body);
  };

  if (!IS_TOP) return;

  console.log('[Kaggle Queue Monitor] v1.7.1 initialized:', location.href);

  // ==================== 状态管理（仅顶层窗口） ====================
  let baseTitle = document.title || 'Kaggle';
  let pollTimer = null;
  let guardTimer = null;
  let audioCtx = null;
  let hintText = '';
  let lastPushStatusText = '';
  let lastPushResult = null;
  let debugLogs = [];
  let showSettings = false;

  let instances = loadJson(STORAGE_KEY_INSTANCES, {});
  let fsCfg = loadJson(STORAGE_KEY_FS_CFG, {
    firebaseIdToken: null,
    tokenSavedAt: 0,
    docPathTemplate: null,
    sessionIdToRunId: {}
  });
  let pushCfg = loadJson(STORAGE_KEY_PUSH_CFG, {
    enabled: false,
    threshold: 50,        // 排队 <= 50 时触发推送（0 表示关闭提前提醒）
    notifyOnRunning: true,
    channel: 'pushplus',  // pushplus | serverchan | bark | ntfy | resend | webhook
    target: '',           // Token / SendKey / URL / Resend API Key
    extraEmail: ''        // Resend 收件邮箱（或 PushPlus 通道选 mail）
  });
  let uiCfg = loadJson(STORAGE_KEY_UI_CFG, {
    lang: 'auto'          // auto | zh | en
  });

  function getLang() {
    if (uiCfg.lang === 'zh' || uiCfg.lang === 'en') return uiCfg.lang;
    const navLang = (navigator.language || navigator.userLanguage || '').toLowerCase();
    return navLang.startsWith('zh') ? 'zh' : 'en';
  }

  function t(key, vars = {}) {
    const lang = getLang();
    const dict = I18N[lang] || I18N.en;
    let str = dict[key] !== undefined ? dict[key] : (I18N.en[key] !== undefined ? I18N.en[key] : key);
    for (const [k, v] of Object.entries(vars)) {
      str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v ?? ''));
    }
    return str;
  }

  function formatSourceLabel(src) {
    if (!src) return t('discoveredFallback');
    const lang = getLang();
    if (I18N[lang] && I18N[lang][src] !== undefined) {
      return I18N[lang][src];
    }
    return src;
  }

  win.addEventListener('message', (ev) => {
    const d = ev.data;
    if (d && d.type === MSG_TYPE) {
      handleBridgeMessage(d);
    }
  });

  win.addEventListener('storage', (ev) => {
    if (ev.key === STORAGE_KEY_INSTANCES && ev.newValue) {
      try {
        instances = JSON.parse(ev.newValue);
        renderUI();
        updateTabTitle();
      } catch (_) {}
    } else if (ev.key === STORAGE_KEY_FS_CFG && ev.newValue) {
      try {
        fsCfg = JSON.parse(ev.newValue);
      } catch (_) {}
    } else if (ev.key === STORAGE_KEY_PUSH_CFG && ev.newValue) {
      try {
        pushCfg = JSON.parse(ev.newValue);
      } catch (_) {}
    } else if (ev.key === STORAGE_KEY_UI_CFG && ev.newValue) {
      try {
        uiCfg = Object.assign({ lang: 'auto' }, JSON.parse(ev.newValue));
        refreshPanelLanguage();
        renderUI();
        updateTabTitle();
      } catch (_) {}
    }
  });

  function getPageKey() {
    const m = location.pathname.match(/^\/code\/[^/]+\/[^/]+/);
    return m ? m[0] : '';
  }

  function getPageSlugName() {
    const pk = getPageKey();
    if (!pk) return '';
    const parts = pk.split('/');
    return parts[parts.length - 1] || pk;
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? Object.assign({}, fallback, JSON.parse(raw)) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveInstances() {
    try {
      localStorage.setItem(STORAGE_KEY_INSTANCES, JSON.stringify(instances));
    } catch (_) {}
  }

  function saveFsCfg() {
    try {
      localStorage.setItem(STORAGE_KEY_FS_CFG, JSON.stringify(fsCfg));
    } catch (_) {}
  }

  function savePushCfg() {
    try {
      localStorage.setItem(STORAGE_KEY_PUSH_CFG, JSON.stringify(pushCfg));
    } catch (_) {}
  }

  function saveUiCfg() {
    try {
      localStorage.setItem(STORAGE_KEY_UI_CFG, JSON.stringify(uiCfg));
    } catch (_) {}
  }

  function getCookie(name) {
    const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  }

  function formatTime(d) {
    return d.toTimeString().slice(0, 8);
  }

  function formatDuration(ms, compact = false) {
    if (!Number.isFinite(ms) || ms < 0) return '--';
    const totalSec = Math.round(ms / 1000);
    if (totalSec < 60) {
      return t(compact ? 'durLess1mCompact' : 'durLess1mFull');
    }
    const totalMin = Math.round(ms / 60000);
    if (totalMin < 60) {
      return t(compact ? 'durMinCompact' : 'durMinFull', { m: totalMin });
    }
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h >= 72) {
      return t('durOver72h');
    }
    if (compact) {
      return m > 0 ? t('durHourMinCompact', { h, m }) : t('durHourCompact', { h });
    }
    return m > 0 ? t('durHourMinFull', { h, m }) : t('durHourFull', { h });
  }

  function formatClockHM(ts) {
    const now = new Date();
    const target = new Date(ts);
    const hh = String(target.getHours()).padStart(2, '0');
    const mm = String(target.getMinutes()).padStart(2, '0');
    const hm = `${hh}:${mm}`;
    const dayDiff = Math.floor(
      (new Date(target.getFullYear(), target.getMonth(), target.getDate()) -
        new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000
    );
    if (dayDiff === 0) return hm;
    if (dayDiff === 1) return t('clockNextDay', { hm });
    return `${target.getMonth() + 1}/${target.getDate()} ${hm}`;
  }

  function formatRate(ratePerMin) {
    if (!Number.isFinite(ratePerMin) || ratePerMin <= 0) return '';
    if (ratePerMin >= 1) {
      return t('ratePosPerMin', { val: ratePerMin.toFixed(1) });
    }
    const minPerPos = 1 / ratePerMin;
    if (minPerPos >= 60) {
      return t('rateHourPerPos', { val: (minPerPos / 60).toFixed(1) });
    }
    return t('rateMinPerPos', { val: minPerPos.toFixed(1) });
  }

  // ==================== 排队时间预估引擎 ====================
  function estimateQueueEta(inst, now = Date.now()) {
    const st = inst.status || '';
    const isQueued = /QUEUED|WAITING|PENDING|ALLOCAT|STARTING/.test(st);
    if (!isQueued || inst.position === null || inst.position <= 0) {
      return null;
    }

    const hist = Array.isArray(inst.posHistory) ? inst.posHistory : [];
    const firstTs = inst.firstQueuedAt || (hist[0] ? hist[0].t : inst.updatedAt || now);
    const elapsedMs = Math.max(0, now - firstTs);
    const waitedText = elapsedMs >= 15000
      ? t('waitedShort', { duration: formatDuration(elapsedMs, true) })
      : t('justQueued');

    // 尚未观测到有效前进
    if (hist.length < 2 || hist[0].pos <= inst.position) {
      return {
        ready: false,
        waitedText,
        label: t('etaEstimating')
      };
    }

    const firstAnchor = hist[0];
    const totalMoved = firstAnchor.pos - inst.position;
    const totalDtMs = Math.max(now - firstAnchor.t, 15000);
    const overallRate = totalMoved / (totalDtMs / 60000);

    // 优先寻找 3~20 分钟内的近期锚点，兼顾灵敏度与抗抖动
    let recentAnchor = null;
    for (let i = 0; i < hist.length; i++) {
      const p = hist[i];
      const age = now - p.t;
      if (p.pos > inst.position && age >= 3 * 60 * 1000 && age <= 20 * 60 * 1000) {
        recentAnchor = p;
        break;
      }
    }
    if (!recentAnchor) {
      for (let i = hist.length - 1; i >= 0; i--) {
        const p = hist[i];
        const age = now - p.t;
        if (p.pos > inst.position && age >= 60 * 1000) {
          recentAnchor = p;
          break;
        }
      }
    }

    let rate = overallRate;
    if (recentAnchor && recentAnchor !== firstAnchor) {
      const recentDtMs = Math.max(now - recentAnchor.t, 15000);
      const recentRate = (recentAnchor.pos - inst.position) / (recentDtMs / 60000);
      if (recentRate > 0) {
        rate = recentRate * 0.65 + overallRate * 0.35;
      }
    }

    if (!Number.isFinite(rate) || rate <= 0) {
      return {
        ready: false,
        waitedText,
        label: t('etaStalled')
      };
    }

    const etaMs = (inst.position / rate) * 60000;
    const lastChange = hist[hist.length - 1];
    const stalled = lastChange ? (now - lastChange.t > 10 * 60 * 1000) : false;
    const isRough = totalMoved < 3 || (now - firstAnchor.t) < 90000;

    return {
      ready: true,
      etaMs,
      expectedAt: now + etaMs,
      ratePerMin: rate,
      isRough,
      stalled,
      waitedText,
      durationText: formatDuration(etaMs, false),
      shortText: formatDuration(etaMs, true),
      clockText: etaMs < 72 * 3600000 ? formatClockHM(now + etaMs) : '',
      rateText: formatRate(rate)
    };
  }

  function pushDebugLog(entry) {
    debugLogs.unshift({ time: formatTime(new Date()), ...entry });
    if (debugLogs.length > MAX_DEBUG_LOGS) debugLogs.length = MAX_DEBUG_LOGS;
  }

  // ==================== 外部推送发送引擎（支持绕过 CORS） ====================
  function gmRequest(opts) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest === 'function') {
        GM_xmlhttpRequest({
          method: opts.method || 'POST',
          url: opts.url,
          headers: opts.headers || {},
          data: opts.data,
          timeout: 15000,
          onload: (r) => resolve({ ok: r.status >= 200 && r.status < 300, status: r.status, text: r.responseText }),
          onerror: (e) => {
            const detail = (e && (e.error || e.statusText || e.message)) || `status=${e && e.status}`;
            reject(new Error(t('errNetFail', { detail })));
          },
          ontimeout: () => reject(new Error(t('errTimeout')))
        });
      } else {
        origFetch.call(win, opts.url, {
          method: opts.method || 'POST',
          headers: opts.headers || {},
          body: opts.data
        }).then(async (r) => resolve({ ok: r.ok, status: r.status, text: await r.text() }))
          .catch(reject);
      }
    });
  }

  async function sendExternalPush(title, content, isTest = false) {
    if (!isTest && !pushCfg.enabled) return { skipped: true };
    const target = (pushCfg.target || '').trim();
    if (!target) {
      lastPushStatusText = t('errMissingTarget');
      renderUI();
      return { ok: false, error: 'missing target' };
    }

    const ch = pushCfg.channel || 'pushplus';
    let reqOpts;

    if (ch === 'pushplus') {
      const payload = {
        token: target,
        title,
        content,
        template: 'txt'
      };
      if ((pushCfg.extraEmail || '').trim().toLowerCase() === 'mail') {
        payload.channel = 'mail';
      }
      reqOpts = {
        method: 'POST',
        url: 'https://www.pushplus.plus/send',
        headers: { 'Content-Type': 'application/json' },
        data: JSON.stringify(payload)
      };
    } else if (ch === 'serverchan') {
      const url = target.startsWith('http') ? target : `https://sctapi.ftqq.com/${encodeURIComponent(target)}.send`;
      reqOpts = {
        method: 'POST',
        url,
        headers: { 'Content-Type': 'application/json' },
        data: JSON.stringify({ title, desp: content })
      };
    } else if (ch === 'bark') {
      const base = target.replace(/\/+$/, '');
      reqOpts = {
        method: 'POST',
        url: base,
        headers: { 'Content-Type': 'application/json' },
        data: JSON.stringify({ title, body: content, group: 'Kaggle' })
      };
    } else if (ch === 'ntfy') {
      // 使用 JSON body 发送，彻底避免 HTTP Header 含中文导致报错
      let baseUrl = 'https://ntfy.sh';
      let topic = target;
      if (target.startsWith('http')) {
        try {
          const u = new URL(target);
          baseUrl = u.origin;
          topic = u.pathname.replace(/^\/+/, '');
        } catch (_) {}
      }
      reqOpts = {
        method: 'POST',
        url: baseUrl,
        headers: { 'Content-Type': 'application/json' },
        data: JSON.stringify({ topic, title, message: content })
      };
    } else if (ch === 'resend') {
      const toEmail = (pushCfg.extraEmail || '').trim();
      if (!toEmail) {
        lastPushStatusText = t('errMissingEmail');
        renderUI();
        return { ok: false, error: 'missing email' };
      }
      reqOpts = {
        method: 'POST',
        url: 'https://api.resend.com/emails',
        headers: {
          'Authorization': `Bearer ${target}`,
          'Content-Type': 'application/json'
        },
        data: JSON.stringify({
          from: 'Kaggle Monitor <onboarding@resend.dev>',
          to: [toEmail],
          subject: title,
          text: content
        })
      };
    } else {
      let webhookPayload;
      if (/discord(?:app)?\.com\/api\/webhooks\//i.test(target)) {
        webhookPayload = { content: `**${title}**\n${content}` };
      } else if (/hooks\.slack\.com\//i.test(target)) {
        webhookPayload = { text: `*${title}*\n${content}` };
      } else {
        webhookPayload = {
          title,
          content,
          msg_type: 'text',
          msgtype: 'text',
          text: { content: `${title}\n${content}` },
          value1: title,
          value2: content
        };
      }
      reqOpts = {
        method: 'POST',
        url: target,
        headers: { 'Content-Type': 'application/json' },
        data: JSON.stringify(webhookPayload)
      };
    }

    if (isTest) {
      lastPushStatusText = t('pushSending', { channel: ch });
      renderUI();
    }

    try {
      const res = await gmRequest(reqOpts);
      let bizErr = '';
      try {
        const j = JSON.parse(res.text || '{}');
        if (ch === 'pushplus' && j.code && Number(j.code) !== 200) {
          bizErr = `PushPlus (${j.code}): ${j.msg || j.data || ''}`;
        } else if (ch === 'serverchan' && j.code !== undefined && Number(j.code) !== 0) {
          bizErr = `ServerChan (${j.code}): ${j.message || ''}`;
        } else if (ch === 'bark' && j.code && Number(j.code) !== 200) {
          bizErr = `Bark (${j.code}): ${j.message || ''}`;
        } else if (ch === 'resend' && j.message && !j.id) {
          bizErr = `Resend: ${j.message}`;
        }
      } catch (_) {}

      const okFinal = res.ok && !bizErr;
      lastPushResult = {
        time: formatTime(new Date()),
        channel: ch,
        ok: okFinal,
        status: res.status,
        bizErr,
        responsePreview: String(res.text || '').slice(0, 300)
      };

      if (isTest || !okFinal) {
        lastPushStatusText = okFinal
          ? t('pushSuccess', { status: res.status })
          : (bizErr || t('pushFail', { status: res.status, preview: String(res.text || '').slice(0, 120) }));
        renderUI();
      }
      return { ok: okFinal, ...res, bizErr };
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      lastPushResult = {
        time: formatTime(new Date()),
        channel: ch,
        ok: false,
        error: msg
      };
      lastPushStatusText = t('pushSendErr', { msg });
      renderUI();
      return { ok: false, error: msg };
    }
  }

  // ==================== 核心消息处理 ====================
  function handleBridgeMessage(msg) {
    if (msg.kind === 'api_json') {
      handleKaggleApi(msg.url, msg.reqMeta, msg.text);
    } else if (msg.kind === 'firestore_chunk') {
      handleFirestoreChunk(msg.url, msg.text);
    }
  }

  function handleKaggleApi(url, reqMeta, text) {
    let json;
    try {
      json = JSON.parse(text);
    } catch (_) {
      return;
    }

    if (/UpdateUserKernelFirestoreAuth/i.test(url)) {
      try {
        const reqObj = reqMeta && reqMeta.body ? JSON.parse(reqMeta.body) : null;
        if (reqObj && reqObj.firebaseIdToken) {
          fsCfg.firebaseIdToken = reqObj.firebaseIdToken;
          fsCfg.tokenSavedAt = Date.now();
          if (json && json.sessionId) {
            const m = String(json.sessionId).match(/-(\d+)-/);
            if (m) fsCfg.sessionIdToRunId[json.sessionId] = m[1];
          }
          saveFsCfg();
        }
      } catch (_) {}
      return;
    }

    if (/ListKernelSessions/i.test(url) && Array.isArray(json.sessions)) {
      const activeRunIds = new Set();
      for (const s of json.sessions) {
        const runId = String(s.kernelRunId || s.id || '');
        if (!runId) continue;
        activeRunIds.add(runId);

        const title = s.title || s.kernelSlug || `run-${runId}`;
        migratePageKeyToRunId(title, runId);

        const prev = instances[runId] || createEmptyInstance(runId);
        prev.runId = runId;
        prev.kernelId = s.kernelId || prev.kernelId;
        prev.name = title;
        prev.accelerator = s.accelerator || prev.accelerator || '';
        if (!prev.pageUrl && getPageSlugName() === title && getPageKey()) {
          prev.pageUrl = location.origin + getPageKey() + '/edit';
        }
        if (prev.status === 'IDLE') prev.status = 'QUEUED';
        prev.updatedAt = prev.updatedAt || Date.now();
        instances[runId] = prev;
      }

      for (const inst of Object.values(instances)) {
        if (inst.runId && !activeRunIds.has(String(inst.runId)) && !/COMPLETE|CANCEL/.test(inst.status || '')) {
          inst.status = 'COMPLETE';
          inst.updatedAt = Date.now();
        }
      }
      saveInstances();
      renderUI();
      updateTabTitle();
      return;
    }

    if (/CancelKernelSession/i.test(url)) {
      try {
        const reqObj = reqMeta && reqMeta.body ? JSON.parse(reqMeta.body) : null;
        const rid = reqObj && reqObj.kernelSessionId ? String(reqObj.kernelSessionId) : '';
        if (rid && instances[rid]) {
          instances[rid].status = 'CANCELLED';
          instances[rid].updatedAt = Date.now();
          saveInstances();
          renderUI();
          updateTabTitle();
        }
      } catch (_) {}
    }
  }

  function handleFirestoreChunk(url, text) {
    if (!text) return;

    const docNameRegex = /"name"\s*:\s*"(projects\/[^"]+\/documents\/[^"]+)"/g;
    let m;
    let foundAny = false;

    while ((m = docNameRegex.exec(text)) !== null) {
      foundAny = true;
      const docName = m[1];
      const slice = text.slice(m.index, m.index + 4000);
      const parsed = parseFirestoreFieldsFromSlice(docName, slice);

      pushDebugLog({
        source: 'firestore',
        docName,
        parsed,
        preview: slice.slice(0, 450)
      });

      const runIdMatch = docName.match(/\/(\d{6,})(?:$|\/)/) || docName.match(/-(\d{6,})-/);
      if (runIdMatch) {
        const runId = runIdMatch[1];
        if (parsed.position !== null || parsed.status) {
          const tpl = docName.replace(runId, '{runId}');
          if (fsCfg.docPathTemplate !== tpl) {
            fsCfg.docPathTemplate = tpl;
            saveFsCfg();
          }
          applyFirestoreUpdate(runId, docName, parsed, 'sourceFirestoreRealtime');
        }
      } else if (parsed.position !== null || parsed.status) {
        const key = getPageRunIdOrFallback();
        applyFirestoreUpdate(key, docName, parsed, 'sourceFirestoreRealtime');
      }
    }

    if (!foundAny && /queue|position|running|queued/i.test(text)) {
      pushDebugLog({
        source: 'firestore-raw',
        url: url.replace(/^https?:\/\/[^/]+/, '').slice(0, 120),
        preview: text.slice(0, 500)
      });
    }
  }

  function parseFirestoreFieldsFromSlice(docName, slice) {
    const res = { position: null, total: null, status: null, fields: {} };
    const fieldRe = /"([a-zA-Z0-9_]+)"\s*:\s*\{\s*"(?:integerValue|stringValue|doubleValue)"\s*:\s*"?([^"\s},]+)"?\s*\}/g;
    let fm;
    while ((fm = fieldRe.exec(slice)) !== null) {
      const k = fm[1];
      const lk = k.toLowerCase();
      const rawVal = fm[2];
      const num = /^\d+$/.test(rawVal) ? Number(rawVal) : NaN;

      if (POS_KEYS.some(pk => lk === pk || lk.endsWith(pk)) || (lk === 'position' && /queue|session/i.test(slice))) {
        if (!Number.isNaN(num) && num >= 0 && num < 100000) {
          res.position = num;
          res.fields[k] = rawVal;
        }
      } else if (TOTAL_KEYS.some(tk => lk === tk || lk.endsWith(tk))) {
        if (!Number.isNaN(num) && num >= 0) {
          res.total = num;
          res.fields[k] = rawVal;
        }
      } else if (STATUS_KEYS.some(sk => lk === sk)) {
        const s = rawVal.toUpperCase();
        if (/(QUEUED|PENDING|WAITING|STARTING|RUNNING|COMPLETE|ERROR|CANCEL|ALLOCAT)/.test(s)) {
          res.status = s;
          res.fields[k] = rawVal;
        }
      }
    }
    return res;
  }

  function createEmptyInstance(key) {
    return {
      key,
      runId: /^\d+$/.test(key) ? key : null,
      kernelId: null,
      name: getPageSlugName() || key,
      accelerator: '',
      pageUrl: getPageKey() ? (location.origin + getPageKey() + '/edit') : '',
      status: 'IDLE',
      position: null,
      initialPosition: null,
      total: null,
      firstQueuedAt: null,
      runningAt: null,
      posHistory: [],
      updatedAt: null,
      source: '',
      docName: null,
      notifiedRunning: false,
      notifiedThresholdVal: null
    };
  }

  function migratePageKeyToRunId(title, runId) {
    for (const [k, inst] of Object.entries(instances)) {
      if (k !== runId && k.startsWith('page:') && inst.name === title) {
        const target = instances[runId] || createEmptyInstance(runId);
        target.name = title;
        target.pageUrl = target.pageUrl || inst.pageUrl;
        if (target.position === null && inst.position !== null) target.position = inst.position;
        if (target.initialPosition === null && inst.initialPosition !== null) target.initialPosition = inst.initialPosition;
        if (!target.firstQueuedAt && inst.firstQueuedAt) target.firstQueuedAt = inst.firstQueuedAt;
        if ((!Array.isArray(target.posHistory) || target.posHistory.length === 0) && Array.isArray(inst.posHistory) && inst.posHistory.length > 0) {
          target.posHistory = inst.posHistory.slice();
        }
        if (target.notifiedThresholdVal === null && inst.notifiedThresholdVal !== null) {
          target.notifiedThresholdVal = inst.notifiedThresholdVal;
        }
        instances[runId] = target;
        delete instances[k];
      }
    }
  }

  function getPageRunIdOrFallback() {
    const slug = getPageSlugName();
    if (slug) {
      const matched = Object.values(instances).find(i => i.name === slug && i.runId);
      if (matched) return matched.key;
      const pk = getPageKey();
      if (pk) return 'page:' + pk;
    }
    return 'default';
  }

  function applyFirestoreUpdate(key, docName, parsed, sourceLabel) {
    const now = Date.now();
    const prev = instances[key] || createEmptyInstance(key);
    if (!Array.isArray(prev.posHistory)) prev.posHistory = [];
    const prevStatus = prev.status;
    const prevPos = prev.position;

    if (docName) prev.docName = docName;
    if (parsed.status) {
      prev.status = parsed.status;
    } else if (parsed.position !== null && parsed.position > 0) {
      prev.status = 'QUEUED';
    }

    if (parsed.position !== null) {
      prev.position = parsed.position;
      if (parsed.position > 0) {
        if (!prev.firstQueuedAt) prev.firstQueuedAt = now;
        prev.runningAt = null;
        if (prev.initialPosition === null || parsed.position > prev.initialPosition) {
          prev.initialPosition = parsed.position;
        }
        const lastSample = prev.posHistory[prev.posHistory.length - 1];
        if (!lastSample) {
          prev.posHistory.push({ t: now, pos: parsed.position });
        } else if (parsed.position > lastSample.pos + 5) {
          // 名次异常大幅倒退（疑似重新排队），重置测速样本
          prev.posHistory = [{ t: now, pos: parsed.position }];
          prev.firstQueuedAt = now;
        } else if (parsed.position !== lastSample.pos) {
          prev.posHistory.push({ t: now, pos: parsed.position });
          if (prev.posHistory.length > MAX_POS_HISTORY) {
            prev.posHistory = [prev.posHistory[0], ...prev.posHistory.slice(-(MAX_POS_HISTORY - 1))];
          }
        }
      }
    } else if (/RUNNING|COMPLETE/.test(prev.status || '')) {
      prev.position = 0;
    }
    if (parsed.total !== null) prev.total = parsed.total;

    prev.updatedAt = now;
    prev.source = sourceLabel;

    // 1. 阈值提前推送（例如排队名次 <= 50）
    const th = Number(pushCfg.threshold) || 0;
    const isQueuedNow = /QUEUED|WAITING|PENDING|ALLOCAT|STARTING/.test(prev.status || '');
    if (
      th > 0 &&
      isQueuedNow &&
      prev.position !== null &&
      prev.position > 0 &&
      prev.position <= th &&
      prev.notifiedThresholdVal !== th
    ) {
      prev.notifiedThresholdVal = th;
      const eta = estimateQueueEta(prev, now);
      const clockStr = eta && eta.clockText ? t('alertThresholdClock', { clock: eta.clockText }) : '';
      const etaLine = eta && eta.ready
        ? t('alertThresholdEta', { duration: eta.durationText, clock: clockStr })
        : '';
      const acc = prev.accelerator ? ` [${prev.accelerator}]` : '';
      const title = t('alertThresholdTitle', { pos: prev.position, name: prev.name });
      const content = t('alertThresholdBody', {
        name: prev.name,
        acc,
        pos: prev.position,
        threshold: th,
        etaLine,
        url: prev.pageUrl || location.href,
        time: formatTime(new Date())
      });
      notifyLocal(title, content);
      sendExternalPush(title, content, false);
    }

    // 2. 正式排到 RUNNING 推送
    const isNowRunning = /RUNNING/.test(prev.status || '');
    const wasQueued = /QUEUED|WAITING|PENDING|ALLOCAT/.test(prevStatus || '') || (prevPos !== null && prevPos > 0);
    if (isNowRunning && prev.firstQueuedAt && !prev.runningAt) {
      prev.runningAt = now;
    }
    if (isNowRunning && wasQueued && !prev.notifiedRunning) {
      prev.notifiedRunning = true;
      const acc = prev.accelerator ? ` [${prev.accelerator}]` : '';
      const waitedInfo = prev.firstQueuedAt
        ? t('alertRunningWaited', { duration: formatDuration(now - prev.firstQueuedAt, false) })
        : '';
      const title = t('alertRunningTitle', { name: prev.name });
      const content = t('alertRunningBody', {
        name: prev.name,
        acc,
        waitedInfo,
        url: prev.pageUrl || location.href,
        time: formatTime(new Date())
      });
      notifyLocal(title, content);
      if (pushCfg.notifyOnRunning) {
        sendExternalPush(title, content, false);
      }
    } else if (!isNowRunning) {
      prev.notifiedRunning = false;
    }

    instances[key] = prev;
    saveInstances();
    renderUI();
    updateTabTitle();
  }

  // ==================== 主动轮询 ====================
  async function pollAllInstances(manual = false) {
    if (!manual && document.visibilityState === 'hidden') return;

    const xsrf = getCookie('XSRF-TOKEN');
    if (xsrf) {
      try {
        const resp = await origFetch.call(win, 'https://www.kaggle.com/api/i/kernels.KernelsService/ListKernelSessions', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'accept': 'application/json',
            'content-type': 'application/json',
            'x-xsrf-token': xsrf
          },
          body: '{}'
        });
        if (resp.ok) {
          const text = await resp.text();
          handleKaggleApi('/api/i/kernels.KernelsService/ListKernelSessions', null, text);
        }
      } catch (_) {}
    }

    if (fsCfg.firebaseIdToken) {
      const runIdToSid = {};
      for (const [sid, rid] of Object.entries(fsCfg.sessionIdToRunId || {})) {
        runIdToSid[String(rid)] = sid;
      }
      const list = Object.values(instances).filter(i => i.runId && !/COMPLETE|CANCEL|ERROR/.test(i.status || ''));
      for (const inst of list) {
        const sid = runIdToSid[String(inst.runId)];
        const docPath = inst.docName
          || (sid ? `projects/kkb-production/databases/(default)/documents/sessions/${sid}/data/QueueInfo` : null)
          || (fsCfg.docPathTemplate ? fsCfg.docPathTemplate.replace('{runId}', String(inst.runId)) : null);
        if (!docPath) continue;
        try {
          const r = await origFetch.call(win, `https://firestore.googleapis.com/v1/${docPath}`, {
            method: 'GET',
            headers: { 'Authorization': `Bearer ${fsCfg.firebaseIdToken}` }
          });
          if (!r.ok) continue;
          const text = await r.text();
          const parsed = parseFirestoreFieldsFromSlice(docPath, text);
          if (parsed.position !== null || parsed.status) {
            applyFirestoreUpdate(inst.key, docPath, parsed, manual ? 'sourceManualCheck' : 'sourceFirestorePoll');
          }
        } catch (_) {}
      }
    }

    // 即使名次未变动，也刷新一次界面以更新预估耗时与已等时长
    renderUI();
    updateTabTitle();
  }

  // ==================== 严格的页面文字兜底 ====================
  function scanDomForQueueText() {
    if (!document.body) return;
    const pk = getPageKey();
    if (!pk) return;

    const panel = document.getElementById('kqm-panel');
    let text = '';
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (panel && panel.contains(node)) continue;
      const v = node.nodeValue;
      if (v && /queue/i.test(v)) {
        text += ' ' + v;
      }
    }
    if (!text) return;

    const m =
      text.match(/#(\d+)\s+in\s+(?:the\s+)?queue/i) ||
      text.match(/you\s+are\s+#?(\d+)\s+in\s+(?:the\s+)?queue/i) ||
      text.match(/(?:position\s+in\s+queue|queue\s+position|place\s+in\s+queue)\s*[:#]?\s*(\d+)/i);

    if (m) {
      const pos = Number(m[1]);
      if (!Number.isNaN(pos) && pos > 0 && pos < 100000) {
        const key = getPageRunIdOrFallback();
        applyFirestoreUpdate(key, null, { position: pos, total: null, status: 'QUEUED' }, 'sourceDomExtract');
      }
    }
  }

  // ==================== 本地桌面通知与提示音 ====================
  function updateTabTitle() {
    if (!document.title.startsWith('[')) {
      baseTitle = document.title || baseTitle;
    }
    const all = Object.values(instances);
    const queued = all.filter(i => i.position !== null && i.position > 0 && !/RUNNING|COMPLETE|CANCEL/.test(i.status || ''));

    if (queued.length === 0) {
      const hasRunning = all.some(i => /RUNNING/.test(i.status || ''));
      if (hasRunning) document.title = t('tabRunning', { base: baseTitle });
      return;
    }

    const slug = getPageSlugName();
    const current = slug ? queued.find(i => i.name === slug) : null;
    if (queued.length === 1) {
      const eta = estimateQueueEta(queued[0]);
      const etaTag = eta && eta.ready ? t('tabEtaTag', { duration: eta.shortText }) : '';
      document.title = t('tabSingleQueued', { pos: queued[0].position, eta: etaTag, base: baseTitle });
    } else if (current) {
      const eta = estimateQueueEta(current);
      const etaTag = eta && eta.ready ? t('tabEtaTag', { duration: eta.shortText }) : '';
      document.title = t('tabCurrentQueued', { pos: current.position, eta: etaTag, total: queued.length, base: baseTitle });
    } else {
      const bestInst = queued.reduce((a, b) => (a.position <= b.position ? a : b));
      const eta = estimateQueueEta(bestInst);
      const etaTag = eta && eta.ready ? t('tabEtaTag', { duration: eta.shortText }) : '';
      document.title = t('tabMultiQueued', { total: queued.length, pos: bestInst.position, eta: etaTag, base: baseTitle });
    }
  }

  function notifyLocal(title, body) {
    try {
      if ('Notification' in win && win.Notification.permission === 'granted') {
        new win.Notification(title, { body });
      }
    } catch (_) {}

    try {
      const AudioCtor = win.AudioContext || win.webkitAudioContext;
      audioCtx = audioCtx || new AudioCtor();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime);
      osc.frequency.setValueAtTime(1174.66, audioCtx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.45);
    } catch (_) {}
  }

  // ==================== 纯 DOM 悬浮面板 + 推送设置抽屉 ====================
  let ui = null;
  let cleanupPanelListeners = null;

  function el(tag, attrs = {}, text = '') {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'style' && typeof v === 'object') {
        Object.assign(node.style, v);
      } else if (k === 'className') {
        node.className = v;
      } else {
        node.setAttribute(k, v);
      }
    }
    if (text) node.textContent = text;
    return node;
  }

  function flashHint(msg) {
    hintText = msg;
    renderUI();
    setTimeout(() => {
      if (hintText === msg) {
        hintText = '';
        renderUI();
      }
    }, 5000);
  }

  function buildSettingsBox(btnStyle, draft = null) {
    const inputStyle = {
      width: '100%',
      boxSizing: 'border-box',
      background: 'rgba(15, 23, 42, 0.9)',
      color: '#f1f5f9',
      border: '1px solid rgba(148, 163, 184, 0.35)',
      borderRadius: '6px',
      padding: '4px 6px',
      fontSize: '11px',
      marginTop: '3px',
      userSelect: 'text'
    };

    const box = el('div', {
      style: {
        display: showSettings ? 'block' : 'none',
        marginBottom: '8px',
        padding: '8px',
        background: 'rgba(15, 23, 42, 0.75)',
        border: '1px solid rgba(56, 189, 248, 0.3)',
        borderRadius: '8px'
      }
    });

    const curEnabled = draft ? draft.enabled : Boolean(pushCfg.enabled);
    const curThreshold = draft ? draft.threshold : String(pushCfg.threshold ?? 50);
    const curChannel = draft ? draft.channel : (pushCfg.channel || 'pushplus');
    const curTarget = draft ? draft.target : (pushCfg.target || '');
    const curExtra = draft ? draft.extraEmail : (pushCfg.extraEmail || '');

    // 开启开关 + 阈值
    const row1 = el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } });
    const enLabel = el('label', { style: { display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '11px' } });
    const enCheck = el('input', { type: 'checkbox' });
    enCheck.checked = curEnabled;
    enLabel.append(enCheck, el('span', {}, t('enableExternalPush')));

    const thWrap = el('div', { style: { display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px' } });
    const thInput = el('input', {
      type: 'number',
      min: '0',
      max: '9999',
      style: Object.assign({}, inputStyle, { width: '58px', marginTop: '0', textAlign: 'center' })
    });
    thInput.value = curThreshold;
    thWrap.append(el('span', {}, t('rankThresholdLabel')), thInput);
    row1.append(enLabel, thWrap);

    // 渠道选择
    const row2 = el('div', { style: { marginTop: '6px' } });
    row2.appendChild(el('div', { style: { fontSize: '10px', color: '#94a3b8' } }, t('pushChannelLabel')));
    const chSelect = el('select', { style: inputStyle });
    const channels = [
      ['pushplus', t('chPushplus')],
      ['resend', t('chResend')],
      ['serverchan', t('chServerchan')],
      ['bark', t('chBark')],
      ['ntfy', t('chNtfy')],
      ['webhook', t('chWebhook')]
    ];
    for (const [val, label] of channels) {
      const opt = el('option', { value: val }, label);
      if (curChannel === val) opt.selected = true;
      chSelect.appendChild(opt);
    }
    row2.appendChild(chSelect);

    // 目标 Token / URL
    const row3 = el('div', { style: { marginTop: '6px' } });
    const targetLabel = el('div', { style: { fontSize: '10px', color: '#94a3b8' } }, '');
    const targetInput = el('input', { type: 'text', style: inputStyle });
    targetInput.value = curTarget;
    row3.append(targetLabel, targetInput);

    // 附加项（邮箱）
    const row4 = el('div', { style: { marginTop: '6px' } });
    const extraLabel = el('div', { style: { fontSize: '10px', color: '#94a3b8' } }, '');
    const extraInput = el('input', { type: 'text', style: inputStyle });
    extraInput.value = curExtra;
    row4.append(extraLabel, extraInput);

    function syncPlaceholders() {
      const ch = chSelect.value;
      row4.style.display = 'none';
      if (ch === 'pushplus') {
        targetLabel.textContent = t('lblPushplusTarget');
        targetInput.placeholder = t('phPushplusTarget');
        extraLabel.textContent = t('lblPushplusExtra');
        extraInput.placeholder = t('phPushplusExtra');
        row4.style.display = 'block';
      } else if (ch === 'resend') {
        targetLabel.textContent = t('lblResendTarget');
        targetInput.placeholder = t('phResendTarget');
        extraLabel.textContent = t('lblResendExtra');
        extraInput.placeholder = t('phResendExtra');
        row4.style.display = 'block';
      } else if (ch === 'serverchan') {
        targetLabel.textContent = t('lblServerchanTarget');
        targetInput.placeholder = t('phServerchanTarget');
      } else if (ch === 'bark') {
        targetLabel.textContent = t('lblBarkTarget');
        targetInput.placeholder = t('phBarkTarget');
      } else if (ch === 'ntfy') {
        targetLabel.textContent = t('lblNtfyTarget');
        targetInput.placeholder = t('phNtfyTarget');
      } else {
        targetLabel.textContent = t('lblWebhookTarget');
        targetInput.placeholder = t('phWebhookTarget');
      }
    }
    syncPlaceholders();

    const row5 = el('div', { style: { display: 'flex', gap: '6px', marginTop: '8px' } });
    const saveBtn = el('button', { style: Object.assign({}, btnStyle, { background: '#0284c7', color: '#fff' }) }, t('saveCfgBtn'));
    const testBtn = el('button', { style: btnStyle }, t('testPushBtn'));
    row5.append(saveBtn, testBtn);

    function commitSettings() {
      pushCfg.enabled = enCheck.checked;
      pushCfg.threshold = Math.max(0, Number(thInput.value) || 0);
      pushCfg.channel = chSelect.value;
      pushCfg.target = targetInput.value.trim();
      pushCfg.extraEmail = extraInput.value.trim();
      savePushCfg();
    }

    chSelect.addEventListener('change', syncPlaceholders);
    saveBtn.addEventListener('click', () => {
      commitSettings();
      flashHint(t('hintSaved', { n: pushCfg.threshold }));
    });
    testBtn.addEventListener('click', () => {
      commitSettings();
      sendExternalPush(
        t('testPushTitle'),
        t('testPushBody', { channel: pushCfg.channel, threshold: pushCfg.threshold }),
        true
      );
    });

    const pushStatusEl = el('div', {
      id: 'kqm-push-status',
      style: { marginTop: '6px', fontSize: '10px', color: '#93c5fd', wordBreak: 'break-all', lineHeight: '1.4' }
    });

    box.append(row1, row2, row3, row4, row5, pushStatusEl);
    box.__getDraft = () => ({
      enabled: enCheck.checked,
      threshold: thInput.value,
      channel: chSelect.value,
      target: targetInput.value,
      extraEmail: extraInput.value
    });
    return box;
  }

  function refreshPanelLanguage() {
    if (!ui) return;
    ui.titleTxt.textContent = t('panelTitle');
    ui.langBtn.textContent = t('langSwitchBtn');
    ui.langBtn.title = t('langSwitchTitle');
    ui.settingBtn.title = t('alertsTitle');
    ui.refreshBtn.textContent = t('refreshBtn');
    ui.refreshBtn.title = t('refreshTitle');
    ui.toggleBtn.title = t('toggleTitle');
    ui.clearDoneBtn.textContent = t('clearDoneBtn');
    ui.clearAllBtn.textContent = t('clearAllBtn');
    ui.copyBtn.textContent = t('copyDebugBtn');

    if (ui.settingsBox && ui.settingsBox.parentNode) {
      const draft = typeof ui.settingsBox.__getDraft === 'function' ? ui.settingsBox.__getDraft() : null;
      const newBox = buildSettingsBox(ui.btnStyle, draft);
      ui.settingsBox.parentNode.replaceChild(newBox, ui.settingsBox);
      ui.settingsBox = newBox;
    }
  }

  function ensurePanel() {
    if (!document.body) return;
    if (document.getElementById('kqm-panel')) {
      if (ui && typeof ui.ensureInViewport === 'function') ui.ensureInViewport();
      return;
    }
    if (typeof cleanupPanelListeners === 'function') {
      cleanupPanelListeners();
      cleanupPanelListeners = null;
    }

    const btnStyle = {
      background: 'rgba(255,255,255,0.12)',
      color: '#e2e8f0',
      border: 'none',
      borderRadius: '6px',
      padding: '3px 7px',
      cursor: 'pointer',
      fontSize: '11px'
    };

    const panel = el('div', {
      id: 'kqm-panel',
      style: {
        position: 'fixed',
        right: '18px',
        bottom: '18px',
        zIndex: '2147483647',
        width: '324px',
        maxWidth: 'calc(100vw - 8px)',
        maxHeight: 'calc(100vh - 8px)',
        display: 'flex',
        flexDirection: 'column',
        background: 'rgba(20, 24, 33, 0.96)',
        color: '#f3f6fb',
        border: '1px solid rgba(56, 189, 248, 0.45)',
        borderRadius: '12px',
        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.5)',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        fontSize: '12px',
        userSelect: 'none',
        overflow: 'hidden'
      }
    });

    const header = el('div', {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '8px 10px',
        background: 'rgba(255, 255, 255, 0.06)',
        cursor: 'move',
        touchAction: 'none',
        flexShrink: '0',
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
      }
    });

    const titleWrap = el('div', {
      style: { fontWeight: '600', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px', minWidth: '0' }
    });
    const titleTxt = el('span', { style: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, t('panelTitle'));
    const summaryBadge = el('span', {
      style: {
        padding: '1px 6px',
        borderRadius: '999px',
        fontSize: '10px',
        fontWeight: '600',
        background: '#334155',
        color: '#e2e8f0',
        whiteSpace: 'nowrap'
      }
    }, t('monitoring'));
    titleWrap.append(titleTxt, summaryBadge);

    const headerBtns = el('div', { style: { display: 'flex', gap: '4px', flexShrink: '0' } });
    const langBtn = el('button', { style: btnStyle, title: t('langSwitchTitle') }, t('langSwitchBtn'));
    const settingBtn = el('button', { style: btnStyle, title: t('alertsTitle') }, t('alertsBtn'));
    const refreshBtn = el('button', { style: btnStyle, title: t('refreshTitle') }, t('refreshBtn'));
    const toggleBtn = el('button', { style: btnStyle, title: t('toggleTitle') }, '—');
    headerBtns.append(langBtn, settingBtn, refreshBtn, toggleBtn);
    header.append(titleWrap, headerBtns);

    const body = el('div', { style: { padding: '8px 10px 10px', overflowY: 'auto', minHeight: '0' } });
    const settingsBox = buildSettingsBox(btnStyle);

    const listWrap = el('div', {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        maxHeight: '300px',
        overflowY: 'auto'
      }
    });

    const hintEl = el('div', { style: { marginTop: '6px', color: '#fbbf24', fontSize: '11px', lineHeight: '1.4' } });

    const actions = el('div', { style: { display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' } });
    const clearDoneBtn = el('button', { style: btnStyle }, t('clearDoneBtn'));
    const clearAllBtn = el('button', { style: btnStyle }, t('clearAllBtn'));
    const copyBtn = el('button', { style: btnStyle }, t('copyDebugBtn'));
    actions.append(clearDoneBtn, clearAllBtn, copyBtn);

    body.append(settingsBox, listWrap, hintEl, actions);
    panel.append(header, body);
    document.body.appendChild(panel);

    const PANEL_MARGIN = 4;
    const DEFAULT_PANEL_RIGHT = 18;
    const DEFAULT_PANEL_BOTTOM = 18;
    let dragging = false, startX = 0, startY = 0, origRight = DEFAULT_PANEL_RIGHT, origBottom = DEFAULT_PANEL_BOTTOM;
    let activePointerId = null;
    let dragMetrics = null;
    let dragShield = null;
    let dragRafId = null;
    let pendingDragPos = null;

    function getViewportSize() {
      const docEl = document.documentElement;
      return {
        vw: (docEl && docEl.clientWidth) || window.innerWidth || 0,
        vh: (docEl && docEl.clientHeight) || window.innerHeight || 0
      };
    }

    function clampPanelPosition(right, bottom, metrics) {
      let vw, vh, pw, ph;
      if (metrics) {
        vw = metrics.vw;
        vh = metrics.vh;
        pw = metrics.pw;
        ph = metrics.ph;
      } else {
        const vp = getViewportSize();
        vw = vp.vw;
        vh = vp.vh;
        const rect = panel.getBoundingClientRect();
        pw = rect.width || panel.offsetWidth || 324;
        ph = rect.height || panel.offsetHeight || 40;
      }
      if (vw <= 0 || vh <= 0) {
        return {
          right: Math.max(PANEL_MARGIN, Math.round(right)),
          bottom: Math.max(PANEL_MARGIN, Math.round(bottom))
        };
      }
      const maxRight = Math.max(PANEL_MARGIN, vw - pw - PANEL_MARGIN);
      const clampedRight = Math.min(Math.max(PANEL_MARGIN, right), maxRight);
      const maxBottom = vh - ph - PANEL_MARGIN;
      const clampedBottom = maxBottom < PANEL_MARGIN
        ? maxBottom
        : Math.min(Math.max(PANEL_MARGIN, bottom), maxBottom);
      return {
        right: Math.round(clampedRight),
        bottom: Math.round(clampedBottom)
      };
    }

    function applyPanelPosition(right, bottom, metrics) {
      const pos = clampPanelPosition(right, bottom, metrics);
      panel.style.right = pos.right + 'px';
      panel.style.bottom = pos.bottom + 'px';
      return pos;
    }

    function ensurePanelInViewport() {
      if (!panel.isConnected || dragging) return;
      const { vw, vh } = getViewportSize();
      if (vw <= 0 || vh <= 0) return;
      const rect = panel.getBoundingClientRect();
      const curRight = vw - rect.right;
      const curBottom = vh - rect.bottom;
      applyPanelPosition(curRight, curBottom);
    }

    function mountDragShield() {
      if (dragShield && dragShield.isConnected) return;
      const oldShield = document.getElementById('kqm-drag-shield');
      if (oldShield) oldShield.remove();
      dragShield = el('div', {
        id: 'kqm-drag-shield',
        style: {
          position: 'fixed',
          left: '0',
          top: '0',
          width: '100vw',
          height: '100vh',
          zIndex: '2147483646',
          cursor: 'move',
          background: 'transparent',
          userSelect: 'none'
        }
      });
      document.body.appendChild(dragShield);
    }

    function unmountDragShield() {
      if (dragShield) {
        dragShield.remove();
        dragShield = null;
      }
      const stale = document.getElementById('kqm-drag-shield');
      if (stale) stale.remove();
    }

    function flushPendingDragPos() {
      dragRafId = null;
      if (!pendingDragPos) return;
      const next = pendingDragPos;
      pendingDragPos = null;
      applyPanelPosition(next.right, next.bottom, dragMetrics);
    }

    function finishDrag() {
      if (dragRafId !== null) {
        cancelAnimationFrame(dragRafId);
        dragRafId = null;
      }
      if (pendingDragPos) {
        const next = pendingDragPos;
        pendingDragPos = null;
        applyPanelPosition(next.right, next.bottom, dragMetrics);
      }
      const pid = activePointerId;
      activePointerId = null;
      dragging = false;
      dragMetrics = null;
      unmountDragShield();
      if (pid !== null && typeof header.releasePointerCapture === 'function') {
        try {
          if (typeof header.hasPointerCapture !== 'function' || header.hasPointerCapture(pid)) {
            header.releasePointerCapture(pid);
          }
        } catch (_) {}
      }
      ensurePanelInViewport();
    }

    header.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('button')) return;
      if (dragging) finishDrag();
      const { vw, vh } = getViewportSize();
      const rect = panel.getBoundingClientRect();
      dragging = true;
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      origRight = vw - rect.right;
      origBottom = vh - rect.bottom;
      dragMetrics = {
        vw,
        vh,
        pw: rect.width || panel.offsetWidth || 324,
        ph: rect.height || panel.offsetHeight || 40
      };
      mountDragShield();
      if (typeof header.setPointerCapture === 'function') {
        try { header.setPointerCapture(e.pointerId); } catch (_) {}
      }
      e.preventDefault();
    });
    header.addEventListener('dblclick', (e) => {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      applyPanelPosition(DEFAULT_PANEL_RIGHT, DEFAULT_PANEL_BOTTOM);
    });
    const onPointerMove = (e) => {
      if (!dragging) return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        finishDrag();
        return;
      }
      pendingDragPos = {
        right: origRight - (e.clientX - startX),
        bottom: origBottom - (e.clientY - startY)
      };
      if (dragRafId === null) {
        dragRafId = requestAnimationFrame(flushPendingDragPos);
      }
    };
    const onPointerEnd = (e) => {
      if (!dragging) return;
      if (e && activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) return;
      finishDrag();
    };
    const onWindowBlur = () => {
      if (!dragging) return;
      finishDrag();
    };
    const onResize = () => {
      if (dragging) {
        const { vw, vh } = getViewportSize();
        const rect = panel.getBoundingClientRect();
        dragMetrics = {
          vw,
          vh,
          pw: rect.width || panel.offsetWidth || 324,
          ph: rect.height || panel.offsetHeight || 40
        };
      } else {
        ensurePanelInViewport();
      }
    };
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerEnd, true);
    window.addEventListener('pointercancel', onPointerEnd, true);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', onResize);
    cleanupPanelListeners = () => {
      if (dragRafId !== null) {
        cancelAnimationFrame(dragRafId);
        dragRafId = null;
      }
      pendingDragPos = null;
      dragging = false;
      activePointerId = null;
      dragMetrics = null;
      unmountDragShield();
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerEnd, true);
      window.removeEventListener('pointercancel', onPointerEnd, true);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('resize', onResize);
    };

    let collapsed = false;
    toggleBtn.addEventListener('click', () => {
      collapsed = !collapsed;
      body.style.display = collapsed ? 'none' : 'block';
      toggleBtn.textContent = collapsed ? '+' : '—';
      ensurePanelInViewport();
    });
    langBtn.addEventListener('click', () => {
      uiCfg.lang = getLang() === 'zh' ? 'en' : 'zh';
      saveUiCfg();
      refreshPanelLanguage();
      renderUI();
      updateTabTitle();
    });
    settingBtn.addEventListener('click', () => {
      showSettings = !showSettings;
      if (ui && ui.settingsBox) {
        ui.settingsBox.style.display = showSettings ? 'block' : 'none';
      }
      if (collapsed) {
        collapsed = false;
        body.style.display = 'block';
        toggleBtn.textContent = '—';
      }
      ensurePanelInViewport();
    });
    refreshBtn.addEventListener('click', () => {
      scanDomForQueueText();
      pollAllInstances(true);
    });
    clearDoneBtn.addEventListener('click', () => {
      for (const [k, v] of Object.entries(instances)) {
        if (/COMPLETE|CANCEL|ERROR/.test(v.status || '')) delete instances[k];
      }
      saveInstances();
      renderUI();
      updateTabTitle();
    });
    clearAllBtn.addEventListener('click', () => {
      instances = {};
      saveInstances();
      renderUI();
      updateTabTitle();
    });
    copyBtn.addEventListener('click', async () => {
      const safeFsCfg = {
        hasToken: Boolean(fsCfg.firebaseIdToken),
        docPathTemplate: fsCfg.docPathTemplate,
        sessionIdToRunId: fsCfg.sessionIdToRunId
      };
      const dump = JSON.stringify({
        url: location.href,
        lang: getLang(),
        fsCfg: safeFsCfg,
        pushEnabled: pushCfg.enabled,
        pushChannel: pushCfg.channel,
        pushThreshold: pushCfg.threshold,
        lastPushResult,
        instances,
        firestoreLogs: debugLogs.slice(0, 12)
      }, null, 2);
      try {
        await navigator.clipboard.writeText(dump);
        flashHint(t('hintCopied', { count: Object.keys(instances).length, logs: debugLogs.length }));
      } catch (_) {
        console.log('[Kaggle Queue Monitor]', dump);
        flashHint(t('hintLoggedToConsole'));
      }
    });

    ui = {
      panel,
      btnStyle,
      titleTxt,
      summaryBadge,
      listWrap,
      hintEl,
      langBtn,
      settingBtn,
      refreshBtn,
      toggleBtn,
      clearDoneBtn,
      clearAllBtn,
      copyBtn,
      settingsBox,
      ensureInViewport: ensurePanelInViewport
    };
    renderUI();
    ensurePanelInViewport();
  }

  function renderUI() {
    if (!ui || !document.getElementById('kqm-panel')) return;

    ui.settingBtn.style.background = pushCfg.enabled ? 'rgba(22, 163, 74, 0.55)' : 'rgba(255,255,255,0.12)';
    ui.settingBtn.textContent = pushCfg.enabled ? t('alertsBtnEnabled', { n: pushCfg.threshold }) : t('alertsBtn');

    const all = Object.values(instances).sort((a, b) => {
      const aQ = /QUEUED|WAITING|PENDING|ALLOCAT|STARTING/.test(a.status || '') ? 0 : (/RUNNING/.test(a.status || '') ? 1 : 2);
      const bQ = /QUEUED|WAITING|PENDING|ALLOCAT|STARTING/.test(b.status || '') ? 0 : (/RUNNING/.test(b.status || '') ? 1 : 2);
      if (aQ !== bQ) return aQ - bQ;
      return (a.position ?? 999999) - (b.position ?? 999999);
    });

    const queuedCnt = all.filter(i => /QUEUED|WAITING|PENDING|ALLOCAT|STARTING/.test(i.status || '')).length;
    const runningCnt = all.filter(i => /RUNNING/.test(i.status || '')).length;

    if (queuedCnt > 0) {
      ui.summaryBadge.textContent = t('queuedCount', { n: queuedCnt }) + (runningCnt ? ` · ${t('runningCount', { n: runningCnt })}` : '');
      ui.summaryBadge.style.background = '#b45309';
      ui.summaryBadge.style.color = '#fef3c7';
    } else if (runningCnt > 0) {
      ui.summaryBadge.textContent = t('runningCount', { n: runningCnt });
      ui.summaryBadge.style.background = '#15803d';
      ui.summaryBadge.style.color = '#dcfce7';
    } else {
      ui.summaryBadge.textContent = t('monitoring');
      ui.summaryBadge.style.background = '#334155';
      ui.summaryBadge.style.color = '#e2e8f0';
    }

    while (ui.listWrap.firstChild) ui.listWrap.removeChild(ui.listWrap.firstChild);

    if (!all.length) {
      ui.listWrap.appendChild(el('div', {
        style: { color: '#94a3b8', fontSize: '11px', padding: '10px 4px', textAlign: 'center' }
      }, t('emptyHint')));
    } else {
      for (const inst of all) {
        ui.listWrap.appendChild(buildInstanceCard(inst));
      }
    }

    ui.hintEl.textContent = hintText;
    const psEl = document.getElementById('kqm-push-status');
    if (psEl) {
      psEl.textContent = lastPushStatusText;
      psEl.style.color = /失败|报错|错误|fail|error|timeout/i.test(lastPushStatusText) ? '#fca5a5' : '#86efac';
    }
    if (ui && typeof ui.ensureInViewport === 'function') {
      ui.ensureInViewport();
    }
  }

  function buildInstanceCard(inst) {
    const st = inst.status || 'IDLE';
    const isQueued = /QUEUED|WAITING|PENDING|ALLOCAT|STARTING/.test(st);
    const isRunning = /RUNNING/.test(st);

    const card = el('div', {
      style: {
        background: 'rgba(255, 255, 255, 0.05)',
        border: '1px solid ' + (isRunning ? 'rgba(52, 211, 153, 0.45)' : 'rgba(148, 163, 184, 0.2)'),
        borderRadius: '8px',
        padding: '8px 9px'
      }
    });

    const topRow = el('div', {
      style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }
    });

    const titleText = inst.accelerator ? `${inst.name} (${inst.accelerator.replace('NVIDIA_TESLA_', '').replace('_', ' ')})` : inst.name;
    const nameNode = inst.pageUrl
      ? el('a', {
          href: inst.pageUrl,
          target: '_blank',
          style: {
            color: '#e2e8f0',
            textDecoration: 'none',
            fontWeight: '600',
            fontSize: '11px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '185px'
          },
          title: titleText
        }, titleText)
      : el('span', {
          style: {
            color: '#e2e8f0',
            fontWeight: '600',
            fontSize: '11px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '185px'
          },
          title: titleText
        }, titleText);

    const rightWrap = el('div', { style: { display: 'flex', alignItems: 'center', gap: '4px' } });
    const statusTag = el('span', {
      style: {
        padding: '1px 5px',
        borderRadius: '999px',
        fontSize: '10px',
        fontWeight: '600',
        background: isRunning ? '#15803d' : (isQueued ? '#b45309' : '#334155'),
        color: isRunning ? '#dcfce7' : (isQueued ? '#fef3c7' : '#cbd5e1')
      }
    }, isRunning ? t('statusRunning') : (isQueued ? t('statusQueued') : st));

    const delBtn = el('button', {
      style: {
        background: 'transparent',
        color: '#94a3b8',
        border: 'none',
        cursor: 'pointer',
        fontSize: '12px',
        padding: '0 2px',
        lineHeight: '1'
      },
      title: t('removeInstanceTitle')
    }, '×');
    delBtn.addEventListener('click', () => {
      delete instances[inst.key];
      saveInstances();
      renderUI();
      updateTabTitle();
    });

    rightWrap.append(statusTag, delBtn);
    topRow.append(nameNode, rightWrap);

    const midRow = el('div', {
      style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '4px' }
    });
    const rankTxt = isRunning
      ? t('readyText')
      : (inst.position !== null && inst.position > 0
          ? `#${inst.position}` + (inst.total ? ` / ${inst.total}` : '')
          : '--');
    const rankEl = el('div', {
      style: { fontSize: '22px', fontWeight: '700', color: isRunning ? '#34d399' : '#38bdf8' }
    }, rankTxt);

    let pct = 0;
    let deltaTxt = '';
    if (isRunning) {
      pct = 100;
      deltaTxt = inst.firstQueuedAt && inst.runningAt
        ? t('totalWaitedLabel', { duration: formatDuration(inst.runningAt - inst.firstQueuedAt, true) })
        : t('allocatedText');
    } else if (inst.initialPosition && inst.position !== null && inst.initialPosition > 0) {
      const moved = Math.max(0, inst.initialPosition - inst.position);
      pct = Math.min(99, Math.round((moved / inst.initialPosition) * 100));
      deltaTxt = moved > 0
        ? t('startMovedLabel', { start: inst.initialPosition, moved })
        : t('startOnlyLabel', { start: inst.initialPosition });
    }
    const deltaEl = el('div', { style: { fontSize: '10px', color: '#86efac' } }, deltaTxt);
    midRow.append(rankEl, deltaEl);

    const barWrap = el('div', {
      style: {
        margin: '5px 0 4px',
        height: '5px',
        background: 'rgba(255,255,255,0.1)',
        borderRadius: '999px',
        overflow: 'hidden'
      }
    });
    const barEl = el('div', {
      style: {
        height: '100%',
        width: `${pct}%`,
        background: isRunning ? '#34d399' : 'linear-gradient(90deg, #38bdf8, #34d399)',
        transition: 'width 0.35s ease'
      }
    });
    barWrap.appendChild(barEl);

    // 预估排队耗时栏
    let etaRow = null;
    if (isQueued && inst.position !== null && inst.position > 0) {
      const eta = estimateQueueEta(inst);
      if (eta) {
        etaRow = el('div', {
          style: {
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '6px',
            margin: '3px 0 4px',
            padding: '3px 6px',
            background: 'rgba(56, 189, 248, 0.09)',
            borderRadius: '6px',
            fontSize: '10.5px'
          }
        });
        if (eta.ready) {
          const leftTxt = t('etaPrefix', {
            approx: eta.isRough ? t('etaApprox') : '',
            duration: eta.durationText,
            clock: eta.clockText ? ` (${eta.clockText})` : ''
          });
          const rightTxt = eta.stalled
            ? t('etaSlowedRate', { rate: eta.rateText })
            : eta.rateText;
          etaRow.append(
            el('span', { style: { color: eta.stalled ? '#fbbf24' : '#7dd3fc', fontWeight: '600' } }, leftTxt),
            el('span', { style: { color: '#cbd5e1', whiteSpace: 'nowrap' } }, rightTxt)
          );
        } else {
          etaRow.append(
            el('span', { style: { color: '#94a3b8' } }, `⏱ ${eta.label}`),
            el('span', { style: { color: '#94a3b8', whiteSpace: 'nowrap' } }, eta.waitedText)
          );
        }
      }
    }

    const timeStr = inst.updatedAt ? formatTime(new Date(inst.updatedAt)) : '--';
    const metaEl = el('div', {
      style: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#94a3b8' }
    });
    metaEl.append(
      el('span', {}, `${timeStr} (${formatSourceLabel(inst.source)})`),
      el('span', { style: { color: (fsCfg.docPathTemplate && inst.runId) ? '#86efac' : '#fbbf24' } },
        (fsCfg.docPathTemplate && inst.runId) ? t('firestoreDirect') : t('logsCount', { n: debugLogs.length }))
    );

    card.append(topRow, midRow, barWrap);
    if (etaRow) card.appendChild(etaRow);
    card.appendChild(metaEl);
    return card;
  }

  // ==================== 启动与守护 ====================
  function start() {
    ensurePanel();
    if ('Notification' in win && win.Notification.permission === 'default') {
      win.Notification.requestPermission().catch(() => {});
    }
    scanDomForQueueText();
    pollAllInstances(false);

    if (!pollTimer) {
      pollTimer = setInterval(() => {
        scanDomForQueueText();
        pollAllInstances(false);
      }, POLL_INTERVAL_MS);
    }
    if (!guardTimer) {
      guardTimer = setInterval(() => {
        ensurePanel();
      }, 1500);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
