import { prizeHint } from '../common/incident-prize.mjs';
import { relics } from '../data/field-incidents.mjs';
import { fieldPlay, fieldProcession, incidentGroups } from '../common/field-groups.mjs';
import { encounterRoll, encounterTitle, encounterTip, uniqueSpoilText } from '../common/encounter-roll.mjs';
import { createExplorationObjectView } from '../rendering/exploration-objects.mjs';

// Canvas returns one frame's hit areas; DOM changes wait until the frame is complete.
class ExplorationObjectActions {
    constructor(deps) {
        this.deps = deps;
        this.interaction = { hovered: null };
        this.renderer = createExplorationObjectView(deps, this.interaction);
        this.layer = undefined;
        this.lastRun = undefined;
        this.buttons = new Map();
        this.actOnePassage = null;
        this.pending = null;
        this.installed = false;
        this.onObject = this.logObject.bind(this);
    }

    append(owner, actors, view) {
        this.pending=this.renderer.append(owner,actors,view);
        const messages=this.deps.messageFrames;
        if (!messages?.isActive())return;
        for(const {row,actor} of this.pending.rows) {
            if (!this.deps.actExplorationState.objects.isEvent(row))continue;
            const edge=messages.actionCeiling(actor.point.x,actor.y-this.buttonSize(view.gridProj)*.5);
            if (Number.isFinite(edge) && edge>50)actor.labelY=Math.min(edge-14,actor.y-view.gridProj.tileW*1.15);
        }
    }

    /** Apply DOM changes after drawing, to avoid forced style updates between Canvas calls. */
    flushButtons(owner) {
        if(!this.pending)return;
        const {run,p,rows}=this.pending;
        this.pending=null;
        this.syncLayer(owner, run);
        this.syncActOnePassage(owner);
        if(!run?.objects)return;
        const shown=new Set();
        for(const {row,point,actor} of rows) {
            if(actor.inspect)this.ambushTip(owner,row,actor.tipAt);
            else this.button(owner,row,point,p,actor.labelY);
            shown.add(row.id);
        }
        for(const [id,node] of this.buttons)if(!shown.has(id)){node.remove();this.buttons.delete(id);}
    }

    syncLayer(owner, run) {
        if(!this.layer) {
            const wrap=this.deps.document.getElementById('battlefield-wrap');if(!wrap)return;
            this.layer=this.deps.document.createElement('div');this.layer.id='exploration-object-actions';this.layer.setAttribute('aria-label',this.deps._t('발견한 상자와 오브젝트'));
            wrap.appendChild(this.layer);
        }
        if(this.lastRun!==run){this.buttons.forEach(n=>n.remove());this.buttons.clear();this.lastRun=run;}
        // 매 프레임 오는 자리다: hidden은 같은 값을 다시 써도 스타일을 다시 계산하게 한다(docs/ui-display.md).
        const hidden=!run?.objects||!!owner.isBackgroundCalculation;
        if(this.layer.hidden!==hidden)this.layer.hidden=hidden;
    }

    syncActOnePassage(owner) {
        if (!this.deps.actOnePassageAvailable(owner)) {
            this.actOnePassage?.remove();
            this.actOnePassage = null;
            return;
        }
        const wrap = this.layer?.parentElement;
        if (!wrap || this.actOnePassage) return;
        const button = this.deps.document.createElement('button');
        button.id = 'act-one-passage';
        button.type = 'button';
        button.textContent = this.deps._t('액트 {n}로 이동', { n: 2 });
        button.addEventListener('click', this.deps.enterActOnePassage);
        // 오브젝트 층과 독립적으로 배치해 전투 카메라가 움직여도 버튼을 고정한다.
        wrap.append(button);
        this.actOnePassage = button;
    }

    action(row) {
        if(relics[row.kind])return this.deps._t(relics[row.kind].action);
        if(['pot','crate'].includes(row.kind))return this.deps._t('부수기');
        return row.kind==='nest'?this.deps._t('건드리기'):this.deps._t('열기');
    }

    eventTip(row,owner) {
        if (!this.deps.actExplorationState.objects.isEvent(row)) return '';
        const run=owner.actExploration;
        const bell=row.kind==='bell' && run?.rooms && !run.source && !encounterRoll(row)?.unique;
        const detail=bell ? this.bellTip(row,owner) : this.incidentTip(row,owner);
        if (row.kind!=='ambush') return detail;
        return [this.deps._t('두 칸 안에 다가가면 전투가 시작됩니다.'),detail].filter(Boolean).join('\n');
    }

    incidentTip(row,owner) {
        const t=this.deps._t, groups=incidentGroups(row);
        const play=fieldPlay(row);
        const hint=play?.hint || fieldProcession(row)?.[1] || relics[row.kind]?.hint;
        return [hint && t(hint),!play && groups && t('적 출현 순서')+'  '+groups.join(' → '),
            this.waveHint(row),
            encounterTip(encounterRoll(row),t),prizeHint(encounterRoll(row),owner,t)].filter(Boolean).join('\n');
    }

    waveHint(row) {
        if (row.play || !fieldProcession(row)) return;
        if (row.kind==='forge') return this.deps._t('수호자 직전의 마지막 적을 냉기로 처치하면 수호자의 공격 강화가 사라집니다.');
        return this.deps._t('마지막 적을 쓰러뜨린 속성을 다음 선봉이 이어받습니다.');
    }

    bellTip(row,owner) {
        const t=this.deps._t,roll=encounterRoll(row);
        const play=fieldPlay(row);
        return [play && t(play.hint),t('다른 방의 적을 불러옵니다. 모두 쓰러뜨리면 전리품이 한꺼번에 떨어집니다.'),
            t('부를 적이 없으면 망자가 깨어납니다.'),encounterTip(roll,t),prizeHint(roll,owner,t)].filter(Boolean).join('\n');
    }

    // The tracks are still a proximity trigger. Only the name accepts hover / long press.
    ambushTip(owner,row,at) {
        if(!this.layer || !at)return;
        let node=this.buttons.get(row.id);
        if(!node) {
            node=this.deps.document.createElement('span');
            node.className='exploration-ambush-tip';
            node.dataset.tip=this.eventTip(row,owner);
            node.setAttribute('role','img');
            const name=encounterTitle(encounterRoll(row),this.deps._t(this.deps.actExplorationState.objects.name(row)),this.deps._t);
            node.setAttribute('aria-label',name+' '+node.dataset.tip);
            this.layer.appendChild(node);
            this.buttons.set(row.id,node);
        }
        this.positionButton(node,{x:Math.round(at.x)-54,y:Math.round(at.y)-33,width:108,height:32});
    }

    buttonSize(p) {
        return Math.max(30,p.tileW*(this.deps.stageActors.mobileArt ? .72 : .9));
    }

    button(owner,row,point,p,labelY) {
        if(!this.layer)return;
        let node=this.buttons.get(row.id);
        if(!node) {
            node=this.deps.document.createElement('button');node.type='button';node.className='exploration-object-action';
            node.dataset.objectId=row.id;
            const action=this.action(row);
            const name=encounterTitle(encounterRoll(row),this.deps._t(this.deps.actExplorationState.objects.name(row)),this.deps._t);
            const tip=this.eventTip(row,owner);
            if (tip) node.dataset.tip=tip;
            node.setAttribute('aria-label',`${name} ${action}`);
            const text=this.deps.document.createElement('span');text.textContent=`${name} ${action}`;node.appendChild(text);
            node.addEventListener('click',event=>{event.stopPropagation();this.deps.request(row.id);});
            const hot=on=>()=>{if(on)this.interaction.hovered=row.id;else if(this.interaction.hovered===row.id)this.interaction.hovered=null;};
            node.addEventListener('pointerenter',hot(true));node.addEventListener('focus',hot(true));
            node.addEventListener('pointerleave',hot(false));node.addEventListener('blur',hot(false));
            this.layer.appendChild(node);this.buttons.set(row.id,node);
        }
        const size=this.buttonSize(p),x=Math.round(point.x-size/2),y=Math.round(point.y+p.actorGroundOffsetY-size);
        this.positionButton(node, labelY===undefined ? {x,y,width:size,height:size} :
            {x:Math.round(point.x)-54,y:Math.round(labelY)-26,width:108,height:38});
        node.disabled=owner.combatHalted||owner.playerHp<=0||owner.moveTimer>0;
    }

    positionButton(node, { x, y, width, height }) {
        const style=`left:${x}px;top:${y}px;width:${width}px;height:${height}px`;
        if(node.dataset.bounds!==style){node.style.cssText=style;node.dataset.bounds=style;}
    }

    logObject(event) {
        if (event.detail.breach) {
            this.deps.addLog(this.deps._t('종소리를 따라 보스가 문을 부수고 들어왔습니다!'),'loot-unique',{noToast:true});
            return;
        }
        this.logEncounter(event);
    }

    logEncounter(event) {
        const {kind,name,objectKind}=event.detail;
        if(objectKind==='pot'||objectKind==='crate')return;
        const roll=encounterRoll({encounterRoll:event.detail.encounterRoll});
        if(roll?.unique) {
            if(kind==='spawn' && event.detail.wave>1)return;
            const t=this.deps._t, reward=uniqueSpoilText(roll,t);
            const label=kind==='spawn'?t(roll.name)+' / '+t(roll.special.rule):t('고유 사건 완료')+' / '+t(roll.name);
            this.deps.addLog(label+' / '+t('추가 전리품')+' '+reward,'loot-magic',{noToast:kind==='spawn'});
            return;
        }
        this.deps.addLog(kind==='spawn'?this.deps._t('{name}에서 몬스터가 나타났습니다.', { name }):this.deps._t('{name}의 전리품을 획득했습니다.', { name }),kind==='spawn'?'attack-monster':'loot-magic',{noToast:true});
    }

    install() {
        if(this.installed)return;
        this.deps.events.addEventListener('project-idle:exploration-object',this.onObject);
        this.installed=true;
    }

    dispose() {
        if(this.installed)this.deps.events.removeEventListener('project-idle:exploration-object',this.onObject);
        this.installed=false;
        this.layer?.remove();
        this.layer=undefined;
        this.lastRun=undefined;
        this.buttons.clear();
        this.actOnePassage?.remove();
        this.actOnePassage=null;
        this.pending=null;
        this.interaction.hovered=null;
    }
}

export function createExplorationObjectActions(deps) {
    const actions=new ExplorationObjectActions(deps);
    return {
        append:actions.append.bind(actions), flushButtons:actions.flushButtons.bind(actions),
        draw:actions.renderer.draw, drawLabels:actions.renderer.drawLabels, drawGround:actions.renderer.drawGround,
        install:actions.install.bind(actions), dispose:actions.dispose.bind(actions)
    };
}
