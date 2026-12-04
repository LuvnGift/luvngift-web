import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
    ],
  },
  // Proxy all /api/v1/* requests through the Next.js server so cookies are
  // set on the web domain (first-party). Without this, iOS Safari ITP blocks
  // cross-origin httpOnly cookies from the API domain, breaking login on mobile.
  // The billing address used to be a separate step after sign-up; it is now
  // asked for at checkout. Old links and bookmarks land on the home page.
  async redirects() {
    return [{ source: '/setup-location', destination: '/', permanent: true }];
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
