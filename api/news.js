import {
  eventReports,
  exportUrl,
  fetchExport,
  fetchLatestExport,
  fetchTitles,
  gkgUrl,
} from '../server/providers/news/gdeltEvents.js';
import { jsonFunction } from '../site/server/gev.js';

const QUARTER_HOUR = 15 * 60_000;
const EXPORTS = 8;
const MAX_REPORTS = 60;
const options = { fetchImpl: (...args) => fetch(...args) };

/** The last two hours of GDELT's conflict events, newest first. */
export default jsonFunction(900, async () => {
  const latest = await fetchLatestExport(options);
  if (!latest) throw new Error('GDELT lists no export');
  const urls = Array.from({ length: EXPORTS }, (_, i) =>
    exportUrl(latest - i * QUARTER_HOUR),
  );
  const events = (
    await Promise.all(urls.map((url) => fetchExport(url, options)))
  )
    .filter(Boolean)
    .flat();
  const wanted = new Set(events.map((event) => event.url));
  // Page titles, for the newest exports only: each file is about 6 MB.
  const titles = await Promise.all(
    urls
      .slice(0, 2)
      .map((url) =>
        fetchTitles(gkgUrl(url), wanted, options).catch(() => null),
      ),
  );
  const reports = eventReports(events, {
    titleOf: (url) => titles.find((t) => t?.has(url))?.get(url) ?? null,
  })
    .filter((report) => report.relevance !== 'minor')
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, MAX_REPORTS)
    .map(({ id, title, url, publisher, publishedAt, category, geo }) => ({
      id,
      title,
      url,
      publisher,
      publishedAt,
      category,
      place: geo.place,
      lat: geo.lat,
      lon: geo.lon,
    }));
  return { reports };
});
