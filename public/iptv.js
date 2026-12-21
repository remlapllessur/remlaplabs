(() => {
  "use strict";

  const STORAGE_KEYS = {
    favorites: "remlaplabs_iptv_favorites_v1",
    favSeedV2: "remlaplabs_iptv_fav_seed_v2",
    vodWatchlist: "remlaplabs_iptv_watchlist_v1",
    vodProgress: "remlaplabs_iptv_vod_progress_v1",
    customChannels: "remlaplabs_iptv_custom_channels_v1",
    dvrTimers: "remlaplabs_iptv_dvr_timers_v1",
    prefs: "remlaplabs_iptv_prefs_v1",
  };

  const DVR_DB_NAME = "remlap_iptv_dvr_v1";
  const DVR_STORE_NAME = "recordings";
  const CAST_CHANNEL_NAME = "remlap_iptv_cast_v1";

  /* ========================================================================
     1. CURATED 78-CHANNEL PLUTO-STYLE LINEUP (VERIFIED LIVE + BACKUP FAILOVER)
     ======================================================================== */

  const FLAGSHIP_CHANNELS = [
    // 100s — News & World
    {
      id: "abc-news-live",
      number: 101,
      name: "ABC News Live",
      category: "News & World",
      featured: true,
      resolution: "1080p",
      monogram: "ABC",
      palette: ["#c2410c", "#7c2d12"],
      logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/63/ABC_News_Live_logo_2021.svg/512px-ABC_News_Live_logo_2021.svg.png",
      streamUrl: "https://abcnews-livestreams.akamaized.net/out/v1/6a597119dbd5428a82dc11a2f514a1a2/abcn-live-10-cmaf-manifest/abcn-live-10-index.m3u8",
      shows: [
        { title: "ABC News Live Prime", dur: 60, desc: "Breaking national and international headlines, live investigative desk reports, and global correspondent briefings." },
        { title: "World News Now Desk", dur: 60, desc: "Round-the-clock live coverage of developing stories from Washington, New York, London, and Asia." },
        { title: "In Context: Special Report", dur: 30, desc: "Deep-dive interviews with policy makers, economists, and science correspondents on the day's top story." },
        { title: "America Tonight Live", dur: 60, desc: "Evening coast-to-coast live news updates, severe weather tracking, and market wrap-ups." },
      ],
    },
    {
      id: "nbc-news-now",
      number: 102,
      name: "NBC News NOW",
      category: "News & World",
      featured: true,
      resolution: "1080p",
      monogram: "NBC",
      palette: ["#0369a1", "#0c4a6e"],
      logo: "https://i.imgur.com/JZt2qh5.png",
      streamUrl: "https://d1si3n1st4nkgb.cloudfront.net/10502/88896001/hls/master.m3u8?ads.xumo_channelId=88896001",
      shows: [
        { title: "Top Story with Tom Llamas", dur: 60, desc: "The biggest breaking stories of the hour with live field reporting from NBC News bureaus worldwide." },
        { title: "Hallie Jackson NOW", dur: 60, desc: "Live Washington political reporting, Capitol Hill updates, and national news analysis." },
        { title: "Meet the Press NOW", dur: 60, desc: "Daily political panel discussions, polling breakdowns, and newsmaker interviews." },
      ],
    },
    {
      id: "cbs-news-chicago",
      number: 103,
      name: "CBS News Chicago",
      category: "News & World",
      featured: true,
      resolution: "HD",
      monogram: "CBS2",
      palette: ["#1d4ed8", "#1e3a8a"],
      logo: null,
      plutoId: "5eb1aeb2fd4b8a00076c2047",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5eb1aeb2fd4b8a00076c2047/master.m3u8",
      shows: [
        { title: "CBS News Chicago Live", dur: 60, desc: "Live Chicagoland and DuPage/Cook County breaking news, First Alert Doppler radar, Metra/expressway updates, and Chicago sports." },
        { title: "Chicagoland Evening Edition", dur: 60, desc: "In-depth reporting from downtown Chicago and surrounding suburbs." },
      ],
    },
    {
      id: "cbs-news-247",
      number: 104,
      name: "CBS News 24/7",
      category: "News & World",
      featured: false,
      resolution: "HD",
      monogram: "CBSN",
      palette: ["#0f766e", "#134e4a"],
      logo: null,
      plutoId: "5a6b92f6e22a617379789618",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5a6b92f6e22a617379789618/master.m3u8",
      shows: [
        { title: "CBS News 24/7 National Stream", dur: 60, desc: "Anchored live national and global breaking news coverage from CBS News headquarters in New York and Washington." },
        { title: "CBS News Prime", dur: 60, desc: "Original reporting, 60 Minutes segments, and live global correspondents." },
      ],
    },
    {
      id: "scripps-news",
      number: 105,
      name: "Scripps News",
      category: "News & World",
      featured: false,
      resolution: "1080p",
      monogram: "SN",
      palette: ["#b45309", "#78350f"],
      logo: "https://i.imgur.com/W0Jvi5o.png",
      streamUrl: "https://aka-live1050.delivery.roku.com/a48b72c9-5755-4ede-9dac-9e51e4ca5cc8/t2-origin/out/v1/live.m3u8",
      shows: [
        { title: "Scripps News Live", dur: 60, desc: "Fact-focused national reporting from correspondents embedded in 50+ US local markets." },
        { title: "In Real Life Documentary", dur: 60, desc: "On-the-ground investigative journalism examining the issues shaping American communities." },
      ],
    },
    {
      id: "reuters-tv",
      number: 106,
      name: "Reuters TV",
      category: "News & World",
      featured: false,
      resolution: "1080p",
      monogram: "RTR",
      palette: ["#ea580c", "#7c2d12"],
      logo: "https://i.imgur.com/6eQ2nCJ.png",
      streamUrl: "https://amg00453-reuters-amg00453c1-rakuten-uk-2110.playouts.now.amagi.tv/playlist/amg00453-reuters-reuters-rakutenuk/playlist.m3u8",
      shows: [
        { title: "Reuters World Wire Live", dur: 30, desc: "Unfiltered live dispatches and global market flashes from 200+ Reuters bureaus." },
        { title: "Global Markets & Geopolitics", dur: 60, desc: "International financial coverage, central bank decisions, and diplomatic summits." },
      ],
    },
    {
      id: "bloomberg-originals",
      number: 107,
      name: "Bloomberg Originals",
      category: "News & World",
      featured: false,
      resolution: "1080p",
      monogram: "BBG",
      palette: ["#0284c7", "#0f172a"],
      logo: null,
      streamUrl: "https://bloomberg.com/media-manifest/streams/qt.m3u8",
      shows: [
        { title: "Hello World with Ashlee Vance", dur: 60, desc: "Inside the labs, rocket factories, and silicon foundries building tomorrow's technology." },
        { title: "The Future with Hannah Fry", dur: 30, desc: "Exploring breakthrough science, quantum computing, fusion energy, and robotics." },
      ],
    },
    {
      id: "dw-english",
      number: 108,
      name: "DW English",
      category: "News & World",
      featured: false,
      resolution: "1080p",
      monogram: "DW",
      palette: ["#0e7490", "#164e63"],
      logo: "https://i.imgur.com/8MRNFb9.png",
      streamUrl: "https://amg01644-amg01644c1-amgplt0343.playout.now3.amagi.tv/ts-eu-w1-n2/playlist/amg01644-amg01644c1-amgplt0343/playlist.m3u8",
      shows: [
        { title: "DW News Berlin", dur: 30, desc: "European and international news perspective live from Deutsche Welle studios in Berlin." },
        { title: "DW Documentary Special", dur: 60, desc: "Award-winning international long-form documentaries on geopolitics, climate, and culture." },
      ],
    },
    {
      id: "al-jazeera-en",
      number: 109,
      name: "Al Jazeera English",
      category: "News & World",
      featured: false,
      resolution: "1080p",
      monogram: "AJE",
      palette: ["#d97706", "#78350f"],
      logo: "https://i.imgur.com/7bRVpnu.png",
      streamUrl: "https://live-hls-apps-aje-fa.getaj.net/AJE/index.m3u8",
      shows: [
        { title: "Newshour Global", dur: 60, desc: "Comprehensive international news hour with live field reports from over 70 countries." },
        { title: "Inside Story", dur: 30, desc: "Analytical debate with international guests unpacking the day's top global headline." },
      ],
    },
    {
      id: "nhk-world",
      number: 110,
      name: "NHK World-Japan",
      category: "News & World",
      featured: false,
      resolution: "1080p",
      monogram: "NHK",
      palette: ["#dc2626", "#7f1d1d"],
      logo: null,
      streamUrl: "https://cdn.pishow.tv/ott/live/455/master.m3u8",
      shows: [
        { title: "NHK Newsline Tokyo", dur: 30, desc: "Live Asian and international news updates broadcast from Tokyo on the hour." },
        { title: "Begin Japanology", dur: 30, desc: "Exploring Japanese craftsmanship, culinary mastery, architecture, and design heritage." },
      ],
    },
    {
      id: "sky-news",
      number: 111,
      name: "Sky News International",
      category: "News & World",
      featured: false,
      resolution: "HD",
      monogram: "SKY",
      palette: ["#b91c1c", "#450a0a"],
      logo: "https://d2n0069hmnqmmx.cloudfront.net/epgdata/1.0/newchanlogos/512/512/skychb1404.png",
      streamUrl: "https://dash4.antik.sk/live/test_skynews/playlist.m3u8",
      shows: [
        { title: "Sky News Today", dur: 60, desc: "Breaking UK, European, and world news live from Westminster and Osterley." },
        { title: "The World Tonight", dur: 60, desc: "Evening global foreign affairs coverage and eyewitness dispatches." },
      ],
    },

    // 140s — Weather & Forces of Nature
    {
      id: "weathernation",
      number: 141,
      name: "WeatherNation",
      category: "Weather",
      featured: false,
      resolution: "1080p",
      monogram: "WN",
      palette: ["#0284c7", "#1e3a8a"],
      logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/WeatherNation_Logo.svg/512px-WeatherNation_Logo.svg.png",
      streamUrl: "https://aka-live1050.delivery.roku.com/90ba101a-eef0-4c48-b464-b5ef935b5dcb/t2-origin/out/v1/live.m3u8",
      shows: [
        { title: "National Radar & Storm Watch", dur: 60, desc: "24/7 meteorologist-led live Doppler radar, regional forecasts, and severe weather tracking." },
        { title: "Coast-to-Coast Outlook", dur: 30, desc: "Jet stream diagnostics, travel corridor weather, and 7-day regional temperature maps." },
      ],
    },
    {
      id: "accuweather-now",
      number: 142,
      name: "AccuWeather NOW",
      category: "Weather",
      featured: false,
      resolution: "1080p",
      monogram: "ACCU",
      palette: ["#ea580c", "#9a3412"],
      logo: "https://i.imgur.com/M8wbVYK.png",
      streamUrl: "https://cdn-ue1-prod.tsv2.amagi.tv/linear/amg00684-accuweather-accuweather-plex/playlist.m3u8",
      shows: [
        { title: "AccuWeather Prime Forecast", dur: 30, desc: "RealFeel forecasts, storm chaser field video, and extreme climate explainers." },
        { title: "Severe Weather Desk", dur: 60, desc: "Live atmospheric tracking across North America with AccuWeather senior meteorologists." },
      ],
    },
    {
      id: "weatherspy",
      number: 143,
      name: "WeatherSpy",
      category: "Weather",
      featured: false,
      resolution: "720p",
      monogram: "WSPY",
      palette: ["#0369a1", "#0f172a"],
      logo: "https://i.imgur.com/GTxN2nH.png",
      relayFirst: true,
      streamUrl: "https://d12gab6t5iutxf.cloudfront.net/playlist.m3u8",
      backupUrls: ["https://jukin-weatherspy-2-au.samsung.wurl.tv/playlist.m3u8"],
      shows: [
        { title: "Eye of the Storm: Raw Footage", dur: 60, desc: "Close-range tornado intercepts, hurricane storm surges, avalanches, and jaw-dropping forces of nature." },
        { title: "Extreme Elements", dur: 30, desc: "Caught-on-camera extreme weather encounters from storm chasers around the world." },
      ],
    },

    // 200s — Stunts, Sports & Action ("People Are Awesome and similar stuff")
    {
      id: "people-are-awesome",
      number: 201,
      name: "People Are Awesome",
      category: "Sports & Action",
      featured: true,
      resolution: "1080p",
      monogram: "PAA",
      palette: ["#ea580c", "#7c2d12"],
      logo: "https://i.imgur.com/MsIx7Ax.png",
      streamUrl: "https://3ab76e42.wurl.com/master/f36d25e7e52f1ba8d7e56eb859c636563214f541/UmFrdXRlblRWLWV1X1Blb3BsZUFyZUF3ZXNvbWVfSExT/playlist.m3u8",
      backupUrls: [
        "https://mumbai-edge.smartplaytv.in/PeopleAreAwesome/index.m3u8",
      ],
      shows: [
        { title: "People Are Awesome: Superhuman Stunts", dur: 30, desc: "Extraordinary parkour, wingsuit proximity flights, trick shots, BMX flips, and everyday humans pulling off the impossible." },
        { title: "Next Level Skills & World Records", dur: 30, desc: "Non-stop high-adrenaline athletic feats, skate mastery, and gravity-defying compilations." },
        { title: "Creators & Daredevils Spotlight", dur: 60, desc: "Behind the scenes with the athletes, stunt performers, and makers pushing human limits." },
      ],
    },
    {
      id: "red-bull-tv",
      number: 202,
      name: "Red Bull TV",
      category: "Sports & Action",
      featured: true,
      resolution: "1080p",
      monogram: "RBTV",
      palette: ["#dc2626", "#1e293b"],
      logo: "https://images.pluto.tv/channels/5e7cb84a172a0f0007da69e4/colorLogoPNG.png",
      streamUrl: "https://0b73ace69ebb45eaa249bb87837cb958.mediatailor.us-west-2.amazonaws.com/v1/master/ba62fe743df0fe93366eba3a257d792884136c7f/LINEAR-644-WORBUSENFAST-LG_US/644/lgtv/hls/master/playlist.m3u8",
      shows: [
        { title: "Red Bull Rampage & Freeride", dur: 60, desc: "High-adrenaline mountain bike freeride lines, rally raids, and big-wave surfing expeditions." },
        { title: "Motorsport Paddock Insider", dur: 60, desc: "Behind the visor at Formula racing, drift championships, and Dakar desert stages." },
      ],
    },
    {
      id: "wipeout-tv",
      number: 203,
      name: "Wipeout",
      category: "Sports & Action",
      featured: true,
      resolution: "1080p",
      monogram: "WIPE",
      palette: ["#dc2626", "#172554"],
      logo: null,
      streamUrl: "https://amg00627-banijaygroup-wipeoutxtraau-samsungau-ashbl.amagi.tv/playlist/amg00627-banijaygroup-wipeoutxtraau-samsungau/playlist.m3u8",
      backupPlutoId: "6909e5c3a3a4b49706b8373b",
      shows: [
        { title: "Wipeout: Big Balls Obstacle Course", dur: 60, desc: "Contestants take on the world's largest extreme obstacle course with hilarious splashdowns and epic saves." },
        { title: "Wipeout Zone Finals", dur: 60, desc: "High-energy obstacle runs, Sweeper challenges, and championship sprints." },
      ],
    },
    {
      id: "ridiculousness-tv",
      number: 204,
      name: "Ridiculousness",
      category: "Sports & Action",
      featured: true,
      resolution: "HD",
      monogram: "RDC",
      palette: ["#e11d48", "#18181b"],
      logo: null,
      plutoId: "6996296087742204bff43147",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/6996296087742204bff43147/master.m3u8",
      backupUrls: ["https://30a-tv.com/feeds/720p/63.m3u8"],
      shows: [
        { title: "Ridiculousness: Viral Stunts & Wipeouts", dur: 30, desc: "Rob Dyrdek and panel break down the internet's wildest backyard stunts, skate slams, and viral clips." },
        { title: "Full Send Marathon", dur: 30, desc: "Rapid-fire viral stunt commentary and guest specials." },
      ],
    },
    {
      id: "monster-jam",
      number: 205,
      name: "Monster Jam",
      category: "Sports & Action",
      featured: false,
      resolution: "HD",
      monogram: "MJAM",
      palette: ["#ca8a04", "#18181b"],
      logo: null,
      plutoId: "65c69b683ba51e00084534a3",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/65c69b683ba51e00084534a3/master.m3u8",
      shows: [
        { title: "Monster Jam Stadium Freestyle", dur: 60, desc: "12,000-pound monster trucks including Grave Digger and Max-D launch into stadium backflips and two-wheel skills." },
        { title: "World Finals Racing", dur: 60, desc: "Head-to-head stadium dirt racing and pit engineering." },
      ],
    },
    {
      id: "top-gear",
      number: 206,
      name: "Top Gear",
      category: "Sports & Action",
      featured: true,
      resolution: "1080p",
      monogram: "GEAR",
      palette: ["#0284c7", "#0f172a"],
      logo: "https://i.imgur.com/S6Su6QH.png",
      streamUrl: "https://amg00793-amg00793c5-vizio-us-2666.playouts.now.amagi.tv/playlist/amg00793-bbcstudios-bbctopgear8minother-vizious/playlist.m3u8",
      backupPlutoId: "636adc255bcf470007d6e0e2",
      shows: [
        { title: "Top Gear: Supercar Challenges", dur: 60, desc: "Epic cross-continent road trips, outrageous homemade amphibians, and Stig hot laps around the Top Gear test track." },
        { title: "Top Gear Specials Marathon", dur: 60, desc: "Iconic automotive adventures and engineering stunts." },
      ],
    },
    {
      id: "torque-by-history",
      number: 207,
      name: "Torque by History",
      category: "Sports & Action",
      featured: false,
      resolution: "HD",
      monogram: "TORQ",
      palette: ["#b45309", "#1c1917"],
      logo: null,
      plutoId: "6aab1ef220ec28a21adca712",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/6aab1ef220ec28a21adca712/master.m3u8",
      shows: [
        { title: "Counting Cars & Custom Builds", dur: 60, desc: "High-horsepower muscle restorations, custom motorcycles, and garage engineering from HISTORY." },
      ],
    },
    {
      id: "xtreme-outdoor-history",
      number: 208,
      name: "Xtreme Outdoor by HISTORY",
      category: "Sports & Action",
      featured: false,
      resolution: "HD",
      monogram: "XTRM",
      palette: ["#15803d", "#1c1917"],
      logo: null,
      plutoId: "6000a6f4c3f8550008fc9b91",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/6000a6f4c3f8550008fc9b91/master.m3u8",
      shows: [
        { title: "Ice Road Truckers & Mountain Men", dur: 60, desc: "Rugged frontier survival, Arctic haulers, Ax Men, and extreme backcountry work from HISTORY." },
      ],
    },
    {
      id: "nfl-channel",
      number: 209,
      name: "NFL Channel",
      category: "Sports & Action",
      featured: true,
      resolution: "HD",
      monogram: "NFL",
      palette: ["#1d4ed8", "#172554"],
      logo: null,
      plutoId: "5ced7d5df64be98e07ed47b6",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5ced7d5df64be98e07ed47b6/master.m3u8",
      shows: [
        { title: "NFL Game Replays & Mic'd Up", dur: 60, desc: "NFL Films classics, Hard Knocks, Super Bowl archives, and weekly gridiron breakdowns." },
      ],
    },
    {
      id: "nba-channel",
      number: 210,
      name: "The NBA Channel",
      category: "Sports & Action",
      featured: false,
      resolution: "HD",
      monogram: "NBA",
      palette: ["#c2410c", "#172554"],
      logo: null,
      plutoId: "6792c30abc03978b9b8bb832",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/6792c30abc03978b9b8bb832/master.m3u8",
      shows: [
        { title: "NBA Hardwood Classics & Highlights", dur: 60, desc: "Historic playoff finishes, nightly Top 10 dunks, and NBA Films documentaries." },
      ],
    },
    {
      id: "mlb-channel",
      number: 211,
      name: "MLB",
      category: "Sports & Action",
      featured: false,
      resolution: "HD",
      monogram: "MLB",
      palette: ["#b91c1c", "#172554"],
      logo: null,
      plutoId: "5e66968a70f34c0007d050be",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5e66968a70f34c0007d050be/master.m3u8",
      shows: [
        { title: "MLB Vault & Diamond Highlights", dur: 60, desc: "World Series classics, no-hitters, ballpark stories, and Major League Baseball highlights." },
      ],
    },
    {
      id: "ufc-channel",
      number: 212,
      name: "UFC",
      category: "Sports & Action",
      featured: false,
      resolution: "HD",
      monogram: "UFC",
      palette: ["#dc2626", "#09090b"],
      logo: null,
      plutoId: "677d9adfa9a51b0008497fa0",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/677d9adfa9a51b0008497fa0/master.m3u8",
      shows: [
        { title: "UFC Octagon Classics", dur: 60, desc: "Legendary championship bouts, knockouts, and UFC Countdown specials." },
      ],
    },
    {
      id: "cbs-sports-hq",
      number: 213,
      name: "CBS Sports HQ",
      category: "Sports & Action",
      featured: false,
      resolution: "HD",
      monogram: "CBSS",
      palette: ["#0369a1", "#172554"],
      logo: null,
      plutoId: "5e9f2c05172a0f0007db4786",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5e9f2c05172a0f0007db4786/master.m3u8",
      shows: [
        { title: "CBS Sports HQ Live Scores & Highlights", dur: 60, desc: "24/7 live sports news, scores, injury updates, and game-day analysis." },
      ],
    },
    {
      id: "fox-sports",
      number: 214,
      name: "FOX Sports",
      category: "Sports & Action",
      featured: false,
      resolution: "HD",
      monogram: "FOXS",
      palette: ["#1e40af", "#0f172a"],
      logo: null,
      plutoId: "5a74b8e1e22a61737979c6bf",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5a74b8e1e22a61737979c6bf/master.m3u8",
      shows: [
        { title: "FOX Sports Live Desk", dur: 60, desc: "College football, NFL, motorsport, and national sports studio coverage." },
      ],
    },
    {
      id: "nhra-tv",
      number: 215,
      name: "NHRA Drag Racing TV",
      category: "Sports & Action",
      featured: false,
      resolution: "1080p",
      monogram: "NHRA",
      palette: ["#dc2626", "#18181b"],
      logo: null,
      streamUrl: "https://d265y4sk8257lt.cloudfront.net/nh.m3u8",
      shows: [
        { title: "11,000-HP Top Fuel & Funny Car Nationals", dur: 60, desc: "330-mph nitromethane drag racing finals and pit lane rebuilds." },
      ],
    },
    {
      id: "world-poker-tour",
      number: 216,
      name: "World Poker Tour",
      category: "Sports & Action",
      featured: false,
      resolution: "1080p",
      monogram: "WPT",
      palette: ["#991b1b", "#0f172a"],
      logo: null,
      streamUrl: "https://d2e00kr7m9coe4.cloudfront.net/scheduler/scheduleMaster/406.m3u8",
      backupPlutoId: "5616f9c0ada51f8004c4b091",
      shows: [
        { title: "WPT Final Table Showdown", dur: 60, desc: "High-stakes Texas Hold'em championship final tables and all-in bluffs." },
      ],
    },
    {
      id: "acc-digital-network",
      number: 217,
      name: "ACC Digital Network",
      category: "Sports & Action",
      featured: false,
      resolution: "1080p",
      monogram: "ACC",
      palette: ["#0369a1", "#172554"],
      logo: "https://i.imgur.com/V6Kaqha.png",
      streamUrl: "https://raycom-accdn-firetv.amagi.tv/playlist.m3u8",
      shows: [
        { title: "ACC Gridiron & Hardwood Classics", dur: 60, desc: "Condensed game replays, iconic finishes, and studio highlights from Atlantic Coast Conference athletics." },
      ],
    },
    {
      id: "acl-cornhole",
      number: 218,
      name: "ACL Cornhole TV",
      category: "Sports & Action",
      featured: false,
      resolution: "1080p",
      monogram: "ACL",
      palette: ["#b91c1c", "#1e293b"],
      logo: "https://i.imgur.com/lBIq2ZD.png",
      streamUrl: "https://bbb-aclco-victoryplus.otteravision.com/bbb/aclco/aclco.m3u8",
      shows: [
        { title: "ACL Pro Shootout Championship", dur: 60, desc: "American Cornhole League national tournament finals and pro doubles showdowns." },
      ],
    },
    {
      id: "danger-tv",
      number: 219,
      name: "Danger TV",
      category: "Sports & Action",
      featured: false,
      resolution: "1080p",
      monogram: "DNGR",
      palette: ["#ca8a04", "#422006"],
      logo: "https://i.imgur.com/4aTk45R.png",
      streamUrl: "https://wurldangertv.global.transmit.live/hls/6862ae41cebca70ae8b8c068/v1/dangertv/vizio_us/latest/main/hls/playlist.m3u8",
      shows: [
        { title: "Coast Guard Storm Rescue", dur: 60, desc: "High-seas helicopter rescues, storm intercepts, and extreme survival missions." },
      ],
    },

    // 300s — Movies & Classics
    {
      id: "mst3k",
      number: 301,
      name: "Mystery Science Theater 3000",
      category: "Movies & Classics",
      featured: true,
      resolution: "1080p",
      monogram: "MST3K",
      palette: ["#d97706", "#1e293b"],
      logo: "https://i.imgur.com/8KWjY4o.png",
      streamUrl: "https://d1c73nj8qxp55a.cloudfront.net/Mystery_Science_Theater_3000.m3u8",
      backupPlutoId: "545943f1c9f133a519bbac92",
      shows: [
        { title: "MST3K: Space Mutiny Experiment", dur: 90, desc: "Aboard the Satellite of Love, Mike, Crow T. Robot, and Tom Servo riff glorious cheesy sci-fi cinema." },
        { title: "MST3K: Manos Hands of Fate", dur: 90, desc: "Joel and the Bots endure one of cult cinema's most famously bizarre B-movies with non-stop riffs." },
      ],
    },
    {
      id: "artflix-classics",
      number: 302,
      name: "ARTFLIX Movie Classics",
      category: "Movies & Classics",
      featured: false,
      resolution: "720p",
      monogram: "ART",
      palette: ["#b45309", "#292524"],
      logo: "https://i.imgur.com/5pOZQB4.png",
      streamUrl: "https://amogonetworx-artflix-1-nl.samsung.wurl.tv/playlist.m3u8",
      shows: [
        { title: "Golden Age Cinema Showcase", dur: 90, desc: "Restored mid-century theatrical features, European cinema gems, and timeless dramatic performances." },
      ],
    },
    {
      id: "24hr-free-movies",
      number: 303,
      name: "24 Hour Free Movies",
      category: "Movies & Classics",
      featured: false,
      resolution: "720p",
      monogram: "24M",
      palette: ["#e11d48", "#4c0519"],
      logo: "https://i.imgur.com/iSVnzR1.png",
      streamUrl: "https://d1j2u714xk898n.cloudfront.net/scheduler/scheduleMaster/145.m3u8",
      shows: [
        { title: "Double Feature Drive-In", dur: 90, desc: "Non-stop theatrical mysteries, vintage thrillers, sci-fi adventures, and Saturday matinee features." },
      ],
    },
    {
      id: "grjngo-westerns",
      number: 304,
      name: "Grjngo Western Movies",
      category: "Movies & Classics",
      featured: false,
      resolution: "720p",
      monogram: "WEST",
      palette: ["#a16207", "#451a03"],
      logo: "https://i.imgur.com/wFqhK3p.png",
      streamUrl: "https://amogonetworx-grjngo-3-dk.samsung.wurl.tv/playlist.m3u8",
      shows: [
        { title: "High Noon Frontier Feature", dur: 90, desc: "Spaghetti westerns, dusty frontier showdowns, and classic cavalry epics." },
      ],
    },
    {
      id: "30a-classic-movies",
      number: 305,
      name: "30A Classic Movies",
      category: "Movies & Classics",
      featured: false,
      resolution: "720p",
      monogram: "30AM",
      palette: ["#0f766e", "#1c1917"],
      logo: null,
      streamUrl: "https://30a-tv.com/feeds/pzaz/30atvmovies.m3u8",
      shows: [
        { title: "Vintage Hollywood Vault", dur: 90, desc: "Beloved black-and-white comedies, screwball romances, and noir detective tales." },
      ],
    },
    {
      id: "universal-monsters",
      number: 306,
      name: "Universal Monsters",
      category: "Movies & Classics",
      featured: false,
      resolution: "HD",
      monogram: "MONS",
      palette: ["#15803d", "#09090b"],
      logo: null,
      plutoId: "65a9b20f0c7ff50008d3a3b6",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/65a9b20f0c7ff50008d3a3b6/master.m3u8",
      shows: [
        { title: "Classic Creature Double Feature", dur: 90, desc: "Dracula, Frankenstein, The Wolf Man, The Mummy, and Creature from the Black Lagoon." },
      ],
    },

    // 400s — Sci-Fi & True Crime
    {
      id: "star-trek",
      number: 401,
      name: "Star Trek",
      category: "Crime & Sci-Fi",
      featured: true,
      resolution: "HD",
      monogram: "TREK",
      palette: ["#d97706", "#0f172a"],
      logo: null,
      plutoId: "5efbd39f8c4ce900075d7698",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5efbd39f8c4ce900075d7698/master.m3u8",
      shows: [
        { title: "Star Trek: The Original Series & Remastered", dur: 60, desc: "Boldly journey across the final frontier aboard the USS Enterprise." },
      ],
    },
    {
      id: "star-trek-tng",
      number: 402,
      name: "Star Trek: The Next Generation",
      category: "Crime & Sci-Fi",
      featured: false,
      resolution: "HD",
      monogram: "TNG",
      palette: ["#b91c1c", "#0f172a"],
      logo: null,
      plutoId: "695c32e61ca20bb8ca802eb9",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/695c32e61ca20bb8ca802eb9/master.m3u8",
      shows: [
        { title: "Star Trek: TNG 24/7 Bridge Marathon", dur: 60, desc: "Captain Jean-Luc Picard and the crew of the Enterprise-D explore strange new worlds." },
      ],
    },
    {
      id: "doctor-who-classic",
      number: 403,
      name: "Doctor Who Classic",
      category: "Crime & Sci-Fi",
      featured: false,
      resolution: "1080p",
      monogram: "WHO",
      palette: ["#0369a1", "#082f49"],
      logo: "https://i.imgur.com/JIqJQQM.png",
      streamUrl: "https://bbc-classicdrwho-1-us.roku.wurl.tv/playlist.m3u8",
      backupPlutoId: "5ce4475cd43850831ca91ce7",
      shows: [
        { title: "Genesis of the Daleks", dur: 60, desc: "The Time Lords dispatch the Fourth Doctor and Sarah Jane to Skaro to avert the creation of the Daleks." },
        { title: "The Caves of Androzani", dur: 60, desc: "Iconic classic TARDIS serials spanning Tom Baker, Jon Pertwee, and Peter Davison." },
      ],
    },
    {
      id: "unsolved-mysteries",
      number: 404,
      name: "Unsolved Mysteries",
      category: "Crime & Sci-Fi",
      featured: true,
      resolution: "720p",
      monogram: "UNSV",
      palette: ["#0284c7", "#09090b"],
      logo: "https://i.imgur.com/De3khrX.png",
      streamUrl: "https://d31z96rdrmwfsp.cloudfront.net/master.m3u8",
      backupPlutoId: "5b4e96a0423e067bd6df6901",
      shows: [
        { title: "Unsolved Mysteries with Robert Stack", dur: 60, desc: "Classic unexplained disappearances, UFO sightings, lost legends, and cold-case mysteries." },
      ],
    },
    {
      id: "forensic-files",
      number: 405,
      name: "Forensic Files",
      category: "Crime & Sci-Fi",
      featured: false,
      resolution: "HD",
      monogram: "FRNS",
      palette: ["#991b1b", "#09090b"],
      logo: null,
      plutoId: "5bb1af6a268cae539bcedb0a",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5bb1af6a268cae539bcedb0a/master.m3u8",
      shows: [
        { title: "Forensic Files: Trace Evidence", dur: 30, desc: "How microscopic forensic science, DNA breakthroughs, and lab sleuths cracked baffling real crimes." },
      ],
    },
    {
      id: "cops-tv",
      number: 406,
      name: "COPS",
      category: "Crime & Sci-Fi",
      featured: false,
      resolution: "HD",
      monogram: "COPS",
      palette: ["#1d4ed8", "#111827"],
      logo: null,
      plutoId: "5e1f7e089f23700009d66303",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5e1f7e089f23700009d66303/master.m3u8",
      shows: [
        { title: "COPS Ride-Along Marathon", dur: 30, desc: "Unscripted patrol ride-alongs with law enforcement deputies across America." },
      ],
    },
    {
      id: "court-tv",
      number: 407,
      name: "Court TV Live",
      category: "Crime & Sci-Fi",
      featured: false,
      resolution: "1080p",
      monogram: "CRTV",
      palette: ["#991b1b", "#1f2937"],
      logo: "https://i.imgur.com/jOKA735.png",
      streamUrl: "https://cdn-uw2-prod.tsv2.amagi.tv/linear/amg01438-ewscrippscompan-courttv-tablo/playlist.m3u8",
      shows: [
        { title: "Court TV Live Gavel-to-Gavel", dur: 60, desc: "Live courtroom trials, opening statements, cross-examinations, and legal analyst commentary." },
      ],
    },
    {
      id: "law-and-crime",
      number: 408,
      name: "Law & Crime Network",
      category: "Crime & Sci-Fi",
      featured: false,
      resolution: "720p",
      monogram: "L&C",
      palette: ["#1e40af", "#111827"],
      logo: null,
      streamUrl: "https://a-cdn.klowdtv.com/live3/law_720p/playlist.m3u8",
      shows: [
        { title: "Live Trial Coverage", dur: 60, desc: "Multi-courtroom live trial feeds hosted by practicing trial attorneys." },
      ],
    },
    {
      id: "dateline-247",
      number: 409,
      name: "Dateline 24/7",
      category: "Crime & Sci-Fi",
      featured: false,
      resolution: "1080p",
      monogram: "DTLN",
      palette: ["#0284c7", "#0f172a"],
      logo: "https://i.imgur.com/8mAJuut.png",
      streamUrl: "https://d1si3n1st4nkgb.cloudfront.net/10502/88896029/hls/master.m3u8?ads.xumo_channelId=88896029",
      shows: [
        { title: "Dateline Mystery Hour", dur: 60, desc: "Compelling true-crime mysteries, cold-case breakthroughs, and investigative storytelling." },
      ],
    },
    {
      id: "crime-360",
      number: 410,
      name: "Crime 360",
      category: "Crime & Sci-Fi",
      featured: false,
      resolution: "1080p",
      monogram: "C360",
      palette: ["#b45309", "#1c1917"],
      logo: "https://i.imgur.com/IjtaG1m.png",
      streamUrl: "https://f82e592c.wurl.com/master/f36d25e7e52f1ba8d7e56eb859c636563214f541/Vml6aW9fQ3JpbWUzNjBfSExT/playlist.m3u8",
      shows: [
        { title: "Forensic Reconstruction 360", dur: 60, desc: "Homicide detectives use 3D laser ballistics and forensics inside real investigations." },
      ],
    },
    {
      id: "true-crime-now",
      number: 411,
      name: "True Crime Now",
      category: "Crime & Sci-Fi",
      featured: false,
      resolution: "1080p",
      monogram: "TCN",
      palette: ["#be123c", "#18181b"],
      logo: "https://i.imgur.com/Y6Hix17.png",
      streamUrl: "https://amg00376-magellan-amg00376c12-samsung-au-1725.playouts.now.amagi.tv/playlist/amg00376-magellantv-truecrimenowaunzin-samsungau/playlist.m3u8",
      shows: [
        { title: "Cold Case Dossier", dur: 60, desc: "In-depth documentaries examining solved and unsolved historical mysteries." },
      ],
    },
    {
      id: "britbox-mysteries",
      number: 412,
      name: "BritBox Mysteries",
      category: "Crime & Sci-Fi",
      featured: false,
      resolution: "1080p",
      monogram: "BRIT",
      palette: ["#0f766e", "#0f172a"],
      logo: "https://i.imgur.com/PJdzoLN.png",
      streamUrl: "https://linear-796.frequency.stream/mt/vizio/796/hls/master/playlist.m3u8",
      shows: [
        { title: "Inspector Whodunit Theatre", dur: 60, desc: "Acclaimed British detective dramas, village mysteries, and Scotland Yard thrillers." },
      ],
    },

    // 500s — Comedy & Viral Clips
    {
      id: "failarmy",
      number: 501,
      name: "FailArmy",
      category: "Comedy & Pop",
      featured: true,
      resolution: "HD",
      monogram: "FAIL",
      palette: ["#dc2626", "#27272a"],
      logo: "https://i.imgur.com/VIpQJxL.png",
      streamUrl: "https://failarmy-international-au.samsung.wurl.tv/playlist.m3u8",
      backupPlutoId: "554158e864526b29254ff105",
      shows: [
        { title: "Fails of the Week Megamix", dur: 30, desc: "Non-stop skateboard wipeouts, backyard DIY disasters, and viral comedy compilations." },
        { title: "Hall of Fails Marathon", dur: 60, desc: "The funniest user-submitted clips from around the planet." },
      ],
    },
    {
      id: "pet-collective",
      number: 502,
      name: "The Pet Collective",
      category: "Comedy & Pop",
      featured: false,
      resolution: "HD",
      monogram: "PETS",
      palette: ["#0d9488", "#134e4a"],
      logo: "https://i.imgur.com/yH7n2dF.png",
      streamUrl: "https://the-pet-collective-international-dk.samsung.wurl.tv/playlist.m3u8",
      backupPlutoId: "5bb1ad55268cae539bcedb08",
      shows: [
        { title: "Pawsome Puppies & Chaotic Cats", dur: 30, desc: "Feel-good funny pet clips, golden retriever antics, and vocal huskies." },
      ],
    },
    {
      id: "afv-tv",
      number: 503,
      name: "AFV Family Comedy",
      category: "Comedy & Pop",
      featured: false,
      resolution: "1080p",
      monogram: "AFV",
      palette: ["#ea580c", "#7c2d12"],
      logo: "https://i.imgur.com/TOB9vmW.png",
      streamUrl: "https://linear-1208.frequency.stream/mt/vizio/1208/hls/master/playlist.m3u8",
      shows: [
        { title: "America's Funniest Home Videos", dur: 60, desc: "Classic family bloopers, pets behaving badly, and wedding mishaps." },
      ],
    },
    {
      id: "anger-management",
      number: 504,
      name: "Anger Management TV",
      category: "Comedy & Pop",
      featured: false,
      resolution: "1080p",
      monogram: "AMTV",
      palette: ["#ca8a04", "#27272a"],
      logo: "https://i.imgur.com/VXZgrNy.png",
      streamUrl: "https://amg00353-lionsgatestudio-angermgmt-samsungau-o9jg9.amagi.tv/playlist/amg00353-lionsgatestudio-angermgmt-samsungau/playlist.m3u8",
      shows: [
        { title: "Anger Management Back-to-Back", dur: 30, desc: "Sitcom marathon following an unconventional therapist and his eccentric therapy group." },
      ],
    },
    {
      id: "entertainment-tonight",
      number: 505,
      name: "Entertainment Tonight",
      category: "Comedy & Pop",
      featured: false,
      resolution: "1080p",
      monogram: "ET",
      palette: ["#d97706", "#451a03"],
      logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3f/Entertainment_Tonight_2021.svg/512px-Entertainment_Tonight_2021.svg.png",
      streamUrl: "https://enterbcef94b.airspace-cdn.cbsivideo.com/master.m3u8",
      shows: [
        { title: "ET Live Hollywood", dur: 60, desc: "Red carpet premieres, film set visits, box office breakdowns, and cast interviews." },
      ],
    },
    {
      id: "reelz-famous",
      number: 506,
      name: "Reelz Famous & Infamous",
      category: "Comedy & Pop",
      featured: false,
      resolution: "1080p",
      monogram: "RLZ",
      palette: ["#b91c1c", "#18181b"],
      logo: "https://i.imgur.com/czrTtNK.png",
      streamUrl: "https://linear-190.frequency.stream/mt/vizio/190/hls/master/playlist.m3u8",
      shows: [
        { title: "Hollywood Legends Documentary", dur: 60, desc: "True stories behind music legends, blockbuster movies, and pop culture history." },
      ],
    },

    // 600s — History, Engineering, Science & Unexplained (Modern Marvels & Ancient Aliens!)
    {
      id: "modern-marvels",
      number: 601,
      name: "Modern Marvels by HISTORY",
      category: "Science & Docs",
      featured: true,
      resolution: "HD",
      monogram: "MRVL",
      palette: ["#d97706", "#451a03"],
      logo: null,
      plutoId: "65775d29dfed030008cb3db2",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/65775d29dfed030008cb3db2/master.m3u8",
      shows: [
        { title: "Modern Marvels: Engineering Megastructures", dur: 60, desc: "Celebrating human ingenuity, industrial engineering, bullet trains, suspension bridges, power grids, and how everyday wonders are built." },
        { title: "Modern Marvels: Heavy Machinery & Tech", dur: 60, desc: "Inside steel mills, deep tunnels, aerospace assembly lines, and iconic inventions." },
      ],
    },
    {
      id: "ancient-aliens",
      number: 602,
      name: "Ancient Aliens",
      category: "Science & Docs",
      featured: true,
      resolution: "HD",
      monogram: "ALNS",
      palette: ["#0284c7", "#0c4a6e"],
      logo: null,
      plutoId: "6887a8fd8e92b5e0a7244e88",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/6887a8fd8e92b5e0a7244e88/master.m3u8",
      shows: [
        { title: "Ancient Aliens: Megaliths & Mysteries", dur: 60, desc: "Exploring ancient archaeological enigmas, Puma Punku, Giza, Nazca lines, and theories of prehistoric extraterrestrial contact." },
        { title: "Ancient Aliens: Declassified Vault", dur: 60, desc: "24/7 marathon of HISTORY's hit series investigating unexplained ancient artifacts and sky legends." },
      ],
    },
    {
      id: "unxplained-zone",
      number: 603,
      name: "The UnXplained Zone",
      category: "Science & Docs",
      featured: true,
      resolution: "HD",
      monogram: "UNXP",
      palette: ["#0e7490", "#0f172a"],
      logo: null,
      plutoId: "656538f8954b020008d389db",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/656538f8954b020008d389db/master.m3u8",
      shows: [
        { title: "The UnXplained with William Shatner", dur: 60, desc: "Scientists, historians, and eyewitnesses investigate the world's most fascinating, strange, and inexplicable mysteries." },
      ],
    },
    {
      id: "mythbusters",
      number: 604,
      name: "MythBusters",
      category: "Science & Docs",
      featured: true,
      resolution: "1080p",
      monogram: "MYTH",
      palette: ["#ea580c", "#1e293b"],
      logo: "https://i.imgur.com/wzzjvcH.png",
      streamUrl: "https://d2bog959vw5xq.cloudfront.net/playlist/amg00627-banijayfast-mythbusters-samsungau/playlist.m3u8",
      backupPlutoId: "66e0b4866ad04d0008fff4d8",
      shows: [
        { title: "MythBusters: High-Speed Explosions & Physics", dur: 60, desc: "Adam, Jamie, Tory, Kari, and Grant put urban legends and Hollywood stunts to the ultimate scientific test." },
      ],
    },
    {
      id: "pawn-stars-plus",
      number: 605,
      name: "Pawn Stars Plus by History",
      category: "Science & Docs",
      featured: false,
      resolution: "HD",
      monogram: "PAWN",
      palette: ["#ca8a04", "#1c1917"],
      logo: null,
      plutoId: "6aab1f18c349e6a78bb489ad",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/6aab1f18c349e6a78bb489ad/master.m3u8",
      shows: [
        { title: "Pawn Stars: Rare Historical Artifacts", dur: 30, desc: "Rare coins, antique weaponry, rock memorabilia, and expert appraisals at the World Famous Gold & Silver Pawn Shop." },
      ],
    },
    {
      id: "american-pickers",
      number: 606,
      name: "American Pickers Plus",
      category: "Science & Docs",
      featured: false,
      resolution: "HD",
      monogram: "PICK",
      palette: ["#b45309", "#292524"],
      logo: null,
      plutoId: "6565413e4261ca0008215320",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/6565413e4261ca0008215320/master.m3u8",
      shows: [
        { title: "American Pickers: Barn Finds & Americana", dur: 60, desc: "Scouring backroads barns and collections across America for forgotten industrial and pop-culture relics." },
      ],
    },
    {
      id: "storage-wars",
      number: 607,
      name: "Storage Wars by A&E",
      category: "Science & Docs",
      featured: false,
      resolution: "HD",
      monogram: "STRG",
      palette: ["#dc2626", "#1c1917"],
      logo: null,
      plutoId: "6887aaf4e3703b7d42b71a1e",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/6887aaf4e3703b7d42b71a1e/master.m3u8",
      shows: [
        { title: "Storage Wars Auction Marathon", dur: 30, desc: "Five minutes to peer inside padlocked lockers and bid on hidden treasure." },
      ],
    },
    {
      id: "pluto-tv-history",
      number: 608,
      name: "Pluto TV History",
      category: "Science & Docs",
      featured: false,
      resolution: "HD",
      monogram: "HSTR",
      palette: ["#92400e", "#1c1917"],
      logo: null,
      plutoId: "5a4d35dfa5c02e717a234f86",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5a4d35dfa5c02e717a234f86/master.m3u8",
      shows: [
        { title: "World History & Civilizations", dur: 60, desc: "Epic historical specials covering ancient empires, revolutions, aviation, and maritime exploration." },
      ],
    },
    {
      id: "history-hit",
      number: 609,
      name: "History Hit",
      category: "Science & Docs",
      featured: false,
      resolution: "1080p",
      monogram: "HHIT",
      palette: ["#b91c1c", "#1c1917"],
      logo: null,
      relayFirst: true,
      streamUrl: "https://lds-timeline-rakuten.amagi.tv/playlist.m3u8",
      shows: [
        { title: "Timeline Archaeology & Battles", dur: 60, desc: "Historian-led field expeditions inside castles, sunken warships, and Roman frontiers." },
      ],
    },
    {
      id: "pluto-tv-science",
      number: 610,
      name: "Pluto TV Science",
      category: "Science & Docs",
      featured: false,
      resolution: "HD",
      monogram: "PSCI",
      palette: ["#0284c7", "#082f49"],
      logo: null,
      plutoId: "563a970aa1a1f7fe7c9daad7",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/563a970aa1a1f7fe7c9daad7/master.m3u8",
      shows: [
        { title: "Frontiers of Physics & Space", dur: 60, desc: "Space exploration, futurism, engineering mysteries, and scientific discovery." },
      ],
    },
    {
      id: "smithsonian-selects",
      number: 611,
      name: "Smithsonian Channel Selects",
      category: "Science & Docs",
      featured: false,
      resolution: "HD",
      monogram: "SMTH",
      palette: ["#eab308", "#0f172a"],
      logo: null,
      plutoId: "5f21ea08007a49000762d349",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5f21ea08007a49000762d349/master.m3u8",
      shows: [
        { title: "Air Disasters & Aerial America", dur: 60, desc: "Aviation investigations, museum treasures, and high-altitude cinematography from Smithsonian Channel." },
      ],
    },
    {
      id: "bbc-earth",
      number: 612,
      name: "BBC Earth",
      category: "Science & Docs",
      featured: true,
      resolution: "1080p",
      monogram: "BBCE",
      palette: ["#059669", "#064e3b"],
      logo: "https://upload.wikimedia.org/wikipedia/commons/7/7e/BBC_Earth_2023.svg",
      streamUrl: "https://amg00793-amg00793c6-vizio-us-2670.playouts.now.amagi.tv/playlist/amg00793-bbcstudios-bbcearthaall-vizious/playlist.m3u8",
      shows: [
        { title: "Blue Planet & Deep Ocean", dur: 60, desc: "Breathtaking natural history cinematography exploring coral reefs, polar seas, and deep trenches." },
        { title: "Dynasties of the Wild", dur: 60, desc: "Intimate wildlife portraits filmed across Patagonia, the Serengeti, and the Arctic." },
      ],
    },
    {
      id: "curiosity-now",
      number: 613,
      name: "Curiosity NOW",
      category: "Science & Docs",
      featured: false,
      resolution: "1080p",
      monogram: "CURI",
      palette: ["#0284c7", "#0c4a6e"],
      logo: "https://i.imgur.com/gJ9eMaG.png",
      streamUrl: "https://eafbca58.wurl.com/master/319dc4325e352117ff2ba16d22f2fb8968990c39/U2VsZWN0VFZfQ3VyaW9zaXR5Tk9XVVNfSExT/playlist.m3u8",
      shows: [
        { title: "Deep Time & Astrophysics", dur: 60, desc: "CuriosityStream science originals exploring black holes, exoplanets, and evolutionary history." },
      ],
    },
    {
      id: "magellantv-now",
      number: 614,
      name: "MagellanTV Now",
      category: "Science & Docs",
      featured: false,
      resolution: "1080p",
      monogram: "MGLN",
      palette: ["#0f766e", "#042f2e"],
      logo: "https://i.imgur.com/gEraSp5.png",
      streamUrl: "https://amg00376-magellan-amg00376c5-samsung-au-1708.playouts.now.amagi.tv/playlist/amg00376-magellantv-magellantvnowww-samsungau/playlist.m3u8",
      shows: [
        { title: "Orbital Frontiers", dur: 60, desc: "Deep-space probes, telescope discoveries, and planetary geology documentaries." },
      ],
    },
    {
      id: "documentary-plus",
      number: 615,
      name: "Documentary+",
      category: "Science & Docs",
      featured: false,
      resolution: "1080p",
      monogram: "DOC+",
      palette: ["#ca8a04", "#1c1917"],
      logo: "https://i.imgur.com/x57klfS.png",
      streamUrl: "https://ef79b15c8c7c46c7a9de9d33001dbd07.mediatailor.us-west-2.amazonaws.com/v1/master/ba62fe743df0fe93366eba3a257d792884136c7f/LINEAR-859-DOCUMENTARYPLUS-DOCUMENTARYPLUS/mt/documentaryplus/859/hls/master/playlist.m3u8",
      shows: [
        { title: "Festival Non-Fiction Spotlight", dur: 90, desc: "Acclaimed feature documentaries and short films from Sundance, SXSW, and Tribeca." },
      ],
    },
    {
      id: "inwonder-science",
      number: 616,
      name: "InWonder Science",
      category: "Science & Docs",
      featured: false,
      resolution: "1080p",
      monogram: "WNDR",
      palette: ["#0891b2", "#164e63"],
      logo: null,
      streamUrl: "https://amg00861-terninternation-inwonder-samsungau-1k63k.amagi.tv/playlist/amg00861-terninternation-inwonder-samsungau/playlist.m3u8",
      shows: [
        { title: "How the Universe Works", dur: 60, desc: "Laboratory experiments, propulsion technology, and modern engineering marvels." },
      ],
    },

    // 700s — Lifestyle, Craft, Anime & Nature
    {
      id: "bob-ross-channel",
      number: 701,
      name: "The Bob Ross Channel",
      category: "Lifestyle & Anime",
      featured: true,
      resolution: "1080p",
      monogram: "ROSS",
      palette: ["#15803d", "#14532d"],
      logo: null,
      streamUrl: "https://wurlcineverse.global.transmit.live/hls/678863ef58870f59fceabf94/v1/cinedigm_entertainment_corp_thebobrosschannel_1/vizio_us/latest/main/hls/playlist.m3u8",
      backupPlutoId: "5f36d726234ce10007784f2a",
      shows: [
        { title: "The Joy of Painting: Mountain Retreat", dur: 30, desc: "Happy little pines, titanium white snowcaps, and soothing wet-on-wet oil painting with Bob Ross." },
        { title: "The Joy of Painting: Winter Cabin", dur: 30, desc: "Palette-knife cabin tucked beside frosty evergreens — zero mistakes, only happy accidents." },
      ],
    },
    {
      id: "this-old-house",
      number: 702,
      name: "This Old House",
      category: "Lifestyle & Anime",
      featured: false,
      resolution: "1080p",
      monogram: "TOH",
      palette: ["#0369a1", "#1e3a8a"],
      logo: "https://i.imgur.com/nrVLyE6.png",
      streamUrl: "https://thisoldhouse-2-us.roku.wurl.tv/playlist.m3u8",
      backupPlutoId: "5d51e791b7dba3b2ae990ab2",
      shows: [
        { title: "This Old House & Ask This Old House", dur: 30, desc: "Master carpentry, historic home renovations, plumbing, and fine woodworking craftsmanship." },
      ],
    },
    {
      id: "antiques-roadshow",
      number: 703,
      name: "PBS Antiques Roadshow",
      category: "Lifestyle & Anime",
      featured: false,
      resolution: "HD",
      monogram: "ANTQ",
      palette: ["#b45309", "#451a03"],
      logo: null,
      plutoId: "636c2b3c55d2e700074105c4",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/636c2b3c55d2e700074105c4/master.m3u8",
      shows: [
        { title: "Antiques Roadshow Appraisals", dur: 60, desc: "Heirlooms, fine art, and attic discoveries appraised for jaw-dropping auction values." },
      ],
    },
    {
      id: "pbs-nature",
      number: 704,
      name: "PBS Nature",
      category: "Lifestyle & Anime",
      featured: false,
      resolution: "1080p",
      monogram: "NATR",
      palette: ["#16a34a", "#052e16"],
      logo: "https://i.imgur.com/Brry7cZ.png",
      streamUrl: "https://d3mr43kyql7wgk.cloudfront.net/PBS_Nature.m3u8",
      shows: [
        { title: "Nature: American Wildlands", dur: 60, desc: "Yellowstone wolves, Pacific kelp forests, and Rocky Mountain wildlife ecosystems." },
      ],
    },
    {
      id: "tastemade",
      number: 705,
      name: "Tastemade",
      category: "Lifestyle & Anime",
      featured: false,
      resolution: "1080p",
      monogram: "TAST",
      palette: ["#ea580c", "#7c2d12"],
      logo: "https://i.imgur.com/xP7Ehn8.png",
      streamUrl: "https://rakutenaa-tm-intl-aus-rakuten-eu-n1gtg.amagi.tv/playlist/rakutenAA-tm-intl-aus-rakuten-eu/playlist.m3u8",
      shows: [
        { title: "Worth the Trip & Street Food", dur: 60, desc: "Wood-fired kitchens, artisan bakeries, and culinary traditions around the world." },
      ],
    },
    {
      id: "tastemade-travel",
      number: 706,
      name: "Tastemade Travel",
      category: "Lifestyle & Anime",
      featured: false,
      resolution: "1080p",
      monogram: "TRVL",
      palette: ["#0d9488", "#115e59"],
      logo: "https://i.imgur.com/8s6aRwv.png",
      streamUrl: "https://d6ef3usc6d9cl.cloudfront.net/Tastemade_Travel.m3u8",
      shows: [
        { title: "Beyond the Postcard", dur: 60, desc: "Hidden coastal villages, mountain railways, and architecture design tours." },
      ],
    },
    {
      id: "retrocrush-anime",
      number: 707,
      name: "RetroCrush Anime",
      category: "Lifestyle & Anime",
      featured: false,
      resolution: "1080p",
      monogram: "ANME",
      palette: ["#e11d48", "#1e293b"],
      logo: "https://i.imgur.com/M40b4YI.png",
      streamUrl: "https://linear-899.frequency.stream/dist/cineverse/899/hls/master/playlist.m3u8",
      shows: [
        { title: "Golden Era Anime Block", dur: 60, desc: "Hand-drawn cel-animated cyber-noir, mecha classics, and iconic 80s/90s Japanese anime series." },
      ],
    },
    {
      id: "bark-tv",
      number: 708,
      name: "Bark TV",
      category: "Lifestyle & Anime",
      featured: false,
      resolution: "1080p",
      monogram: "BARK",
      palette: ["#d97706", "#451a03"],
      logo: null,
      streamUrl: "https://bbb-barkt-streamstak.otteravision.com/bbb/barkt/barkt.m3u8",
      shows: [
        { title: "All Dogs All Day", dur: 60, desc: "Agility trials, dock-diving dogs, rescue stories, and tail-wagging television." },
      ],
    },

    // 800s — Music TV (Authenticated Pluto v4 Stitcher + Direct HD)
    {
      id: "vevo-80s",
      number: 801,
      name: "Vevo '80s",
      category: "Music TV",
      featured: false,
      resolution: "HD",
      monogram: "V80",
      palette: ["#ea580c", "#1e293b"],
      logo: null,
      plutoId: "5fd7b8bf927e090007685853",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5fd7b8bf927e090007685853/master.m3u8",
      shows: [
        { title: "Synthwave & New Wave Anthems", dur: 60, desc: "Non-stop 1980s music videos: synth-pop, stadium rock, and MTV-era classics." },
      ],
    },
    {
      id: "vevo-90s",
      number: 802,
      name: "Vevo '90s",
      category: "Music TV",
      featured: false,
      resolution: "HD",
      monogram: "V90",
      palette: ["#0284c7", "#0f172a"],
      logo: null,
      plutoId: "5fd7bb1f86d94a000796e2c2",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5fd7bb1f86d94a000796e2c2/master.m3u8",
      shows: [
        { title: "'90s Alternative, R&B & Grunge", dur: 60, desc: "Unforgettable music videos from the golden age of 1990s alternative rock, hip-hop, and pop." },
      ],
    },
    {
      id: "vevo-2k",
      number: 803,
      name: "Vevo 2K",
      category: "Music TV",
      featured: false,
      resolution: "HD",
      monogram: "V2K",
      palette: ["#0d9488", "#134e4a"],
      logo: null,
      plutoId: "5fd7bca3e0a4ee0007a38e8c",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5fd7bca3e0a4ee0007a38e8c/master.m3u8",
      shows: [
        { title: "Y2K Throwback Hits", dur: 60, desc: "2000s chart toppers, indie rock breakouts, and TRL-era music video favorites." },
      ],
    },
    {
      id: "vevo-70s",
      number: 804,
      name: "Vevo '70s",
      category: "Music TV",
      featured: false,
      resolution: "HD",
      monogram: "V70",
      palette: ["#b45309", "#451a03"],
      logo: null,
      plutoId: "5f32f26bcd8aea00071240e5",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5f32f26bcd8aea00071240e5/master.m3u8",
      shows: [
        { title: "Vinyl Gold: '70s Soul, Funk & Rock", dur: 60, desc: "Live concert performances and vintage promo videos from the 1970s." },
      ],
    },
    {
      id: "vevo-rock",
      number: 805,
      name: "Vevo Rock",
      category: "Music TV",
      featured: false,
      resolution: "HD",
      monogram: "ROCK",
      palette: ["#b91c1c", "#18181b"],
      logo: null,
      plutoId: "61d4b38226b8a50007fe03a6",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/61d4b38226b8a50007fe03a6/master.m3u8",
      shows: [
        { title: "Classic, Alternative & Hard Rock Anthems", dur: 60, desc: "Guitar-driven rock videos spanning classic stadium legends to modern rock." },
      ],
    },
    {
      id: "yo-mtv",
      number: 806,
      name: "Yo! MTV",
      category: "Music TV",
      featured: false,
      resolution: "HD",
      monogram: "MTV",
      palette: ["#eab308", "#18181b"],
      logo: null,
      plutoId: "5d14fc31252d35decbc4080b",
      streamUrl: "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv/stitch/hls/channel/5d14fc31252d35decbc4080b/master.m3u8",
      shows: [
        { title: "Yo! MTV Classic Hip-Hop & R&B", dur: 60, desc: "Golden-era hip-hop videos, freestyle sessions, and MTV classics." },
      ],
    },
    {
      id: "avang-music",
      number: 807,
      name: "Avang Music TV",
      category: "Music TV",
      featured: false,
      resolution: "1080p",
      monogram: "AVNG",
      palette: ["#be123c", "#1f2937"],
      logo: "https://i.imgur.com/3I1n7fO.png",
      streamUrl: "https://hls.avang.live/hls/stream.m3u8",
      shows: [
        { title: "International Beats & Live Sessions", dur: 60, desc: "24/7 high-definition international pop, dance, and acoustic music videos." },
      ],
    },
  ];

  const EPG_CATEGORIES = [
    { id: "favorites", label: "★ Favorites" },
    { id: "all", label: "All Channels" },
    { id: "featured", label: "Featured" },
    { id: "News & World", label: "News & World" },
    { id: "Weather", label: "Weather" },
    { id: "Sports & Action", label: "Stunts & Sports" },
    { id: "Movies & Classics", label: "Movies & Classics" },
    { id: "Crime & Sci-Fi", label: "Sci-Fi & Crime" },
    { id: "Comedy & Pop", label: "Comedy & Viral" },
    { id: "Science & Docs", label: "History & Science" },
    { id: "Lifestyle & Anime", label: "Home & Lifestyle" },
    { id: "Music TV", label: "Music TV" },
    { id: "Custom", label: "Added Channels" },
  ];

  const DISCOVER_CATEGORIES = [
    { id: "pluto", label: "★ Pluto TV Verified (470+)" },
    { id: "us", label: "US Free-to-Air" },
    { id: "entertainment", label: "Entertainment" },
    { id: "science", label: "Science" },
    { id: "documentary", label: "History & Docs" },
    { id: "sports", label: "Sports & Action" },
    { id: "auto", label: "Auto & Racing" },
    { id: "outdoor", label: "Outdoor & Extreme" },
    { id: "movies", label: "Movies" },
    { id: "comedy", label: "Comedy" },
    { id: "classic", label: "Classic TV" },
    { id: "news", label: "World News" },
    { id: "music", label: "Music" },
    { id: "weather", label: "Weather" },
  ];

  /* ========================================================================
     2. ON-DEMAND CINEMA & NASA DOCUMENTARY CATALOG (VERIFIED HTTP 206 MP4)
     ======================================================================== */

  const VOD_CATALOG = [
    {
      id: "vod-charade-1963",
      title: "Charade",
      year: 1963,
      runtime: "1h 53m",
      durationSec: 6797,
      rating: "PG",
      category: "Suspense & Noir",
      spotlight: true,
      accent: ["#ffbe2e", "#b83d1b"],
      motif: "noir",
      desc: "Cary Grant and Audrey Hepburn star in Stanley Donen's razor-sharp Paris Hitchcockian thriller of stolen gold, shifting identities, and rooftop suspense.",
      streamUrl: "https://archive.org/download/charade_202604/Charade.ia.mp4",
    },
    {
      id: "vod-night-living-dead-1968",
      title: "Night of the Living Dead",
      year: 1968,
      runtime: "1h 36m",
      durationSec: 5752,
      rating: "NR",
      category: "Sci-Fi & Horror",
      spotlight: true,
      accent: ["#ff4d35", "#1f2937"],
      motif: "horror",
      desc: "George A. Romero's landmark midnight horror classic following seven strangers barricaded inside a rural Pennsylvania farmhouse.",
      streamUrl: "https://archive.org/download/Night.Of.The.Living.Dead_1080p/NightOfTheLivingDead_DVD9_512kb.mp4",
    },
    {
      id: "vod-his-girl-friday-1940",
      title: "His Girl Friday",
      year: 1940,
      runtime: "1h 32m",
      durationSec: 5504,
      rating: "NR",
      category: "Comedy & Classics",
      spotlight: false,
      accent: ["#2dd4bf", "#0f4c5c"],
      motif: "classic",
      desc: "Howard Hawks's lightning-fast newsroom screwball comedy starring Cary Grant and Rosalind Russell trading rapid-fire headlines.",
      streamUrl: "https://archive.org/download/his_girl_friday/his_girl_friday.mp4",
    },
    {
      id: "vod-the-stranger-1946",
      title: "The Stranger",
      year: 1946,
      runtime: "1h 35m",
      durationSec: 5472,
      rating: "NR",
      category: "Suspense & Noir",
      spotlight: false,
      accent: ["#f59e0b", "#1e293b"],
      motif: "noir",
      desc: "Directed by and starring Orson Welles alongside Edward G. Robinson and Loretta Young — a taut post-war clock-tower noir thriller.",
      streamUrl: "https://archive.org/download/TheStranger_0/The_Stranger.mp4",
    },
    {
      id: "vod-carnival-of-souls-1962",
      title: "Carnival of Souls",
      year: 1962,
      runtime: "1h 23m",
      durationSec: 4979,
      rating: "PG",
      category: "Sci-Fi & Horror",
      spotlight: false,
      accent: ["#38bdf8", "#0f172a"],
      motif: "horror",
      desc: "Eerie pipe-organ score and atmospheric cinematography anchor this cult psychological thriller set around an abandoned lakeside pavilion.",
      streamUrl: "https://archive.org/download/CarnivalofSouls/CarnivalOfSouls.mp4",
    },
    {
      id: "vod-house-haunted-hill-1959",
      title: "House on Haunted Hill",
      year: 1959,
      runtime: "1h 15m",
      durationSec: 4483,
      rating: "NR",
      category: "Sci-Fi & Horror",
      spotlight: false,
      accent: ["#ef4444", "#27272a"],
      motif: "horror",
      desc: "Vincent Price hosts an eccentric millionaire's $10,000 overnight party inside a locked modernist mansion teeming with traps.",
      streamUrl: "https://archive.org/download/house_on_haunted_hill_ipod/house_on_haunted_hill.mp4",
    },
    {
      id: "vod-detour-1945",
      title: "Detour",
      year: 1945,
      runtime: "1h 08m",
      durationSec: 4061,
      rating: "NR",
      category: "Suspense & Noir",
      spotlight: false,
      accent: ["#fb923c", "#1c1917"],
      motif: "noir",
      desc: "Edgar G. Ulmer's fatalistic cross-country hitchhiking noir — preserved in the Library of Congress National Film Registry.",
      streamUrl: "https://archive.org/download/detour-1945/Detour%201945.mp4",
    },
    {
      id: "vod-doa-1950",
      title: "D.O.A.",
      year: 1950,
      runtime: "1h 23m",
      durationSec: 5008,
      rating: "NR",
      category: "Suspense & Noir",
      spotlight: false,
      accent: ["#facc15", "#18181b"],
      motif: "noir",
      desc: "'I want to report a murder — my own.' Edmond O'Brien races through San Francisco and Los Angeles with 24 hours left to find his poisoner.",
      streamUrl: "https://archive.org/download/doa-1949/DOA%201950.mp4",
    },
    {
      id: "vod-last-man-on-earth-1964",
      title: "The Last Man on Earth",
      year: 1964,
      runtime: "1h 26m",
      durationSec: 5190,
      rating: "NR",
      category: "Sci-Fi & Horror",
      spotlight: false,
      accent: ["#f97316", "#1e293b"],
      motif: "scifi",
      desc: "Vincent Price stars in the first feature adaptation of Richard Matheson's 'I Am Legend' — lone scientist Robert Morgan surviving a transformed Earth.",
      streamUrl: "https://archive.org/download/TheLastManOnEarth_72/the_last_man_on_earth.mp4",
    },
    {
      id: "vod-plan-9-1959",
      title: "Plan 9 from Outer Space",
      year: 1959,
      runtime: "1h 20m",
      durationSec: 4823,
      rating: "NR",
      category: "Sci-Fi & Horror",
      spotlight: false,
      accent: ["#2dd4bf", "#111827"],
      motif: "scifi",
      desc: "Ed Wood's legendary flying-saucer Midnight Movie spectacle featuring Bela Lugosi and Vampira.",
      streamUrl: "https://archive.org/download/774-plan-9-from-outer-space/774-Plan9FromOuterSpace.mp4",
    },
    {
      id: "vod-the-general-1926",
      title: "The General",
      year: 1926,
      runtime: "1h 19m",
      durationSec: 4723,
      rating: "G",
      category: "Comedy & Classics",
      spotlight: false,
      accent: ["#eab308", "#292524"],
      motif: "classic",
      desc: "Buster Keaton performs breathtaking real-locomotive stunts in one of cinema history's greatest action-comedy masterpieces.",
      streamUrl: "https://archive.org/download/The_General_Buster_Keaton/The_General.mp4",
    },
    {
      id: "vod-sherlock-jr-1924",
      title: "Sherlock Jr.",
      year: 1924,
      runtime: "44m",
      durationSec: 2648,
      rating: "G",
      category: "Comedy & Classics",
      spotlight: false,
      accent: ["#34d399", "#064e3b"],
      motif: "classic",
      desc: "A movie projectionist dreams himself directly inside the silver screen in Buster Keaton's inventive visual tour de force.",
      streamUrl: "https://archive.org/download/MyMovie_20190318/My%20Movie.mp4",
    },
    {
      id: "vod-apollo-11-16mm",
      title: "Apollo 11: 16mm Onboard Film",
      year: 1969,
      runtime: "1h 31m",
      durationSec: 5456,
      rating: "TV-G",
      category: "NASA Space & Docs",
      spotlight: true,
      accent: ["#38bdf8", "#0c4a6e"],
      motif: "space",
      desc: "Authentic NASA 16mm DAC spacecraft camera reels captured aboard Eagle and Columbia during humanity's first lunar landing.",
      streamUrl: "https://archive.org/download/Apollo1116mmOnboardFilm/apollo11_6_1.mp4",
    },
    {
      id: "vod-apollo-15-rover",
      title: "Apollo 15: Hadley-Apennine Rover Film",
      year: 1971,
      runtime: "1h 35m",
      durationSec: 5702,
      rating: "TV-G",
      category: "NASA Space & Docs",
      spotlight: false,
      accent: ["#ffbe2e", "#0f172a"],
      motif: "space",
      desc: "Onboard NASA 16mm lunar surface footage of the first Lunar Roving Vehicle traversing Hadley Rille.",
      streamUrl: "https://archive.org/download/Apollo15And1616mmOnboardFilm/apollo15_10_1.mp4",
    },
    {
      id: "vod-nasa-360-hd",
      title: "NASA 360: Deep Space & Aeronautics",
      year: 2016,
      runtime: "25m",
      durationSec: 1471,
      rating: "TV-G",
      category: "NASA Space & Docs",
      spotlight: false,
      accent: ["#2dd4bf", "#083344"],
      motif: "space",
      desc: "Inside NASA research centers testing composite spacecraft structures, planetary landers, and next-gen propulsion.",
      streamUrl: "https://archive.org/download/NASA_360_program3_HD/NASA_360_program3_HD.mp4",
    },
    {
      id: "vod-tears-of-steel",
      title: "Tears of Steel",
      year: 2012,
      runtime: "12m",
      durationSec: 734,
      rating: "PG-13",
      category: "Open Animation",
      spotlight: false,
      accent: ["#ff5238", "#0f172a"],
      motif: "scifi",
      desc: "Blender Institute's cyberpunk live-action/VFX sci-fi short set in futuristic Amsterdam as scientists attempt to rewrite a robotic apocalypse.",
      streamUrl: "https://archive.org/download/Tears-of-Steel/tears_of_steel_720p.mp4",
    },
    {
      id: "vod-sintel",
      title: "Sintel",
      year: 2010,
      runtime: "15m",
      durationSec: 888,
      rating: "PG",
      category: "Open Animation",
      spotlight: false,
      accent: ["#f59e0b", "#451a03"],
      motif: "animation",
      desc: "Sweeping animated fantasy epic following a lone warrior searching snowbound peaks for a fledgling dragon named Scales.",
      streamUrl: "https://archive.org/download/Sintel/sintel-2048-surround.mp4",
    },
    {
      id: "vod-cosmos-laundromat",
      title: "Cosmos Laundromat: First Cycle",
      year: 2015,
      runtime: "12m",
      durationSec: 730,
      rating: "PG",
      category: "Open Animation",
      spotlight: false,
      accent: ["#2dd4bf", "#134e4a"],
      motif: "animation",
      desc: "On a windswept island, a philosophical sheep named Franck meets a mysterious salesman offering infinite lifetimes inside a cosmic laundromat.",
      streamUrl: "https://archive.org/download/CosmosLaundromatFirstCycle/Cosmos%20Laundromat%20-%20First%20Cycle%20%281080p%29.mp4",
    },
  ];

  const VOD_CATEGORIES = [
    "All Titles",
    "★ Watchlist",
    "Continue Watching",
    "Suspense & Noir",
    "Sci-Fi & Horror",
    "Comedy & Classics",
    "NASA Space & Docs",
    "Open Animation",
  ];

  /* ========================================================================
     3. APPLICATION STATE & SAFE STORAGE
     ======================================================================== */

  const DEFAULT_FAVORITES = [
    "people-are-awesome",
    "modern-marvels",
    "ancient-aliens",
    "mythbusters",
    "abc-news-live",
    "red-bull-tv",
    "mst3k",
    "bob-ross-channel",
  ];

  const state = {
    activeView: "live", // live | vod | dvr | discover
    epgCategory: "all",
    epgHourOffset: 0,
    quickSearch: "",
    quickFavOnly: false,
    favoritesShelfOpen: true,
    lightsOff: false,
    theaterWide: false,

    favorites: new Set(DEFAULT_FAVORITES),
    vodWatchlist: new Set(["vod-charade-1963", "vod-apollo-11-16mm"]),
    vodProgress: {}, // { [vodId]: { sec, dur, updatedAt } }
    customChannels: [],
    dvrTimers: [],
    dvrRecordings: [],
    plutoGuideMap: new Map(), // plutoId -> { timelines, logo, summary, category }

    vodCategory: "All Titles",
    vodSpotlightIdx: 0,

    // Playback & multi-CDN failover state
    mode: "live", // live | vod | dvr
    currentChannel: null,
    currentVod: null,
    currentDvrItem: null,
    usingRelay: false,
    streamQueue: [],
    streamQueueIdx: 0,
    tuneWatchdog: null,
    activeBlobUrl: null,
    hls: null,
    isPlaying: false,
    volume: 85,
    muted: false,

    // Numeric remote keypad
    numpadBuffer: "",
    numpadTimer: null,
    osdIdleTimer: null,

    // Live DVR Recorder
    recorder: {
      active: false,
      mediaRecorder: null,
      chunks: [],
      startedAtMs: 0,
      bytesRecorded: 0,
      tickTimer: null,
      autoStopTimer: null,
      canvasFallbackTimer: null,
      thumbnailDataUrl: null,
      meta: null,
    },

    // Global & Pluto TV FAST Directory
    discover: {
      category: "pluto",
      query: "",
      channels: [],
      total: 0,
      offset: 0,
      loadedOnce: false,
    },

    // Multi-Protocol Casting
    cast: {
      googleCastAvailable: false,
      airPlayAvailable: false,
      remotePlaybackAvailable: false,
      activeTarget: null, // null | 'chromecast' | 'receiver-window' | 'remote'
      receiverWindow: null,
      bus: null,
    },
  };

  function readStorageJson(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeStorageJson(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage unavailable
    }
  }

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k === "html") node.innerHTML = v;
      else if (v !== null && v !== undefined) node.setAttribute(k, String(v));
    }
    for (const child of children) {
      if (typeof child === "string") node.appendChild(document.createTextNode(child));
      else if (child) node.appendChild(child);
    }
    return node;
  }

  function formatClock12(dateObj) {
    return dateObj.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  function formatDurationClock(totalSec) {
    const s = Math.max(0, Math.floor(totalSec || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0.0 MB";
    if (bytes < 1048576) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / 1048576).toFixed(1)} MB`;
  }

  let toastTimer = null;
  function showToast(msg) {
    const node = document.getElementById("iptv-toast");
    if (!node) return;
    node.textContent = msg;
    node.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      node.hidden = true;
    }, 3600);
  }

  /* ========================================================================
     4. ALL CHANNELS, PLUTO LIVE GUIDE SYNC & ROLLING EPG SCHEDULE ENGINE
     ======================================================================== */

  function extractPlutoIdFromUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== "string") return null;
    const jmpMatch = rawUrl.match(/jmp2\.uk\/plu-([0-9a-f]{24})\.m3u8/i);
    if (jmpMatch) return jmpMatch[1].toLowerCase();
    if (!/[?&]jwt=/i.test(rawUrl)) {
      const plutoMatch = rawUrl.match(/pluto\.tv\/.*\/channel\/([0-9a-f]{24})\/master\.m3u8/i);
      if (plutoMatch) return plutoMatch[1].toLowerCase();
    }
    const localMatch = rawUrl.match(/\/api\/iptv\/pluto\/stream(?:\/|\?id=)([0-9a-f]{24})/i);
    if (localMatch) return localMatch[1].toLowerCase();
    return null;
  }

  function getChannelPlutoId(channel) {
    if (!channel) return null;
    if (channel.plutoId && /^[0-9a-f]{24}$/i.test(String(channel.plutoId))) {
      return String(channel.plutoId).toLowerCase();
    }
    return extractPlutoIdFromUrl(channel.streamUrl);
  }

  function getAllChannels() {
    return [...FLAGSHIP_CHANNELS, ...state.customChannels];
  }

  async function syncPlutoLiveGuide() {
    try {
      const res = await fetch("/api/iptv/pluto/guide");
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data?.channels) || data.channels.length === 0) return;

      const nextMap = new Map();
      for (const item of data.channels) {
        if (item?.plutoId) {
          nextMap.set(String(item.plutoId).toLowerCase(), item);
        }
      }
      state.plutoGuideMap = nextMap;

      let customMutated = false;
      for (const ch of getAllChannels()) {
        const pid =
          getChannelPlutoId(ch) ||
          (ch.backupPlutoId ? String(ch.backupPlutoId).toLowerCase() : null);
        if (!pid) continue;
        const guideEntry = nextMap.get(pid);
        if (guideEntry?.logo && !ch.logo) {
          ch.logo = guideEntry.logo;
          if (state.customChannels.includes(ch)) customMutated = true;
        }
      }
      if (customMutated) {
        writeStorageJson(STORAGE_KEYS.customChannels, state.customChannels);
      }

      if (state.mode === "live" && state.currentChannel) {
        const { current } = getCurrentAndNextForChannel(state.currentChannel);
        const showEl = document.getElementById("osd-show-title");
        if (showEl && current) showEl.textContent = current.title;
      }
      renderInspector();
      renderFavoritesShelf();
      if (state.activeView === "live") {
        renderEpgMatrix();
      }
    } catch {
      // Non-fatal: deterministic EPG schedule remains active
    }
  }

  function getChannelShows(channel) {
    if (Array.isArray(channel.shows) && channel.shows.length > 0) {
      return channel.shows;
    }
    return [
      {
        title: `${channel.name} Live Broadcast`,
        dur: 60,
        desc: `Continuous live streaming feed on ${channel.name} (${channel.category || "Live TV"}).`,
      },
      {
        title: `${channel.name} Spotlight Hour`,
        dur: 60,
        desc: `Featured programming block airing live on ${channel.name}.`,
      },
    ];
  }

  function computeDeterministicSchedule(channel, windowStartMs, windowEndMs) {
    const shows = getChannelShows(channel);
    const cycleMin = shows.reduce((acc, s) => acc + (s.dur || 60), 0);
    const cycleMs = cycleMin * 60000;

    // Anchor at local midnight minus 6h so schedules span midnight smoothly, offset per channel number
    const anchorDate = new Date(windowStartMs);
    anchorDate.setHours(0, 0, 0, 0);
    const channelSeedOffsetMin = ((channel.number || 100) * 30) % cycleMin;
    const anchorMs = anchorDate.getTime() - 6 * 3600000 - channelSeedOffsetMin * 60000;

    const elapsedSinceAnchor = Math.max(0, windowStartMs - anchorMs);
    const startCycleIndex = Math.floor(elapsedSinceAnchor / cycleMs);
    let cursorMs = anchorMs + startCycleIndex * cycleMs;

    const blocks = [];
    let safety = 0;
    let showIdx = 0;

    while (cursorMs < windowEndMs && safety < 48) {
      const template = shows[showIdx % shows.length];
      const durMs = (template.dur || 60) * 60000;
      const startMs = cursorMs;
      const endMs = cursorMs + durMs;

      if (endMs > windowStartMs && startMs < windowEndMs) {
        blocks.push({
          id: `${channel.id}-${startMs}`,
          channelId: channel.id,
          title: template.title,
          desc: template.desc,
          startMs,
          endMs,
          durationMin: template.dur || 60,
        });
      }

      cursorMs = endMs;
      showIdx++;
      safety++;
    }

    return blocks;
  }

  /**
   * Overlays real-time Pluto TV broadcast episode schedules when available,
   * seamlessly stitched with deterministic blocks outside the live API window.
   */
  function getChannelSchedule(channel, windowStartMs, windowEndMs) {
    const fallbackBlocks = computeDeterministicSchedule(channel, windowStartMs, windowEndMs);
    const pid =
      getChannelPlutoId(channel) ||
      (channel?.backupPlutoId ? String(channel.backupPlutoId).toLowerCase() : null);
    const liveEntry = pid ? state.plutoGuideMap.get(pid) : null;
    if (!liveEntry || !Array.isArray(liveEntry.timelines) || liveEntry.timelines.length === 0) {
      return fallbackBlocks;
    }

    const liveBlocks = liveEntry.timelines
      .filter((tl) => tl.endMs > windowStartMs && tl.startMs < windowEndMs)
      .sort((a, b) => a.startMs - b.startMs)
      .map((tl) => ({
        id: `${channel.id}-pluto-${tl.startMs}`,
        channelId: channel.id,
        title: tl.title,
        desc: tl.description || liveEntry.summary || `Live broadcast on ${channel.name}.`,
        startMs: tl.startMs,
        endMs: tl.endMs,
        durationMin: Math.max(5, Math.round((tl.endMs - tl.startMs) / 60000)),
      }));

    if (liveBlocks.length === 0) {
      return fallbackBlocks;
    }

    const firstLiveStart = liveBlocks[0].startMs;
    const lastLiveEnd = liveBlocks[liveBlocks.length - 1].endMs;
    const leading = [];
    const trailing = [];

    for (const fb of fallbackBlocks) {
      if (fb.startMs < firstLiveStart && firstLiveStart > windowStartMs) {
        const clippedEnd = Math.min(fb.endMs, firstLiveStart);
        if (clippedEnd - fb.startMs >= 300000) {
          leading.push({ ...fb, endMs: clippedEnd });
        }
      }
      if (fb.endMs > lastLiveEnd && lastLiveEnd < windowEndMs) {
        const clippedStart = Math.max(fb.startMs, lastLiveEnd);
        if (fb.endMs - clippedStart >= 300000) {
          trailing.push({ ...fb, startMs: clippedStart });
        }
      }
    }

    return [...leading, ...liveBlocks, ...trailing];
  }

  function getCurrentAndNextForChannel(channel) {
    const now = Date.now();
    const blocks = getChannelSchedule(channel, now - 1800000, now + 4 * 3600000);
    const current = blocks.find((b) => now >= b.startMs && now < b.endMs) || blocks[0];
    const upcoming = blocks.filter((b) => b.startMs >= (current ? current.endMs : now)).slice(0, 3);
    const progressPct = current
      ? Math.min(100, Math.max(2, ((now - current.startMs) / (current.endMs - current.startMs)) * 100))
      : 40;
    return { current, upcoming, progressPct };
  }

  /* ========================================================================
     5. BESPOKE CINEMA SVG POSTER ARTWORK GENERATOR (FOR VOD CARDS & HERO)
     ======================================================================== */

  function buildVodPosterSvg(item) {
    const [c1, c2] = item.accent || ["#ffbe2e", "#1e293b"];
    const safeTitle = item.title.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    let motifMarkup = "";

    if (item.motif === "space") {
      motifMarkup = `
        <circle cx="310" cy="112" r="64" fill="none" stroke="${c1}" stroke-width="2" stroke-opacity="0.65"/>
        <circle cx="310" cy="112" r="38" fill="${c1}" fill-opacity="0.2"/>
        <ellipse cx="310" cy="112" rx="92" ry="26" transform="rotate(-18 310 112)" fill="none" stroke="#f7f4ec" stroke-opacity="0.45" stroke-width="1.6"/>
        <circle cx="240" cy="64" r="3" fill="#fff"/>
        <circle cx="362" cy="164" r="2.5" fill="${c1}"/>
      `;
    } else if (item.motif === "noir") {
      motifMarkup = `
        <polygon points="220,0 400,0 400,250 300,250" fill="${c1}" fill-opacity="0.16"/>
        <line x1="250" y1="0" x2="180" y2="250" stroke="${c1}" stroke-width="3" stroke-opacity="0.65"/>
        <line x1="286" y1="0" x2="216" y2="250" stroke="${c1}" stroke-width="1.5" stroke-opacity="0.35"/>
        <circle cx="332" cy="86" r="28" fill="none" stroke="#f7f4ec" stroke-opacity="0.3" stroke-width="2"/>
      `;
    } else if (item.motif === "horror") {
      motifMarkup = `
        <circle cx="320" cy="84" r="44" fill="${c1}" fill-opacity="0.28"/>
        <path d="M180 250 L255 138 L315 250 Z" fill="#05070a" fill-opacity="0.82"/>
        <path d="M250 250 L328 118 L405 250 Z" fill="#07090d"/>
        <line x1="0" y1="198" x2="400" y2="198" stroke="${c1}" stroke-opacity="0.4" stroke-width="1.5"/>
      `;
    } else if (item.motif === "scifi") {
      motifMarkup = `
        <polygon points="315,44 372,146 258,146" fill="none" stroke="${c1}" stroke-width="2.4" stroke-opacity="0.75"/>
        <polygon points="315,68 352,136 278,136" fill="${c1}" fill-opacity="0.2"/>
        <line x1="20" y1="184" x2="380" y2="184" stroke="#2dd4bf" stroke-opacity="0.35" stroke-width="1.5"/>
      `;
    } else {
      motifMarkup = `
        <rect x="254" y="38" width="108" height="148" rx="8" fill="none" stroke="${c1}" stroke-opacity="0.55" stroke-width="2"/>
        <rect x="270" y="54" width="108" height="148" rx="8" fill="${c1}" fill-opacity="0.16"/>
      `;
    }

    return `
      <svg viewBox="0 0 400 250" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="g-${item.id}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#0d131f"/>
            <stop offset="55%" stop-color="${c2}"/>
            <stop offset="100%" stop-color="#06080c"/>
          </linearGradient>
        </defs>
        <rect width="400" height="250" fill="url(#g-${item.id})"/>
        ${motifMarkup}
        <text x="24" y="42" fill="${c1}" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" letter-spacing="1.6">${item.category.toUpperCase()} · ${item.year}</text>
        <text x="24" y="206" fill="#f7f4ec" font-family="Fraunces, Georgia, serif" font-size="22" font-weight="700">${safeTitle.slice(0, 26)}</text>
        <text x="24" y="226" fill="rgba(247,244,236,0.68)" font-family="JetBrains Mono, monospace" font-size="11">${item.rating} · ${item.runtime} · ON DEMAND</text>
      </svg>
    `;
  }

  /* ========================================================================
     6. COMPACT ISO-18004 SCANNABLE QR CODE SVG GENERATOR (FOR CAST HANDOFF)
     ======================================================================== */

  // Generates a genuine scannable QR Code (Byte mode, ECC Level L, Versions 2-6) in pure vanilla JS
  function generateQrSvg(text) {
    const dataBytes = Array.from(new TextEncoder().encode(text.slice(0, 130)));
    // Version table for ECC L: [version, totalCodewords, ecCodewords, dataCapacityBytes]
    const VERSIONS = [
      [2, 44, 10, 32],
      [3, 70, 15, 53],
      [4, 100, 20, 78],
      [5, 134, 26, 106],
      [6, 172, 18, 134], // 2 blocks of (68 data, 18 ec) -> handle single-block versions 2..5 up to 106 bytes, or trim URL
    ];
    let verInfo = VERSIONS.find((v) => v[0] <= 5 && dataBytes.length <= v[3]);
    let payload = dataBytes;
    if (!verInfo) {
      verInfo = VERSIONS[3]; // Version 5 (106 bytes)
      payload = dataBytes.slice(0, 106);
    }
    const [version, totalCw, ecCw] = verInfo;
    const dataCwCount = totalCw - ecCw;

    // Bit buffer: Mode 0100 (Byte), 8-bit char count, payload, terminator, pad 0xEC/0x11
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(payload.length, 8);
    for (const b of payload) pushBits(b, 8);
    const maxBits = dataCwCount * 8;
    pushBits(0, Math.min(4, maxBits - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      dataCw.push(byte);
    }
    let padToggle = true;
    while (dataCw.length < dataCwCount) {
      dataCw.push(padToggle ? 0xec : 0x11);
      padToggle = !padToggle;
    }

    // GF(256) Reed-Solomon Error Correction (primitive poly 0x11d)
    const exp = new Uint8Array(512);
    const log = new Uint8Array(256);
    let x = 1;
    for (let i = 0; i < 255; i++) {
      exp[i] = x;
      log[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
    const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : exp[log[a] + log[b]]);

    let gen = [1];
    for (let i = 0; i < ecCw; i++) {
      const next = new Array(gen.length + 1).fill(0);
      for (let j = 0; j < gen.length; j++) {
        next[j] ^= gen[j];
        next[j + 1] ^= gfMul(gen[j], exp[i]);
      }
      gen = next;
    }

    const rem = new Array(ecCw).fill(0);
    for (const b of dataCw) {
      const factor = b ^ rem[0];
      rem.shift();
      rem.push(0);
      for (let j = 0; j < ecCw; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }

    const allCw = [...dataCw, ...rem];
    const size = version * 4 + 17;
    const grid = Array.from({ length: size }, () => new Array(size).fill(false));
    const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));

    const setFunc = (r, c, dark) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        grid[r][c] = dark;
        isFunc[r][c] = true;
      }
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const inRing = dr >= 1 && dr <= 5 && dc >= 1 && dc <= 5;
          const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setFunc(r0 + dr, c0 + dc, inOuter && (!inRing || inCore));
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Alignment pattern for versions 2..5 (single alignment center at size - 7)
    const alignPos = [6, size - 7];
    for (const ar of alignPos) {
      for (const ac of alignPos) {
        if ((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setFunc(ar + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    // Reserve format info & dark module
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        if (!isFunc[8][i]) setFunc(8, i, false);
        if (!isFunc[i][8]) setFunc(i, 8, false);
      }
      if (i < 8) {
        if (!isFunc[8][size - 1 - i]) setFunc(8, size - 1 - i, false);
        if (!isFunc[size - 1 - i][8]) setFunc(size - 1 - i, 8, false);
      }
    }
    for (let i = 0; i < 7; i++) setFunc(size - 1 - i, 8, false);
    setFunc(size - 8, 8, true);

    // Zigzag data placement
    let bitIdx = 0;
    const totalBits = allCw.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          const upward = ((right + 1) & 2) === 0;
          const r = upward ? size - 1 - vert : vert;
          if (!isFunc[r][c]) {
            let dark = false;
            if (bitIdx < totalBits) {
              dark = ((allCw[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
              bitIdx++;
            }
            // Mask 0: (r + c) % 2 === 0
            if ((r + c) % 2 === 0) dark = !dark;
            grid[r][c] = dark;
          }
        }
      }
    }

    // Format bits for ECC Level L (01) + Mask 0 (000) -> precomputed BCH = 0b111011111000100 (0x77c4)
    const fmt = 0x77c4;
    const fmtBit = (i) => ((fmt >> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) grid[8][i] = fmtBit(14 - i);
    grid[8][7] = fmtBit(8);
    grid[8][8] = fmtBit(7);
    grid[7][8] = fmtBit(6);
    for (let i = 0; i < 6; i++) grid[5 - i][8] = fmtBit(5 - i);
    for (let i = 0; i < 8; i++) grid[8][size - 8 + i] = fmtBit(7 - i);
    for (let i = 0; i < 7; i++) grid[size - 7 + i][8] = fmtBit(14 - i);

    let paths = "";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c]) paths += `M${c + 2},${r + 2}h1v1h-1z`;
      }
    }
    const vb = size + 4;
    return `<svg viewBox="0 0 ${vb} ${vb}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="${vb}" height="${vb}" fill="#ffffff"/><path d="${paths}" fill="#080a0e"/></svg>`;
  }

  /* ========================================================================
     7. ADAPTIVE VIDEO STREAMING, PLUTO V4 EDGE & MULTI-CDN FAILOVER ENGINE
     ======================================================================== */

  const videoEl = document.getElementById("iptv-video");

  function buildEdgeRelayUrl(rawUrl) {
    return `/api/iptv/stream?url=${encodeURIComponent(rawUrl)}`;
  }

  function buildPlutoStreamUrl(plutoId) {
    return `/api/iptv/pluto/stream/${encodeURIComponent(plutoId)}/master.m3u8`;
  }

  function clearTuneWatchdog() {
    if (state.tuneWatchdog) {
      clearTimeout(state.tuneWatchdog);
      state.tuneWatchdog = null;
    }
  }

  function destroyHls() {
    clearTuneWatchdog();
    if (state.hls) {
      try {
        state.hls.destroy();
      } catch {
        // Ignore cleanup error
      }
      state.hls = null;
    }
  }

  function revokeActiveBlob() {
    if (state.activeBlobUrl) {
      URL.revokeObjectURL(state.activeBlobUrl);
      state.activeBlobUrl = null;
    }
  }

  function setStageLoading(visible, title = "", sub = "") {
    const overlay = document.getElementById("stage-loading-overlay");
    if (!overlay) return;
    overlay.hidden = !visible;
    if (title) document.getElementById("stage-loading-title").textContent = title;
    if (sub) document.getElementById("stage-loading-sub").textContent = sub;
  }

  function setStageError(visible, title = "", desc = "") {
    const overlay = document.getElementById("stage-error-overlay");
    if (!overlay) return;
    overlay.hidden = !visible;
    if (title) document.getElementById("stage-error-title").textContent = title;
    if (desc) document.getElementById("stage-error-desc").textContent = desc;
  }

  function attemptPlayWithAutoplayFallback() {
    if (!videoEl) return;
    const p = videoEl.play();
    if (p && typeof p.catch === "function") {
      p.catch((err) => {
        if (err && err.name === "NotAllowedError" && !videoEl.muted) {
          videoEl.muted = true;
          state.muted = true;
          syncVolumeUi();
          videoEl.play().catch(() => undefined);
          showToast("Live TV muted for instant autoplay — tap Unmute anytime.");
        }
      });
    }
  }

  function resetQualityDropdown(defaultLabel = "Auto HD") {
    const sel = document.getElementById("video-quality-select");
    if (!sel) return;
    sel.innerHTML = "";
    sel.appendChild(el("option", { value: "-1", text: defaultLabel }));
  }

  function buildChannelStreamQueue(channel, forceRelay = false) {
    const candidates = [];
    const seen = new Set();
    const pushCandidate = (url, label, isRelay) => {
      if (!url || seen.has(url)) return;
      seen.add(url);
      candidates.push({ url, label, isRelay });
    };

    const primaryPlutoId = getChannelPlutoId(channel);
    const rawStream = channel.streamUrl || "";
    const isHttpOnly = /^http:\/\//i.test(rawStream);
    const preferRelayPrimary = Boolean(forceRelay) || Boolean(channel.relayFirst) || isHttpOnly;

    if (primaryPlutoId) {
      pushCandidate(buildPlutoStreamUrl(primaryPlutoId), "PLUTO EDGE", true);
    }

    if (rawStream && !extractPlutoIdFromUrl(rawStream)) {
      if (preferRelayPrimary) {
        pushCandidate(buildEdgeRelayUrl(rawStream), "RELAY", true);
        if (!isHttpOnly && !forceRelay) {
          pushCandidate(rawStream, "HLS", false);
        }
      } else {
        pushCandidate(rawStream, "HLS", false);
        pushCandidate(buildEdgeRelayUrl(rawStream), "RELAY", true);
      }
    } else if (rawStream && !primaryPlutoId) {
      pushCandidate(buildEdgeRelayUrl(rawStream), "RELAY", true);
    }

    if (Array.isArray(channel.backupUrls)) {
      for (const bUrl of channel.backupUrls) {
        if (!bUrl) continue;
        const bPluto = extractPlutoIdFromUrl(bUrl);
        if (bPluto) {
          pushCandidate(buildPlutoStreamUrl(bPluto), "PLUTO BACKUP", true);
        } else {
          if (!/^http:\/\//i.test(bUrl) && !forceRelay) {
            pushCandidate(bUrl, "BACKUP HLS", false);
          }
          pushCandidate(buildEdgeRelayUrl(bUrl), "BACKUP RELAY", true);
        }
      }
    }

    if (channel.backupPlutoId && /^[0-9a-f]{24}$/i.test(String(channel.backupPlutoId))) {
      pushCandidate(
        buildPlutoStreamUrl(String(channel.backupPlutoId).toLowerCase()),
        "PLUTO BACKUP",
        true
      );
    }

    return candidates;
  }

  function advanceStreamFailover(reason = "") {
    clearTuneWatchdog();
    if (state.mode !== "live" || !state.currentChannel) return false;
    const nextIdx = state.streamQueueIdx + 1;
    if (nextIdx >= state.streamQueue.length) {
      return false;
    }
    state.streamQueueIdx = nextIdx;
    const nextCandidate = state.streamQueue[nextIdx];
    state.usingRelay = Boolean(nextCandidate.isRelay);

    const ch = state.currentChannel;
    document.getElementById("osd-tech-badge").textContent =
      `${ch.resolution || "HD"} · ${nextCandidate.label}`;
    setStageLoading(
      true,
      `Switching CH ${ch.number || ""} to ${nextCandidate.label}`,
      reason || "Auto-healing stream transport via Cloudflare Edge…"
    );
    loadStreamCandidate(nextCandidate);
    return true;
  }

  function showTerminalStreamError() {
    clearTuneWatchdog();
    setStageLoading(false);
    setStageError(
      true,
      "Broadcast feed temporarily unavailable",
      "Upstream broadcaster may be offline or geo-restricted. Try Edge Relay, Retry, or surf to the next live channel."
    );
  }

  function loadStreamCandidate(candidate) {
    const targetUrl = candidate.url;
    const badgeLabel = candidate.label || (candidate.isRelay ? "RELAY" : "HLS");

    destroyHls();
    revokeActiveBlob();
    setStageError(false);

    videoEl.onerror = null;
    state.tuneWatchdog = setTimeout(() => {
      if (!advanceStreamFailover("Feed response timed out — switching to backup transport…")) {
        showTerminalStreamError();
      }
    }, 11000);

    const isHlsUrl =
      /\.m3u8(\?|$)/i.test(targetUrl) ||
      targetUrl.includes("/api/iptv/stream") ||
      targetUrl.includes("/api/iptv/pluto/stream");

    if (isHlsUrl && window.Hls && window.Hls.isSupported()) {
      const hls = new window.Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 300, // 5-minute rolling Live DVR timeshift buffer!
        maxBufferLength: 60,
        liveSyncDurationCount: 3,
      });
      state.hls = hls;

      hls.loadSource(targetUrl);
      hls.attachMedia(videoEl);

      hls.on(window.Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        clearTuneWatchdog();
        setStageLoading(false);
        const sel = document.getElementById("video-quality-select");
        if (sel && Array.isArray(data.levels) && data.levels.length > 0) {
          sel.innerHTML = "";
          const maxHeight = Math.max(...data.levels.map((l) => l.height || 0));
          sel.appendChild(
            el("option", {
              value: "-1",
              text: maxHeight > 0 ? `Auto (${maxHeight}p)` : "Auto HD",
            })
          );
          data.levels.forEach((lvl, idx) => {
            const label = lvl.height
              ? `${lvl.height}p${lvl.bitrate ? ` · ${(lvl.bitrate / 1000000).toFixed(1)}M` : ""}`
              : `Level ${idx + 1}`;
            sel.appendChild(el("option", { value: String(idx), text: label }));
          });
          if (maxHeight > 0) {
            document.getElementById("osd-tech-badge").textContent = `${maxHeight}p · ${badgeLabel}`;
          }
        }
        attemptPlayWithAutoplayFallback();
      });

      hls.on(window.Hls.Events.ERROR, (_evt, data) => {
        if (!data || !data.fatal) return;
        if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          return;
        }
        if (!advanceStreamFailover("Healing CORS / upstream CDN transport via Edge…")) {
          showTerminalStreamError();
        }
      });
      return;
    }

    // Native HLS (Safari/iOS) or direct stream URL
    resetQualityDropdown(state.mode === "vod" ? "VOD HD" : "Native HLS");
    videoEl.onerror = () => {
      if (!advanceStreamFailover("Direct playback rejected — routing via Edge Relay…")) {
        showTerminalStreamError();
      }
    };
    videoEl.src = targetUrl;
    videoEl.load();
    attemptPlayWithAutoplayFallback();
  }

  /* ---------- Tune Live Channel ---------- */

  function tuneChannel(channel, forceRelay = false) {
    if (!channel) return;
    if (state.recorder.active) {
      stopDvrRecording(true);
    }

    videoEl.onerror = null;
    videoEl.setAttribute("crossorigin", "anonymous");

    const queue = buildChannelStreamQueue(channel, forceRelay);
    const firstCandidate = queue[0] || {
      url: buildEdgeRelayUrl(channel.streamUrl || ""),
      label: "RELAY",
      isRelay: true,
    };

    state.mode = "live";
    state.currentChannel = channel;
    state.currentVod = null;
    state.currentDvrItem = null;
    state.streamQueue = queue;
    state.streamQueueIdx = 0;
    state.usingRelay = Boolean(firstCandidate.isRelay);

    writeStorageJson(STORAGE_KEYS.prefs, {
      lastChannelId: channel.id,
      volume: state.volume,
      muted: state.muted,
    });

    const { current } = getCurrentAndNextForChannel(channel);
    document.getElementById("osd-ch-number").textContent = `CH ${channel.number || "•"}`;
    document.getElementById("osd-ch-name").textContent = channel.name;
    document.getElementById("osd-show-title").textContent = current ? current.title : "Live Broadcast";
    document.getElementById("osd-tech-badge").textContent =
      `${channel.resolution || "HD"} · ${firstCandidate.label}`;
    document.getElementById("video-speed-select").hidden = true;
    videoEl.playbackRate = 1;

    setStageLoading(
      true,
      `Tuning CH ${channel.number || ""} · ${channel.name}`,
      current ? `Now Airing: ${current.title}` : "Connecting to live broadcast…"
    );

    loadStreamCandidate(firstCandidate);

    syncFavoriteButtons();
    renderInspector();
    renderFavoritesShelf();
    renderEpgRowsOnlyHighlight();

    const plutoId = getChannelPlutoId(channel);
    const publicCastUrl = plutoId
      ? `${window.location.origin}${buildPlutoStreamUrl(plutoId)}`
      : channel.streamUrl;

    broadcastToCastReceiver({
      type: "load",
      mode: "live",
      title: `CH ${channel.number || ""} · ${channel.name}`,
      subtitle: current ? current.title : "Live TV",
      streamUrl: publicCastUrl,
    });
  }

  function stepChannel(delta) {
    const list = state.quickFavOnly
      ? getAllChannels().filter((c) => state.favorites.has(c.id))
      : getAllChannels();
    if (list.length === 0) return;
    const curIdx = state.currentChannel
      ? list.findIndex((c) => c.id === state.currentChannel.id)
      : 0;
    const nextIdx = (Math.max(0, curIdx) + delta + list.length) % list.length;
    tuneChannel(list[nextIdx]);
  }

  /* ---------- Play On-Demand Film / Documentary ---------- */

  function playVodTitle(vod, startFromBeginning = false) {
    if (!vod) return;
    if (state.recorder.active) {
      stopDvrRecording(true);
    }

    state.mode = "vod";
    state.currentVod = vod;
    state.usingRelay = true;

    document.getElementById("osd-ch-number").textContent = "ON DEMAND";
    document.getElementById("osd-ch-name").textContent = `${vod.title} (${vod.year})`;
    document.getElementById("osd-show-title").textContent = `${vod.category} · ${vod.runtime}`;
    document.getElementById("osd-tech-badge").textContent = "VOD · HD";
    document.getElementById("video-speed-select").hidden = false;

    setStageLoading(
      true,
      `Loading ${vod.title} (${vod.year})`,
      "Streaming via Cloudflare Edge with byte-range scrubbing & DVR support…"
    );
    setStageError(false);
    destroyHls();
    revokeActiveBlob();
    resetQualityDropdown("On-Demand MP4");

    // Route through /api/iptv/stream so Archive.org redirects carry CORS headers for <video crossorigin="anonymous"> & DVR captureStream()!
    videoEl.onerror = null;
    videoEl.setAttribute("crossorigin", "anonymous");
    const relaySrc = buildEdgeRelayUrl(vod.streamUrl);
    videoEl.src = relaySrc;
    videoEl.load();

    const saved = !startFromBeginning ? state.vodProgress[vod.id] : null;
    const applyResume = () => {
      videoEl.removeEventListener("loadedmetadata", applyResume);
      if (saved && saved.sec > 12 && saved.sec < (videoEl.duration || vod.durationSec) - 20) {
        videoEl.currentTime = saved.sec;
        showToast(`Resumed "${vod.title}" at ${formatDurationClock(saved.sec)}`);
      }
      setStageLoading(false);
      attemptPlayWithAutoplayFallback();
    };
    videoEl.addEventListener("loadedmetadata", applyResume);

    // Fallback to direct video without crossorigin if local preview offline
    videoEl.onerror = () => {
      if (state.mode === "vod" && state.usingRelay) {
        state.usingRelay = false;
        videoEl.removeAttribute("crossorigin");
        videoEl.src = vod.streamUrl;
        videoEl.load();
        attemptPlayWithAutoplayFallback();
      }
    };

    syncFavoriteButtons();
    renderInspector();
    renderVodCatalog();
    document.getElementById("theater-deck")?.scrollIntoView({ behavior: "smooth", block: "nearest" });

    broadcastToCastReceiver({
      type: "load",
      mode: "vod",
      title: `${vod.title} (${vod.year})`,
      subtitle: vod.category,
      streamUrl: vod.streamUrl,
    });
  }

  /* ---------- Play Saved DVR Recording from IndexedDB ---------- */

  function playDvrRecording(rec) {
    if (!rec || !rec.blob) return;
    if (state.recorder.active) {
      stopDvrRecording(true);
    }

    state.mode = "dvr";
    state.currentDvrItem = rec;
    destroyHls();
    revokeActiveBlob();
    setStageError(false);
    setStageLoading(false);

    videoEl.setAttribute("crossorigin", "anonymous");
    state.activeBlobUrl = URL.createObjectURL(rec.blob);
    videoEl.src = state.activeBlobUrl;
    videoEl.load();
    attemptPlayWithAutoplayFallback();

    document.getElementById("osd-ch-number").textContent = "DVR VAULT";
    document.getElementById("osd-ch-name").textContent = rec.title;
    document.getElementById("osd-show-title").textContent =
      `${rec.channelLabel} · Recorded ${new Date(rec.recordedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`;
    document.getElementById("osd-tech-badge").textContent = `DVR · ${formatBytes(rec.sizeBytes)}`;
    document.getElementById("video-speed-select").hidden = false;
    resetQualityDropdown("Recorded DVR");

    syncFavoriteButtons();
    renderInspector();
    document.getElementById("theater-deck")?.scrollIntoView({ behavior: "smooth", block: "start" });
    showToast(`Playing DVR recording: ${rec.title}`);
  }

  /* ========================================================================
     8. CLOUD-EDGE BROWSER DVR ENGINE (INDEXEDDB + MEDIARECORDER + TIMERS)
     ======================================================================== */

  function openDvrDatabase() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("IndexedDB not supported"));
        return;
      }
      const req = window.indexedDB.open(DVR_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DVR_STORE_NAME)) {
          db.createObjectStore(DVR_STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Failed opening DVR database"));
    });
  }

  async function loadAllDvrRecordings() {
    try {
      const db = await openDvrDatabase();
      const items = await new Promise((resolve, reject) => {
        const tx = db.transaction(DVR_STORE_NAME, "readonly");
        const store = tx.objectStore(DVR_STORE_NAME);
        const allReq = store.getAll();
        allReq.onsuccess = () => resolve(allReq.result || []);
        allReq.onerror = () => reject(allReq.error);
      });
      db.close();
      state.dvrRecordings = items.sort((a, b) => b.recordedAt - a.recordedAt);
    } catch {
      state.dvrRecordings = [];
    }
    renderDvrStudio();
  }

  async function saveDvrRecordingToDb(record) {
    try {
      const db = await openDvrDatabase();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(DVR_STORE_NAME, "readwrite");
        tx.objectStore(DVR_STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      state.dvrRecordings.unshift(record);
    } catch {
      // Fallback in-memory session storage if browser is in strict private mode
      state.dvrRecordings.unshift(record);
    }
    renderDvrStudio();
  }

  async function deleteDvrRecordingFromDb(id) {
    try {
      const db = await openDvrDatabase();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(DVR_STORE_NAME, "readwrite");
        tx.objectStore(DVR_STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Ignore
    }
    state.dvrRecordings = state.dvrRecordings.filter((r) => r.id !== id);
    renderDvrStudio();
    showToast("Removed recording from DVR Library.");
  }

  async function clearAllDvrRecordings() {
    try {
      const db = await openDvrDatabase();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(DVR_STORE_NAME, "readwrite");
        tx.objectStore(DVR_STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Ignore
    }
    state.dvrRecordings = [];
    renderDvrStudio();
    showToast("Cleared all saved DVR recordings.");
  }

  function captureVideoThumbnail() {
    try {
      if (!videoEl || videoEl.videoWidth <= 0 || videoEl.videoHeight <= 0) return null;
      const canvas = document.createElement("canvas");
      canvas.width = 480;
      canvas.height = 270;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.8);
    } catch {
      return null;
    }
  }

  function pickRecorderMimeType() {
    if (typeof window.MediaRecorder === "undefined") return "";
    const candidates = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4",
    ];
    for (const mime of candidates) {
      if (window.MediaRecorder.isTypeSupported(mime)) return mime;
    }
    return "";
  }

  function acquireCaptureStream() {
    if (typeof videoEl.captureStream === "function") {
      const s = videoEl.captureStream();
      if (s && s.getTracks().length > 0) return { stream: s, cleanup: null };
    }
    if (typeof videoEl.mozCaptureStream === "function") {
      const s = videoEl.mozCaptureStream();
      if (s && s.getTracks().length > 0) return { stream: s, cleanup: null };
    }
    // Canvas 24fps fallback if captureStream isn't exposed or has 0 tracks yet
    const canvas = document.createElement("canvas");
    canvas.width = videoEl.videoWidth || 1280;
    canvas.height = videoEl.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    const drawTimer = setInterval(() => {
      try {
        if (ctx && videoEl.readyState >= 2) {
          ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        }
      } catch {
        // Ignore cross-origin draw frame error
      }
    }, 42);
    const stream = canvas.captureStream(24);
    return {
      stream,
      cleanup: () => clearInterval(drawTimer),
    };
  }

  function startDvrRecording(overrideDurationMin = null, customLabel = null) {
    if (state.recorder.active) return;
    if (typeof window.MediaRecorder === "undefined") {
      showToast("MediaRecorder is not supported in this browser.");
      return;
    }

    if (videoEl.paused) {
      attemptPlayWithAutoplayFallback();
    }

    let captureObj;
    try {
      captureObj = acquireCaptureStream();
    } catch {
      // If upstream tainted the video element, switch to CORS-clean Edge Relay and retry!
      if (state.mode === "live" && state.currentChannel && !state.usingRelay) {
        showToast("Switching channel to CORS-clean Edge Relay for DVR capture…");
        tuneChannel(state.currentChannel, true);
        setTimeout(() => startDvrRecording(overrideDurationMin, customLabel), 1800);
        return;
      }
      showToast("Unable to initialize DVR stream capture on this source.");
      return;
    }

    const mimeType = pickRecorderMimeType();
    let mr;
    try {
      mr = mimeType
        ? new window.MediaRecorder(captureObj.stream, { mimeType, videoBitsPerSecond: 2500000 })
        : new window.MediaRecorder(captureObj.stream);
    } catch {
      if (captureObj.cleanup) captureObj.cleanup();
      showToast("Waiting for live video frames before starting DVR — try again in 1 second.");
      return;
    }

    let title = customLabel;
    let channelLabel = "Remlap IPTV";
    if (!title) {
      if (state.mode === "live" && state.currentChannel) {
        const { current } = getCurrentAndNextForChannel(state.currentChannel);
        title = current ? current.title : state.currentChannel.name;
        channelLabel = `CH ${state.currentChannel.number || "•"} · ${state.currentChannel.name}`;
      } else if (state.mode === "vod" && state.currentVod) {
        title = `${state.currentVod.title} (Clip)`;
        channelLabel = `On Demand · ${state.currentVod.year}`;
      } else {
        title = "Recorded Broadcast Clip";
      }
    } else if (state.currentChannel) {
      channelLabel = `CH ${state.currentChannel.number || "•"} · ${state.currentChannel.name}`;
    }

    const durSelectVal = Number(document.getElementById("dvr-duration-select")?.value || 0);
    const capMinutes =
      overrideDurationMin !== null ? overrideDurationMin : durSelectVal > 0 ? durSelectVal : 0;

    state.recorder = {
      active: true,
      mediaRecorder: mr,
      chunks: [],
      startedAtMs: Date.now(),
      bytesRecorded: 0,
      tickTimer: null,
      autoStopTimer: null,
      canvasFallbackCleanup: captureObj.cleanup,
      thumbnailDataUrl: captureVideoThumbnail(),
      meta: { title, channelLabel, mimeType: mr.mimeType || mimeType || "video/webm" },
    };

    mr.ondataavailable = (evt) => {
      if (evt.data && evt.data.size > 0) {
        state.recorder.chunks.push(evt.data);
        state.recorder.bytesRecorded += evt.data.size;
        if (!state.recorder.thumbnailDataUrl) {
          state.recorder.thumbnailDataUrl = captureVideoThumbnail();
        }
      }
    };

    mr.onstop = async () => {
      if (state.recorder.canvasFallbackCleanup) {
        state.recorder.canvasFallbackCleanup();
      }
      const durationSec = Math.max(1, Math.round((Date.now() - state.recorder.startedAtMs) / 1000));
      const finalMime = state.recorder.meta?.mimeType || "video/webm";
      const blob = new Blob(state.recorder.chunks, { type: finalMime });
      const thumb = state.recorder.thumbnailDataUrl || captureVideoThumbnail();

      const recItem = {
        id: `dvr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: state.recorder.meta?.title || "Recorded Broadcast",
        channelLabel: state.recorder.meta?.channelLabel || "Remlap IPTV",
        recordedAt: Date.now(),
        durationSec,
        sizeBytes: blob.size,
        mimeType: finalMime,
        thumbnailDataUrl: thumb,
        blob,
      };

      state.recorder.active = false;
      state.recorder.chunks = [];
      syncDvrRecordingUi();

      if (blob.size > 0) {
        await saveDvrRecordingToDb(recItem);
        showToast(`Saved "${recItem.title}" (${formatDurationClock(durationSec)}) to DVR Library!`);
      }
    };

    mr.start(1000);

    state.recorder.tickTimer = setInterval(() => {
      if (!state.recorder.active) return;
      if (!state.recorder.thumbnailDataUrl) {
        state.recorder.thumbnailDataUrl = captureVideoThumbnail();
      }
      syncDvrRecordingUi();
    }, 500);

    if (capMinutes > 0) {
      state.recorder.autoStopTimer = setTimeout(() => {
        if (state.recorder.active) stopDvrRecording();
      }, capMinutes * 60000);
    }

    syncDvrRecordingUi();
    showToast(
      capMinutes > 0
        ? `● DVR Recording "${title}" (${capMinutes}m timer armed)`
        : `● DVR Recording "${title}" — click STOP REC anytime to save`
    );
  }

  function stopDvrRecording(silent = false) {
    if (!state.recorder.active) return;
    if (state.recorder.tickTimer) clearInterval(state.recorder.tickTimer);
    if (state.recorder.autoStopTimer) clearTimeout(state.recorder.autoStopTimer);
    try {
      if (state.recorder.mediaRecorder && state.recorder.mediaRecorder.state !== "inactive") {
        state.recorder.mediaRecorder.stop();
      }
    } catch {
      state.recorder.active = false;
      syncDvrRecordingUi();
    }
    if (!silent) {
      syncDvrRecordingUi();
    }
  }

  function syncDvrRecordingUi() {
    const active = state.recorder.active;
    const elapsedSec = active ? (Date.now() - state.recorder.startedAtMs) / 1000 : 0;
    const clockStr = formatDurationClock(elapsedSec);
    const sizeStr = formatBytes(state.recorder.bytesRecorded);

    const recBtn = document.getElementById("btn-dvr-record");
    const recBtnLabel = document.getElementById("dvr-rec-btn-label");
    if (recBtn && recBtnLabel) {
      recBtn.classList.toggle("is-recording", active);
      recBtn.setAttribute("aria-pressed", String(active));
      recBtnLabel.textContent = active ? `STOP ${clockStr}` : "REC DVR";
    }

    const stageBadge = document.getElementById("stage-rec-indicator");
    const stageTimer = document.getElementById("stage-rec-timer");
    if (stageBadge && stageTimer) {
      stageBadge.hidden = !active;
      stageTimer.textContent = `REC ${clockStr} · ${sizeStr}`;
    }

    const utilPill = document.getElementById("utility-dvr-pill");
    const utilTime = document.getElementById("utility-dvr-time");
    if (utilPill && utilTime) {
      utilPill.hidden = !active;
      utilTime.textContent = `REC ${clockStr}`;
    }

    const inspRec = document.getElementById("btn-inspector-rec");
    const inspRecText = document.getElementById("inspector-rec-text");
    if (inspRec && inspRecText) {
      inspRec.classList.toggle("is-recording", active);
      inspRecText.textContent = active ? `Stop (${clockStr})` : "Record Clip";
    }

    const statusCard = document.getElementById("dvr-status-card");
    const statusTitle = document.getElementById("dvr-status-title");
    const statusSub = document.getElementById("dvr-status-sub");
    const tabRecBtn = document.getElementById("btn-dvr-tab-record");
    const tabRecLabel = document.getElementById("dvr-tab-rec-label");

    if (statusCard && statusTitle && statusSub && tabRecBtn && tabRecLabel) {
      statusCard.classList.toggle("is-recording", active);
      tabRecBtn.classList.toggle("is-recording", active);
      if (active) {
        statusTitle.textContent = `Recording: ${state.recorder.meta?.title || "Live Stream"}`;
        statusSub.textContent = `${state.recorder.meta?.channelLabel || ""} · Elapsed ${clockStr} · ${sizeStr} captured to live buffer`;
        tabRecLabel.textContent = `Stop & Save (${clockStr})`;
      } else {
        statusTitle.textContent = "Ready to Record Any Live Channel or Film";
        statusSub.textContent =
          "Hit REC DVR on the player to capture real playable video & audio directly to persistent local storage, or schedule upcoming EPG shows.";
        tabRecLabel.textContent = "Record Active Stream";
      }
    }
  }

  /* ---------- Scheduled DVR Timers ---------- */

  function scheduleDvrTimer({ channelId, title, startAtMs, durationMin }) {
    const ch = getAllChannels().find((c) => c.id === channelId);
    if (!ch) return;

    if (startAtMs <= Date.now() + 3000) {
      if (!state.currentChannel || state.currentChannel.id !== ch.id || state.mode !== "live") {
        tuneChannel(ch, true);
        setTimeout(() => startDvrRecording(durationMin, title), 1600);
      } else {
        startDvrRecording(durationMin, title);
      }
      return;
    }

    const exists = state.dvrTimers.some(
      (t) => t.channelId === channelId && Math.abs(t.startAtMs - startAtMs) < 60000
    );
    if (exists) {
      showToast("A DVR timer is already armed for that slot.");
      return;
    }

    state.dvrTimers.push({
      id: `tmr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      channelId: ch.id,
      channelName: ch.name,
      channelNumber: ch.number,
      title: title || ch.name,
      startAtMs,
      durationMin: durationMin || 15,
    });
    state.dvrTimers.sort((a, b) => a.startAtMs - b.startAtMs);
    writeStorageJson(STORAGE_KEYS.dvrTimers, state.dvrTimers);
    renderDvrStudio();
    renderInspector();
    renderEpgMatrix();
    showToast(
      `⏱ Armed DVR Timer: "${title}" on CH ${ch.number} at ${formatClock12(new Date(startAtMs))}`
    );
  }

  function checkScheduledDvrTimers() {
    if (state.dvrTimers.length === 0) return;
    const now = Date.now();
    const due = state.dvrTimers.find((t) => now >= t.startAtMs);
    if (!due) return;

    state.dvrTimers = state.dvrTimers.filter((t) => t.id !== due.id);
    writeStorageJson(STORAGE_KEYS.dvrTimers, state.dvrTimers);

    const ch = getAllChannels().find((c) => c.id === due.channelId);
    if (ch && !state.recorder.active) {
      showToast(`● Scheduled DVR starting on CH ${ch.number}: ${due.title}`);
      tuneChannel(ch, true);
      setTimeout(() => {
        startDvrRecording(due.durationMin, due.title);
      }, 1700);
    }
    renderDvrStudio();
    renderEpgMatrix();
  }

  /* ========================================================================
     9. MULTI-PROTOCOL CASTING (CHROMECAST + AIRPLAY + REMOTE + RECEIVER)
     ======================================================================== */

  function initCastSubsystem() {
    try {
      state.cast.bus = new window.BroadcastChannel(CAST_CHANNEL_NAME);
      state.cast.bus.onmessage = (evt) => {
        if (evt.data?.type === "receiver-ready") {
          state.cast.activeTarget = "receiver-window";
          syncCastUi();
          pushCurrentMediaToCastReceiver();
        } else if (evt.data?.type === "receiver-closed") {
          if (state.cast.activeTarget === "receiver-window") {
            state.cast.activeTarget = null;
            syncCastUi();
          }
        }
      };
    } catch {
      state.cast.bus = null;
    }

    // AirPlay detection (Safari / macOS / iOS)
    if (typeof window.WebKitPlaybackTargetAvailabilityEvent !== "undefined" || typeof videoEl.webkitShowPlaybackTargetPicker === "function") {
      state.cast.airPlayAvailable = true;
      videoEl.addEventListener("webkitplaybacktargetavailabilitychanged", (evt) => {
        state.cast.airPlayAvailable = evt.availability === "available";
        syncCastUi();
      });
    }

    // W3C Remote Playback API (Chromium / Android / Edge)
    if (videoEl && videoEl.remote && typeof videoEl.remote.prompt === "function") {
      state.cast.remotePlaybackAvailable = true;
      if (typeof videoEl.remote.watchAvailability === "function") {
        videoEl.remote.watchAvailability((avail) => {
          state.cast.remotePlaybackAvailable = Boolean(avail);
          syncCastUi();
        }).catch(() => {
          state.cast.remotePlaybackAvailable = true;
        });
      }
    }

    // Google Cast Sender SDK hook
    window.__onGCastApiAvailable = (isAvailable) => {
      if (!isAvailable || !window.cast || !window.chrome?.cast) return;
      try {
        const ctx = window.cast.framework.CastContext.getInstance();
        ctx.setOptions({
          receiverApplicationId: window.chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID,
          autoJoinPolicy: window.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED,
        });
        state.cast.googleCastAvailable = true;
        ctx.addEventListener(
          window.cast.framework.CastContextEventType.SESSION_STATE_CHANGED,
          (e) => {
            const st = e.sessionState;
            if (st === "SESSION_STARTED" || st === "SESSION_RESUMED") {
              state.cast.activeTarget = "chromecast";
              loadActiveMediaIntoGoogleCast();
            } else if (st === "SESSION_ENDED") {
              if (state.cast.activeTarget === "chromecast") state.cast.activeTarget = null;
            }
            syncCastUi();
          }
        );
        syncCastUi();
      } catch {
        // Cast context blocked on non-HTTPS or unsupported browser
      }
    };

    syncCastUi();
  }

  function getActivePublicStreamInfo() {
    if (state.mode === "vod" && state.currentVod) {
      return {
        title: `${state.currentVod.title} (${state.currentVod.year})`,
        subtitle: state.currentVod.category,
        streamUrl: state.currentVod.streamUrl,
        mimeType: "video/mp4",
        isLive: false,
      };
    }
    const ch = state.currentChannel || FLAGSHIP_CHANNELS[0];
    const { current } = getCurrentAndNextForChannel(ch);
    const pid = getChannelPlutoId(ch);
    const publicUrl = pid
      ? `${window.location.origin}${buildPlutoStreamUrl(pid)}`
      : ch.streamUrl;
    return {
      title: `CH ${ch.number || ""} · ${ch.name}`,
      subtitle: current ? current.title : ch.category,
      streamUrl: publicUrl,
      mimeType: "application/x-mpegurl",
      isLive: true,
    };
  }

  function loadActiveMediaIntoGoogleCast() {
    if (!state.cast.googleCastAvailable || !window.cast || !window.chrome?.cast) return;
    const session = window.cast.framework.CastContext.getInstance().getCurrentSession();
    if (!session) return;
    const info = getActivePublicStreamInfo();
    const mediaInfo = new window.chrome.cast.media.MediaInfo(info.streamUrl, info.mimeType);
    mediaInfo.streamType = info.isLive
      ? window.chrome.cast.media.StreamType.LIVE
      : window.chrome.cast.media.StreamType.BUFFERED;
    const meta = new window.chrome.cast.media.GenericMediaMetadata();
    meta.title = info.title;
    meta.subtitle = info.subtitle;
    mediaInfo.metadata = meta;
    const req = new window.chrome.cast.media.LoadRequest(mediaInfo);
    session.loadMedia(req).then(
      () => showToast(`Casting "${info.title}" to Chromecast`),
      () => showToast("Chromecast connected — stream handoff rejected by receiver.")
    );
  }

  function broadcastToCastReceiver(payload) {
    if (state.cast.bus && state.cast.activeTarget === "receiver-window") {
      state.cast.bus.postMessage(payload);
    }
    if (payload.type === "load" && state.cast.activeTarget === "chromecast") {
      loadActiveMediaIntoGoogleCast();
    }
  }

  function pushCurrentMediaToCastReceiver() {
    const info = getActivePublicStreamInfo();
    broadcastToCastReceiver({
      type: "load",
      mode: info.isLive ? "live" : "vod",
      title: info.title,
      subtitle: info.subtitle,
      streamUrl: info.streamUrl,
    });
  }

  function launchWirelessReceiverWindow() {
    const win = window.open(
      "/iptv?receiver=1",
      "RemlapIPTVReceiver",
      "width=1280,height=720,menubar=no,toolbar=no,location=no,status=no"
    );
    if (!win) {
      showToast("Pop-up blocked — allow pop-ups to open the Wireless Second-Screen Receiver.");
      return;
    }
    state.cast.receiverWindow = win;
    state.cast.activeTarget = "receiver-window";
    closeModal("cast-modal");
    syncCastUi();
    showToast("Launched Wireless TV Receiver Window — drag it to your TV or 2nd display!");
  }

  function syncCastUi() {
    const info = getActivePublicStreamInfo();
    const gCap = document.getElementById("cap-google-cast");
    if (gCap) {
      gCap.textContent = state.cast.googleCastAvailable ? "SDK Ready" : "Chrome / Edge";
      gCap.classList.toggle("cast-cap-pill--ready", state.cast.googleCastAvailable);
    }
    const aCap = document.getElementById("cap-airplay");
    if (aCap) {
      const ok = state.cast.airPlayAvailable || state.cast.remotePlaybackAvailable;
      aCap.textContent = ok ? "Available" : "Safari / Mobile";
      aCap.classList.toggle("cast-cap-pill--ready", ok);
    }

    const castTitle = document.getElementById("cast-current-title");
    if (castTitle) castTitle.textContent = info.title;
    const urlInput = document.getElementById("cast-direct-url");
    if (urlInput) urlInput.value = info.streamUrl;
    const qrWrap = document.getElementById("cast-qr-wrap");
    if (qrWrap) qrWrap.innerHTML = generateQrSvg(info.streamUrl);

    const active = Boolean(state.cast.activeTarget);
    const stageCastPill = document.getElementById("stage-cast-indicator");
    if (stageCastPill) stageCastPill.hidden = !active;
    const utilLabel = document.getElementById("utility-cast-label");
    if (utilLabel) utilLabel.textContent = active ? "Casting ●" : "Cast";

    const castOverlay = document.getElementById("stage-cast-overlay");
    if (castOverlay) {
      castOverlay.hidden = state.cast.activeTarget !== "chromecast";
      document.getElementById("cast-overlay-program").textContent = info.title;
    }
  }

  function openCastModal() {
    syncCastUi();
    openModal("cast-modal");
  }

  /* ========================================================================
     10. UI RENDERING: FAVORITES, PLUTO EPG, INSPECTOR, VOD, DVR, DISCOVER
     ======================================================================== */

  function syncFavoriteButtons() {
    let isFav = false;
    if (state.mode === "vod" && state.currentVod) {
      isFav = state.vodWatchlist.has(state.currentVod.id);
    } else if (state.currentChannel) {
      isFav = state.favorites.has(state.currentChannel.id);
    }

    const stageStar = document.getElementById("btn-stage-favorite");
    if (stageStar) stageStar.classList.toggle("is-favorited", isFav);

    const inspFav = document.getElementById("btn-inspector-fav");
    const inspFavText = document.getElementById("inspector-fav-text");
    if (inspFav && inspFavText) {
      inspFav.classList.toggle("is-favorited", isFav);
      if (state.mode === "vod") {
        inspFavText.textContent = isFav ? "In Watchlist" : "+ Watchlist";
      } else {
        inspFavText.textContent = isFav ? "Favorited" : "Favorite";
      }
    }

    const favPillCount = document.getElementById("fav-pill-count");
    if (favPillCount) favPillCount.textContent = String(state.favorites.size);
  }

  function toggleChannelFavorite(channelId) {
    if (state.favorites.has(channelId)) {
      state.favorites.delete(channelId);
      showToast("Removed from Favorite Channels");
    } else {
      state.favorites.add(channelId);
      showToast("★ Added to Favorite Channels");
    }
    writeStorageJson(STORAGE_KEYS.favorites, Array.from(state.favorites));
    syncFavoriteButtons();
    renderFavoritesShelf();
    renderEpgCategories();
    renderEpgMatrix();
  }

  function toggleVodWatchlist(vodId) {
    if (state.vodWatchlist.has(vodId)) {
      state.vodWatchlist.delete(vodId);
      showToast("Removed from On-Demand Watchlist");
    } else {
      state.vodWatchlist.add(vodId);
      showToast("★ Saved to On-Demand Watchlist");
    }
    writeStorageJson(STORAGE_KEYS.vodWatchlist, Array.from(state.vodWatchlist));
    syncFavoriteButtons();
    renderVodSpotlight();
    renderVodCatalog();
  }

  /* ---------- Right Inspector Panel ---------- */

  function renderInspector() {
    const modePill = document.getElementById("inspector-mode-pill");
    const catPill = document.getElementById("inspector-cat-pill");
    const titleEl = document.getElementById("inspector-program-title");
    const timeEl = document.getElementById("inspector-time-window");
    const progFill = document.getElementById("inspector-progress-fill");
    const descEl = document.getElementById("inspector-program-desc");
    const upNextCard = document.getElementById("inspector-upnext-card");
    const upNextList = document.getElementById("inspector-up-next-list");

    if (state.mode === "vod" && state.currentVod) {
      const v = state.currentVod;
      modePill.textContent = "ON DEMAND";
      catPill.textContent = v.category;
      titleEl.textContent = `${v.title} (${v.year})`;
      timeEl.textContent = `${v.runtime} · Rated ${v.rating} · Full Feature`;
      const saved = state.vodProgress[v.id];
      const pct = saved && saved.dur > 0 ? Math.min(100, Math.round((saved.sec / saved.dur) * 100)) : 0;
      progFill.style.width = `${pct}%`;
      descEl.textContent = v.desc;
      upNextCard.hidden = false;
      document.getElementById("inspector-upnext-heading").textContent = "MORE IN THIS GENRE";
      const hintEl = upNextCard.querySelector(".upnext-hint");
      if (hintEl) hintEl.textContent = "Instant Stream";
      upNextList.innerHTML = "";
      VOD_CATALOG.filter((item) => item.category === v.category && item.id !== v.id)
        .slice(0, 3)
        .forEach((rec) => {
          const playBtn = el("button", { type: "button", class: "upnext-dvr-btn", text: "▶ Watch" });
          playBtn.addEventListener("click", () => playVodTitle(rec));
          upNextList.appendChild(
            el("div", { class: "upnext-item" }, [
              el("div", { class: "upnext-item-text" }, [
                el("div", { class: "upnext-item-time", text: `${rec.year} · ${rec.runtime}` }),
                el("div", { class: "upnext-item-title", text: rec.title }),
              ]),
              playBtn,
            ])
          );
        });
      return;
    }

    if (state.mode === "dvr" && state.currentDvrItem) {
      const r = state.currentDvrItem;
      modePill.textContent = "DVR REPLAY";
      catPill.textContent = formatBytes(r.sizeBytes);
      titleEl.textContent = r.title;
      timeEl.textContent = `${r.channelLabel} · ${formatDurationClock(r.durationSec)}`;
      progFill.style.width = "100%";
      descEl.textContent = `Playing locally recorded DVR capture stored in your browser's persistent IndexedDB vault.`;
      upNextCard.hidden = true;
      return;
    }

    const ch = state.currentChannel || FLAGSHIP_CHANNELS[0];
    const { current, upcoming, progressPct } = getCurrentAndNextForChannel(ch);
    modePill.textContent = `CH ${ch.number || "•"} · LIVE`;
    catPill.textContent = ch.category;
    titleEl.textContent = current ? current.title : ch.name;
    if (current) {
      const remMin = Math.max(1, Math.ceil((current.endMs - Date.now()) / 60000));
      timeEl.textContent = `${formatClock12(new Date(current.startMs))} – ${formatClock12(new Date(current.endMs))} · ${remMin}m left`;
      descEl.textContent = current.desc;
    } else {
      timeEl.textContent = "24/7 Live Stream";
      descEl.textContent = `Streaming ${ch.name} live in ${ch.resolution || "HD"}.`;
    }
    progFill.style.width = `${Math.round(progressPct)}%`;

    upNextCard.hidden = false;
    document.getElementById("inspector-upnext-heading").textContent = `UP NEXT ON CH ${ch.number || ""}`;
    const liveHintEl = upNextCard.querySelector(".upnext-hint");
    if (liveHintEl) liveHintEl.textContent = "Tap ⏱ to DVR";
    upNextList.innerHTML = "";
    upcoming.forEach((slot) => {
      const isArmed = state.dvrTimers.some(
        (t) => t.channelId === ch.id && Math.abs(t.startAtMs - slot.startMs) < 60000
      );
      const dvrBtn = el("button", {
        type: "button",
        class: `upnext-dvr-btn${isArmed ? " is-scheduled" : ""}`,
        text: isArmed ? "● Armed" : "⏱ DVR",
        title: "Schedule automatic DVR recording for this airing",
      });
      dvrBtn.addEventListener("click", () => {
        scheduleDvrTimer({
          channelId: ch.id,
          title: slot.title,
          startAtMs: slot.startMs,
          durationMin: Math.min(60, slot.durationMin),
        });
      });

      upNextList.appendChild(
        el("div", { class: "upnext-item" }, [
          el("div", { class: "upnext-item-text" }, [
            el("div", {
              class: "upnext-item-time",
              text: `${formatClock12(new Date(slot.startMs))} – ${formatClock12(new Date(slot.endMs))}`,
            }),
            el("div", { class: "upnext-item-title", text: slot.title }),
          ]),
          dvrBtn,
        ])
      );
    });
  }

  /* ---------- Favorites Quick-Surf Shelf ---------- */

  function renderFavoritesShelf() {
    const rail = document.getElementById("favorites-rail");
    const meta = document.getElementById("favorites-shelf-meta");
    if (!rail) return;

    const favChannels = getAllChannels().filter((c) => state.favorites.has(c.id));
    if (meta) {
      meta.textContent =
        favChannels.length > 0
          ? `${favChannels.length} pinned channels · One-tap surf`
          : "Tap ★ on any channel in the guide to pin it here";
    }

    rail.innerHTML = "";
    if (favChannels.length === 0) {
      rail.appendChild(
        el("div", {
          class: "iptv-empty-state",
          text: "No favorite channels pinned yet — click ★ next to any channel below.",
        })
      );
      return;
    }

    favChannels.forEach((ch) => {
      const { current, progressPct } = getCurrentAndNextForChannel(ch);
      const isPlaying =
        state.mode === "live" && state.currentChannel && state.currentChannel.id === ch.id;

      const card = el(
        "button",
        {
          type: "button",
          class: `fav-card${isPlaying ? " is-playing" : ""}`,
          role: "listitem",
        },
        [
          el("div", { class: "fav-card-top" }, [
            el("span", { class: "fav-ch-pill", text: `CH ${ch.number || "•"}` }),
            el("span", { class: "fav-live-tag", text: isPlaying ? "● ON SCREEN" : ch.resolution || "HD" }),
          ]),
          el("div", { class: "fav-card-name", text: ch.name }),
          el("div", { class: "fav-card-show", text: current ? current.title : ch.category }),
          el("div", { class: "fav-card-bar" }, [
            el("span", { style: `width: ${Math.round(progressPct)}%` }),
          ]),
        ]
      );
      card.addEventListener("click", () => tuneChannel(ch));
      rail.appendChild(card);
    });
  }

  /* ---------- Pluto-Style Live Electronic Program Guide (EPG Matrix) ---------- */

  function getFilteredGuideChannels() {
    let list = getAllChannels();

    if (state.quickFavOnly || state.epgCategory === "favorites") {
      list = list.filter((c) => state.favorites.has(c.id));
    } else if (state.epgCategory === "featured") {
      list = list.filter((c) => c.featured);
    } else if (state.epgCategory !== "all") {
      list = list.filter((c) => c.category === state.epgCategory);
    }

    if (state.quickSearch.trim()) {
      const q = state.quickSearch.trim().toLowerCase();
      list = list.filter((c) => {
        const { current } = getCurrentAndNextForChannel(c);
        return (
          c.name.toLowerCase().includes(q) ||
          String(c.number || "").includes(q) ||
          c.category.toLowerCase().includes(q) ||
          (current && current.title.toLowerCase().includes(q))
        );
      });
    }

    return list;
  }

  function renderEpgCategories() {
    const rail = document.getElementById("epg-category-rail");
    if (!rail) return;
    const all = getAllChannels();
    rail.innerHTML = "";

    EPG_CATEGORIES.forEach((cat) => {
      let count = 0;
      if (cat.id === "favorites") count = all.filter((c) => state.favorites.has(c.id)).length;
      else if (cat.id === "all") count = all.length;
      else if (cat.id === "featured") count = all.filter((c) => c.featured).length;
      else count = all.filter((c) => c.category === cat.id).length;

      if (cat.id === "Custom" && count === 0) return;

      const btn = el(
        "button",
        {
          type: "button",
          class: `epg-cat-btn${state.epgCategory === cat.id ? " is-active" : ""}`,
        },
        [
          el("span", { text: cat.label }),
          el("span", { class: "epg-cat-count", text: String(count) }),
        ]
      );
      btn.addEventListener("click", () => {
        state.epgCategory = cat.id;
        renderEpgCategories();
        renderEpgMatrix();
      });
      rail.appendChild(btn);
    });

    document.getElementById("count-live-channels").textContent = String(all.length);
  }

  function getEpgWindowBounds() {
    const now = Date.now();
    // Snap start to current 30-min slot + epgHourOffset
    const slot30 = Math.floor(now / 1800000) * 1800000;
    const windowStartMs = slot30 + state.epgHourOffset * 3600000;
    const windowDurationMs = 3 * 3600000; // 3-hour visible matrix (6 x 30m columns)
    const windowEndMs = windowStartMs + windowDurationMs;
    return { now, windowStartMs, windowEndMs, windowDurationMs };
  }

  function buildChannelAvatar(ch) {
    const [p1, p2] = ch.palette || ["#b83d1b", "#1e293b"];
    const box = el("div", {
      class: "epg-ch-avatar",
      style: `background: linear-gradient(135deg, ${p1} 0%, ${p2} 100%)`,
    });
    const mono = el("span", {
      text: (ch.monogram || ch.name.slice(0, 3)).toUpperCase().slice(0, 4),
    });
    box.appendChild(mono);

    if (ch.logo) {
      const img = el("img", { src: ch.logo, alt: "", loading: "lazy" });
      img.addEventListener("load", () => {
        mono.style.display = "none";
      });
      img.addEventListener("error", () => {
        img.remove();
      });
      box.appendChild(img);
    }
    return box;
  }

  function renderEpgMatrix() {
    const ruler = document.getElementById("epg-time-ruler");
    const rowsContainer = document.getElementById("epg-rows");
    const needle = document.getElementById("epg-now-needle");
    const activeCatLabel = document.getElementById("epg-active-cat-label");
    if (!ruler || !rowsContainer || !needle) return;

    const catObj = EPG_CATEGORIES.find((c) => c.id === state.epgCategory);
    const channels = getFilteredGuideChannels();
    if (activeCatLabel) {
      activeCatLabel.textContent = `${catObj ? catObj.label : state.epgCategory} (${channels.length})`;
    }

    const { now, windowStartMs, windowEndMs, windowDurationMs } = getEpgWindowBounds();

    // Render 6 x 30-minute time columns
    ruler.innerHTML = "";
    for (let i = 0; i < 6; i++) {
      const slotStart = windowStartMs + i * 1800000;
      const slotEnd = slotStart + 1800000;
      const isCurrent = now >= slotStart && now < slotEnd;
      ruler.appendChild(
        el("div", {
          class: `epg-time-slot${isCurrent ? " is-current-slot" : ""}`,
          text: isCurrent && i === 0 ? `ON NOW · ${formatClock12(new Date(slotStart))}` : formatClock12(new Date(slotStart)),
        })
      );
    }

    // Position vertical live playhead needle smoothly across desktop (244px sticky col) & mobile (184px)
    if (now >= windowStartMs && now <= windowEndMs) {
      const ratio = (now - windowStartMs) / windowDurationMs;
      const chColWidth = window.innerWidth <= 860 ? 184 : 244;
      needle.hidden = false;
      needle.style.left = `calc(${chColWidth}px + (100% - ${chColWidth}px) * ${ratio.toFixed(4)})`;
    } else {
      needle.hidden = true;
    }

    rowsContainer.innerHTML = "";
    if (channels.length === 0) {
      rowsContainer.appendChild(
        el("div", {
          class: "iptv-empty-state",
          text: "No channels match your current filter. Reset search or browse Global Directory to add more.",
        })
      );
      return;
    }

    channels.forEach((ch) => {
      const isActive =
        state.mode === "live" && state.currentChannel && state.currentChannel.id === ch.id;
      const isFav = state.favorites.has(ch.id);

      const favBtn = el("button", {
        type: "button",
        class: `epg-fav-btn${isFav ? " is-favorited" : ""}`,
        "aria-label": `Favorite ${ch.name}`,
        title: isFav ? "Remove from Favorites" : "Add to Favorites",
        text: "★",
      });
      favBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleChannelFavorite(ch.id);
      });

      const chTrigger = el("button", { type: "button", class: "epg-ch-trigger" }, [
        buildChannelAvatar(ch),
        el("div", { class: "epg-ch-meta" }, [
          el("div", { class: "epg-ch-num-line" }, [
            el("span", { class: "epg-ch-num", text: `CH ${ch.number || "•"}` }),
            el("span", { class: "epg-ch-hd", text: ch.resolution || "HD" }),
          ]),
          el("span", { class: "epg-ch-title", text: ch.name }),
        ]),
      ]);
      chTrigger.addEventListener("click", () => tuneChannel(ch));

      const isCustom = state.customChannels.some((c) => c.id === ch.id);
      const cellChildren = [favBtn, chTrigger];
      if (isCustom) {
        const removeBtn = el("button", {
          type: "button",
          class: "epg-remove-custom-btn",
          "aria-label": `Remove ${ch.name}`,
          title: "Remove added channel from guide",
          text: "✕",
        });
        removeBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          removeCustomChannel(ch.id);
        });
        cellChildren.push(removeBtn);
      }

      const leftCell = el("div", { class: "epg-channel-cell" }, cellChildren);

      // Program Blocks along 3-hour window
      const track = el("div", { class: "epg-programs-track" });
      const schedule = getChannelSchedule(ch, windowStartMs, windowEndMs);

      schedule.forEach((prog) => {
        const clippedStart = Math.max(windowStartMs, prog.startMs);
        const clippedEnd = Math.min(windowEndMs, prog.endMs);
        const widthPct = ((clippedEnd - clippedStart) / windowDurationMs) * 100;
        const isAiringNow = now >= prog.startMs && now < prog.endMs;
        const isScheduled = state.dvrTimers.some(
          (t) => t.channelId === ch.id && Math.abs(t.startAtMs - prog.startMs) < 60000
        );

        const badges = [];
        if (isAiringNow && isActive) {
          badges.push(el("span", { class: "epg-on-badge", text: "WATCHING" }));
        } else if (isAiringNow) {
          badges.push(el("span", { class: "epg-on-badge", text: "LIVE" }));
        }
        if (isScheduled) {
          badges.push(el("span", { class: "epg-dvr-scheduled-tag", text: "● DVR" }));
        }

        const blockBtn = el(
          "button",
          {
            type: "button",
            class: `epg-prog-block${isAiringNow ? " is-airing-now" : ""}`,
            style: `flex: 0 0 ${widthPct.toFixed(3)}%; max-width: ${widthPct.toFixed(3)}%;`,
            title: isAiringNow
              ? `Click to watch ${prog.title} live on CH ${ch.number}`
              : `Click for program details or to schedule DVR for ${prog.title}`,
          },
          [
            el("div", { class: "epg-prog-top" }, [
              ...badges,
              el("span", { class: "epg-prog-title", text: prog.title }),
            ]),
            el("div", {
              class: "epg-prog-time",
              text: `${formatClock12(new Date(prog.startMs))} – ${formatClock12(new Date(prog.endMs))}`,
            }),
          ]
        );

        blockBtn.addEventListener("click", () => {
          if (isAiringNow) {
            tuneChannel(ch);
          } else {
            openProgramScheduleModal(ch, prog);
          }
        });

        track.appendChild(blockBtn);
      });

      const row = el(
        "div",
        {
          class: `epg-row${isActive ? " is-active-channel" : ""}`,
          "data-channel-id": ch.id,
          role: "listitem",
        },
        [leftCell, track]
      );
      rowsContainer.appendChild(row);
    });
  }

  function renderEpgRowsOnlyHighlight() {
    renderEpgMatrix();
  }

  /* ---------- On-Demand Cinema View ---------- */

  function renderVodSpotlight() {
    const container = document.getElementById("vod-spotlight");
    if (!container) return;
    const spotlights = VOD_CATALOG.filter((v) => v.spotlight);
    const featured = spotlights[state.vodSpotlightIdx % spotlights.length] || VOD_CATALOG[0];
    const inWatchlist = state.vodWatchlist.has(featured.id);

    const watchBtn = el("button", {
      type: "button",
      class: "iptv-btn iptv-btn--amber",
      text: `▶ Watch Feature (${featured.runtime})`,
    });
    watchBtn.addEventListener("click", () => playVodTitle(featured));

    const listBtn = el("button", {
      type: "button",
      class: `iptv-btn iptv-btn--ghost${inWatchlist ? " is-favorited" : ""}`,
      text: inWatchlist ? "★ In Watchlist" : "★ + Watchlist",
    });
    listBtn.addEventListener("click", () => toggleVodWatchlist(featured.id));

    const nextSpotBtn = el("button", {
      type: "button",
      class: "iptv-btn iptv-btn--ghost",
      text: "Next Spotlight →",
    });
    nextSpotBtn.addEventListener("click", () => {
      state.vodSpotlightIdx = (state.vodSpotlightIdx + 1) % spotlights.length;
      renderVodSpotlight();
    });

    container.innerHTML = "";
    container.appendChild(
      el("div", { class: "vod-spotlight-copy" }, [
        el("div", { class: "vod-spotlight-badges" }, [
          el("span", { class: "vod-meta-tag vod-meta-tag--amber", text: "FEATURE SPOTLIGHT" }),
          el("span", { class: "vod-meta-tag", text: featured.category }),
          el("span", { class: "vod-meta-tag", text: `${featured.year} · ${featured.rating}` }),
        ]),
        el("h2", { class: "vod-spotlight-title", text: featured.title }),
        el("p", { class: "vod-spotlight-desc", text: featured.desc }),
        el("div", { class: "vod-spotlight-actions" }, [watchBtn, listBtn, nextSpotBtn]),
      ])
    );

    const artPane = el("div", { class: "vod-spotlight-art", html: buildVodPosterSvg(featured) });
    container.appendChild(artPane);
  }

  function renderVodFilters() {
    const bar = document.getElementById("vod-filter-bar");
    if (!bar) return;
    bar.innerHTML = "";

    VOD_CATEGORIES.forEach((cat) => {
      const btn = el("button", {
        type: "button",
        class: `vod-cat-pill${state.vodCategory === cat ? " is-active" : ""}`,
        text: cat,
      });
      btn.addEventListener("click", () => {
        state.vodCategory = cat;
        renderVodFilters();
        renderVodCatalog();
      });
      bar.appendChild(btn);
    });
    document.getElementById("count-vod-titles").textContent = String(VOD_CATALOG.length);
  }

  function renderVodCatalog() {
    const grid = document.getElementById("vod-catalog");
    if (!grid) return;

    let items = [...VOD_CATALOG];
    if (state.vodCategory === "★ Watchlist" || state.quickFavOnly) {
      items = items.filter((v) => state.vodWatchlist.has(v.id));
    } else if (state.vodCategory === "Continue Watching") {
      items = items.filter((v) => state.vodProgress[v.id]?.sec > 12);
    } else if (state.vodCategory !== "All Titles") {
      items = items.filter((v) => v.category === state.vodCategory);
    }

    if (state.quickSearch.trim()) {
      const q = state.quickSearch.trim().toLowerCase();
      items = items.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          v.category.toLowerCase().includes(q) ||
          v.desc.toLowerCase().includes(q) ||
          String(v.year).includes(q)
      );
    }

    grid.innerHTML = "";
    if (items.length === 0) {
      grid.appendChild(
        el("div", {
          class: "iptv-empty-state",
          text: "No On-Demand titles match this filter yet.",
        })
      );
      return;
    }

    items.forEach((vod) => {
      const isPlaying = state.mode === "vod" && state.currentVod && state.currentVod.id === vod.id;
      const inList = state.vodWatchlist.has(vod.id);
      const prog = state.vodProgress[vod.id];
      const pct = prog && prog.dur > 0 ? Math.min(100, Math.round((prog.sec / prog.dur) * 100)) : 0;

      const posterWrap = el("div", { class: "vod-poster-wrap" });
      posterWrap.innerHTML = buildVodPosterSvg(vod);
      posterWrap.appendChild(el("span", { class: "vod-poster-runtime", text: vod.runtime }));
      posterWrap.appendChild(
        el("div", { class: "vod-poster-play" }, [el("span", { class: "vod-play-circle", text: "▶" })])
      );
      if (pct > 2) {
        posterWrap.appendChild(
          el("div", { class: "vod-resume-bar" }, [el("span", { style: `width: ${pct}%` })])
        );
      }
      posterWrap.addEventListener("click", () => playVodTitle(vod));

      const playBtn = el("button", {
        type: "button",
        class: "iptv-btn iptv-btn--amber",
        text: pct > 3 && pct < 95 ? `▶ Resume (${pct}%)` : "▶ Watch Now",
      });
      playBtn.addEventListener("click", () => playVodTitle(vod));

      const starBtn = el("button", {
        type: "button",
        class: `iptv-btn iptv-btn--ghost${inList ? " is-favorited" : ""}`,
        "aria-label": `Save ${vod.title} to watchlist`,
        text: "★",
      });
      starBtn.addEventListener("click", () => toggleVodWatchlist(vod.id));

      const card = el("article", { class: `vod-card${isPlaying ? " is-playing" : ""}` }, [
        posterWrap,
        el("div", { class: "vod-card-body" }, [
          el("div", {}, [
            el("div", { class: "vod-card-meta", text: `${vod.category} · ${vod.year} · ${vod.rating}` }),
            el("h3", { class: "vod-card-title", text: vod.title }),
            el("p", { class: "vod-card-desc", text: vod.desc }),
          ]),
          el("div", { class: "vod-card-actions" }, [playBtn, starBtn]),
        ]),
      ]);
      grid.appendChild(card);
    });
  }

  /* ---------- DVR Library & Scheduled Timers View ---------- */

  async function renderDvrStudio() {
    const recGrid = document.getElementById("dvr-recordings-grid");
    const schedList = document.getElementById("dvr-scheduled-list");
    const summaryEl = document.getElementById("dvr-storage-summary");
    const quotaEl = document.getElementById("dvr-storage-quota");
    const clearBtn = document.getElementById("btn-dvr-clear-all");
    const badgeCount = document.getElementById("count-dvr-items");
    if (!recGrid || !schedList) return;

    const totalItems = state.dvrRecordings.length + state.dvrTimers.length;
    if (badgeCount) badgeCount.textContent = String(totalItems);

    const totalBytes = state.dvrRecordings.reduce((acc, r) => acc + (r.sizeBytes || 0), 0);
    if (summaryEl) {
      summaryEl.textContent = `${state.dvrRecordings.length} Saved Recording${state.dvrRecordings.length === 1 ? "" : "s"} · ${formatBytes(totalBytes)} stored`;
    }
    if (clearBtn) clearBtn.hidden = state.dvrRecordings.length === 0;

    if (quotaEl && navigator.storage && typeof navigator.storage.estimate === "function") {
      try {
        const est = await navigator.storage.estimate();
        if (est.quota) {
          const availGb = ((est.quota - (est.usage || 0)) / 1073741824).toFixed(1);
          quotaEl.textContent = `IndexedDB Persistent Vault · ~${availGb} GB browser storage available`;
        }
      } catch {
        // Ignore
      }
    }

    recGrid.innerHTML = "";
    if (state.dvrRecordings.length === 0) {
      recGrid.appendChild(
        el("div", {
          class: "iptv-empty-state",
          text: "Your DVR Vault is empty. Click REC DVR on any live channel or On-Demand film to capture video directly to your browser.",
        })
      );
    } else {
      state.dvrRecordings.forEach((rec) => {
        const thumbWrap = el("div", { class: "dvr-thumb-wrap" });
        if (rec.thumbnailDataUrl) {
          thumbWrap.appendChild(el("img", { src: rec.thumbnailDataUrl, alt: rec.title }));
        } else {
          thumbWrap.appendChild(el("div", { class: "dvr-thumb-fallback", text: "DVR VIDEO CAPTURE" }));
        }
        thumbWrap.appendChild(
          el("span", { class: "dvr-duration-pill", text: formatDurationClock(rec.durationSec) })
        );
        thumbWrap.addEventListener("click", () => playDvrRecording(rec));

        const playBtn = el("button", {
          type: "button",
          class: "iptv-btn iptv-btn--amber",
          text: "▶ Play DVR",
        });
        playBtn.addEventListener("click", () => playDvrRecording(rec));

        const dlBtn = el("button", {
          type: "button",
          class: "iptv-btn iptv-btn--ghost",
          text: "⬇ Download",
        });
        dlBtn.addEventListener("click", () => {
          const ext = rec.mimeType && rec.mimeType.includes("mp4") ? "mp4" : "webm";
          const safeName = rec.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48) || "remlap-dvr";
          const a = document.createElement("a");
          const url = URL.createObjectURL(rec.blob);
          a.href = url;
          a.download = `${safeName}.${ext}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
        });

        const delBtn = el("button", {
          type: "button",
          class: "iptv-btn iptv-btn--ghost",
          text: "Delete",
        });
        delBtn.addEventListener("click", () => deleteDvrRecordingFromDb(rec.id));

        recGrid.appendChild(
          el("article", { class: "dvr-rec-card" }, [
            thumbWrap,
            el("div", { class: "dvr-rec-body" }, [
              el("div", { class: "dvr-rec-ch", text: rec.channelLabel }),
              el("h4", { class: "dvr-rec-title", text: rec.title }),
              el("div", {
                class: "dvr-rec-meta",
                text: `${new Date(rec.recordedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · ${formatBytes(rec.sizeBytes)}`,
              }),
              el("div", { class: "dvr-rec-actions" }, [playBtn, dlBtn, delBtn]),
            ]),
          ])
        );
      });
    }

    schedList.innerHTML = "";
    if (state.dvrTimers.length === 0) {
      schedList.appendChild(
        el("div", {
          class: "iptv-empty-state",
          text: "No upcoming DVR timers scheduled. Click any future show in the Live TV Guide or click + Schedule Timer above.",
        })
      );
    } else {
      state.dvrTimers.forEach((tmr) => {
        const minsUntil = Math.max(0, Math.round((tmr.startAtMs - Date.now()) / 60000));
        const recNowBtn = el("button", {
          type: "button",
          class: "iptv-btn iptv-btn--rec-soft",
          text: "● Record Now",
        });
        recNowBtn.addEventListener("click", () => {
          state.dvrTimers = state.dvrTimers.filter((t) => t.id !== tmr.id);
          writeStorageJson(STORAGE_KEYS.dvrTimers, state.dvrTimers);
          scheduleDvrTimer({
            channelId: tmr.channelId,
            title: tmr.title,
            startAtMs: Date.now(),
            durationMin: tmr.durationMin,
          });
          renderDvrStudio();
        });

        const cancelBtn = el("button", {
          type: "button",
          class: "iptv-btn iptv-btn--ghost",
          text: "Cancel",
        });
        cancelBtn.addEventListener("click", () => {
          state.dvrTimers = state.dvrTimers.filter((t) => t.id !== tmr.id);
          writeStorageJson(STORAGE_KEYS.dvrTimers, state.dvrTimers);
          renderDvrStudio();
          renderInspector();
          renderEpgMatrix();
        });

        schedList.appendChild(
          el("div", { class: "dvr-timer-row" }, [
            el("div", { class: "dvr-timer-info" }, [
              el("span", { class: "dvr-timer-title", text: `${tmr.title} · CH ${tmr.channelNumber} ${tmr.channelName}` }),
              el("span", {
                class: "dvr-timer-sub",
                text: `Airs at ${formatClock12(new Date(tmr.startAtMs))} (in ${minsUntil}m) · Capture ${tmr.durationMin}m`,
              }),
            ]),
            el("div", { class: "dvr-rec-actions" }, [recNowBtn, cancelBtn]),
          ])
        );
      });
    }
  }

  /* ---------- Global Free-to-Air Directory (/api/iptv/channels) ---------- */

  function renderDiscoverChips() {
    const row = document.getElementById("discover-cat-chips");
    if (!row) return;
    row.innerHTML = "";
    DISCOVER_CATEGORIES.forEach((cat) => {
      const btn = el("button", {
        type: "button",
        class: `vod-cat-pill${state.discover.category === cat.id ? " is-active" : ""}`,
        text: cat.label,
      });
      btn.addEventListener("click", () => {
        state.discover.category = cat.id;
        state.discover.offset = 0;
        renderDiscoverChips();
        loadGlobalDirectory(false);
      });
      row.appendChild(btn);
    });
  }

  async function loadGlobalDirectory(append = false) {
    const grid = document.getElementById("discover-grid");
    const totalLabel = document.getElementById("discover-total-label");
    const moreRow = document.getElementById("discover-more-row");
    if (!grid) return;

    if (!append) {
      grid.innerHTML = "";
      grid.appendChild(
        el("div", {
          class: "iptv-empty-state",
          text:
            state.discover.category === "pluto"
              ? "Loading 470+ verified Pluto TV live FAST channels & current episodes…"
              : "Scanning global free-to-air directory…",
        })
      );
    }

    try {
      const params = new URLSearchParams({
        category: state.discover.category,
        q: state.discover.query,
        limit: "48",
        offset: String(state.discover.offset),
      });
      const res = await fetch(`/api/iptv/channels?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      state.discover.loadedOnce = true;
      state.discover.total = data.total || 0;
      state.discover.channels = append
        ? [...state.discover.channels, ...(data.channels || [])]
        : data.channels || [];

      if (totalLabel) {
        totalLabel.textContent =
          state.discover.category === "pluto"
            ? `${state.discover.total.toLocaleString()} Verified FAST Channels`
            : `${state.discover.total.toLocaleString()} Streams Found`;
      }
      renderDiscoverGrid();
      if (moreRow) {
        moreRow.hidden = state.discover.channels.length >= state.discover.total;
      }
    } catch {
      grid.innerHTML = "";
      grid.appendChild(
        el("div", {
          class: "iptv-empty-state",
          text: "Channel directory temporarily unreachable — your 88 flagship channels remain live.",
        })
      );
    }
  }

  function addCustomOrDiscoveredChannel(rawCh) {
    const detectedPlutoId = rawCh.plutoId || extractPlutoIdFromUrl(rawCh.streamUrl) || null;
    const existing = getAllChannels().find(
      (c) =>
        (detectedPlutoId && getChannelPlutoId(c) === detectedPlutoId) ||
        c.streamUrl === rawCh.streamUrl
    );
    if (existing) {
      tuneChannel(existing);
      showToast(`Tuned existing channel CH ${existing.number} · ${existing.name}`);
      return existing;
    }

    const nextNum =
      901 +
      state.customChannels.reduce(
        (maxOffset, c, idx) => Math.max(maxOffset, (c.number || 900) - 900, idx + 1),
        0
      );

    const added = {
      id: rawCh.id || `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      number: nextNum,
      name: rawCh.name,
      category: "Custom",
      featured: false,
      resolution: rawCh.resolution || "HD",
      monogram: rawCh.name.slice(0, 4).toUpperCase(),
      palette: ["#0284c7", "#1e293b"],
      logo: rawCh.logo || null,
      streamUrl: rawCh.streamUrl,
      plutoId: detectedPlutoId,
    };

    state.customChannels.push(added);
    writeStorageJson(STORAGE_KEYS.customChannels, state.customChannels);
    renderEpgCategories();
    renderEpgMatrix();
    updateMastheadSummary();
    return added;
  }

  function removeCustomChannel(channelId) {
    const target = state.customChannels.find((c) => c.id === channelId);
    state.customChannels = state.customChannels.filter((c) => c.id !== channelId);
    writeStorageJson(STORAGE_KEYS.customChannels, state.customChannels);
    if (state.favorites.has(channelId)) {
      state.favorites.delete(channelId);
      writeStorageJson(STORAGE_KEYS.favorites, Array.from(state.favorites));
    }
    if (state.currentChannel && state.currentChannel.id === channelId) {
      tuneChannel(FLAGSHIP_CHANNELS[0]);
    }
    syncFavoriteButtons();
    renderFavoritesShelf();
    renderEpgCategories();
    renderEpgMatrix();
    if (state.activeView === "discover") {
      renderDiscoverGrid();
    }
    updateMastheadSummary();
    if (target) {
      showToast(`Removed "${target.name}" from Live Guide`);
    }
  }

  function renderDiscoverGrid() {
    const grid = document.getElementById("discover-grid");
    if (!grid) return;
    grid.innerHTML = "";

    if (state.discover.channels.length === 0) {
      grid.appendChild(
        el("div", { class: "iptv-empty-state", text: "No streams matched your search." })
      );
      return;
    }

    const now = Date.now();
    state.discover.channels.forEach((ch) => {
      const detectedPlutoId = ch.plutoId || extractPlutoIdFromUrl(ch.streamUrl) || null;
      const existingCh = getAllChannels().find(
        (c) =>
          (detectedPlutoId && getChannelPlutoId(c) === detectedPlutoId) ||
          c.streamUrl === ch.streamUrl
      );

      let onNowTitle = ch.onNowTitle || "";
      if (!onNowTitle && detectedPlutoId) {
        const liveEntry = state.plutoGuideMap.get(detectedPlutoId);
        const slot = liveEntry?.timelines?.find((t) => now >= t.startMs && now < t.endMs);
        if (slot) onNowTitle = slot.title;
      }

      const previewBtn = el("button", {
        type: "button",
        class: "iptv-btn iptv-btn--amber",
        text: "▶ Preview Live",
      });
      previewBtn.addEventListener("click", () => {
        tuneChannel(
          {
            id: existingCh ? existingCh.id : ch.id,
            number: existingCh ? existingCh.number : 999,
            name: ch.name,
            category: ch.category || "Global",
            resolution: ch.resolution || "HD",
            streamUrl: ch.streamUrl,
            logo: ch.logo,
            plutoId: detectedPlutoId,
          },
          false
        );
        document.getElementById("theater-deck")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });

      const pinBtn = el("button", {
        type: "button",
        class: "iptv-btn iptv-btn--ghost",
        text: existingCh ? `✓ CH ${existingCh.number}` : "+ Add to Guide",
      });
      pinBtn.addEventListener("click", () => {
        const added = addCustomOrDiscoveredChannel(ch);
        pinBtn.textContent = `✓ CH ${added.number}`;
        showToast(`Added "${added.name}" as CH ${added.number} in your Live Guide!`);
      });

      const signalBtn = el("button", {
        type: "button",
        class: "discover-signal-btn",
        title: "Probe live HLS stream signal via Cloudflare Edge",
        text: detectedPlutoId ? "✓ FAST Live" : "⚡ Test",
      });
      if (detectedPlutoId) {
        signalBtn.setAttribute("data-signal", "ok");
      }
      signalBtn.addEventListener("click", async () => {
        signalBtn.textContent = "Testing…";
        signalBtn.removeAttribute("data-signal");
        try {
          const res = await fetch(`/api/iptv/verify?url=${encodeURIComponent(ch.streamUrl)}`);
          const body = await res.json();
          if (body?.ok) {
            signalBtn.setAttribute("data-signal", "ok");
            signalBtn.textContent = body.isHls ? "✓ Live HLS" : "✓ Online";
          } else {
            signalBtn.setAttribute("data-signal", "dead");
            signalBtn.textContent = "✕ Offline";
          }
        } catch {
          signalBtn.setAttribute("data-signal", "dead");
          signalBtn.textContent = "✕ Offline";
        }
      });

      const cardChildren = [
        el("div", { class: "discover-card-head" }, [
          buildChannelAvatar({ name: ch.name, logo: ch.logo, palette: ["#0f766e", "#0f172a"] }),
          el("div", {}, [
            el("div", { class: "discover-card-title", text: ch.name }),
            el("div", {
              class: "discover-card-sub",
              text: `${ch.category || "Live"} · ${ch.resolution || "HD"}${ch.country ? ` · ${ch.country}` : ""}`,
            }),
          ]),
        ]),
      ];

      if (onNowTitle) {
        cardChildren.push(
          el("div", {
            class: "discover-on-now",
            title: ch.onNowDesc || onNowTitle,
            text: `ON NOW: ${onNowTitle}`,
          })
        );
      }

      cardChildren.push(
        el("div", { class: "discover-card-actions" }, [previewBtn, pinBtn, signalBtn])
      );

      grid.appendChild(el("article", { class: "discover-card" }, cardChildren));
    });
  }

  /* ========================================================================
     11. VIEW SWITCHING, MODALS, TRANSPORT & KEYBOARD CONTROLS
     ======================================================================== */

  function switchView(viewId) {
    state.activeView = viewId;
    document.querySelectorAll("[data-iptv-view]").forEach((btn) => {
      const match = btn.getAttribute("data-iptv-view") === viewId;
      btn.classList.toggle("is-active", match);
      btn.setAttribute("aria-selected", String(match));
    });

    ["live", "vod", "dvr", "discover"].forEach((id) => {
      const pane = document.getElementById(`view-${id}`);
      if (pane) pane.hidden = id !== viewId;
    });

    if (viewId === "vod") {
      renderVodSpotlight();
      renderVodFilters();
      renderVodCatalog();
    } else if (viewId === "dvr") {
      renderDvrStudio();
    } else if (viewId === "discover" && !state.discover.loadedOnce) {
      renderDiscoverChips();
      loadGlobalDirectory(false);
    }
  }

  function openModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.add("is-open");
  }

  function closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.remove("is-open");
  }

  let modalScheduleTarget = null;

  function openProgramScheduleModal(channel = null, prog = null) {
    const targetCh = channel || state.currentChannel || FLAGSHIP_CHANNELS[0];
    modalScheduleTarget = { channel: targetCh, prog };

    const chSel = document.getElementById("sched-channel-select");
    chSel.innerHTML = "";
    getAllChannels().forEach((c) => {
      const opt = el("option", { value: c.id, text: `CH ${c.number} · ${c.name}` });
      if (c.id === targetCh.id) opt.selected = true;
      chSel.appendChild(opt);
    });

    const startSel = document.getElementById("sched-start-select");
    const infoBox = document.getElementById("program-modal-info");
    const titleInput = document.getElementById("sched-title-input");

    if (prog) {
      infoBox.hidden = false;
      document.getElementById("program-modal-title").textContent = prog.title;
      document.getElementById("program-modal-time").textContent =
        `CH ${targetCh.number} ${targetCh.name} · ${formatClock12(new Date(prog.startMs))} – ${formatClock12(new Date(prog.endMs))}`;
      document.getElementById("program-modal-desc").textContent = prog.desc;
      titleInput.value = prog.title;
      startSel.value = "epg";
    } else {
      infoBox.hidden = true;
      document.getElementById("program-modal-title").textContent = "Schedule DVR Timer Recording";
      const { current } = getCurrentAndNextForChannel(targetCh);
      titleInput.value = current ? current.title : `${targetCh.name} Recording`;
      startSel.value = "1";
    }

    openModal("program-modal");
  }

  function syncVolumeUi() {
    if (!videoEl) return;
    videoEl.volume = Math.max(0, Math.min(1, state.volume / 100));
    videoEl.muted = state.muted;
    const muteBtn = document.getElementById("btn-video-mute");
    if (muteBtn) muteBtn.setAttribute("data-muted", String(state.muted || state.volume === 0));
    const slider = document.getElementById("video-volume-slider");
    if (slider) slider.value = String(state.muted ? 0 : state.volume);
  }

  function updateScrubberAndLiveTimeshiftUi() {
    if (!videoEl) return;
    const slider = document.getElementById("video-seek-slider");
    const liveBtn = document.getElementById("btn-go-live");
    const liveLabel = document.getElementById("live-edge-label");
    const timecode = document.getElementById("video-timecode");
    if (!slider || !liveBtn || !liveLabel || !timecode) return;

    if (state.mode === "vod" || state.mode === "dvr") {
      const dur = Number.isFinite(videoEl.duration) && videoEl.duration > 0
        ? videoEl.duration
        : state.currentVod?.durationSec || state.currentDvrItem?.durationSec || 0;
      const cur = videoEl.currentTime || 0;
      if (dur > 0) {
        slider.value = String(Math.round((cur / dur) * 1000));
        timecode.textContent = `${formatDurationClock(cur)} / ${formatDurationClock(dur)}`;
      } else {
        timecode.textContent = formatDurationClock(cur);
      }
      liveBtn.setAttribute("data-edge", "vod");
      liveLabel.textContent = state.mode === "dvr" ? "DVR VAULT" : "ON DEMAND";

      // Persist VOD resume progress every ~4s
      if (state.mode === "vod" && state.currentVod && dur > 30 && cur > 10) {
        state.vodProgress[state.currentVod.id] = { sec: Math.floor(cur), dur: Math.floor(dur), updatedAt: Date.now() };
        writeStorageJson(STORAGE_KEYS.vodProgress, state.vodProgress);
      }
      return;
    }

    // Live TV DVR Timeshift Window
    const seekable = videoEl.seekable;
    if (seekable && seekable.length > 0) {
      const start = seekable.start(0);
      const end = seekable.end(seekable.length - 1);
      const span = Math.max(1, end - start);
      const cur = videoEl.currentTime;
      const lagSec = Math.max(0, end - cur);

      slider.value = String(Math.min(1000, Math.max(0, Math.round(((cur - start) / span) * 1000))));
      if (lagSec > 16 || videoEl.paused) {
        liveBtn.setAttribute("data-edge", "timeshift");
        liveLabel.textContent = `-${formatDurationClock(lagSec)} · GO LIVE`;
        timecode.textContent = `DVR -${formatDurationClock(lagSec)}`;
      } else {
        liveBtn.setAttribute("data-edge", "live");
        liveLabel.textContent = "LIVE";
        timecode.textContent = `LIVE · ${state.currentChannel?.resolution || "HD"}`;
      }
    } else {
      slider.value = "1000";
      liveBtn.setAttribute("data-edge", "live");
      liveLabel.textContent = "LIVE";
      timecode.textContent = `LIVE · ${state.currentChannel?.resolution || "HD"}`;
    }
  }

  function snapToLiveEdge() {
    if (state.mode !== "live" || !videoEl) return;
    const seekable = videoEl.seekable;
    if (seekable && seekable.length > 0) {
      const liveEdge = seekable.end(seekable.length - 1);
      videoEl.currentTime = Math.max(0, liveEdge - 2);
    }
    attemptPlayWithAutoplayFallback();
    showToast("Snapped to live broadcast edge");
  }

  function handleNumericKeypadDigit(digit) {
    state.numpadBuffer = (state.numpadBuffer + digit).slice(0, 4);
    const readout = document.getElementById("osd-numpad-readout");
    const digitsEl = document.getElementById("osd-numpad-digits");
    if (readout && digitsEl) {
      digitsEl.textContent = state.numpadBuffer;
      readout.hidden = false;
    }

    if (state.numpadTimer) clearTimeout(state.numpadTimer);
    state.numpadTimer = setTimeout(() => {
      const targetNumber = Number(state.numpadBuffer);
      state.numpadBuffer = "";
      if (readout) readout.hidden = true;

      const match = getAllChannels().find((c) => c.number === targetNumber);
      if (match) {
        tuneChannel(match);
        showToast(`Tuned CH ${match.number} · ${match.name}`);
      } else {
        showToast(`Channel ${targetNumber} not in lineup`);
      }
    }, 900);
  }

  function updateMastheadSummary() {
    const now = new Date();
    const dayStr = now.toLocaleDateString([], { weekday: "short" }).toUpperCase();
    const clockEl = document.getElementById("iptv-masthead-clock");
    if (clockEl) clockEl.textContent = `LIVE GUIDE · ${dayStr} ${formatClock12(now)}`;

    const sumEl = document.getElementById("iptv-masthead-summary");
    if (sumEl) {
      sumEl.textContent = `${getAllChannels().length} Live Channels · 470+ Pluto FAST Directory · On Demand & DVR`;
    }
  }

  /* ========================================================================
     12. WIRELESS SECOND-SCREEN RECEIVER MODE (?receiver=1)
     ======================================================================== */

  function initReceiverOnlyMode() {
    document.body.innerHTML = `
      <div style="position:fixed;inset:0;background:#000;display:flex;flex-direction:column;justify-content:center;align-items:center;color:#f7f4ec;font-family:'Plus Jakarta Sans',sans-serif;">
        <video id="receiver-video" autoplay playsinline controls style="width:100%;height:100%;object-fit:contain;background:#000;"></video>
        <div id="receiver-osd" style="position:fixed;top:22px;left:26px;padding:10px 16px;border-radius:10px;background:rgba(8,10,14,0.84);border:1px solid rgba(255,190,46,0.55);backdrop-filter:blur(8px);">
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#ffbe2e;font-weight:700;">REMLAP IPTV · WIRELESS RECEIVER</div>
          <div id="receiver-title" style="font-size:16px;font-weight:800;margin-top:2px;">Waiting for console stream…</div>
        </div>
      </div>
    `;

    const rVideo = document.getElementById("receiver-video");
    const rTitle = document.getElementById("receiver-title");
    const rOsd = document.getElementById("receiver-osd");
    let rHls = null;
    let hideTimer = null;

    const flashOsd = (txt) => {
      rTitle.textContent = txt;
      rOsd.style.opacity = "1";
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        rOsd.style.opacity = "0";
      }, 4500);
    };

    const bus = new window.BroadcastChannel(CAST_CHANNEL_NAME);
    bus.onmessage = (evt) => {
      const msg = evt.data || {};
      if (msg.type === "load" && msg.streamUrl) {
        flashOsd(`${msg.title}${msg.subtitle ? ` — ${msg.subtitle}` : ""}`);
        if (rHls) {
          rHls.destroy();
          rHls = null;
        }
        const isReceiverHls =
          /\.m3u8(\?|$)/i.test(msg.streamUrl) ||
          msg.streamUrl.includes("/api/iptv/stream") ||
          msg.streamUrl.includes("/api/iptv/pluto/stream");
        if (isReceiverHls && window.Hls && window.Hls.isSupported()) {
          rHls = new window.Hls();
          rHls.loadSource(msg.streamUrl);
          rHls.attachMedia(rVideo);
          rHls.on(window.Hls.Events.MANIFEST_PARSED, () => rVideo.play().catch(() => undefined));
        } else {
          rVideo.src = buildEdgeRelayUrl(msg.streamUrl);
          rVideo.play().catch(() => undefined);
        }
      } else if (msg.type === "toggle-play") {
        if (rVideo.paused) rVideo.play().catch(() => undefined);
        else rVideo.pause();
      }
    };

    window.addEventListener("beforeunload", () => {
      bus.postMessage({ type: "receiver-closed" });
    });

    setTimeout(() => bus.postMessage({ type: "receiver-ready" }), 250);
  }

  /* ========================================================================
     13. EVENT BINDINGS & BOOTSTRAP
     ======================================================================== */

  function parseInlineM3uText(text, fallbackCategory = "Custom") {
    const lines = text.split(/\r?\n/);
    const out = [];
    let ext = "";
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith("#EXTINF:")) {
        ext = line;
        continue;
      }
      if (line.startsWith("#")) continue;
      if (/^https?:\/\//i.test(line)) {
        const comma = ext.lastIndexOf(",");
        const name = (comma >= 0 ? ext.slice(comma + 1).trim() : "") || "Custom Live Stream";
        out.push({ name: name.slice(0, 80), category: fallbackCategory, streamUrl: line });
        ext = "";
      }
    }
    return out;
  }

  function bindEvents() {
    // Mode Tabs
    document.querySelectorAll("[data-iptv-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchView(btn.getAttribute("data-iptv-view") || "live");
      });
    });

    // Quick Search & Favorites Filter
    const searchInput = document.getElementById("quick-channel-search");
    searchInput?.addEventListener("input", () => {
      state.quickSearch = searchInput.value;
      if (state.activeView === "vod") renderVodCatalog();
      else renderEpgMatrix();
    });

    const favFilterBtn = document.getElementById("btn-quick-fav-filter");
    favFilterBtn?.addEventListener("click", () => {
      state.quickFavOnly = !state.quickFavOnly;
      favFilterBtn.setAttribute("aria-pressed", String(state.quickFavOnly));
      if (state.activeView === "vod") renderVodCatalog();
      else renderEpgMatrix();
    });

    // Favorites Shelf Collapse Toggle
    const favShelfToggle = document.getElementById("btn-toggle-fav-shelf");
    favShelfToggle?.addEventListener("click", () => {
      state.favoritesShelfOpen = !state.favoritesShelfOpen;
      const rail = document.getElementById("favorites-rail");
      if (rail) rail.hidden = !state.favoritesShelfOpen;
      favShelfToggle.setAttribute("aria-expanded", String(state.favoritesShelfOpen));
      favShelfToggle.textContent = state.favoritesShelfOpen ? "Hide" : "Show";
    });

    // Lights Off Toggle
    const lightsBtn = document.getElementById("btn-lights-off");
    lightsBtn?.addEventListener("click", () => {
      state.lightsOff = !state.lightsOff;
      document.body.classList.toggle("iptv-lights-off", state.lightsOff);
      lightsBtn.setAttribute("aria-pressed", String(state.lightsOff));
      lightsBtn.textContent = state.lightsOff ? "Lights On" : "Lights Off";
    });

    // EPG Timeline Navigation
    document.getElementById("epg-prev-time")?.addEventListener("click", () => {
      state.epgHourOffset = Math.max(-3, state.epgHourOffset - 1);
      renderEpgMatrix();
    });
    document.getElementById("epg-now-btn")?.addEventListener("click", () => {
      state.epgHourOffset = 0;
      renderEpgMatrix();
    });
    document.getElementById("epg-next-time")?.addEventListener("click", () => {
      state.epgHourOffset = Math.min(12, state.epgHourOffset + 1);
      renderEpgMatrix();
    });

    // Video Element Events
    videoEl?.addEventListener("play", () => {
      clearTuneWatchdog();
      state.isPlaying = true;
      document.getElementById("btn-video-play")?.setAttribute("data-playing", "true");
      setStageLoading(false);
    });
    videoEl?.addEventListener("playing", () => {
      clearTuneWatchdog();
      state.isPlaying = true;
      document.getElementById("btn-video-play")?.setAttribute("data-playing", "true");
      setStageLoading(false);
    });
    videoEl?.addEventListener("pause", () => {
      state.isPlaying = false;
      document.getElementById("btn-video-play")?.setAttribute("data-playing", "false");
      updateScrubberAndLiveTimeshiftUi();
    });
    videoEl?.addEventListener("waiting", () => {
      if (state.isPlaying) {
        setStageLoading(true, "Buffering stream…", "Adaptive bitrate adjusting…");
      }
    });
    videoEl?.addEventListener("timeupdate", updateScrubberAndLiveTimeshiftUi);

    // OSD auto-fade on mouse idle over video
    const viewport = document.getElementById("video-viewport");
    const wakeOsd = () => {
      viewport?.classList.remove("is-osd-idle");
      if (state.osdIdleTimer) clearTimeout(state.osdIdleTimer);
      state.osdIdleTimer = setTimeout(() => {
        if (state.isPlaying) viewport?.classList.add("is-osd-idle");
      }, 3400);
    };
    viewport?.addEventListener("mousemove", wakeOsd);
    viewport?.addEventListener("click", (e) => {
      if (e.target === videoEl) {
        if (videoEl.paused) attemptPlayWithAutoplayFallback();
        else videoEl.pause();
      }
    });

    // Transport Controls
    document.getElementById("btn-video-play")?.addEventListener("click", () => {
      if (videoEl.paused) attemptPlayWithAutoplayFallback();
      else videoEl.pause();
      broadcastToCastReceiver({ type: "toggle-play" });
    });
    document.getElementById("btn-ch-prev")?.addEventListener("click", () => stepChannel(-1));
    document.getElementById("btn-ch-next")?.addEventListener("click", () => stepChannel(1));

    document.getElementById("btn-seek-back")?.addEventListener("click", () => {
      videoEl.currentTime = Math.max(0, (videoEl.currentTime || 0) - 15);
      updateScrubberAndLiveTimeshiftUi();
    });
    document.getElementById("btn-seek-fwd")?.addEventListener("click", () => {
      const maxT =
        videoEl.seekable && videoEl.seekable.length > 0
          ? videoEl.seekable.end(videoEl.seekable.length - 1)
          : videoEl.duration || Infinity;
      videoEl.currentTime = Math.min(maxT, (videoEl.currentTime || 0) + 30);
      updateScrubberAndLiveTimeshiftUi();
    });

    document.getElementById("btn-go-live")?.addEventListener("click", () => {
      if (state.mode === "live") snapToLiveEdge();
    });

    const seekSlider = document.getElementById("video-seek-slider");
    seekSlider?.addEventListener("input", () => {
      const ratio = Number(seekSlider.value) / 1000;
      if (state.mode === "vod" || state.mode === "dvr") {
        if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
          videoEl.currentTime = ratio * videoEl.duration;
        }
      } else if (videoEl.seekable && videoEl.seekable.length > 0) {
        const start = videoEl.seekable.start(0);
        const end = videoEl.seekable.end(videoEl.seekable.length - 1);
        videoEl.currentTime = start + ratio * (end - start);
      }
      updateScrubberAndLiveTimeshiftUi();
    });

    // Volume & Mute
    document.getElementById("btn-video-mute")?.addEventListener("click", () => {
      state.muted = !state.muted;
      syncVolumeUi();
    });
    const volSlider = document.getElementById("video-volume-slider");
    volSlider?.addEventListener("input", () => {
      state.volume = Number(volSlider.value);
      state.muted = state.volume === 0;
      syncVolumeUi();
    });

    // Speed & HLS Quality Selectors
    const speedSel = document.getElementById("video-speed-select");
    speedSel?.addEventListener("change", () => {
      videoEl.playbackRate = Number(speedSel.value) || 1;
    });

    const qualSel = document.getElementById("video-quality-select");
    qualSel?.addEventListener("change", () => {
      if (state.hls) {
        state.hls.currentLevel = Number(qualSel.value);
        showToast(
          Number(qualSel.value) === -1
            ? "Switched to Adaptive Auto HD"
            : `Locked quality to ${qualSel.options[qualSel.selectedIndex]?.text || "selected level"}`
        );
      }
    });

    // Stage Favorite, Inspector Actions & Error Recovery
    const toggleActiveFav = () => {
      if (state.mode === "vod" && state.currentVod) toggleVodWatchlist(state.currentVod.id);
      else if (state.currentChannel) toggleChannelFavorite(state.currentChannel.id);
    };
    document.getElementById("btn-stage-favorite")?.addEventListener("click", toggleActiveFav);
    document.getElementById("btn-inspector-fav")?.addEventListener("click", toggleActiveFav);

    const toggleActiveDvr = () => {
      if (state.recorder.active) stopDvrRecording();
      else startDvrRecording();
    };
    document.getElementById("btn-dvr-record")?.addEventListener("click", toggleActiveDvr);
    document.getElementById("btn-inspector-rec")?.addEventListener("click", toggleActiveDvr);
    document.getElementById("btn-dvr-tab-record")?.addEventListener("click", toggleActiveDvr);
    document.getElementById("utility-dvr-pill")?.addEventListener("click", () => switchView("dvr"));

    document.getElementById("btn-error-relay")?.addEventListener("click", () => {
      if (state.currentChannel) tuneChannel(state.currentChannel, true);
    });
    document.getElementById("btn-error-retry")?.addEventListener("click", () => {
      if (state.mode === "vod" && state.currentVod) playVodTitle(state.currentVod);
      else if (state.currentChannel) tuneChannel(state.currentChannel, state.usingRelay);
    });
    document.getElementById("btn-error-next")?.addEventListener("click", () => stepChannel(1));

    // PiP, Theater Mode, Fullscreen
    document.getElementById("btn-stage-pip")?.addEventListener("click", async () => {
      try {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
        } else if (videoEl.requestPictureInPicture) {
          await videoEl.requestPictureInPicture();
        } else {
          showToast("Picture-in-Picture is not available in this browser.");
        }
      } catch {
        showToast("Start video playback before entering Picture-in-Picture.");
      }
    });

    const theaterBtn = document.getElementById("btn-stage-theater");
    theaterBtn?.addEventListener("click", () => {
      state.theaterWide = !state.theaterWide;
      document.getElementById("theater-grid")?.classList.toggle("is-theater-wide", state.theaterWide);
      theaterBtn.setAttribute("aria-pressed", String(state.theaterWide));
    });

    document.getElementById("btn-stage-fullscreen")?.addEventListener("click", () => {
      const target = document.getElementById("video-viewport");
      if (!document.fullscreenElement) {
        target?.requestFullscreen?.().catch(() => videoEl?.webkitEnterFullscreen?.());
      } else {
        document.exitFullscreen?.();
      }
    });

    // Casting Modal & Triggers
    document.getElementById("open-cast-modal-btn")?.addEventListener("click", openCastModal);
    document.getElementById("btn-stage-cast")?.addEventListener("click", openCastModal);
    document.getElementById("btn-inspector-cast")?.addEventListener("click", openCastModal);
    document.getElementById("btn-cast-Manage")?.addEventListener("click", openCastModal);
    document.getElementById("close-cast-modal")?.addEventListener("click", () => closeModal("cast-modal"));

    document.getElementById("btn-cast-disconnect")?.addEventListener("click", () => {
      if (state.cast.activeTarget === "chromecast" && window.cast) {
        window.cast.framework.CastContext.getInstance().endCurrentSession(true);
      }
      if (state.cast.receiverWindow && !state.cast.receiverWindow.closed) {
        state.cast.receiverWindow.close();
      }
      state.cast.activeTarget = null;
      syncCastUi();
      showToast("Stopped external casting");
    });

    document.getElementById("btn-cast-google")?.addEventListener("click", () => {
      if (state.cast.googleCastAvailable && window.cast) {
        window.cast.framework.CastContext.getInstance()
          .requestSession()
          .then(
            () => {
              closeModal("cast-modal");
              loadActiveMediaIntoGoogleCast();
            },
            () => {
              document.getElementById("cast-status-msg").textContent =
                "No Chromecast selected or found on subnet — try Wireless Second-Screen Receiver or QR handoff below.";
            }
          );
      } else if (videoEl.remote && typeof videoEl.remote.prompt === "function") {
        videoEl.remote.prompt().catch(() => {
          document.getElementById("cast-status-msg").textContent =
            "No remote cast display detected on local network — use Wireless Receiver Window or copy stream URL.";
        });
      } else {
        document.getElementById("cast-status-msg").textContent =
          "Google Cast requires Chrome/Edge over HTTPS — use Wireless Receiver Window, AirPlay, or QR scan below!";
      }
    });

    document.getElementById("btn-cast-airplay")?.addEventListener("click", () => {
      if (typeof videoEl.webkitShowPlaybackTargetPicker === "function") {
        videoEl.webkitShowPlaybackTargetPicker();
      } else if (videoEl.remote && typeof videoEl.remote.prompt === "function") {
        videoEl.remote.prompt().catch(() => {
          document.getElementById("cast-status-msg").textContent =
            "No AirPlay or Remote Playback display detected on your network.";
        });
      } else {
        document.getElementById("cast-status-msg").textContent =
          "AirPlay picker is native to Safari on macOS/iOS — scan the QR code below to open directly on iPhone/iPad & AirPlay!";
      }
    });

    document.getElementById("btn-cast-receiver-window")?.addEventListener("click", launchWirelessReceiverWindow);

    document.getElementById("btn-cast-vlc")?.addEventListener("click", () => {
      const info = getActivePublicStreamInfo();
      window.location.href = `vlc://${info.streamUrl.replace(/^https?:\/\//i, "")}`;
      showToast("Sent stream URI to VLC Media Player");
    });

    document.getElementById("btn-copy-cast-url")?.addEventListener("click", async () => {
      const val = document.getElementById("cast-direct-url")?.value || "";
      try {
        await navigator.clipboard.writeText(val);
        showToast("Copied direct broadcast stream URL to clipboard");
      } catch {
        document.getElementById("cast-direct-url")?.select();
      }
    });

    // DVR Timer Scheduler Modal
    document.getElementById("btn-open-schedule-modal")?.addEventListener("click", () =>
      openProgramScheduleModal(state.currentChannel, null)
    );
    document.getElementById("close-program-modal")?.addEventListener("click", () =>
      closeModal("program-modal")
    );
    document.getElementById("btn-program-tune-now")?.addEventListener("click", () => {
      const chId = document.getElementById("sched-channel-select")?.value;
      const ch = getAllChannels().find((c) => c.id === chId);
      closeModal("program-modal");
      if (ch) tuneChannel(ch);
    });
    document.getElementById("dvr-schedule-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const chId = document.getElementById("sched-channel-select").value;
      const startVal = document.getElementById("sched-start-select").value;
      const durMin = Number(document.getElementById("sched-duration-select").value) || 15;
      const label = document.getElementById("sched-title-input").value.trim() || "Scheduled DVR";

      let startAtMs = Date.now();
      if (startVal === "epg" && modalScheduleTarget?.prog) {
        startAtMs = modalScheduleTarget.prog.startMs;
      } else {
        startAtMs = Date.now() + Number(startVal || 0) * 60000;
      }

      closeModal("program-modal");
      scheduleDvrTimer({ channelId: chId, title: label, startAtMs, durationMin: durMin });
    });

    document.getElementById("btn-dvr-clear-all")?.addEventListener("click", clearAllDvrRecordings);

    // Custom M3U / Stream Importer Modal
    document.getElementById("open-m3u-modal-btn")?.addEventListener("click", () => openModal("m3u-modal"));
    document.getElementById("close-m3u-modal")?.addEventListener("click", () => closeModal("m3u-modal"));
    document.getElementById("m3u-import-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const urlVal = document.getElementById("custom-iptv-url").value.trim();
      const nameVal = document.getElementById("custom-iptv-name").value.trim();
      const catVal = document.getElementById("custom-iptv-cat").value.trim() || "Custom";
      const rawText = document.getElementById("custom-iptv-raw").value.trim();
      const statusEl = document.getElementById("m3u-import-status");
      statusEl.hidden = false;

      if (rawText) {
        const parsed = parseInlineM3uText(rawText, catVal);
        if (parsed.length === 0) {
          statusEl.textContent = "No valid http(s) stream URLs found in pasted M3U text.";
          return;
        }
        let firstAdded = null;
        parsed.slice(0, 120).forEach((entry) => {
          const ch = addCustomOrDiscoveredChannel(entry);
          if (!firstAdded) firstAdded = ch;
        });
        closeModal("m3u-modal");
        document.getElementById("custom-iptv-raw").value = "";
        if (firstAdded) tuneChannel(firstAdded);
        showToast(`Imported ${parsed.length} channel(s) into your Pluto Guide!`);
        return;
      }

      if (!urlVal) {
        statusEl.textContent = "Enter a stream/.m3u URL or paste #EXTM3U text.";
        return;
      }

      if (/\.m3u$/i.test(urlVal.split("?")[0])) {
        statusEl.textContent = "Fetching & parsing remote .M3U playlist via Edge…";
        try {
          const res = await fetch(`/api/iptv/m3u?url=${encodeURIComponent(urlVal)}`);
          const body = await res.json();
          if (!res.ok || !Array.isArray(body.channels) || body.channels.length === 0) {
            statusEl.textContent = body.error || "No channels found at that playlist URL.";
            return;
          }
          let first = null;
          body.channels.slice(0, 100).forEach((c) => {
            const added = addCustomOrDiscoveredChannel(c);
            if (!first) first = added;
          });
          closeModal("m3u-modal");
          if (first) tuneChannel(first);
          showToast(`Imported ${body.channels.length} channels from remote M3U!`);
        } catch {
          statusEl.textContent = "Could not load remote M3U playlist.";
        }
        return;
      }

      const added = addCustomOrDiscoveredChannel({
        name: nameVal || "Custom Live Stream",
        category: catVal,
        streamUrl: urlVal,
        resolution: "HD",
      });
      closeModal("m3u-modal");
      tuneChannel(added);
      showToast(`Added CH ${added.number} · ${added.name}`);
    });

    document.getElementById("btn-clear-custom-channels")?.addEventListener("click", () => {
      state.customChannels = [];
      writeStorageJson(STORAGE_KEYS.customChannels, []);
      renderEpgCategories();
      renderEpgMatrix();
      updateMastheadSummary();
      closeModal("m3u-modal");
      showToast("Reset custom imported channels");
    });

    // Global Directory Search & Load More
    document.getElementById("discover-search-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      state.discover.query = document.getElementById("discover-search-input")?.value.trim() || "";
      state.discover.offset = 0;
      loadGlobalDirectory(false);
    });
    document.getElementById("btn-discover-more")?.addEventListener("click", () => {
      state.discover.offset += 48;
      loadGlobalDirectory(true);
    });

    // Roadmap Modal & Backdrop dismissal
    document.querySelectorAll(".roadmap-trigger").forEach((btn) => {
      btn.addEventListener("click", () => openModal("roadmap-modal"));
    });
    document.getElementById("close-roadmap-modal")?.addEventListener("click", () =>
      closeModal("roadmap-modal")
    );
    document.querySelectorAll(".iptv-modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.remove("is-open");
      });
    });

    // Living-Room Remote Keyboard Shortcuts
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.querySelectorAll(".iptv-modal-backdrop.is-open").forEach((m) => m.classList.remove("is-open"));
        return;
      }
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleNumericKeypadDigit(e.key);
        return;
      }

      if (e.key === " ") {
        e.preventDefault();
        if (videoEl.paused) attemptPlayWithAutoplayFallback();
        else videoEl.pause();
      } else if (e.key === "ArrowUp" || e.key === "[") {
        e.preventDefault();
        stepChannel(-1);
      } else if (e.key === "ArrowDown" || e.key === "]") {
        e.preventDefault();
        stepChannel(1);
      } else if (e.key.toLowerCase() === "m") {
        state.muted = !state.muted;
        syncVolumeUi();
      } else if (e.key.toLowerCase() === "r") {
        if (state.recorder.active) stopDvrRecording();
        else startDvrRecording();
      } else if (e.key.toLowerCase() === "f") {
        document.getElementById("btn-stage-fullscreen")?.click();
      } else if (e.key.toLowerCase() === "t") {
        document.getElementById("btn-stage-theater")?.click();
      }
    });
  }

  async function init() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("receiver") === "1") {
      initReceiverOnlyMode();
      return;
    }

    // Hydrate persisted state
    const savedFavs = readStorageJson(STORAGE_KEYS.favorites, null);
    if (Array.isArray(savedFavs)) state.favorites = new Set(savedFavs);

    const savedWatch = readStorageJson(STORAGE_KEYS.vodWatchlist, null);
    if (Array.isArray(savedWatch)) state.vodWatchlist = new Set(savedWatch);

    state.vodProgress = readStorageJson(STORAGE_KEYS.vodProgress, {}) || {};

    // Auto-heal any previously added custom channels (attach Pluto v4 ID if jmp2.uk / pluto.tv)
    const rawCustom = readStorageJson(STORAGE_KEYS.customChannels, []);
    state.customChannels = Array.isArray(rawCustom)
      ? rawCustom
          .filter((c) => c && typeof c.streamUrl === "string" && c.name)
          .map((c) => {
            const detectedPid = c.plutoId || extractPlutoIdFromUrl(c.streamUrl) || null;
            return detectedPid ? { ...c, plutoId: detectedPid } : c;
          })
      : [];

    // One-time v2 favorites upgrade: pin People Are Awesome, Modern Marvels, Ancient Aliens & MythBusters
    const allIds = new Set(getAllChannels().map((c) => c.id));
    let favsChanged = false;
    for (const id of Array.from(state.favorites)) {
      if (!allIds.has(id)) {
        state.favorites.delete(id);
        favsChanged = true;
      }
    }
    if (!readStorageJson(STORAGE_KEYS.favSeedV2, false)) {
      for (const newFav of ["people-are-awesome", "modern-marvels", "ancient-aliens", "mythbusters"]) {
        if (allIds.has(newFav) && !state.favorites.has(newFav)) {
          state.favorites.add(newFav);
          favsChanged = true;
        }
      }
      writeStorageJson(STORAGE_KEYS.favSeedV2, true);
    }
    if (favsChanged) {
      writeStorageJson(STORAGE_KEYS.favorites, Array.from(state.favorites));
    }

    state.dvrTimers = (readStorageJson(STORAGE_KEYS.dvrTimers, []) || []).filter(
      (t) => t && t.startAtMs > Date.now() - 60000
    );

    const prefs = readStorageJson(STORAGE_KEYS.prefs, null);
    if (prefs) {
      if (typeof prefs.volume === "number") state.volume = prefs.volume;
      if (typeof prefs.muted === "boolean") state.muted = prefs.muted;
    }

    // Check edge colo subtly for top utility strip
    fetch("/api/telemetry")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.network?.colo) {
          const edgeEl = document.getElementById("utility-edge-node");
          if (edgeEl) edgeEl.textContent = `EDGE: ${data.network.colo}`;
        }
      })
      .catch(() => undefined);

    syncVolumeUi();
    bindEvents();
    initCastSubsystem();
    updateMastheadSummary();
    renderEpgCategories();
    renderFavoritesShelf();
    renderEpgMatrix();
    await loadAllDvrRecordings();

    // Sync real-time Pluto TV episode guide in background (and refresh every 5 minutes)
    syncPlutoLiveGuide();
    setInterval(syncPlutoLiveGuide, 300000);

    // Tune initial channel (deep link ?ch=201 or last watched or CH 101 ABC News Live)
    const chParam = Number(urlParams.get("ch"));
    const all = getAllChannels();
    const initialChannel =
      (Number.isFinite(chParam) && all.find((c) => c.number === chParam)) ||
      (prefs?.lastChannelId && all.find((c) => c.id === prefs.lastChannelId)) ||
      FLAGSHIP_CHANNELS[0];

    tuneChannel(initialChannel);

    // Live EPG clock & DVR timer scheduler heartbeat
    setInterval(() => {
      updateMastheadSummary();
      checkScheduledDvrTimers();
      if (state.activeView === "live") {
        renderInspector();
        renderFavoritesShelf();
        // Refresh EPG needle & live boundaries every 20s
        renderEpgMatrix();
      }
    }, 20000);

    setInterval(checkScheduledDvrTimers, 4000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
