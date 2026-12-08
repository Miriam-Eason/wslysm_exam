import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // 局域网开发按主机名显式授权，避免将开发资源向任意来源开放。
  allowedDevOrigins: process.env.DEV_ALLOWED_ORIGINS?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  // Docker 部署需要：产出独立运行包（详见技术路线文档 Dockerfile）
  output: "standalone",
  serverExternalPackages: ["@node-rs/bcrypt"],
  // 固定 workspace 根目录，避免被用户主目录下游离的 package-lock.json 误判
  turbopack: {
    root: path.resolve(__dirname),
  },
  outputFileTracingRoot: path.resolve(__dirname),
  experimental: {
    optimizePackageImports: [
      "motion/react",
      "motion/react-m",
      "@radix-ui/react-alert-dialog",
      "@radix-ui/react-checkbox",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-label",
      "@radix-ui/react-select",
      "@radix-ui/react-slot",
      "@radix-ui/react-switch",
      "@radix-ui/react-tabs",
      "@radix-ui/react-tooltip",
    ],
  },
  webpack(config, { isServer }) {
    if (
      !isServer &&
      config.optimization?.splitChunks &&
      typeof config.optimization.splitChunks === "object"
    ) {
      const splitChunks = config.optimization.splitChunks;
      const existingCacheGroups =
        typeof splitChunks.cacheGroups === "object" && splitChunks.cacheGroups !== null
          ? splitChunks.cacheGroups
          : {};

      // 收敛零碎小 JS chunk，同时用 chunks: "initial" 确保按需懒加载与 domMax 仍留在异步分片中
      splitChunks.minSize = 40000;
      splitChunks.maxInitialRequests = 12;
      splitChunks.cacheGroups = {
        ...existingCacheGroups,
        vendorMotionCore: {
          test: /[\\/]node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/,
          name: "vendor-motion",
          chunks: "initial",
          minChunks: 2,
          priority: 35,
          reuseExistingChunk: true,
        },
        vendorRadix: {
          test: /[\\/]node_modules[\\/]@radix-ui[\\/]/,
          name: "vendor-radix",
          chunks: "initial",
          minChunks: 4,
          priority: 30,
          reuseExistingChunk: true,
        },
        arcUi: {
          test: /[\\/]src[\\/]components[\\/]arc[\\/].*\.[jt]sx?$/,
          name: "arc-ui",
          chunks: "initial",
          minChunks: 5,
          priority: 20,
          reuseExistingChunk: true,
        },
      };
    }
    return config;
  },
};

export default nextConfig;
