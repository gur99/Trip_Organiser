import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { todayInTimeZone } from "@/domain/trip-status";
import { getParticipants } from "@/features/membership/queries";
import { TasksView } from "@/features/tasks/components/tasks-view";
import { getTasks } from "@/features/tasks/queries";
import { getTripForMember } from "@/features/trips/queries";
import { getCurrentProfile } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tasks");
  return { title: t("title") };
}

/** "Now" for this request; overdue is computed in the trip's own time zone. */
const requestTime = () => new Date();

/**
 * The trip's shared tasks. Membership is guarded by the trip layout; the database
 * enforces every rule. The server render seeds the client cache.
 */
export default async function TripTasksPage({
  params,
  searchParams,
}: PageProps<"/trips/[tripId]/tasks">) {
  const { tripId } = await params;
  const { view } = await searchParams;
  const [trip, profile] = await Promise.all([
    getTripForMember(tripId),
    getCurrentProfile(),
  ]);
  if (!trip || !profile) notFound();
  const [tasks, participants] = await Promise.all([
    getTasks(trip.id),
    getParticipants(trip.id),
  ]);

  return (
    <TasksView
      tripId={trip.id}
      myUserId={profile.id}
      timezone={trip.timezone}
      serverToday={todayInTimeZone(trip.timezone, requestTime())}
      initialView={view === "mine" ? "mine" : "all"}
      initialTasks={tasks}
      initialParticipants={participants}
    />
  );
}
