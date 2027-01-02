// Top nock to grip. The lower limb mirrors the upper unless separately drawn.
// The string is a separate moving line attached to both nocks.
const bows={
    '2':'sun KY. .YGY. ..KPG ...KYG ....KGG ...KGY ..KGK ...KYL',
    '8':'violet KP .KRK ..KM .KPRK ..KBD ...KRK ....KPK ...KD',
    'base-hunting_shortbow':'amber KG .KG ..KC ...KWC ....KG ....KYG .....KW .....KCK',
    'base-windlash_bow':'ice KM .KLM ..KMR ...KMK ...KRK ..KMP ..KLG ...KSG',
    'base-needle_recurve':'ivory KY KCG .KM ..KL ...KG ....KY ....KWC ...KGC',
    'base-stormbolt_launcher':'blood KL .KGR ..KGM ...KLB ....KSR ....KRG ...KMR ...KGG',
    'base-seeker_railgun':'blood KG .KYL ..KRB ...KRK ....KW ....KGK .....KBL ....KMR',
    'base-starfall_ballista':'storm KG .KML ..KMP ...KRR ....KGK ...KMB ...KRG ..KMY',
    'base-tempest_volley':'ice KMK .KLY ..KSK ...KMS ....KGR ...KMS ..KRG ..KMY',
    'base-meteor_repeater':'storm KL .KM ..KGR ...KRP ....KRK ....KMR ...KGS ...KLM',
    'base-hunting_longbow':'amber KG .KYG ..KC ...KC ...KRG ....KG ....KGC ....KWC ....KGK ...KMC',
    'base-hawk_longbow':'silver KY .KGG ..KMS ...KLM ....KML .....KSS .....KGG ....KS ....KM ...KGC',
    'base-skyhunter_longbow':'ice KP .KMR ..KPR ...KBB ....KMS .....KLM .....KMR .....KGB ....KMR ...KMC',
    '195':'jade KP. KPRR .KKMB ...KRB ....KSK .....KB .....KM .....KSK',
    '196':'storm KG. KPPM .KLRB ...KMD ....KLM .....KRS .....KS .....KMR',
    '061':'ivory KG .KLM ..KSG ...K .KPCK ...KLG ....KG ....KMC',
    '063':'amber KG .KW ..KG ..KW ...KYC ....KGC ....KW ...KG',
    '078':'storm KM KMLK .KSR ..KRB ...KMS ..KML ..KRG ..KMC',
    '079':'wine KS .KMS ..KDB ...KSR ...KBR ..KSS ..KRK ..KMC',
    fishing:'aqua KY KYG .KGC ..KBR ...KPR ....KLM ....KLG ...KGC'
};
const crossbows={
    '062':'amber .......KK.. ......KMGK. .....KMSK.. ....KGK.... ...KMCKMMMK KMWGGGGYGGK ..KWCMSKK.. .KGK.KMK... KWK...KGK.. .......KK..',
    '225':'iron ......KK... .....KMMK.. .....KMMK.. ....KLSK... ...KGMMLLLK KSSRGYGGGGK ..KCMBSKK.. ..KWK.KMS.. .KGK...KMMK KWK.....KK.',
    '240':'ivory .......KGK. ......KGC.. .....KLG... ....KLY.... ....KGMSSSK KGGGGRGYGGK ...KMCSKK.. ..KWC.KLM.. .KCK...KLMK KGK.....KYK'
};

export const isHeldCrossbow = key => Object.hasOwn(crossbows,key);

export function bowPixels(key) {
    if (isHeldCrossbow(key)) {
        const [palette,...rows]=crossbows[key].split(' ');
        return {palette,rows,pitch:2.9,gripX:4.5,gripY:6};
    }
    if (!bows[key]) return null;
    const [palette,...limb]=bows[key].split(' ');
    const middle=limb.at(-1), gripX=middle.indexOf('K')+1.5;
    const grip='.'.repeat(middle.indexOf('K'))+'KWK';
    const rows=[...limb,grip,...limb.reverse()];
    return {palette,rows,gripX,gripY:limb.length+.5,string:true,left:true,pitch:limb.length===10?2.95:1.95};
}
