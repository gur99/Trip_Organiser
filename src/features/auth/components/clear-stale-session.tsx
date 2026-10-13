"use client";

import { useEffect } from "react";

import { clearStaleSession } from "../actions";

/** Drops a revoked session's leftover cookies once the sign-in page is shown. */
export function ClearStaleSession() {
  useEffect(() => {
    void clearStaleSession();
  }, []);
  return null;
}
