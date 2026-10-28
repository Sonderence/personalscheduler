import { ALL_THEMES, ELEMENT_THEMES, premiumTier } from './tiers.js';
import { THEME_PALETTES } from './theme-palettes.js';
import { EVENT_COLORS, THEME_EVENT_COLOR } from './calendar.js';

export const DEFAULT_EVENT_COLORS=ELEMENT_THEMES.map(t=>THEME_EVENT_COLOR[t]);
export const themeNameKey=name=>typeof name==='string'?name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase():'';
export const themeNameAvailable=(name,data)=>Boolean(themeNameKey(name))&&![...ALL_THEMES,'Grass',...customThemes(data).map(t=>t.name)].some(existing=>themeNameKey(existing)===themeNameKey(name));
export const INTERVALS=[24,8,4,2,1];
export const customId=id=>typeof id==='string' && /^custom:[a-zA-Z0-9_-]{1,64}$/.test(id);
export const customThemes=data=>data.customThemes===undefined?[]:data.customThemes;
export function repairThemeNames(data){
  const list=customThemes(data),reserved=[...ALL_THEMES,'Grass'].map(themeNameKey);
  const occupied=new Set([...reserved,...list.map(t=>themeNameKey(t.name))]),used=new Set(reserved);
  let changed=false;
  const repaired=list.map(theme=>{
    let name=theme.name;
    if(used.has(themeNameKey(name))){
      let count=2;
      do{const suffix=` (${count++})`;const chars=Array.from(theme.name.trim());while(chars.join('').length+suffix.length>40)chars.pop();name=chars.join('')+suffix;}while(occupied.has(themeNameKey(name)));
      changed=true;occupied.add(themeNameKey(name));
    }
    used.add(themeNameKey(name));return name===theme.name?theme:{...theme,name};
  });
  return changed?{...data,customThemes:repaired}:data;
}
export const availableThemes=(data,tier)=>[...(premiumTier(tier)?ALL_THEMES:ELEMENT_THEMES),...(tier==='pro'?customThemes(data).map(t=>t.id):[])];
export const themeName=(id,data)=>customThemes(data).find(t=>t.id===id)?.name||id;
export const defaultColor=data=>THEME_EVENT_COLOR[customThemes(data).find(t=>t.id===data.theme)?.secondary||data.theme]||'Green';
export function eventOptions(data,tier){
  const selected=premiumTier(tier)?(data.preferences?.eventColors||DEFAULT_EVENT_COLORS):ELEMENT_THEMES.map(t=>THEME_EVENT_COLOR[t]);
  return [...new Set([defaultColor(data),...selected])];
}
const luminance=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
export const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
export function customPalette(theme){
  if(!ALL_THEMES.includes(theme?.primary)||!ALL_THEMES.includes(theme?.secondary))return null;
  const primary=THEME_PALETTES[theme.primary],secondary=THEME_PALETTES[theme.secondary];
  if(!primary||!secondary)return null;
  if(['bg','panel','card','raised','event-bg'].some(k=>contrast(secondary.accent,primary[k])<4.5))return null;
  return {...primary,accent:secondary.accent,secondary:secondary.accent,'on-accent':secondary['on-accent']};
}
export function validatePreferences(data,check){
  const list=customThemes(data);
  check(Array.isArray(list)&&list.length<=9,'Create up to nine custom themes.');
  const ids=new Set(),names=new Set([...ALL_THEMES,'Grass'].map(themeNameKey));
  for(const t of list){
    check(t && customId(t.id)&&!ids.has(t.id)&&typeof t.name==='string'&&t.name.trim().length>=1&&t.name.length<=40&&customPalette(t),'Invalid custom theme or insufficient color contrast.');ids.add(t.id);
    check(!names.has(themeNameKey(t.name)),'Theme names must be unique, including built-in themes.');names.add(themeNameKey(t.name));
    check(Object.keys(t).every(k=>['id','name','primary','secondary'].includes(k)),'Invalid custom theme fields.');
  }
  check(ALL_THEMES.includes(data.theme==='Grass'?'Spiketail':data.theme)||ids.has(data.theme),'Invalid theme.');
  const p=data.preferences;if(p===undefined)return;
  check(p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).every(k=>['eventColors','random','agenda'].includes(k)),'Invalid theme preferences.');
  if(p.eventColors!==undefined)check(Array.isArray(p.eventColors)&&p.eventColors.length>=1&&p.eventColors.length<=Object.keys(EVENT_COLORS).length&&new Set(p.eventColors).size===p.eventColors.length&&p.eventColors.every(c=>Object.values(THEME_EVENT_COLOR).includes(c)),'Choose between one and eighteen event colors.');
  if(p.agenda!==undefined)check(p.agenda&&typeof p.agenda==='object'&&!Array.isArray(p.agenda)&&Object.keys(p.agenda).every(k=>['bannerEnabled','expanded'].includes(k))&&Object.values(p.agenda).every(v=>typeof v==='boolean'),'Invalid agenda preferences.');
  const r=p.random;
  if(r!==undefined){
    check(r&&typeof r==='object'&&!Array.isArray(r)&&Object.keys(r).every(k=>['enabled','interval','seed','startSlot','lastSlot','favorites'].includes(k))&&typeof r.enabled==='boolean'&&INTERVALS.includes(r.interval)&&typeof r.seed==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(r.seed)&&Number.isSafeInteger(r.startSlot)&&Number.isSafeInteger(r.lastSlot),'Invalid randomization settings.');
    check(Array.isArray(r.favorites)&&(r.favorites.length===0||r.favorites.length>=2&&r.favorites.length<=ALL_THEMES.length+list.length)&&new Set(r.favorites).size===r.favorites.length&&r.favorites.every(id=>ALL_THEMES.includes(id)||ids.has(id)),'Choose at least two available favorite themes, or use all themes.');
  }
}
export function validateTierPreferences(next,current,tier,check){
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if(tier!=='pro')check(same(customThemes(next),customThemes(current)),'Custom themes require Pro.',403);
  if(!premiumTier(tier))check(same(next.preferences?.eventColors,current.preferences?.eventColors),'Custom event palettes require Premium or Pro.',403);
  if(!premiumTier(tier))check(same(next.preferences?.agenda,current.preferences?.agenda),'Daily agenda preferences require Premium or Pro.',403);
  const r=next.preferences?.random,old=current.preferences?.random;
  if(r){
    if(!premiumTier(tier))check(r.interval===24||r.interval===old?.interval,'Faster randomization requires Premium or Pro.',403);
    if(tier!=='pro')check(r.favorites.length===0||same(r.favorites,old?.favorites),'Favorite theme lists require Pro.',403);
  }
}
export function localSlot(date,interval){return Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000)*(24/interval)+Math.floor(date.getHours()/interval);}
function hash(text){let n=2166136261;for(const c of text)n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;}
export function randomTheme(pool,seed,index){
  if(!pool.length)return 'Spiketail';
  const n=pool.length,size=Math.min(9,n),cycle=Math.floor(Math.max(0,index)/size);
  function bag(c){
    const result=[...pool];let state=hash(seed+':'+c);
    for(let i=n-1;i>0;i--){state=(Math.imul(state,1664525)+1013904223)>>>0;const j=state%(i+1);[result[i],result[j]]=[result[j],result[i]];}
    return result;
  }
  const order=bag(n<=2?0:cycle).slice(0,size);
  // Swapping the first two keeps each bag's last entry stable for the next boundary.
  if(n>2&&cycle>0&&order[0]===bag(cycle-1)[size-1])[order[0],order[1]]=[order[1],order[0]];
  return order[Math.max(0,index)%size];
}
export function randomizedData(data,tier,now=new Date()){
  const r=data.preferences?.random;if(!r?.enabled)return data;
  const interval=premiumTier(tier)?r.interval:24,slot=localSlot(now,interval);
  if(slot===r.lastSlot)return data;
  const all=availableThemes(data,tier),favorites=tier==='pro'?r.favorites.filter(id=>all.includes(id)):[];
  const start=interval===r.interval?r.startSlot:Math.floor(r.startSlot/(24/r.interval))*(24/interval);
  return {...data,theme:randomTheme(favorites.length>=2?favorites:all,r.seed,slot-start),preferences:{...data.preferences,random:{...r,lastSlot:slot}}};
}
