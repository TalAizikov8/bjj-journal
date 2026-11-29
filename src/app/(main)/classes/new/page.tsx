import { ClassForm } from "@/components/class-form";
import { writerContext } from "@/lib/guard";
import { todayIso } from "@/lib/format";
import { one } from "@/lib/query";
import { getSettings } from "@/lib/settings";
import { listCategories, listSystems, listTags } from "@/lib/services/taxonomy";
import { listUsers } from "@/lib/services/users";

export const dynamic = "force-dynamic";

export default async function NewClassPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await writerContext();
  const settings = getSettings();
  const date = one((await searchParams).date) || todayIso(settings.timezone);
  const me = listUsers().find((person) => person.id === user.id);
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">New class</div>
          <h1>Record a session</h1>
          <p className="lead">Choose techniques from the library. Saving the class stores links, not copies.</p>
        </div>
      </header>
      <ClassForm
        mode="create"
        duration={settings.defaultDurationMinutes}
        classTypes={settings.classTypes}
        users={listUsers().filter((person) => person.active)}
        systems={listSystems().map((item) => ({ id: item.id, name: item.name }))}
        categories={listCategories().map((item) => ({ id: item.id, name: item.name, systemId: item.system_id }))}
        tags={listTags().map((item) => ({ id: item.id, name: item.name }))}
        giOptions={settings.giOptions}
        techniqueTypes={settings.techniqueTypes}
        difficulties={settings.difficulties}
        initial={{
          title: "",
          classDate: date,
          startTime: "",
          endTime: "",
          classType: settings.defaultClassType,
          status: date > todayIso(settings.timezone) ? "planned" : settings.defaultClassStatus,
          description: "",
          objectives: "",
          notes: "",
          warmupNotes: "",
          reflections: "",
          instructors: me ? [{ userId: me.id, label: me.name }] : [],
          techniques: [],
        }}
      />
    </div>
  );
}
