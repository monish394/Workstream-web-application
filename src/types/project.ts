export type ProjectMemberSummary = {
	id: string;
	name: string;
	avatar?: string;
};

export type Project = {
	id: string;
	name: string;
	description: string;
	status: "active" | "completed" | "archived";
	createdBy: string;
	memberIds: string[];
	members?: ProjectMemberSummary[];
	startDate?: string;
	dueDate?: string;
	createdAt: string;
	updatedAt: string;
	isDeleted?: boolean;
};
