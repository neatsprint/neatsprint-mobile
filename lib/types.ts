/** Mirrors the API payloads in `neatsprint-iam` and `neatsprint-task` (P2-T08 read models). */

export type ItemStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'BLOCKED' | 'DONE';
export type ItemPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type ItemType = 'STORY' | 'TASK' | 'BUG' | 'EPIC' | 'SUBTASK';

export interface SessionUser {
	id: string;
	email: string;
	full_name: string;
	tenant_id: string;
	roles: string[];
	permissions: string[];
}

export interface TokenPair {
	access_token: string;
	token_type: string;
	expires_in: number;
	refresh_token: string;
	user: SessionUser;
}

export interface MfaChallenge {
	mfa_required: true;
	mfa_token: string;
	expires_in: number;
}

export type LoginResult = TokenPair | MfaChallenge;

export function isMfaChallenge(value: LoginResult): value is MfaChallenge {
	return 'mfa_required' in value && value.mfa_required === true;
}

export interface Project {
	id: string;
	key: string;
	name: string;
	description: string | null;
	status: string;
	start_date: string | null;
	end_date: string | null;
}

export interface Sprint {
	id: string;
	project_id: string;
	name: string;
	goal: string | null;
	state: string;
	start_date: string | null;
	end_date: string | null;
	committed_points: number | null;
	items: Item[];
}

export interface Item {
	id: string;
	key: string;
	project_id: string;
	type: ItemType;
	title: string;
	description: string | null;
	status: ItemStatus;
	priority: ItemPriority;
	estimate_points: number | null;
	assignee_id: string | null;
	sprint_id: string | null;
	rank: number;
	due_date: string | null;
	reporter_id: string | null;
	version: number;
	completed_at: string | null;
}

export interface MyDay {
	projects: Project[];
	sprints: Sprint[];
	assigned_items: Item[];
	completed_today: number;
}
