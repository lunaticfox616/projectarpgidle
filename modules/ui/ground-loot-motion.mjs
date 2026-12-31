// The marker stays on the pickup cell. Animate its child from the source projected by the same camera.
function flightPath(marker, point, serial) {
    const dx = point.x - parseFloat(marker.style.left), dy = point.y - parseFloat(marker.style.top);
    const distance = Math.hypot(dx, dy);
    const thread = marker.dataset.material === 'thread';
    const direction = serial % 2 ? 1 : -1;
    const bend = direction * (distance < 2 ? 11 + serial % 9 : 4 + serial % 8);
    const height = Math.min(86, 28 + distance * .32 + serial % 13);
    return Array.from({ length: 13 }, (_, index) => {
        const t = index / 12, arc = 4 * t * (1 - t);
        const flutter = thread ? Math.sin(t * Math.PI * 3) * 7 : 0;
        const x = dx * (1 - t) + bend * arc + flutter;
        const y = dy * (1 - t) - height * arc * (thread ? 1.24 - t * .76 : 1);
        return { offset: t, transform: `translate(${x}px,${y}px)` };
    });
}

function fly(flight, marker, point, { reduced, drop, ageMs = 0, serial }) {
    if (reduced) return { duration: 1, animations: [] };
    const duration = drop.flightMs + drop.flightSpreadMs;
    const timing = { duration, delay: -Math.min(duration, ageMs), fill: 'backwards' };
    const arc = flight.animate(flightPath(marker, point, serial), timing);
    const turn = marker.dataset.material === 'coin' ? 138 : 42;
    const spin = flight.firstElementChild.animate([
        { transform: `rotate(${serial % 2 ? turn : -turn}deg) scale(.68)` },
        { transform: 'rotate(0deg) scale(1)' }
    ], { ...timing, composite: 'add' });
    return { duration, animations: [arc, spin] };
}

const bounces = {
    heavy: [[0,0], [.12,-3], [.37,-5], [.76,0], [1,0]],
    coin: [[0,0], [.22,-10], [.49,0], [.64,-3], [.82,0], [1,0]],
    thread: [[0,0], [.45,-2], [1,0]],
    light: [[0,0], [.3,-7], [.72,0], [1,0]]
};

function landingPop(art, material) {
    const frames = bounces[material].map(([offset, y]) => ({ offset, translate: '0 ' + y + 'px' }));
    art.animate(frames, {duration: material === 'heavy' ? 206 : 312, easing: 'ease-out'});
}

export { fly, landingPop };
