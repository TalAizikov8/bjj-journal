import { ClassForm } from "@/components/class-form";
import { writerContext } from "@/lib/guard";
import { formatClassDate, todayIso } from "@/lib/format";
import { one } from "@/lib/query";
import { getSettings } from "@/lib/settings";
import { recentClassChoices } from "@/lib/services/classes";
import { listTags, systemChoices } from "@/lib/services/taxonomy";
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
          <p className="lead">Start from a system, copy a past class, or choose techniques from the library. Saving the class stores links, not copies.</p>
        </div>
      </header>
      <ClassForm
        mode="create"
        duration={settings.defaultDurationMinutes}
        classTypes={settings.classTypes}
        users={listUsers().filter((person) => person.active)}
        systems={systemChoices()}
        tags={listTags().map((item) => ({ id: item.id, name: item.name }))}
        giOptions={settings.giOptions}
        techniqueTypes={settings.techniqueTypes}
        difficulties={settings.difficulties}
        pastClasses={recentClassChoices().map((item) => ({
          id: item.id,
          label: `${formatClassDate(item.class_date, settings.dateFormat)} · ${item.title}`,
        }))}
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
