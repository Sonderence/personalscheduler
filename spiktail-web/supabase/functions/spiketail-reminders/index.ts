import { createClient } from '@supabase/supabase-js';
import { createReminderEdgeHandler } from '../_shared/reminder-core.js';

// Credentials are supplied only by Supabase Edge Function secrets.
console.info(JSON.stringify({reminders:{status:'runtime_ready',release:'diagnostics-v1'}}));
Deno.serve(createReminderEdgeHandler({env:Deno.env.toObject(),createClient}));
