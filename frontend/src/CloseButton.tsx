import { X } from 'lucide-react'

export function CloseButton({
  label = 'Close',
  onClick,
}: {
  label?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="glass"
      aria-label={label}
      onClick={onClick}
    >
      <X size={20} />
    </button>
  )
}
