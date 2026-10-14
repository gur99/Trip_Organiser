"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useSyncExternalStore } from "react";

import { SelectField } from "@/components/forms/form-field";

const subscribe = () => () => {};

let zoneList: string[] | null = null;
/** IANA zones known to this browser (stable reference for useSyncExternalStore). */
function browserZones(): string[] {
  zoneList ??= [...Intl.supportedValuesOf("timeZone")].sort();
  return zoneList;
}
const NO_ZONES: string[] = [];

/** The device's own zone, e.g. "Asia/Jerusalem". */
function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

const labelCache = new Map<string, string>();
/** "Asia/Jerusalem (Israel Time)", with the zone's name in the interface language. */
function zoneLabel(zone: string, locale: string): string {
  const key = `${locale}|${zone}`;
  let label = labelCache.get(key);
  if (!label) {
    let name: string | undefined;
    try {
      name = new Intl.DateTimeFormat(locale, {
        timeZone: zone,
        timeZoneName: "longGeneric",
      })
        .formatToParts(new Date())
        .find((part) => part.type === "timeZoneName")?.value;
    } catch {
      name = undefined;
    }
    const id = zone.replaceAll("_", " ");
    label = name && name !== zone ? `${id} (${name})` : id;
    labelCache.set(key, label);
  }
  return label;
}

/**
 * Native select of time zones. The list comes from the browser, so on the server
 * (and during hydration) only the current value is rendered; the full list appears
 * right after. An empty `value` means "use this device's zone".
 */
export function TimezoneSelect({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (zone: string) => void;
  error?: string;
}) {
  const t = useTranslations("trips.form");
  const locale = useLocale();
  const zones = useSyncExternalStore(subscribe, browserZones, () => NO_ZONES);
  const device = useSyncExternalStore(subscribe, deviceTimeZone, () => "");
  const selected = value || device;

  const options = useMemo(() => {
    const list =
      selected && !zones.includes(selected) ? [selected, ...zones] : zones;
    return list.map((zone) => ({ zone, label: zoneLabel(zone, locale) }));
  }, [zones, selected, locale]);

  return (
    <SelectField
      label={t("timezoneLabel")}
      hint={t("timezoneHint")}
      error={error}
      name="timezone"
      value={selected}
      onChange={(event) => onChange(event.target.value)}
      required
    >
      {options.length === 0 ? <option value="">…</option> : null}
      {options.map(({ zone, label }) => (
        <option key={zone} value={zone} dir="ltr">
          {label}
        </option>
      ))}
    </SelectField>
  );
}
