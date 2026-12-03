import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect } from "react";

function getBackendInviteUrl(token: string): string {
	const runtimeConfig = (
		window as Window & { __RUNTIME_CONFIG__?: { apiUrl?: string } }
	).__RUNTIME_CONFIG__;
	const apiUrl =
		runtimeConfig?.apiUrl ||
		localStorage.getItem("workstream_api_url") ||
		process.env.NEXT_PUBLIC_API_URL ||
		"http://localhost:4000/task_management/api/v1";
	const normalizedApiUrl = apiUrl.replace(/\/$/, "");
	const apiMarker = "/task_management/api/v1";
	const markerIndex = normalizedApiUrl.indexOf(apiMarker);
	const backendOrigin =
		markerIndex >= 0
			? normalizedApiUrl.slice(0, markerIndex)
			: normalizedApiUrl.replace(/\/api\/v1$/, "");

	return `${backendOrigin}${apiMarker}/auth/invites/view?token=${encodeURIComponent(token)}`;
}

export default function AcceptInvite() {
	const router = useRouter();
	const { token: urlToken } = router.query;

	useEffect(() => {
		if (!router.isReady) return;

		const params = new URLSearchParams(window.location.search);
		const token =
			params.get("token") || (typeof urlToken === "string" ? urlToken : "");

		if (token) {
			window.location.replace(getBackendInviteUrl(token));
		}
	}, [router.isReady, urlToken]);

	return (
		<>
			<Head>
				<title>Set Up Your Account | WorkStream</title>
			</Head>
			<div
				style={{
					minHeight: "100vh",
					display: "grid",
					placeItems: "center",
					color: "var(--text-muted)",
					fontFamily: "Inter, sans-serif",
				}}
			>
				Loading secure invitation...
			</div>
		</>
	);
}
