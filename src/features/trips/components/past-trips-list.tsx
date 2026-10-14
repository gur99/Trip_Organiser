"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Past trips: the first few cards, then a disclosure button for the rest
 * (owner decision 3: six, then "Show all"). Hidden cards are not rendered at all,
 * so their images are not requested until the list is expanded. Focus stays on
 * the button, which announces its state with aria-expanded.
 */
export function PastTripsList({
  visible,
  more,
  total,
  className,
}: {
  visible: React.ReactNode;
  more: React.ReactNode;
  total: number;
  className?: string;
}) {
  const t = useTranslations("home");
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  const hasMore = more !== null;

  return (
    <>
      <ul id={listId} className={className}>
        {visible}
        {expanded ? more : null}
      </ul>
      {hasMore ? (
        <Button
          type="button"
          variant="outline"
          aria-expanded={expanded}
          aria-controls={listId}
          data-testid="show-all-past"
          onClick={() => setExpanded((current) => !current)}
          className="self-center"
        >
          {expanded ? t("showFewerPast") : t("showAllPast", { count: total })}
          <ChevronDown
            aria-hidden
            className={cn("transition-transform", expanded && "rotate-180")}
          />
        </Button>
      ) : null}
    </>
  );
}
