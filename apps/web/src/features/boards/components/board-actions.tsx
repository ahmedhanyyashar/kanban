import {
  Activity,
  FileText,
  LogOut,
  Pencil,
  Trash2,
  Users,
} from "lucide-react";

import { Button } from "@repo/ui/components/button";

import { UserAvatar } from "@/features/users/components/user-avatar";

type BoardActionsProps = {
  /** Other people looking at the board right now. */
  others: { id: string; name: string }[];
  onSummary: () => void;
  onMembers: () => void;
  onActivity: () => void;
  /** Set when the viewer may change the board's name and colour. */
  onEdit?: () => void;
  /** Set when the viewer owns the board. */
  onDelete?: () => void;
  /** Set when the viewer is on the board but does not own it. */
  onLeave?: () => void;
};

/** What can be done with the board as a whole, and who else is here. */
export function BoardActions({
  others,
  onSummary,
  onMembers,
  onActivity,
  onEdit,
  onDelete,
  onLeave,
}: BoardActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {others.length > 0 && (
        <ul
          aria-label="People viewing this board"
          className="mr-1 flex items-center -space-x-2"
        >
          {others.slice(0, 4).map((person) => (
            <li key={person.id}>
              <UserAvatar name={person.name} size="sm" />
            </li>
          ))}
        </ul>
      )}
      <Button variant="outline" onClick={onSummary}>
        <FileText /> Summary
      </Button>
      <Button variant="outline" onClick={onMembers}>
        <Users /> Members
      </Button>
      <Button variant="outline" onClick={onActivity}>
        <Activity /> Activity
      </Button>
      {onEdit && (
        <Button variant="outline" onClick={onEdit}>
          <Pencil /> Edit board
        </Button>
      )}
      {onLeave && (
        <Button variant="outline" onClick={onLeave}>
          <LogOut /> Leave board
        </Button>
      )}
      {onDelete && (
        <Button variant="outline" onClick={onDelete}>
          <Trash2 /> Delete board
        </Button>
      )}
    </div>
  );
}
