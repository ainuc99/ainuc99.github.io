/* ========================================
   快优购买二维码弹窗
   点击或悬浮“查看详情”按钮时，展示对应版本的小程序码图片，
   用户可扫码前往微信小程序购买。
======================================== */
(function () {
    'use strict';

    var HOVER_OPEN_DELAY = 180;
    var CLOSE_DELAY = 280;
    var VIEWPORT_PADDING = 12;
    var PANEL_GAP = 14;

    document.addEventListener('DOMContentLoaded', function () {
        var popup = document.getElementById('quicku-popup');
        if (!popup) {
            return;
        }

        var panel = popup.querySelector('.quicku-popup__panel');
        var titleEl = popup.querySelector('.quicku-popup__title');
        var imageEl = popup.querySelector('.quicku-popup__image');
        var triggers = Array.prototype.slice.call(document.querySelectorAll('[data-quicku-image]'));
        if (!panel || !titleEl || !imageEl || !triggers.length) {
            return;
        }

        var canHover = !window.matchMedia || window.matchMedia('(hover: hover) and (pointer: fine)').matches;
        var activeTrigger = null;
        var openTimer = null;
        var closeTimer = null;
        var positionFrame = null;
        var preloaded = [];

        function clearOpenTimer() {
            if (openTimer !== null) {
                window.clearTimeout(openTimer);
                openTimer = null;
            }
        }

        function clearCloseTimer() {
            if (closeTimer !== null) {
                window.clearTimeout(closeTimer);
                closeTimer = null;
            }
        }

        function isOpen() {
            return popup.classList.contains('is-open');
        }

        function preload(trigger) {
            var src = trigger.getAttribute('data-quicku-image');
            if (!src || preloaded.indexOf(src) !== -1) {
                return;
            }
            preloaded.push(src);
            var img = new Image();
            img.src = src;
        }

        function positionPanel() {
            if (!activeTrigger) {
                return;
            }

            var rect = activeTrigger.getBoundingClientRect();
            var vw = document.documentElement.clientWidth;
            var vh = document.documentElement.clientHeight;

            // 按钮已滚出可视区域时直接关闭
            if (rect.bottom < 0 || rect.top > vh) {
                close();
                return;
            }

            var pw = panel.offsetWidth;
            var ph = panel.offsetHeight;
            var left = rect.left + rect.width / 2 - pw / 2;
            left = Math.max(VIEWPORT_PADDING, Math.min(left, vw - pw - VIEWPORT_PADDING));

            var spaceAbove = rect.top - VIEWPORT_PADDING;
            var spaceBelow = vh - rect.bottom - VIEWPORT_PADDING;

            var top;
            if (ph + PANEL_GAP <= spaceAbove) {
                // 优先显示在按钮上方
                top = rect.top - ph - PANEL_GAP;
            } else if (ph + PANEL_GAP <= spaceBelow) {
                // 上方空间不足时显示在按钮下方
                top = rect.bottom + PANEL_GAP;
            } else {
                // 上下空间都不足时垂直居中，水平方向仍对齐所点击的按钮
                top = Math.max(VIEWPORT_PADDING, (vh - ph) / 2);
            }

            panel.style.left = Math.round(left) + 'px';
            panel.style.top = Math.round(top) + 'px';
        }

        function schedulePosition() {
            if (positionFrame !== null) {
                return;
            }
            positionFrame = window.requestAnimationFrame(function () {
                positionFrame = null;
                positionPanel();
            });
        }

        function open(trigger) {
            clearOpenTimer();
            clearCloseTimer();

            var title = trigger.getAttribute('data-quicku-title') || '快优';
            var src = trigger.getAttribute('data-quicku-image') || '';

            activeTrigger = trigger;
            titleEl.textContent = title;

            if (src && imageEl.getAttribute('src') !== src) {
                imageEl.setAttribute('src', src);
                imageEl.setAttribute('alt', title + '购买二维码');
            }

            triggers.forEach(function (item) {
                item.setAttribute('aria-expanded', item === trigger ? 'true' : 'false');
            });

            popup.classList.add('is-open');
            popup.setAttribute('aria-hidden', 'false');
            positionPanel();
        }

        function close() {
            clearOpenTimer();
            clearCloseTimer();

            activeTrigger = null;
            popup.classList.remove('is-open');
            popup.setAttribute('aria-hidden', 'true');

            triggers.forEach(function (item) {
                item.setAttribute('aria-expanded', 'false');
            });
        }

        function scheduleOpen(trigger) {
            if (isOpen() && activeTrigger === trigger) {
                return;
            }
            clearOpenTimer();
            clearCloseTimer();
            openTimer = window.setTimeout(function () {
                openTimer = null;
                open(trigger);
            }, HOVER_OPEN_DELAY);
        }

        function scheduleClose() {
            clearOpenTimer();
            clearCloseTimer();
            closeTimer = window.setTimeout(function () {
                closeTimer = null;
                close();
            }, CLOSE_DELAY);
        }

        triggers.forEach(function (trigger) {
            trigger.addEventListener('click', function (event) {
                event.preventDefault();
                preload(trigger);
                open(trigger);
            });

            if (canHover) {
                trigger.addEventListener('mouseenter', function () {
                    preload(trigger);
                    scheduleOpen(trigger);
                });

                trigger.addEventListener('mouseleave', function (event) {
                    // 弹窗遮住按钮时，指针实际上停留在弹窗上，不应关闭
                    if (panel.matches(':hover') || (event.relatedTarget && popup.contains(event.relatedTarget))) {
                        return;
                    }
                    scheduleClose();
                });
            }
        });

        if (canHover) {
            panel.addEventListener('mouseenter', clearCloseTimer);
            panel.addEventListener('mouseleave', scheduleClose);
        }

        popup.querySelectorAll('[data-quicku-close]').forEach(function (el) {
            el.addEventListener('click', close);
        });

        document.addEventListener('click', function (event) {
            if (!isOpen() || panel.contains(event.target)) {
                return;
            }
            if (triggers.some(function (trigger) { return trigger.contains(event.target); })) {
                return;
            }
            close();
        });

        document.addEventListener('keydown', function (event) {
            if ((event.key === 'Escape' || event.key === 'Esc') && isOpen()) {
                close();
            }
        });

        imageEl.addEventListener('load', function () {
            if (isOpen()) {
                positionPanel();
            }
        });

        window.addEventListener('scroll', function () {
            if (isOpen()) {
                schedulePosition();
            }
        }, true);

        window.addEventListener('resize', function () {
            if (isOpen()) {
                schedulePosition();
            }
        });
    });
})();
