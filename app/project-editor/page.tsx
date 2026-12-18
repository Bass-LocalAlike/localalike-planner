import { redirect } from "next/navigation";
export default async function LegacyLink({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  const { project } = await searchParams;
  redirect(
    "/studio/project" +
      (typeof project === "string"
        ? "?project=" + encodeURIComponent(project)
        : ""),
  );
}
