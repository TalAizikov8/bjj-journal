import { notFound } from "next/navigation";
import { ClassForm } from "@/components/class-form";
import { writerContext } from "@/lib/guard";
import { classInstructors, classTechniques, getClass } from "@/lib/services/classes";
import { getSettings } from "@/lib/settings";
import { listCategories, listSystems, listTags } from "@/lib/services/taxonomy";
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
        systems={listSystems().map((row) => ({ id: row.id, name: row.name }))}
        categories={listCategories().map((row) => ({ id: row.id, name: row.name, systemId: row.system_id }))}
        tags={listTags().map((row) => ({ id: row.id, name: row.name }))}
        giOptions={settings.giOptions}
        techniqueTypes={settings.techniqueTypes}
        difficulties={settings.difficulties}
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
          })),
        }}
      />
    </div>
  );
}
