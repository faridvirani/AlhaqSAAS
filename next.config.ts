import type {NextConfig} from 'next';
import {networkInterfaces} from 'node:os';

const localDevOrigins=Object.values(networkInterfaces())
 .flat()
 .filter(address=>address?.family==='IPv4'&&!address.internal)
 .map(address=>address!.address);

const nextConfig:NextConfig={
 output:'export',
 trailingSlash:true,
 distDir:process.env.NODE_ENV==='development'?'.next-dev':'.next',
 allowedDevOrigins:localDevOrigins,
 experimental:{agentUpgrade:'security'},
};
export default nextConfig;
