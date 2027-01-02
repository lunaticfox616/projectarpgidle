// Native upright combat sprites, indexed by the inventory art key. The dots
// on a row are transparent. Each row is centred on the tang by the renderer.
const edges={
    blunt:'..KMK .KMSK .KMSK KMSDK KMSDK KMSDK KMSDK KMSDK KMSDK KMSDK KMSDK KSSDK KSSDK',
    curved:'...KL ..KMK ..KMD .KLMK .KMSK KMMBK KMRBK KMSBK KMSBK KMSBK KMSBK KMSBK KSSBK',
    broad:'K KLK KMSDK KLMSK KMRBK KMRBK KMRBK KMRBK KMRBK KMRBK KMMDK KLRLK KSDDK',
    hew:'....K ..KLM .KLMS KLMRK KMRBK KMRBK KMRBK KMRBK KMRBK KLMBK KMRBK KLLMK KSSDK',
    ruin:'K KLK KLMRK KLMRBDK KMPBRDK KMRBRDK KLRBRDK KMRBRLK KMRBRDK KLMBRMK KMLPLMK KMLSLMK KMSRSDK',
    long:'K KMK KLM KLR KMR KMR KMR KMR KMR KMR KMR KMR KSR',
    lancet:'K KLK KLB KMR KMB KMB KMB KMB KMB KLB KMP KMR KMB KMB KSD',
    wind:'K KLK KMR KMB KMB KMB KMB KMB KMB KMB KLP KMR KLB KMB KSB',
    spine:'K KLK KMPBK KLRBK KMRBK KMRBK KMRBK KMPBK KMRBK KMRBK KSBDK KSBDK KDK',
    halo:'K KLK KLPBK KLPBRDK KMPDRDK KMRDRDK KMRDRDK KLMDMLK KMRPRDK KMLPLMK KMRPRDK KMRDRDK KMSRSDK',
    flat:'K KLMRK KLMMBBK KLMSBBK KMRSDDK KMRSDDK KMRSDDK KMRSDDK KMRSDDK KLRSDDK KMRSDDK KLSMMDK KSSSSDK',
    rune:'K KLK KMPMK KMRBRDK KMRBRDK KMPDLRK KMLPLDK KMRPRDK KMRBRDK KMRBRDK KLRBRDK KMRBRDK KSSSSDK',
    gilded:'K KYK KLYCK KLPCK KYRCK KYRCK KYPCK KLRCK KYRCK KLPCK KLRYK KYPCK KCK',
    thorn:'K KLK KMR KMRBK KLSBK KRB KMB KLRBK KMRBK .KR KMR KMRBK KRBK. KMSDK KDK',
    hook:'...KK .KLPM KLMRK KMRBK KMRBK KMB KMB KMB KLB KMB KMB KMB KMRBK KMRBK KSDDK',
    twin:'K KLK KMPBK KMDLK KMDSL KMRBK KMRBK KMRBK KMPSK KMRBK KMRBK KMRBK KMRBK KLPSK KSDK.',
    thornwood:'K KLK .KM .KL .KB KMK KRB KMB KMB KMB KMB KSB KSB',
    night:'K KPK KRB KBD KBD KBD KRD KBD KBD KBD KRD KBD KBD KRD KDD',
    comet:'K KPK KLPBK KMPBK KPRBK KRB KRB KRB KPB KRB KRB KRB KRB KMB KMB',
    ivory:'K KLM KLM KLM KLK KLM KLM KLM KLM KLM KLM KLM KMK KLM KMK',
    // Short blades and daggers
    short:'K KLK KMRBK KMRBK KMRBK KMRBK KMPSK KMSBK',
    needle:'K KPK KLB KMR KMR KMB KMB KMB KMB',
    leaf:'K KLK KMPBK KMRBK KMRBK KMSBK KMB KSD',
    spike:'K KPK KLB KMR KMR KMB KLB KMP KSDK.',
    fang:'...KP ..KLK ..KPK .KLBK .KMRK KMBD. KMB KMB KSD',
    saber:'....P ...PK ...LK ..KPK .KPRK KLRBK KYRBK KRGBK KCB',
    kris:'...KK ..KPR ..KRD .KRK. KPR.. KRPK. .KRBK KMRBK KBD',
    knife:'K KLK KMB KMB KLB KMB KMB',
    scar:'K KLK KMPBK KMDLK KPRBK KMDLK KPRBK KMSDK',
    sickle:'....K ..KLP .KLMD KMK.. KMR.. KMRK. .KMRK KMB KSB'
};
const guards={
    wing:'..K.KDK.K.. .KLKMSMKMK. KMSMLPLMSDK KS.KMRDM.KK',
    cross:'KSK KMLLLMLMK KSSMBDDDK',
    flat:'KLMMMMMMK KSSSSDDDK',
    claw:'K..KSK..K KMKLMLKMK .KSLRLSK. KDDD.',
    halo:'..K...K.. .KLKMKLK. KMLLPLLMK KS.KRK.SK KDK',
    dark:'KDK KMSSRDDDK KDD',
    scale:'KSK KLMMK .KMLPLMK. KMSSMSSDK',
    bead:'KPK KLYLGYK KCK',
    crown:'K...K...K KYK.L.KYK KGLYPYLGK KC.KGK.CK',
    plain:'KMSDK KDD',
    quill:'K...K ..KYKYK KLYPYGK KCK',
    horn:'K.K.K KLMLK KSSDK',
    spur:'..KSK KLYMGKC KC..K..',
    silver:'KSK KLMMLMK KSK'
};
const hilts={
    iron:'KSK KWK KSK KMK KDK',
    stud:'KSK KWK KSK KPK K',
    gold:'KCK KWK KGK KWK KYK',
    wrap:'KWK KCK KWK KCK KSK',
    long:'KSK KWK KWK KSK KWK KPK K',
    thin:'KSK KDK KMK KD.',
    jewel:'KDK KSK KPK K',
    bone:'KMK KSK KDK KYK K'
};
const great={
    '0':'sun gilded crown gold','6':'wine spine wing stud',
    a09_short_01:'slate blunt plain wrap',a10_short_02:'iron curved dark wrap',
    e01_broad:'steel broad silver iron',e06_short:'ice hew flat iron',
    e08_short:'frost ruin claw jewel',e10_zweihander:'steel spine cross stud',
    a05_slim_01:'night long plain long',a06_slim_02:'jade thornwood flat wrap',
    a07_slim_03:'silver long silver thin',e03_slim:'storm wind scale jewel',
    e04_slim:'ice hook claw iron',e09_zweihander:'night lancet halo long',
    e11_zweihander:'prism halo halo stud',e05_short:'iron flat flat iron',
    a03_broad_03:'ash long dark wrap',e02_broad:'slate rune scale stud',
    '191':'sun long bead gold','192':'night thorn dark iron','048':'silver lancet silver jewel',
    '054':'blood thorn spur wrap','058':'storm comet bead gold','068':'ivory halo scale bone',
    '075':'ash twin claw wrap','077':'frost comet halo jewel','087':'storm curved flat gold',
    '091':'rose ivory dark long','110':'ivory long bead wrap','214':'amber twin spur gold',
    '215':'ash flat dark wrap','274':'ice lancet dark gold','277':'blood night flat thin',
    '280':'jade comet flat wrap','283':'sun ivory cross gold','139':'amber spine claw gold',
    '183':'storm hook silver jewel','188':'violet broad cross iron'
};
const short={
    '1':'sun saber quill gold','7':'violet kris spur jewel',
    e14_basic:'slate short flat wrap',e12_basic:'ice short flat iron',
    e20_dagger:'steel leaf horn wrap',e15_basic:'silver fang cross iron',
    e16_pointed:'iron needle horn wrap',e24_curved:'jade leaf claw thin',
    e26_curved:'night needle flat jewel',e17_pointed:'frost spike scale iron',
    e19_pointed:'ice needle plain iron',e18_pointed:'slate needle claw stud',
    e25_curved:'silver leaf horn iron','193':'night short plain wrap','194':'amber hew horn wrap',
    '036':'blood scar flat gold','044':'ivory fang bead gold','085':'iron knife dark thin',
    '204':'blood spike dark jewel','206':'violet sickle silver stud','248':'silver needle silver jewel',
    '156':'jade spike bead gold','130':'ivory sickle claw thin'
};
const heavy={
    'fallen-fruit':['blood','.......Y. ......GYK ...K.KYMK .KKGKGYLK KKCKRPLYK ..KGRPGMK ..KCKGYMK ..KWK.KYK ..KWK..MK ..KGK..K. ..KWK.... ..KWK.... ..KCK.... ..KGK.... ..KWK.... ..KWK.... ..KGK.... ..KCK.... ..KWK.... ..KGK.... ..KYK....'],
    forge:['amber','KCK KKGGYGGKK KMYMGMLMK KMSGPGMSK KMSGYGMSK KMGLGLGMK KKCGGGCKK KSK KGK KWK KWK KGK KWK KWK KWK KCK KWK KWK KGK KYK K']
};

export function bladePixels(stance,key) {
    if (heavy[key]) {
        const [palette,rows]=heavy[key];
        return {palette,rows:rows.split(' '),gripX:key==='forge'?5:3,pitch:3};
    }
    const large=stance==='greatsword';
    const recipe=(large?great:short)[key];
    if (!recipe) return null;
    const [palette,edge,guard,hilt]=recipe.split(' ');
    const rows=[edges[edge],guards[guard],hilts[hilt]].join(' ').split(' ');
    return {palette,rows,pitch:large?3:2.25};
}
