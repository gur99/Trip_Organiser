import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { tripStatus } from "@/domain/trip-status";
import {
  TripHero,
  TripTitleBar,
} from "@/features/trips/components/trip-header";
import { TripHeaderSwitch } from "@/features/trips/components/trip-header-switch";
import { TripSectionNav } from "@/features/trips/components/trip-section-nav";
import { getCoverUrls, getTripForMember } from "@/features/trips/queries";

export async function generateMetadata({
  params,
}: LayoutProps<"/trips/[tripId]">): Promise<Metadata> {
  const trip = await getTripForMember((await params).tripId);
  return trip ? { title: trip.name } : {};
}

/** "Now" for this request; the status is derived in the trip's own time zone. */
const requestTime = () => new Date();

/**
 * Membership guard for the whole workspace. A missing trip, a trip the user can't
 * see (RLS) and a malformed id all render the same 404, so a guessed URL reveals
 * nothing. There is no loading.tsx above this guard, so the status really is 404.
 */
export default async function TripLayout({
  children,
  params,
}: LayoutProps<"/trips/[tripId]">) {
  const { tripId } = await params;
  const trip = await getTripForMember(tripId);
  if (!trip) notFound();
  const coverUrls = await getCoverUrls([trip], "cover");
  const status = tripStatus(trip, requestTime());

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <TripHeaderSwitch
        hero={
          <TripHero
            trip={trip}
            status={status}
            coverUrl={coverUrls[trip.id] ?? null}
          />
        }
        compact={<TripTitleBar trip={trip} status={status} />}
      />
      <TripSectionNav tripId={trip.id} />
      <div className="pt-2">{children}</div>
    </div>
  );
}
