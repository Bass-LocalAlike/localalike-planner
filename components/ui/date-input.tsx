"use client"

import * as React from "react"
import { CalendarDays } from "lucide-react"

import { cn } from "@/lib/utils"
import { maskDate, parseShown, showDate } from "@/lib/date-text"
import "./date-input.css"

type Props = React.ComponentProps<"input">

/**
 * A date box that reads DD/MM/YYYY on every device. The browser's own date box follows the device language
 * ("วว/มม/ปปปป", "mm/dd/yyyy"), so the text is ours and the browser's box stays underneath: it still holds the
 * yyyy-mm-dd value, opens the calendar, and sends the same events, so callers use it like <input type="date">.
 * Any other type renders a plain input, for fields whose type is decided at run time.
 */
export function DateInput(props: Props) {
  if (props.type !== "date" && props.type !== "datetime-local") return <input {...props} />
  return <DateField {...props} />
}

function DateField({
  type, value, defaultValue, name, form, min, max, step, required, disabled, readOnly, className, style,
  onChange, onInput, onBlur, ...rest
}: Props) {
  const time = type === "datetime-local"
  const native = React.useRef<HTMLInputElement>(null), text = React.useRef<HTMLInputElement>(null)
  const [draft, setDraft] = React.useState<string | null>(null)
  const [own, setOwn] = React.useState(String(defaultValue ?? ""))
  const current = value === undefined ? own : String(value ?? "")
  const invalid = draft !== null && draft !== "" && parseShown(draft, time) === null

  React.useEffect(() => {
    const owner = native.current?.form
    if (!owner) return
    const reset = () => { setOwn(String(defaultValue ?? "")); setDraft(null) }
    owner.addEventListener("reset", reset)
    return () => owner.removeEventListener("reset", reset)
  }, [defaultValue])

  // Going through the browser's box keeps every caller's onChange, onInput and form reading as it was.
  function commit(next: string) {
    const box = native.current
    if (!box || box.value === next) return
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, next)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  }
  function type_(raw: string, deleting: boolean) {
    const shown = maskDate(raw, time, deleting)
    setDraft(shown)
    if (!shown) return commit("")
    const parsed = parseShown(shown, time)
    if (parsed) commit(parsed)
  }
  function openCalendar() {
    try { native.current?.showPicker() } catch { text.current?.focus() }
  }

  return (
    <span className="date-field" data-disabled={disabled || undefined}>
      <input
        {...rest}
        ref={text}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={time ? "DD/MM/YYYY HH:MM" : "DD/MM/YYYY"}
        size={time ? 17 : 13}
        className={cn("date-input", className)}
        style={style}
        disabled={disabled}
        readOnly={readOnly}
        aria-required={required || undefined}
        aria-invalid={invalid || rest["aria-invalid"] || undefined}
        value={draft ?? showDate(current, time)}
        onChange={(e) => type_(e.target.value, /^delete/.test((e.nativeEvent as InputEvent).inputType || ""))}
        onBlur={() => {
          setDraft(null)
          native.current?.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
        }}
      />
      <input
        ref={native}
        type={type}
        className="date-native"
        data-plain=""
        tabIndex={-1}
        aria-hidden="true"
        {...{ name, form, min, max, step, required, disabled, readOnly }}
        {...(value === undefined ? { defaultValue } : { value })}
        onInput={onInput}
        onChange={(e) => {
          setOwn(e.target.value)
          // A day chosen in the calendar replaces whatever was half typed, and the box is ready to leave.
          if (document.activeElement !== text.current) { setDraft(null); text.current?.focus({ preventScroll: true }) }
          onChange?.(e)
        }}
        onBlur={onBlur}
      />
      <button type="button" className="date-open" data-plain="" tabIndex={-1} aria-label="Open calendar" disabled={disabled || readOnly} onClick={(e) => { e.preventDefault(); setDraft(null); openCalendar() }}>
        <CalendarDays aria-hidden="true" />
      </button>
    </span>
  )
}
