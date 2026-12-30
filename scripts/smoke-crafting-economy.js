const assert = require('assert');
const vm = require('vm');
const { buildGameRuntime } = require('./lib/game-runtime');

// Exercise the production salvage path; only its random boundary is deterministic.
const salvageContext = buildGameRuntime();
salvageContext.Math = Object.create(Math);
salvageContext.Math.random = () => 0.99;

let rewards = salvageContext.salvageItemObject({ rarity: 'magic', name: '마법', stats: [], hiddenTier: 1 }, true);
assert.deepStrictEqual(JSON.parse(JSON.stringify(rewards)), { magicBud: 1 }, 'magic salvage must return the consolidated magic currency');

rewards = salvageContext.salvageItemObject({ rarity: 'rare', name: '레어', stats: [{}, {}, {}, {}, {}, {}], hiddenTier: 20 }, true);
assert.deepStrictEqual(JSON.parse(JSON.stringify(rewards)), { formlessDew: 1 }, 'rare salvage must return the consolidated rare reroll currency');

salvageContext.Math.random = () => 0;
rewards = salvageContext.salvageItemObject({ rarity: 'rare', name: '고티어 레어', stats: [{}, {}, {}, {}, {}, {}], hiddenTier: 20 }, true);
assert.strictEqual(rewards.formlessDew, 2, 'guaranteed and bonus rewards must merge under one consolidated key');

rewards = salvageContext.salvageItemObject({ rarity: 'unique', name: '고유', stats: [], hiddenTier: 20 }, true, { noDivine: true });
assert.strictEqual(rewards.formlessDew, 2, 'unique salvage should always return a baseline reward');
assert.strictEqual(rewards.sapBud, 1);
assert.strictEqual(rewards.goldenRule, undefined, 'inventory overflow salvage must not roll golden rule currency');
assert(salvageContext.getItemSalvagePreviewText({ rarity: 'rare', stats: [], hiddenTier: 10 }, true).includes('형체 없는 이슬'), 'salvage preview must use the consolidated currency name');
assert.strictEqual(salvageContext.formatSalvageRewardSummary({ alteration: 1, transmute: 2 }).replace(/<[^>]+>/g, ''), '마법의 새싹 +3', 'legacy reward keys must be consolidated before display');

// Confirmation-time target changes are exercised against the full runtime below.

function checkRareStock(run) {
    const market = run('auctionHouse');
    const owner = run('game=mergeDefaults({season:90, currencies:{myrrh:3, formlessDew:10000}})');
    run('contentProgression.sync(game);game.contentProgression.inherited=CONTENT_UNLOCK_CATALOG.map(row=>row.id)');
    run('currencyExchange').capture(owner);
    let listed = false, missing = false;
    for (let n = 0; n < 80 && !(listed && missing); n++) {
        const now = (2000000 + n) * market.rules.bucketMs;
        market.advance(owner, now);
        const quote = market.materialQuote(owner, 'myrrh', 'buy', 2);
        const { myrrh, formlessDew } = owner.currencies;
        const order = {key:'myrrh', side:'buy', count:2, expect:quote.cost};
        const result = market.materialTrade(owner, order, now);
        if (quote.unlisted) {
            missing = true;
            assert(!result.ok && quote.max === 0);
            assert(market.materialQuote(owner, 'myrrh', 'sell', 1).valid);
        } else {
            listed = true;
            assert(result.ok && quote.cost > 0);
            assert(!market.materialTrade(owner, order, now).ok);
        }
        assert.strictEqual(owner.currencies.myrrh, myrrh + (result.ok ? 2 : 0));
        assert.strictEqual(owner.currencies.formlessDew, formlessDew - (result.ok ? quote.cost : 0));
    }
    assert(listed && missing, '희소 재화는 매물이 있는 구간과 없는 구간이 모두 존재');
}

(async () => {
    const runtime = require('./lib/game-runtime').buildGameRuntime();
    const run = code => vm.runInContext(code, runtime);
    const { storyMaterials } = await import('../modules/data/story-materials.mjs');
    const exchange = run('NPC_CURRENCY_EXCHANGE');
    const market = run('auctionHouse.rules.materials');
    const listedKeys = groups => Array.from(groups).flatMap(group => Array.from(group.keys)).sort();
    assert.deepStrictEqual(listedKeys(exchange.groups), Object.keys(exchange.prices).sort(), '모든 교환 품목은 베일라 목록에 한 번만 노출');
    assert.deepStrictEqual(listedKeys(market.groups), Array.from(market.keys).sort(), '경매장 화면과 매매 대상 일치');
    for (const key of storyMaterials) {
        assert(market.keys.includes(key) && exchange.prices[key]?.[1] > 0, `제작 재화 거래 또는 가격 누락: ${key}`);
        assert(run('ORB_DB')[key]?.icon && run('ORB_DB')[key]?.name, `제작 재화 그림 또는 이름 누락: ${key}`);
    }
    const bases = new Set(Array.from(run('BASE_ITEM_DB'), base => base.id));
    const rules = run('UNIQUE_EQUIPMENT_RULES');
    for (const item of run('UNIQUE_DB')) {
        assert(bases.has(rules[item.name]?.baseId), `고유 장비 감정용 베이스 누락: ${item.name}`);
    }
    // A key that is no craft currency (the old 'divine', merged into 황금률) is refused before anything is paid or changed; useCurrency
    // has no confirmation left, so nothing can change between its checks and its effect (2026-10-18).
    run(`game.inventory=[1,2].map(id=>({id,slot:'신발',rarity:'rare',name:'확인 검증',itemTier:10,hiddenTier:10,baseStats:[],stats:[{id:'flatHp',val:10,tier:3}]}));game.currencies.divine=1;selectForCrafting(1,false);`);
    const equipmentBefore = run('JSON.stringify(game.inventory)');
    await run("useCurrency('divine')");
    assert.strictEqual(run('JSON.stringify(game.inventory)'), equipmentBefore, 'a key that is no craft currency changes nothing');
    assert.strictEqual(run('game.currencies.divine'), 1, 'a key that is no craft currency spends nothing');
    // A unique jewel asks first; if it left the bag while the question was open (for example into a socket), nothing is salvaged.
    const jewelRun = code => vm.runInContext(code, runtime);
    jewelRun(`game.inventory=[{id:7,name:'확인 대상',rarity:'unique',slot:'주얼'}, {id:8,name:'남는 주얼',rarity:'magic',slot:'주얼'}];
        game.currencies.jewelShard=0;
        requestGameConfirmation=async()=>{game.inventory.shift();return true;};`);
    assert.strictEqual(await runtime.salvageJewel(7), false, 'a jewel removed during confirmation is not salvaged');
    assert.strictEqual(jewelRun('game.currencies.jewelShard'), 0, 'no reward is minted for a missing jewel');
    assert.strictEqual(await runtime.salvageJewel(8), true, 'ordinary jewels salvage without a question');
    assert.strictEqual(jewelRun('game.currencies.jewelShard'), 5, 'the real reward is awarded once');
    assert.strictEqual(jewelRun('game.inventory.length'), 0);

    // 제작 연구(js/crafting-goal-options.js rehearse): practice rolls a copy only. Nothing in the save changes and no item id is taken,
    // so a practice result can never become a second item or cost anything (2026-10-18 check).
    const { run: runGame } = require('./lib/replay-fixture')(41);
    // The displayed bounds are snapped to the roll step. A valid low roll must
    // survive storage and stay reserved through rerolls until a single addition.
    const dormant = runGame(`(() => {
        const item = createItemFromBase(BASE_ITEM_DB.find(b=>b.id==='iron_greatsword'),'rare',12);
        item.stats = [];
        item.latent = ['physPctDmg','crit'].map(id=>{
            const mod = getAvailableMods(item).find(m=>m.id===id);
            const stat = rollAffixValueInTierRange(mod,8,8);
            return {...stat,side:mod.type,val:stat.valMin};
        });
        game.inventory = [item];
        const restored = mergeDefaults(JSON.parse(serializeSaveState(game))).inventory[0];
        const recipe = {key:'sapBud',kind:'add'};
        const available = craftingGoalOptions.catalogue(restored,recipe,'none').filter(row=>row.allowed);
        const reserved = restored.latent?.every(s=>available.some(m=>m.id===s.id && m.maxTier===s.tier && m.share===.5));
        const blocked = !getAvailableMods(restored).some(m=>item.latent.some(s=>s.id===m.id));
        const expected = item.latent.find(s=>s.side==='suffix');
        equipmentCrafting.applyBasic(restored,'exalted',{omen:{effect:'side',side:'suffix'}});
        const [actual] = restored.stats;
        game.inventory = [];
        return reserved && blocked && available.length===2 && !restored.latent &&
            restored.stats.length===1 && actual.id===expected.id && actual.val===expected.val;
    })()`);
    assert.ok(dormant,'stored potentials and simulated weights must agree with the single released line');
    // Bulk salvage of visible grades must recheck protection after an asynchronous confirmation.
    const salvagePending = runGame(`(() => {
        game.inventory=[];
        const base=BASE_ITEM_DB.find(row=>row.slot==='투구' && !row.dropOnly);
        globalThis.salvageFixtureItems=Array.from({length:4},()=>createItemFromBase(base,'normal',1));
        game.inventory.push(...salvageFixtureItems.slice(0,3));
        globalThis.salvageFixtureConfirm=requestGameConfirmation;
        requestGameConfirmation=()=>new Promise(resolve=>{globalThis.answerSalvageFixture=resolve;});
        return bulkSalvageSelected();
    })()`);
    assert.strictEqual(runGame('typeof answerSalvageFixture'), 'function', 'visible-grade salvage asks before removing equipment');
    runGame(`salvageFixtureItems[0].locked=true; game.inventory.splice(1,1);
        game.inventory.push(salvageFixtureItems[3]); answerSalvageFixture(true);`);
    await salvagePending;
    assert.strictEqual(runGame(`game.inventory.length===2 && game.inventory.includes(salvageFixtureItems[0]) && game.inventory.includes(salvageFixtureItems[3])`), true,
        'confirmation preserves newly locked and newly acquired equipment and ignores an item that left the bag');
    runGame(`requestGameConfirmation=salvageFixtureConfirm;
        delete globalThis.salvageFixtureConfirm; delete globalThis.answerSalvageFixture; delete globalThis.salvageFixtureItems;`);
    runGame(`game=mergeDefaults({heroSelectionInitialized:true,selectedHeroId:'hero1',selectedClassId:'warrior',level:90,season:12});game.inventory=[];
        globalThis.__item=createItemFromBase(BASE_ITEM_DB.find(base=>base.slot==='투구'&&(base.reqTier||1)<=15&&!base.dropOnly),'rare',15);
        addItemToInventory(__item,{ignoreFilter:true,ignoreAutoSalvage:true,skipAutoEquip:true});`);
    assert.strictEqual(runGame(`(()=>{const before=JSON.stringify(game),id=window.GameModules.state.session.itemIdCounter,recipe={key:'formlessDew',kind:'reroll',label:''};
        for(let i=0;i<200;i++)['none','fire'].forEach(mode=>craftingGoalOptions.rehearse(__item,recipe,mode));
        return JSON.stringify(game)===before&&window.GameModules.state.session.itemIdCounter===id;})()`), true, 'crafting practice must leave the save and item ids untouched');
    // 제작 뿌리(data/items.js CRAFT_OMENS): the craft the armed omen changes spends exactly one and disarms it; another craft leaves it
    // armed; practice with it spends nothing (2026-10-18).
    assert.strictEqual(runGame(`(()=>{selectForCrafting(__item.id,false);game.currencies.formlessDew=3;game.currencies.pruningShears=2;game.currencies.omenCompost=2;
        equipmentCrafting.armOmen(game,'omenCompost');const before=JSON.stringify(game);
        craftingGoalOptions.rehearse(__item,{key:'formlessDew',kind:'reroll',label:''},'none',equipmentCrafting.omenSpec('omenCompost'));
        const practiced=JSON.stringify(game)===before;useCurrency('pruningShears');const kept=game.currencies.omenCompost===2&&!!game.craftOmen;
        useCurrency('formlessDew');const spent=game.currencies.omenCompost===1&&game.craftOmen===null;useCurrency('formlessDew');
        return practiced&&kept&&spent&&game.currencies.omenCompost===1&&game.currencies.formlessDew===1;})()`), true,
        'a craft omen is spent once by the craft it changes, never by another craft or by practice');
    // 성화의 뿌리 pick and 기억 조각칼 only rewrite the same item: the bag keeps its count and no item id is taken (2026-10-18).
    assert.strictEqual(runGame(`(()=>{const bag=game.inventory.length,id=window.GameModules.state.session.itemIdCounter;game.currencies.formlessDew=2;game.currencies.omenPyre=1;game.currencies.memoryImprint=1;
        equipmentCrafting.engrave(game,__item);equipmentCrafting.armOmen(game,'omenPyre');useCurrency('formlessDew');
        const picked=equipmentCrafting.pickChoice(game,1)===__item,restored=equipmentCrafting.restoreImprint(__item).ok;
        return picked&&restored&&game.inventory.length===bag&&window.GameModules.state.session.itemIdCounter===id&&game.currencies.omenPyre===0&&game.currencies.memoryImprint===0;})()`), true,
        'a 성화의 뿌리 pick and a 기억 조각칼 restore change the same item and cost one each');
    // 허기의 뿌리: each supported currency changes only the chosen side, pays once, and refuses an empty target before payment.
    for (const side of ['prefix','suffix']) for (const key of ['formlessDew','sapBud','goldenRule','blightSpore','pruningShears']) {
        assert.strictEqual(runGame(`(()=>{const item=createItemFromBase(BASE_ITEM_DB.find(b=>b.slot==='무기'&&!b.dropOnly),'rare',12);
            const pool=getAvailableMods({...item,stats:[]});item.stats=['prefix','suffix'].map(kind=>rollAffixValue(pool.find(m=>equipmentCrafting.affixKind(m)===kind),12));
            game.inventory=[item];selectForCrafting(item.id,false);game.sporeCraftModes={};game.currencies['${key}']=2;game.currencies.omenHunger=2;
            equipmentCrafting.armOmen(game,'omenHunger','${side}');const other=()=>JSON.stringify(item.stats.filter(s=>equipmentCrafting.storedAffixKind(item,s)!=='${side}'));
            const before=other(),result=craftCurrencyUse.use('${key}');
            const count=item.stats.filter(s=>equipmentCrafting.storedAffixKind(item,s)==='${side}').length;
            return result.ok&&other()===before&&game.currencies['${key}']===1&&game.currencies.omenHunger===1&&!game.craftOmen
                && (!['blightSpore','pruningShears'].includes('${key}')||count===0);})()`),true,`${key}/${side}: preserve the opposite side and pay once`);
    }
    assert.strictEqual(runGame(`(()=>{const item=game.inventory[0];item.stats=item.stats.filter(s=>equipmentCrafting.storedAffixKind(item,s)!=='prefix');
        equipmentCrafting.armOmen(game,'omenHunger','prefix');game.currencies.pruningShears=2;
        const before=JSON.stringify([item,game.currencies,game.craftOmen]);const result=craftCurrencyUse.use('pruningShears');
        return !!result.reason&&JSON.stringify([item,game.currencies,game.craftOmen])===before;})()`),true,'empty side refuses crafting without spending either currency');
    // Discover registered basic currencies/omens from data: additions inherit the same research/actual-roll contract.
    const studyFailures=runGame(`(()=>{const failures=[];
        for(const rarity of ['normal','magic','rare'])for(const key of Object.keys(ORB_DB)){
            const action=equipmentCrafting.resolveAction(key,rarity);
            if(!equipmentCrafting.basicActions.includes(action))continue;
            const item=createItemFromBase(BASE_ITEM_DB.find(b=>b.slot==='무기'&&!b.dropOnly),rarity,12);
            const pool=getAvailableMods({...item,stats:[]});
            item.stats=rarity==='normal'?[]:['prefix','suffix'].map(kind=>rollAffixValue(pool.find(m=>equipmentCrafting.affixKind(m)===kind),12));
            if(craftCurrencyUse.blockReason(item,action))continue;
            const recipe={key,kind:equipmentCrafting.rerollActions.includes(action)?'reroll':'add'};
            const omens=[null,...CRAFT_OMENS.keys.filter(k=>CRAFT_OMENS.effects[k].actions.includes(action)).flatMap(k=>
                (CRAFT_OMENS.effects[k].effect==='side'?['prefix','suffix']:['prefix']).map(side=>equipmentCrafting.omenSpec(k,side)))];
            for(const omen of omens)for(const mode of ['none','fire']){
                const context={item,recipe,mode,omen}, label=[key,rarity,omen?.key,omen?.side,mode].join('/');
                const before=JSON.stringify([game,item]), id=window.GameModules.state.session.itemIdCounter, study=craftingGoalOptions.study(context);
                const allowed=study.rows.filter(row=>row.allowed);
                if(omen?.effect==='side'&&allowed.some(row=>row.kind!==omen.side))failures.push(label+': opposite side advertised');
                if(!study.reason)for(let n=0;n<3;n++){
                    const result=craftingGoalOptions.rehearseStudy(context);
                    for(const stat of result.stats){
                        if(item.stats.some(old=>JSON.stringify(old)===JSON.stringify(stat)))continue;
                        const mod=findStoredEquipmentAffix(result,stat);
                        if(!mod||!allowed.some(row=>row.id===mod.id))failures.push(label+': rolled an unadvertised option');
                    }
                }
                else {let refused=false;try{craftingGoalOptions.rehearseStudy(context);}catch(error){refused=error.message===study.reason;}
                    if(!refused)failures.push(label+': blocked study accepted');}
                if(JSON.stringify([game,item])!==before||window.GameModules.state.session.itemIdCounter!==id)failures.push(label+': research changed live state');
            }
        }
        const unsupported={item:__item,recipe:{key:'unregisteredFutureCurrency',kind:'reroll'},mode:'none',omen:null};
        const preview=craftingGoalOptions.study(unsupported);
        if(preview.rows.length||!preview.reason)failures.push('unregistered currency advertised a fallback pool');
        return failures;})()`);
    assert.deepStrictEqual(Array.from(studyFailures),[],'research candidates and rehearsal must agree for every registered basic currency/root');
    // Paid methods occupy a surviving line, including after restoring or reloading a crafted weapon.
    const finishRun=require('./lib/replay-fixture')(823).run;
    finishRun(`game.season=50;game.contentProgression.inherited=CONTENT_UNLOCK_CATALOG.map(row=>row.id);
        const weapon=createItemFromBase(BASE_ITEM_DB.find(row=>row.id==='warden_greatsword'),'rare',12);
        const vals=[9,2,4,6,5];
        weapon.stats=['weaponPhysFlatDmg','meleePctDmg','accuracy','aspd','crit'].map((id,i)=>rollAffixValueInTierRange(MOD_DB.find(m=>m.id===id),vals[i],vals[i]));
        game.inventory=[weapon];Object.assign(game.currencies,{fossil:20,sealShard:2,bossCore:1,underSilver:3,catalystLight:1});
        game.runeSpares={'이중 베기':1};
        const heldWeapon=()=>game.inventory.find(row=>row.id===weapon.id);
        const exchange=(key,v)=>equipmentCrafting.exchangeFinish(game,key,v,true).ok;
        const useFinish=(key,variant,low,high)=>equipmentCrafting.applyFinish(game,heldWeapon(),key,{variant,low,high}).ok;`);
    assert.strictEqual(finishRun("exchange('transferStone','plain') && exchange('transferStone','plain') && !exchange('transferStone','plain')"),true);
    assert.strictEqual(finishRun("exchange('artManual','doubleCut') && !exchange('artManual','doubleCut') && exchange('balanceWeight','physical') && exchange('wardCord','light')"),true);
    assert.strictEqual(finishRun("useFinish('transferStone','plain',2) && !useFinish('transferStone','plain',3) && equipmentCrafting.affixCounts(heldWeapon()).prefix===3"),true);
    assert.strictEqual(finishRun("useFinish('balanceWeight','physical',1,0) && heldWeapon().stats[0].tier===8 && heldWeapon().stats[1].tier===6"),true);
    assert.strictEqual(finishRun("useFinish('artManual','doubleCut',0) && useFinish('wardCord','light',3) && equipmentCrafting.basicAddPool(heldWeapon()).every(mod=>!getAffixTags(mod).includes('light'))"),true);
    finishRun('game=mergeDefaults(JSON.parse(serializeSaveState(game)));');
    assert.strictEqual(finishRun("heldWeapon().stats.filter(s=>s.craftSource).length===4 && equipmentCrafting.storedAffixKind(heldWeapon(),heldWeapon().stats[2])==='prefix' && game.currencies.transferStone===1"),true);
    finishRun(`for(const stat of heldWeapon().stats)stat.lockedByHoney=stat.craftSource!=='transferStone';
        game.currencies.pruningShears=1;selectForCrafting(heldWeapon().id,false);useCurrency('pruningShears');
        heldWeapon().stats.forEach(stat=>{delete stat.lockedByHoney;});`);
    assert.strictEqual(finishRun("heldWeapon().stats.length===4 && useFinish('transferStone','plain',3) && game.currencies.transferStone===0"),true);
    // A ward's wallet-only shards are part of the recovery price, including after saving/loading the record.
    assert.strictEqual(runGame(`(()=>{
        game=mergeDefaults({season:40,loopCount:39});window.game=game;game.inventory=[];game.currencies.colonyShard=0;
        const ward=colonyWards.create(()=>0,5);bagItems.put(ward,game);salvageItem(0);
        const gained=game.currencies.colonyShard, entry=salvageRecoveryRuntime.getEntries()[0];
        if(!(gained>0)||entry.rewards.colonyShard!==gained)return false;
        game.salvageRecovery=JSON.parse(JSON.stringify(game.salvageRecovery));
        game.currencies.colonyShard=gained-1;
        const before=JSON.stringify([game.inventory,game.currencies,game.salvageRecovery]);
        if(salvageRecoveryRuntime.restore(entry.id).restored||JSON.stringify([game.inventory,game.currencies,game.salvageRecovery])!==before)return false;
        game.currencies.colonyShard=gained;const restored=salvageRecoveryRuntime.restore(entry.id);
        if(!restored.restored||restored.returned.colonyShard!==gained||game.currencies.colonyShard!==0||game.inventory.length!==1)return false;
        if(salvageRecoveryRuntime.restore(entry.id).restored)return false;
        salvageItem(0);
        return game.currencies.colonyShard===gained&&salvageRecoveryRuntime.getEntries()[0].rewards.colonyShard===gained;
    })()`),true,'ward recovery returns the exact shards, refuses insufficient funds, and keeps repeat salvage balanced');
    assert.strictEqual(runGame(`(()=>{
        game=mergeDefaults({season:13,loopCount:12});refreshItemIdCounter();game.inventory=[];
        const unique=generateUniqueItem(20),rare=createItemFromBase(BASE_ITEM_DB.find(base=>base.slot===unique.slot),'rare',20);
        const count=rare.stats.filter(Boolean).length;
        game.timeRift={pressure:3,altarOpen:true,altarUnique:unique,altarRare:rare,fusionCount:0};
        finishTimeRiftFusion(ensureTimeRiftState(),{say:addLog});
        const result=game.timeRift.lastFusion,item=game.inventory.find(row=>row.id===result?.id);
        if(!item?.fusedRelic || item.instanceId!==result.instanceId || result.inherited+result.lost!==count) return false;
        const before=JSON.stringify([game.inventory,game.timeRift,game.currencies]);
        finishTimeRiftFusion(ensureTimeRiftState(),{say:addLog});
        if(JSON.stringify([game.inventory,game.timeRift,game.currencies])!==before) return false;
        game=mergeDefaults(JSON.parse(serializeSaveState(game)));
        return game.timeRift.fusionCount===1 && Object.keys(result).every(key=>game.timeRift.lastFusion?.[key]===result[key])
            && game.inventory.filter(row=>row.fusedRelic).length===1 && !game.timeRift.altarUnique && !game.timeRift.altarRare;
    })()`),true,'fusion consumes the altar once, preserves the actual result receipt, and never repeats rewards on load');
    // A confirmed offering ends crafting on that item, even after a reload or through a different workshop.
    const { seasonPlan, applySeasonTool } = await import('../modules/domain/season-forging.mjs');
    const { UnderworldCrafting } = await import('../modules/domain/underworld-crafting.mjs');
    const owner = runGame(`(() => {
        game=mergeDefaults({season:57,loopCount:56}); atlas.sync(game); game.atlas.endgame.kills.apex_archbishop=1;
        const item=createItemFromBase(BASE_ITEM_DB.find(b=>b.name==='성왕 투구'),'rare',20);
        item.corrupted=true; item.quality=UNDERWORLD_LIMIT_BREAK.quality; item.baseStats.forEach(s=>delete s.exceptional);
        game.inventory=[item]; game.currencies.myrrh=2; return game;
    })()`);
    const target = owner.inventory[0], deps = {game:owner};
    const plan = seasonPlan(deps,target,'myrrh');
    assert(plan.enabled);
    assert(applySeasonTool(deps,target,JSON.stringify(target),plan.row,()=>0));
    assert.strictEqual(owner.currencies.myrrh,1);
    const restored = runGame('mergeDefaults(JSON.parse(serializeSaveState(game)))');
    const sealed = restored.inventory[0], before = JSON.stringify(sealed);
    assert.strictEqual(applySeasonTool({game:restored},sealed,before,plan.row),null);
    assert.strictEqual(restored.currencies.myrrh,1);
    restored.equipment['투구']=restored.inventory.pop();
    const otherWorkshop=new UnderworldCrafting(runGame('({limitBreak:UNDERWORLD_LIMIT_BREAK,enchantPools:UNDERWORLD_ENCHANT_POOLS,statName:getStatName,random:Math.random})'));
    Object.assign(restored.currencies,{underCopper:1000,underSilver:1000,underGold:1000});
    const funds=JSON.stringify(restored.currencies);
    assert.strictEqual(otherWorkshop.enchant(restored,'투구').reason,'offeringSealed');
    assert.strictEqual(otherWorkshop.limitBreak(restored,'투구').reason,'offeringSealed');
    assert.strictEqual(JSON.stringify(restored.currencies),funds);
    assert.strictEqual(JSON.stringify(sealed),before);
    // A pending oil selection must not change an amulet sealed after the selection opened.
    const oilCheck = runGame(`(() => {
        game.contentProgression.inherited = CONTENT_UNLOCK_CATALOG.map(row=>row.id);
        contentProgression.sync();
        game.currencies.oilFire = 6;
        const bowl = Array(3).fill('oilFire'), node = gardenOils.offers(game,bowl)[0];
        const item = createItemFromBase(BASE_ITEM_DB.find(b=>b.slot==='목걸이'),'rare',19);
        item.corrupted = true;
        const ordinary = gardenOils.anoint(game,{...item},bowl,node.id);
        item.offeringSealed = true;
        const snapshot = JSON.stringify(item);
        const denied = gardenOils.anoint(game,item,bowl,node.id);
        const added = equipmentSockets.addCorruptionSocket(item);
        return {ordinary:ordinary.ok, denied:denied.ok, added, unchanged:snapshot===JSON.stringify(item), left:game.currencies.oilFire};
    })()`);
    assert.strictEqual(oilCheck.ordinary,true);
    assert.strictEqual(oilCheck.denied,false);
    assert.strictEqual(oilCheck.added,false);
    assert.strictEqual(oilCheck.unchanged,true);
    assert.strictEqual(oilCheck.left,3);
    // One risk draw per craft. The protected third line survives and an obsolete dialog cannot pay twice.
    const hand=runGame(`(() => {
        const item=createItemFromBase(BASE_ITEM_DB.find(b=>b.slot==='무기'),'rare',20);
        const line=(id,n)=>rollAffixValueInTierRange(MOD_DB.find(m=>m.id===id),n,n);
        item.affixTierCap=20;
        item.stats=[line('aspd',10),line('critDmg',16),{...line('accuracy',9),lockedByHoney:true}];
        game.inventory=[item];game.currencies.palmTrace3=2;
        return {game,item,getItemCraftTier,findStoredEquipmentAffix,equipmentCrafting,getAvailableMods,pickWeightedMod,rollAffixValueInTierRange};
    })()`);
    const frozen=seasonPlan(hand,hand.item,'palmTrace3');
    const old=JSON.stringify(hand.item),protectedLine=JSON.stringify(hand.item.stats[2]);
    assert(frozen.enabled);
    assert(applySeasonTool(hand,hand.item,old,frozen.row,()=>0.099));
    assert.deepStrictEqual(Array.from(hand.item.stats,s=>s.tier),[9,15,9]);
    assert.strictEqual(JSON.stringify(hand.item.stats[2]),protectedLine);
    assert.strictEqual(applySeasonTool(hand,hand.item,old,frozen.row),null);
    assert.strictEqual(hand.game.currencies.palmTrace3,1);
    checkRareStock(run);
    console.log('smoke-crafting-economy passed');
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
