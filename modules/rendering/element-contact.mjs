// A short burst in enemy-local space. Only the first few direct hits per frame use this pass.
function facet(ctx, x, y, length, width) {
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+length*.27,y-width);
    ctx.lineTo(x+length,y);
    ctx.lineTo(x+length*.21,y+width*.68);
    ctx.closePath();
    ctx.fill();
}

// A bell strike, in target-local space. Two lips open at the point of impact,
// then thirteen chips outrun the rim. No new entities or combat timers.
export function requiemContact(ctx, age, mild) {
    const t = Math.min(1, age / 260), fade = 1 - t * t;
    const spread = 1 - (1 - t) ** 3;
    ctx.globalAlpha *= fade;
    ctx.rotate(-.14);
    const radius = (mild ? 21 : 44) + spread * (mild ? 23 : 62);
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.fillStyle = '#fac369';
        ctx.strokeStyle = '#9c4b19';
        ctx.lineWidth = 2 * fade;
        ctx.beginPath();
        ctx.moveTo(radius * .45, -radius * .8);
        ctx.quadraticCurveTo(radius * 1.12, 0, radius * .41, radius * .61);
        ctx.quadraticCurveTo(radius * (1.44 - t * .31), 0, radius * .45, -radius * .8);
        ctx.stroke();
        ctx.fill();
        ctx.fillStyle = '#fff6cc';
        facet(ctx, 0, 0, (1 - t) * radius * 1.6, 3 * fade);
        ctx.restore();
    }
    if (!mild) requiemChips(ctx, spread, fade);
    ctx.rotate(-Math.PI / 2);
    const height = Math.max(0, 1 - age / 200) * (mild ? 44 : 100);
    ctx.fillStyle = '#ef9d49';
    facet(ctx, -height * .43, 0, height * 1.6, height * .16);
    ctx.fillStyle = '#fffbe5';
    facet(ctx, -height * .54, 0, height * 1.8, height * .08);
}

function requiemChips(ctx, spread, fade) {
    for (let i=0; i<13; i++) {
        ctx.rotate(Math.PI * 2 / 13);
        const x = 34 + spread * (43 + (i * 17) % 46);
        ctx.fillStyle = i % 2 ? '#fff6cc' : '#edac55';
        facet(ctx, x, 0, (i % 3 + 1) * 7 * fade, 2.5 * fade);
    }
}

function physical(ctx, t, color) {
    for (let i=-2; i<=2; i++) {
        ctx.save();
        ctx.rotate(i*.56-.19);
        const dx = t*(i%2 ? 23 : 38), length = (i ? 24 : 49)*(1-t);
        ctx.fillStyle = color.c2;
        facet(ctx,dx,0,length,4);
        ctx.fillStyle = color.c1;
        facet(ctx,dx,0,length*.78,2);
        ctx.restore();
    }
}

function fire(ctx, t, color) {
    for (let i=-2; i<=2; i++) {
        const x = i*(3+t*8), y = 6-t*(i%2 ? 22 : 39);
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(-1.52+i*.24);
        ctx.fillStyle = color.c2;
        facet(ctx,0,0,(i ? 23 : 42)*(1-t),7);
        ctx.fillStyle = color.c1;
        facet(ctx,0,0,(i ? 17 : 33)*(1-t),4);
        ctx.fillRect(18+t*10,-4,3,3);
        ctx.restore();
    }
}

function frost(ctx, t, color) {
    for (let i=0;i<7;i++) {
        ctx.rotate(Math.PI*2/7);
        const x=6+(i%2 ? 22:35)*t;
        ctx.fillStyle = color.c2;
        facet(ctx,x,0,22-9*t,6-2*t);
        ctx.fillStyle = color.c1;
        facet(ctx,x+1,-2,20-9*t,2);
    }
}

function lightning(ctx, t, color) {
    ctx.rotate(-1.32);
    for (let i=0;i<4;i++) {
        ctx.rotate(Math.PI*.50);
        const x=13+t*31;
        ctx.beginPath();
        ctx.moveTo(0,0);
        ctx.lineTo(x*.5,6);
        ctx.lineTo(x*.4,-3);
        ctx.lineTo(x*1.25,3);
        ctx.strokeStyle=color.c2;
        ctx.lineWidth=5;
        ctx.stroke();
        ctx.strokeStyle=color.c1;
        ctx.lineWidth=2;
        ctx.stroke();
    }
}

function chaos(ctx, t, color) {
    ctx.rotate(1.93);
    const size = Math.sin(.35+2.76*t);
    ctx.fillStyle=color.c2;
    facet(ctx,-39*size,0,78*size,10);
    ctx.fillStyle=color.c3;
    facet(ctx,-36*size,0,68*size,7);
    ctx.rotate(t*2.8);
    for(let i=0;i<3;i++) {
        ctx.rotate(2*Math.PI/3);
        ctx.fillStyle=color.c1;
        facet(ctx,17+t*15,0,13,3);
    }
}

const bursts = { fire, cold:frost, light:lightning, chaos, phys:physical };
export function elementContact(ctx, element, age, direction, spec) {
    const color = spec.colors[element] || spec.colors.phys;
    const t = age/225;
    ctx.save();
    ctx.globalAlpha *= Math.min(1,(1-t)*1.9);
    // Let the leading edge pass the silhouette and the number at its centre.
    const radius = Math.min(1.85, Math.max(1.12, spec.height / 62));
    const s = radius * (spec.strong ? 1.16 : 1) * (.78+.22*Math.min(1,age/36));
    ctx.scale(s,s);
    ctx.save();
    ctx.rotate(direction);
    (bursts[element] || physical)(ctx, t, color);
    ctx.restore();
    // Two short arcs peel off the contact, leaving the body clear on recovery.
    for (const side of [-1,1]) {
        ctx.save();
        ctx.rotate(direction + side*(1.1+.64*t));
        ctx.beginPath();
        ctx.arc(0,0,17+32*(1-(1-t)**3),-.54*(1-t),.56*(1-t));
        ctx.strokeStyle=color.c1;
        ctx.lineWidth=2.6*(1-t);
        ctx.stroke();
        ctx.restore();
    }
    if (age<93) {
        const core=1-age/93;
        ctx.rotate(direction-.5);
        ctx.fillStyle=color.c1;
        facet(ctx,-19*core,0,50*core,5);
        ctx.rotate(Math.PI*.5);
        facet(ctx,-12*core,0,32*core,3);
    }
    ctx.restore();
}
