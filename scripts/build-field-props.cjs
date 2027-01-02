// Author in whole dots, never rebuild this sheet on a combat frame.
// node scripts/build-field-props.cjs
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { encodePng } = require('./lib/png.cjs');

const ink = {
    k:'211824', d:'39232b', b:'5c3330', c:'8d4e35', t:'bd7650', a:'eaa965', h:'ffda93',
    v:'3f3348', p:'65536a', l:'9d8492', i:'dac1af', w:'fff1d3',
    m:'364135', g:'75773c', y:'bdad50', f:'fae785',
    r:'8f302e', e:'db522b', o:'ff932c', u:'ffd34a', s:'fff7a9',
    n:'171932', j:'2d3461', q:'425093', x:'587dc1', z:'85d5f2', W:'e2fcff',
    D:'14334d', G:'256074', T:'419a9f', A:'71e4cb', H:'c4ffde',
    V:'452653', P:'723f88', L:'ac6aba', I:'efaff4', B:'fcdefa',
    M:'681e38', R:'bb3950', F:'f4796b'
};
const rgba=Object.fromEntries(Object.entries(ink).map(([key,s])=>[key,[...Buffer.from(s,'hex'),255]]));

// Rooted bough with three buds. The unique variant keeps its closed reliquary.
const hollow = [
'             f',
'           hhaw     yf',
'     fy  g yfg    yfg',
'    hfyg  ygct  ygym',
'    gymg   cb  atcyy',
'       at  cbcac  mg',
'  yy   btaacbcb',
'  fyg   btctcb  gg  yf',
'    yg  bctcb   yyyfg',
'      a  tact ttyym',
'       tctacacb',
'        bctcc',
'         tahb',
'         acdb',
'        atctcb',
'      atactbcta',
'    gytccctcbctcbgy',
'  gytcbtatcbcbbccagym',
' attbbtcbdbctttcbdctccb',
'ccbdccbbd  bbcctc  bbtccb'
];
const lid = [
'     aahhhhhhhhhaaa',
'   ahhaaccccccccaahha',
'  atccctaaaaaaaaatccca',
'  cttttcccccccccctttaab',
'   bctbccbctcbbctcbcb',
'   dcdbbddbbdkkbdccbb',
'   tcDjjjjjjjjjjjkctb',
'  ctbjGjTjHHHHjjGjkcc',
'  atdjGTGHHHHHHGTGkct',
'  tcdGTGTHHHHHHTTGbct',
'  tcdTATGTHHHHTATGdct',
'  cbdTATTTGGGTATATdbc',
'  tcbGTAATTTTTTAAGbct',
' ctcbGTTAAAHAAATTGbdct',
' atbdDGTTAAAAATTGDdbbca',
'cactcbDDDDGGGDDDDbbtctc',
' tcbbctcccbbbbcctatcbcca',
'ccbbtcctaaattattcbbbtcccct',
'  bdbbcbbccccbbdbbbddb'
];
const sap = [
'             euuhh',
'         t  oushuu',
'    ahhhuutouuutt  ouhh',
'   toooocuccbcccouuuuta',
'      tccatcbcttcuootb',
'         cctabb  ctt',
'           vtab',
'          pihip',
'         piwtp',
'        pitcp',
'        ihtcb',
'        tctabcu',
'       pticatcou',
'       ihpcctbeo',
'       itpbctb o',
'      pihbccc  u',
'      ithcbb  usu',
'     tiaibbt cuhuuc',
'    aiccbbcccbattb',
'   ticctcbaacbctcb',
' aatcctbcttcccccbbt',
'tccbbdbaacbbbbddbbcc',
'  bddbbccbbb  ddbb'
];
const conduit = [
'     ii',
'    ihii',
'   awhtip',
'   ihtiip  a',
'   piiibtahta',
'   piccbaaccctt',
'    tcctcbbtcccct',
'    bccbbbdcaathha',
'    tcbbtbddbtccoct',
'    itbctc   cdooc',
'   aicbctp     eu',
'   ticcbd      ou',
'   tihcb       us',
'  ticbctc   catuuuttc',
'  ittbatc  atsussuooat',
' ttcbcttc  taauuuuaact',
'atcbatbbtc  ctcbocctb',
'ccbbccbbdtt babboutcb',
'  dbbbdddccbbbbutbbbc',
'  b  bbbdddbbbooobbdcc'
];
const silk = [
'                    t',
'           t       at',
'      a    cc   taat',
'     ct   cttcccttb',
'     tc  tcbbiwwiic',
'     cttccbiwwwwwii',
'      btbiiiwiiwwiil',
'      tbiwiiiiiwiliip',
'     cbiiilliwiilPllp',
'   ttbiwilliwiilILlip',
'  atcbiliiwiiilLPlip',
'  cbdiilwiilllPLiilp',
'  cbliliilliLPliliip',
'   cblilillLliiiilp',
'  atcpliiiiiilllpbc',
' ctcbclllliillppbcctta',
'atbbctccpppppbbcctctcb',
'cbbcbbctttttcttcbbcbccbt',
'  bbbdbccccbbbdbdddb'
];
const hatch = [
'                    t',
'          t        at',
'       a  cc    taat',
'      ct  cttcccttb',
'      tc tcb    ip',
'     tttccp  l  iip',
'      btbip  p  wlip',
'     cbbiip    illip',
'  t tbiwipV   Vilip',
'  atbiiilVPPPPVplip',
'  tbiwlipVPLLPVpliip',
'  cbiilpVPLILPPVpliip',
'  cbwilpVPBIIILPVpliip',
'  ctiilplLIBBIILpliilic',
' itcpliilpIIIIIplliiltcta',
'liiccpliiillillliilipctcb',
' iptbbppliiiiiillppbcttcc',
'plcbccbtcclllppccttcbccbcl',
' bbbddbbbccccbbbdbdddb'
];
const knot=['  L',' IBP',' L L',' LPL','PL LP','I P I','LLPLL'];
const drop=['  u','  uo',' ouo','ousuo','uusuoe','ouuooe',' eooe'];
const thread=['  a','  t',' ILP','LBILP','PLLII','ILLLP',' PIL','  t','  h'];
const nest=[
'      hoo',
'     hsuuo  ouu',
'    huouuoe ousuo',
'    uuuoooeouuuuo',
'   touooereuuuoeoe',
'  cbtooooreooeoooe',
'  bbrooerrboeoeeer tc',
'   bcrerrbcreerrrcccb',
'  tabbcttbbcbcttctbb',
' ctcbccccttttcccbcttc',
'tccbbdbcccbbcccbbddbc',
' bd  bbbddddbdbbb'
];
const tracks=[
'     i        ai',
'    at   e   at  t',
'   atb  u  etcb  u',
' cacb  o  otcb  ec',
'cbbdbco ceccbbboct',
'  btcbecrbbbcbrbd',
'  edd bdd rebb b'
];
const sealed=[
'   ahtaaaaaaaaaht',
'  hacbbbbbbbbbacat',
'  tabtctttctccaabt',
' actbcttccccccbtbc',
' ttabcbbbcbbbcbabt',
' ctptlllllllllptac',
' avplvppRRRvpvplvat',
' tpbvddRFFRRddbvpt',
' ctpvbbRFRMRdbpbtc',
' ctpbcbMRRMbcbpbtc',
' ctpbbbMMMRbbbpbtc',
' ctplvMRkMRbbblptc',
' atttttbccctttttat',
' bbddbdddddddbbdbb'
];
const bell=[
'    tt      t',
'  ttaaaaaaaatccc',
'  thttttttcccttc',
'  cccbbcccbbdbbb',
'   tcbb    ta',
'  RFFMr   cact',
' MRRMRb  tahaac',
' MMctb  tatoattc',
' R tcb  aatttatb',
'R  tcb  atctcatb',
'   tcb  tcccbctb',
'   tcb  tcccbctbc',
'   tcb chtaattatcc',
'   tcb bccccccbcbb',
'   tcb  ddddddddd',
'   tcb',
'   tcb',
'  attcb',
' ptcbccb     lpp',
'liipvvllp  llpllv',
'vpvvpppvvlpvvvpvvv'
];
const mirror=[
'           il',
'         iwp',
'       liwlT',
'      ilipAG',
'     ilpGHTG',
'    ilpGHTGD',
'    ilGATGD T',
'   lipATDGGGT',
'   liGTDGTTAH',
'   lpGGGTAHAW',
'   ipGGTAHAH',
'   ipGTAHATG  T',
'   plGHAATG  TA',
'    ipATTGD THT',
'  l plTTGDTGAT',
' lip lpDDGTGTp',
'ipvvvpllpGGTvlip',
'ppvppvvvvvvppvpvv'
];
const silentBell=[
'    t       c',
'  ctcb  ctaatc',
'  cbcb tahaactt',
' ltcbtcccbccbcc',
' pccbctataaatttc',
'liipvvbbccbbcbllp',
'vpvvppvvdddpppvvv'
];
const fire=[
'          o',
'         ou',
'        euuo   o',
'     o  ouuo  oe',
'    oue ouuoeoo',
'    ouooouuuouo',
'    euuuusuouuoe',
'   eouussuusuooe',
'    ousssssuuoo',
];
const grate=[
'  liliillplpilllpp',
'  lplvvppvpvvplppv',
'   vpbeoreeoeblpv',
'   vlbroouuorblpv',
'   vpbboreoroepv',
'    vpvvpppvplvv',
'    llpppvvppplv',
'   vlppvvvvvpplv',
'  vlpv vvvv  vppv',
'pcpvveo  eroevvppl',
' vvbbbrvvverbbbbbv'
];
const frost=color=>({o:'T',e:'G',u:'A',s:'H',r:'D'})[color]||color;
const quenched=['            H','       H   HA G','      HH  HAT TH','     THATHHAATHHA','    THHHAAATTTAAG','    AAHHAHATTTTTG',...grate].map(r=>[...r].map(frost).join(''));
const embers=['       e   o',...grate.map(r=>r.replace(/[roeus]/g,'b'))];
const spent=grate.map(r=>r.replace(/[roeus]/g,'v'));

function drawCell(sheet,index,rows,base) {
    const width=Math.max(...rows.map(r=>r.length));
    const left=index%sheet.cols*32+Math.floor((32-width)/2);
    const top=Math.floor(index/sheet.cols)*32+base-rows.length;
    if (width>30 || rows.length>=base) throw Error('Cell overflow '+index);
    for (const outline of [true,false]) {
        rows.forEach((r,y)=>[...r].forEach((c,x)=>{
            if (c===' ') return;
            const at=(left+x+(top+y)*sheet.width)*4;
            if (!outline) return sheet.data.set(rgba[c],at);
            for (const step of [-1,1,-sheet.width,sheet.width]) sheet.data.set(rgba.k,at+4*step);
        }));
    }
}

function write(file,cols,rows,base) {
    const width=cols*32, height=Math.ceil(rows.length/cols)*32;
    const data=Buffer.alloc(width*height*4);
    rows.forEach((r,i)=>drawCell({width,cols,data},i,r,base));
    const out=path.resolve(__dirname,'..','assets',file);
    fs.writeFileSync(out,encodePng(width,height,data));
}

write('stage-story/story-shrines.png',3,[hollow,lid,knot,sap,conduit,drop,silk,hatch,thread],28);
write('objects/stage/field-relics.png',4,[nest,tracks,sealed,bell,mirror,[...fire,...grate],quenched,spent,
    silentBell,mirror.slice(-5),embers],28);
