import type { MetadataRoute } from 'next';
import { CANONICAL_APP_URL } from '@/app/lib/constants';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin/', '/api/'],
      },
    ],
    // The second lists the past seasons' pages, which come from the database.
    sitemap: ['/sitemap.xml', '/seasons/sitemap.xml'].map(
      (path) => `${process.env.NEXT_PUBLIC_APP_URL || CANONICAL_APP_URL}${path}`
    ),
  };
}
