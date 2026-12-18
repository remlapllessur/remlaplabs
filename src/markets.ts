import type { SportsMarket, TeamConfig } from "./types";

const nfl = (abbr: string, name: string, color: string): TeamConfig => ({
  league: "NFL",
  sportPath: "football",
  leaguePath: "nfl",
  abbr,
  name,
  color,
});

const nba = (abbr: string, name: string, color: string): TeamConfig => ({
  league: "NBA",
  sportPath: "basketball",
  leaguePath: "nba",
  abbr,
  name,
  color,
});

const mlb = (abbr: string, name: string, color: string): TeamConfig => ({
  league: "MLB",
  sportPath: "baseball",
  leaguePath: "mlb",
  abbr,
  name,
  color,
});

const nhl = (abbr: string, name: string, color: string): TeamConfig => ({
  league: "NHL",
  sportPath: "hockey",
  leaguePath: "nhl",
  abbr,
  name,
  color,
});

/**
 * Major North American Big 4 pro sports markets.
 * Every visitor is matched to the closest market via Haversine distance.
 */
export const SPORTS_MARKETS: readonly SportsMarket[] = [
  {
    id: "chicago",
    name: "Chicago Metro",
    latitude: 41.8781,
    longitude: -87.6298,
    teams: [
      nfl("chi", "Chicago Bears", "#0B162A"),
      nba("chi", "Chicago Bulls", "#CE1141"),
      mlb("chc", "Chicago Cubs", "#0E3386"),
      mlb("chw", "Chicago White Sox", "#27251F"),
      nhl("chi", "Chicago Blackhawks", "#CF0A2C"),
    ],
  },
  {
    id: "new-york",
    name: "New York Metro",
    latitude: 40.7128,
    longitude: -74.006,
    teams: [
      nfl("nyg", "New York Giants", "#0B2265"),
      nba("ny", "New York Knicks", "#006BB6"),
      mlb("nyy", "New York Yankees", "#132448"),
      nhl("nyr", "New York Rangers", "#0038A8"),
    ],
  },
  {
    id: "los-angeles",
    name: "Los Angeles Metro",
    latitude: 34.0522,
    longitude: -118.2437,
    teams: [
      nfl("lar", "Los Angeles Rams", "#003594"),
      nba("lal", "Los Angeles Lakers", "#552583"),
      mlb("lad", "Los Angeles Dodgers", "#005A9C"),
      nhl("la", "Los Angeles Kings", "#111111"),
    ],
  },
  {
    id: "bay-area",
    name: "San Francisco Bay Area",
    latitude: 37.7749,
    longitude: -122.4194,
    teams: [
      nfl("sf", "San Francisco 49ers", "#AA0000"),
      nba("gs", "Golden State Warriors", "#1D428A"),
      mlb("sf", "San Francisco Giants", "#FD5A1E"),
      nhl("sj", "San Jose Sharks", "#006D75"),
    ],
  },
  {
    id: "dallas",
    name: "Dallas–Fort Worth",
    latitude: 32.7767,
    longitude: -96.797,
    teams: [
      nfl("dal", "Dallas Cowboys", "#041E42"),
      nba("dal", "Dallas Mavericks", "#00538C"),
      mlb("tex", "Texas Rangers", "#003278"),
      nhl("dal", "Dallas Stars", "#006847"),
    ],
  },
  {
    id: "houston",
    name: "Houston Metro",
    latitude: 29.7604,
    longitude: -95.3698,
    teams: [
      nfl("hou", "Houston Texans", "#03202F"),
      nba("hou", "Houston Rockets", "#CE1141"),
      mlb("hou", "Houston Astros", "#002D62"),
      nhl("dal", "Dallas Stars", "#006847"),
    ],
  },
  {
    id: "boston",
    name: "Greater Boston",
    latitude: 42.3601,
    longitude: -71.0589,
    teams: [
      nfl("ne", "New England Patriots", "#002244"),
      nba("bos", "Boston Celtics", "#007A33"),
      mlb("bos", "Boston Red Sox", "#BD3039"),
      nhl("bos", "Boston Bruins", "#FFB81C"),
    ],
  },
  {
    id: "philadelphia",
    name: "Philadelphia Metro",
    latitude: 39.9526,
    longitude: -75.1652,
    teams: [
      nfl("phi", "Philadelphia Eagles", "#004C54"),
      nba("phi", "Philadelphia 76ers", "#006BB6"),
      mlb("phi", "Philadelphia Phillies", "#E81828"),
      nhl("phi", "Philadelphia Flyers", "#F74902"),
    ],
  },
  {
    id: "washington",
    name: "Washington, D.C. Metro",
    latitude: 38.9072,
    longitude: -77.0369,
    teams: [
      nfl("wsh", "Washington Commanders", "#5A1414"),
      nba("wsh", "Washington Wizards", "#002B5C"),
      mlb("wsh", "Washington Nationals", "#AB0003"),
      nhl("wsh", "Washington Capitals", "#C8102E"),
    ],
  },
  {
    id: "miami",
    name: "South Florida",
    latitude: 25.7617,
    longitude: -80.1918,
    teams: [
      nfl("mia", "Miami Dolphins", "#008E97"),
      nba("mia", "Miami Heat", "#98002E"),
      mlb("mia", "Miami Marlins", "#00A3E0"),
      nhl("fla", "Florida Panthers", "#041E42"),
    ],
  },
  {
    id: "atlanta",
    name: "Atlanta Metro",
    latitude: 33.749,
    longitude: -84.388,
    teams: [
      nfl("atl", "Atlanta Falcons", "#A71930"),
      nba("atl", "Atlanta Hawks", "#E03A3E"),
      mlb("atl", "Atlanta Braves", "#13274F"),
      nhl("nsh", "Nashville Predators", "#041E42"),
    ],
  },
  {
    id: "denver",
    name: "Denver Metro",
    latitude: 39.7392,
    longitude: -104.9903,
    teams: [
      nfl("den", "Denver Broncos", "#FB4F14"),
      nba("den", "Denver Nuggets", "#0E2240"),
      mlb("col", "Colorado Rockies", "#33006F"),
      nhl("col", "Colorado Avalanche", "#6F263D"),
    ],
  },
  {
    id: "phoenix",
    name: "Phoenix Metro",
    latitude: 33.4484,
    longitude: -112.074,
    teams: [
      nfl("ari", "Arizona Cardinals", "#97233F"),
      nba("phx", "Phoenix Suns", "#1D1160"),
      mlb("ari", "Arizona Diamondbacks", "#A71930"),
      nhl("vgk", "Vegas Golden Knights", "#B4975A"),
    ],
  },
  {
    id: "seattle",
    name: "Seattle Metro",
    latitude: 47.6062,
    longitude: -122.3321,
    teams: [
      nfl("sea", "Seattle Seahawks", "#002244"),
      nba("por", "Portland Trail Blazers", "#E03A3E"),
      mlb("sea", "Seattle Mariners", "#0C2C56"),
      nhl("sea", "Seattle Kraken", "#001628"),
    ],
  },
  {
    id: "minneapolis",
    name: "Twin Cities",
    latitude: 44.9778,
    longitude: -93.265,
    teams: [
      nfl("min", "Minnesota Vikings", "#4F2683"),
      nba("min", "Minnesota Timberwolves", "#0C2340"),
      mlb("min", "Minnesota Twins", "#002B5C"),
      nhl("min", "Minnesota Wild", "#154734"),
    ],
  },
  {
    id: "detroit",
    name: "Detroit Metro",
    latitude: 42.3314,
    longitude: -83.0458,
    teams: [
      nfl("det", "Detroit Lions", "#0076B6"),
      nba("det", "Detroit Pistons", "#C8102E"),
      mlb("det", "Detroit Tigers", "#0C2340"),
      nhl("det", "Detroit Red Wings", "#CE1126"),
    ],
  },
  {
    id: "cleveland",
    name: "Cleveland Metro",
    latitude: 41.4993,
    longitude: -81.6944,
    teams: [
      nfl("cle", "Cleveland Browns", "#311D00"),
      nba("cle", "Cleveland Cavaliers", "#860038"),
      mlb("cle", "Cleveland Guardians", "#00385D"),
      nhl("cbj", "Columbus Blue Jackets", "#002654"),
    ],
  },
  {
    id: "cincinnati",
    name: "Cincinnati Metro",
    latitude: 39.1031,
    longitude: -84.512,
    teams: [
      nfl("cin", "Cincinnati Bengals", "#FB4F14"),
      nba("ind", "Indiana Pacers", "#002D62"),
      mlb("cin", "Cincinnati Reds", "#C6011F"),
      nhl("cbj", "Columbus Blue Jackets", "#002654"),
    ],
  },
  {
    id: "pittsburgh",
    name: "Pittsburgh Metro",
    latitude: 40.4406,
    longitude: -79.9959,
    teams: [
      nfl("pit", "Pittsburgh Steelers", "#101820"),
      nba("cle", "Cleveland Cavaliers", "#860038"),
      mlb("pit", "Pittsburgh Pirates", "#27251F"),
      nhl("pit", "Pittsburgh Penguins", "#000000"),
    ],
  },
  {
    id: "baltimore",
    name: "Baltimore Metro",
    latitude: 39.2904,
    longitude: -76.6122,
    teams: [
      nfl("bal", "Baltimore Ravens", "#241773"),
      nba("wsh", "Washington Wizards", "#002B5C"),
      mlb("bal", "Baltimore Orioles", "#DF4601"),
      nhl("wsh", "Washington Capitals", "#C8102E"),
    ],
  },
  {
    id: "tampa-bay",
    name: "Tampa Bay",
    latitude: 27.9506,
    longitude: -82.4572,
    teams: [
      nfl("tb", "Tampa Bay Buccaneers", "#D50A0A"),
      nba("orl", "Orlando Magic", "#0077C0"),
      mlb("tb", "Tampa Bay Rays", "#092C5C"),
      nhl("tb", "Tampa Bay Lightning", "#002868"),
    ],
  },
  {
    id: "charlotte",
    name: "Charlotte Metro",
    latitude: 35.2271,
    longitude: -80.8431,
    teams: [
      nfl("car", "Carolina Panthers", "#0085CA"),
      nba("cha", "Charlotte Hornets", "#1D1160"),
      mlb("atl", "Atlanta Braves", "#13274F"),
      nhl("car", "Carolina Hurricanes", "#CC0000"),
    ],
  },
  {
    id: "nashville",
    name: "Nashville Metro",
    latitude: 36.1627,
    longitude: -86.7816,
    teams: [
      nfl("ten", "Tennessee Titans", "#0C2340"),
      nba("mem", "Memphis Grizzlies", "#5D76A9"),
      mlb("atl", "Atlanta Braves", "#13274F"),
      nhl("nsh", "Nashville Predators", "#041E42"),
    ],
  },
  {
    id: "indianapolis",
    name: "Indianapolis Metro",
    latitude: 39.7684,
    longitude: -86.1581,
    teams: [
      nfl("ind", "Indianapolis Colts", "#002C5F"),
      nba("ind", "Indiana Pacers", "#002D62"),
      mlb("cin", "Cincinnati Reds", "#C6011F"),
      nhl("chi", "Chicago Blackhawks", "#CF0A2C"),
    ],
  },
  {
    id: "kansas-city",
    name: "Kansas City Metro",
    latitude: 39.0997,
    longitude: -94.5786,
    teams: [
      nfl("kc", "Kansas City Chiefs", "#E31837"),
      nba("okc", "Oklahoma City Thunder", "#007AC1"),
      mlb("kc", "Kansas City Royals", "#004687"),
      nhl("stl", "St. Louis Blues", "#002F87"),
    ],
  },
  {
    id: "st-louis",
    name: "St. Louis Metro",
    latitude: 38.627,
    longitude: -90.1994,
    teams: [
      nfl("kc", "Kansas City Chiefs", "#E31837"),
      nba("ind", "Indiana Pacers", "#002D62"),
      mlb("stl", "St. Louis Cardinals", "#C41E3A"),
      nhl("stl", "St. Louis Blues", "#002F87"),
    ],
  },
  {
    id: "new-orleans",
    name: "New Orleans Metro",
    latitude: 29.9511,
    longitude: -90.0715,
    teams: [
      nfl("no", "New Orleans Saints", "#101820"),
      nba("no", "New Orleans Pelicans", "#0C2340"),
      mlb("hou", "Houston Astros", "#002D62"),
      nhl("dal", "Dallas Stars", "#006847"),
    ],
  },
  {
    id: "las-vegas",
    name: "Las Vegas Valley",
    latitude: 36.1699,
    longitude: -115.1398,
    teams: [
      nfl("lv", "Las Vegas Raiders", "#000000"),
      nba("lal", "Los Angeles Lakers", "#552583"),
      mlb("lad", "Los Angeles Dodgers", "#005A9C"),
      nhl("vgk", "Vegas Golden Knights", "#B4975A"),
    ],
  },
  {
    id: "milwaukee",
    name: "Milwaukee / Wisconsin",
    latitude: 43.0389,
    longitude: -87.9065,
    teams: [
      nfl("gb", "Green Bay Packers", "#203731"),
      nba("mil", "Milwaukee Bucks", "#00471B"),
      mlb("mil", "Milwaukee Brewers", "#12284B"),
      nhl("chi", "Chicago Blackhawks", "#CF0A2C"),
    ],
  },
  {
    id: "san-diego",
    name: "San Diego Metro",
    latitude: 32.7157,
    longitude: -117.1611,
    teams: [
      nfl("lac", "Los Angeles Chargers", "#0080C6"),
      nba("lac", "LA Clippers", "#C8102E"),
      mlb("sd", "San Diego Padres", "#2F241D"),
      nhl("ana", "Anaheim Ducks", "#F47A38"),
    ],
  },
  {
    id: "salt-lake",
    name: "Salt Lake City",
    latitude: 40.7608,
    longitude: -111.891,
    teams: [
      nfl("den", "Denver Broncos", "#FB4F14"),
      nba("utah", "Utah Jazz", "#002B5C"),
      mlb("col", "Colorado Rockies", "#33006F"),
      nhl("utah", "Utah Hockey Club", "#69B3E7"),
    ],
  },
  {
    id: "buffalo",
    name: "Buffalo / Western NY",
    latitude: 42.8864,
    longitude: -78.8784,
    teams: [
      nfl("buf", "Buffalo Bills", "#00338D"),
      nba("tor", "Toronto Raptors", "#CE1141"),
      mlb("tor", "Toronto Blue Jays", "#134A8E"),
      nhl("buf", "Buffalo Sabres", "#002654"),
    ],
  },
  {
    id: "toronto",
    name: "Greater Toronto",
    latitude: 43.6532,
    longitude: -79.3832,
    teams: [
      nfl("buf", "Buffalo Bills", "#00338D"),
      nba("tor", "Toronto Raptors", "#CE1141"),
      mlb("tor", "Toronto Blue Jays", "#134A8E"),
      nhl("tor", "Toronto Maple Leafs", "#00205B"),
    ],
  },
  {
    id: "montreal",
    name: "Greater Montreal",
    latitude: 45.5017,
    longitude: -73.5673,
    teams: [
      nfl("ne", "New England Patriots", "#002244"),
      nba("bos", "Boston Celtics", "#007A33"),
      mlb("tor", "Toronto Blue Jays", "#134A8E"),
      nhl("mtl", "Montreal Canadiens", "#AF1E2D"),
    ],
  },
  {
    id: "vancouver",
    name: "Metro Vancouver",
    latitude: 49.2827,
    longitude: -123.1207,
    teams: [
      nfl("sea", "Seattle Seahawks", "#002244"),
      nba("por", "Portland Trail Blazers", "#E03A3E"),
      mlb("sea", "Seattle Mariners", "#0C2C56"),
      nhl("van", "Vancouver Canucks", "#00205B"),
    ],
  },
  {
    id: "san-antonio",
    name: "San Antonio / Austin",
    latitude: 29.4241,
    longitude: -98.4936,
    teams: [
      nfl("dal", "Dallas Cowboys", "#041E42"),
      nba("sa", "San Antonio Spurs", "#000000"),
      mlb("hou", "Houston Astros", "#002D62"),
      nhl("dal", "Dallas Stars", "#006847"),
    ],
  },
  {
    id: "portland",
    name: "Portland Metro",
    latitude: 45.5152,
    longitude: -122.6784,
    teams: [
      nfl("sea", "Seattle Seahawks", "#002244"),
      nba("por", "Portland Trail Blazers", "#E03A3E"),
      mlb("sea", "Seattle Mariners", "#0C2C56"),
      nhl("sea", "Seattle Kraken", "#001628"),
    ],
  },
  {
    id: "jacksonville",
    name: "Jacksonville / North FL",
    latitude: 30.3322,
    longitude: -81.6557,
    teams: [
      nfl("jax", "Jacksonville Jaguars", "#006778"),
      nba("orl", "Orlando Magic", "#0077C0"),
      mlb("tb", "Tampa Bay Rays", "#092C5C"),
      nhl("tb", "Tampa Bay Lightning", "#002868"),
    ],
  },
];

const EARTH_RADIUS_MILES = 3958.8;

export function haversineMiles(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_MILES * c;
}

export function findNearestMarket(
  latitude: number,
  longitude: number
): { market: SportsMarket; distanceMiles: number } {
  let closest = SPORTS_MARKETS[0];
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const market of SPORTS_MARKETS) {
    const dist = haversineMiles(latitude, longitude, market.latitude, market.longitude);
    if (dist < bestDistance) {
      bestDistance = dist;
      closest = market;
    }
  }

  return {
    market: closest,
    distanceMiles: Math.round(bestDistance),
  };
}
