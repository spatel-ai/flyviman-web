"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import type { Schemas } from "@/lib/api/types";

type Location = Schemas["LocationResponseDto"];

/** A location by its IATA or ICAO code, or null when there is none. */
export function useLocationByCode(code: string) {
  return useQuery({
    queryKey: queryKeys.locationByCode(code),
    queryFn: async () => {
      const { data } = await apiFetch<Location[]>("locations", {
        query: { q: code, pageSize: 1 },
      });
      const first = data[0];
      return first && (first.iata === code || first.icao === code)
        ? first
        : null;
    },
    staleTime: Infinity,
  });
}
