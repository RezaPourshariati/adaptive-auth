/** Management link. The token lives in the fragment, which the browser does not send on the request. */
export function managementHref(origin: string, token: string): string {
  const url = new URL('/book/manage', origin)
  url.hash = token
  return url.href
}

export const MANAGE_TOKEN_STORAGE_KEY = 'barbershop-manage-token'
