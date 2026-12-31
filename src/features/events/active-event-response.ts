export type ActiveEventResponseInput = {
  event: {
    name: string;
    slug: string;
    year: number;
    isLocked: boolean;
    _count: { movieViewing: number };
    movieViewing: Array<{ movie: { runtime: number | null } }>;
  };
};

export type ActiveEventResponseData = {
  name: string;
  slug: string;
  year: number;
  isLocked: boolean;
  _count: { movieViewing: number };
  _sum: { runtime: number };
};

export function buildActiveEventResponse(
  activeEvent: ActiveEventResponseInput | null,
): { data: ActiveEventResponseData | null } {
  if (!activeEvent) {
    return { data: null };
  }

  const { movieViewing, ...event } = activeEvent.event;

  return {
    data: {
      ...event,
      _sum: {
        runtime: movieViewing.reduce(
          (sum, view) =>
            typeof view.movie.runtime === "number"
              ? sum + view.movie.runtime
              : sum,
          0,
        ),
      },
    },
  };
}
