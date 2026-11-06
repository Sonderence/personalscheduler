import { premiumTier } from '../shared/tiers';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { passwordValid, strength } from '../shared/validation';
import { SpiketailLogo } from './SpiketailLogo';
import { LegalLinks } from './LegalLinks';
import { ThemePicker } from './ThemePicker';
import { themeName } from '../shared/preferences';

export function PasswordFields({fields,setFields,current=false}) {
  return <>{current && <label>Current password<input type="password" required autoComplete="current-password" maxLength={128} value={fields.currentPassword || ''} onChange={e=>setFields({...fields,currentPassword:e.target.value})}/></label>}
    <label>{current ? 'New password':'Password'}<input type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={fields.password || ''} onChange={e=>setFields({...fields,password:e.target.value})} aria-describedby="password-help"/></label>
    <p id="password-help" className="muted">8–128 characters, including a number and special character. Strength: {strength(fields.password || '')}</p>
    <meter min="0" max="3" value={!passwordValid(fields.password) ? 0 : fields.password.length < 12 ? 1 : fields.password.length < 16 ? 2 : 3} aria-label="Password strength"/>
    <label>Confirm password<input type="password" required maxLength={128} autoComplete="new-password" value={fields.passwordAgain || ''} onChange={e=>setFields({...fields,passwordAgain:e.target.value})}/></label></>;
}
function ConfirmationCode({onChange,disabled}) {
  const [digits,setDigits]=useState(Array(6).fill(''));
  const inputs=useRef([]);
  function update(index,value){
    const numbers=value.replace(/\D/g,'').slice(0,10);
    const next=index===0 && numbers.length>1 ? Array(Math.max(6,numbers.length)).fill('') : [...digits];
    if(numbers.length>1){
      const count=Math.max(6,Math.min(10,index+numbers.length));
      while(next.length<count)next.push('');
      for(let i=0;i<numbers.length && index+i<10;i++)next[index+i]=numbers[i];
    }else next[index]=numbers;
    setDigits(next);onChange(next.join(''));
    if(numbers)requestAnimationFrame(()=>inputs.current[Math.min(next.length-1,index+numbers.length)]?.focus());
  }
  return <fieldset className="code-field"><legend>Please enter the code here</legend><div className="code-digits">
    {digits.map((digit,index)=><input key={index} ref={el=>{inputs.current[index]=el;}} aria-label={`Confirmation code digit ${index+1}`} autoFocus={index===0} type="text" inputMode="numeric" autoComplete={index===0 ? 'one-time-code':'off'} required pattern="[0-9]" maxLength={10} value={digit} disabled={disabled}
      onFocus={e=>e.target.select()} onChange={e=>update(index,e.target.value)} onPaste={e=>{e.preventDefault();update(index,e.clipboardData.getData('text'));}}
      onKeyDown={e=>{if(e.key==='Backspace' && !digit && index>0){e.preventDefault();inputs.current[index-1]?.focus();}if(e.key==='ArrowLeft' && index>0){e.preventDefault();inputs.current[index-1]?.focus();}if(e.key==='ArrowRight' && index<digits.length-1){e.preventDefault();inputs.current[index+1]?.focus();}}}/>)}
  </div></fieldset>;
}
export function Auth({onLogin}) {
  const [privateBeta,setPrivateBeta]=useState(false);
  useEffect(()=>{let alive=true;api('/auth/config').then(result=>{if(alive)setPrivateBeta(result.privateBeta===true);}).catch(()=>{});return()=>{alive=false;};},[]);
  const [mode,setMode]=useState('login');
  const [fields,setFields]=useState({});
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  function changeMode(next) {setMode(next);setError('');setMessage('');setFields({});}
  const field=(label,name,type='text',autoComplete)=> <label>{label}<input type={type} required maxLength={name === 'name' ? 80 : name === 'username' ? 30 : 254} autoComplete={autoComplete} value={fields[name] || ''} onChange={e=>setFields({...fields,[name]:e.target.value})}/></label>;
  async function submit(e) {
    e.preventDefault();setBusy(true);setError('');setMessage('');
    try {
      const path=mode === 'username' || mode === 'password' ? 'recover':mode;
      const result=await api(`/auth/${path}`,{...fields,kind:mode});
      if(mode === 'login' || mode === 'verify') await onLogin();
      else if(mode === 'signup') {setMode('verify');setFields({email:fields.email});setMessage(result.message);}
      else if(mode === 'password') {setMode('reset');setFields({email:fields.email});setMessage(result.message);}
      else if(mode === 'reset') {changeMode('login');setMessage(result.message);}
      else setMessage(result.message);
    } catch(err) {setError(err.message);} finally {setBusy(false);}
  }
  const link=(label,next)=> <button className="text-link" type="button" disabled={busy} onClick={()=>changeMode(next)}>{label}</button>;
  async function resend(){setBusy(true);setError('');try{const r=await api('/auth/resend',{email:fields.email});setMessage(r.message);}catch(e){setError(e.message);}finally{setBusy(false);}}
  return <main className={`auth-shell ${mode==='verify' ? 'confirmation-shell':''}`}><div className="panel"><h1 className="brand"><SpiketailLogo /></h1><p className="muted auth-tagline">Calm the daily buzz. Your calendar and tasks, across your devices.</p>
    {privateBeta && <p className="beta-notice" role="note">Private beta · Only approved email addresses can sign up or sign in.</p>}
    {mode==='verify' ? <>
      <svg className="confirmation-icon" viewBox="0 0 80 80" fill="none" aria-hidden="true"><path d="M12 29 40 9l28 20v36H12V29Z" stroke="currentColor" strokeWidth="2"/><path d="M22 16h36v32H22z" fill="var(--raised)" stroke="currentColor" strokeWidth="2"/><path d="m12 29 28 21 28-21M12 65l22-20m34 20L46 45" stroke="currentColor" strokeWidth="2"/><path d="M30 29h20M30 36h20" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/></svg>
      <h2 className="confirmation-title">Verify your email address to create your new account</h2>
      <p className="muted confirmation-description">An email with a verification code has been sent to <strong>{fields.email}</strong></p>
      <form className="confirmation-form" onSubmit={submit}>
        <ConfirmationCode disabled={busy} onChange={code=>setFields(old=>({...old,code}))}/>
        <p className="confirmation-resend">Did not get an email? <button type="button" className="text-link" disabled={busy} onClick={resend}>Resend</button></p>
        {error && <p className="error" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
        <div className="confirmation-actions"><button type="button" disabled={busy} onClick={()=>changeMode('login')}>Cancel</button><button className="primary" disabled={busy}>{busy?'Please wait…':'Continue'}</button></div>
      </form>
    </> : <>
    <h2>{({login:'Log in',signup:'Create account',username:'Recover username',password:'Reset password',reset:'Enter recovery code'})[mode]}</h2>
    <form onSubmit={submit}>
      {mode === 'signup' && <>{field('Name','name','text','name')}{field('Username','username','text','username')}<p className="muted">3–30 letters, numbers, or underscores. Usernames are unique and cannot be changed.</p></>}
      {mode === 'login' ? <><div className="auth-input-group">{field('Username or email','identifier','text','username')}{link('Forgot username','username')}</div><div className="auth-input-group">{field('Password','password','password','current-password')}{link('Forgot password','password')}</div></> : field('Email','email','email','email')}
      {mode === 'signup' && field('Confirm email','emailAgain','email','email')}
      {['signup','reset'].includes(mode) && <PasswordFields fields={fields} setFields={setFields}/>}
      {mode === 'reset' && field('Emailed confirmation code','code','text','one-time-code')}
      {mode === 'signup' && <div className="signup-legal">
        <p className="muted">Review the <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a> and <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Use</a>.</p>
        <label><input type="checkbox" required checked={fields.acceptedPolicies===true} onChange={e=>setFields({...fields,acceptedPolicies:e.target.checked})}/> I have read the Privacy Policy and agree to the Terms of Use.</label>
      </div>}
      {error && <p className="error" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Please wait…':'Continue'}</button>
    </form>
    <p className="auth-switch">{mode==='login' ? <>Don’t already have an account? {link('Sign up','signup')}</> : mode==='signup' ? <>Already have an account? {link('Sign in','login')}</> : link('Back to sign in','login')}</p>
    </>}
  </div><p className="auth-about"><a href="/about">Explore Spiketail · Product overview</a></p><LegalLinks /></main>;
}
export function AccountActions({account,onLogout,onName}) {
  const [mode,setMode]=useState(''),[fields,setFields]=useState({}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e){e.preventDefault();setBusy(true);setError('');try{
    if(mode==='name'){await api('/account/name',{name:fields.name},'PATCH');onName(fields.name.trim());setMode('');}
    else if(mode==='delete'){await api('/account',{confirmation:fields.confirmation,currentPassword:fields.currentPassword},'DELETE');onLogout();}
    else {await api('/account/password',fields);onLogout();}
  }catch(e){if(mode==='delete')setFields(old=>({...old,currentPassword:''}));setError(e.message);}finally{setBusy(false);}}
  function open(next){setMode(next);setFields(next==='name'?{name:account.name}:{confirmation:'',currentPassword:''});setError('');}
  return <><div className="settings-action-row"><div><h3>Name</h3><p className="muted">{account.name}</p></div><button onClick={()=>open('name')}>Change name</button></div>
    <div className="settings-action-row"><div><h3>Password</h3><p className="muted">Keep your account secure. Changing your password signs out all devices.</p></div><button onClick={()=>open('password')}>Change password</button></div>
    <div className="settings-action-row"><div><h3>Delete account</h3><p className="muted">Permanently remove your account and synced data.</p></div>{account.role==='admin'?<p className="muted">Owner account protected from deletion.</p>:<button className="danger" onClick={()=>open('delete')}>Delete account</button>}</div>
    {mode && <div className="backdrop"><section className="dialog" role="dialog" aria-modal="true" aria-label={mode==='delete'?'Delete account?':'Change '+mode}><button aria-label="Close" disabled={busy} onClick={()=>setMode('')}>×</button><form onSubmit={submit}>
    <h2>{mode==='delete'?'Delete account?':'Change '+mode}</h2>
    {mode==='name'?<label>Name<input autoFocus required maxLength={80} autoComplete="name" value={fields.name} onChange={e=>setFields({name:e.target.value})}/></label>:mode==='password'?<><PasswordFields fields={fields} setFields={setFields} current/><p className="muted">Changing your password logs out every device.</p></>:<><p>This permanently deletes your Spiketail account and its synced events, tasks, completion history, and preferences. You will be signed out on every device. This cannot be undone.</p><p className="muted">Older data stored separately in this browser is not deleted. Provider backups and security logs may remain for their retention periods.</p><label>Current password<input type="password" autoComplete="current-password" required maxLength={128} value={fields.currentPassword} onChange={e=>setFields({...fields,currentPassword:e.target.value})} disabled={busy}/></label><label>Type delete to confirm<input autoComplete="off" autoCapitalize="none" spellCheck={false} required value={fields.confirmation} onChange={e=>setFields({...fields,confirmation:e.target.value})} disabled={busy}/></label></>}
    {error && <p className="error" role="alert">{error}</p>}
    {mode==='delete'?<div className="delete-actions"><button type="button" disabled={busy} onClick={()=>setMode('')}>No, keep account</button><button className="danger" disabled={busy||fields.confirmation!=='delete'||!fields.currentPassword}>{busy?'Deleting…':'Yes'}</button></div>:<button className="primary" disabled={busy}>Save</button>}
    </form></section></div>}</>;
}
export function Profile({account,onLogout,theme,onTheme,history,hasUnsaved=false,onSettings,data,onData,onTags}) {
  const [mode,setMode]=useState(''),[error,setError]=useState(''),[open,setOpen]=useState(false);
  const profileRoot=useRef(null);
  useEffect(()=>{if(!open)return;function outside(e){if(!profileRoot.current?.contains(e.target))setOpen(false);}document.addEventListener('pointerdown',outside);document.addEventListener('focusin',outside);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside);};},[open]);
  useEffect(()=>{function escape(e){if(e.key==='Escape'){setMode('');setOpen(false);}}window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);},[]);
  return <div className="profile" ref={profileRoot}><button aria-expanded={open} onClick={()=>{setOpen(!open);setError('');}}>{account.name} ▾</button>
    {open && <section className="profile-menu panel" aria-label="Profile options"><p>@{account.username}</p>
      <button onClick={()=>{setOpen(false);onSettings();}}><svg className="settings-gear" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m9 3-1 3-3 1-2 4 2 2v3l4 3 3-1 3 1 4-3v-3l2-2-2-4-3-1-1-3H9Z"/><circle cx="12" cy="11" r="3"/></svg>Account settings</button>
      {account.role==='admin' && <a className="admin-menu-link" href="/admin" onClick={e=>{if(hasUnsaved){e.preventDefault();setError('Wait for changes to sync or download them before opening Admin controls.');}}}>Admin controls <span aria-hidden="true">↗</span></a>}
      <button onClick={()=>{setMode('themes');setOpen(false);}}>Choose theme <span className="muted">· {themeName(theme,data)}</span></button>
      {premiumTier(account.effectiveTier) && <button onClick={()=>{setOpen(false);onTags();}}>Tags</button>}
      <button onClick={()=>{setMode('history');setOpen(false);}}>Completion history</button>
      <a className="support-menu-link" href="/support" target="_blank" rel="noopener noreferrer" aria-label="Help & support (opens in a new tab)">Help &amp; support <span aria-hidden="true">↗</span></a>
      {hasUnsaved && <p className="muted">Unsaved edits will be discarded. Download a copy before logging out.</p>}
      <button onClick={async()=>{try{await api('/logout',{});onLogout();}catch(e){setError(e.message);}}}>{hasUnsaved?'Log out and discard unsaved changes':'Log out'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </section>}
    {mode==='themes' && <ThemePicker theme={theme} onTheme={onTheme} onClose={()=>setMode('')} tier={account.effectiveTier} data={data} onData={onData}/>}
    {mode==='history' && <div className="backdrop"><section className="dialog" role="dialog" aria-modal="true" aria-label="Completion history"><button aria-label="Close" onClick={()=>setMode('')}>×</button><h2>Completion history</h2>{history.length>0&&<button type="button" onClick={()=>{if(window.confirm('Clear your completion history? Your tasks and their completion status will be kept.'))onData(old=>({...old,history:[]}));}}>Clear completion history</button>}{history.length?<ul>{history.slice().reverse().map(h=><li key={h.id}>{h.title} · {h.date}</li>)}</ul>:<p>No completed tasks yet.</p>}</section></div>}
  </div>;
}
