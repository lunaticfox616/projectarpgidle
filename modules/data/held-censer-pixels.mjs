// Caps, open bells and the teeth of wheel censers use different outlines.
// The smoke socket sits inside the head, away from the grip and chain.
const crowns={
    urn:'KGK KYPYK KGRGCK KGBBGK KGGGK KCK',
    ember:'KYK KLGK KLYGGK KBRRBK KGRGCK KYGYK KGK',
    coil:'KRK KGGGK KYGPGYK KGCRCGK KGGGGGK KMYMK KCK',
    thorn:'KPK KGYGK KGLGGGK .KBRBK. KGBRBGK KGGGK KCK',
    candle:'Y KPK KGK KMMMK KGYGYGK KCGCK KCK',
    hanging:'KCK KMK KLYLK KGRRGK KBRRBK KGGGK KCK',
    spire:'KGK KGLGK KLPGK KBGCK KGC KGK',
    cup:'KGGGGGK KYGPGYK KCRBRCK KGBGK KCGCK KCK KGK',
    horn:'KYYYYYK KGLPLGK KGMGMGK .KGBGK. KGBGK KCK KGK',
    drum:'KMMGMMK KGYLYGK KMBBBMK KMPMPMK KMSMK KSK KGK',
    barbed:'KGK KGGGGGK KBLGLBK KRBGK KGBGK KCK KSK',
    stone:'KSSSK KMBMMMK KMDGDSK KSDYDSK KMRRRMK KMSSSMK KSSSK',
    loop:'KGGGK KGC.CGK KG.KPK.GK KC.GYG.CK KGKGGGKCK KGLGLGK KGGGK',
    chime:'KGGGK KGC.CGK KG.KYK.CK KC.KGK.GK KGKMRMKCK KYGGGYK KCYCK',
    iron:'KSSMK KMS.SMK KM.KPK.MK KS.KGK.SK KMKGGGKSK KMSMSMK KSMSK',
    gongs:'KGGGK KGC.CGK KGKRRRKCK KCRGYGRGK KCKRRRKCK KYGGGYK KCYCK',
    saw:'..K.K.K.. .KGYGGGK. KGMSRSMGK .GSKBKSG. KGMSRSMGK .KGYGGGK. ..K.K.K..',
    arc:'K...K...K .KMGYGMK. KGSKPRKSG KGRPRBRGK KGKBRPKSG .KMGYGMK. K...K...K',
    cog:'K.K.K KGYGYGK KGRBRBGK KGBKDKBGK KGRBRBGK KGYGYGK K.K.K',
    star:'..K.G.K.. .KMGYGMK. KGMKKKMGK GSM...MSG KGMKKKMGK .KMGYGMK. ..K.G.K..',
    sun:'K.KYK.K KGYGYGYGK KGRPRPRGK KGYRPRYGK KGRPRPRGK KGYGYGYGK K.KYK.K'
};
const shafts={
    wood:'KGK KWK KWK KCK KWK KWK KGK KWK KCK',
    iron:'KSK KWK KSK KWK KSK KSK KCK KMK KDK',
    gilt:'KYK KCK KWK KGK KWK KGK KWK KGK KCK',
    rings:'KSK KGGGK KWK KGK KWK KGGGK KWK KCK KGK',
    bone:'KSK KMSMK KCK KMK KSK KGK KWK KMK KSK',
    wheel:'KGK KCK KMK KWK KGK KCK'
};
const vessels={
    censer_t1:'amber urn wood',censer_t2:'sun ember wood',censer_t2_alt:'rose coil gilt',
    censer_t3:'ivory candle gilt',censer_t4:'amber urn iron',censer_t5:'fire coil wood',
    censer_t5_alt:'ivory thorn rings',censer_t6:'silver hanging bone',
    staff_t1:'amber spire wood',staff_t2:'sun spire gilt',staff_t2_alt:'jade cup wood',
    staff_t3:'blood barbed gilt',staff_t4:'amber cup gilt',staff_t5:'ice horn bone',
    staff_t5_alt:'silver drum bone',staff_t6:'silver horn gilt',
    bell_t1:'ash stone wood',bell_t2:'amber loop iron',bell_t3:'ivory chime wood',
    bell_t4:'sun chime gilt',bell_t5:'iron iron iron',bell_t6:'amber gongs bone',
    bell_t6_alt:'sun loop rings',saw_t3:'silver cog wheel',saw_t4:'sun sun wheel',
    saw_t5:'amber saw wheel',saw_t6:'ivory star wheel',saw_t6_alt:'storm arc wheel'
};
const relics={
    '3':'sun KCK KGK KSK KCK KSK KCK KSK KGGGK KGKYKGK KGBYRBGK KLYYLYYLK KGYRYGK KGPGK KCK',
    '9':'violet KPK KMK KSK KCK KSK KCK KMK KPRPK KRBKBRK KPRBPRBPK BRKPLPKRB KPRPRPK KMBMK KDK',
    '201':'fire KSGGGSK KMGMLMGK KCRPRPRCK KMRBRBRMK KCGGGGGCK KSGSGSK KWK KGK KWK KWK KCK KGK KWK KWK KGK KCK',
    '202':'silver KP KMG KMSMK KMSRSMK KSSRLSSK KLLLLLLLK KMSMSMK KCK KSK KSK KWK KSK KWK KSK KGK KDK',
    '127':'amber KSGSK KM..GK KM..GK KM..GK KGKCKGK KCGPGCK KMRYRMK KMPRRMK KMBBBCK KGMGMGK KSK',
    '128':'blood KYK KGK KCK KGK KCK KGK KCK KMYMK KGRRGK KMRYRMK KMRMK KMK KYK',
    '129':'fire KYK KGGGK KYRRRYK KGGYGYGGK KBBYPYBBK K..YLY..K KGLYYYLGK .KGYYYKG. KGGGK KCK KGK KCK',
    '175':'blood KGK KYGGK KLGMGLK KMSSSMK KRKGGGKRK KLKCCCKLK KRKGGGKRK .KGMGK. KCGCK',
    '176':'fire KGGGGGK KMC...CGK KC.KYK.CK KCKRPRKCK KMLYYYLK KGRRRRGK KGGGGGK KCK',
    '203':'aqua KYK KGK KMGYK KLMKMLK KGBRBCK KGLPLCK KGPRPGK KMSMSMK KGGGK KCK',
    '135':'violet .KL...K. .KSMMLK. .KMLMK.. KMPRPMK KMLPRPLMK KMSBBBSMK KSSMSMK KDDDK',
    bell:'violet KCK KYK KMSMK KLSRSCK KMLPLMK KSMMSMK KGK KMK KWK KGK KWK KSK KGK KDK',
    emberField:'fire KPK KLYGK KGLRLGK .KYRYK. KRGKGRK KGGGK KGK KCK KWK KCK KYK KWK KGK KWK KCK'
};

export function censerPixels(key) {
    if (relics[key]) {
        const [palette,...rows]=relics[key].split(' ');
        const chain=['3','9','127','128'].includes(key);
        return {palette,rows,chain,pitch:chain?2:2.85,gripY:chain?1.5:rows.length-2.5,smoke:chain?rows.length-4:4};
    }
    if (!vessels[key]) return null;
    const [palette,cap,shaft]=vessels[key].split(' ');
    return {palette,rows:(crowns[cap]+' '+shafts[shaft]).split(' '),pitch:3,smoke:3.5};
}
