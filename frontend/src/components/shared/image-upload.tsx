import { useRef, useState } from "react"
import { ImageUpIcon, Loader2Icon, XIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { apiRequest, errorMessage } from "@/lib/api"

interface ImageUploadProps {
  value: string | null | undefined
  onChange: (url: string | null) => void
  label?: string
}

const MAX_BYTES = 2 * 1024 * 1024
const ACCEPTED = ["image/png", "image/jpeg", "image/webp"]

export function ImageUpload({ value, onChange, label = "Image" }: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  const upload = async (file: File) => {
    if (!ACCEPTED.includes(file.type)) {
      toast.error("Use a PNG, JPEG or WebP image")
      return
    }
    if (file.size > MAX_BYTES) {
      toast.error("Images must be 2 MB or smaller")
      return
    }
    const form = new FormData()
    form.append("file", file)
    setUploading(true)
    try {
      const result = await apiRequest<{ url: string }>("/uploads/images", { method: "POST", body: form })
      onChange(result.url)
      toast.success(`${label} uploaded`)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ""
    }
  }

  return (
    <div className="flex items-start gap-3">
      <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
        {value ? (
          <img src={value} alt="" className="size-full object-contain" />
        ) : (
          <ImageUpIcon className="size-5 text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => inputRef.current?.click()}>
            {uploading ? <Loader2Icon className="animate-spin" /> : <ImageUpIcon />}
            Upload
          </Button>
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
              <XIcon /> Remove
            </Button>
          )}
        </div>
        <Input
          placeholder="or paste an image URL"
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value || null)}
        />
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(",")}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void upload(file)
          }}
        />
      </div>
    </div>
  )
}
