// برای فعال‌کردن پنل مشترک و ذخیره‌سازی آنلاین، اطلاعات پروژه Supabase را اینجا قرار دهید.
// این فایل فقط باید شامل Project URL و anon/public key باشد؛ هرگز service_role key را در سایت قرار ندهید.
export const SUPABASE_URL = "";
export const SUPABASE_ANON_KEY = "";
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
