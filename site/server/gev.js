/**
 * Runs God's Eye View's data providers inside Vercel Functions. A provider is
 * a Vite plugin that mounts request handlers on a development server; here
 * each one is mounted on a stand-in and asked for one route at a time.
 */

/** @returns {(path: string) => Promise<{status: number, headers: object, body: Buffer}>} */
export function mountProvider(plugin) {
  const mounts = [];
  plugin.configureServer({
    middlewares: { use: (route, handler) => mounts.push([route, handler]) },
  });
  return async (path) => {
    const mount = mounts.find(([route]) => path.startsWith(route));
    if (!mount) throw new Error(`No provider route for ${path}`);
    const [route, handler] = mount;
    return new Promise((resolve, reject) => {
      const headers = {};
      const response = {
        statusCode: 200,
        headersSent: false,
        writableEnded: false,
        destroyed: false,
        on: () => response,
        once: () => response,
        off: () => response,
        removeListener: () => response,
        setHeader(name, value) {
          headers[name.toLowerCase()] = value;
        },
        getHeader: (name) => headers[name.toLowerCase()],
        writeHead(status, extra = {}) {
          response.statusCode = status;
          response.headersSent = true;
          for (const [name, value] of Object.entries(extra))
            response.setHeader(name, value);
          return response;
        },
        end(body = '') {
          response.headersSent = response.writableEnded = true;
          resolve({
            status: response.statusCode,
            headers,
            body: Buffer.from(body),
          });
        },
      };
      const request = {
        method: 'GET',
        url: path.slice(route.length) || '/',
        headers: { host: 'localhost' },
        socket: { remoteAddress: '127.0.0.1' },
        on: () => request,
        once: () => request,
        off: () => request,
        removeListener: () => request,
      };
      Promise.resolve(
        handler(request, response, () =>
          reject(new Error(`${path} was not answered`)),
        ),
      ).catch(reject);
    });
  };
}

/** The JSON a provider route answers with; throws unless it succeeded. */
export async function providerJson(ask, path) {
  const { status, headers, body } = await ask(path);
  if (status !== 200) throw new Error(`${path} answered ${status}`);
  return { data: JSON.parse(body.toString('utf8')), headers };
}

/**
 * A Vercel Function answering GET with JSON, kept by Vercel's cache for
 * `seconds` so visitors share one request to the source. When the source fails
 * it answers `unavailable`, for a minute: the site shows nothing for the layer.
 */
export function jsonFunction(seconds, load) {
  return async (request, response) => {
    const send = (status, body, cache) => {
      response.statusCode = status;
      response.setHeader('Content-Type', 'application/json');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader(
        'Cache-Control',
        `public, max-age=0, s-maxage=${cache}`,
      );
      response.end(JSON.stringify(body));
    };
    if (request.method !== 'GET') return send(405, { error: 'GET only' }, 0);
    try {
      send(
        200,
        await load(),
        typeof seconds === 'function' ? seconds() : seconds,
      );
    } catch (error) {
      console.error(`[${request.url}]`, error?.message || error);
      send(200, { unavailable: true }, 60);
    }
  };
}
