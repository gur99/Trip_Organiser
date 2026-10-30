import { createClient } from "@supabase/supabase-js";
import { createTranslator } from "next-intl";

import en from "../../messages/en.json";
import he from "../../messages/he.json";
import { supabaseSecretKey, supabaseUrl } from "./env";

/** Test-only admin client (secret key from .env.e2e.local). Bypasses RLS. */
function admin() {
  return createClient(supabaseUrl(), supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * The app's own equipment messages, formatted as the app formats them (plurals,
 * arguments; `<bdi>` tags reduced to their text, as an accessible name reads).
 */
export function equipmentText(locale: "en" | "he") {
  const t = createTranslator({
    locale,
    messages: locale === "en" ? en : he,
    namespace: "equipment",
  });
  const plain = (chunks: string) => chunks;
  return Object.assign(
    (key: Parameters<typeof t>[0], values?: Record<string, string | number>) =>
      t(key, values as never),
    {
      markup: (
        key: Parameters<typeof t.markup>[0],
        values: Record<string, string | number> = {},
      ) => t.markup(key, { ...values, bdi: plain } as never),
    },
  );
}

type Status = "not_ready" | "ready" | "packed";

export interface SeedItem {
  name: string;
  quantity: number;
  category?: string | null;
  customCategory?: string | null;
  notes?: string | null;
  /** [user id, quantity, status] */
  shares?: [string, number, Status][];
}

/**
 * Seeds group items and their shares straight into the database, as another device
 * would (every change still signals the trip). Returns item ids by name.
 */
export async function seedItems(tripId: string, items: SeedItem[]) {
  const ids: Record<string, string> = {};
  for (const item of items) {
    const { data, error } = await admin()
      .from("group_items")
      .insert({
        trip_id: tripId,
        name: item.name,
        quantity_required: item.quantity,
        category: item.category ?? null,
        custom_category: item.customCategory ?? null,
        notes: item.notes ?? null,
      })
      .select("id")
      .single();
    if (error) throw error;
    ids[item.name] = data.id;
    for (const [userId, quantity, status] of item.shares ?? []) {
      const { error: shareError } = await admin()
        .from("group_allocations")
        .insert({
          trip_id: tripId,
          item_id: data.id,
          user_id: userId,
          quantity,
          status,
        });
      if (shareError) throw shareError;
    }
  }
  return ids;
}

/** Every share of an item as stored, by user id. */
export async function getShares(
  itemId: string,
): Promise<Record<string, { quantity: number; status: Status }>> {
  const { data, error } = await admin()
    .from("group_allocations")
    .select("user_id, quantity, status")
    .eq("item_id", itemId);
  if (error) throw error;
  return Object.fromEntries(
    data.map((share) => [
      share.user_id,
      { quantity: share.quantity, status: share.status as Status },
    ]),
  );
}

/** Sets a share from another device (bypassing the UI; the safety net still applies). */
export async function setShareElsewhere(
  itemId: string,
  userId: string,
  quantity: number,
) {
  const { error } = await admin()
    .from("group_allocations")
    .update({ quantity })
    .eq("item_id", itemId)
    .eq("user_id", userId);
  if (error) throw error;
}

/** Group items of a trip, by name. */
export async function itemNames(tripId: string) {
  const { data, error } = await admin()
    .from("group_items")
    .select("name")
    .eq("trip_id", tripId);
  if (error) throw error;
  return data.map((row) => row.name).sort();
}

/** One user's personal items in a trip, by name (read directly, bypassing RLS). */
export async function personalNames(tripId: string, userId: string) {
  const { data, error } = await admin()
    .from("personal_items")
    .select("name")
    .eq("trip_id", tripId)
    .eq("user_id", userId);
  if (error) throw error;
  return data.map((row) => row.name).sort();
}

/**
 * Any other namespace of the app's messages, formatted the same way (loosely typed:
 * a wrong key shows up as a failed assertion on the raw key).
 */
export function appText(locale: "en" | "he", namespace: string) {
  const t = createTranslator({
    locale,
    messages: locale === "en" ? en : he,
    namespace: namespace as never,
  }) as unknown as {
    (key: string, values?: Record<string, string | number>): string;
    markup(key: string, values: Record<string, unknown>): string;
  };
  const plain = (chunks: string) => chunks;
  return Object.assign(
    (key: string, values?: Record<string, string | number>) => t(key, values),
    {
      markup: (key: string, values: Record<string, string | number> = {}) =>
        t.markup(key, { ...values, bdi: plain }),
    },
  );
}

export interface SeedPersonalItem {
  name: string;
  quantity?: number;
  status?: Status;
  notes?: string | null;
}

/** Seeds one user's private checklist straight into the database. */
export async function seedPersonalItems(
  tripId: string,
  userId: string,
  items: SeedPersonalItem[],
) {
  const { error } = await admin()
    .from("personal_items")
    .insert(
      items.map((item) => ({
        trip_id: tripId,
        user_id: userId,
        name: item.name,
        quantity: item.quantity ?? 1,
        status: item.status ?? "not_ready",
        notes: item.notes ?? null,
      })),
    );
  if (error) throw error;
}

/** One user's personal items as stored, by name (read directly, bypassing RLS). */
export async function personalRows(tripId: string, userId: string) {
  const { data, error } = await admin()
    .from("personal_items")
    .select("name, quantity, status, notes")
    .eq("trip_id", tripId)
    .eq("user_id", userId);
  if (error) throw error;
  return Object.fromEntries(
    data.map((row) => [
      row.name,
      {
        quantity: row.quantity,
        status: row.status as Status,
        notes: row.notes,
      },
    ]),
  );
}
