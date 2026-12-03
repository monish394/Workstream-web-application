type ActivityType =
	| "task_created"
	| "task_assigned"
	| "status_changed"
	| "task_completed"
	| "project_created"
	| "comment_added";

export type Activity = {
	id: string;
	type: ActivityType;
	message: string;
	userId: string;
	targetUserId?: string;
	projectId?: string;
	taskId?: string;
	createdAt: string;
	isRead: boolean;
	actorName?: string;
};
