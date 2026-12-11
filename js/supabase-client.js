/* ==================================
   SUPABASE CONFIGURATION
================================== */

const SUPABASE_URL = "https://dkltqvitejsldvsgalhn.supabase.co";

const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_oWBdybs1qItanY26trBVKw_sM8iLH7T";

window.supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);