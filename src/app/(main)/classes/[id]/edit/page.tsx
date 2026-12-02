import { notFound } from "next/navigation";
import { ClassForm } from "@/components/class-form";
import { writerContext } from "@/lib/guard";
import { classInstructors, classTechniques, getClass, recentClassChoices } from "@/lib/services/classes";
import { formatClassDate } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { listTags, systemChoices } from "@/lib/services/taxonomy";
import { listUsers } from "@/lib/services/users";

export const dynamic = "force-dynamic";

export default async function EditClassPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await writerContext();
  const { id } = await params;
  const item = getClass(id);
  if (!item) notFound();
  const settings = getSettings();
  const techniques = classTechniques(id, user).filter((technique) => !technique.hidden);
  const instructors = classInstructors(id);
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Edit class</div>
          <h1>{item.title}</h1>
        </div>
      </header>
      <ClassForm
        mode="edit"
        classId={id}
        duration={settings.defaultDurationMinutes}
        classTypes={settings.classTypes}
        users={listUsers().filter((person) => person.active)}
        systems={systemChoices()}
        tags={listTags().map((row) => ({ id: row.id, name: row.name }))}
        giOptions={settings.giOptions}
        techniqueTypes={settings.techniqueTypes}
        difficulties={settings.difficulties}
        pastClasses={recentClassChoices(id).map((row) => ({
          id: row.id,
          label: `${formatClassDate(row.class_date, settings.dateFormat)} · ${row.title}`,
        }))}
        initial={{
          title: item.title,
          classDate: item.classDate,
          startTime: item.startTime || "",
          endTime: item.endTime || "",
          classType: item.classType,
          status: item.status,
          description: item.description,
          objectives: item.objectives,
          notes: item.notes,
          warmupNotes: item.warmupNotes,
          reflections: item.reflections,
          instructors: instructors.map((person) => ({ userId: person.user_id, label: person.label })),
          techniques: techniques.map((technique) => ({
            techniqueId: technique.techniqueId,
            name: technique.name,
            summary: technique.summary,
            systemName: technique.systemName,
            notes: technique.notes,
            concept: technique.concept,
          })),
        }}
      />
    </div>
  );
}
