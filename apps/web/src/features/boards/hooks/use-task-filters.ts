import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";

import type { TaskFilters } from "@/features/boards/lib/filter-tasks";
import { PRIORITIES } from "@/features/tasks/lib/priority";

/** The board's filters, kept in the address so a filtered board can be shared and survives a reload. */
export function useTaskFilters() {
  const [params, setParams] = useQueryStates({
    q: parseAsString.withDefault(""),
    priority: parseAsStringLiteral(PRIORITIES),
    assignee: parseAsString,
  });
  const filters: TaskFilters = {
    q: params.q,
    priority: params.priority,
    assigneeId: params.assignee,
  };
  const changeFilters = (changes: Partial<TaskFilters>) =>
    void setParams({
      ...(changes.q !== undefined && { q: changes.q || null }),
      ...(changes.priority !== undefined && { priority: changes.priority }),
      ...(changes.assigneeId !== undefined && { assignee: changes.assigneeId }),
    });
  return { filters, changeFilters, params };
}
