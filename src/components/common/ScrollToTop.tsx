import { ArrowUp } from "lucide-react";
import { useRouter } from "next/router";
import { useCallback, useEffect, useState } from "react";

export default function ScrollToTop() {
	const router = useRouter();
	const [isVisible, setIsVisible] = useState(false);

	// Helper to scroll all potential scroll containers to top
	const scrollToTopAction = useCallback((smooth = true) => {
		const behavior: ScrollBehavior = smooth ? "smooth" : "instant";

		// Scroll window
		if (typeof window !== "undefined") {
			window.scrollTo({ top: 0, left: 0, behavior });
			document.documentElement.scrollTo({ top: 0, left: 0, behavior });
			document.body.scrollTo({ top: 0, left: 0, behavior });
		}

		// Scroll AppLayout's main scroll container if present
		const mainContainer = document.getElementById("main-scroll-container");
		if (mainContainer) {
			mainContainer.scrollTo({ top: 0, left: 0, behavior });
		}

		// Fallback for any other main container
		const allMains = document.querySelectorAll("main");
		allMains.forEach((el) => {
			el.scrollTo({ top: 0, left: 0, behavior });
		});
	}, []);

	// 1. Reset scroll whenever route changes so new page content starts at top
	useEffect(() => {
		if (router.asPath) {
			scrollToTopAction(false);
		}
	}, [router.asPath, scrollToTopAction]);

	// 2. Track scroll position to show/hide floating back-to-top button
	useEffect(() => {
		const checkScroll = () => {
			const mainContainer = document.getElementById("main-scroll-container");
			const mainScrollTop = mainContainer ? mainContainer.scrollTop : 0;
			const windowScrollTop =
				typeof window !== "undefined"
					? window.scrollY || document.documentElement.scrollTop
					: 0;

			if (mainScrollTop > 200 || windowScrollTop > 200) {
				setIsVisible(true);
			} else {
				setIsVisible(false);
			}
		};

		// Attach listeners to both window and custom scroll container
		window.addEventListener("scroll", checkScroll, { passive: true });

		const mainContainer = document.getElementById("main-scroll-container");
		if (mainContainer) {
			mainContainer.addEventListener("scroll", checkScroll, { passive: true });
		}

		return () => {
			window.removeEventListener("scroll", checkScroll);
			if (mainContainer) {
				mainContainer.removeEventListener("scroll", checkScroll);
			}
		};
	}, []);

	if (!isVisible) return null;

	return (
		<button
			type="button"
			onClick={() => scrollToTopAction(true)}
			aria-label="Scroll back to top"
			className="scroll-to-top-btn"
			style={{
				position: "fixed",
				bottom: "28px",
				right: "28px",
				zIndex: 9999,
				width: "44px",
				height: "44px",
				borderRadius: "50%",
				background: "linear-gradient(135deg, #7c3aed, #6366f1)",
				color: "#ffffff",
				border: "2px solid rgba(255, 255, 255, 0.8)",
				boxShadow: "0 8px 24px rgba(124, 58, 237, 0.35)",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				cursor: "pointer",
				transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
				outline: "none",
			}}
			onMouseEnter={(e) => {
				e.currentTarget.style.transform = "translateY(-4px) scale(1.08)";
				e.currentTarget.style.boxShadow =
					"0 12px 28px rgba(124, 58, 237, 0.45)";
			}}
			onMouseLeave={(e) => {
				e.currentTarget.style.transform = "translateY(0) scale(1)";
				e.currentTarget.style.boxShadow = "0 8px 24px rgba(124, 58, 237, 0.35)";
			}}
			title="Back to top"
		>
			<ArrowUp size={20} strokeWidth={2.5} />
		</button>
	);
}
