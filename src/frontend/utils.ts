/**
 * make XMLHttpRequest
 */
export type HttpVerb =
  | 'GET'
  | 'POST'
  | 'DELETE'
  | 'PUT'
  | 'PATCH'
  | 'CONNECT'
  | 'HEAD'
  | 'OPTIONS'
  | 'TRACE';

export function makeRequest(
  verb: HttpVerb = 'GET',
  url: string,
  body: unknown = {}
): Promise<XMLHttpRequest> {
  const xmlHttp = new XMLHttpRequest();
  return new Promise((resolve, reject) => {
    xmlHttp.onreadystatechange = () => {
      // Only run if the request is complete
      if (xmlHttp.readyState !== 4) {
        return;
      }
      // Process the response
      if (xmlHttp.status >= 200 && xmlHttp.status < 300) {
        // If successful
        resolve(xmlHttp);
      } else {
        const resp = xmlHttp.response as string | { body: { error: unknown } };
        const message = typeof resp === 'string' ? resp : resp.body.error;
        // If failed
        reject({
          status: xmlHttp.status,
          statusText: xmlHttp.statusText,
          body: message
        });
      }
    };
    xmlHttp.open(verb, url);
    xmlHttp.setRequestHeader('Content-Type', 'application/json;charset=UTF-8');
    xmlHttp.send(JSON.stringify(body));
  });
}

export function deferredRun(func: () => void, ms?: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(() => {
      func();
      resolve();
    }, ms ?? 0);
  });
}

/**
 * Try to get the main Linkurious window (parent or opener) and throw an error if it cannot be accessed.
 */
function getMainLke(): { window: Window; viaModal: boolean } {
  if (!('window' in globalThis)) {
    throw new Error('FrontendAPI methods can only be called in a browser environment.');
  }
  try {
    if (window.parent && 'LKE' in window.parent) {
      return { window: window.parent, viaModal: true };
    }
    if (window.opener && 'LKE' in window.opener) {
      return { window: window.opener as Window, viaModal: false };
    }
  } catch {
    // ignore potential cross-origin errors when trying to access parent or opener
  }
  throw new Error('Could not access the main Linkurious window.');
}

/**
 * Deeply clone the given value, ensuring that arrays and objects are created in the context of the main Linkurious window.
 */
export function P<T>(v: T): T {
  return Array.isArray(v) ? (getMainLke().window as unknown as { Array: typeof Array }).Array.from(v, P) as T
    : v && v.constructor?.name === 'Object'
      ? Object.entries(v).reduce((o, [k, x]) => ((o[k] = P(x)), o), (getMainLke().window as unknown as { Object: typeof Object }).Object())
      : v;
}
