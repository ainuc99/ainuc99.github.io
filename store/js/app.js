/**
 * 应用主逻辑 — 列表渲染、详情渲染、路由、交互
 * 布局：左侧搜索+标签，右侧镜像卡片（与官网风格一致）
 */
(() => {
    'use strict';

    // ── 状态 ──
    const state = {
        currentPage: 1,
        pageSize: 20,
        currentTag: '',
        searchQuery: '',
        totalPages: 1,
        allTags: [],
    };

    // ── DOM 引用 ──
    const $ = (s, ctx = document) => ctx.querySelector(s);
    const $$ = (s, ctx = document) => [...ctx.querySelectorAll(s)];

    const elApp = $('#app');
    const elContent = $('#app');

    // ── Toast ──
    function showToast(msg) {
        const container = $('.toast-container') || (() => {
            const div = document.createElement('div');
            div.className = 'toast-container';
            document.body.appendChild(div);
            return div;
        })();
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.textContent = msg;
        container.appendChild(toast);
        setTimeout(() => toast.remove(), 2000);
    }

    // ── 复制到剪贴板 ──
    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
            showToast('已复制到剪贴板');
        } catch {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
            showToast('已复制到剪贴板');
        }
    }

    // ── 图片 URL ──
    function imgUrl(hash) {
        return API.imageUrl(hash);
    }

    // ── 等级 -> 文案 / 样式类（0=免费, 10=VIP, 20=SVIP）──
    function levelLabel(level) {
        const n = Number(level);
        if (n >= 20) return 'SVIP';
        if (n >= 10) return 'VIP';
        return '免费';
    }
    function levelClass(level) {
        const n = Number(level);
        if (n >= 20) return 'lv-svip';
        if (n >= 10) return 'lv-vip';
        return 'lv-free';
    }

    // ── 来源 -> 中文（official=官方, community=社区）──
    function sourceLabel(sources) {
        const first = String(sources || '').split(/[,，;；]/)[0].trim();
        const map = { official: '官方', community: '社区' };
        return map[first] || first || '云固件镜像';
    }
    // 来源图标样式类：官方 / 社区
    function sourceIcon(sources) {
        const first = String(sources || '').split(/[,，;；]/)[0].trim();
        return first === 'official' ? 'src-official' : 'src-community';
    }

    // ── 渲染：列表页 ──
    async function renderList() {
        elContent.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>加载中...</p></div>';

        try {
            const result = await API.getEntries({
                page: state.currentPage,
                pageSize: state.pageSize,
                tag: state.currentTag,
            });

            const entries = result.data || [];
            state.totalPages = result.total_pages || 1;

            if (entries.length === 0) {
                elContent.innerHTML = `
                    <div class="empty-state">
                        <div class="emoji">📭</div>
                        <p>暂无内容</p>
                    </div>
                `;
                return;
            }

            const listHtml = entries.map(entry => renderCard(entry)).join('');
            const pagiHtml = renderPagination();

            elContent.innerHTML = `${listHtml}${pagiHtml}`;

            bindCardClicks();
            bindPagination();
            ensureFooterVisible();
        } catch (err) {
            elContent.innerHTML = `
                <div class="empty-state">
                    <div class="emoji">⚠️</div>
                    <p>加载失败：${err.message}</p>
                    <p><a href="javascript:location.reload()">点击重试</a></p>
                </div>
            `;
        }
    }

    // ── 渲染：单张卡片（blog-card 风格） ──
    function renderCard(entry) {
        const bannerSrc = imgUrl(entry.banner) || '';
        const summary = escapeHtml(entry.brief || entry.desc || '');

        // 来源图标：官方=认证盾牌 / 社区=多人（项目 sprite 的 symbol）
        const sourceSymbol = sourceIcon(entry.sources) === 'src-official' ? 'shield-2-check' : 'user-multiple-4';

        // 推荐星星（放来源图标后）；recommendation>0 时显示
        const recStars = entry.recommendation > 0
            ? `<span class="rec-stars" title="推荐度 ${entry.recommendation}"><svg class="rec-star"><use xlink:href="#star-fat"></use></svg><span class="rec-count">${entry.recommendation}</span></span>`
            : '';

        // 用 title 保留文字提示，图标本身代替文字
        const sourceHtml = `<span class="source-badges" title="${escapeHtml(sourceLabel(entry.sources))}"><svg class="source-icon"><use xlink:href="#${sourceSymbol}"></use></svg>${recStars}</span>`;

        return `
            <article class="blog-card" data-id="${escapeHtml(entry.id)}">
                <div class="blog-image">
                    ${bannerSrc
                        ? `<img class="image" src="${bannerSrc}" alt="${escapeHtml(entry.name)}" loading="lazy">`
                        : '<div class="image-placeholder">🖥️</div>'}
                    <div class="blog-category"><span class="category-tag ${levelClass(entry.level)}">${levelLabel(entry.level)}</span></div>
                </div>
                <div class="blog-content">
                    <h3 class="blog-title">${escapeHtml(entry.name)}</h3>
                    <p class="blog-excerpt">${summary}</p>
                    <div class="blog-footer">
                        ${sourceHtml}
                        <span class="read-more">查看详情 <svg><use xlink:href="#arrow-right"></use></svg></span>
                    </div>
                </div>
            </article>
        `;
    }

    // ── 绑定卡片点击 ──
    function bindCardClicks() {
        $$('.blog-card').forEach(card => {
            card.addEventListener('click', () => navigateToDetail(card.dataset.id));
        });
    }

    // ── 渲染：分页 ──
    function renderPagination() {
        const { currentPage, totalPages } = state;
        if (totalPages <= 1) return '';

        const pages = [];
        const range = 2;
        const start = Math.max(1, currentPage - range);
        const end = Math.min(totalPages, currentPage + range);

        if (start > 1) {
            pages.push(`<button class="page-btn" data-page="1">1</button>`);
            if (start > 2) pages.push(`<span class="page-info">...</span>`);
        }
        for (let i = start; i <= end; i++) {
            const active = i === currentPage ? ' active' : '';
            pages.push(`<button class="page-btn${active}" data-page="${i}">${i}</button>`);
        }
        if (end < totalPages) {
            if (end < totalPages - 1) pages.push(`<span class="page-info">...</span>`);
            pages.push(`<button class="page-btn" data-page="${totalPages}">${totalPages}</button>`);
        }

        return `<div class="pagination">${pages.join('')}</div>`;
    }

    function bindPagination() {
        $$('.page-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const page = parseInt(btn.dataset.page, 10);
                if (!isNaN(page) && page !== state.currentPage) {
                    state.currentPage = page;
                    renderList();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            });
        });
    }

    // AOS 只在初始化/窗口滚动时计算元素触发点，翻页后内容高度变化、
    // 最后一页卡片少导致页面变矮时，footer 会停在 opacity:0（aos-init）。
    // 这里在列表渲染后把 footer 的 AOS 元素强制置为已入场，保证始终可见。
    function ensureFooterVisible() {
        $$('footer [data-aos]').forEach(el => el.classList.add('aos-animate'));
    }

    // 网盘厂商 → version.html 使用的 png 图标文件与中文名
    const PAN_ASSETS = {
        baidu:   { img: 'baidupan.png', name: '百度网盘' },
        quark:   { img: 'quark.png',    name: '夸克网盘' },
        '123pan': { img: '123pan.png',  name: '123云盘' },
        xunlei:  { img: 'xunlei.png',   name: '迅雷网盘' },
    };

    // ── 渲染：详情页 ──
    async function renderDetail(id) {
        elContent.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>加载中...</p></div>';

        try {
            const entry = await API.getEntryById(id);

            const iconSrc = imgUrl(entry.icon) || '';

            // 截图：第一张作为大图，其余作为卡片
            const snapSrcs = (entry.snapshots || []).map(imgUrl).filter(Boolean);
            const mainSrc = snapSrcs[0] || '';

            // 当前镜像标签：全部高亮、不可选择
            const tagsHtml = (entry.tags || []).map(t =>
                `<span class="detail-tag">${escapeHtml(t)}</span>`
            ).join('');

            // 网盘下载按钮：图标用官网 png（非 svg）
            const sharesHtml = (entry.shares || []).map(sh => {
                const pan = PAN_ASSETS[sh.vendor];
                const imgSrc = pan ? `assets/images/icons/${pan.img}` : '';
                const label = pan ? pan.name : (escapeHtml(sh.vendor) || '网盘');
                const codeTip = sh.code ? `（提取码：${escapeHtml(sh.code)}）` : '';
                return `<a class="btn btn-secondary pan-download" href="${escapeHtml(sh.link)}" target="_blank" rel="noopener" title="${label}${codeTip}">${imgSrc ? `<img src="${imgSrc}" alt="${label}" width="24" height="24">` : ''}<span>${label}</span></a>`;
            }).join('');

            // 截图卡片
            const thumbsHtml = snapSrcs.map((src, i) =>
                `<div class="gallery-thumb${i === 0 ? ' active' : ''}" data-src="${src}"><img src="${src}" alt="截图 ${i + 1}" loading="lazy"></div>`
            ).join('');

            // 参考链接（一行一个）
            const refsHtml = (entry.reference || []).map(r =>
                `<a class="reference-link" href="${escapeHtml(r)}" target="_blank" rel="noopener">${escapeHtml(r)}</a>`
            ).join('');
            const purchaseHtml = entry.purchase
                ? `<a class="reference-link" href="${escapeHtml(entry.purchase)}" target="_blank" rel="noopener">🛒 ${escapeHtml(entry.purchase)}</a>`
                : '';

            elContent.innerHTML = `
                <div class="detail-page">
                    <button class="btn btn-secondary btn-back" id="btnBack">← 返回列表</button>

                    <div class="detail-hero">
                        <div class="detail-icon">
                            ${iconSrc ? `<img src="${iconSrc}" alt="${escapeHtml(entry.name)}">` : '<span class="icon-placeholder">🖥️</span>'}
                        </div>
                        <div class="detail-hero-info">
                            <h1 class="detail-title">${escapeHtml(entry.name)}</h1>
                            <p class="detail-brief">${escapeHtml(entry.brief || entry.desc || '')}</p>
                        </div>
                    </div>

                    ${tagsHtml ? `<div class="detail-tags">${tagsHtml}</div>` : ''}

                    ${sharesHtml ? `<div class="detail-downloads">${sharesHtml}</div>` : ''}

                    ${mainSrc ? `
                    <div class="detail-screenshots">
                        <div class="gallery-main"><img id="galleryMainImg" src="${mainSrc}" alt="${escapeHtml(entry.name)} 截图"></div>
                        <div class="gallery-caption">镜像截图</div>
                        <div class="gallery-thumbs">${thumbsHtml}</div>
                    </div>
                    ` : ''}

                    <div class="detail-section detail-info">
                        <h3>镜像信息</h3>
                        ${(refsHtml || purchaseHtml) ? `<div class="reference-list">${refsHtml}${purchaseHtml}</div>` : ''}
                        ${entry.desc ? `<div class="detail-desc">${escapeHtml(entry.desc)}</div>` : ''}
                    </div>
                </div>
            `;

            $('#btnBack')?.addEventListener('click', navigateToList);

            $$('.gallery-thumb').forEach(thumb => {
                thumb.addEventListener('click', () => {
                    const main = $('#galleryMainImg');
                    if (main) main.src = thumb.dataset.src;
                    $$('.gallery-thumb').forEach(t => t.classList.remove('active'));
                    thumb.classList.add('active');
                });
            });

        } catch (err) {
            elContent.innerHTML = `
                <div class="empty-state">
                    <div class="emoji">⚠️</div>
                    <p>加载详情失败：${err.message}</p>
                    <button class="btn-back" onclick="history.back()">← 返回</button>
                </div>
            `;
        }
    }

    // ── 渲染：左侧标签筛选 ──
    async function renderTags() {
        try {
            state.allTags = await API.getTags();
        } catch {
            state.allTags = [];
        }

        const tagList = $('#tagList');
        if (!tagList) return;

        let html = `<div class="category-item${state.currentTag === '' ? ' active' : ''}" data-tag=""><span class="cat-name">全部镜像</span></div>`;
        state.allTags.forEach(tag => {
            const active = tag === state.currentTag ? ' active' : '';
            html += `<div class="category-item${active}" data-tag="${escapeHtml(tag)}"><span class="cat-name">${escapeHtml(tag)}</span></div>`;
        });
        tagList.innerHTML = html;

        $$('.category-item', tagList).forEach(item => {
            item.addEventListener('click', () => {
                const tag = item.dataset.tag || '';
                state.currentTag = tag;
                state.currentPage = 1;
                state.searchQuery = '';
                const searchInput = $('#searchInput');
                if (searchInput) searchInput.value = '';

                $$('.category-item', tagList).forEach(b => b.classList.toggle('active', b === item));
                renderList();
            });
        });
    }

    // ── 基础路径（适配 /store/ 和 / 两种部署） ──
    function basePath() {
        const path = location.pathname;
        if (path.startsWith('/store')) return '/store/';
        return '/';
    }

    // ── 导航 ──
    function navigateToList() {
        history.pushState({ view: 'list' }, '', basePath());
        document.title = '镜像商店 | 云固件';
        renderList();
    }

    function navigateToDetail(id) {
        history.pushState({ view: 'detail', id }, '', `${basePath()}?id=${encodeURIComponent(id)}`);
        renderDetail(id);
    }

    // ── History API 路由 ──
    function handlePopState() {
        const params = new URLSearchParams(location.search);
        const id = params.get('id');
        if (id) {
            renderDetail(id);
        } else {
            renderList();
            document.title = '镜像商店 | 云固件';
        }
    }

    // ── HTML 转义 ──
    function escapeHtml(str) {
        if (typeof str !== 'string') return str ?? '';
        const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
        return str.replace(/[&<>"']/g, c => map[c]);
    }

    // ── 搜索防抖 ──
    function debounce(fn, ms = 300) {
        let timer;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), ms);
        };
    }

    // ── 搜索处理 ──
    function handleSearch(query) {
        state.searchQuery = query.trim().toLowerCase();
        state.currentPage = 1;
        renderListWithSearch();
    }

    // 搜索版本 - 获取全部数据后客户端过滤
    async function renderListWithSearch() {
        if (!state.searchQuery) {
            renderList();
            return;
        }

        elContent.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>搜索中...</p></div>';

        try {
            const result = await API.getEntries({
                page: 1,
                pageSize: 100,
                tag: state.currentTag,
            });

            let entries = result.data || [];
            const q = state.searchQuery;

            entries = entries.filter(e =>
                (e.name && e.name.toLowerCase().includes(q)) ||
                (e.brief && e.brief.toLowerCase().includes(q)) ||
                (e.desc && e.desc.toLowerCase().includes(q)) ||
                (e.tags && e.tags.some(t => t.toLowerCase().includes(q)))
            );

            if (entries.length === 0) {
                elContent.innerHTML = `
                    <div class="empty-state">
                        <div class="emoji">🔍</div>
                        <p>未找到匹配 "${escapeHtml(state.searchQuery)}" 的内容</p>
                    </div>
                `;
                return;
            }

            elContent.innerHTML = entries.map(entry => renderCard(entry)).join('');
            bindCardClicks();
            ensureFooterVisible();
        } catch (err) {
            elContent.innerHTML = `
                <div class="empty-state">
                    <div class="emoji">⚠️</div>
                    <p>搜索失败：${err.message}</p>
                </div>
            `;
        }
    }

    // ── 初始化 ──
    async function init() {
        await renderTags();

        const searchInput = $('#searchInput');
        if (searchInput) {
            searchInput.addEventListener('input', debounce((e) => {
                handleSearch(e.target.value);
            }));
        }

        // 搜索按钮点击
        $('.search-box button')?.addEventListener('click', () => {
            if (searchInput) handleSearch(searchInput.value);
        });

        window.addEventListener('popstate', handlePopState);

        const params = new URLSearchParams(location.search);
        const id = params.get('id');
        if (id) {
            renderDetail(id);
        } else {
            renderList();
        }
    }

    // ── 启动 ──
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            API.init();
            init();
        });
    } else {
        API.init();
        init();
    }
})();
