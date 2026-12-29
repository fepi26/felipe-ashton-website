import * as Cesium from 'cesium';
import { eciToEcf, gstime, propagate } from 'satellite.js';
import {
  parseOrbitalElements,
  satrecFromElements,
} from '../../src/sources/orbitalElements.js';

const MINUTE = 60_000;
/** Aircraft whose last report is older than this are left out. */
const FLIGHT_MAX_AGE_SECONDS = 20 * 60;
const CATEGORIES = {
  strike: 'Strike',
  casualties: 'Casualties',
  ground: 'Fighting',
  humanitarian: 'Humanitarian',
  political: 'Political',
};

const xyz = ({ x, y, z }) => [x, y, z];
const place = (lon, lat, height = 0) =>
  xyz(Cesium.Cartesian3.fromDegrees(lon, lat, height));

async function load(name) {
  const response = await fetch(`/api/${name}`);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  const body = await response.json();
  if (body.unavailable) throw new Error(`${name}: source unavailable`);
  return body;
}

function newsRecords({ reports }) {
  return reports.map((report) => ({
    position: place(report.lon, report.lat),
    tag: CATEGORIES[report.category] ?? 'Conflict',
    source: report.publisher,
    time: Date.parse(report.publishedAt),
    title: report.title,
    facts: [report.place].filter(Boolean),
    link: { label: 'Read story', url: report.url },
    note: 'Conflict events only, found by GDELT',
  }));
}

function flightRecords({ source, flights }) {
  const now = Date.now() / 1000;
  const records = [];
  for (const [
    id,
    callsign,
    country,
    time,
    lon,
    lat,
    altitude,
    speed,
    heading,
  ] of flights) {
    const age = now - time;
    if (age > FLIGHT_MAX_AGE_SECONDS) continue;
    const start = Cesium.Cartesian3.fromDegrees(lon, lat, altitude ?? 0);
    let velocity = [0, 0, 0];
    if (speed != null && heading != null) {
      const east = speed * Math.sin(Cesium.Math.toRadians(heading));
      const north = speed * Math.cos(Cesium.Math.toRadians(heading));
      const frame = Cesium.Transforms.eastNorthUpToFixedFrame(start);
      velocity = xyz(
        Cesium.Matrix4.multiplyByPointAsVector(
          frame,
          new Cesium.Cartesian3(east, north, 0),
          new Cesium.Cartesian3(),
        ),
      );
    }
    // Brought from the time of the aircraft's report to now.
    const position = xyz(start).map((v, i) => v + velocity[i] * age);
    records.push({
      position,
      velocity,
      tag: 'Flight',
      source,
      time: time * 1000,
      timeLabel: 'Position reported',
      title: callsign || id.toUpperCase(),
      facts: [
        country && `Registered in ${country}`,
        altitude != null &&
          `${Math.round(altitude * 3.28084).toLocaleString('en-US')} ft`,
        speed != null && `${Math.round(speed * 1.94384)} knots`,
        heading != null && `Heading ${Math.round(heading)}°`,
      ].filter(Boolean),
      link: {
        label: `View on ${source}`,
        url:
          source === 'OpenSky'
            ? `https://opensky-network.org/aircraft-profile?icao24=${id}`
            : `https://adsb.lol/?icao=${id}`,
      },
    });
  }
  return records;
}

/** Each satellite's place and speed now, from its orbit data. */
function satelliteRecords(orbits) {
  const at = (satrec, date) => {
    const state = propagate(satrec, date);
    return state?.position && eciToEcf(state.position, gstime(date));
  };
  const now = Date.now();
  const records = [];
  for (const { name, satrec } of orbits) {
    const here = at(satrec, new Date(now));
    const next = at(satrec, new Date(now + 1000));
    if (!here || !next || !Number.isFinite(here.x)) continue;
    const position = xyz(here).map((km) => km * 1000);
    const velocity = xyz(next).map((km, i) => km * 1000 - position[i]);
    const height =
      Cesium.Cartographic.fromCartesian(Cesium.Cartesian3.fromArray(position))
        ?.height ?? 0;
    records.push({
      position,
      velocity,
      tag: 'Satellite',
      source: 'CelesTrak',
      title: name,
      facts: [
        `${Math.round(height / 1000).toLocaleString('en-US')} km up`,
        `${(Math.hypot(...velocity) / 1000).toFixed(1)} km/s over the ground`,
        `Catalog number ${satrec.satnum}`,
      ],
      note: 'Position computed from orbit data',
      link: {
        label: 'View on CelesTrak',
        url: `https://celestrak.org/satcat/table-satcat.php?CATNR=${encodeURIComponent(satrec.satnum)}`,
      },
    });
  }
  return records;
}

function fireRecords({ fires }) {
  return fires.map(({ lat, lon, frp, acqDate, acqTime, satellite }) => {
    const clock = String(acqTime).padStart(4, '0');
    return {
      position: place(lon, lat),
      tag: 'Fire',
      source: 'NASA FIRMS',
      time: Date.parse(
        `${acqDate}T${clock.slice(0, 2)}:${clock.slice(2, 4)}:00Z`,
      ),
      timeLabel: 'Detected',
      title: `Heat detected at ${Math.abs(lat).toFixed(1)}°${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(1)}°${lon < 0 ? 'W' : 'E'}`,
      facts: [
        Number.isFinite(frp) && `${Math.round(frp)} MW of heat`,
        satellite && `Seen by satellite ${satellite}`,
      ].filter(Boolean),
      link: {
        label: 'View fire map',
        url: `https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@${lon.toFixed(2)},${lat.toFixed(2)},9z`,
      },
    };
  });
}

function cameraRecords({ cameras }) {
  return cameras.map(({ id, name, city, lat, lon, url }) => ({
    position: place(lon, lat),
    tag: 'Camera',
    source: 'U.S. Geological Survey',
    title: name,
    facts: [city],
    image: url,
    link: {
      label: 'View on USGS',
      url: `https://apps.usgs.gov/hivis/camera/${encodeURIComponent(id.replace(/^usgs-hivis-/, ''))}`,
    },
    note: 'Newest picture, taken within the last day',
  }));
}

/** Loads the image, or fails. */
async function radarImage({ image, bounds }) {
  const element = new Image();
  element.src = image;
  await element.decode();
  return { image: element, bounds };
}

/**
 * Keep the globe's live layers current. A source that fails shows nothing
 * until it answers again.
 * @param {{onNews: Function, onFlights: Function}} handlers
 */
export function startLiveLayers(globe, { onNews, onFlights }) {
  function keep(name, minutes, show, clear) {
    let loadedAt = 0;
    let busy = false;
    async function refresh() {
      if (busy || document.hidden || Date.now() - loadedAt < minutes * MINUTE)
        return;
      busy = true;
      try {
        await show(await load(name));
      } catch (error) {
        console.info(`Layer not shown: ${error.message}`);
        clear();
      }
      loadedAt = Date.now();
      busy = false;
    }
    refresh();
    setInterval(refresh, MINUTE / 2);
    document.addEventListener('visibilitychange', refresh);
  }
  const markers = (name, records) => [
    (body) => globe.setMarkers(name, records(body)),
    () => globe.setMarkers(name, []),
  ];

  keep(
    'news',
    15,
    (body) => {
      const records = newsRecords(body);
      globe.setMarkers('news', records);
      onNews(records[0] ?? null);
    },
    () => {
      globe.setMarkers('news', []);
      onNews(null);
    },
  );
  keep(
    'flights',
    2,
    (body) => {
      const records = flightRecords(body);
      globe.setMarkers('flights', records);
      onFlights({ count: records.length, source: body.source });
    },
    () => {
      globe.setMarkers('flights', []);
      onFlights(null);
    },
  );
  keep('fires', 30, ...markers('fires', fireRecords));
  keep('cameras', 60, ...markers('cameras', cameraRecords));
  keep(
    'radar',
    5,
    async (body) => globe.setRadar(await radarImage(body)),
    () => globe.setRadar(null),
  );

  let orbits = [];
  const moveSatellites = () => {
    if (!document.hidden)
      globe.setMarkers('satellites', satelliteRecords(orbits));
  };
  keep(
    'satellites',
    6 * 60,
    ({ elements }) => {
      orbits = parseOrbitalElements(JSON.stringify(elements))
        .map((entry) => ({
          name: entry.name,
          satrec: satrecFromElements(entry),
        }))
        .filter(({ satrec }) => !satrec.error);
      moveSatellites();
    },
    () => {
      orbits = [];
      moveSatellites();
    },
  );
  // Between these the globe carries each one on in a straight line, which
  // strays from its orbit by a few kilometres: less than a pixel.
  setInterval(moveSatellites, 20_000);
}
