// QuizHub Supabase client
// The publishable key is designed for browser use. Database access is protected by RLS.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://rkgpioyhwmnkwhfbfado.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_irwMzjQPUmK9FYkdsDx_tQ_SGQDaPtW";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
