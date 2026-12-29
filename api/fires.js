import { firmsProxy } from '../server/providers/firms.js';
import {
  jsonFunction,
  mountProvider,
  providerJson,
} from '../site/server/gev.js';

const MAX_FIRES = 1200;
const ask = mountProvider(firmsProxy());

/** NASA's strongest fire detections of the last day. Needs FIRMS_MAP_KEY. */
export default jsonFunction(1800, async () => {
  const { data } = await providerJson(ask, '/api/firms');
  return {
    fires: data.fires
      .sort((a, b) => (b.frp || 0) - (a.frp || 0))
      .slice(0, MAX_FIRES)
      .map(({ lat, lon, frp, acqDate, acqTime, satellite }) => ({
        lat,
        lon,
        frp,
        acqDate,
        acqTime,
        satellite,
      })),
  };
});
