const { test, expect } = require('@playwright/test');
const { pickClass } = require('./helpers');
async function setup(page) {
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error'&&/crafting.*failed/i.test(message.text()))errors.push(message.text());});
    page.craftingErrors=errors;
    await page.route('https://**', route => route.fulfill({status:204,body:''}));
    await page.goto('/');
    await page.locator('#btn-startup-guest').click();
    await pickClass(page, 'warrior');
    await page.waitForFunction(() => battleAssets.ready && !window.GameModules.uiRuntime.status().running && !window.GameModules.uiRuntime.status().queued);
    await page.evaluate(() => {
        window.GameModules.application.timers.stopCombat();
        game.season=30; game.contentProgression.inherited=CONTENT_UNLOCK_CATALOG.map(row=>row.id);contentProgression.sync();
        const item=createItemFromBase(BASE_ITEM_DB.find(row=>row.slot==='무기'),'rare',12);
        item.stats=[{id:'flatDmg',statName:'기본 피해',val:10,valMin:8,valMax:12,tier:1}];
        game.inventory=[item];
        Object.assign(game.currencies,{formlessDew:50,sapBud:50,blightSpore:50,goldenRule:50,fossilJagged:10});
        game.stumpBox.acquired=true;game.stumpBox.wallet={'flower-fire':500}; // 화염 계열 수확 제작의 값(화염 식물)
        openTabPane('tab-items');switchItemSubtab('item-tab-craft');selectForCrafting(item.id,false);updateStaticUI();
    });
    await settle(page);
    const harvest=page.locator('#cl-stash-tab-harvest');
    if(!await harvest.isVisible())await page.locator('#cl-toggle-stash-box').click();
    await harvest.click();
    await page.locator('[data-stock-mode="fire"]').click();
    await expect(page.locator('[data-command="clear-spore"]')).toBeVisible();
    if(!await page.locator('#cl-goal-stat').isVisible())await page.locator('#cl-toggle-advanced').click();
}
async function settle(page) {
    await page.waitForFunction(() => {
        if(window.GameModules.uiRuntime.status().running||window.GameModules.uiRuntime.status().queued)return false;
        tutorialQueue.length=0;if(activeTutorial)dismissTutorial(false);return true;
    });
}
test.afterEach(async({page})=>{expect(page.craftingErrors||[]).toEqual([]);});

test('goal hit consumes once and requires acknowledgement before another craft',async({page})=>{
    await setup(page);
    const stat=await page.evaluate(()=>{
        Math.random=()=>0;
        const row=equipmentCrafting.filterSporeMods(getAvailableMods({...getSelectedCraftItem(),stats:[]}),'fire')[0];return row.statId||row.id;
    });
    await page.locator('#cl-goal-stat').selectOption(stat);
    await page.getByRole('button',{name:/1회 사용$/}).first().click();
    await expect(page.locator('.cl-goal-dialog')).toBeVisible();
    expect(await page.evaluate(()=>game.currencies.formlessDew)).toBe(49);
    await page.keyboard.press('Escape');
    await expect(page.locator('.cl-goal-dialog')).toBeVisible();
    const confirm=page.locator('.cl-goal-dialog button');await expect(confirm).toBeEnabled();await confirm.click();
    await expect(page.locator('.cl-goal-dialog')).not.toBeVisible();
    expect(await page.evaluate(()=>game.currencies.formlessDew)).toBe(49);
    const details=page.locator('#cl-toggle-item-options');
    if(await details.isVisible())await details.click();
    await expect(page.locator('.cl-affixes .cl-goal-match').first()).toBeVisible();
});

test('automatic crafting stops at goal and leaving the workspace prevents further consumption',async({page})=>{
    await setup(page);
    const stat=await page.evaluate(()=>{Math.random=()=>0;const row=equipmentCrafting.filterSporeMods(getAvailableMods({...getSelectedCraftItem(),stats:[]}),'fire')[0];return row.statId||row.id;});
    await page.locator('#cl-goal-stat').selectOption(stat);
    await page.getByRole('button',{name:'목표까지 자동 사용',exact:true}).click();
    await expect(page.locator('.cl-goal-dialog')).toBeVisible();
    expect(await page.evaluate(()=>game.currencies.formlessDew)).toBe(49);
    const confirm=page.locator('.cl-goal-dialog button');await expect(confirm).toBeEnabled();await confirm.click();
    await expect(page.locator('.cl-goal-dialog')).not.toBeVisible();
    await page.evaluate(()=>{game.inventory[0].stats=[{id:'flatDmg',val:10,tier:1}];updateStaticUI();});await settle(page);
    await page.getByRole('button',{name:'목표까지 자동 사용',exact:true}).click();
    await page.evaluate(()=>switchItemSubtab('item-tab-equip'));
    await page.waitForTimeout(900);
    expect(await page.evaluate(()=>game.currencies.formlessDew)).toBe(49);
});

test('automatic use respects its count limit and the available materials',async({page})=>{
    await setup(page);
    await page.evaluate(()=>{Math.random=()=>0;});
    await page.locator('#cl-goal-stat').selectOption('fireFlatDmg');
    await page.locator('#cl-goal-tier').selectOption('12');
    await page.locator('#cl-limit').fill('2');await page.locator('#cl-limit').press('Tab');
    await page.getByRole('button',{name:'목표까지 자동 사용',exact:true}).click();
    await expect(page.locator('.cl-result')).toContainText('설정한 2회를 모두 사용');
    expect(await page.evaluate(()=>game.currencies.formlessDew)).toBe(48);
    await page.waitForTimeout(600);expect(await page.evaluate(()=>game.currencies.formlessDew)).toBe(48);
    await page.evaluate(()=>{game.currencies.formlessDew=1;updateStaticUI();});await settle(page);
    await page.getByRole('button',{name:'목표까지 자동 사용',exact:true}).click();
    await expect.poll(()=>page.evaluate(()=>game.currencies.formlessDew)).toBe(0);
    for (const button of await page.locator('[data-command="craft"]').all()) await expect(button).toBeDisabled();
    await page.waitForTimeout(600);expect(await page.evaluate(()=>game.currencies.formlessDew)).toBe(0);
});
