import { toast } from "sonner"

import { errorMessage } from "@/lib/api"
import { useUpdateRoom } from "@/modules/auction-rooms/api"
import { RoomForm } from "@/modules/auction-rooms/room-form"
import type { Room } from "@/types/api"

export function SettingsTab({ room }: { room: Room }) {
  const update = useUpdateRoom(room.id)
  const status = room.auction_state.status
  const settingsLocked = status !== "draft" && status !== "waiting"
  const closed = status === "completed" || status === "cancelled"

  if (closed) {
    return (
      <p className="text-sm text-muted-foreground">
        This room is {status}; its rules can no longer change.
      </p>
    )
  }

  return (
    <RoomForm
      key={room.updated_at}
      defaultValues={{
        room_name: room.room_name,
        is_private: room.access.is_private,
        room_secret: "",
        require_approval: room.access.require_approval,
        player_order_mode: room.player_order_mode,
        settings: room.settings,
      }}
      hasExistingSecret={room.access.is_private}
      settingsLocked={settingsLocked}
      submitLabel="Save changes"
      pending={update.isPending}
      onSubmit={(values) =>
        update.mutate(
          {
            room_name: values.room_name,
            is_private: values.is_private,
            require_approval: values.require_approval,
            room_secret: values.room_secret || undefined,
            ...(settingsLocked ? {} : { settings: values.settings, player_order_mode: values.player_order_mode }),
          },
          {
            onSuccess: () => toast.success("Room updated"),
            onError: (error) => toast.error(errorMessage(error)),
          },
        )
      }
    />
  )
}
