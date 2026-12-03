import axios from "axios";

/**
 * Universal API Base URL:
 * - Dynamically checks window.__RUNTIME_CONFIG__ from Next.js server runtime
 * - Supports localStorage override if needed
 * - Falls back to process.env.NEXT_PUBLIC_API_URL or "/api"
 */
export function getApiBaseUrl(): string {
	if (typeof window !== "undefined") {
		const runtimeConfig = (window as any).__RUNTIME_CONFIG__;
		if (runtimeConfig?.apiUrl) {
			return runtimeConfig.apiUrl.replace(/\/$/, "");
		}

		const localOverride = localStorage.getItem("workstream_api_url");
		if (localOverride) {
			return localOverride.replace(/\/$/, "");
		}
	}

	const configured = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
	return configured || "http://localhost:4000/task_management/api/v1";
}

export const API_BASE_URL: string = getApiBaseUrl();

export const api = axios.create({
	baseURL: API_BASE_URL,
	headers: {
		"Content-Type": "application/json",
	},
	timeout: 15000,
});

// Request interceptor: dynamic baseURL and auto-attach Bearer token
api.interceptors.request.use((config) => {
	const currentBaseUrl = getApiBaseUrl();
	if (currentBaseUrl) {
		config.baseURL = currentBaseUrl;
	}

	if (typeof window !== "undefined") {
		const token = localStorage.getItem("workstream_access_token");
		if (token && !config.headers.Authorization) {
			config.headers.Authorization = `Bearer ${token}`;
		}
	}
	return config;
});

// Response interceptor to format errors cleanly, prioritizing FastAPI's { detail: "..." }
api.interceptors.response.use(
	(response) => response,
	(error) => {
		const detail = error.response?.data?.detail;
		let detailMsg: string | undefined;
		if (typeof detail === "string") {
			detailMsg = detail;
		} else if (Array.isArray(detail) && detail.length > 0) {
			detailMsg = detail.map((d: any) => d.msg || JSON.stringify(d)).join(", ");
		}

		const message =
			detailMsg ||
			error.response?.data?.message ||
			error.response?.data?.error ||
			error.message ||
			"An unexpected error occurred";
		return Promise.reject(new Error(message));
	},
);

export default api;
