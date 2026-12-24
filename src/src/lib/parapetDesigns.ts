/** Parapet Designs 01-07 (v17.18): own parametric interpretation of the
 * reference sheet Zeeshan shared 2026-12-24 — central raised panel, side
 * piers, grooved/slatted wings, wood/stone/gold + wall lights. Shared spec
 * so 2D (archParapet7Svg) and 3D (ThreeDPreview.buildParapet) agree. */
export interface Parapet7Spec {
  wing: string; pier: string; centreFrame: string; centre: string;
  accent: string; groove: string; coping: string; detail: string; light?: string;
}
export const PARAPET7: Record<string, Parapet7Spec> = {
  'parapet-design-01': { wing:'#F4F1EA', pier:'#3A3F47', centreFrame:'#3A3F47', centre:'#B5793B', accent:'#8A5A2B', groove:'#9AA0A8', coping:'#2F333A', detail:'wood-slits' },
  'parapet-design-02': { wing:'#EFE3D2', pier:'#E7D9C4', centreFrame:'#6B4A2F', centre:'#4A3423', accent:'#EFE3D2', groove:'#2E2A26', coping:'#5A3E28', detail:'slat-wings' },
  'parapet-design-03': { wing:'#D8DCE2', pier:'#B9BFC9', centreFrame:'#8E959F', centre:'#9C6633', accent:'#F3E3C2', groove:'#8E959F', coping:'#AEB5BF', detail:'arch-diamond' },
  'parapet-design-04': { wing:'#F6F3EC', pier:'#F6F3EC', centreFrame:'#22252B', centre:'#17191E', accent:'#C9A24B', groove:'#3A3F47', coping:'#22252B', detail:'gold-tree' },
  'parapet-design-05': { wing:'#E9DFCE', pier:'#DCCDB4', centreFrame:'#CBB894', centre:'#9A8B76', accent:'#6E6152', groove:'#B7A888', coping:'#D8C8AC', detail:'stone-centre' },
  'parapet-design-06': { wing:'#F3EDE0', pier:'#33373E', centreFrame:'#F3EDE0', centre:'#A9743A', accent:'#22252B', groove:'#22252B', coping:'#E4DAC6', detail:'wood-slat-centre' },
  'parapet-design-07': { wing:'#F4EFE4', pier:'#3A3F47', centreFrame:'#3A3F47', centre:'#2E3238', accent:'#C9A24B', groove:'#9AA0A8', coping:'#C9A24B', detail:'gold-bars' },
};
export const isParapet7 = (s: string) => s in PARAPET7;

/** v17.19 colour controls: user overrides per part, shared 2D+3D. */
export interface ParapetColors { wing?: string; centre?: string; pier?: string; accent?: string; coping?: string; light?: string; }
export const PARAPET_COLOR_KEYS = ['wing','centre','pier','accent','coping','light'] as const;
export const PARAPET_COMBOS: Array<{name:string; colors:Required<ParapetColors>}> = [
 {name:'Charcoal + Gold',colors:{wing:'#F4EFE4',centre:'#2E3238',pier:'#3A3F47',accent:'#C9A24B',coping:'#C9A24B',light:'#FFD98A'}},
 {name:'White + Wood',colors:{wing:'#FFFFFF',centre:'#B5793B',pier:'#3A3F47',accent:'#8A5A2B',coping:'#2F333A',light:'#FFE0A3'}},
 {name:'Beige + Stone',colors:{wing:'#E9DFCE',centre:'#9A8B76',pier:'#DCCDB4',accent:'#6E6152',coping:'#D8C8AC',light:'#FFD98A'}},
 {name:'Grey + Black',colors:{wing:'#D8DCE2',centre:'#22252B',pier:'#4A5058',accent:'#9AA0A8',coping:'#17191E',light:'#DCEBFF'}},
];
export function shadeHex(hex:string,amt:number):string{
 const m=/^#?([0-9a-f]{6})$/i.exec(hex||''); if(!m) return hex;
 const n=parseInt(m[1],16); const f=(v:number)=>Math.max(0,Math.min(255,Math.round(amt<0?v*(1+amt):v+(255-v)*amt)));
 return '#'+[f(n>>16),f((n>>8)&255),f(n&255)].map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
}
export function sanitizeParapetColors(raw:unknown):ParapetColors{
 if(!raw||typeof raw!=='object') return {}; const o=raw as Record<string,unknown>; const out:ParapetColors={};
 for(const k of PARAPET_COLOR_KEYS){const v=o[k]; if(typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)) out[k]=v.toUpperCase();}
 return out;
}
export function resolveParapet7(style:string,colors?:ParapetColors):Parapet7Spec|null{
 const base=PARAPET7[style]; if(!base) return null; const c=sanitizeParapetColors(colors);
 return {...base,...c,light:c.light??'#FFD98A',
  centreFrame:c.centre?shadeHex(c.centre,-0.18):base.centreFrame,
  groove:c.wing?shadeHex(c.wing,-0.38):base.groove};
}
export function parapetColorValue(style:string,colors:ParapetColors|undefined,key:keyof ParapetColors):string{
 const s=resolveParapet7(style,colors); return s?String(s[key]??'#FFD98A'):'#FFFFFF';
}
