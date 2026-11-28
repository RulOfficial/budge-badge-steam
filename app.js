(() => {
    'use strict';
    if (typeof document === 'undefined') {
        chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: 'https://steamcommunity.com/my/badges/' }));
        return;
    }
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) {
        window.addEventListener('budgebadge-tip-read', () => {
            try {
                document.querySelectorAll('[data-budgebadge-tipreq]').forEach((element) => {
                    const value = window.$J ? window.$J(element).data('tooltip-text') : '';
                    if (typeof value === 'string') element.setAttribute('data-budgebadge-tip', value);
                });
            } catch (error) {
                console.warn('[Badge Budget] Could not read Steam tooltip text', error);
            }
        });
        return;
    }
const __budgebadgeStore = {};
const __budgebadgeReady = chrome.storage.local.get(null).then((values) => Object.assign(__budgebadgeStore, values));
const __clone = (value) => (value === undefined ? value : JSON.parse(JSON.stringify(value)));
function GM_getValue(key, fallback) { return key in __budgebadgeStore ? __clone(__budgebadgeStore[key]) : fallback; }
function GM_setValue(key, value) {
    __budgebadgeStore[key] = __clone(value);
    chrome.storage.local.set({ [key]: __budgebadgeStore[key] });
}
(async function () {
    'use strict';
    await __budgebadgeReady;

    const pl = (n, one, many) => (Number(n) === 1 ? one : many);

    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const IS_BADGES = location.hostname === 'steamcommunity.com'
        && (/^\/my\/badges\/?$/.test(location.pathname) || /^\/(id|profiles)\/[^/]+\/badges\/?$/.test(location.pathname));
    function initMultibuy() {
        if (window.top !== window.self || document.getElementById('budgebadge-mb')) return;
        function topBar(html) {
            const old = document.querySelector('.budgebadge-bar');
            if (old) old.remove();
            const bar = document.createElement('div');
            bar.className = 'budgebadge-bar budgebadge-fill';
            bar.innerHTML = `<span>${html}</span><button type="button" class="budgebadge-x" title="Close">✕</button>`;
            bar.querySelector('.budgebadge-x').onclick = () => { bar.remove(); document.body.style.paddingTop = ''; };
            document.body.appendChild(bar);
            document.body.style.paddingTop = bar.offsetHeight + 'px';
            return bar;
        }
        const html = document.documentElement.innerHTML;
        let wallet = {};
        try { wallet = JSON.parse((html.match(/g_rgWalletInfo\s*=\s*(\{[^;]*?\})\s*;/) || [])[1] || '{}'); }
        catch (error) { console.warn('[Badge Budget] Could not read Steam wallet data', error); }
        const currency = Number(wallet.wallet_currency) || 1;
        const country = (html.match(/g_strCountryCode\s*=\s*"([A-Z]{2})"/) || [])[1] || 'US';
        const language = 'english';

        const qtyEl = (id) => document.getElementById(`buy_${id}_qty`);
        const priceEl = (id) => document.getElementById(`buy_${id}_price`);
        const shown = (el) => !!el && getComputedStyle(el).display !== 'none';

        function textToCents(t) {
            const m = String(t || '').replace(/\s/g, '').match(/\d[\d.,]*/);
            if (!m) return 0;
            let n = m[0];
            const lastSep = Math.max(n.lastIndexOf('.'), n.lastIndexOf(','));
            if (lastSep >= 0 && n.length - lastSep - 1 <= 2) n = n.slice(0, lastSep).replace(/[.,]/g, '') + '.' + n.slice(lastSep + 1);
            else n = n.replace(/[.,]/g, '');
            return Math.round(parseFloat(n) * 100) || 0;
        }
        function centsLike(sample, cents) {
            const m = String(sample || '').match(/\d[\d.,]*/);
            const sep = m && /,\d{1,2}$/.test(m[0]) ? ',' : '.';
            const num = (cents / 100).toFixed(2).replace('.', sep);
            return m ? String(sample).replace(m[0], num) : num;
        }
        function fmt(cents) { return centsLike(pageSample, cents); }

        function readRows() {
            return $$('.market_multi_table tbody tr').map((tr) => {
                const q = $('input.market_multi_quantity', tr);
                if (!q) return null;
                const id = q.getAttribute('data-nameid') || (q.id.match(/buy_(\d+)_qty/) || [])[1];
                const link = $('.market_multi_itemname a', tr);
                const href = link ? link.getAttribute('href') : '';
                const hash = href ? decodeURIComponent(href.split('/').pop()) : '';
                const p = priceEl(id);
                return {
                    id, hash, href,
                    name: link ? link.textContent.trim() : hash,
                    qty: parseInt(q.value, 10) || 0,
                    priceText: p ? p.value : '',
                    price: p ? textToCents(p.value) : 0,
                };
            }).filter((r) => r && r.id && r.hash);
        }
        const pageSample = (readRows()[0] || {}).priceText || '$0.00';

        let pre = null;
        const hm = location.hash.match(/budgebadge-fill=([^&]+)/);
        if (hm) {
            try { pre = { t: Date.now(), prices: JSON.parse(decodeURIComponent(hm[1])) }; }
            catch (error) { console.warn('[Badge Budget] Could not read retry prices', error); }
            history.replaceState(null, '', location.pathname + location.search);
        }
        if (!pre) pre = GM_getValue('mbPrefill', null);
        if (pre && pre.prices && Date.now() - pre.t < 10 * 60 * 1000) {
            GM_setValue('mbPrefill', null);
            const want = {};
            readRows().forEach((r) => {
                const c = pre.prices[r.hash];
                if (c > 0 && priceEl(r.id)) want[r.id] = centsLike(r.priceText || pageSample, c);
            });
            const apply = () => Object.keys(want).forEach((id) => {
                const p = priceEl(id);
                if (!p || p.value === want[id] || textToCents(p.value) === textToCents(want[id])) return;
                p.value = want[id];
                p.dispatchEvent(new Event('input', { bubbles: true }));
                p.dispatchEvent(new Event('change', { bubbles: true }));
            });
            apply();
            [400, 1200, 2500].forEach((ms) => setTimeout(apply, ms));
            const n = Object.keys(want).length;
            if (n) topBar(`<b>Badge Budget</b> — ${`I filled in today's Market price for the ${n} ${pl(n, 'card', 'cards')} that could not be bought last time. Check the prices and the total, then press Steam's <b>Place order</b> button.`}`);
        }

        let snapshot = readRows();
        let started = false;
        let finished = false;
        const buyBtn = document.getElementById('market_multibuy_purchase');
        if (buyBtn) buyBtn.addEventListener('click', () => { if (!started) snapshot = readRows(); }, true);

        const timer = setInterval(() => {
            if (finished) return;
            const busy = $$('.market_multibuy input').some((i) => i.disabled);
            if (!started) {
                if (busy) { started = true; showWaiting(); } else snapshot = readRows();
                return;
            }
            if (!busy) { finished = true; clearInterval(timer); setTimeout(evaluate, 400); }
        }, 500);

        function tipText(el) {
            if (!el) return null;
            try {
                const v = window.$J && window.$J(el).data('tooltip-text');
                if (typeof v === 'string' && v) return v;
            } catch (error) { console.warn('[Badge Budget] Could not read Steam tooltip text', error); }
            try {
                el.setAttribute('data-budgebadge-tipreq', '1');
                window.dispatchEvent(new CustomEvent('budgebadge-tip-read'));
                const v = el.getAttribute('data-budgebadge-tip');
                el.removeAttribute('data-budgebadge-tipreq');
                if (v) return v;
            } catch (error) { console.warn('[Badge Budget] Could not read Steam tooltip text', error); }
            return el.getAttribute('data-tooltip-text') || null;
        }

        function evaluate() {
            const results = snapshot.filter((r) => r.qty > 0).map((r) => {
                const ok = document.getElementById(`buy_${r.id}_success`);
                const warn = document.getElementById(`buy_${r.id}_warning`);
                const err = document.getElementById(`buy_${r.id}_error`);
                const res = { ...r, bought: 0, state: 'unknown', msg: '', guess: false, stuck: false };
                if (shown(ok)) { res.state = 'ok'; res.bought = r.qty; }
                else if (shown(warn)) {
                    res.state = 'warn';
                    res.msg = tipText(warn) || '';
                    if (res.msg) {
                        const nums = (res.msg.match(/\d+/g) || []).map(Number);
                        if (nums.length >= 2) {
                            const other = nums.find((n) => n !== r.qty);
                            res.bought = Math.max(0, Math.min(r.qty - 1, other !== undefined ? other : Math.min(...nums)));
                        }
                        res.stuck = nums.length < 2 && /cancel/i.test(res.msg);
                    } else {
                        const now = parseInt((qtyEl(r.id) || {}).value, 10);
                        if (now === 0 && r.qty > 1) { res.bought = 1; res.guess = true; }
                    }
                } else if (shown(err)) { res.state = 'error'; res.msg = tipText(err) || ''; }
                res.left = r.qty - res.bought;
                return res;
            });
            if (!results.length) { hidePanel(); return; }
            const left = results.filter((r) => r.left > 0);
            if (!left.length) { showAllOk(results); return; }
            showResult(results, left);
        }

        async function marketNeed(id, qty, hash) {
            let histogramError = null;
            if (id) {
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);
                try {
                    const url = `https://steamcommunity.com/market/itemordershistogram?country=${country}&language=${language}&currency=${currency}&item_nameid=${encodeURIComponent(id)}&two_factor=0&norender=1`;
                    const r = await fetch(url, { credentials: 'include', signal: controller.signal });
                    if (!r.ok) throw new Error('HTTP ' + r.status);
                    const j = await r.json();
                    const graph = Array.isArray(j.sell_order_graph) ? j.sell_order_graph : [];
                    if (graph.length) {
                        const hit = graph.find((e) => Number(e[1]) >= qty);
                        const last = graph[graph.length - 1];
                        return { cents: parseMoneyCents((hit || last)[0]), available: Number(last[1]) || 0, enough: !!hit };
                    }
                } catch (e) {
                    histogramError = e;
                } finally {
                    clearTimeout(timeout);
                }
            }

            if (hash) {
                try {
                    const url = `https://steamcommunity.com/market/priceoverview/?appid=753&currency=${currency}&market_hash_name=${encodeURIComponent(hash)}`;
                    const text = await marketFetch(url, { priority: PRIORITY.USER, text: true });
                    const data = JSON.parse(text);
                    if (data && data.success && data.lowest_price) {
                        learnCurrency(data.lowest_price);
                        return { cents: parseMoneyCents(data.lowest_price), available: 0, enough: false, estimated: true };
                    }
                } catch (e) {
                    if (!histogramError) histogramError = e;
                }
            }
            if (histogramError) throw histogramError;
            return { cents: 0, available: 0 };
        }
        let panel = null;
        function ensurePanel() {
            if (!panel) {
                panel = document.createElement('div');
                panel.id = 'budgebadge-mb';
                document.body.appendChild(panel);
            }
            return panel;
        }
        function hidePanel() { if (panel) { panel.remove(); panel = null; } }
        const head = (title) => `<div class="budgebadge-head"><span>${title}</span><button type="button" class="budgebadge-close" title="Close">✕</button></div>`;
        function bindClose() { const b = panel.querySelector('.budgebadge-close'); if (b) b.onclick = hidePanel; }

        function showWaiting() {
            ensurePanel().innerHTML = head('Badge Budget') + `<div class="budgebadge-wait"><div class="budgebadge-spin"></div><div>Watching the purchase… When Steam finishes, I will show here which cards could not be bought.</div></div>`;
            bindClose();
        }

        function showAllOk(results) {
            const n = results.reduce((a, r) => a + r.bought, 0);
            ensurePanel().innerHTML = head('Badge Budget') + `<div class="budgebadge-body"><div class="budgebadge-sum" style="margin:0"><span class="budgebadge-chip budgebadge-ok">✓ ${`All ${n} ${pl(n, 'card', 'cards')} bought`}</span></div></div>`;
            bindClose();
            setTimeout(hidePanel, 8000);
        }

        async function showResult(results, left) {
            const boughtN = results.reduce((a, r) => a + r.bought, 0);
            const leftN = left.reduce((a, r) => a + r.left, 0);
            const errN = left.filter((r) => r.state === 'error').length;
            const stuck = left.some((r) => r.stuck);
            const on = new Set(left.filter((r) => r.state !== 'error').map((r) => r.hash));

            ensurePanel().innerHTML = head('Badge Budget · Purchase result') + `
                <div class="budgebadge-body">
                    <div class="budgebadge-sum">
                        ${boughtN ? `<span class="budgebadge-chip budgebadge-ok">✓ ${`${boughtN} ${pl(boughtN, 'card', 'cards')} bought`}</span>` : ''}
                        <span class="budgebadge-chip budgebadge-bad">⚠ ${`${leftN} ${pl(leftN, 'card', 'cards')} not bought`}</span>
                        ${errN ? `<span class="budgebadge-chip budgebadge-err">${`${errN} ${pl(errN, 'error', 'errors')}`}</span>` : ''}
                    </div>
                    <div class="budgebadge-list">${left.map((r) => `
                        <label class="budgebadge-row" data-h="${esc(r.hash)}">
                            <input type="checkbox" ${on.has(r.hash) ? 'checked' : ''}>
                            <div class="budgebadge-name"><a href="${esc(r.href)}" target="_blank" rel="noopener">${esc(r.name)}</a>
                                <div class="budgebadge-sub">${r.state === 'error'
                                    ? `<span style="color:#ff7a7a">Steam returned an error</span>${r.msg ? ': ' + esc(r.msg) : ''}`
                                    : r.bought
                                        ? `${r.bought} of ${r.qty} bought${r.guess ? ' (estimate)' : ''}, <b>${r.left}</b> missing`
                                        : `No seller at this price, <b>${r.left}</b> missing`}</div>
                                <div class="budgebadge-sub budgebadge-avail"></div>
                            </div>
                            <div class="budgebadge-price"><span class="budgebadge-old">${esc(r.priceText)}</span><div class="budgebadge-new"><div class="budgebadge-spin" style="width:12px;height:12px;display:inline-block"></div></div></div>
                        </label>`).join('')}
                    </div>
                    ${stuck ? `<div class="budgebadge-warn">Steam said it could not cancel a buy order. Before buying again, cancel it yourself under “My buy orders” on the <a href="https://steamcommunity.com/market/" target="_blank" rel="noopener">Market home page</a>.</div>` : ''}
                </div>
                <div class="budgebadge-foot">
                    <div class="budgebadge-total"><span>Remaining at today’s price</span><b class="budgebadge-sumv">…</b></div>
                    <div class="budgebadge-btns">
                        <button type="button" class="budgebadge-go" disabled>Updating prices…</button>
                        <button type="button" class="budgebadge-no">No</button>
                    </div>
                    <div class="budgebadge-note">Badge Budget never buys for you: it opens the remaining cards on a new Steam page with today’s price, and you place the order.</div>
                </div>`;
            bindClose();
            panel.querySelector('.budgebadge-no').onclick = hidePanel;

            const fresh = {};
            for (const r of left) {
                const row = panel && panel.querySelector(`.budgebadge-row[data-h="${CSS.escape(r.hash)}"]`);
                if (!row) return;
                let info = null;
                try { info = await marketNeed(r.id, r.left, r.hash); } catch (e) { console.warn('[Badge Budget] Market price', r.hash, e); }
                const box = row.querySelector('.budgebadge-new');
                const avail = row.querySelector('.budgebadge-avail');
                if (info && info.cents > 0) {
                    fresh[r.hash] = info.cents;
                    const up = info.cents > r.price;
                    box.innerHTML = `→ <b class="${up ? 'budgebadge-up' : ''}">${esc(fmt(info.cents))}</b>`;
                    if (info.estimated) avail.innerHTML = `<span class="budgebadge-up">Lowest listing price; check the price for your quantity.</span>`;
                    else if (!info.enough) avail.innerHTML = `<span class="budgebadge-up">${`Only ${info.available} on the Market right now`}</span>`;
                } else {
                    fresh[r.hash] = r.price;
                    box.innerHTML = `<span class="budgebadge-sub">${info ? 'not listed' : 'price unavailable'}</span>`;
                }
                await new Promise((res) => setTimeout(res, 350));
            }
            if (!panel) return;

            const go = panel.querySelector('.budgebadge-go');
            const sumv = panel.querySelector('.budgebadge-sumv');
            function picked() { return left.filter((r) => panel.querySelector(`.budgebadge-row[data-h="${CSS.escape(r.hash)}"] input`).checked); }
            function refresh() {
                const sel = picked();
                panel.querySelectorAll('.budgebadge-row').forEach((row) => row.classList.toggle('budgebadge-off', !row.querySelector('input').checked));
                const total = sel.reduce((a, r) => a + (fresh[r.hash] || r.price) * r.left, 0);
                const n = sel.reduce((a, r) => a + r.left, 0);
                sumv.textContent = n ? fmt(total) : '—';
                go.disabled = !n;
                go.textContent = n ? `Buy the remaining ${n} ${pl(n, 'card', 'cards')} at today’s price` : 'No card selected';
            }
            panel.querySelectorAll('.budgebadge-row input').forEach((i) => i.addEventListener('change', refresh));
            refresh();

            go.onclick = () => {
                const sel = picked();
                if (!sel.length) return;
                const prices = {};
                sel.forEach((r) => { prices[r.hash] = fresh[r.hash] || r.price; });
                GM_setValue('mbPrefill', { t: Date.now(), prices });
                const parts = sel.map((r) => `items%5B%5D=${encodeURIComponent(r.hash)}&qty%5B%5D=${r.left}`);
                const appid = (location.search.match(/appid=(\d+)/) || [])[1] || '753';
                location.href = `https://steamcommunity.com/market/multibuy?appid=${appid}&` + parts.join('&')
                    + '#budgebadge-fill=' + encodeURIComponent(JSON.stringify(prices));
            };
        }
    }
    if (location.hostname === 'steamcommunity.com' && location.pathname.startsWith('/market/multibuy')) initMultibuy();
    if (!IS_BADGES) return;

    const CONFIG = {
        REQUEST_GAP_MS: 2500,
        REQUEST_TIMEOUT_MS: 20000, 
        RATE_LIMIT_WAIT_MS: 60000,
        SOFT_LIMIT_WAIT_MS: 20000,
        MAX_RETRIES: 3,
        CACHE_TTL_MS: 6 * 60 * 60 * 1000,
        MINE_MAX_AGE_MS: 30 * 60 * 1000,
        MAX_LEVEL: 5,
    };
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    let currencyFmt = GM_getValue('currencyFmt', null);
    function learnCurrency(sampleText) {
        if (!sampleText || currencyFmt) return;
        const m = sampleText.match(/[\d][\d.,\s]*/);
        if (!m) return;
        const num = m[0].trim();
        const dec = /,\d{1,2}$/.test(num) ? ',' : '.';
        currencyFmt = { tpl: sampleText.replace(m[0].trim(), '{n}'), dec };
        GM_setValue('currencyFmt', currencyFmt);
    }
    function money(cents) {
        const n = (cents / 100).toFixed(2);
        if (!currencyFmt) return '$' + n;
        return currencyFmt.tpl.replace('{n}', currencyFmt.dec === ',' ? n.replace('.', ',') : n);
    }

    function parseMoneyCents(value) {
        const match = String(value || '').replace(/\s/g, '').match(/\d[\d.,]*/);
        if (!match) return 0;
        const number = match[0];
        const separator = Math.max(number.lastIndexOf('.'), number.lastIndexOf(','));
        const normalized = separator >= 0 && number.length - separator - 1 <= 2
            ? number.slice(0, separator).replace(/[.,]/g, '') + '.' + number.slice(separator + 1)
            : number.replace(/[.,]/g, '');
        return Math.round(parseFloat(normalized) * 100) || 0;
    }

    function steamMarketCurrency() {
        const match = document.documentElement.innerHTML.match(/g_rgWalletInfo\s*=\s*(\{[^;]*?\})\s*;/);
        if (match) {
            try {
                const currency = Number(JSON.parse(match[1]).wallet_currency);
                if (currency > 0) return currency;
            } catch (error) { console.warn('[Badge Budget] Could not read wallet currency', error); }
        }
        return 1;
    }
    const PRIORITY = { BACKGROUND: 0, USER: 10 };
    let lastRequestAt = 0;
    let reqSeq = 0;
    let pumping = false;
    const reqQueue = [];

    function marketFetch(url, opts = {}) {
        return new Promise((resolve, reject) => {
            reqQueue.push({ url, priority: opts.priority || 0, onStatus: opts.onStatus, text: !!opts.text,
                expect: opts.expect, gap: opts.gap || 0, resolve, reject, seq: reqSeq++ });
            reqQueue.sort((a, b) => (b.priority - a.priority) || (a.seq - b.seq));
            pump();
        });
    }

    async function pump() {
        if (pumping) return;
        pumping = true;
        while (reqQueue.length) {
            const job = reqQueue.shift();
            try { job.resolve(await doMarketFetch(job)); }
            catch (e) { job.reject(e); }
        }
        pumping = false;
    }

    async function waitWithCountdown(ms, onStatus, label) {
        const end = Date.now() + ms;
        while (Date.now() < end) {
            onStatus && onStatus(`${label} ${`Retrying in ${Math.ceil((end - Date.now()) / 1000)} s…`}`, true);
            await sleep(1000);
        }
    }

    async function fetchMarketResponse(url) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);
        try {
            const res = await fetch(url, { credentials: 'include', signal: controller.signal });
            return { res, body: await res.text() };
        } finally {
            clearTimeout(timeout);
        }
    }

    async function doMarketFetch(job) {
        for (let attempt = 0; attempt <= CONFIG.MAX_RETRIES; attempt++) {
            const wait = lastRequestAt + Math.max(CONFIG.REQUEST_GAP_MS, job.gap) - Date.now();
            if (wait > 0) await sleep(wait);
            lastRequestAt = Date.now();
            let response;
            try {
                response = await fetchMarketResponse(job.url);
            } catch (e) {
                const timedOut = e.name === 'AbortError';
                if (timedOut && attempt >= 1) {
                    throw new Error('Steam did not respond in time; the price request timed out.');
                }
                if (attempt === CONFIG.MAX_RETRIES) {
                    throw e;
                }
                await waitWithCountdown(5000, job.onStatus, timedOut
                    ? 'Steam did not respond in time.'
                    : 'Connection error.');
                continue;
            }
            const { res, body } = response;
            if ([408, 429, 500, 502, 503, 504].includes(res.status)) {
                if (attempt === CONFIG.MAX_RETRIES) throw new Error('Steam returned a temporary HTTP error (HTTP ' + res.status + ')');
                const rateLimited = res.status === 429;
                await waitWithCountdown(
                    rateLimited ? CONFIG.RATE_LIMIT_WAIT_MS : CONFIG.SOFT_LIMIT_WAIT_MS * (attempt + 1),
                    job.onStatus,
                    rateLimited ? 'Steam asked us to slow down.'
                        : 'Steam is temporarily unavailable.'
                );
                continue;
            }
            if (!res.ok) {
                const error = new Error('HTTP ' + res.status);
                error.status = res.status;
                throw error;
            }
            let bad = false, out = body;
            if (job.text) {
                bad = job.expect ? !job.expect.test(body) : false;
            } else {
                try { out = JSON.parse(body); } catch (e) { bad = true; }
                if (!bad && (!out || out.success === false || out.success === 0)) {
                    if (attempt === CONFIG.MAX_RETRIES) throw new Error('Steam request failed');
                    bad = true;
                }
            }
            if (bad) {
                if (attempt === CONFIG.MAX_RETRIES) throw new Error('Steam is not responding right now. Try again in a few minutes.');
                await waitWithCountdown(CONFIG.SOFT_LIMIT_WAIT_MS * (attempt + 1), job.onStatus, 'Steam is briefly not responding.');
                continue;
            }
            return out;
        }
    }
    const setCache = GM_getValue('setCache', {});
    function saveCache() { GM_setValue('setCache', setCache); }
    (function () {
        const limit = Date.now() - 7 * 24 * 60 * 60 * 1000;
        let changed = false;
        for (const k of Object.keys(setCache)) {
            if (!setCache[k] || !(setCache[k].ts > limit)) { delete setCache[k]; changed = true; }
        }
        if (changed) saveCache();
    })();

    function searchUrl(params) {
        const base = 'https://steamcommunity.com/market/search/render/?norender=1&l=english&appid=753';
        return base + '&' + params;
    }

    async function getPriceOverview(hash, opts = {}) {
        const url = `https://steamcommunity.com/market/priceoverview/?appid=753&currency=${steamMarketCurrency()}&market_hash_name=${encodeURIComponent(hash)}`;
        const text = await marketFetch(url, { ...opts, text: true });
        const data = JSON.parse(text);
        if (!data || !data.success || !data.lowest_price) return 0;
        learnCurrency(data.lowest_price);
        return parseMoneyCents(data.lowest_price);
    }

    function cleanGameName(type) {
        return (type || '').replace(/\s*(Foil\s+)?Trading Card$/i, '').trim();
    }

    function ageText(ms) {
        if (ms < 60000) return 'just now';
        if (ms < 3600000) return `${Math.round(ms / 60000)} min ago`;
        const hours = Math.round(ms / 3600000);
        return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} days ago`;
    }

    async function getSetPriceFromCardPage(appId, opts, searchError) {
        const owned = await getOwnedCards(appId);
        const cardsList = owned.map((card) => ({
            hash: card.hash,
            name: card.name,
            icon: card.icon,
            price: 0,
        })).filter((card) => card.hash);
        if (!cardsList.length) throw searchError;

        let cost = 0;
        let priced = 0;
        for (let i = 0; i < cardsList.length; i++) {
            const card = cardsList[i];
            opts.onStatus && opts.onStatus(`Getting prices: ${card.name} (${i + 1}/${cardsList.length})`);
            try {
                card.price = await getPriceOverview(card.hash, opts);
                if (card.price > 0) { cost += card.price; priced++; }
            } catch (e) {
                console.warn('[Badge Budget] Market price overview', card.hash, e);
            }
        }
        if (!priced) {
            throw new Error(`Steam Market search returned HTTP ${searchError.status}; card prices could not be loaded either.`);
        }

        const entry = {
            appId: String(appId),
            name: cleanGameName(owned[0].game) || ('App ' + appId),
            cost,
            cards: cardsList.length,
            complete: priced === cardsList.length,
            cardsList,
            partial: false,
            v: 3,
            ts: Date.now(),
        };
        setCache[appId] = entry;
        saveCache();
        return entry;
    }

    async function getSetPrice(appId, opts = {}) {
        const maxAge = opts.maxAge !== undefined ? opts.maxAge : CONFIG.CACHE_TTL_MS;
        const c = setCache[appId];
        if (c && c.cardsList && c.v === 3 && Date.now() - c.ts < maxAge) return c;

        const url = searchUrl(
            'start=0&count=100' +
            `&category_753_Game%5B%5D=tag_app_${appId}` +
            '&category_753_cardborder%5B%5D=tag_cardborder_0' +
            '&category_753_item_class%5B%5D=tag_item_class_2'
        );
        let json;
        try {
            json = await marketFetch(url, opts);
        } catch (e) {
            if (e.status === 404) return getSetPriceFromCardPage(appId, opts, e);
            throw e;
        }
        const looksPartial = (j) => !j.results || !j.results.length || (j.total_count || 0) > j.results.length;
        if (looksPartial(json)) {
            await sleep(1500);
            json = await marketFetch(url, opts);
        }
        if (!json.results || !json.results.length) throw Object.assign(new Error('No cards for this game on the Market'), { code: 'NO_CARDS' });
        const results = json.results;
        const seen = new Set();
        let cost = 0;
        let missing = 0;
        let name = '';
        const cardsList = [];
        for (const r of results) {
            if (seen.has(r.hash_name)) continue;
            seen.add(r.hash_name);
            const ad = r.asset_description || {};
            if (!name && ad.type) name = cleanGameName(ad.type);
            if (r.sell_price_text) learnCurrency(r.sell_price_text);
            const listed = r.sell_listings > 0 && r.sell_price > 0;
            if (listed) cost += r.sell_price;
            else missing++;
            cardsList.push({
                hash: r.hash_name,
                name: ad.name || r.name || '',
                icon: ad.icon_url || '',
                price: listed ? r.sell_price : 0,
                listings: r.sell_listings || 0,
            });
        }
        const entry = {
            appId: String(appId),
            name: name || ('App ' + appId),
            cost,
            cards: seen.size,
            complete: seen.size > 0 && missing === 0,
            cardsList,
            partial: (json.total_count || 0) > results.length,
            v: 3,                       ts: Date.now(),
        };
        if (entry.partial) entry.complete = false;
        setCache[appId] = entry;
        saveCache();
        return entry;
    }
    const ownedCardsCache = new Map();
    let lastPageFetchAt = 0;

    async function getOwnedCards(appId, url) {
        const c = ownedCardsCache.get(appId);
        if (c && Date.now() - c.ts < 10 * 60 * 1000) return c.cards;
        const wait = lastPageFetchAt + 900 - Date.now();
        if (wait > 0) await sleep(wait);
        lastPageFetchAt = Date.now();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);
        let html;
        try {
            const res = await fetch(url || buyUrl(appId), { credentials: 'include', signal: controller.signal });
            if (!res.ok) throw new Error('Could not open the card page (HTTP ' + res.status + ')');
            html = await res.text();
        } finally {
            clearTimeout(timeout);
        }
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const cards = $$('.badge_card_set_card', doc).map((el) => {
            const qtyEl = $('.badge_card_set_text_qty', el);
            let qty = qtyEl ? parseInt((qtyEl.textContent.match(/\d+/) || ['0'])[0], 10) : 0;
            if (!qtyEl && el.classList.contains('owned')) qty = 1;
            const textEl = $('.badge_card_set_title', el) || $('.badge_card_set_text', el);
            let name = textEl ? textEl.textContent : '';
            if (qtyEl) name = name.replace(qtyEl.textContent, '');
            const img = $('img', el);
            name = name.replace(/\s+/g, ' ').trim();
            const marketLink = $('a[href*="/market/listings/753/"]', el);
            let hash = el.getAttribute('data-market-hash-name') || '';
            if (!hash && marketLink) {
                const path = new URL(marketLink.href, location.origin).pathname;
                hash = decodeURIComponent(path.slice(path.lastIndexOf('/') + 1));
            }
            if (!hash && name) hash = `${appId}-${name}`;
            return { name, hash, icon: img ? img.getAttribute('src') || '' : '', qty };
        });
        const info = $('.badge_current .badge_info_description', doc) || $('.badge_info_description', doc);
        if (info) {
            const t = info.textContent.replace(/\s+/g, ' ');
            const lv = t.match(/Level\s*(\d+)/i) || t.match(/(\d+)\.\s*Level/i);
            const xp = t.match(/([\d.,]+)\s*XP/i);
            if (lv) cards.level = parseInt(lv[1], 10);
            else if (xp) cards.level = Math.floor(parseInt(xp[1].replace(/[.,]/g, ''), 10) / 100);
        } else if (cards.length) {
            cards.level = 0;
        }
        ownedCardsCache.set(appId, { ts: Date.now(), cards });
        return cards;
    }

    const normName = (s) => String(s || '').toLowerCase().replace(/\(trading card\)/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

    function computeNeeds(set, owned, level, targetLevel = CONFIG.MAX_LEVEL) {
        const remaining = Math.max(0, targetLevel - level);
        const used = new Set();
        const cards = set.cardsList.map((card) => {
            let qty = 0;
            if (owned && owned.length) {
                let idx = card.icon ? owned.findIndex((o, i) => !used.has(i) && o.icon && o.icon.includes(card.icon)) : -1;
                if (idx < 0) idx = owned.findIndex((o, i) => !used.has(i) && normName(o.name) === normName(card.name));
                if (idx >= 0) { used.add(idx); qty = owned[idx].qty; }
            }
            return { ...card, have: qty };
        });
        const perLevel = [];
        for (let j = 1; j <= remaining; j++) {
            perLevel.push(cards.reduce((s, c) => s + (c.have < j ? c.price : 0), 0));
        }
        const missingCards = cards.reduce((s, c) => s + Math.max(0, remaining - c.have), 0);
        const unpricedCards = cards.reduce((s, c) => s + (c.hash && Number.isFinite(c.price) && c.price > 0 ? 0 : Math.max(0, remaining - c.have)), 0);
        return {
            remaining,
            cards,
            perLevel,
            total: perLevel.reduce((a, b) => a + b, 0),
            missingCards,
            unpricedCards,
            haveInSet: cards.filter((c) => c.have > 0).length,
        };
    }

    function itemsForLevels(cards, levels) {
        return cards.filter((c) => c.hash && Number.isFinite(c.price) && c.price > 0)
            .map((c) => ({ hash: c.hash, qty: Math.max(0, levels - c.have) }))
            .filter((i) => i.qty > 0);
    }

    const marginPct = () => GM_getValue('safetyMargin', 10);
    const withMargin = (c) => Math.round(c * (1 + marginPct() / 100));
    const marginLine = (c) => (marginPct() && c
        ? `with ${marginPct()}% safety margin ≈ ${money(withMargin(c))}` : '');

    function stockShort(cards, levels) {
        return cards
            .map((c) => ({ name: c.name || String(c.hash).replace(/^\d+-/, ''), need: Math.max(0, levels - c.have), listings: c.listings }))
            .filter((c) => c.listings !== undefined && c.need > c.listings);
    }
    function stockWarnHtml(short) {
        if (!short.length) return '';
        const list = short.slice(0, 3).map((x) => `${esc(x.name)} (need ${x.need}, ${x.listings} listed)`).join(', ')
            + (short.length > 3 ? ' …' : '');
        return `<div class="sra-bb-warn">${`Not enough cards on the Market: ${list}. The bulk buy may not complete.`}</div>`;
    }

    function unpricedWarningHtml(need) {
        return need.unpricedCards
            ? `<div class="sra-bb-warn">${`${need.unpricedCards} missing ${pl(need.unpricedCards, 'card has', 'cards have')} unverified price or Market data and were omitted from the order to avoid a Steam error.`}</div>`
            : '';
    }

    function multibuyUrl(items) {
        const merged = new Map();
        items.forEach((i) => merged.set(i.hash, (merged.get(i.hash) || 0) + i.qty));
        const parts = Array.from(merged).filter(([, q]) => q > 0)
            .map(([h, q]) => `items%5B%5D=${encodeURIComponent(h)}&qty%5B%5D=${q}`);
        return 'https://steamcommunity.com/market/multibuy?appid=753&' + parts.join('&');
    }

    const MULTIBUY_CHUNK = 40;
    function multibuyChunks(items) {
        const merged = new Map();
        items.forEach((i) => merged.set(i.hash, (merged.get(i.hash) || 0) + i.qty));
        const all = Array.from(merged, ([hash, qty]) => ({ hash, qty })).filter((i) => i.qty > 0);
        const out = [];
        for (let k = 0; k < all.length; k += MULTIBUY_CHUNK) out.push(all.slice(k, k + MULTIBUY_CHUNK));
        return out;
    }
    function buyAllHtml(kind, items, label) {
        const parts = multibuyChunks(items);
        if (parts.length <= 1) {
            return `<a class="sra-buy sra-buyall" data-fresh-buy="${kind}" href="${multibuyUrl(items)}" target="_blank">${ICO.cart}${label}</a>`;
        }
        return `<div class="sra-buyparts">
            <div class="sra-buyparts-head">${label}</div>
            <div class="sra-muted">${`Too many card types for one page, so the purchase is split into <b>${parts.length} parts</b>. Open them one by one.`}</div>
            <div class="sra-buyparts-row">${parts.map((pt, k) => `<a class="sra-buy sra-buyall" data-fresh-buy="${kind}" href="${multibuyUrl(pt)}" target="_blank">${`Part ${k + 1}/${parts.length}`} · ${pt.reduce((a, i) => a + i.qty, 0)} ${pl(pt.reduce((a, i) => a + i.qty, 0), 'card', 'cards')}</a>`).join('')}</div>
        </div>`;
    }

    const ICO = {
        cart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.2l2.3 10.4a1.6 1.6 0 0 0 1.6 1.2h8.4a1.6 1.6 0 0 0 1.6-1.2L21 7.5H6"/><circle cx="9.5" cy="20" r="1.4"/><circle cx="17.5" cy="20" r="1.4"/></svg>',
        cartPlus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.2l2.3 10.4a1.6 1.6 0 0 0 1.6 1.2h8.4a1.6 1.6 0 0 0 1.6-1.2L21 7.5H6"/><circle cx="9.5" cy="20" r="1.4"/><circle cx="17.5" cy="20" r="1.4"/><path d="M13 9.2v4M11 11.2h4"/></svg>',
        check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
        min: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>',
        expand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>',
    };
    function parseBadgeRow(row) {
        const link = $('a.badge_row_overlay', row);
        if (!link) return null;
        const href = link.getAttribute('href') || '';
        const m = href.match(/\/gamecards\/(\d+)\/?(\?[^#]*)?/);
        if (!m) return null;
        if (/border=1/.test(m[2] || '')) return { foil: true };
        const title = ($('.badge_title', row) || {}).textContent || '';
        if (/\bfoil\b/i.test(title)) return { foil: true };

        let level = 0;
        const desc = $('.badge_info_description', row);
        if (desc) {
            const t = desc.textContent.replace(/\s+/g, ' ');
            const lv = t.match(/Level\s*(\d+)/i) || t.match(/(\d+)\.\s*Level/i);
            if (lv) level = parseInt(lv[1], 10);
            else {
                const xp = t.match(/([\d.,]+)\s*XP/i);
                if (xp) level = Math.floor(parseInt(xp[1].replace(/[.,]/g, ''), 10) / 100);
            }
        }
        const titleEl = $('.badge_title', row);
        let nameText = title;
        if (titleEl) { const c = titleEl.cloneNode(true); c.querySelectorAll('.badge_view_details').forEach((x) => x.remove()); nameText = c.textContent; }
        const name = nameText.replace(/\s+/g, ' ').replace(/View details/gi, '').trim();
        const cardsUrl = new URL(href, location.origin).href;
        return { foil: false, appId: m[1], level, name, cardsUrl };
    }

    function collectBadges(doc) {
        return $$('.badge_row', doc).map((row) => ({ row, info: parseBadgeRow(row) }))
            .filter((x) => x.info && !x.info.foil);
    }

    function otherBadgePageUrls() {
        const nums = $$('.pagebtn, .pagelink, .profile_paging a')
            .map((a) => (a.getAttribute('href') || '').match(/[?&]p=(\d+)/))
            .filter(Boolean).map((m) => parseInt(m[1], 10));
        const max = nums.length ? Math.max(...nums) : 1;
        const cur = parseInt(new URLSearchParams(location.search).get('p') || '1', 10);
        const base = location.origin + location.pathname;
        const urls = [];
        for (let p = 1; p <= max; p++) if (p !== cur) urls.push(`${base}?p=${p}`);
        return urls;
    }
    const panel = document.createElement('div');
    panel.id = 'sra-panel';
    panel.innerHTML = `
        <div class="sra-head">
            <div class="sra-brand"><b class="sra-wordmark">Badge <span>Budget</span></b><span class="sra-mini-sum" id="sra-mini-sum"></span></div>
            <div class="sra-head-btns"><button title="Minimize / Expand" aria-label="Minimize / Expand" data-act="min">${ICO.min}</button></div>
        </div>
        <div class="sra-tabs">
            <div class="sra-tab active" data-tab="mine"><span class="sra-ti"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="5.5"></circle><path d="M8.6 13.4 7 21l5-2.6 5 2.6-1.6-7.6"></path></svg></span><span>My Badges</span></div>
            <div class="sra-tab" data-tab="basket"><span class="sra-ti"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.2l2.3 10.4a1.6 1.6 0 0 0 1.6 1.2h8.4a1.6 1.6 0 0 0 1.6-1.2L21 7.5H6"></path><circle cx="9.5" cy="20" r="1.4"></circle><circle cx="17.5" cy="20" r="1.4"></circle></svg></span><span>Cart</span><span class="sra-count" id="sra-basket-count"></span></div>
        </div>
        <div class="sra-body"><div class="sra-inner">
            <div class="sra-pane active" data-pane="mine">
                <div class="sra-total">
                    <div class="sra-muted">All badges to level 5 · estimated cost</div>
                    <div class="sra-big" id="sra-grand">—</div>
                    <div class="sra-muted" id="sra-grand-safe"></div>
                    <div class="sra-muted" id="sra-summary">Not calculated yet</div>
                </div>
                <div class="sra-card sra-controls">
                    <button class="sra-btn" id="sra-calc">Calculate</button>
                    <label title="Cards you already own are not counted in the cost"><input type="checkbox" id="sra-deduct"> Subtract cards I own</label>
                </div>
                <div class="sra-progress" id="sra-prog1"><i></i></div>
                <div class="sra-status" id="sra-status1"></div>
                <div id="sra-mine-note"></div>
                <ul class="sra-list" id="sra-mine-list"></ul>
            </div>
            <div class="sra-pane" data-pane="basket">
                <div class="sra-total" id="sra-basket-total" style="display:none">
                    <div class="sra-seg" id="sra-basket-target">
                        <button type="button" data-target="one">+1 level</button>
                        <button type="button" data-target="max">Up to level 5</button>
                    </div>
                    <div id="sra-basket-summary"></div>
                </div>
                <div id="sra-basket-items"></div>
                <div class="sra-row" id="sra-basket-tools" style="display:none">
                    <button class="sra-btn sra-sec" id="sra-basket-refresh">↻ Refresh prices</button>
                    <button class="sra-btn sra-sec" id="sra-basket-clear" style="margin-left:auto">Empty cart</button>
                </div>
            </div>
        </div></div>`;
    document.body.appendChild(panel);
    function showPane(name) {
        $$('.sra-tab', panel).forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === name));
        $$('.sra-pane', panel).forEach((pane) => pane.classList.toggle('active', pane.dataset.pane === name));
    }
    $$('.sra-tab', panel).forEach((tab) => tab.addEventListener('click', () => showPane(tab.dataset.tab)));
    $('[data-act="min"]', panel).addEventListener('click', (event) => {
        const minimized = panel.classList.toggle('sra-min');
        event.currentTarget.innerHTML = minimized ? ICO.expand : ICO.min;
        const label = minimized ? 'Open panel' : 'Minimize';
        event.currentTarget.title = label;
        event.currentTarget.setAttribute('aria-label', label);
        GM_setValue('panelMin', minimized);
        syncMiniSum();
    });
    $('.sra-head', panel).addEventListener('click', (event) => {
        if (panel.classList.contains('sra-min') && !event.composedPath().some((node) => node.tagName === 'BUTTON')) $('[data-act="min"]', panel).click();
    });
    function syncMiniSum() {
        const element = $('#sra-mini-sum', panel);
        const busy = $('#sra-calc').disabled;
        const value = $('#sra-grand').textContent;
        const total = value && value !== '—' ? `<span>${esc(value)}</span>` : '';
        element.innerHTML = busy ? `<span class="sra-spin"></span>${total}` : total;
        element.title = 'All badges to level 5 · estimated cost';
    }
    new MutationObserver(syncMiniSum).observe($('.sra-pane[data-pane="mine"]', panel), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['disabled'] });
    if (GM_getValue('panelMin', false)) $('[data-act="min"]', panel).click();

    function makeLoader(progId, statusId, btn, busyLabel) {
        const bar = $('#' + progId);
        const st = $('#' + statusId);
        const fill = $('i', bar);
        const idleLabel = btn.textContent;
        let t0 = 0, timer = null, text = '', waiting = false;

        function paint() {
            const sec = t0 ? Math.floor((Date.now() - t0) / 1000) : 0;
            st.classList.toggle('sra-wait', waiting);
            bar.classList.toggle('sra-wait', waiting);
            st.innerHTML = !text && !timer ? '' : `<span>${esc(text)}</span>` + (timer ? `<span class="sra-muted">${`${sec} s`}</span>` : '');
        }
        return {
            start(msg) {
                t0 = Date.now(); waiting = false; text = msg || 'Starting…';
                bar.classList.add('on');
                fill.style.width = '3%';
                btn.disabled = true;
                btn.innerHTML = `<span class="sra-spin"></span>${esc(busyLabel)}`;
                clearInterval(timer);
                timer = setInterval(paint, 1000);
                paint();
            },
            progress(frac) { fill.style.width = Math.max(3, Math.min(100, Math.round(frac * 100))) + '%'; },
            status(msg, isWaiting) { text = msg; waiting = !!isWaiting; paint(); },
            done(msg) {
                clearInterval(timer); timer = null; waiting = false;
                fill.style.width = '100%';
                text = msg || 'Done.';
                paint();
                btn.disabled = false;
                btn.textContent = idleLabel;
                setTimeout(() => { if (!timer) bar.classList.remove('on'); }, 900);
            },
        };
    }

    const buyUrl = (appId) => `https://steamcommunity.com/my/gamecards/${appId}/`;
    const myResults = new Map();
    const FRESH_MS = 3 * 60 * 1000;
    let basketFreshUntil = 0;
    let basketFreshNote = '';
    let basketTotalNow = 0;
    const badgeLevels = new Map();
    let calcRunning = false;

    const deductBox = $('#sra-deduct');
    deductBox.checked = GM_getValue('deductOwned', true);
    deductBox.addEventListener('change', () => GM_setValue('deductOwned', deductBox.checked));

    function renderBadgeResult(r, deduct, ownedErr) {
        if (deduct !== undefined) { r.deduct = deduct; r.ownedErr = ownedErr; }
        deduct = r.deduct; ownedErr = r.ownedErr;
        const { set, need } = r;
        const items = itemsForLevels(need.cards, need.remaining);
        const buyCount = items.reduce((sum, item) => sum + item.qty, 0);
        const warn = !set.complete || ownedErr || stockShort(need.cards, need.remaining).length;
        renderRowBox(r.row,
            `<div class="sra-bb-grid">` +
            `<span>Level</span><span><b>${r.level}</b> → 5</span>` +
            `<span>Sets needed</span><span><b>${need.remaining}</b></span>` +
            `<span>${`1 set (${set.realCards || set.cards} ${pl(set.realCards || set.cards, 'card', 'cards')})`}</span><span><b>${money(set.cost)}</b>${set.unlisted ? '+?' : ''}</span>` +
            (deduct && !ownedErr ? `<span>You own</span><span><b>${need.haveInSet}</b> / ${set.realCards || set.cards} types</span>` : '') +
            `<span>Cards missing</span><span><b>${need.missingCards}</b></span>` +
            `<div class="sra-bb-total"><span>Estimated total</span><b>${money(need.total)}</b></div>` +
            (marginLine(need.total) ? `<div class="sra-bb-safe">${marginLine(need.total)}</div>` : '') +
            stockWarnHtml(stockShort(need.cards, need.remaining)) +
            unpricedWarningHtml(need) +
            (setWarning(set) ? `<div class="sra-bb-warn">${setWarning(set)}</div>` : '') +
            (ownedErr ? `<div class="sra-bb-warn">Couldn’t read your cards, so the estimate may include cards you own. Retry before buying.</div>` : '') +
            (r.freshNote ? `<div class="sra-bb-fresh">${r.freshNote}</div>` : '') +
            (items.length ? `${deduct && ownedErr ? '' : `<a class="sra-buy sra-bb-buy" data-fresh-mine="${r.appId}" href="${multibuyUrl(items)}" target="_blank">${ICO.cart}${`Buy ${buyCount} missing ${pl(buyCount, 'card', 'cards')}`}</a>`}${cartBtn(r.appId, false)}` : '') +
            `<div class="sra-bb-age"><span>Price: ${ageText(Date.now() - set.ts)}</span>` +
            `<button class="sra-mini" data-refresh="${r.appId}" title="Reload price and your cards">Refresh</button></div>` +
            `</div>`,
            warn ? 'sra-warn' : '');
    }

    function checkSetSize(set, owned) {
        if (owned && owned.length > set.cards) {
            return { ...set, complete: false, unlisted: owned.length - set.cards, realCards: owned.length };
        }
        return set;
    }

    function setWarning(set) {
        if (set.unlisted) return `${set.unlisted} ${pl(set.unlisted, 'card is', 'cards are')} not on the Market right now and not in the total.`;
        if (set.partial) return 'Steam sent incomplete data; press Refresh.';
        if (!set.complete) return 'Some cards aren’t on the Market, so the total may be low.';
        return '';
    }

    function renderMineList() {
        const results = Array.from(myResults.values()).sort((a, b) => a.need.total - b.need.total);
        $('#sra-mine-list').innerHTML = results.map((r) => {
            const items = itemsForLevels(r.need.cards, r.need.remaining);
            return `
            <li>
                <span class="sra-name" title="${esc(r.set.name)}">${esc(r.set.name)}<span class="sra-muted">Lv ${r.level} · ${`${r.need.missingCards} ${pl(r.need.missingCards, 'card', 'cards')} missing`}${r.need.unpricedCards ? ` · ${r.need.unpricedCards} unpriced` : ''}${r.deduct && r.ownedErr ? ' · cards unreadable' : ''}</span></span>
                <span class="sra-price">${money(r.need.total)}</span>
                ${items.length ? `${r.deduct && r.ownedErr ? '' : `<a class="sra-buy" data-fresh-mine="${r.appId}" href="${multibuyUrl(items)}" target="_blank" title="First updates the price, then opens the missing cards on one page">Buy missing</a>`}${cartBtn(r.appId, true)}` : ''}
            </li>`;
        }).join('');
    }

    function cartBtn(appId, compact) {
        const on = inBasket(appId);
        const title = on ? 'In your cart; press to view' : 'Add this badge to the Cart and buy it there together with others';
        return compact
            ? `<button type="button" class="sra-mini sra-cartadd${on ? ' on' : ''}" data-mine-cart="${appId}" title="${title}" aria-label="${title}">${on ? ICO.check : ICO.cartPlus}</button>`
            : `<button type="button" class="sra-bb-cart${on ? ' on' : ''}" data-mine-cart="${appId}" title="${title}">${on ? 'In cart ✓' : 'Add to cart'}</button>`;
    }
    function syncCartButtons() {
        $$('[data-mine-cart]').forEach((b) => {
            const on = inBasket(b.dataset.mineCart);
            if (on === b.classList.contains('on')) return;
            b.outerHTML = cartBtn(b.dataset.mineCart, !b.classList.contains('sra-bb-cart'));
        });
    }
    document.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('[data-mine-cart]');
        if (!b) return;
        e.preventDefault();
        const appId = b.dataset.mineCart;
        if (inBasket(appId)) { showPane('basket'); if (panel.classList.contains('sra-min')) $('[data-act="min"]', panel).click(); return; }
        addToBasket([appId]);
    });

    function setGrand(v) {
        $('#sra-grand').textContent = money(v);
        $('#sra-grand-safe').textContent = marginLine(v);
    }
    function recomputeGrand() {
        const grand = Array.from(myResults.values()).reduce((s, r) => s + r.need.total, 0);
        setGrand(grand);
    }

    async function refreshMineResult(r) {
        let set = await getSetPrice(r.appId, { priority: PRIORITY.USER, maxAge: 0 });
        let owned = null;
        r.ownedErr = '';
        if (r.deduct) {
            ownedCardsCache.delete(r.appId);
            try { owned = await getOwnedCards(r.appId, r.cardsUrl); } catch (err) { r.ownedErr = err.message; }
        }
        set = checkSetSize(set, owned);
        r.set = set;
        r.need = computeNeeds(set, owned, r.level);
        if (r.row) renderBadgeResult(r);
        recomputeGrand();
        renderMineList();
    }

    const freshMine = {};
    document.addEventListener('click', async (e) => {
        const a = e.target.closest && e.target.closest('[data-fresh-mine]');
        if (!a) return;
        const appId = a.dataset.freshMine;
        const r = myResults.get(appId);
        if (!r || Date.now() < (freshMine[appId] || 0)) return;
        e.preventDefault();
        e.stopPropagation();
        if (a.dataset.busy) return;
        a.dataset.busy = '1';
        const before = r.need.total;
        a.innerHTML = `<span class="sra-spin"></span>Updating price…`;
        try {
            await refreshMineResult(r);
        } catch (error) {
            const message = `Could not refresh the price: ${esc(error.message || String(error))}. Try again before buying.`;
            r.freshNote = `<div class="sra-note sra-danger">${message}</div>`;
            if (r.row) renderBadgeResult(r);
            renderMineList();
            $('#sra-mine-note').innerHTML = `<div class="sra-note sra-danger"><b>${esc(r.set.name)}:</b> ${message}</div>`;
            return;
        }
        if (r.deduct && r.ownedErr) {
            const message = 'Price is current, but your cards could not be read. Refresh the badge calculation before buying.';
            r.freshNote = `<div class="sra-note sra-danger">${message}</div>`;
            if (r.row) renderBadgeResult(r);
            renderMineList();
            $('#sra-mine-note').innerHTML = `<div class="sra-note sra-danger"><b>${esc(r.set.name)}:</b> ${message}</div>`;
            return;
        }
        freshMine[appId] = Date.now() + FRESH_MS;
        const after = r.need.total, diff = after - before;
        const msg = Math.abs(diff) < 1
            ? `The price is current (${money(after)}). Press “Buy missing” again to buy.`
            : `${`The price changed: ${money(before)} → <b>${money(after)}</b>. Press “Buy missing” again to buy.`}`;
        const cls = Math.abs(diff) >= 1 && diff > 0 ? 'sra-danger' : 'sra-gift';
        r.freshNote = `<div class="sra-note ${cls}">${msg}</div>`;
        if (r.row) renderBadgeResult(r);
        renderMineList();
        $('#sra-mine-note').innerHTML = `<div class="sra-note ${cls}"><b>${esc(r.set.name)}:</b> ${msg}</div>`;
        setTimeout(() => {
            r.freshNote = '';
            if (r.row) renderBadgeResult(r);
            $('#sra-mine-note').innerHTML = '';
        }, FRESH_MS + 500);
    }, true);

    document.addEventListener('click', async (e) => {
        const btn = e.target.closest && e.target.closest('[data-refresh]');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        const r = myResults.get(btn.dataset.refresh);
        if (!r || btn.disabled) return;
        btn.disabled = true;
        btn.innerHTML = '<span class="sra-spin"></span>';
        try {
            await refreshMineResult(r);
        } catch (err) {
            btn.disabled = false;
            btn.textContent = '⚠';
            btn.title = 'Could not refresh: ' + err.message;
        }
    }, true);

    function renderRowBox(row, html, cls) {
        let box = $('.sra-badge-box', row);
        if (!box) {
            box = document.createElement('div');
            const host = $('.badge_current', row);
            if (host) host.appendChild(box);
            else {
                const title = $('.badge_title_row', row);
                if (title) title.insertAdjacentElement('afterend', box);
                else row.appendChild(box);
            }
        }
        box.className = 'sra-badge-box' + (cls ? ' ' + cls : '');
        box.innerHTML = html;
    }

    const loader1 = makeLoader('sra-prog1', 'sra-status1', $('#sra-calc'), 'Calculating…');

    async function runCalc(forceFresh) {
        if (calcRunning) return;
        calcRunning = true;
        loader1.start('Reading badges…');
        const onStatus = (t, w) => loader1.status(t, w);

        try {
            let items = collectBadges(document).map((x) => ({ ...x.info, row: x.row }));
            let unreadablePages = 0;
            let failedPrices = 0;

            {
                const urls = otherBadgePageUrls();
                for (let i = 0; i < urls.length; i++) {
                    loader1.status(`Reading badge pages (${i + 1}/${urls.length})…`);
                    loader1.progress((i + 1) / (urls.length + 1) * 0.2);
                    try {
                        const html = await (await fetch(urls[i], { credentials: 'include' })).text();
                        const doc = new DOMParser().parseFromString(html, 'text/html');
                        items = items.concat(collectBadges(doc).map((x) => ({ ...x.info, row: null })));
                    } catch (error) {
                        unreadablePages++;
                        console.warn('[Badge Budget] Could not read badge page', urls[i], error);
                    }
                    await sleep(800);
                }
            }

            const byApp = new Map();
            for (const it of items) {
                const prev = byApp.get(it.appId);
                if (!prev || it.level > prev.level || (it.row && !prev.row)) byApp.set(it.appId, it);
            }
            const all = Array.from(byApp.values());
            all.forEach((it) => badgeLevels.set(it.appId, it.level));
            const todo = all.filter((it) => it.level < CONFIG.MAX_LEVEL);
            all.filter((it) => it.level >= CONFIG.MAX_LEVEL && it.row)
               .forEach((it) => renderRowBox(it.row, `Level ${it.level} · complete`, 'sra-done'));
            todo.filter((it) => it.row && !setCache[it.appId])
               .forEach((it) => renderRowBox(it.row, '<span class="sra-spin"></span>' + 'Price in queue…'));

            let grand = 0;
            let done = 0;
            let incomplete = 0;
            let failedOwned = 0;
            const deduct = $('#sra-deduct').checked;
            myResults.clear();

            for (const it of todo) {
                onStatus(`Getting prices: ${it.name || it.appId} (${done + 1}/${todo.length})`);
                if (it.row && !setCache[it.appId]) renderRowBox(it.row, '<span class="sra-spin"></span>' + 'Getting prices…');
                try {
                    let set = await getSetPrice(it.appId, { priority: PRIORITY.BACKGROUND, onStatus, maxAge: forceFresh ? 0 : CONFIG.MINE_MAX_AGE_MS });
                    let owned = null;
                    let ownedErr = '';
                    if (deduct) {
                        onStatus(`Reading your cards: ${set.name} (${done + 1}/${todo.length})`);
                        try { owned = await getOwnedCards(it.appId, it.cardsUrl); }
                        catch (e) {
                            ownedErr = e.message;
                            failedOwned++;
                            console.warn('[Badge Budget] Could not read owned cards', it.appId, e);
                        }
                    }
                    set = checkSetSize(set, owned);
                    const need = computeNeeds(set, owned, it.level);
                    grand += need.total;
                    if (!set.complete) incomplete++;
                    const r = { ...it, set, need, deduct, ownedErr };
                    myResults.set(it.appId, r);
                    if (it.row) renderBadgeResult(r, deduct, ownedErr);
                } catch (e) {
                    failedPrices++;
                    console.warn('[Badge Budget] Could not get badge price', it.appId, e);
                    if (it.row) renderRowBox(it.row, 'Could not get price: ' + esc(e.message), 'sra-warn');
                }
                done++;
                loader1.progress(0.2 + 0.8 * done / todo.length);
                setGrand(grand);
                $('#sra-summary').textContent = `${done}/${todo.length} ${pl(todo.length, 'badge', 'badges')} done…`;
            }

            setGrand(grand);
            $('#sra-summary').textContent =
                `${todo.length} ${pl(todo.length, 'badge', 'badges')} below level 5 · ${all.length - todo.length} done` +
                (deduct ? ' · your cards subtracted' : '') +
                (incomplete ? ` · ${incomplete} ${pl(incomplete, 'set', 'sets')} have missing cards` : '') +
                (failedPrices ? ` · ${failedPrices} ${pl(failedPrices, 'badge price', 'badge prices')} could not be loaded` : '') +
                (failedOwned ? ` · ${failedOwned} card inventories could not be read` : '') +
                (unreadablePages ? ` · ${unreadablePages} ${pl(unreadablePages, 'badge page', 'badge pages')} could not be read` : '');

            renderMineList();
            refreshBasketView();
            loader1.done('Done.');
        } catch (e) {
            loader1.done('Error: ' + e.message);
        } finally {
            calcRunning = false;
        }
    }
    $('#sra-calc').addEventListener('click', () => runCalc(true));
    let basket = GM_getValue('basket', []);
    const saveBasket = () => { GM_setValue('basket', basket); syncCartButtons(); };
    const inBasket = (appId) => basket.some((item) => item.appId === appId);
    const basketSets = new Map();
    const basketOwned = new Map();
    const basketOwnedErrors = new Map();
    let basketLoaded = false;
    let basketTarget = GM_getValue('basketTarget', 'max');

    async function loadBasketOwned(appId, fresh) {
        if (!fresh && basketOwned.has(appId)) return basketOwned.get(appId);
        if (fresh) ownedCardsCache.delete(appId);
        try {
            const owned = await getOwnedCards(appId);
            basketOwned.set(appId, owned);
            basketOwnedErrors.delete(appId);
            return owned;
        } catch (error) {
            basketOwned.set(appId, null);
            basketOwnedErrors.set(appId, error.message || String(error));
            console.warn('[Badge Budget] Could not read owned cards', appId, error);
            return null;
        }
    }

    async function ensureGame(appId, fresh, onStatus) {
        try {
            const set = await getSetPrice(appId, { priority: PRIORITY.USER, onStatus, maxAge: fresh ? 0 : CONFIG.CACHE_TTL_MS });
            await loadBasketOwned(appId, fresh);
            basketSets.set(appId, set);
            return set;
        } catch (error) {
            basketSets.set(appId, { error: error.message });
            throw error;
        }
    }

    function gameModel(appId, target) {
        let set = basketSets.get(appId);
        if (!set || set.error) return null;
        const mine = myResults.get(appId);
        const owned = basketOwned.get(appId) || null;
        let level = 0, levelKnown = true;
        if (mine) level = mine.level;
        else if (owned && owned.level !== undefined) level = owned.level;
        else if (badgeLevels.has(appId)) level = badgeLevels.get(appId);
        else levelKnown = false;
        set = checkSetSize(set, owned);
        const to = level >= CONFIG.MAX_LEVEL ? level : (target === 'one' ? level + 1 : CONFIG.MAX_LEVEL);
        const need = computeNeeds(set, owned, level, to);
        const items = itemsForLevels(need.cards, need.remaining);
        return { appId, set, owned, level, levelKnown, target: to, need, items, gained: to - level };
    }

    function basketEntryHtml(item) {
        const set = basketSets.get(item.appId);
        const name = (set && set.name) || item.name || 'App ' + item.appId;
        const head = `<div class="sra-wl-head">
                <a class="sra-wl-name" href="${buyUrl(item.appId)}" target="_blank" title="Open card page">${esc(name)}</a>
                <span class="sra-muted">${item.appId}</span>
                <button class="sra-wl-x" data-basket-remove="${item.appId}" title="Remove from cart">✕</button></div>`;
        if (!set) return head + `<div class="sra-wl-info"><span><span class="sra-spin"></span>Getting prices…</span></div>`;
        if (set.error) return head + `<div class="sra-wl-info">${esc(set.error)}
            <button class="sra-mini" data-cart-refresh="${item.appId}">↻ Retry</button></div>`;
        const model = gameModel(item.appId, basketTarget);
        if (!model) return head;
        const full = model.level >= CONFIG.MAX_LEVEL;
        const stat = (label, value, cls) => `<div class="sra-stat"><span>${label}</span><b class="${cls || ''}">${value}</b></div>`;
        return head + `
            <div class="sra-stats">
                ${stat('Level', full ? `${model.level} ✓` : `${model.level}${model.levelKnown ? '' : '?'} → ${model.target}`, full ? 'sra-g' : 'sra-b')}
                ${stat('Cost', full ? '—' : money(model.need.total), 'sra-g')}
                ${stat('Missing', full ? '—' : `${model.need.missingCards} ${pl(model.need.missingCards, 'card', 'cards')}`)}
                ${stat('1 set', money(set.cost))}
            </div>
            <div class="sra-wl-meta">${model.need.haveInSet ? `You own ${model.need.haveInSet}/${model.set.realCards || set.cards} ${pl(model.set.realCards || set.cards, 'type', 'types')} · ` : ''}${model.levelKnown ? '' : 'Badge level unknown, counted as 0 · '}Price ${ageText(Date.now() - set.ts)}</div>
            ${setWarning(model.set) ? `<div class="sra-bb-warn">${setWarning(model.set)}</div>` : ''}
            ${basketOwnedErrors.has(item.appId) ? '<div class="sra-bb-warn">Could not read your cards. Retry before buying to avoid duplicates.</div>' : ''}
            ${full ? '' : stockWarnHtml(stockShort(model.need.cards, model.target - model.level))}
            ${full ? '' : unpricedWarningHtml(model.need)}
            <div class="sra-wl-foot"><span class="sra-muted">${model.items.length} cards to buy</span>
                <button class="sra-mini sra-icon" data-cart-refresh="${item.appId}" title="Reload price and your cards">↻</button>
            </div>`;
    }

    function renderBasketItems(flashAppId) {
        const box = $('#sra-basket-items');
        const present = new Set();
        for (const item of basket) {
            present.add(item.appId);
            let element = $(`.sra-wl[data-app="${item.appId}"]`, box);
            if (!element) {
                element = document.createElement('div');
                element.className = 'sra-wl';
                element.dataset.app = item.appId;
                box.appendChild(element);
            }
            element.innerHTML = basketEntryHtml(item);
            if (item.appId === flashAppId) {
                element.classList.remove('sra-flash');
                void element.offsetWidth;
                element.classList.add('sra-flash');
                element.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
        }
        $$('.sra-wl', box).forEach((element) => { if (!present.has(element.dataset.app)) element.remove(); });
    }

    function renderBasketSummary() {
        $$('#sra-basket-target button').forEach((button) => button.classList.toggle('active', button.dataset.target === basketTarget));
        const models = basket.map((item) => gameModel(item.appId, basketTarget)).filter(Boolean);
        const loading = basket.filter((item) => !basketSets.has(item.appId)).length;
        const cost = models.reduce((sum, model) => sum + model.need.total, 0);
        const gained = models.reduce((sum, model) => sum + model.gained, 0);
        const items = models.flatMap((model) => model.items);
        const ownershipErrors = models.filter((model) => basketOwnedErrors.has(model.appId)).length;
        const cardCount = items.reduce((sum, item) => sum + item.qty, 0);
        const unknownLv = models.filter((model) => !model.levelKnown).length;
        const incomplete = models.filter((model) => !model.set.complete).length;
        const unpricedCards = models.reduce((sum, model) => sum + model.need.unpricedCards, 0);
        const short = models.flatMap((model) => stockShort(model.need.cards, model.target - model.level));
        basketTotalNow = cost;
        $('#sra-basket-summary').innerHTML = `
            <div class="sra-kpis" style="margin:0 0 8px">
                <div class="sra-kpi"><span class="sra-muted">Estimated total</span><b class="sra-green">${money(cost)}</b><span class="sra-muted">${`${cardCount} ${pl(cardCount, 'card', 'cards')} · ${basket.length} ${pl(basket.length, 'game', 'games')}`}</span>${marginLine(cost) ? `<span class="sra-muted">${marginLine(cost)}</span>` : ''}</div>
                <div class="sra-kpi"><span class="sra-muted">Badge levels</span><b>+${gained} levels</b><span class="sra-muted">+${gained * 100} XP</span></div>
            </div>
            ${basketFreshNote}
            ${items.length && !ownershipErrors ? `${buyAllHtml('basket', items, `Buy everything in cart (${cardCount} ${pl(cardCount, 'card', 'cards')} · ${money(cost)})`)}
                <div class="sra-muted sra-buyhint">${freshHint()}</div>` : ''}
            ${stockWarnHtml(short)}
            ${loading ? `<div class="sra-muted"><span class="sra-spin"></span>Loading ${loading} ${pl(loading, 'game', 'games')}, total will update…</div>` : ''}
            ${unpricedCards ? `<div class="sra-bb-warn">${`${unpricedCards} missing ${pl(unpricedCards, 'card has', 'cards have')} unverified price or Market data and were omitted from the order to avoid a Steam error.`}</div>` : ''}
            ${incomplete ? `<div class="sra-bb-warn">${`${incomplete} ${pl(incomplete, 'game', 'games')} have cards not on the Market, total may be low.`}</div>` : ''}
            ${ownershipErrors ? `<div class="sra-bb-warn">Could not read cards for ${ownershipErrors} ${pl(ownershipErrors, 'game', 'games')}. Refresh before buying to avoid duplicates.</div>` : ''}
            ${unknownLv ? `<div class="sra-muted">Badge level unknown in ${unknownLv} ${pl(unknownLv, 'game', 'games')}, counted as 0.</div>` : ''}`;
    }

    function renderBasket(flashAppId) {
        const box = $('#sra-basket-items');
        $('#sra-basket-count').textContent = basket.length || '';
        $('#sra-basket-total').style.display = basket.length ? '' : 'none';
        $('#sra-basket-tools').style.display = basket.length ? '' : 'none';
        if (!basket.length) {
            box.innerHTML = `<div class="sra-muted sra-empty">Your cart is empty. Add games from My Badges.</div>`;
            return;
        }
        renderBasketItems(flashAppId);
        renderBasketSummary();
    }

    function refreshBasketView() {
        if (basketLoaded) renderBasket();
        else $('#sra-basket-count').textContent = basket.length || '';
    }

    async function loadBasketGames(fresh) {
        for (const item of basket.slice()) {
            const cached = basketSets.get(item.appId);
            if (!fresh && cached && !cached.error) continue;
            try { await ensureGame(item.appId, fresh); }
            catch (error) { console.warn('[Badge Budget] Could not load cart item', item.appId, error); }
            refreshBasketView();
        }
    }

    async function loadBasket(fresh) {
        basketLoaded = true;
        renderBasket();
        await loadBasketGames(fresh);
    }

    function flashBasketTab() {
        const tab = $('.sra-tab[data-tab="basket"]', panel);
        tab.classList.remove('sra-bump');
        void tab.offsetWidth;
        tab.classList.add('sra-bump');
    }

    function addToBasket(appIds) {
        let added = 0;
        for (const appId of appIds) {
            if (inBasket(appId)) continue;
            const mine = myResults.get(appId);
            const level = mine ? mine.level : (badgeLevels.get(appId) || 0);
            if (level >= CONFIG.MAX_LEVEL) continue;
            const cached = basketSets.get(appId);
            basket.push({ appId, name: (mine && mine.set.name) || (cached && cached.name) || '' });
            added++;
        }
        if (!added) return;
        saveBasket();
        basketLoaded = true;
        refreshBasketView();
        flashBasketTab();
        loadBasketGames(false);
    }

    function removeFromBasket(appId) {
        basket = basket.filter((item) => item.appId !== appId);
        saveBasket();
        refreshBasketView();
    }

    async function onBasketClick(event) {
        const button = event.target.closest('[data-basket-remove], [data-cart-refresh]');
        if (!button || button.disabled) return;
        if (button.hasAttribute('data-basket-remove')) return removeFromBasket(button.dataset.basketRemove);
        button.disabled = true;
        button.innerHTML = '<span class="sra-spin"></span>';
        try { await ensureGame(button.dataset.cartRefresh, true); }
        catch (error) { console.warn('[Badge Budget] Could not refresh cart item', button.dataset.cartRefresh, error); }
        refreshBasketView();
    }

    $('#sra-basket-items').addEventListener('click', onBasketClick);
    $('#sra-basket-target').addEventListener('click', (event) => {
        const button = event.target.closest('[data-target]');
        if (!button) return;
        basketTarget = button.dataset.target;
        GM_setValue('basketTarget', basketTarget);
        renderBasket();
    });

    function twoStepClear(button, label, onConfirm) {
        button.addEventListener('click', () => {
            if (button.dataset.sure !== '1') {
                button.dataset.sure = '1';
                button.textContent = 'Sure? Press again';
                setTimeout(() => { button.dataset.sure = ''; button.textContent = label; }, 3000);
                return;
            }
            button.dataset.sure = '';
            button.textContent = label;
            onConfirm();
        });
    }
    $('#sra-basket-refresh').addEventListener('click', () => loadBasket(true));
    twoStepClear($('#sra-basket-clear'), 'Empty cart', () => { basket = []; saveBasket(); refreshBasketView(); });
    $('.sra-tab[data-tab="basket"]', panel).addEventListener('click', () => { if (!basketLoaded) loadBasket(false); });
    $('#sra-basket-count').textContent = basket.length || '';

    panel.addEventListener('animationend', (event) => {
        if (event.target.classList) event.target.classList.remove('sra-flash', 'sra-bump');
    });

    function freshHint() {
        return Date.now() < basketFreshUntil ? 'Prices were just updated.' : 'Prices are refreshed first.';
    }
    document.addEventListener('click', async (e) => {
        const link = e.target.closest && e.target.closest('[data-fresh-buy]');
        if (!link || Date.now() < basketFreshUntil) return;
        e.preventDefault();
        e.stopPropagation();
        if (link.dataset.busy) return;
        link.dataset.busy = '1';
        const before = basketTotalNow;
        const failed = [];
        for (const [index, item] of basket.entries()) {
            link.innerHTML = `<span class="sra-spin"></span>Updating prices (${index + 1}/${basket.length})…`;
            try {
                if (myResults.has(item.appId)) await refreshMineResult(myResults.get(item.appId));
                await ensureGame(item.appId, true);
            } catch (error) {
                console.warn('[Badge Budget] Could not refresh cart item', item.appId, error);
                failed.push(item.appId);
            }
        }
        refreshBasketView();
        renderBasket();
        const after = basketTotalNow;
        const diff = after - before;
        if (failed.length) {
            basketFreshUntil = 0;
            basketFreshNote = `<div class="sra-note sra-danger">Could not refresh ${failed.length} ${pl(failed.length, 'cart item', 'cart items')}. Retry the failed items before buying.</div>`;
        } else {
            basketFreshUntil = Date.now() + FRESH_MS;
            basketFreshNote = Math.abs(diff) < 1
                ? `<div class="sra-note sra-gift">Prices are current (${money(after)}). Press the button again to open the purchase page.</div>`
                : `<div class="sra-note ${diff > 0 ? 'sra-danger' : 'sra-gift'}">Prices changed: ${money(before)} → <b>${money(after)}</b>. Press the button again to continue.</div>`;
        }
        renderBasket();
        setTimeout(() => {
            basketFreshNote = '';
            if (basketLoaded) renderBasket();
        }, FRESH_MS + 500);
    }, true);

    runCalc(false);
})();
})();
