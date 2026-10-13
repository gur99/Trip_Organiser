import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    parts.length > 1
      ? parts[0][0] + parts[parts.length - 1][0]
      : (parts[0] ?? "?").slice(0, 2)
  ).toUpperCase();
}

/** Profile photo with an initials fallback. Decorative unless `alt` is given. */
export function UserAvatar({
  name,
  url,
  alt,
  className,
}: {
  name: string;
  url: string | null;
  alt?: string;
  className?: string;
}) {
  return (
    <Avatar className={cn("size-8", className)}>
      {url ? <AvatarImage src={url} alt={alt ?? ""} /> : null}
      <AvatarFallback aria-hidden={alt ? undefined : true}>
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
