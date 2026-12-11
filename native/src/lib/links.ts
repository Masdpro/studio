/** Turns a website link from a notification into the matching app screen. */
export function appRouteFor(link?: string): string | null {
  if (!link) return null;
  const path = link.replace(/^https?:\/\/[^/]+/, '');
  const m = (re: RegExp) => path.match(re);
  let x;
  if ((x = m(/^\/orders\/?\?.*order=([\w-]+)/)) || (x = m(/^\/orders\/([\w-]+)/))) return `/order/${x[1]}`;
  if (path.startsWith('/orders')) return '/activity';
  if (path.startsWith('/bookings')) return '/activity';
  if ((x = m(/^\/messages\/?\?.*c=([\w-]+)/))) return `/messages/${x[1]}`;
  if (path.startsWith('/messages')) return '/chat';
  if (path.startsWith('/wallet')) return '/wallet';
  if ((x = m(/^\/errands\/([\w-]+)/))) return `/errands/${x[1]}`;
  if (path.startsWith('/errands')) return '/activity'; // errands live inside Orders
  if (path.startsWith('/account/verification')) return '/verification';
  if ((x = m(/^\/vendor\/dashboard\/products\/?\?.*filter=(\w+)/))) return `/vendor/products?filter=${x[1]}`;
  if (path.startsWith('/vendor/dashboard/products')) return '/vendor/products';
  if (path.startsWith('/vendor/orders')) return '/vendor/orders';
  if (/^\/vendor\/dashboard\/?\?.*tab=reviews/.test(path)) return '/vendor/reviews';
  if (path.startsWith('/vendor/dashboard')) return '/vendor';
  if (path.startsWith('/branch/orders')) return '/vendor/orders?as=branch';
  if (path.startsWith('/branch/products')) return '/vendor/products';
  if (path.startsWith('/branch')) return '/vendor/sales?as=branch';
  if (path.startsWith('/provider')) return '/pro';
  if (path.startsWith('/delivery-agent')) return '/agent';
  if ((x = m(/^\/admin\/support\/?\?.*t=([\w-]+)/))) return `/admin/support/${x[1]}`;
  if (path.startsWith('/admin/support')) return '/admin/support';
  if (path.startsWith('/admin')) return '/admin';
  if ((x = m(/^\/support\/?\?.*t=([\w-]+)/))) return `/chat/help?t=${x[1]}`;
  if (path.startsWith('/support')) return '/chat/help';
  if ((x = m(/^\/services\/p\/([\w-]+)/))) return `/provider/${x[1]}`;
  return null;
}

