(function () {
    'use strict';

    // 1. Unified Combat Log toggle (#btn-combat-feed-tab) & dedicated Player HUD Chat button (#btn-hud-chat):
    //    - Merges duplicate "전투 로그" & "펼치기/접기" into one clean "전투 로그 ▾/▴" toggle
    //    - Places a separate compact "채팅" button inside .player-hud-shell beside the Bag button
    function installCombatFeedAndChatSplit() {
        const logBtn = document.getElementById('btn-combat-feed-tab');
        const feed = document.querySelector('#tab-battle .combat-feed');
        const hudShell = document.querySelector('#tab-battle .player-hud-shell');
        const gearBtn = document.getElementById('btn-combat-gear');
        if (!logBtn || logBtn.dataset.polishFeedSplitBound) return;
        logBtn.dataset.polishFeedSplitBound = '1';

        let wasLogCollapsedBeforeChat = false;

        const isPortraitSplit = () => document.body.classList.contains('mobile-battle-split');
        const isChatAvailable = () => {
            try {
                return typeof window.isTabSurfaceAvailable === 'function' && window.isTabSurfaceAvailable('tab-social') !== false;
            } catch {
                return false;
            }
        };
        const isChatOpen = () => !!(feed && feed.classList.contains('is-chat') && !document.body.classList.contains('combat-log-collapsed'));
        const isLogOpen = () => !document.body.classList.contains('combat-log-collapsed') && !(feed && feed.classList.contains('is-chat'));

        // Create dedicated compact Chat button inside .player-hud-shell right next to #btn-combat-gear
        let chatBtn = document.getElementById('btn-hud-chat');
        if (!chatBtn && hudShell) {
            chatBtn = document.createElement('button');
            chatBtn.id = 'btn-hud-chat';
            chatBtn.type = 'button';
            chatBtn.setAttribute('aria-label', '채팅');
            chatBtn.setAttribute('aria-controls', 'tab-social');
            chatBtn.setAttribute('aria-pressed', 'false');
            chatBtn.innerHTML =
                '<svg class="hud-chat-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
                    '<path d="M4.5 6.25C4.5 5.01 5.51 4 6.75 4h10.5c1.24 0 2.25 1.01 2.25 2.25v7.5c0 1.24-1.01 2.25-2.25 2.25H11.1l-3.85 3.2c-.43.36-1.08.05-1.08-.51V16h-.42C5.06 16 4.5 15.44 4.5 14.75v-8.5Z" fill="rgba(26, 20, 14, 0.72)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
                    '<circle cx="9" cy="10" r="1.15" fill="currentColor"/>' +
                    '<circle cx="12" cy="10" r="1.15" fill="currentColor"/>' +
                    '<circle cx="15" cy="10" r="1.15" fill="currentColor"/>' +
                '</svg>' +
                '<span class="hud-chat-label">채팅</span>' +
                '<span id="noti-hud-chat" class="noti-dot" aria-hidden="true"></span>';
            if (gearBtn && gearBtn.parentElement === hudShell) {
                hudShell.insertBefore(chatBtn, gearBtn);
            } else {
                hudShell.appendChild(chatBtn);
            }
        }

        let obs = null;
        let syncingControls = false;
        const setChangedAttribute = (el, name, value) => {
            if (el.getAttribute(name) !== value) el.setAttribute(name, value);
        };
        const syncControls = () => {
            if (syncingControls) return;
            syncingControls = true;
            try {
                const portrait = isPortraitSplit();
                const logOpen = isLogOpen();
                const chatOpen = isChatOpen();
                const chatAvailable = isChatAvailable();
                const legacyChatBtn = document.getElementById('btn-combat-chat-tab');
                const chatSettingsBtn = document.getElementById('btn-combat-chat-settings');
                const nextHidden = !chatAvailable;
                const nextDisplay = chatAvailable ? '' : 'none';
                for (const el of [legacyChatBtn, chatSettingsBtn, chatBtn]) {
                    if (!el) continue;
                    if (el.hidden !== nextHidden) el.hidden = nextHidden;
                    if (el.style.display !== nextDisplay) el.style.display = nextDisplay;
                }

                logBtn.classList.toggle('is-log-toggle', portrait);
                logBtn.classList.toggle('is-log-open', portrait && logOpen);
                if (portrait) {
                    setChangedAttribute(logBtn, 'aria-expanded', String(logOpen));
                    setChangedAttribute(logBtn, 'aria-label', logOpen ? '전투 로그 접기' : '전투 로그 펼치기');
                    logBtn.classList.toggle('active', logOpen);
                    const logCap = logBtn.querySelector('.combat-feed-log-caption');
                    const chatCap = logBtn.querySelector('.combat-feed-chat-caption');
                    if (logCap && logCap.hidden) logCap.hidden = false;
                    if (chatCap && chatCap.hidden !== true) chatCap.hidden = true;
                }

                if (chatBtn) {
                    chatBtn.classList.toggle('is-chat-open', chatOpen);
                    chatBtn.classList.toggle('is-chat-locked', !chatAvailable);
                    setChangedAttribute(chatBtn, 'aria-pressed', String(chatOpen));
                    const tip = !chatAvailable
                        ? '채팅 (초반 진행 완료 후 해금)'
                        : (chatOpen ? '채팅 닫기' : '채팅 열기');
                    if (chatBtn.title !== tip) chatBtn.title = tip;
                    setChangedAttribute(chatBtn, 'data-tip', tip);

                    const srcDot = document.getElementById('noti-social-dock');
                    const dstDot = document.getElementById('noti-hud-chat');
                    if (srcDot && dstDot) {
                        const showDot = srcDot.style.display === 'block' || srcDot.classList.contains('show') || srcDot.classList.contains('active');
                        const dotDisplay = showDot ? 'block' : 'none';
                        if (dstDot.style.display !== dotDisplay) dstDot.style.display = dotDisplay;
                    }
                }
            } finally {
                obs?.takeRecords?.();
                syncingControls = false;
            }
        };

        // Unified "전투 로그 ▾/▴" click handler
        logBtn.addEventListener('click', (event) => {
            if (!isPortraitSplit()) return;
            event.preventDefault();
            event.stopImmediatePropagation();

            const chatCurrentlyMounted = !!(feed && feed.classList.contains('is-chat'));
            const collapsed = document.body.classList.contains('combat-log-collapsed');

            if (chatCurrentlyMounted) {
                wasLogCollapsedBeforeChat = false;
                if (typeof window.closeCommunityDock === 'function') {
                    window.closeCommunityDock();
                }
                if (collapsed && typeof window.toggleCombatLogCollapse === 'function') {
                    window.toggleCombatLogCollapse();
                }
            } else if (typeof window.toggleCombatLogCollapse === 'function') {
                window.toggleCombatLogCollapse();
            }
            requestAnimationFrame(syncControls);
        }, true);

        // Dedicated "채팅" button click handler
        if (chatBtn && !chatBtn.dataset.polishChatBound) {
            chatBtn.dataset.polishChatBound = '1';
            chatBtn.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();

                if (!isChatAvailable()) {
                    if (typeof window.showGameToast === 'function') {
                        window.showGameToast('초반 진행 완료 후 채팅을 이용할 수 있습니다.', { tone: 'info' });
                    }
                    syncControls();
                    return;
                }

                if (isChatOpen()) {
                    if (typeof window.closeCommunityDock === 'function') {
                        window.closeCommunityDock();
                    }
                    if (wasLogCollapsedBeforeChat && !document.body.classList.contains('combat-log-collapsed') && typeof window.toggleCombatLogCollapse === 'function') {
                        window.toggleCombatLogCollapse();
                    }
                    wasLogCollapsedBeforeChat = false;
                } else {
                    wasLogCollapsedBeforeChat = document.body.classList.contains('combat-log-collapsed');
                    if (typeof window.openCommunityDock === 'function') {
                        window.openCommunityDock();
                    }
                    if (document.body.classList.contains('combat-log-collapsed') && typeof window.toggleCombatLogCollapse === 'function') {
                        window.toggleCombatLogCollapse();
                    }
                }
                requestAnimationFrame(syncControls);
            });
        }

        obs = new MutationObserver(syncControls);
        obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
        if (feed) obs.observe(feed, { attributes: true, attributeFilter: ['class'] });
        const socialDot = document.getElementById('noti-social-dock');
        if (socialDot) obs.observe(socialDot, { attributes: true, attributeFilter: ['style', 'class'] });
        for (const id of ['btn-combat-chat-tab', 'btn-tab-social']) {
            const control = document.getElementById(id);
            if (control) obs.observe(control, { attributes: true, attributeFilter: ['data-content-locked', 'hidden', 'aria-disabled', 'disabled', 'class', 'style'] });
        }
        syncControls();
        setTimeout(syncControls, 600);
    }

    // 2. Equipment / Bag quick return bar & unified bottom-nav highlight:
    //    Adds a matching top return bar inside #tab-items so opening via the bag icon lets you
    //    return directly to battle with 1 click, and prevents "더보기" from falsely lighting up.
    function installBagReturnBar() {
        const tabItems = document.getElementById('tab-items');
        if (!tabItems || document.getElementById('eq-portrait-return-bar')) return;

        const bar = document.createElement('div');
        bar.id = 'eq-portrait-return-bar';
        bar.innerHTML =
            '<span class="eq-return-title">' +
                '<img class="eq-return-icon" src="assets/ui/pixel/nav-clean/equipment-normal.png" alt="" aria-hidden="true">' +
                '<span>장비 · 가방</span>' +
            '</span>' +
            '<button type="button" class="eq-return-btn" aria-label="전투 화면으로 돌아가기">← 전투로</button>';

        bar.querySelector('.eq-return-btn').addEventListener('click', () => {
            if (typeof window.switchTab === 'function') window.switchTab('tab-battle');
        });

        const ensureReturnBarPinned = () => {
            const shell = tabItems.querySelector(':scope > .merged-tab-shell');
            if (shell) {
                if (bar.parentElement !== tabItems || bar.nextElementSibling !== shell) {
                    tabItems.insertBefore(bar, shell);
                }
            } else if (bar.parentElement !== tabItems) {
                tabItems.prepend(bar);
            }
        };
        ensureReturnBarPinned();

        // Keep "더보기" (#btn-mobile-nav-more) from showing active glow when #tab-items is opened via bag icon
        const moreBtn = document.getElementById('btn-mobile-nav-more');
        const syncMoreHighlight = () => {
            ensureReturnBarPinned();
            if (!moreBtn || !tabItems) return;
            if (moreBtn.classList.contains('active') && tabItems.classList.contains('active') && !document.body.classList.contains('mobile-tab-drawer-open')) {
                moreBtn.classList.remove('active');
            }
        };
        const obs = new MutationObserver(syncMoreHighlight);
        obs.observe(tabItems, { attributes: true, attributeFilter: ['class'], childList: true });
        if (moreBtn) obs.observe(moreBtn, { attributes: true, attributeFilter: ['class'] });
    }

    // 3. Collapsible tutorial coach card (#tutorial-action-card) & easier dismiss on #tutorial-overlay:
    function installTutorialPolish() {
        const enhanceCoachCard = (card) => {
            if (!card || card.querySelector('.tutorial-collapse-toggle')) return;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tutorial-collapse-toggle';
            btn.title = '안내 접기/펼치기';
            btn.setAttribute('aria-label', '안내 접기/펼치기');
            btn.textContent = '−';
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const mini = card.classList.toggle('is-mini');
                btn.textContent = mini ? '+' : '−';
            });
            card.appendChild(btn);
        };

        enhanceCoachCard(document.getElementById('tutorial-action-card'));

        const docObs = new MutationObserver(() => {
            const card = document.getElementById('tutorial-action-card');
            if (card) enhanceCoachCard(card);
        });
        docObs.observe(document.body, { childList: true, subtree: false });

        // Clicking dim backdrop around #tutorial-overlay card dismisses notice smoothly
        const tutOverlay = document.getElementById('tutorial-overlay');
        if (tutOverlay && !tutOverlay.dataset.polishBackdropBound) {
            tutOverlay.dataset.polishBackdropBound = '1';
            tutOverlay.addEventListener('click', (e) => {
                if (e.target === tutOverlay && typeof window.dismissTutorial === 'function') {
                    window.dismissTutorial(false);
                }
            });
        }
    }

    /* -----------------------------------------------------------------------
     * 4. Reset outer scroll offset whenever switching into any portrait
     *    inner-scroll tab so locked outer viewport never starts shifted down.
     * ----------------------------------------------------------------------- */
    function installTabScrollGuard() {
        const watchedIds = [
            'tab-items', 'tab-skills', 'tab-settings', 'tab-season',
            'tab-char', 'tab-trade', 'tab-journal', 'tab-map', 'tab-stump'
        ];
        const resetOuterScroll = () => {
            if (document.body) document.body.scrollTop = 0;
            if (document.documentElement) document.documentElement.scrollTop = 0;
        };
        const obs = new MutationObserver((mutations) => {
            for (const m of mutations) {
                if (m.target && m.target.classList && m.target.classList.contains('active')) {
                    resetOuterScroll();
                    break;
                }
            }
        });
        for (const id of watchedIds) {
            const el = document.getElementById(id);
            if (el) obs.observe(el, { attributes: true, attributeFilter: ['class'] });
        }
        resetOuterScroll();
    }

    /* -----------------------------------------------------------------------
     * 5. Spotlight dimming mask for tutorial target buttons:
     *    Darkens the rest of the screen while keeping the button(s) the user
     *    needs to click bright and framed in a golden spotlight ring.
     *    Uses a pointer-events:none SVG mask so clicking is never blocked.
     * ----------------------------------------------------------------------- */
    function installTutorialSpotlight() {
        if (document.getElementById('polish-tutorial-spotlight')) return;

        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        svg.id = 'polish-tutorial-spotlight';
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('hidden', '');
        svg.style.display = 'none';
        svg.innerHTML =
            '<defs>' +
                '<mask id="polish-spotlight-mask">' +
                    '<rect x="0" y="0" width="100%" height="100%" fill="white"/>' +
                    '<g id="polish-spotlight-holes"></g>' +
                '</mask>' +
            '</defs>' +
            '<rect class="spotlight-dim" x="0" y="0" width="100%" height="100%" mask="url(#polish-spotlight-mask)"/>' +
            '<g id="polish-spotlight-rings"></g>';
        document.body.appendChild(svg);

        const holesG = svg.querySelector('#polish-spotlight-holes');
        const ringsG = svg.querySelector('#polish-spotlight-rings');
        const NON_TUTORIAL_CALLOUT_SEL = '#sel-combat-target-priority, #btn-act-exploration-map, #btn-combat-log-toggle, #mobile-combat-map-dock header > button';

        let rafId = 0;
        let activeTimer = 0;
        let lastSig = '';

        const isVisibleBox = (el, vw, vh) => {
            if (!el || !el.isConnected || el.hidden) return null;
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return null;
            const r = el.getBoundingClientRect();
            if (!(r.width > 4 && r.height > 4)) return null;
            if (r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) return null;
            return r;
        };

        const hideSpotlight = () => {
            if (svg.classList.contains('is-active')) svg.classList.remove('is-active');
            if (svg.getAttribute('hidden') !== '') svg.setAttribute('hidden', '');
            svg.style.display = 'none';
            if (lastSig !== '' || holesG.firstChild || ringsG.firstChild) {
                lastSig = '';
                holesG.innerHTML = '';
                ringsG.innerHTML = '';
            }
            if (svg.parentElement !== document.body) document.body.appendChild(svg);
            if (activeTimer) {
                clearInterval(activeTimer);
                activeTimer = 0;
            }
        };

        const syncSpotlight = () => {
            rafId = 0;
            if (document.body.classList.contains('startup-active')) return hideSpotlight();
            const vw = window.innerWidth || 0;
            const vh = window.innerHeight || 0;
            if (!vw || !vh) return hideSpotlight();

            // Strictly require an ACTUAL visible tutorial guide to be open right now.
            // Never dim the screen for non-tutorial callouts (elite gate hints, tactics dropdown,
            // lingering post-dismiss holdMs callouts, or hidden/minimized cards).
            const rawTargets = [];
            const keepBright = [];
            const pushUnique = (el) => {
                if (el && !rawTargets.includes(el)) rawTargets.push(el);
            };



            // 1. Opening lesson banner actively asking the player to press the Auto button
            const lesson = document.querySelector('.opening-lesson:not([hidden])');
            const lessonR = isVisibleBox(lesson, vw, vh);
            const battleActive = !!document.getElementById('tab-battle')?.classList.contains('active');
            if (lessonR && battleActive && lesson.dataset.step === 'auto') {
                const autoBtn = document.querySelector('#btn-act-exploration-auto.is-opening-glow');
                if (autoBtn) {
                    pushUnique(autoBtn);
                    keepBright.push(lessonR);
                }
            }

            // 2. Step-by-step tutorial coach card (#tutorial-action-card), visible & not minimized/covered
            const coach = document.getElementById('tutorial-action-card');
            const coachR = (coach && !coach.classList.contains('is-mini') && !coach.classList.contains('is-covered'))
                ? isVisibleBox(coach, vw, vh)
                : null;
            if (coachR) {
                const coachTargets = [...document.querySelectorAll('.tutorial-action-target:not(#tree-canvas)')];
                if (coachTargets.length) {
                    coachTargets.forEach(pushUnique);
                    keepBright.push(coachR);
                }
            }

            // 3. Active non-story tutorial notice overlay (#tutorial-overlay.active) pointing at a menu button
            const tutOverlay = document.getElementById('tutorial-overlay');
            const tutActive = !!(tutOverlay && tutOverlay.classList.contains('active') && !tutOverlay.classList.contains('is-story-scene'));
            if (tutActive) {
                const tutCard = tutOverlay.querySelector('.tutorial-card');
                const tutR = isVisibleBox(tutCard, vw, vh);
                if (tutR) {
                    const callouts = [...document.querySelectorAll('.tutorial-callout')]
                        .filter(el => !el.matches(NON_TUTORIAL_CALLOUT_SEL));
                    if (callouts.length) {
                        callouts.forEach(pushUnique);
                        keepBright.push(tutR);
                    }
                }
            }

            if (!rawTargets.length) return hideSpotlight();

            const openDialog = document.querySelector('dialog:modal');
            const blockingModal = [...document.querySelectorAll('#loop-hero-select-overlay.active, .game-choice-overlay, .selection-overlay.active, #reward-overlay.active, #death-overlay.active, .background-combat-progress-overlay, .background-combat-result-overlay, #basic-skill-offer-overlay')]
                .find(m => isVisibleBox(m, vw, vh));
            const targets = [];
            for (const el of rawTargets) {
                // Skip targets outside an active modal dialog or blocking choice overlay
                if (openDialog && openDialog.id !== 'tutorial-overlay' && !openDialog.contains(el)) continue;
                if (blockingModal && !blockingModal.contains(el)) continue;
                const r = isVisibleBox(el, vw, vh);
                if (r) targets.push({ el, r });
            }

            if (!targets.length) return hideSpotlight();

            // Mount inside open modal dialog if spotlighting a control inside it, else body
            const mount = (openDialog && targets.every(t => openDialog.contains(t.el))) ? openDialog : document.body;
            if (svg.parentElement !== mount) mount.appendChild(svg);

            const z = tutActive ? '11980' : '20400';
            const pad = 5;
            const tBoxes = targets.map(({ r }) => ({
                x: Math.max(0, Math.round(r.left - pad)),
                y: Math.max(0, Math.round(r.top - pad)),
                w: Math.round(r.width + pad * 2),
                h: Math.round(r.height + pad * 2)
            }));
            const kBoxes = keepBright.map((r) => ({
                x: Math.max(0, Math.round(r.left - 3)),
                y: Math.max(0, Math.round(r.top - 3)),
                w: Math.round(r.width + 6),
                h: Math.round(r.height + 6)
            }));

            const sig = z + '|' + vw + 'x' + vh + '|' +
                tBoxes.map(b => `${b.x},${b.y},${b.w},${b.h}`).join(';') + '|' +
                kBoxes.map(b => `${b.x},${b.y},${b.w},${b.h}`).join(';');

            if (sig !== lastSig) {
                lastSig = sig;
                svg.style.zIndex = z;
                svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
                holesG.innerHTML =
                    tBoxes.map(b => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="7" ry="7" fill="black"/>`).join('') +
                    kBoxes.map(b => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="7" ry="7" fill="black"/>`).join('');
                ringsG.innerHTML = tBoxes.map(b =>
                    `<rect class="spotlight-glow" x="${b.x - 1}" y="${b.y - 1}" width="${b.w + 2}" height="${b.h + 2}" rx="8" ry="8"/>` +
                    `<rect class="spotlight-ring" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="7" ry="7"/>`
                ).join('');
            }
            svg.removeAttribute('hidden');
            svg.style.display = 'block';
            if (!svg.classList.contains('is-active')) svg.classList.add('is-active');

            if (!activeTimer) {
                activeTimer = setInterval(scheduleSync, 220);
            }
        };

        const scheduleSync = () => {
            if (document.body.classList.contains('startup-active')) {
                if (rafId) cancelAnimationFrame(rafId);
                rafId = 0;
                if (activeTimer || lastSig) hideSpotlight();
                return;
            }
            if (!rafId) rafId = requestAnimationFrame(syncSpotlight);
        };

        const obs = new MutationObserver(scheduleSync);
        obs.observe(document.body, {
            attributes: true,
            attributeFilter: ['class', 'hidden', 'open', 'data-step'],
            childList: true,
            subtree: true
        });
        window.addEventListener('resize', scheduleSync, { passive: true });
        window.addEventListener('scroll', scheduleSync, { passive: true, capture: true });
        scheduleSync();
    }

    function installAdaptiveBottomNav() {
        const nav = document.getElementById('tab-header-bottom'), body = document.body;
        if (!nav) return;
        let syncing = false;
        const sync = () => {
            if (syncing) return;
            syncing = true;
            try {
                if (body.classList.contains('mobile-primary-navigation') || body.classList.contains('mobile-story-navigation')) {
                    const battleBtn = nav.querySelector(':scope > #btn-tab-battle');
                    if (battleBtn && nav.firstElementChild !== battleBtn) nav.prepend(battleBtn);
                }
                let visibleCount = 0;
                if (body.classList.contains('mobile-story-navigation')) {
                    for (const button of nav.querySelectorAll(':scope > :is(.tab-btn, .mobile-nav-more)')) {
                        if (button.hidden || button.style.display === 'none') continue;
                        if (getComputedStyle(button).display !== 'none') visibleCount++;
                    }
                }
                const single = visibleCount > 0 && visibleCount <= 4;
                if (nav.classList.contains('is-single-row') !== single) nav.classList.toggle('is-single-row', single);
                if (body.classList.contains('polish-nav-single-row') !== single) body.classList.toggle('polish-nav-single-row', single);
                const cols = single ? String(visibleCount) : '';
                if (nav.style.getPropertyValue('--nav-visible-cols') !== cols) nav.style.setProperty('--nav-visible-cols', cols);
            } finally {
                obs?.takeRecords?.();
                syncing = false;
            }
        };
        const obs = new MutationObserver(sync);
        obs.observe(nav, { childList: true, subtree: true, attributes: true,
            attributeFilter: ['class', 'hidden', 'data-content-locked', 'aria-disabled', 'style'] });
        obs.observe(body, { attributes: true, attributeFilter: ['class'] });
        sync();
        setTimeout(sync, 600);
    }

    function installAwayTooltipStability() {
        const body = document.body;
        const touchClass = 'rignin-away-tooltip-touch';
        const overlay = () => document.getElementById('background-combat-result-overlay');
        const observer = new MutationObserver(() => {
            if (!overlay()) setTouch(false);
        });
        function setTouch(isTouch) {
            if (body.classList.contains(touchClass) === isTouch) return;
            body.classList.toggle(touchClass, isTouch);
            if (isTouch) observer.observe(body, { childList: true, subtree: true });
            else observer.disconnect();
            window.invalidateTooltipSize?.(document.getElementById('item-tooltip-box'));
        }
        function handlePointer(event) {
            if (!overlay()) {
                setTouch(false);
                return;
            }
            if (event.pointerType) setTouch(event.pointerType === 'touch');
            if (event.type === 'pointerdown' && body.classList.contains(touchClass) &&
                !event.target.closest?.('#item-tooltip-box, [data-item-tooltip-anchor="1"]')) {
                window.hideItemTooltip?.();
            }
        }
        document.addEventListener('pointerdown', handlePointer, true);
        document.addEventListener('pointerenter', handlePointer, true);

        const original = window.hideItemTooltip;
        if (typeof original !== 'function' || original.rigninAwayTooltipGuard) return;
        function hideItemTooltip(event) {
            if (event?.type === 'pointerleave' && event.pointerType === 'mouse' &&
                typeof event.currentTarget?.getBoundingClientRect === 'function' &&
                Number.isFinite(event.clientX) && Number.isFinite(event.clientY) &&
                overlay() && !body.classList.contains(touchClass)) {
                const rect = event.currentTarget.getBoundingClientRect();
                if (event.clientX > rect.left + 1 && event.clientX < rect.right - 1 &&
                    event.clientY > rect.top + 1 && event.clientY < rect.bottom - 1) return;
            }
            return original.apply(this, arguments);
        }
        hideItemTooltip.rigninAwayTooltipGuard = true;
        window.hideItemTooltip = hideItemTooltip;
    }

    function boot() {
        installAwayTooltipStability();
        installAdaptiveBottomNav();
        installCombatFeedAndChatSplit();
        installBagReturnBar();
        installTutorialPolish();
        installTabScrollGuard();
        installTutorialSpotlight();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }
})();
