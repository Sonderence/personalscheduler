export const DELIVERY_LABELS={notification:'Notification',email:'Email',both:'Both'};
export function reminderDeliveryOptions(settings,tier){
  if(!settings||settings.enabled===false)return [];
  const notification=settings.inApp||settings.device,email=settings.email&&(tier==='premium'||tier==='pro');
  return [...(notification?['notification']:[]),...(email?['email']:[]),...(notification&&email?['both']:[])];
}
