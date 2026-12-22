/**
 * Persian labels for ActivityLog actions (admin activity feed & logs).
 * Raw enum values (CREATE/UPDATE/DELETE/…) must never reach the UI.
 */
const ACTION_LABELS: Record<string, string> = {
  CREATE: "ایجاد",
  UPDATE: "ویرایش",
  DELETE: "حذف",
  PUBLISH: "انتشار",
  DISCARD: "لغو تغییرات",
  RESTORE: "بازیابی",
  LOGIN: "ورود",
  LOGOUT: "خروج",
};

export function activityActionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}
