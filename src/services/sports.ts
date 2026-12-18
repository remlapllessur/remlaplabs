import { findNearestMarket } from "../markets";
import type { GameSummary, GeoLocation, SportsData, TeamConfig, TeamResult } from "../types";

interface EspnCompetitor {
  homeAway?: "home" | "away";
  winner?: boolean;
  score?: { value?: number; displayValue?: string } | string;
  team?: {
    abbreviation?: string;
    displayName?: string;
    shortDisplayName?: string;
  };
}

interface EspnCompetition {
  status?: {
    type?: {
      state?: "pre" | "in" | "post";
      completed?: boolean;
      shortDetail?: string;
      description?: string;
    };
  };
  competitors?: EspnCompetitor[];
}

interface EspnEvent {
  date?: string;
  shortName?: string;
  competitions?: EspnCompetition[];
}

interface EspnScheduleResponse {
  team?: {
    displayName?: string;
    abbreviation?: string;
    color?: string;
    logo?: string;
    recordSummary?: string;
  };
  events?: EspnEvent[];
}

function readScore(score: EspnCompetitor["score"]): string | null {
  if (typeof score === "string" && score.trim() !== "") return score.trim();
  if (score && typeof score === "object") {
    if (typeof score.displayValue === "string" && score.displayValue.trim() !== "") {
      return score.displayValue.trim();
    }
    if (typeof score.value === "number" && Number.isFinite(score.value)) {
      return String(Math.round(score.value));
    }
  }
  return null;
}

function parseEventSummary(event: EspnEvent, teamAbbrUpper: string): GameSummary | null {
  const comp = event.competitions?.[0];
  const competitors = comp?.competitors;
  if (!comp || !competitors || competitors.length < 2) return null;

  const mySide =
    competitors.find(
      (c) => c.team?.abbreviation?.toUpperCase() === teamAbbrUpper
    ) ?? competitors[0];
  const oppSide = competitors.find((c) => c !== mySide) ?? competitors[1];

  const state = comp.status?.type?.state ?? "pre";
  const completed = comp.status?.type?.completed === true || state === "post";
  const isLive = state === "in";
  const teamScore = readScore(mySide.score);
  const opponentScore = readScore(oppSide.score);

  let outcome: GameSummary["outcome"] = "UPCOMING";
  if (isLive) {
    outcome = "LIVE";
  } else if (completed) {
    if (mySide.winner === true) {
      outcome = "W";
    } else if (oppSide.winner === true) {
      outcome = "L";
    } else {
      outcome = "T";
    }
  }

  return {
    matchup: event.shortName ?? `${mySide.team?.abbreviation ?? teamAbbrUpper} vs ${oppSide.team?.abbreviation ?? "OPP"}`,
    date: event.date ?? "",
    statusDetail: comp.status?.type?.shortDetail ?? comp.status?.type?.description ?? "",
    isLive,
    isHome: mySide.homeAway === "home",
    teamAbbr: mySide.team?.abbreviation?.toUpperCase() ?? teamAbbrUpper,
    teamScore,
    opponentAbbr: oppSide.team?.abbreviation?.toUpperCase() ?? "OPP",
    opponentName: oppSide.team?.shortDisplayName ?? oppSide.team?.displayName ?? "Opponent",
    opponentScore,
    outcome,
  };
}

async function fetchEspnSchedule(
  team: TeamConfig,
  seasonParam: number | null,
  fetchFn: typeof fetch
): Promise<EspnScheduleResponse | null> {
  const base = `https://site.api.espn.com/apis/site/v2/sports/${team.sportPath}/${team.leaguePath}/teams/${team.abbr}/schedule`;
  const url = seasonParam ? `${base}?season=${seasonParam}` : base;

  const res = await fetchFn(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(5500),
  });
  if (!res.ok) return null;
  return (await res.json()) as EspnScheduleResponse;
}

async function fetchTeamResult(
  team: TeamConfig,
  fetchFn: typeof fetch
): Promise<TeamResult> {
  let data = await fetchEspnSchedule(team, null, fetchFn);
  const hasCurrentResults = (evs: EspnEvent[]) =>
    evs.some((ev) => {
      const st = ev.competitions?.[0]?.status?.type;
      return st && (st.state === "in" || st.completed === true || st.state === "post");
    });

  let seasonState: TeamResult["seasonState"] = "in-season";
  let upcomingFallback: EspnEvent | null = null;

  if (!data?.events || data.events.length === 0 || !hasCurrentResults(data.events)) {
    if (data?.events && data.events.length > 0) {
      upcomingFallback =
        data.events.find((ev) => ev.competitions?.[0]?.status?.type?.state === "pre") ?? null;
    }
    const nowYear = new Date().getUTCFullYear();
    const candidateYears = [nowYear, nowYear - 1];
    for (const yr of candidateYears) {
      const fallback = await fetchEspnSchedule(team, yr, fetchFn);
      if (fallback?.events && hasCurrentResults(fallback.events)) {
        data = fallback;
        seasonState = "offseason";
        break;
      }
    }
  }

  const events = data?.events ?? [];
  const teamAbbrUpper = (data?.team?.abbreviation ?? team.abbr).toUpperCase();

  let liveEvent: EspnEvent | null = null;
  let lastCompleted: EspnEvent | null = null;
  let nextUpcoming: EspnEvent | null = upcomingFallback;

  for (const ev of events) {
    const st = ev.competitions?.[0]?.status?.type;
    if (!st) continue;
    if (st.state === "in") {
      liveEvent = ev;
    } else if (st.completed === true || st.state === "post") {
      lastCompleted = ev;
    } else if (st.state === "pre" && !nextUpcoming) {
      nextUpcoming = ev;
    }
  }

  if (!liveEvent && !nextUpcoming && lastCompleted) {
    const lastDate = Date.parse(lastCompleted.date ?? "");
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    if (Number.isFinite(lastDate) && Date.now() - lastDate > thirtyDaysMs) {
      seasonState = "offseason";
    }
  }

  const primaryEvent = liveEvent ?? lastCompleted;
  const latestGame = primaryEvent ? parseEventSummary(primaryEvent, teamAbbrUpper) : null;
  const nextParsed = nextUpcoming ? parseEventSummary(nextUpcoming, teamAbbrUpper) : null;

  const rawColor = data?.team?.color;
  const normalizedColor = rawColor
    ? rawColor.startsWith("#")
      ? rawColor
      : `#${rawColor}`
    : team.color;

  return {
    league: team.league,
    teamName: data?.team?.displayName ?? team.name,
    abbr: teamAbbrUpper,
    color: normalizedColor,
    logo: data?.team?.logo ?? null,
    record: data?.team?.recordSummary || null,
    seasonState,
    latestGame,
    nextGame: nextParsed
      ? {
          matchup: nextParsed.matchup,
          opponentAbbr: nextParsed.opponentAbbr,
          date: nextParsed.date,
          statusDetail: nextParsed.statusDetail,
        }
      : null,
  };
}

export async function fetchSportsForLocation(
  location: GeoLocation,
  ctx: ExecutionContext,
  fetchFn: typeof fetch = fetch
): Promise<SportsData> {
  const { market, distanceMiles } = findNearestMarket(location.latitude, location.longitude);

  const cacheKey = new Request(`https://cache.remlaplabs.internal/sports/v3/${market.id}`);
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) {
    const cachedData = (await cached.json()) as SportsData;
    return {
      ...cachedData,
      market: {
        ...cachedData.market,
        distanceMiles,
      },
    };
  }

  const settled = await Promise.allSettled(
    market.teams.map((team) => fetchTeamResult(team, fetchFn))
  );

  const teams: TeamResult[] = settled.map((result, idx) => {
    if (result.status === "fulfilled") {
      return result.value;
    }
    const fallback = market.teams[idx];
    return {
      league: fallback.league,
      teamName: fallback.name,
      abbr: fallback.abbr.toUpperCase(),
      color: fallback.color,
      logo: null,
      record: null,
      seasonState: "in-season",
      latestGame: null,
      nextGame: null,
    };
  });

  const payload: SportsData = {
    market: {
      id: market.id,
      name: market.name,
      distanceMiles,
    },
    teams,
    fetchedAt: new Date().toISOString(),
  };

  ctx.waitUntil(
    cache.put(
      cacheKey,
      new Response(JSON.stringify(payload), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=300",
        },
      })
    )
  );

  return payload;
}
