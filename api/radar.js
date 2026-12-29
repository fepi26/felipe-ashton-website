import { weatherProxy } from '../server/providers/weather.js';
import {
  jsonFunction,
  mountProvider,
  providerJson,
} from '../site/server/gev.js';

const ask = mountProvider(weatherProxy());

/** NOAA's latest US rain radar frame, as one image. */
export default jsonFunction(300, async () => {
  const { data } = await providerJson(
    ask,
    '/api/weather/manifest?product=radar',
  );
  if (data.unavailable) throw new Error('No radar frame');
  const image = await ask(
    `/api/weather/image?product=radar&time=${encodeURIComponent(data.latest)}&size=2048x1024`,
  );
  if (image.status !== 200) throw new Error(`Radar image ${image.status}`);
  return {
    time: data.latest,
    bounds: data.bounds,
    image: `data:${image.headers['content-type']};base64,${image.body.toString('base64')}`,
  };
});
