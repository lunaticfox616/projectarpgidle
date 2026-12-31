// The filter preview and the floor share the same ink. Choose the more legible paper for dark custom inks.
function linearChannel(hex, start) {
    const n = parseInt(hex.slice(start, start + 2), 16) / 255;
    return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4;
}

export function applyLootInk(label, hex) {
    const light = .2126 * linearChannel(hex, 1) + .7152 * linearChannel(hex, 3) + .0722 * linearChannel(hex, 5);
    label.classList.add('has-loot-ink');
    label.classList.toggle('needs-light-paper', light < .179);
    label.style.setProperty('--loot-ink', hex);
}
