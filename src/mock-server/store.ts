import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { v4 as uuidv4 } from "uuid";

import type { Activity } from "@/types/activity";
import type { Project } from "@/types/project";
import type { TaskStatusConfig } from "@/types/status";
import type { Task } from "@/types/task";
import type { User } from "@/types/user";

import initialActivities from "./data/activities.json";
import initialProjects from "./data/projects.json";
import initialStatuses from "./data/statuses.json";
import initialTasks from "./data/tasks.json";
import initialUsers from "./data/users.json";

// ---------------------------------------------------------------------------
// Helpers – read/write JSON files with in-memory + os.tmpdir fallback for Vercel
// ---------------------------------------------------------------------------

const defaultDataDir = path.join(process.cwd(), "src", "mock-server", "data");
const tmpDataDir = path.join(os.tmpdir(), "taskflow-data");

let activeDataDir = defaultDataDir;
try {
	fs.mkdirSync(defaultDataDir, { recursive: true });
	const testFile = path.join(defaultDataDir, ".write-test");
	fs.writeFileSync(testFile, "ok", "utf-8");
	fs.unlinkSync(testFile);
} catch (_e) {
	// If defaultDataDir is read-only (e.g. AWS Lambda / Vercel), use os.tmpdir()
	activeDataDir = tmpDataDir;
	try {
		fs.mkdirSync(tmpDataDir, { recursive: true });
	} catch (_e2) {
		// Fallback to memory only
	}
}

const memoryCache: Record<string, unknown> = {
	"users.json": initialUsers,
	"projects.json": initialProjects,
	"tasks.json": initialTasks,
	"activities.json": initialActivities,
	"statuses.json": initialStatuses,
};

// Seed activeDataDir files once on startup if not already present
for (const [filename, initialData] of Object.entries(memoryCache)) {
	try {
		const filePath = path.join(activeDataDir, filename);
		if (fs.existsSync(filePath)) {
			const raw = fs.readFileSync(filePath, "utf-8");
			memoryCache[filename] = JSON.parse(raw);
		} else {
			fs.writeFileSync(filePath, JSON.stringify(initialData, null, 2), "utf-8");
		}
	} catch (_e) {
		// Keep in memory
	}
}

function readJson<T>(filename: string): T {
	try {
		const filePath = path.join(activeDataDir, filename);
		if (fs.existsSync(filePath)) {
			const raw = fs.readFileSync(filePath, "utf-8");
			const parsed = JSON.parse(raw);
			memoryCache[filename] = parsed;
			return parsed as T;
		}
	} catch (_e) {
		// Fallback to memory cache
	}
	return (memoryCache[filename] ?? []) as T;
}

function writeJson<T>(filename: string, data: T): void {
	memoryCache[filename] = data;
	const serialized = JSON.stringify(data, null, 2);
	const targetDirs = [activeDataDir, defaultDataDir, tmpDataDir];
	for (const dir of targetDirs) {
		try {
			if (!fs.existsSync(dir)) {
				fs.mkdirSync(dir, { recursive: true });
			}
			const targetPath = path.join(dir, filename);
			fs.writeFileSync(targetPath, serialized, "utf-8");
		} catch (_e) {
			// Best-effort write to available storage directories
		}
	}
}

function getUsers(): User[] {
	return readJson<User[]>("users.json");
}

function getProjects(): Project[] {
	return readJson<Project[]>("projects.json");
}

function getTasks(): Task[] {
	return readJson<Task[]>("tasks.json");
}

function getActivities(): Activity[] {
	return readJson<Activity[]>("activities.json");
}

function getStatuses(): TaskStatusConfig[] {
	return readJson<TaskStatusConfig[]>("statuses.json");
}

// ---------------------------------------------------------------------------
// db – every method reads from and persists directly to JSON files
// ---------------------------------------------------------------------------

export const db = {
	// -------------------------------------------------------------------------
	// Users
	// -------------------------------------------------------------------------

	users: {
		findAll: (): User[] => getUsers(),

		findById: (id: string): User | undefined => {
			if (!id) return undefined;
			const clean = id.trim();
			const cleanLower = clean.toLowerCase();
			return getUsers().find((u) => {
				const uId = (u?.id || "").trim();
				const uEmail = (u?.email || "").trim().toLowerCase();
				return (
					uId === clean ||
					uId.toLowerCase() === cleanLower ||
					uEmail === cleanLower ||
					(cleanLower.endsWith("@workstream.io") &&
						uEmail === cleanLower.replace("@workstream.io", "@taskflow.io")) ||
					(cleanLower.endsWith("@taskflow.io") &&
						uEmail === cleanLower.replace("@taskflow.io", "@workstream.io"))
				);
			});
		},

		findByEmail: (email: string): User | undefined => {
			if (!email) return undefined;
			const clean = email.trim().toLowerCase();
			return getUsers().find((u) => {
				const uId = (u?.id || "").trim();
				const uEmail = (u?.email || "").trim().toLowerCase();
				return (
					uEmail === clean ||
					uId === email.trim() ||
					uId.toLowerCase() === clean ||
					(clean.endsWith("@workstream.io") &&
						uEmail === clean.replace("@workstream.io", "@taskflow.io")) ||
					(clean.endsWith("@taskflow.io") &&
						uEmail === clean.replace("@taskflow.io", "@workstream.io"))
				);
			});
		},

		findByInviteToken: (tokenOrEmail: string): User | undefined => {
			if (!tokenOrEmail) return undefined;
			const clean = tokenOrEmail.trim().toLowerCase();
			return getUsers().find((u) => {
				const uEmail = (u?.email || "").trim().toLowerCase();
				return (
					u.inviteToken === tokenOrEmail.trim() ||
					(uEmail === clean && u.status === "pending")
				);
			});
		},

		create: (data: Omit<User, "id" | "createdAt">): User => {
			const users = getUsers();
			const cleanEmail = (data.email || "").trim().toLowerCase();
			const user: User = {
				...data,
				name: (data.name || "").trim(),
				email: cleanEmail,
				password: data.password ? data.password.trim() : "pending_setup",
				status: data.status || (data.inviteToken ? "pending" : "active"),
				inviteToken: data.inviteToken,
				inviteExpiresAt: data.inviteExpiresAt,
				id: uuidv4(),
				createdAt: new Date().toISOString(),
			};
			users.push(user);
			writeJson("users.json", users);
			return user;
		},

		acceptInvite: (tokenOrEmail: string, newPassword: string): User | null => {
			const users = getUsers();
			const clean = tokenOrEmail.trim().toLowerCase();
			const idx = users.findIndex((u) => {
				const uEmail = (u?.email || "").trim().toLowerCase();
				return (
					u.inviteToken === tokenOrEmail.trim() ||
					(uEmail === clean && u.status === "pending")
				);
			});
			if (idx === -1) return null;

			const user = users[idx];
			// Check expiration
			if (user.inviteExpiresAt && new Date(user.inviteExpiresAt) < new Date()) {
				return null;
			}

			users[idx] = {
				...user,
				password: newPassword.trim(),
				status: "active",
				inviteToken: undefined,
				inviteExpiresAt: undefined,
			};
			writeJson("users.json", users);
			return users[idx];
		},

		update: (id: string, data: Partial<User>): User | null => {
			const users = getUsers();
			if (!id) return null;
			const clean = id.trim();
			const cleanLower = clean.toLowerCase();
			const idx = users.findIndex((u) => {
				const uId = (u?.id || "").trim();
				const uEmail = (u?.email || "").trim().toLowerCase();
				return (
					uId === clean ||
					uId.toLowerCase() === cleanLower ||
					uEmail === cleanLower ||
					(cleanLower.endsWith("@workstream.io") &&
						uEmail === cleanLower.replace("@workstream.io", "@taskflow.io")) ||
					(cleanLower.endsWith("@taskflow.io") &&
						uEmail === cleanLower.replace("@taskflow.io", "@workstream.io"))
				);
			});
			if (idx === -1) return null;
			users[idx] = { ...users[idx], ...data };
			writeJson("users.json", users);
			return users[idx];
		},

		delete: (id: string): boolean => {
			let users = getUsers();
			if (!id) return false;
			const clean = id.trim();
			const cleanLower = clean.toLowerCase();
			const before = users.length;
			users = users.filter((u) => {
				const uId = (u?.id || "").trim();
				const uEmail = (u?.email || "").trim().toLowerCase();
				return (
					uId !== clean &&
					uId.toLowerCase() !== cleanLower &&
					uEmail !== cleanLower
				);
			});
			const deleted = users.length < before;
			if (deleted) {
				writeJson("users.json", users);
				const projects = getProjects().map((project) => ({
					...project,
					memberIds: project.memberIds.filter((memberId) => memberId !== id),
					members: project.members?.filter((member) => member.id !== id),
				}));
				writeJson("projects.json", projects);
				const tasks = getTasks().map((task) => ({
					...task,
					assigneeId: task.assigneeId === id ? "" : task.assigneeId,
					comments: task.comments?.filter(
						(comment) =>
							typeof comment !== "object" ||
							!comment ||
							!("userId" in comment) ||
							comment.userId !== id,
					),
				}));
				writeJson("tasks.json", tasks);
				writeJson(
					"activities.json",
					getActivities().filter((activity) => activity.userId !== id),
				);
			}
			return deleted;
		},
	},

	// -------------------------------------------------------------------------
	// Projects
	// -------------------------------------------------------------------------

	projects: {
		findAll: (): Project[] =>
			[...getProjects()].sort(
				(a, b) =>
					new Date(b.createdAt || 0).getTime() -
					new Date(a.createdAt || 0).getTime(),
			),

		findById: (id: string): Project | undefined =>
			getProjects().find((p) => p.id === id),

		findByMember: (userId: string): Project[] =>
			getProjects()
				.filter((p) => p.memberIds.includes(userId))
				.sort(
					(a, b) =>
						new Date(b.createdAt || 0).getTime() -
						new Date(a.createdAt || 0).getTime(),
				),

		create: (
			data: Omit<Project, "id" | "createdAt" | "updatedAt">,
		): Project => {
			const projects = getProjects();
			const project: Project = {
				...data,
				id: uuidv4(),
				createdAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			};
			projects.unshift(project);
			writeJson("projects.json", projects);
			return project;
		},

		update: (id: string, data: Partial<Project>): Project | null => {
			const projects = getProjects();
			const idx = projects.findIndex((p) => p.id === id);
			if (idx === -1) return null;
			projects[idx] = {
				...projects[idx],
				...data,
				updatedAt: new Date().toISOString(),
			};
			writeJson("projects.json", projects);

			if (data.isDeleted !== undefined) {
				writeJson(
					"tasks.json",
					getTasks().map((task) =>
						task.projectId === id
							? {
									...task,
									isDeleted: data.isDeleted,
									updatedAt: new Date().toISOString(),
								}
							: task,
					),
				);
			}

			// If memberIds changed, reassign any tasks in this project whose assignees were removed
			if (Array.isArray(data.memberIds) && data.memberIds.length > 0) {
				const activeMemberIds = new Set(data.memberIds);
				const fallbackAssignee = data.memberIds[0];
				let tasks = getTasks();
				let tasksChanged = false;
				tasks = tasks.map((t) => {
					if (
						t.projectId === id &&
						t.assigneeId &&
						!activeMemberIds.has(t.assigneeId)
					) {
						tasksChanged = true;
						return {
							...t,
							assigneeId: fallbackAssignee,
							updatedAt: new Date().toISOString(),
						};
					}
					return t;
				});
				if (tasksChanged) {
					writeJson("tasks.json", tasks);
				}
			}

			return projects[idx];
		},

		delete: (id: string, permanent = false): boolean => {
			const projects = getProjects();
			const project = projects.find((item) => item.id === id);
			if (!project || (permanent ? !project.isDeleted : project.isDeleted)) {
				return false;
			}

			if (!permanent) {
				writeJson(
					"projects.json",
					projects.map((item) =>
						item.id === id
							? {
									...item,
									isDeleted: true,
									updatedAt: new Date().toISOString(),
								}
							: item,
					),
				);
				writeJson(
					"tasks.json",
					getTasks().map((task) =>
						task.projectId === id
							? {
									...task,
									isDeleted: true,
									updatedAt: new Date().toISOString(),
								}
							: task,
					),
				);
				return true;
			}

			writeJson(
				"projects.json",
				projects.filter((item) => item.id !== id),
			);
			const tasks = getTasks();
			const deletedTaskIds = new Set(
				tasks.filter((task) => task.projectId === id).map((task) => task.id),
			);
			writeJson(
				"tasks.json",
				tasks.filter((task) => task.projectId !== id),
			);
			writeJson(
				"activities.json",
				getActivities().filter(
					(activity) =>
						activity.projectId !== id &&
						(!activity.taskId || !deletedTaskIds.has(activity.taskId)),
				),
			);
			return true;
		},
	},

	// -------------------------------------------------------------------------
	// Tasks
	// -------------------------------------------------------------------------

	tasks: {
		findAll: (): Task[] => {
			const projectIds = new Set(getProjects().map((p) => p.id));
			return getTasks()
				.filter((t) => !t.projectId || projectIds.has(t.projectId))
				.sort(
					(a, b) =>
						new Date(b.createdAt || 0).getTime() -
						new Date(a.createdAt || 0).getTime(),
				);
		},

		findById: (id: string): Task | undefined =>
			getTasks().find((t) => t.id === id),

		findByProject: (projectId: string): Task[] =>
			getTasks()
				.filter((t) => t.projectId === projectId)
				.sort(
					(a, b) =>
						new Date(b.createdAt || 0).getTime() -
						new Date(a.createdAt || 0).getTime(),
				),

		findByAssignee: (assigneeId: string): Task[] =>
			getTasks()
				.filter((t) => t.assigneeId === assigneeId)
				.sort(
					(a, b) =>
						new Date(b.createdAt || 0).getTime() -
						new Date(a.createdAt || 0).getTime(),
				),

		create: (data: Omit<Task, "id" | "createdAt" | "updatedAt">): Task => {
			const tasks = getTasks();
			const task: Task = {
				...data,
				id: uuidv4(),
				createdAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			};
			tasks.unshift(task);
			writeJson("tasks.json", tasks);
			return task;
		},

		update: (id: string, data: Partial<Task>): Task | null => {
			const tasks = getTasks();
			const idx = tasks.findIndex((t) => t.id === id);
			if (idx === -1) return null;
			tasks[idx] = {
				...tasks[idx],
				...data,
				updatedAt: new Date().toISOString(),
			};
			writeJson("tasks.json", tasks);
			return tasks[idx];
		},

		delete: (id: string, hardDelete = false): boolean => {
			const tasks = getTasks();
			const idx = tasks.findIndex((t) => t.id === id);
			if (idx === -1) return false;

			if (hardDelete) {
				if (!tasks[idx].isDeleted) return false;
				const updated = tasks.filter((t) => t.id !== id);
				writeJson("tasks.json", updated);

				// Cascade delete all activities belonging to this task
				let activities = getActivities();
				activities = activities.filter((a) => a.taskId !== id);
				writeJson("activities.json", activities);

				return true;
			}

			if (tasks[idx].isDeleted) return false;
			tasks[idx] = {
				...tasks[idx],
				isDeleted: true,
				updatedAt: new Date().toISOString(),
			};
			writeJson("tasks.json", tasks);
			return true;
		},
		addComment: (
			taskId: string,
			commentData:
				| string
				| {
						id?: string;
						author?: string;
						role?: "admin" | "member";
						text?: string;
						content?: string;
						createdAt?: string;
				  },
		): Task | null => {
			const tasks = getTasks();
			const idx = tasks.findIndex((t) => t.id === taskId);
			if (idx === -1) return null;

			const commentText =
				typeof commentData === "string"
					? commentData.trim()
					: (commentData.text || commentData.content || "").trim();
			if (!commentText) return tasks[idx];

			const isObj = typeof commentData === "object";
			const role: "admin" | "member" =
				isObj && commentData.role
					? commentData.role
					: isObj && commentData.author?.toLowerCase().includes("admin")
						? "admin"
						: "member";

			const author =
				isObj && commentData.author
					? commentData.author
					: role === "admin"
						? "Admin"
						: "Member";

			const newComment = {
				id: isObj && commentData.id ? commentData.id : uuidv4(),
				author,
				role,
				text: commentText,
				createdAt:
					isObj && commentData.createdAt
						? commentData.createdAt
						: new Date().toISOString(),
			};

			const existingComments = tasks[idx].comments || [];
			tasks[idx] = {
				...tasks[idx],
				comments: [...existingComments, newComment],
				updatedAt: new Date().toISOString(),
			};
			writeJson("tasks.json", tasks);
			return tasks[idx];
		},

		deleteComment: (taskId: string, commentId: string): Task | null => {
			const tasks = getTasks();
			const idx = tasks.findIndex((t) => t.id === taskId);
			if (idx === -1) return null;

			const existingComments = tasks[idx].comments || [];
			tasks[idx] = {
				...tasks[idx],
				comments: existingComments.filter((c, i) => {
					if (typeof c === "string") return false;
					const cid = (c as { id?: string }).id || `c-${i}`;
					return cid !== commentId;
				}),
				updatedAt: new Date().toISOString(),
			};
			writeJson("tasks.json", tasks);
			return tasks[idx];
		},
	},

	// -------------------------------------------------------------------------
	// Activities
	// -------------------------------------------------------------------------

	activities: {
		findAll: (): Activity[] => {
			const projectIds = new Set(getProjects().map((p) => p.id));
			const taskIds = new Set(getTasks().map((t) => t.id));
			return getActivities()
				.filter(
					(a) =>
						(!a.projectId || projectIds.has(a.projectId)) &&
						(!a.taskId || taskIds.has(a.taskId)),
				)
				.sort(
					(a, b) =>
						new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
				);
		},

		findById: (id: string): Activity | undefined =>
			getActivities().find((a) => a.id === id),

		findByUser: (userId: string): Activity[] => {
			const projectIds = new Set(getProjects().map((p) => p.id));
			const taskIds = new Set(getTasks().map((t) => t.id));
			return getActivities()
				.filter(
					(a) =>
						(a.userId === userId || a.targetUserId === userId) &&
						(!a.projectId || projectIds.has(a.projectId)) &&
						(!a.taskId || taskIds.has(a.taskId)),
				)
				.sort(
					(a, b) =>
						new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
				);
		},

		findByProject: (projectId: string): Activity[] => {
			const taskIds = new Set(getTasks().map((t) => t.id));
			return getActivities()
				.filter(
					(a) =>
						a.projectId === projectId && (!a.taskId || taskIds.has(a.taskId)),
				)
				.sort(
					(a, b) =>
						new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
				);
		},

		findUnread: (userId?: string): Activity[] => {
			const projectIds = new Set(getProjects().map((p) => p.id));
			const taskIds = new Set(getTasks().map((t) => t.id));
			const all = getActivities().filter(
				(a) =>
					(!a.projectId || projectIds.has(a.projectId)) &&
					(!a.taskId || taskIds.has(a.taskId)),
			);
			if (!userId || userId === "admin" || userId === "all") {
				return all.filter((a) => !a.isRead);
			}
			return all.filter(
				(a) => (a.userId === userId || a.targetUserId === userId) && !a.isRead,
			);
		},

		create: (data: Omit<Activity, "id" | "createdAt">): Activity => {
			const activities = getActivities();
			const activity: Activity = {
				...data,
				id: uuidv4(),
				createdAt: new Date().toISOString(),
			};
			activities.unshift(activity);
			writeJson("activities.json", activities);
			return activity;
		},

		markRead: (id: string): Activity | null => {
			const activities = getActivities();
			const idx = activities.findIndex((a) => a.id === id);
			if (idx === -1) return null;
			activities[idx] = { ...activities[idx], isRead: true };
			writeJson("activities.json", activities);
			return activities[idx];
		},

		markAllRead: (userId?: string): void => {
			let activities = getActivities();
			activities = activities.map((a) => {
				if (!userId || userId === "admin" || userId === "all") {
					return { ...a, isRead: true };
				}
				if (a.userId === userId || a.targetUserId === userId) {
					return { ...a, isRead: true };
				}
				return a;
			});
			writeJson("activities.json", activities);
		},

		delete: (id: string): boolean => {
			let activities = getActivities();
			const before = activities.length;
			activities = activities.filter((a) => a.id !== id);
			const deleted = activities.length < before;
			if (deleted) writeJson("activities.json", activities);
			return deleted;
		},
	},

	// -------------------------------------------------------------------------
	// Statuses (Max 5)
	// -------------------------------------------------------------------------

	statuses: {
		findAll: (): TaskStatusConfig[] =>
			getStatuses().sort((a, b) => a.order - b.order),

		findById: (id: string): TaskStatusConfig | undefined =>
			getStatuses().find((s) => s.id === id),

		create: (data: { label: string; color?: string }): TaskStatusConfig => {
			const statuses = getStatuses();
			if (statuses.length >= 5) {
				throw new Error("Maximum limit of 5 task statuses reached.");
			}
			const baseId = data.label
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, "-")
				.replace(/^-|-$/g, "");
			let id = baseId || "custom";
			let counter = 1;
			while (statuses.some((s) => s.id === id)) {
				id = `${baseId}-${counter++}`;
			}
			const newStatus: TaskStatusConfig = {
				id,
				label: data.label.trim(),
				color: data.color || "#8b5cf6",
				isDefault: false,
				order: statuses.length + 1,
			};
			statuses.push(newStatus);
			writeJson("statuses.json", statuses);
			return newStatus;
		},

		delete: (
			id: string,
		): { success: boolean; error?: string; movedTasksCount?: number } => {
			const statuses = getStatuses();
			const target = statuses.find((s) => s.id === id);
			if (!target) return { success: false, error: "Status not found." };
			if (target.isDefault) {
				return { success: false, error: "Default statuses cannot be deleted." };
			}
			// Automatically move all tasks assigned to this custom status into backlog
			let tasks = getTasks();
			let movedCount = 0;
			tasks = tasks.map((t) => {
				if (t.status === id) {
					movedCount++;
					return {
						...t,
						status: "backlog" as const,
						updatedAt: new Date().toISOString(),
					};
				}
				return t;
			});
			writeJson("tasks.json", tasks);

			const filtered = statuses.filter((s) => s.id !== id);
			writeJson("statuses.json", filtered);
			return { success: true, movedTasksCount: movedCount };
		},
	},
};
