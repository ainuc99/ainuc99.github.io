/**
 * API 客户端 — 封装所有后端接口调用
 * 安全策略：自动获取 Visitor Token → Bearer 认证 → 自动续期
 */

const API = (() => {
    // ── Token 管理器 ──
    let _token = null;
    let _tokenExpiresAt = 0;
    let _tokenRefreshTimer = null;
    const TOKEN_REFRESH_MARGIN = 120; // 提前 120 秒刷新

    async function fetchToken() {
        const resp = await fetch('/api/v1/visitor-token', {
            headers: { 'Cache-Control': 'no-cache' }
        });
        if (!resp.ok) {
            const body = await resp.json().catch(() => ({}));
            throw new Error(body.message || `获取令牌失败 (HTTP ${resp.status})`);
        }
        const data = await resp.json();
        _token = data.token;
        _tokenExpiresAt = Date.now() + (data.expires_in || 900) * 1000;

        // 自动续期：在过期前提前刷新
        const refreshIn = Math.max(60000, (data.expires_in || 900) * 1000 - TOKEN_REFRESH_MARGIN * 1000);
        if (_tokenRefreshTimer) clearTimeout(_tokenRefreshTimer);
        _tokenRefreshTimer = setTimeout(() => {
            fetchToken().catch(err => console.warn('Token 自动续期失败:', err));
        }, refreshIn);

        return _token;
    }

    async function ensureToken() {
        if (_token && Date.now() < _tokenExpiresAt - TOKEN_REFRESH_MARGIN * 1000) {
            return _token;
        }
        return fetchToken();
    }

    // ── 图片 URL 生成 ──
    // JSON 中存完整散列文件名：64 位 SHA-256 + 扩展名（png/jpg/jpeg/webp/gif）
    // 磁盘上: /image/{hash[0:2]}/{hash[2:4]}/{hash[4:]}.{ext}（去掉前 4 位，后 60 位为文件名）
    const IMAGE_NAME_RE = /^([0-9a-f]{64})\.(png|jpe?g|webp|gif)$/i;

    function imageUrl(hash) {
        const match = IMAGE_NAME_RE.exec(String(hash || '').trim());
        if (!match) return '';
        const stem = match[1].toLowerCase();
        const ext = match[2].toLowerCase();
        return `/image/${stem.slice(0, 2)}/${stem.slice(2, 4)}/${stem.slice(4)}.${ext}`;
    }

    // ── 通用请求（自动附加 Bearer Token） ──
    async function request(url, retryCount = 0) {
        const token = await ensureToken();
        const resp = await fetch(url, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Cache-Control': 'no-cache'
            }
        });

        if (resp.status === 429) {
            // 被限流，等待后重试
            const retryAfter = parseInt(resp.headers.get('Retry-After') || '5', 10);
            await new Promise(r => setTimeout(r, Math.min(retryAfter * 1000, 5000)));
            return request(url, retryCount);
        }

        if (resp.status === 401 && retryCount < 2) {
            // Token 失效，强制刷新后重试
            _token = null;
            _tokenExpiresAt = 0;
            return request(url, retryCount + 1);
        }

        if (!resp.ok) {
            const body = await resp.json().catch(() => ({}));
            const msg = (body && body.message) || `HTTP ${resp.status}`;
            throw new Error(msg);
        }

        return resp.json();
    }

    // ── 初始化 Token（页面加载时预获取） ──
    function init() {
        // 延迟一点获取，不要阻塞首屏渲染
        setTimeout(() => {
            fetchToken().catch(err => {
                console.warn('初始获取 Visitor Token 失败:', err);
                // 5 秒后重试
                setTimeout(() => fetchToken().catch(() => {}), 5000);
            });
        }, 100);
    }

    // ── 获取分页条目列表 ──
    async function getEntries({ page = 1, pageSize = 20, tag = '' } = {}) {
        const params = new URLSearchParams();
        params.set('page', page);
        params.set('page_size', pageSize);
        if (tag) params.set('tag', tag);
        return request(`/api/v1/public/entries?${params}`);
    }

    // ── 根据 ID 获取单条条目 ──
    async function getEntryById(id) {
        return request(`/api/v1/public/entry?id=${encodeURIComponent(id)}`);
    }

    // ── 获取全部标签列表 ──
    async function getTags() {
        const data = await request('/api/v1/public/tags');
        return data.tags || [];
    }

    // ── 公开接口 ──
    return {
        init,
        imageUrl,
        getEntries,
        getEntryById,
        getTags,
    };
})();
