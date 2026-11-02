import { createHash } from 'node:crypto';
export const deliveryId = (user,r,device='') => createHash('sha256').update(JSON.stringify([user,r.eventId,r.occurrence,r.minutes,r.due,r.channel,device])).digest('hex');
export const checked = result => {if(result.error)throw Object.assign(new Error('Reminder service unavailable.'),{status:503});return result.data;};
