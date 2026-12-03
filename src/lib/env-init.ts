// Ensure NEXTAUTH environment variables are never empty or malformed in Node/SSR
if (typeof process !== "undefined" && process.env) {
	if (!process.env.NEXTAUTH_SECRET?.trim()) {
		process.env.NEXTAUTH_SECRET =
			"taskflow-super-secret-nextauth-encryption-key-32chars-min!";
	}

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
}

export {};
