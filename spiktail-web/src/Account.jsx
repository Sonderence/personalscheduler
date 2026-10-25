import { useEffect, useState } from 'react';
import { api } from './api';
import { THEMES, normalizeTheme, passwordValid, strength } from '../shared/validation';

export function PasswordFields({fields,setFields,current=false}) {
  return <>{current && <label>Current password<input type="password" required autoComplete="current-password" maxLength={128} value={fields.currentPassword || ''} onChange={e=>setFields({...fields,currentPassword:e.target.value})}/></label>}
    <label>{current ? 'New password':'Password'}<input type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={fields.password || ''} onChange={e=>setFields({...fields,password:e.target.value})} aria-describedby="password-help"/></label>
    <p id="password-help" className="muted">8–128 characters, including a number and special character. Strength: {strength(fields.password || '')}</p>
    <meter min="0" max="3" value={!passwordValid(fields.password) ? 0 : fields.password.length < 12 ? 1 : fields.password.length < 16 ? 2 : 3} aria-label="Password strength"/>
    <label>Confirm password<input type="password" required maxLength={128} autoComplete="new-password" value={fields.passwordAgain || ''} onChange={e=>setFields({...fields,passwordAgain:e.target.value})}/></label></>;
}
export function Auth({onLogin}) {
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
  return <main className="auth-shell"><div className="panel"><h1 className="brand">Spiketail</h1><p className="muted">Calm the daily buzz. Your calendar, across your devices.</p>
    <h2>{({login:'Log in',signup:'Create account',verify:'Confirm your email',username:'Recover username',password:'Reset password',reset:'Enter recovery code'})[mode]}</h2>
    <form onSubmit={submit}>
      {mode === 'signup' && <>{field('Name','name','text','name')}{field('Username','username','text','username')}<p className="muted">3–30 letters, numbers, or underscores. Usernames are unique and cannot be changed.</p></>}
      {mode === 'login' ? <>{field('Username or email','identifier','text','username')}{field('Password','password','password','current-password')}</> : field('Email','email','email','email')}
      {mode === 'signup' && field('Confirm email','emailAgain','email','email')}
      {['signup','reset'].includes(mode) && <PasswordFields fields={fields} setFields={setFields}/>}
      {['verify','reset'].includes(mode) && field('Emailed confirmation code','code','text','one-time-code')}
      {error && <p className="error" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Please wait…':'Continue'}</button>
    </form>
    {mode === 'verify' && <button disabled={busy} onClick={async()=>{setBusy(true);try{const r=await api('/auth/resend',{email:fields.email});setMessage(r.message);}catch(e){setError(e.message);}finally{setBusy(false);}}}>Resend code</button>}
    <nav className="auth-links" aria-label="Account options">{[['login','Log in'],['signup','Sign up'],['verify','Confirm email'],['username','Forgot username'],['password','Forgot password']].filter(([k])=>k!==mode).map(([k,label])=><button type="button" key={k} disabled={busy} onClick={()=>changeMode(k)}>{label}</button>)}</nav>
  </div></main>;
}
export function Profile({account,onLogout,onName,theme,onTheme,history,hasUnsaved=false}) {
  const [mode,setMode]=useState('');
  const [fields,setFields]=useState({});
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [open,setOpen]=useState(false);
  useEffect(()=>{function escape(e){if(e.key==='Escape'){setMode('');setOpen(false);}}window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);},[]);
  async function submit(e){e.preventDefault();setBusy(true);setError('');try{
    if(mode === 'name'){await api('/account/name',{name:fields.name},'PATCH');onName(fields.name.trim());setMode('');}
    else {await api('/account/password',fields);onLogout();}
  }catch(e){setError(e.message);}finally{setBusy(false);}}
  return <div className="profile"><button aria-expanded={open} onClick={()=>setOpen(!open)}>{account.name} ▾</button>
    {open && <section className="profile-menu panel" aria-label="Profile options"><p>@{account.username}</p>
      <button onClick={()=>{setMode('name');setFields({name:account.name});setError('');setOpen(false);}}>Change name</button>
      <button onClick={()=>{setMode('password');setFields({});setError('');setOpen(false);}}>Change password</button>
      <label>Theme<select aria-label="Theme" value={normalizeTheme(theme)} onChange={e=>onTheme(e.target.value)}>{THEMES.map(t=><option key={t}>{t}</option>)}</select></label>
      <button onClick={()=>{setMode('history');setOpen(false);}}>Completion history</button>
      {hasUnsaved && <p className="muted">Unsaved edits will be discarded. Download a copy before logging out.</p>}
      <button onClick={async()=>{try{await api('/logout',{});onLogout();}catch(e){setError(e.message);}}}>{hasUnsaved ? 'Log out and discard unsaved changes':'Log out'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </section>}
    {mode && <div className="backdrop"><section className="dialog" role="dialog" aria-modal="true" aria-label={mode === 'history' ? 'Completion history':`Change ${mode}`}><button aria-label="Close" onClick={()=>setMode('')}>×</button>
      {mode === 'history' ? <><h2>Completion history</h2>{history.length ? <ul>{history.slice().reverse().map(h=><li key={h.id}>{h.title} · {h.date}</li>)}</ul>:<p>No completed tasks yet.</p>}</> : <form onSubmit={submit}><h2>Change {mode}</h2>
        {mode === 'name' ? <label>Name<input autoFocus required maxLength={80} autoComplete="name" value={fields.name} onChange={e=>setFields({name:e.target.value})}/></label>:<PasswordFields fields={fields} setFields={setFields} current/>}
        {mode === 'password' && <p className="muted">Changing your password logs out every device.</p>}
        {error && <p className="error" role="alert">{error}</p>}<button className="primary" disabled={busy}>Save</button></form>}
    </section></div>}
  </div>;
}
