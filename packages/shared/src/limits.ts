/** How long the text the API accepts may be; the API validates with these and the forms use the same. */
export const LIMITS = {
  /** The largest card or column position the server accepts; positions start at 1000 and step by 1000. */
  maxPosition: 1_000_000_000,
  boardTitle: 120,
  boardDescription: 1000,
  columnTitle: 100,
  taskTitle: 255,
  taskDescription: 5000,
  aiGoal: 5000,
} as const;
