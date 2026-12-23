/**
 * Excel / Revit-style formula engine (own implementation, no deps).
 * Parameter table + safe formula evaluator + parametric window family
 * + constraints + auto schedule. Units: feet for PlotW/FloorH/WindowW/H,
 * inches for Slab/Parapet/Sill/Lintel/WallT, rupees for rates.
 */
export interface FormulaParam { name:string; label:string; unit:string; value:number; formula?:string; hint:string }
export interface FormulaState { params:FormulaParam[]; centre:boolean; equalSpacing:boolean; alignSill:boolean; resizeWindows:boolean }
export const FORMULA_KEY='facade-studio-pro:formula:v1';
export const DEFAULT_PARAMS:FormulaParam[]=[
 {name:'PlotW',label:'Plot width (front)',unit:'ft',value:30,hint:'Front elevation width'},
 {name:'Floors',label:'Upper floors (G+n)',unit:'nos',value:1,hint:'0 = G+0, max 5'},
 {name:'FloorH',label:'Floor clear height',unit:'ft',value:10,hint:'Floor to ceiling'},
 {name:'Slab',label:'Slab thickness',unit:'in',value:6,hint:'RCC slab band'},
 {name:'Parapet',label:'Parapet height',unit:'in',value:39,hint:'Above top slab'},
 {name:'WallT',label:'Wall thickness',unit:'in',value:9,hint:'External wall'},
 {name:'WindowW',label:'Window width',unit:'ft',value:5,hint:'Parametric family width'},
 {name:'WindowH',label:'Window height',unit:'ft',value:4,hint:'Parametric family height'},
 {name:'Sill',label:'Sill height',unit:'in',value:36,hint:'Above floor level'},
 {name:'Lintel',label:'Lintel height',unit:'in',value:84,formula:'=Sill+WindowH*12',hint:'Auto: sill + window height'},
 {name:'WindowRate',label:'Window rate',unit:'₹/sqft',value:650,hint:'Frame + glass + curtain'},
 {name:'WallRate',label:'Wall finish rate',unit:'₹/sqft',value:180,hint:'Plaster + paint / cladding avg'},
 {name:'Wastage',label:'Wastage',unit:'%',value:5,hint:'Material wastage'},
];
export function defaultFormulaState():FormulaState{return{params:DEFAULT_PARAMS.map(p=>({...p})),centre:true,equalSpacing:true,alignSill:true,resizeWindows:true}}
export function loadFormulaState():FormulaState{
 if(typeof window==='undefined')return defaultFormulaState();
 try{const raw=window.localStorage.getItem(FORMULA_KEY);if(!raw)return defaultFormulaState();
  const o=JSON.parse(raw) as Partial<FormulaState>;const d=defaultFormulaState();
  if(Array.isArray(o.params))for(const p of d.params){const f=o.params.find((x:FormulaParam)=>x.name===p.name);if(f){if(Number.isFinite(f.value))p.value=f.value;if(typeof f.formula==='string')p.formula=f.formula;else delete p.formula;}}
  return{params:d.params,centre:o.centre!==false,equalSpacing:o.equalSpacing!==false,alignSill:o.alignSill!==false,resizeWindows:o.resizeWindows!==false};
 }catch{return defaultFormulaState()}
}
export function saveFormulaState(s:FormulaState){try{window.localStorage.setItem(FORMULA_KEY,JSON.stringify(s))}catch{/*session only*/}}

/* ---------- safe evaluator: + - * / % ^ ( ) comparisons, IF ROUND MIN MAX ABS SQRT CEILING FLOOR ---------- */
type Tok={t:'num'|'name'|'op'|'lp'|'rp'|'comma';v:string};
function tokenize(src:string):Tok[]{const out:Tok[]=[];let i=0;
 while(i<src.length){const c=src[i];if(/\s/.test(c)){i++;continue}
  if(/[0-9.]/.test(c)){let j=i;while(j<src.length&&/[0-9.]/.test(src[j]))j++;out.push({t:'num',v:src.slice(i,j)});i=j;continue}
  if(/[A-Za-z_]/.test(c)){let j=i;while(j<src.length&&/[A-Za-z0-9_]/.test(src[j]))j++;out.push({t:'name',v:src.slice(i,j)});i=j;continue}
  const two=src.slice(i,i+2);if(['<=','>=','<>','=='].includes(two)){out.push({t:'op',v:two});i+=2;continue}
  if('+-*/%^<>='.includes(c)){out.push({t:'op',v:c});i++;continue}
  if(c==='('){out.push({t:'lp',v:c});i++;continue} if(c===')'){out.push({t:'rp',v:c});i++;continue}
  if(c===','){out.push({t:'comma',v:c});i++;continue}
  throw new Error(`Bad character "${c}"`);}
 return out;}
const FUNCS:Record<string,(a:number[])=>number>={
 IF:a=>{if(a.length!==3)throw new Error('IF needs 3 args');return a[0]!==0?a[1]:a[2]},
 ROUND:a=>{const d=a[1]??0;const f=10**d;return Math.round(a[0]*f)/f},
 MIN:a=>Math.min(...a),MAX:a=>Math.max(...a),ABS:a=>Math.abs(a[0]),
 SQRT:a=>Math.sqrt(a[0]),CEILING:a=>Math.ceil(a[0]),FLOOR:a=>Math.floor(a[0]),
 SUM:a=>a.reduce((s,x)=>s+x,0),AVERAGE:a=>a.reduce((s,x)=>s+x,0)/a.length,
};
export function evaluateFormula(expr:string,scope:Record<string,number>):number{
 const src=expr.trim().replace(/^=/,'');if(!src)throw new Error('Empty formula');
 const toks=tokenize(src);let pos=0;const peek=()=>toks[pos];const next=()=>toks[pos++];
 function parseExpr():number{let v=parseAdd();const p=peek();
  if(p&&p.t==='op'&&['<','>','<=','>=','=','==','<>'].includes(p.v)){next();const r=parseAdd();
   return p.v==='<'?+(v<r):p.v==='>'?+(v>r):p.v==='<='?+(v<=r):p.v==='>='?+(v>=r):p.v==='<>'?+(v!==r):+(v===r);}
  return v;}
 function parseAdd():number{let v=parseMul();while(peek()?.t==='op'&&(peek().v==='+'||peek().v==='-')){const op=next().v;const r=parseMul();v=op==='+'?v+r:v-r;}return v;}
 function parseMul():number{let v=parsePow();while(peek()?.t==='op'&&['*','/','%'].includes(peek().v)){const op=next().v;const r=parsePow();
  if((op==='/'||op==='%')&&r===0)throw new Error('Divide by zero');v=op==='*'?v*r:op==='/'?v/r:v%r;}return v;}
 function parsePow():number{const v=parseUnary();if(peek()?.t==='op'&&peek().v==='^'){next();return v**parsePow();}return v;}
 function parseUnary():number{if(peek()?.t==='op'&&peek().v==='-'){next();return -parseUnary();}
  if(peek()?.t==='op'&&peek().v==='+'){next();return parseUnary();}return parseAtom();}
 function parseAtom():number{const tk=next();if(!tk)throw new Error('Unexpected end');
  if(tk.t==='num'){const n=Number(tk.v);if(!Number.isFinite(n))throw new Error(`Bad number ${tk.v}`);return n;}
  if(tk.t==='lp'){const v=parseExpr();if(next()?.t!=='rp')throw new Error('Missing )');return v;}
  if(tk.t==='name'){const up=tk.v.toUpperCase();
   if(peek()?.t==='lp'){next();const args:number[]=[];
    if(peek()?.t!=='rp'){args.push(parseExpr());while(peek()?.t==='comma'){next();args.push(parseExpr());}}
    if(next()?.t!=='rp')throw new Error('Missing )');
    const fn=FUNCS[up];if(!fn)throw new Error(`Unknown function ${tk.v}`);return fn(args);}
   if(tk.v in scope)return scope[tk.v];
   const key=Object.keys(scope).find(k=>k.toLowerCase()===tk.v.toLowerCase());
   if(key)return scope[key];throw new Error(`Unknown name ${tk.v}`);}
  throw new Error(`Unexpected "${tk.v}"`);}
 const v=parseExpr();if(pos<toks.length)throw new Error('Extra characters at end');
 if(!Number.isFinite(v))throw new Error('Result is not a number');return v;
}
/** Resolve all params (formula rows reference other params), cycle-safe. */
export function resolveParams(params:FormulaParam[]):{values:Record<string,number>;errors:Record<string,string>}{
 const values:Record<string,number>={};const errors:Record<string,string>={};
 for(const p of params)if(!p.formula?.trim())values[p.name]=p.value;
 for(let pass=0;pass<params.length+2;pass++){let progress=false;
  for(const p of params){if(!p.formula?.trim()||p.name in values)continue;
   try{values[p.name]=evaluateFormula(p.formula,values);delete errors[p.name];progress=true;}
   catch(e){errors[p.name]=e instanceof Error?e.message:String(e);}}
  if(!progress)break;}
 for(const p of params)if(!(p.name in values)){values[p.name]=p.value;if(!errors[p.name])errors[p.name]='Circular or unresolved formula';}
 return{values,errors};
}
/** Parametric window family: frame/glass/curtain derived from W×H (inches). */
export function windowFamily(wIn:number,hIn:number){
 const frame=2; // 2in frame all round
 const glassW=Math.max(0,wIn-2*frame),glassH=Math.max(0,hIn-2*frame);
 return{frameIn:frame,glassWIn:glassW,glassHIn:glassH,glassSqFt:glassW*glassH/144,
  curtainWIn:Math.round(glassW*1.4),curtainDropIn:glassH+6,areaSqFt:wIn*hIn/144,
  divisions:Math.max(1,Math.min(6,Math.round(wIn/24)))};
}
export interface ScheduleRow{item:string;formula:string;qty:number;unit:string;rate:number;amount:number}
export function buildFormulaSchedule(v:Record<string,number>,windowCount:number,openingSqFt:number){
 const floors=Math.max(0,Math.round(v.Floors))+1;
 const totalHft=floors*(v.FloorH+v.Slab/12)+v.Parapet/12+1.5;
 const wallGross=v.PlotW*totalHft;
 const wallNet=Math.max(0,wallGross-openingSqFt);
 const winArea=v.WindowW*v.WindowH*windowCount;
 const waste=1+(v.Wastage||0)/100;
 const rows:ScheduleRow[]=[
  {item:'Front wall (net of openings)',formula:'=PlotW*TotalH-Openings',qty:round2(wallNet),unit:'sqft',rate:v.WallRate,amount:Math.round(wallNet*v.WallRate*waste)},
  {item:`Windows family × ${windowCount}`,formula:'=WindowW*WindowH*Count',qty:round2(winArea),unit:'sqft',rate:v.WindowRate,amount:Math.round(winArea*v.WindowRate*waste)},
  {item:'Slab bands',formula:'=PlotW*(Floors+1)',qty:round2(v.PlotW*floors),unit:'rft',rate:0,amount:0},
 ];
 const derived={floors,totalHft:round2(totalHft),wallGross:round2(wallGross),wallNet:round2(wallNet),
  innerWft:round2(v.PlotW-2*(v.WallT/12)),windowAreaEach:round2(v.WindowW*v.WindowH),
  grandTotal:rows.reduce((s,r)=>s+r.amount,0)};
 return{rows,derived};
}
const round2=(n:number)=>Math.round(n*100)/100;
export const inr=(n:number)=>'₹'+Math.round(n).toLocaleString('en-IN');
