import { useNavigate } from "react-router"
import { toast } from "sonner"

import { PageHeader } from "@/components/shared/page-header"
import { errorMessage } from "@/lib/api"
import { useCreateRoom } from "@/modules/auction-rooms/api"
import { RoomForm } from "@/modules/auction-rooms/room-form"
import { DEFAULT_SETTINGS } from "@/modules/auction-rooms/schema"

export function CreateRoomPage() {
  const navigate = useNavigate()
  const create = useCreateRoom()

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="New auction room"
        description="Configure the rules now; you'll add teams and players on the next screen."
      />
      <RoomForm
        defaultValues={{
          room_name: "",
          is_private: true,
          room_secret: "",
          require_approval: false,
          player_order_mode: "sequential",
          settings: DEFAULT_SETTINGS,
        }}
        submitLabel="Create room"
        pending={create.isPending}
        onSubmit={(values) =>
          create.mutate(
            {
              ...values,
              settings: values.settings,
              room_secret: values.is_private ? values.room_secret || null : null,
            },
            {
              onSuccess: (room) => {
                toast.success("Room created. Next, add teams and players.")
                navigate(`/rooms/${room.id}?tab=teams`)
              },
              onError: (error) => toast.error(errorMessage(error)),
            },
          )
        }
      />
    </div>
  )
}
