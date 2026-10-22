import {
  BatteryCharging,
  BedDouble,
  BriefcaseMedical,
  Compass,
  CookingPot,
  Droplets,
  FileText,
  type LucideIcon,
  Package,
  ShowerHead,
  Shirt,
  Tag,
  Tent,
  Wrench,
} from "lucide-react";

import type { IconTone } from "@/components/ui/icon-square";
import type {
  EquipmentCategory,
  ItemCategory,
} from "@/domain/equipment-categories";

/**
 * Icon and hue per built-in category (design-guidelines §3.2: six hues, an icon on a
 * tinted square). The hue only decorates: the category name is always written next
 * to it. Custom labels and items without a category use the neutral hue.
 */
const STYLES: Record<EquipmentCategory, { icon: LucideIcon; tone: IconTone }> =
  {
    shelter: { icon: Tent, tone: "primary" },
    sleeping: { icon: BedDouble, tone: "violet" },
    cooking: { icon: CookingPot, tone: "warning" },
    food_water: { icon: Droplets, tone: "sky" },
    clothing: { icon: Shirt, tone: "violet" },
    navigation: { icon: Compass, tone: "success" },
    safety_first_aid: { icon: BriefcaseMedical, tone: "rose" },
    tools: { icon: Wrench, tone: "warning" },
    electronics: { icon: BatteryCharging, tone: "sky" },
    documents: { icon: FileText, tone: "primary" },
    toiletries: { icon: ShowerHead, tone: "success" },
    other: { icon: Package, tone: "neutral" },
  };

export function categoryStyle(category: ItemCategory) {
  if (category?.kind === "builtin") return STYLES[category.key];
  if (category?.kind === "custom")
    return { icon: Tag, tone: "neutral" as const };
  return { icon: Package, tone: "neutral" as const };
}
