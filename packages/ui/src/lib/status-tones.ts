/** A status's meaning, which picks its colours. Status is never shown by colour alone: always with an icon and text. */
export type StatusTone = "success" | "danger" | "warning" | "info" | "neutral";

/** Text (and icon) colour on the tone's tint, for badges and other status marks such as timeline nodes. */
export const statusToneClasses: Record<StatusTone, string> = {
  success: "bg-success-tint text-success",
  danger: "bg-danger-tint text-danger",
  warning: "bg-warning-tint text-warning",
  info: "bg-info-tint text-info",
  neutral: "bg-neutral-tint text-neutral",
};
