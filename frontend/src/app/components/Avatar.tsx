export function Avatar({
  name,
  size = "sm",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
}) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
  const colors = [
    "#3f6b52",
    "#5f8070",
    "#5f7a4c",
    "#a9743d",
    "#9c5a44",
    "#75628c",
  ];
  const idx = name.charCodeAt(0) % colors.length;
  const sz =
    size === "sm"
      ? "w-8 h-8 text-xs"
      : size === "md"
        ? "w-10 h-10 text-sm"
        : "w-12 h-12 text-base";
  return (
    <div
      className={`${sz} rounded-full flex items-center justify-center font-semibold text-white flex-shrink-0`}
      style={{ backgroundColor: colors[idx] }}
    >
      {initials}
    </div>
  );
}

