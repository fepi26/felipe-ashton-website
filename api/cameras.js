import { loadUsgsHivisSources } from '../server/providers/cctv/usgsHivis.js';
import { jsonFunction } from '../site/server/gev.js';

const MAX_CAMERAS = 200;

/** U.S. Geological Survey river cameras: public domain, no key. */
export default jsonFunction(3600, async () => {
  const cameras = await loadUsgsHivisSources();
  if (!cameras.length) throw new Error('No camera list');
  return {
    cameras: cameras
      .slice(0, MAX_CAMERAS)
      .map(({ id, name, city, lat, lon, url }) => ({
        id,
        name,
        city,
        lat,
        lon,
        url,
      })),
  };
});
