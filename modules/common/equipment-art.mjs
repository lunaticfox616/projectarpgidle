/** Inventory, inspected equipment and in-hand art use exactly the same variant.
 * Only a catalog entry can supply a URL, never text supplied by a save. */
export function equipmentArt(grid, item, baseId = item?.baseId) {
    if (!grid || !item) return '';
    if ((item.rarity || item.type) === 'unique' && Object.hasOwn(grid.uniqueAssets,item.name)) {
        return grid.uniqueAssets[item.name];
    }
    return Object.hasOwn(grid.baseAssets,baseId) ? grid.baseAssets[baseId] : '';
}
