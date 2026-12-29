import { celestrakProxy } from '../server/providers/space/celestrak.js';
import {
  jsonFunction,
  mountProvider,
  providerJson,
} from '../site/server/gev.js';

const ask = mountProvider(celestrakProxy());

/** Orbit data for the space stations and the brightest satellites. */
export default jsonFunction(6 * 3600, async () => {
  const groups = await Promise.all(
    ['stations', 'visual'].map((group) =>
      providerJson(ask, `/api/celestrak/${group}`),
    ),
  );
  const records = new Map();
  for (const { data } of groups)
    for (const record of data) records.set(record.NORAD_CAT_ID, record);
  return { elements: [...records.values()] };
});
