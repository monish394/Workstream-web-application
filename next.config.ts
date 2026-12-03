import type { NextConfig } from "next";

// Ensure NEXTAUTH_SECRET is always set
if (!process.env.NEXTAUTH_SECRET?.trim()) {
	process.env.NEXTAUTH_SECRET =
		"taskflow-super-secret-nextauth-encryption-key-32chars-min!";
}

// Ensure NEXTAUTH_URL is valid and non-empty
const rawUrl = process.env.NEXTAUTH_URL;
if (
	!rawUrl?.trim() ||
	rawUrl.trim() === "undefined" ||
	rawUrl.trim() === "null"
) {
	if (process.env.VERCEL_URL) {
		process.env.NEXTAUTH_URL = `https://${process.env.VERCEL_URL}`;
	} else {
		process.env.NEXTAUTH_URL = "http://localhost:3000";
	}
} else if (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://")) {
	process.env.NEXTAUTH_URL = `https://${rawUrl.trim()}`;
}

const nextConfig: NextConfig = {
	reactStrictMode: true,
	outputFileTracingIncludes: {
		"/**": ["./src/mock-server/data/**/*"],
	},
	async rewrites() {
		return [
			{
				source: "/api/:path*/health",
				destination: "/api/health",
			},
			{
				source: "/:path*/health",
				destination: "/health",
			},
		];
	},
};

export default nextConfig;
