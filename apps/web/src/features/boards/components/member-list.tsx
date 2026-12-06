import { Crown, X } from "lucide-react";
import { useState } from "react";

import { ConfirmDeleteDialog } from "@repo/ui/blocks/confirm-delete-dialog";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";

import {
  toRole,
  type InvitableRole,
} from "@/features/boards/hooks/use-member-mutations";
import { UserAvatar } from "@/features/users/components/user-avatar";

export type MemberRole = "owner" | "admin" | "member";
export type BoardMember = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: MemberRole;
};

type MemberListProps = {
  members: BoardMember[];
  /** Whether the viewer may remove people. The owner can never be removed. */
  canManage: boolean;
  onRemove: (userId: string) => void;
  onChangeRole: (email: string, role: InvitableRole) => void;
  /** Set for the owner: hands the board to a member, who becomes its owner. */
  onTransfer?: (userId: string) => void;
};

export function MemberList({
  members,
  canManage,
  onRemove,
  onChangeRole,
  onTransfer,
}: MemberListProps) {
  const [removing, setRemoving] = useState<BoardMember | null>(null);
  const [transferring, setTransferring] = useState<BoardMember | null>(null);

  return (
    <>
      <ul className="flex flex-col gap-1">
        {members.map((member) => (
          <li
            key={member.id}
            className="flex items-center gap-3 rounded-lg px-2 py-2"
          >
            <UserAvatar name={member.name} src={member.image} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{member.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {member.email}
              </p>
            </div>
            {canManage && member.role !== "owner" ? (
              <select
                aria-label={`Role of ${member.name}`}
                value={member.role}
                onChange={(event) =>
                  onChangeRole(member.email, toRole(event.target.value))
                }
                className="h-8 rounded-md border border-input bg-background px-1.5 text-xs"
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
            ) : (
              <Badge variant="secondary" className="capitalize">
                {member.role}
              </Badge>
            )}
            {onTransfer && member.role !== "owner" && (
              <Button
                variant="ghost"
                size="icon-xs"
                title={`Make ${member.name} the owner`}
                aria-label={`Make ${member.name} the owner`}
                onClick={() => setTransferring(member)}
              >
                <Crown />
              </Button>
            )}
            {canManage && member.role !== "owner" && (
              <Button
                variant="ghost"
                size="icon-xs"
                title={`Remove ${member.name}`}
                aria-label={`Remove ${member.name}`}
                onClick={() => setRemoving(member)}
              >
                <X />
              </Button>
            )}
          </li>
        ))}
      </ul>

      <ConfirmDeleteDialog
        open={transferring !== null}
        onOpenChange={(open) => {
          if (!open) setTransferring(null);
        }}
        title="Transfer ownership?"
        description={`${transferring?.name ?? "They"} will become the owner of this board and you will become an admin.`}
        confirmLabel="Transfer"
        onConfirm={() => {
          if (transferring) onTransfer?.(transferring.id);
        }}
      />
      <ConfirmDeleteDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title="Remove member?"
        description={`${removing?.name ?? "They"} will lose access to this board.`}
        confirmLabel="Remove"
        onConfirm={() => {
          if (removing) onRemove(removing.id);
        }}
      />
    </>
  );
}
