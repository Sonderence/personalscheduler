import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';

export const sessionBinding = sessionHash => createHash('sha256').update(sessionHash).digest('hex');
export function secretMatches(actual,expected){
  if(typeof actual!=='string'||typeof expected!=='string'||expected.length<32||actual.length!==expected.length)return false;
  const a=Buffer.from(actual),b=Buffer.from(expected);
  return a.length===b.length&&timingSafeEqual(a,b);
}
export function createDeviceTicket({deviceId,sessionHash,id,expiresAt},secret){
  if(typeof secret!=='string'||secret.length<32||!sessionHash)throw new Error('Device verification is not configured.');
  const body=Buffer.from(JSON.stringify({deviceId,binding:sessionBinding(sessionHash),id,expiresAt})).toString('base64url');
  return `${body}.${createHmac('sha256',secret).update(body).digest('base64url')}`;
}
export function verifyDeviceTicket(token,secret,now=Date.now()){
  if(typeof token!=='string'||token.length>2048||typeof secret!=='string'||secret.length<32)return null;
  const parts=token.split('.');if(parts.length!==2||!parts.every(p=>/^[A-Za-z0-9_-]+$/.test(p)))return null;
  const [body,signature]=parts;
  if(!secretMatches(signature,createHmac('sha256',secret).update(body).digest('base64url')))return null;
  try{
    const value=JSON.parse(Buffer.from(body,'base64url').toString('utf8'));
    if(!/^[a-f0-9]{64}$/.test(value.deviceId)||!/^[a-f0-9]{64}$/.test(value.binding)||!/^[a-f0-9]{64}$/.test(value.id)||!Number.isSafeInteger(value.expiresAt)||value.expiresAt<=now||value.expiresAt>now+300000)return null;
    return value;
  }catch{return null;}
}
