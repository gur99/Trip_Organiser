import { TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { CoverManager } from "@/features/trips/components/cover-manager";
import { DeleteTripDialog } from "@/features/trips/components/delete-trip-dialog";
import { TripDetailsList } from "@/features/trips/components/trip-details-list";
import { TripForm } from "@/features/trips/components/trip-form";
import {
  getCoverUrls,
  getTripForMember,
  tripFormValues,
} from "@/features/trips/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("trip.settings");
  return { title: t("title") };
}

function Section({
  id,
  title,
  className,
  children,
}: {
  id: string;
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`flex flex-col gap-4 rounded-2xl border p-4 ${className ?? ""}`}
    >
      <h2 id={id} className="font-medium">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Owner: edit details, manage the cover, delete the trip. Editor: details are
 * read-only. The UI only reflects the rules; the database enforces them.
 */
export default async function TripSettingsPage({
  params,
}: PageProps<"/trips/[tripId]/settings">) {
  const trip = await getTripForMember((await params).tripId);
  if (!trip) notFound();
  const t = await getTranslations("trip.settings");
  const isOwner = trip.myRole === "owner";

  if (!isOwner) {
    return (
      <div className="flex flex-col gap-6">
        <h2 className="sr-only">{t("title")}</h2>
        <Section id="settings-details" title={t("detailsTitle")}>
          <p className="text-sm text-muted-foreground">{t("readOnly")}</p>
          <TripDetailsList trip={trip} />
        </Section>
      </div>
    );
  }

  const coverUrl = (await getCoverUrls([trip], "cover"))[trip.id] ?? null;

  return (
    <div className="flex flex-col gap-6">
      <h2 className="sr-only">{t("title")}</h2>
      {trip.deletionStarted ? (
        <div
          role="status"
          data-testid="deletion-pending"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"
        >
          <TriangleAlert
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-destructive"
          />
          <div>
            <p className="font-medium">{t("deletionPendingTitle")}</p>
            <p>{t("deletionPendingBody")}</p>
          </div>
        </div>
      ) : null}

      <Section id="settings-details" title={t("detailsTitle")}>
        <TripForm
          mode="edit"
          trip={{
            id: trip.id,
            version: trip.version,
            values: tripFormValues(trip),
          }}
        />
      </Section>

      <Section id="settings-cover" title={t("coverTitle")}>
        <CoverManager
          tripId={trip.id}
          tripName={trip.name}
          coverUrl={coverUrl}
          disabled={trip.deletionStarted}
        />
      </Section>

      <Section
        id="settings-danger"
        title={t("dangerTitle")}
        className="border-destructive/40"
      >
        <p className="text-sm">{t("deleteIntro")}</p>
        <DeleteTripDialog
          tripId={trip.id}
          tripName={trip.name}
          otherParticipants={trip.participantCount - 1}
          triggerLabel={t("deleteButton")}
        />
      </Section>
    </div>
  );
}
