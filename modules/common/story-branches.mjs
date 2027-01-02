// Preserve the chosen plant even when the player breaks the three knots out of order.
export function branchColor(board,slot) {
    const colors=board.cells.filter(Boolean);
    if (board.focus && !colors.slice(0,3).includes(board.focus)) colors.unshift(board.focus);
    return colors[slot%colors.length];
}
