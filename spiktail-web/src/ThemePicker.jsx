import { CustomThemes } from './CustomThemes';
import { customPalette, themeName } from '../shared/preferences';
import { ELEMENT_THEMES, FANTASY_THEMES, premiumTier } from '../shared/tiers';
import { THEME_PALETTES } from '../shared/theme-palettes';

export function ThemeCard({name,selected,onSelect,custom,initialFocus=false}){
  const p=custom?customPalette(custom):THEME_PALETTES[name];
  const label=custom?.name||name;
  const style=Object.fromEntries(Object.entries(p).map(([key,value])=>[`--tile-${key}`,value]));
  if(name==='Dragon')style['--tile-gradient']='linear-gradient(to top,#352318,#251b35 45%,#141020)';
  if(name==='Siren')style['--tile-action']=p.secondary;
  function keys(e){
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
    e.preventDefault();const cards=[...(e.currentTarget.closest('[role="radiogroup"]')||e.currentTarget.closest('.theme-grid')).querySelectorAll('[role="radio"]')];
    const i=cards.indexOf(e.currentTarget),n=e.key==='Home'?0:e.key==='End'?cards.length-1:(i+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)+cards.length)%cards.length;
    cards[n].focus();cards[n].click();
  }
  return <button type="button" role="radio" aria-label={label} aria-checked={selected} tabIndex={selected||initialFocus?0:-1} className={`theme-tile ${selected?'selected':''}`} style={style} onClick={()=>onSelect(name)} onKeyDown={keys}>
    <span className="theme-tile-title"><span className="theme-dot" aria-hidden="true"/>{label}<span className="theme-selected" aria-hidden="true">{selected?'✓':''}</span></span>
    <span className="theme-mini" aria-hidden="true"><span className="theme-mini-event"><span/><span/></span><span className="theme-mini-action">+</span></span>
    <span className="theme-tile-state">{selected?'Selected':'Select theme'}</span>
  </button>;
}
export function ThemePicker({theme,onTheme,onClose,tier='free',data={},onData,temporary=false}){
  return <div className="backdrop"><section className="dialog theme-dialog" role="dialog" aria-modal="true" aria-labelledby="theme-picker-title"><div className="theme-dialog-heading"><div><p className="tier-eyebrow">MAKE IT YOURS</p><h2 id="theme-picker-title">Choose your atmosphere.</h2><p className="muted">{temporary?'Select a theme to apply it for this preview. Your choice resets on refresh.':'Select a theme to apply it. Your choice syncs with your account.'}</p></div><button aria-label="Close" onClick={onClose}>×</button></div>
    <div role="radiogroup" aria-label="Theme selection">
      <section className="theme-collection"><h3>Elements <span className="tier-tag">Free</span></h3><p className="muted">The original nine. Familiar elements, each with its own mood.</p><div className="theme-grid">{ELEMENT_THEMES.map(name=><ThemeCard key={name} name={name} selected={theme===name} onSelect={onTheme}/>)}</div></section>
      {premiumTier(tier) && <section className="theme-collection"><h3>Fantasy <span className="tier-tag premium-tag">Premium</span></h3><p className="muted">Nine new worlds. Included with Premium and Pro.</p><div className="theme-grid">{FANTASY_THEMES.map(name=><ThemeCard key={name} name={name} selected={theme===name} onSelect={onTheme}/>)}</div></section>}
      {tier==='pro' && <CustomThemes data={data} onData={onData} renderTheme={t=><ThemeCard name={t.id} custom={t} selected={theme===t.id} onSelect={onTheme}/>}/>}
    </div><div className="theme-dialog-footer"><span className="muted">Current theme: {themeName(theme,data)}</span><button className="primary" onClick={onClose}>Done</button></div>
  </section></div>;
}
