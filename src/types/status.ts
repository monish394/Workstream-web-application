export interface TaskStatusConfig {
	id: string;
	label: string;
	color: string;
	isDefault?: boolean;
	order: number;
	projectId?: string | null;
}
