(() => {
  // Idempotent cleanup if re-injected
  if (typeof window.__agyContextRingCleanup === 'function') {
    try {
      window.__agyContextRingCleanup();
    } catch {}
  }

  const ROOT_ID = 'agy-context-ring-root';
  const POPOVER_ID = 'agy-context-ring-popover';
  const STYLE_ID = 'agy-context-ring-style';
  const CONTEXT_TAB_VALUE = 'sidecar__context/context_panel__/';
  const POLL_MS = 1800;
  const RING_R = 7;
  const RING_C = 2 * Math.PI * RING_R;

  // ---------- Styles ----------
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    #${ROOT_ID} {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-left: 2px;
    }
    #${ROOT_ID} .agy-ctx-btn {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      padding: 0;
      border: none;
      border-radius: 9999px;
      background: transparent;
      color: var(--muted-foreground, #71717a);
      cursor: pointer;
      outline: none;
      transition: background-color 140ms ease, color 140ms ease, transform 120ms ease;
    }
    #${ROOT_ID} .agy-ctx-btn:hover {
      background: var(--secondary, rgba(128, 128, 128, 0.14));
      color: var(--foreground, currentColor);
    }
    #${ROOT_ID} .agy-ctx-btn:active {
      transform: scale(0.94);
    }
    #${ROOT_ID} .agy-ctx-btn[data-active="true"] {
      background: var(--secondary, rgba(128, 128, 128, 0.18));
      color: var(--foreground, currentColor);
    }
    #${ROOT_ID} .agy-ctx-svg {
      width: 18px;
      height: 18px;
      transform: rotate(-90deg);
      overflow: visible;
    }
    #${ROOT_ID} .agy-ctx-track {
      fill: none;
      stroke: currentColor;
      opacity: 0.22;
      stroke-width: 2.3;
    }
    #${ROOT_ID} .agy-ctx-arc {
      fill: none;
      stroke-width: 2.3;
      stroke-linecap: round;
      transition: stroke-dashoffset 280ms ease, stroke 240ms ease;
    }

    #${POPOVER_ID} {
      position: fixed;
      z-index: 2147483640;
      width: 268px;
      padding: 11px 12px 10px;
      border-radius: 12px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 12px;
      line-height: 1.45;
      pointer-events: none;
      opacity: 0;
      transform: translateY(4px) scale(0.98);
      transition: opacity 130ms ease, transform 130ms ease;
      box-sizing: border-box;
      user-select: none;
    }
    #${POPOVER_ID}[data-open="true"] {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
    #${POPOVER_ID}[data-theme="light"] {
      background: #ffffff;
      color: #18181b;
      border: 1px solid rgba(15, 23, 42, 0.12);
      box-shadow: 0 10px 28px rgba(15, 23, 42, 0.14), 0 2px 6px rgba(15, 23, 42, 0.06);
    }
    #${POPOVER_ID}[data-theme="dark"] {
      background: #1c1d21;
      color: #f4f4f5;
      border: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.48), 0 2px 8px rgba(0, 0, 0, 0.28);
    }
    #${POPOVER_ID} .agy-pop-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 4px;
    }
    #${POPOVER_ID} .agy-pop-title {
      font-weight: 600;
      font-size: 12.5px;
    }
    #${POPOVER_ID} .agy-pop-pct {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      font-size: 13px;
    }
    #${POPOVER_ID} .agy-pop-sub {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      font-variant-numeric: tabular-nums;
      opacity: 0.72;
      margin-bottom: 7px;
    }
    #${POPOVER_ID} .agy-pop-bar {
      display: flex;
      height: 5px;
      width: 100%;
      border-radius: 999px;
      overflow: hidden;
      background: rgba(128, 128, 128, 0.18);
      margin-bottom: 9px;
    }
    #${POPOVER_ID} .agy-pop-bar-seg {
      height: 100%;
      transition: width 240ms ease;
    }
    #${POPOVER_ID} .agy-pop-meta {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      opacity: 0.78;
      margin-bottom: 7px;
    }
    #${POPOVER_ID} .agy-pop-model {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 145px;
    }
    #${POPOVER_ID} .agy-pop-cats {
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding-top: 6px;
      border-top: 1px solid rgba(128, 128, 128, 0.16);
    }
    #${POPOVER_ID} .agy-pop-cat {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      font-variant-numeric: tabular-nums;
    }
    #${POPOVER_ID} .agy-pop-cat-l {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    #${POPOVER_ID} .agy-pop-dot {
      width: 6px;
      height: 6px;
      border-radius: 999px;
      flex-shrink: 0;
    }
  `;
  document.head.appendChild(style);

  // ---------- Helpers ----------
  function detectTheme() {
    const bg = getComputedStyle(document.body).backgroundColor || '';
    const nums = (bg.match(/[\d.]+/g) || []).map(Number);
    if (nums.length >= 3) {
      const scale = bg.startsWith('color(') ? 1 : 255;
      const [r, g, b] = nums.slice(0, 3).map((v) => v / scale);
      const lum = 0.2126 * r + 0.7152 * g + 0.722 * b;
      return lum < 0.5 ? 'dark' : 'light';
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function fmtTok(n) {
    const v = Number(n) || 0;
    if (v >= 1000000) {
      const m = v / 1000000;
      return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
    }
    if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
    return String(v);
  }

  function fmtLimit(n) {
    const v = Number(n) || 0;
    if (v === 1048576 || v === 1000000) return '1M';
    if (v === 2097152 || v === 2000000) return '2M';
    if (v === 524288 || v === 512000) return '512k';
    if (v === 262144 || v === 256000) return '256k';
    if (v === 200000) return '200k';
    if (v === 131072 || v === 128000) return '128k';
    return fmtTok(v);
  }

  function colorForPct(pct) {
    if (pct >= 80) return '#ef4444';
    if (pct >= 60) return '#f59e0b';
    return '#10b981';
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));
  }

  function getCurrentConversationId() {
    const pathname =
      window.__TSR_ROUTER__?.state?.location?.pathname || window.location.pathname || '';
    const m = pathname.match(/\/c\/([0-9a-f-]{8,})/i);
    return m ? m[1] : '';
  }

  function isAuxPaneOpen() {
    return Boolean(document.querySelector('[data-testid="toggle-maximize-pane"]'));
  }

  function isContextTabOpen() {
    if (!isAuxPaneOpen()) return false;
    return [...document.querySelectorAll('iframe')].some(
      (f) => (f.src || '').includes('context_panel') && f.getBoundingClientRect().width > 0
    );
  }

  function findExistingContextTabButton() {
    const auxToggle = document.querySelector('[data-testid="toggle-aux-sidebar"]');
    const maxY = auxToggle ? auxToggle.getBoundingClientRect().bottom + 24 : 90;
    const minX = window.innerWidth * 0.4;
    return [...document.querySelectorAll('button')].find((b) => {
      const t = (b.innerText || '').trim();
      if (!/^(Context|上下文)$/i.test(t)) return false;
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.y >= 0 && r.y <= maxY && r.x >= minX;
    });
  }

  function waitForSelector(selector, timeoutMs = 600) {
    const existing = document.querySelector(selector);
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve) => {
      const start = Date.now();
      const iv = setInterval(() => {
        const el = document.querySelector(selector);
        if (el || Date.now() - start >= timeoutMs) {
          clearInterval(iv);
          resolve(el || null);
        }
      }, 30);
    });
  }

  function getAuxHeaderTabControls() {
    const auxToggle = document.querySelector('[data-testid="toggle-aux-sidebar"]');
    const maxY = auxToggle ? auxToggle.getBoundingClientRect().bottom + 24 : 90;
    const minX = window.innerWidth * 0.4;
    const closeBtns = [];
    const pinBtns = [];
    let contextCloseBtn = null;

    for (const b of document.querySelectorAll('button')) {
      const r = b.getBoundingClientRect();
      if (r.width <= 0 || r.y < 0 || r.y > maxY || r.x < minX) continue;
      const aria = b.getAttribute('aria-label') || '';
      if (/^(关闭[:：\s]|Close[:：\s])/i.test(aria)) {
        closeBtns.push(b);
        if (/(Context|上下文)/i.test(aria)) {
          contextCloseBtn = b;
        }
      } else if (/^(Unpin\s|取消固定)/i.test(aria)) {
        pinBtns.push(b);
      }
    }
    return {
      totalTabs: closeBtns.length + pinBtns.length,
      contextCloseBtn,
    };
  }

  let toggling = false;
  async function toggleContextTab() {
    if (toggling) return;
    toggling = true;
    try {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const toggleSidebarBtn = document.querySelector('[data-testid="toggle-aux-sidebar"]');

      // Case 1: Context panel is currently visible
      // - If other tabs are also open, close only the Context tab so other tabs stay visible.
      // - If Context is the only tab (or pinned with no close button), collapse the aux sidebar.
      if (isContextTabOpen()) {
        const { totalTabs, contextCloseBtn } = getAuxHeaderTabControls();
        if (contextCloseBtn && totalTabs >= 2) {
          contextCloseBtn.click();
        } else {
          toggleSidebarBtn?.click();
        }
        return;
      }

      // Case 2: Aux sidebar is collapsed -> open it first
      if (!isAuxPaneOpen()) {
        if (!toggleSidebarBtn) return;
        toggleSidebarBtn.click();
        await sleep(140);
        if (isContextTabOpen()) return;
      }

      // Case 3: Context tab already exists in the tab bar -> switch to it
      const existingTab = findExistingContextTabButton();
      if (existingTab) {
        existingTab.click();
        await sleep(100);
        if (isContextTabOpen()) return;
      }

      // Case 4: Open new tab -> Extensions -> Context
      let extBtn = document.querySelector('[data-testid="new-tab-card-extensions"]');
      if (!extBtn) {
        const newTabBtn = document.querySelector('[data-testid="side-panel-new-tab-button"]');
        if (newTabBtn) {
          newTabBtn.click();
          extBtn = await waitForSelector('[data-testid="new-tab-card-extensions"]', 600);
        }
      }
      if (!extBtn) return;

      extBtn.click();
      await waitForSelector('[data-testid="plugins-submenu-item"]', 600);
      const items = [...document.querySelectorAll('[data-testid="plugins-submenu-item"]')];
      const ctxItem = items.find((el) => /^(Context|上下文)$/i.test((el.innerText || '').trim()));
      if (ctxItem) {
        ctxItem.click();
      }
    } finally {
      toggling = false;
      setTimeout(() => {
        updateActiveState();
        if (state.hovering) renderPopover();
      }, 150);
    }
  }

  // ---------- CDP RPC Bridge ----------
  let reqSeq = 1;
  const inflight = new Map();

  window.__agyContextRingDeliver = (msg) => {
    if (!msg || !inflight.has(msg.requestId)) return;
    const { resolve, reject } = inflight.get(msg.requestId);
    inflight.delete(msg.requestId);
    if (msg.ok) resolve(msg.data);
    else reject(new Error(msg.error || 'Unknown error'));
  };

  function requestContext(conversationId, etag) {
    if (typeof window.__agyContextRingRequest !== 'function') {
      return Promise.resolve({ found: false, conversationId });
    }
    const requestId = reqSeq++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (inflight.has(requestId)) {
          inflight.delete(requestId);
          reject(new Error('timeout'));
        }
      }, 4000);
      inflight.set(requestId, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      window.__agyContextRingRequest(JSON.stringify({ requestId, conversationId, etag }));
    });
  }

  // ---------- DOM Creation ----------
  const root = document.createElement('div');
  root.id = ROOT_ID;
  root.className = 'no-focus-agent-input';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'agy-ctx-btn';
  btn.setAttribute('aria-label', '上下文占用（点击切换详细面板）');
  btn.innerHTML = `
    <svg class="agy-ctx-svg" viewBox="0 0 18 18" aria-hidden="true">
      <circle class="agy-ctx-track" cx="9" cy="9" r="${RING_R}" />
      <circle class="agy-ctx-arc" cx="9" cy="9" r="${RING_R}"
        stroke-dasharray="${RING_C.toFixed(2)}"
        stroke-dashoffset="${RING_C.toFixed(2)}"
        stroke="#10b981" />
    </svg>
  `;
  root.appendChild(btn);

  const arcEl = btn.querySelector('.agy-ctx-arc');

  const popover = document.createElement('div');
  popover.id = POPOVER_ID;
  document.body.appendChild(popover);

  // ---------- State & Rendering ----------
  const state = {
    convId: '',
    etag: '',
    data: null,
    hovering: false,
    fetching: false,
  };

  function updateActiveState() {
    btn.dataset.active = isContextTabOpen() ? 'true' : 'false';
  }

  function renderRing() {
    updateActiveState();
    const d = state.data;
    if (!d || !d.found) {
      arcEl.style.strokeDashoffset = RING_C.toFixed(2);
      arcEl.style.stroke = '#10b981';
      return;
    }
    const clamped = Math.max(0, Math.min(100, d.pct));
    // Show at least a tiny visible sliver when > 0
    const visualPct = clamped > 0 ? Math.max(clamped, 2.5) : 0;
    const offset = RING_C * (1 - visualPct / 100);
    arcEl.style.strokeDashoffset = offset.toFixed(2);
    arcEl.style.stroke = colorForPct(clamped);
  }

  function renderPopover() {
    popover.dataset.theme = detectTheme();
    const d = state.data;

    if (!d || !d.found) {
      popover.innerHTML = `
        <div class="agy-pop-head">
          <span class="agy-pop-title">会话上下文</span>
          <span class="agy-pop-pct" style="opacity:0.55">--</span>
        </div>
        <div class="agy-pop-sub" style="margin-bottom:0">
          <span>${state.convId ? '当前会话暂无统计数据' : '新会话（发送消息后开始统计）'}</span>
        </div>
      `;
      return;
    }

    const pctText = `${d.pct.toFixed(1)}%`;
    const color = colorForPct(d.pct);
    const cacheVal =
      typeof d.cache?.lastTurnRate === 'number'
        ? `缓存 ${(d.cache.lastTurnRate * 100).toFixed(0)}%`
        : typeof d.cache?.cumulativeRate === 'number'
          ? `缓存 ${(d.cache.cumulativeRate * 100).toFixed(0)}%`
          : '';

    const segsHtml = (d.categories || [])
      .map((c) => {
        const w = d.contextLimit > 0 ? Math.max(0.6, (c.tokens / d.contextLimit) * 100) : 0;
        return `<span class="agy-pop-bar-seg" style="width:${w.toFixed(2)}%;background:${c.color}"></span>`;
      })
      .join('');

    const catsHtml = (d.categories || [])
      .slice(0, 4)
      .map(
        (c) => `
        <div class="agy-pop-cat">
          <span class="agy-pop-cat-l">
            <span class="agy-pop-dot" style="background:${c.color}"></span>
            <span>${esc(c.label)}</span>
          </span>
          <span>${fmtTok(c.tokens)}</span>
        </div>`
      )
      .join('');

    popover.innerHTML = `
      <div class="agy-pop-head">
        <span class="agy-pop-title">上下文占用</span>
        <span class="agy-pop-pct" style="color:${color}">${pctText}</span>
      </div>
      <div class="agy-pop-sub">
        <span>${fmtTok(d.usedTokens)} / ${fmtLimit(d.contextLimit)}</span>
        <span>剩余 ${fmtTok(d.remainingTokens)}</span>
      </div>
      <div class="agy-pop-bar">${segsHtml}</div>
      ${
        d.modelName || cacheVal
          ? `<div class="agy-pop-meta">
              <span class="agy-pop-model" title="${esc(d.modelName)}">${esc(d.modelName)}</span>
              <span>${esc(cacheVal)}</span>
            </div>`
          : ''
      }
      ${catsHtml ? `<div class="agy-pop-cats">${catsHtml}</div>` : ''}
    `;
  }

  function positionPopover() {
    const r = btn.getBoundingClientRect();
    const popW = 268;
    const popH = popover.offsetHeight || 160;
    let left = r.left + r.width / 2 - popW / 2;
    left = Math.max(10, Math.min(window.innerWidth - popW - 10, left));
    let top = r.top - popH - 10;
    if (top < 10) top = r.bottom + 10;
    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  btn.addEventListener('mouseenter', () => {
    state.hovering = true;
    renderPopover();
    positionPopover();
    popover.dataset.open = 'true';
    refresh(true);
  });

  btn.addEventListener('mouseleave', () => {
    state.hovering = false;
    popover.dataset.open = 'false';
  });

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleContextTab();
    setTimeout(() => {
      updateActiveState();
      if (state.hovering) renderPopover();
    }, 60);
  });

  // ---------- Mounting Next to Model Selector ----------
  function findModelAnchor() {
    const modelBtn =
      document.querySelector('button[data-testid="model-selector-trigger"]') ||
      document.querySelector('button[data-model-label]') ||
      document.querySelector('button[aria-label^="Model:"]') ||
      document.querySelector('button[aria-label^="模型:"]');
    if (!modelBtn) return null;
    const wrapper = modelBtn.closest('.no-focus-agent-input');
    if (wrapper && wrapper.parentElement) {
      return { parent: wrapper.parentElement, afterNode: wrapper };
    }
    if (modelBtn.parentElement) {
      return { parent: modelBtn.parentElement, afterNode: modelBtn };
    }
    return null;
  }

  function ensureMounted() {
    const anchor = findModelAnchor();
    if (!anchor) return false;
    if (root.parentElement !== anchor.parent || root.previousElementSibling !== anchor.afterNode) {
      anchor.afterNode.insertAdjacentElement('afterend', root);
    }
    updateActiveState();
    return true;
  }

  // ---------- Refresh Loop ----------
  async function refresh(force = false) {
    ensureMounted();
    const convId = getCurrentConversationId();
    if (convId !== state.convId) {
      state.convId = convId;
      state.etag = '';
      state.data = null;
      renderRing();
      if (state.hovering) renderPopover();
    }

    if (!convId) return;
    if (state.fetching && !force) return;
    state.fetching = true;
    try {
      const res = await requestContext(convId, force ? '' : state.etag);
      // Ignore stale response if conversation switched while fetching
      if (convId !== state.convId) return;
      if (res && res.unchanged) return;
      state.data = res;
      state.etag = res?.etag || '';
      renderRing();
      if (state.hovering) {
        renderPopover();
        positionPopover();
      }
    } catch {
      // ignore transient errors
    } finally {
      state.fetching = false;
    }
  }

  // ---------- Observers & Subscriptions ----------
  const mo = new MutationObserver(() => {
    ensureMounted();
  });
  mo.observe(document.body, { childList: true, subtree: true });

  let unsubRouter = null;
  if (window.__TSR_ROUTER__ && typeof window.__TSR_ROUTER__.subscribe === 'function') {
    unsubRouter = window.__TSR_ROUTER__.subscribe('onResolved', () => {
      ensureMounted();
      updateActiveState();
      refresh(false);
    });
  }

  const onPopState = () => {
    ensureMounted();
    updateActiveState();
    refresh(false);
  };
  window.addEventListener('popstate', onPopState);

  const timer = setInterval(() => refresh(false), POLL_MS);

  ensureMounted();
  refresh(true);

  // ---------- Cleanup ----------
  window.__agyContextRingCleanup = () => {
    clearInterval(timer);
    mo.disconnect();
    window.removeEventListener('popstate', onPopState);
    if (typeof unsubRouter === 'function') {
      try {
        unsubRouter();
      } catch {}
    }
    root.remove();
    popover.remove();
    style.remove();
    delete window.__agyContextRingDeliver;
    delete window.__agyContextRingCleanup;
  };
})();
