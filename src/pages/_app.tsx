import "@/lib/env-init";
import "@/styles/globals.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import type { AppProps } from "next/app";
import Head from "next/head";
import { SessionProvider } from "next-auth/react";
import { useEffect } from "react";
import { ToastContainer } from "@/components/common/Toast";
import AuthShell from "@/components/layouts/AuthShell";
import { useUIStore } from "@/store";

// Standard regular QueryClient instance (optimized, no useState overhead)
const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			staleTime: 1000 * 60 * 5,
			gcTime: 1000 * 60 * 10,
			retry: 1,
			refetchOnWindowFocus: false,
		},
	},
});

export default function App({
	Component,
	pageProps: { session, ...pageProps },
}: AppProps) {
	const initTheme = useUIStore((s) => s.initTheme);

	useEffect(() => {
		initTheme();
	}, [initTheme]);

	return (
		<SessionProvider session={session}>
			<Head>
				<meta
					name="viewport"
					content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, shrink-to-fit=no"
				/>
			</Head>
			<QueryClientProvider client={queryClient}>
				<AuthShell Component={Component} pageProps={pageProps} />
				<ToastContainer />
				<ReactQueryDevtools
					initialIsOpen={false}
					buttonPosition="bottom-left"
				/>
			</QueryClientProvider>
		</SessionProvider>
	);
}
