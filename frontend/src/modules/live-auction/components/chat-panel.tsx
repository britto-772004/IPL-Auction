import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowDownIcon, CrownIcon, MessageCircleIcon, ReplyIcon, SendIcon, SmilePlusIcon, XIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { formatTime, initials } from "@/lib/format"
import { newRequestId } from "@/lib/ids"
import { cn } from "@/lib/utils"
import { useChatHistory } from "@/modules/live-auction/hooks/use-live-queries"
import { useLiveAuction } from "@/modules/live-auction/live-context"
import { NO_TEAMS, useLiveAuctionStore } from "@/modules/live-auction/store/auction-store"
import { CHAT_MAX_LENGTH, CHAT_REACTIONS, type ChatMessage } from "@/modules/live-auction/types"
import { useAuthStore } from "@/stores/auth-store"

const NEAR_BOTTOM_PX = 140

/** Stable pleasant colour per person, for people who aren't on a team. */
function colourFor(id: string): string {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 360
  return `oklch(0.62 0.17 ${hash})`
}

function Avatar({ message, color }: { message: ChatMessage; color: string }) {
  const admin = message.author_role === "admin"
  return (
    <span
      className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm ring-2 ring-white/40"
      style={{ background: admin ? "linear-gradient(135deg, var(--gold), #f97316)" : color }}
      aria-hidden
    >
      {admin ? <CrownIcon className="size-4" /> : initials(message.author_name)}
    </span>
  )
}

interface MessageItemProps {
  message: ChatMessage
  mine: boolean
  selfId: string | undefined
  teamLabel: string | null
  teamColor: string | null
  flash: boolean
  pickerOpen: boolean
  onReply: () => void
  onTogglePicker: () => void
  onReact: (emoji: string) => void
  onJumpTo: (id: string) => void
}

function MessageItem({ message, mine, selfId, teamLabel, teamColor, flash, pickerOpen, onReply, onTogglePicker, onReact, onJumpTo }: MessageItemProps) {
  const reactions = Object.entries(message.reactions).filter(([, people]) => people.length > 0)
  const roleLabel =
    message.author_role === "admin" ? "Admin" : message.author_role === "auctioneer" ? "Auctioneer" : teamLabel
  const color = teamColor ?? colourFor(message.author_id)

  return (
    <li id={`chat-msg-${message.id}`} className={cn("group flex gap-2.5 rounded-xl p-1 transition-colors duration-700", mine && "flex-row-reverse", flash && "bg-primary/15")}>
      <Avatar message={message} color={color} />
      <div className={cn("flex min-w-0 max-w-[85%] flex-col gap-1", mine && "items-end")}>
        <div className={cn("flex flex-wrap items-center gap-x-1.5 text-xs", mine && "flex-row-reverse")}>
          <span className="font-semibold">{mine ? "You" : message.author_name}</span>
          {roleLabel && (
            <span
              className={cn(
                "rounded-full px-1.5 py-px text-[10px] font-semibold",
                message.author_role === "admin" ? "bg-gold/25 text-gold-foreground dark:text-gold" : "bg-primary/12 text-primary",
              )}
              style={teamColor && message.author_role === "team_manager" ? { backgroundColor: `${teamColor}26`, color: teamColor } : undefined}
            >
              {roleLabel}
            </span>
          )}
          <time className="text-[10px] text-muted-foreground tabular-nums">{formatTime(message.created_at).slice(0, 5)}</time>
        </div>

        <div
          className={cn(
            "rounded-2xl px-3 py-2 text-sm leading-snug break-words whitespace-pre-wrap shadow-xs",
            mine
              ? "rounded-tr-md bg-gradient-to-br from-primary to-[color-mix(in_oklch,var(--primary),var(--pink)_45%)] text-primary-foreground"
              : "rounded-tl-md border border-primary/10 bg-card",
          )}
        >
          {message.reply_to && (
            <button
              type="button"
              onClick={() => onJumpTo(message.reply_to!.id)}
              className={cn(
                "mb-1.5 block w-full rounded-lg border-l-4 px-2 py-1 text-left text-xs",
                mine ? "border-white/70 bg-white/15" : "border-primary/60 bg-primary/8",
              )}
            >
              <span className="block font-semibold">{message.reply_to.author_name}</span>
              <span className="line-clamp-2 opacity-85">{message.reply_to.text}</span>
            </button>
          )}
          {message.text}
        </div>

        {reactions.length > 0 && (
          <div className={cn("flex flex-wrap gap-1", mine && "justify-end")}>
            {reactions.map(([emoji, people]) => {
              const reacted = selfId !== undefined && people.includes(selfId)
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onReact(emoji)}
                  aria-pressed={reacted}
                  className={cn(
                    "flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors hover:border-primary/50",
                    reacted ? "border-primary/60 bg-primary/15 font-semibold" : "border-border bg-card/70",
                  )}
                >
                  <span>{emoji}</span>
                  <span className="tabular-nums">{people.length}</span>
                </button>
              )
            })}
          </div>
        )}

        <div className={cn("flex items-center gap-1 text-[11px] text-muted-foreground", mine && "flex-row-reverse")}>
          <button type="button" onClick={onReply} className="flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-primary/10 hover:text-primary">
            <ReplyIcon className="size-3" /> Reply
          </button>
          <button
            type="button"
            onClick={onTogglePicker}
            aria-expanded={pickerOpen}
            className={cn("flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-primary/10 hover:text-primary", pickerOpen && "bg-primary/10 text-primary")}
          >
            <SmilePlusIcon className="size-3" /> React
          </button>
        </div>

        {pickerOpen && (
          <div className="flex flex-wrap gap-0.5 rounded-full border border-primary/20 bg-card p-1 shadow-md">
            {CHAT_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onReact(emoji)}
                aria-label={`React with ${emoji}`}
                className="flex size-8 items-center justify-center rounded-full text-lg transition-transform hover:scale-125 hover:bg-primary/10"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  )
}

export function ChatPanel({ className }: { className?: string }) {
  const { roomId, send } = useLiveAuction()
  const messages = useLiveAuctionStore((store) => store.chat)
  const me = useLiveAuctionStore((store) => store.me)
  const teams = useLiveAuctionStore((store) => store.state?.teams ?? NO_TEAMS)
  const connection = useLiveAuctionStore((store) => store.connection)
  const mergeChat = useLiveAuctionStore((store) => store.mergeChat)
  const markRead = useLiveAuctionStore((store) => store.markChatRead)
  const setViewer = useLiveAuctionStore((store) => store.setChatViewer)
  const adminId = useAuthStore((store) => store.user?.id)
  const selfId = me?.id ?? adminId

  const history = useChatHistory(roomId)
  const [draft, setDraft] = useState("")
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [pickerFor, setPickerFor] = useState<string | null>(null)
  const [flashId, setFlashId] = useState<string | null>(null)
  const [unseen, setUnseen] = useState(0)

  const scroller = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const lastCount = useRef(0)
  const input = useRef<HTMLTextAreaElement>(null)

  // Registers this panel as "on screen" so new messages aren't counted as unread.
  useEffect(() => {
    setViewer(1)
    markRead()
    return () => setViewer(-1)
  }, [setViewer, markRead])

  useEffect(() => {
    if (history.data) mergeChat(history.data)
  }, [history.data, mergeChat])

  const scrollToBottom = (smooth: boolean) => {
    const element = scroller.current
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: smooth ? "smooth" : "auto" })
    stickToBottom.current = true
    setUnseen(0)
  }

  useEffect(() => {
    markRead()
    const added = messages.length - lastCount.current
    const first = lastCount.current === 0
    lastCount.current = messages.length
    if (added <= 0) return
    const last = messages[messages.length - 1]
    if (first || stickToBottom.current || last.author_id === selfId) {
      // after the new row is laid out
      requestAnimationFrame(() => scrollToBottom(!first))
    } else {
      setUnseen((count) => count + added)
    }
  }, [messages, selfId, markRead])

  const onScroll = () => {
    const element = scroller.current
    if (!element) return
    const near = element.scrollHeight - element.scrollTop - element.clientHeight < NEAR_BOTTOM_PX
    stickToBottom.current = near
    if (near) setUnseen(0)
  }

  const teamById = useMemo(() => new Map(teams.map((team) => [team.team_id, team])), [teams])

  const submit = () => {
    const text = draft.trim()
    if (!text) return
    if (text.length > CHAT_MAX_LENGTH) {
      toast.error(`Messages can be up to ${CHAT_MAX_LENGTH} characters`)
      return
    }
    const sent = send({ type: "chat_send", text, reply_to_id: replyTo?.id ?? null, request_id: newRequestId() })
    if (!sent) {
      toast.error("Not connected. Your message was not sent.")
      return
    }
    setDraft("")
    setReplyTo(null)
    stickToBottom.current = true
  }

  const react = (message: ChatMessage, emoji: string) => {
    if (!send({ type: "chat_react", message_id: message.id, emoji, request_id: newRequestId() })) toast.error("Not connected")
    setPickerFor(null)
  }

  const jumpTo = (id: string) => {
    const target = document.getElementById(`chat-msg-${id}`)
    if (!target) {
      toast.info("That message is further back in the history")
      return
    }
    target.scrollIntoView({ block: "center", behavior: "smooth" })
    setFlashId(id)
    setTimeout(() => setFlashId((current) => (current === id ? null : current)), 1400)
  }

  const startReply = (message: ChatMessage) => {
    setReplyTo(message)
    setPickerFor(null)
    input.current?.focus()
  }

  const offline = connection !== "open"
  const remaining = CHAT_MAX_LENGTH - draft.length

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="relative min-h-0 flex-1">
        <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto px-3 py-3 sm:px-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
              <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                <MessageCircleIcon className="size-7" />
              </span>
              <p className="font-heading font-semibold text-foreground">No messages yet</p>
              <p className="max-w-52 text-sm">Say hello 👋 Everyone in this room can see and react to chat.</p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {messages.map((message) => {
                const team = message.team_id ? teamById.get(message.team_id) : undefined
                return (
                  <MessageItem
                    key={message.id}
                    message={message}
                    mine={selfId !== undefined && message.author_id === selfId}
                    selfId={selfId}
                    teamLabel={team?.short_name ?? null}
                    teamColor={team?.primary_color ?? null}
                    flash={flashId === message.id}
                    pickerOpen={pickerFor === message.id}
                    onReply={() => startReply(message)}
                    onTogglePicker={() => setPickerFor((current) => (current === message.id ? null : message.id))}
                    onReact={(emoji) => react(message, emoji)}
                    onJumpTo={jumpTo}
                  />
                )
              })}
            </ul>
          )}
        </div>
        {unseen > 0 && (
          <Button size="sm" className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full shadow-lg" onClick={() => scrollToBottom(true)}>
            <ArrowDownIcon /> {unseen} new message{unseen > 1 ? "s" : ""}
          </Button>
        )}
      </div>

      <div className="border-t border-primary/10 bg-card/70 p-2.5 sm:p-3">
        {replyTo && (
          <div className="mb-2 flex items-start gap-2 rounded-lg border-l-4 border-primary/60 bg-primary/8 px-2.5 py-1.5 text-xs">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Replying to {replyTo.author_name}</p>
              <p className="truncate text-muted-foreground">{replyTo.text}</p>
            </div>
            <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply" className="rounded p-0.5 hover:bg-primary/15">
              <XIcon className="size-3.5" />
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <Textarea
            ref={input}
            value={draft}
            rows={1}
            maxLength={CHAT_MAX_LENGTH + 50}
            placeholder={offline ? "Reconnecting…" : "Message everyone…"}
            aria-label="Chat message"
            className="max-h-28 min-h-10 resize-none rounded-2xl py-2"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                submit()
              }
            }}
          />
          <Button size="icon-lg" className="rounded-full" aria-label="Send message" disabled={offline || draft.trim().length === 0 || remaining < 0} onClick={submit}>
            <SendIcon />
          </Button>
        </div>
        {remaining < 100 && (
          <p className={cn("mt-1 text-right text-[11px] tabular-nums", remaining < 0 ? "text-destructive" : "text-muted-foreground")}>{remaining}</p>
        )}
      </div>
    </div>
  )
}
