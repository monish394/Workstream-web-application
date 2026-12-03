import { useRouter } from "next/router";
import { useSession } from "next-auth/react";
import { useEffect } from "react";
import { PageLoader } from "@/components/layouts/AppLayout";

export default function DashboardRedirect() {
	const router = useRouter();
	const { data: session, status } = useSession();

	useEffect(() => {
		if (status === "loading") return;

		if (!session) {
			router.replace("/auth/login");
			return;
		}

		const role = session.user?.role || "member";
		if (role === "admin") {
			router.replace("/admin/dashboard");
		} else {
			router.replace("/member/dashboard");
		}
	}, [session, status, router]);

	return (
		<div
			style={{
				minHeight: "300px",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
			}}
		>
			<PageLoader />
		</div>
	);
}
