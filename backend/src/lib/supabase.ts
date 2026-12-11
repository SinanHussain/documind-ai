
import dotenv from "dotenv";
import path from "path";
import { createClient } from "@supabase/supabase-js";

// Load backend/.env first, then fill any missing values from the repo root .env.
// Both src/ (tsx) and dist/ sit two directories below the backend folder.
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

const supabaseUrl = resolveSupabaseUrl(process.env.SUPABASE_URL);
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

/**
 * Accepts the project API URL. A database host such as
 * db.<project-ref>.supabase.co is rewritten to the API origin.
 */
function resolveSupabaseUrl(rawUrl: string | undefined): string | undefined {
  if (!rawUrl) {
    return undefined;
  }

  const value = rawUrl.trim();
  const databaseHost = value.match(
    /^(?:https?:\/\/)?db\.([a-z0-9]+)\.supabase\.co\/?$/i
  );

  if (databaseHost) {
    return `https://${databaseHost[1]}.supabase.co`;
  }

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  return `https://${value}`;
}

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing SUPABASE_URL or SUPABASE_ANON_KEY in backend environment variables."
  );
}

/**
 * Creates a Supabase client using the authenticated user's
 * access token. Database and Storage operations will respect
 * that user's Row Level Security policies.
 */
export function createUserSupabaseClient(accessToken: string) {
  return createClient(supabaseUrl!, supabaseAnonKey!, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
