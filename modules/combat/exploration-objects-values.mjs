import { optionalIncidents, relics } from '../data/field-incidents.mjs';
export const events=['sealed','ambush',...optionalIncidents];
export const kinds=['chest','pot','crate',...events];
export const warningMs=Object.freeze({sealed:900,nest:900,ambush:1200,
    ...Object.fromEntries(Object.entries(relics).map(([key,row])=>[key,row.delay]))});
export const labels={chest:'보급 상자',pot:'낡은 항아리',crate:'목재 상자',sealed:'봉인된 보물함',nest:'알집',ambush:'매복 흔적',
    ...Object.fromEntries(Object.entries(relics).map(([key,row])=>[key,row.name]))};
