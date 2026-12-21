/**
 * Address of the Devup24 API process. Browsers reach it through the /api/* proxy route.
 * Its own module so code that needs only the address does not load (or meet a test's mock
 * of) the API client.
 */
export const API_ORIGIN = process.env.DEVUP24_API_URL ?? 'http://127.0.0.1:8000'
