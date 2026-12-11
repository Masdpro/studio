import { API_URL } from './api';

/**
 * The address the in-app maps load as. OpenStreetMap's tile servers refuse requests that don't say which
 * site they come from (a WebView page built from a string otherwise has none, so the map stays grey);
 * loading the map "from" our own site gives every tile request a proper Referer, like the website's maps.
 */
export const MAP_ORIGIN = /^https?:\/\//.test(API_URL) ? API_URL.replace(/\/$/, '') + '/' : 'https://cbuyapp.com/';
