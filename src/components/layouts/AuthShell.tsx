import { useRouter } from "next/router";
import { useSession } from "next-auth/react";
import type { ComponentType } from "react";
import { useEffect } from "react";
import ScrollToTop from "@/components/common/ScrollToTop";
import AppLayout, { PageLoader } from "@/components/layouts/AppLayout";

interface AuthShellProps {
	Component: ComponentType<any>;
	pageProps: Record<string, any>;
}

export default function AuthShell({ Component, pageProps }: AuthShellProps) {
	const router = useRouter();
	const { data: session, status } = useSession();

	const isWorkspace =
		router.pathname.startsWith("/admin") ||
		router.pathname.startsWith("/member") ||
		router.pathname.startsWith("/projects") ||
		router.pathname === "/dashboard";

	useEffect(() => {
		if (status === "loading") return;

		if (isWorkspace) {
			if (!session) {
				router.replace(
					`/auth/login?callbackUrl=${encodeURIComponent(router.asPath)}`,
				);
				return;
			}

			const userRole = session.user?.role || "member";

			if (userRole !== "admin" && router.pathname.startsWith("/admin")) {
				router.replace("/member/dashboard");
				return;
			}

			if (userRole === "admin" && router.pathname.startsWith("/member")) {
				router.replace("/admin/dashboard");
				return;
			}
		}
	}, [session, status, isWorkspace, router]);

	if (isWorkspace) {
		if (status === "loading" || !session) {
			return (
				<div
					style={{
						minHeight: "100vh",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						background: "var(--bg-app)",
					}}
				>
					<PageLoader />
				</div>
			);
		}

		const userRole = session.user?.role || "member";

		// Guard during render to prevent content flash while redirect is executing
		const isUnauthorizedMember =
			userRole !== "admin" && router.pathname.startsWith("/admin");
		const isUnauthorizedAdmin =
			userRole === "admin" && router.pathname.startsWith("/member");

		if (isUnauthorizedMember || isUnauthorizedAdmin) {
			return (
				<div
					style={{
						minHeight: "100vh",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						background: "var(--bg-app)",
					}}
				>
					<PageLoader />
				</div>
			);
		}
		let title = pageProps.title;
		if (!title) {
			if (router.pathname.includes("dashboard"))
				title = userRole === "admin" ? "Admin Overview" : "Member Dashboard";
			else if (router.pathname.includes("projects"))
				title =
					userRole === "admin"
						? "Projects Administration"
						: "Assigned Projects";
			else if (router.pathname.includes("tasks"))
				title = userRole === "admin" ? "Task Management" : "My Tasks";
			else if (router.pathname.includes("members")) title = "Team Members";
			else if (router.pathname.includes("activities"))
				title = "Workspace Activities";
			else title = "Workstream Workspace";
		}

		return (
			<AppLayout userRole={userRole} title={title}>
				<Component {...pageProps} />
			</AppLayout>
		);
	}

	return (
		<>
			<Component {...pageProps} />
			<ScrollToTop />
		</>
	);
}
