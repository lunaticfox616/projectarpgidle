const { test, expect } = require('@playwright/test');
const { pickClass } = require('./helpers');

// Exploration loot waits on the floor until picked up (2026-10-05 equipment, 2026-10-06 currency): a kill drops one pile, nothing
// is owned until the pile is clicked or walked over, the click grants each drop exactly once, and nothing is lost.
async function openMap(page) {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://**', route => route.fulfill({ status: 204, contentType: 'text/javascript', body: '' }));
    await page.goto('/');
    await page.locator('#btn-startup-guest').click();
    await expect(page.locator('#startup-overlay')).not.toHaveClass(/active/, { timeout: 30000 });
    if (await page.evaluate(() => !game.heroSelectionInitialized)) {
        await pickClass(page);
    }
    await page.waitForFunction(() => !!actExplorationState.current(game), { timeout: 30000 });
    await page.evaluate(() => {
        game.settings.autoEquipEmptySlots = false; game.settings.autoSalvageEnabled = false;
        game.settings.itemFilterEnabled = false; game.settings.showLootLog = false;
        const run = actExplorationState.current(game);
        run.mode = 'manual'; game.settings.autoMove = false;
        run.packs.forEach(pack => { pack.waiting = []; pack.aliveIds = []; pack.eliteIds = []; });
        game.enemies = [];
        tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false);
        document.getElementById('btn-close-all-windows')?.click();
        switchTab('tab-battle'); updateStaticUI();
    });
    await page.waitForFunction(() => battleAssets.ready, { timeout: 30000 });
    return errors;
}

// What is drawn over what where the floor pile's nearest name and its picture stand, topmost first. The browser's own hit test
// answers, so the layers' z-index values and document order are free to change. The actor canvas and the mote layer take no
// clicks: they answer only while this asks.
function paintOrder(page) {
    return page.evaluate(() => {
        const parts = ['battle-loot-air', 'battle-loot-name', 'battle-loot-foreground', 'battle-loot-item'];
        const layers = [...document.querySelectorAll('.battle-loot-foreground, .battle-loot-air')];
        const over = selector => {
            const box = document.querySelector('.battle-loot-drop.is-floor ' + selector).getBoundingClientRect();
            return document.elementsFromPoint(box.x + box.width / 2, box.y + box.height / 2)
                .map(node => parts.find(part => node.classList.contains(part))).filter(Boolean);
        };
        layers.forEach(layer => { layer.style.pointerEvents = 'auto'; });
        const order = { name: over('.battle-loot-name'), picture: over('.battle-loot-item') };
        layers.forEach(layer => { layer.style.pointerEvents = ''; });
        return order;
    });
}
// The picture lies under the actors; the names stand over them (a chest or a door frame covered them, 2026-10-17) and under the
// flying motes.
const PILE_PAINT_ORDER = {
    name: ['battle-loot-air', 'battle-loot-name', 'battle-loot-foreground'],
    picture: ['battle-loot-air', 'battle-loot-foreground', 'battle-loot-item']
};

test('a kill drops one floor pile that a click picks up exactly once', async ({ page }) => {
    const errors = await openMap(page);
    const drop = await page.evaluate(() => {
        const run = actExplorationState.current(game), map = actExplorationMap.forRun(run), hero = game.gridPlayer;
        const cell = [[2, 0], [0, 2], [-2, 0], [0, -2], [2, 2]].map(([x, y]) => ({ gx: hero.gx + x, gy: hero.gy + y }))
            .find(c => actExplorationMap.walkable(map, c, true));
        const enemy = Object.assign(createEnemy(getZone(game.currentZoneId), { at: 0, count: 1 }, 0), cell);
        const currency = Object.keys(ORB_DB).find(key => contentProgression.canDropCurrency(key));
        const wallet = game.currencies[currency] || 0, inventory = game.inventory.length;
        // A fixed rare, not a rolled drop: a roll is now and then a unique, an exceptional base or a corrupted item, whose name is
        // a priority name (2026-12-11: the layer order below failed in one full run and passed in the next six).
        keepEquipmentDrop(enemy, createItemFromBase(BASE_ITEM_DB[0], 'rare', 1));
        keepCurrencyDrop(enemy, currency, 2);
        tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false);
        return { cell, currency, wallet, inventory, ids: run.groundLoot.filter(row => row.item).map(row => row.item.id),
            rows: run.groundLoot.length };
    });
    expect(drop.ids).toHaveLength(1);
    // Nothing is owned before the pickup.
    expect(await page.evaluate(({ currency }) => game.currencies[currency] || 0, drop)).toBe(drop.wallet);
    expect(await page.evaluate(() => game.inventory.length)).toBe(drop.inventory);
    // One kill, one pile: one picture with every name over it.
    const pile = page.locator('.battle-loot-drop.is-floor');
    await expect(pile).toHaveCount(1);
    await expect(page.locator('.battle-loot-drop.is-floor.landed')).toHaveCount(1);
    await expect(pile.locator('.battle-loot-name')).toHaveCount(drop.rows);
    await expect(pile.locator(`.battle-loot-name[data-currency="${drop.currency}"]`)).toContainText('×2');
    await expect(pile.locator('.battle-loot-name.is-priority')).toHaveCount(0);
    expect(await paintOrder(page)).toEqual(PILE_PAINT_ORDER);
    // A unique that falls on the same cell joins the pile. Its name is a priority name: the pile's names then stand in front of
    // other piles' names, and still under the flying motes.
    drop.ids.push(await page.evaluate(cell => {
        const zone = getZone(game.currentZoneId), enemy = Object.assign(createEnemy(zone, { at: 0, count: 1 }, 0), cell);
        const unique = UNIQUE_DB.find(row => !row.ultraRare && !row.dropOnly && contentProgression.canDropUnique(row));
        const item = generateUniqueItem(1, null, unique.name, zone);
        keepEquipmentDrop(enemy, item);
        tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false);
        return item.id;
    }, drop.cell));
    await expect(pile.locator('.battle-loot-name.is-priority')).toHaveCount(1);
    await expect(pile.locator('.battle-loot-name')).toHaveCount(drop.rows + 1);
    await expect(pile).toHaveCount(1);
    expect(await paintOrder(page)).toEqual(PILE_PAINT_ORDER);
    // A click picks the whole pile up wherever the hero stands; the pile flies to the hero and leaves no layer behind.
    await pile.locator('.battle-loot-name').first().click();
    await expect(pile).toHaveCount(0);
    await expect(page.locator('.battle-loot-drop')).toHaveCount(0);
    await expect(page.locator('.battle-loot-air > *')).toHaveCount(0);
    expect(await page.evaluate(() => actExplorationState.current(game).groundLoot.length)).toBe(0);
    expect(await page.evaluate(({ currency }) => game.currencies[currency], drop)).toBe(drop.wallet + 2);
    expect(await page.evaluate(ids => ids.map(id => game.inventory.filter(item => item.id === id).length), drop.ids))
        .toEqual(drop.ids.map(() => 1));
    // Leaving the map with something still on the floor never loses it.
    const left = await page.evaluate(({ currency }) => {
        const run = actExplorationState.current(game), hero = game.gridPlayer;
        keepCurrencyDrop({ id: 0, gx: hero.gx, gy: hero.gy + 1, isBoss: false, isElite: false }, currency, 3);
        const before = game.currencies[currency];
        actExplorationProgress.depart(game);
        return { before, after: game.currencies[currency], floor: run.groundLoot.length };
    }, drop);
    expect(left.after).toBe(left.before + 3);
    expect(left.floor).toBe(0);
    expect(errors).toEqual([]);
});

// 2026-10-11: currency left on the floor is saved with the run. The first battlefield draw of the next boot labelled it with a helper
// that only existed after the first UI refresh, the draw threw, and the rest of init (cloud save and login setup) never ran: a player
// with currency on the floor could not sign in.
test('a save with currency on the floor boots and reaches the cloud setup', async ({ page }) => {
    const errors = await openMap(page);
    await page.evaluate(() => {
        const run = actExplorationState.current(game), map = actExplorationMap.forRun(run), hero = game.gridPlayer;
        const cell = [[2, 0], [0, 2], [-2, 0], [0, -2], [2, 2]].map(([x, y]) => ({ gx: hero.gx + x, gy: hero.gy + y }))
            .find(c => actExplorationMap.walkable(map, c, true));
        const currency = Object.keys(ORB_DB).find(key => contentProgression.canDropCurrency(key));
        actExplorationState.groundLoot.placeCurrency(run, cell, currency, 3);
        saveGame({ skipCloudSync: true });
    });
    await page.reload();
    // init binds the page-exit saves right after its first battlefield draw and sets the cloud save up next.
    await page.waitForFunction(() => window.GameModules.application.startup.ready === true, { timeout: 30000 });
    expect(await page.evaluate(() => actExplorationState.current(game).groundLoot.length)).toBe(1);
    expect(await page.evaluate(() => typeof window.getStyledOrbName)).toBe('function');
    await page.locator('#btn-startup-guest').click();
    await expect(page.locator('#startup-overlay')).not.toHaveClass(/active/, { timeout: 30000 });
    await page.waitForFunction(() => battleAssets.ready, { timeout: 30000 });
    expect(errors).toEqual([]);
});
