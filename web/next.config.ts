import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  redirects: () => [
    { source: "/evm/tx/:hash", destination: "/tx/:hash", permanent: true },
    { source: "/evm/address/:address", destination: "/address/:address", permanent: true },
    { source: "/identities", destination: "/identity", permanent: true },
    { source: "/bounties", destination: "/treasury?tab=bounties", permanent: true },
  ],
};

export default nextConfig;
