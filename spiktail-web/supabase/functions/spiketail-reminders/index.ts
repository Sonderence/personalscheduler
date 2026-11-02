import { createClient } from '@supabase/supabase-js';
import { createReminderEdgeHandler } from '../_shared/reminder-core.js';

// Credentials are supplied only by Supabase Edge Function secrets.
Deno.serve(createReminderEdgeHandler({env:Deno.env.toObject(),createClient}));
