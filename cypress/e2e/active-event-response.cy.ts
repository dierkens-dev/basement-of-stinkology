/// <reference types="cypress" />

import { buildActiveEventResponse } from "../../src/features/events/active-event-response";

describe("Active event response builder", () => {
  it("returns null for a missing active event row", () => {
    expect(buildActiveEventResponse(null)).to.deep.equal({ data: null });
  });

  it("aggregates runtime safely and preserves summary fields", () => {
    const result = buildActiveEventResponse({
      event: {
        name: "Stinkfest 26",
        slug: "stinkfest-26",
        year: 2026,
        isLocked: true,
        _count: { movieViewing: 3 },
        movieViewing: [
          { movie: { runtime: 120 } },
          { movie: { runtime: null } },
          { movie: { runtime: 90 } },
          { movie: { runtime: "bad" } },
        ],
      },
    });

    expect(result.data).to.deep.equal({
      name: "Stinkfest 26",
      slug: "stinkfest-26",
      year: 2026,
      isLocked: true,
      _count: { movieViewing: 3 },
      _sum: { runtime: 210 },
    });
  });
});
