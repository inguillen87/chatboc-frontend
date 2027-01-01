import * as React from "react"

import { cn } from "@/lib/utils"

const CON_FOCO = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Whether an element needs a keyboard stop of its own to be scrolled: its content is larger than it is and
 * nothing inside can take focus. Measured again when the element or its first child changes size.
 */
export function useDesborde<T extends HTMLElement>() {
  const ref = React.useRef<T>(null)
  const [desborda, setDesborda] = React.useState(false)

  React.useEffect(() => {
    const zona = ref.current
    if (!zona) return
    // With a link, a button or a field inside, the keyboard already gets in: no extra stop is needed.
    const medir = () =>
      setDesborda(
        (zona.scrollWidth > zona.clientWidth + 1 || zona.scrollHeight > zona.clientHeight + 1) &&
          !zona.querySelector(CON_FOCO)
      )
    medir()
    if (typeof ResizeObserver === "undefined") return
    const observador = new ResizeObserver(medir)
    observador.observe(zona)
    if (zona.firstElementChild) observador.observe(zona.firstElementChild)
    return () => observador.disconnect()
  }, [])

  return [ref, desborda] as const
}

/** What a scrolling block needs so the keyboard can reach it and scroll it with the arrow keys. */
export function propsDeZona(desborda: boolean, nombre: string) {
  return desborda ? ({ tabIndex: 0, role: "group", "aria-label": nombre } as const) : {}
}

type ZonaProps = React.HTMLAttributes<HTMLDivElement> & {
  /** Said by a screen reader when the block takes focus. */
  nombre?: string
}

/**
 * A block that scrolls (a wide table on a phone, a long line of code). With a mouse or a finger it scrolls
 * by itself; with the keyboard nothing could reach it unless it held a link or a button. While its content
 * does not fit, it takes one stop in the Tab order and scrolls with the arrows. While it fits, it is a plain
 * block: no extra stop.
 */
export function ZonaDesplazable({ nombre = "Tabla: se desplaza hacia los costados", className, children, ...resto }: ZonaProps) {
  const [ref, desborda] = useDesborde<HTMLDivElement>()
  return (
    <div
      ref={ref}
      className={cn(desborda && "focus-visible:[outline-offset:-3px]", className)}
      {...propsDeZona(desborda, nombre)}
      {...resto}
    >
      {children}
    </div>
  )
}
