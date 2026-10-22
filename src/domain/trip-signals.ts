/**
 * Change signals (D41): one row per trip with a counter per area. Clients compare
 * counters to decide what to refetch; the data itself always comes through RLS.
 * Pure: no framework imports.
 */

export interface TripSignal {
  detailsVersion: number;
  membersVersion: number;
  tasksVersion: number;
  equipmentVersion: number;
}

export interface SignalChanges {
  /** Trip details changed: server-rendered parts must be refreshed. */
  details: boolean;
  /** Membership changed: participants, links and the caller's role. */
  members: boolean;
  /** Tasks changed: only the trip's task list is refetched. */
  tasks: boolean;
  /** Group equipment changed: only the shared equipment list is refetched. */
  equipment: boolean;
}

/** Which areas differ. With no previous signal, nothing is reported as changed. */
export function signalChanges(
  previous: TripSignal | null | undefined,
  next: TripSignal,
): SignalChanges {
  if (!previous) {
    return { details: false, members: false, tasks: false, equipment: false };
  }
  return {
    details: next.detailsVersion !== previous.detailsVersion,
    members: next.membersVersion !== previous.membersVersion,
    tasks: next.tasksVersion !== previous.tasksVersion,
    equipment: next.equipmentVersion !== previous.equipmentVersion,
  };
}

/**
 * Counters only grow, but events and refetches can arrive out of order: keep the
 * highest value of each counter so an older message never undoes a newer one.
 */
export function mergeSignal(
  current: TripSignal | null | undefined,
  incoming: TripSignal,
): TripSignal {
  if (!current) return incoming;
  return {
    detailsVersion: Math.max(current.detailsVersion, incoming.detailsVersion),
    membersVersion: Math.max(current.membersVersion, incoming.membersVersion),
    tasksVersion: Math.max(current.tasksVersion, incoming.tasksVersion),
    equipmentVersion: Math.max(
      current.equipmentVersion,
      incoming.equipmentVersion,
    ),
  };
}
