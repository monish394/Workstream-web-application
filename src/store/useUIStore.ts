import { create } from "zustand";

export type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "workstream-theme";

function applyThemeToDom(theme: ThemeMode) {
	if (typeof document !== "undefined") {
		document.documentElement.setAttribute("data-theme", theme);
	}
}

export interface UIState {
	// Theme state
	theme: ThemeMode;
	setTheme: (theme: ThemeMode) => void;
	toggleTheme: () => void;
	initTheme: () => void;

	// Navigation bar state (mobile menu / sidebar drawer)
	isNavOpen: boolean;
	openNav: () => void;
	closeNav: () => void;
	toggleNav: () => void;
	setNavOpen: (isOpen: boolean) => void;

	// Profile section state (header dropdown / user menu)
	isProfileOpen: boolean;
	openProfile: () => void;
	closeProfile: () => void;
	toggleProfile: () => void;
	setProfileOpen: (isOpen: boolean) => void;

	// Close both when clicking outside or pressing Escape
	closeAll: () => void;
}

export const useUIStore = create<UIState>((set, get) => ({
	// Theme
	theme: "light",
	setTheme: (theme: ThemeMode) => {
		try {
			if (typeof window !== "undefined") {
				window.localStorage.setItem(THEME_STORAGE_KEY, theme);
			}
		} catch {
			// Ignore storage errors
		}
		applyThemeToDom(theme);
		set({ theme });
	},
	toggleTheme: () => {
		const next: ThemeMode = get().theme === "dark" ? "light" : "dark";
		get().setTheme(next);
	},
	initTheme: () => {
		let initial: ThemeMode = "light";
		try {
			if (typeof window !== "undefined") {
				const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
				if (stored === "dark" || stored === "light") {
					initial = stored;
				}
			}
		} catch {
			// Ignore storage errors
		}
		applyThemeToDom(initial);
		set({ theme: initial });
	},

	// Navigation
	isNavOpen: false,
	openNav: () => set({ isNavOpen: true }),
	closeNav: () => set({ isNavOpen: false }),
	toggleNav: () => set((state) => ({ isNavOpen: !state.isNavOpen })),
	setNavOpen: (isOpen: boolean) => set({ isNavOpen: isOpen }),

	// Profile Section
	isProfileOpen: false,
	openProfile: () => set({ isProfileOpen: true }),
	closeProfile: () => set({ isProfileOpen: false }),
	toggleProfile: () =>
		set((state) => ({ isProfileOpen: !state.isProfileOpen })),
	setProfileOpen: (isOpen: boolean) => set({ isProfileOpen: isOpen }),

	// Reset / close both overlays
	closeAll: () => set({ isNavOpen: false, isProfileOpen: false }),
}));
