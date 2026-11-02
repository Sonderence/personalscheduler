const DATABASE_CODES=new Set(['42501','42P01','42883','42703','23502','23503','23505','22023','22P02','57014','PGRST116','PGRST202','PGRST203','PGRST205','PGRST301','PGRST302']);
export function safeFailure(error){
  if(DATABASE_CODES.has(error?.code))return error.code;
  if(error?.name==='TimeoutError'||error?.name==='AbortError')return 'request_timeout';
  return 'unclassified';
}
export function reminderServiceKey(env){
  try{const keys=JSON.parse(env.SUPABASE_SECRET_KEYS||'{}');if(typeof keys.default==='string'&&keys.default)return keys.default;}catch{/* Older projects can still provide the legacy service-role variable. */}
  return env.SUPABASE_SERVICE_ROLE_KEY||null;
}
