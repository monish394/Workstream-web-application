export type ToastType = "success" | "error" | "info" | "warning";

export interface ToastItem {
	id: string;
	type: ToastType;
	message: string;
	title?: string;
	duration?: number;
}

type ToastListener = (toasts: ToastItem[]) => void;

let toasts: ToastItem[] = [];
const listeners: Set<ToastListener> = new Set();

function notify() {
	for (const listener of listeners) {
		listener([...toasts]);
	}
}

export const toast = {
	show(item: Omit<ToastItem, "id">) {
		const isDuplicate = toasts.some(
			(t) => t.message === item.message && t.type === item.type,
		);
		if (isDuplicate) {
			return "";
		}
		const id = Math.random().toString(36).substring(2, 9);
		const newToast: ToastItem = {
			...item,
			id,
			duration: item.duration ?? 3000,
		};
		toasts = [...toasts, newToast];
		notify();
		return id;
	},

	success(message: string, title = "Operation Successful") {
		return this.show({ type: "success", message, title });
	},

	error(message: string, title = "Action Failed") {
		return this.show({ type: "error", message, title });
	},

	info(message: string, title = "Notice") {
		return this.show({ type: "info", message, title });
	},

	warning(message: string, title = "Warning") {
		return this.show({ type: "warning", message, title });
	},

	dismiss(id: string) {
		toasts = toasts.filter((t) => t.id !== id);
		notify();
	},

	subscribe(listener: ToastListener) {
		listeners.add(listener);
		listener([...toasts]);
		return () => {
			listeners.delete(listener);
		};
	},
};
