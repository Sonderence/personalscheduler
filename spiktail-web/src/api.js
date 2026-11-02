export async function api(path,body,method=body === undefined ? 'GET':'POST') {
  const response=await fetch(`/api${path}`,{method,credentials:'same-origin',headers:body === undefined ? {} : {'Content-Type':'application/json'},body:body === undefined ? undefined : JSON.stringify(body)});
  let value;
  try {
    value=await response.json();
  } catch {
    throw Object.assign(new Error('Cannot connect to the Spiketail server. Make sure it is running, then refresh this page.'),{status:response.status});
  }
  if(!response.ok) {
    if(response.status === 401 && !path.startsWith('/auth/')) {clearDeviceReminders();window.dispatchEvent(new Event('session-expired'));}
    throw Object.assign(new Error(value.error || 'Request failed.'),{status:response.status});
  }
  if(path==='/logout'||path==='/account/password'||path==='/auth/reset'||path==='/account'&&method==='DELETE')clearDeviceReminders();
  return value;
}

function clearDeviceReminders(){
  if(!('serviceWorker' in navigator))return;
  navigator.serviceWorker.getRegistration('/').then(async registration=>{if(!registration)return;registration.active?.postMessage({type:'CLEAR_REMINDERS'});const subscription=await registration.pushManager.getSubscription();await subscription?.unsubscribe();}).catch(()=>{});
}
