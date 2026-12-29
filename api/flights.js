import {
  openSkyClientCredentials,
  openSkyProxy,
} from '../server/providers/aircraft/opensky.js';
import { normalizeAdsbLolPointResponse } from '../src/data/adsbLolFallback.js';
import { positionedOpenSkyAircraftId } from '../src/sources/adsbFields.js';
import { readResponseJsonCapped } from '../src/sources/httpBody.js';
import {
  jsonFunction,
  mountProvider,
  providerJson,
} from '../site/server/gev.js';

// One worldwide snapshot costs 4 OpenSky credits: 4,000 a day with an account
// (OPENSKY_CLIENT_ID and OPENSKY_CLIENT_SECRET), 400 without.
const cacheSeconds = ({ source }) =>
  source === 'adsb.lol' ? 120 : openSkyClientCredentials() ? 90 : 900;
/** How long OpenSky may take, and how long to leave it alone after a failure. */
const OPENSKY_WAIT_MS = 9_000;
const OPENSKY_REST_MS = 15 * 60_000;
const MAX_AGE_SECONDS = 20 * 60;

/**
 * Busy airspace, for when OpenSky does not answer: it can refuse requests
 * from cloud servers. adsb.lol answers for 250 nautical miles around a point.
 */
const ADSB_LOL_POINTS = [
  [41, -74],
  [34, -84],
  [27, -81],
  [42, -87],
  [32, -97],
  [39, -105],
  [34, -117],
  [46, -121],
  [20, -99],
  [-23, -46],
  [51, 0],
  [49, 8],
  [41, 1],
  [45, 12],
  [55, 14],
  [40, 30],
  [25, 54],
  [20, 74],
  [13, 101],
  [36, 138],
  [-34, 150],
];

const askOpenSky = mountProvider(openSkyProxy());

async function fromAdsbLol() {
  const answers = [];
  for (let i = 0; i < ADSB_LOL_POINTS.length; i += 4)
    answers.push(
      ...(await Promise.allSettled(
        ADSB_LOL_POINTS.slice(i, i + 4).map(async ([lat, lon]) => {
          const response = await fetch(
            `https://api.adsb.lol/v2/lat/${lat}/lon/${lon}/dist/250`,
            { signal: AbortSignal.timeout(8000) },
          );
          if (!response.ok) throw new Error(`adsb.lol ${response.status}`);
          return normalizeAdsbLolPointResponse(
            await readResponseJsonCapped(response, 8 * 1024 * 1024),
          );
        }),
      )),
    );
  const found = answers.filter((a) => a.status === 'fulfilled');
  if (!found.length) throw answers[0].reason;
  return {
    source: 'adsb.lol',
    time: Math.max(...found.map((a) => a.value.time)),
    states: found.flatMap((a) => a.value.states),
  };
}

let restUntil = 0;
async function fromOpenSky() {
  if (Date.now() < restUntil) throw new Error('OpenSky failed a moment ago');
  restUntil = Date.now() + OPENSKY_REST_MS;
  const { data } = await Promise.race([
    providerJson(askOpenSky, '/api/flights'),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('OpenSky is slow')), OPENSKY_WAIT_MS),
    ),
  ]);
  if (!data?.states?.length || Date.now() / 1000 - data.time > MAX_AGE_SECONDS)
    throw new Error('OpenSky has no current snapshot');
  restUntil = 0;
  return { source: 'OpenSky', time: data.time, states: data.states };
}

export default jsonFunction(cacheSeconds, async () => {
  const { source, time, states } = await fromOpenSky().catch((error) => {
    console.warn('[flights] using adsb.lol:', error.message);
    return fromAdsbLol();
  });
  const flights = new Map();
  for (const row of states) {
    const id = positionedOpenSkyAircraftId(row);
    const onGround = row[8];
    if (!id || onGround) continue;
    flights.set(id, [
      id,
      String(row[1] ?? '').trim(),
      row[2] ?? null,
      Math.round(row[3] ?? time),
      row[5],
      row[6],
      row[7] ?? row[13] ?? null,
      row[9] ?? null,
      row[10] ?? null,
    ]);
  }
  return { source, time, flights: [...flights.values()] };
});
