import { TechniqueForm } from "@/components/technique-form";
import { writerContext } from "@/lib/guard";
import { getSettings } from "@/lib/settings";
import { listCategories, listSystems } from "@/lib/services/taxonomy";
import { techniqueChoices } from "@/lib/services/techniques";

export const dynamic = "force-dynamic";

export default async function NewTechniquePage() {
  const user = await writerContext();
  const settings = getSettings();
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">New technique</div>
          <h1>Add it once</h1>
          <p className="lead">After this exists, every class and system can point at it. Video can be added on the next screen.</p>
        </div>
      </header>
      <TechniqueForm
        systems={listSystems().map((item) => ({ id: item.id, name: item.name }))}
        categories={listCategories().map((item) => ({ id: item.id, name: item.name, systemId: item.system_id }))}
        techniques={techniqueChoices(user)}
        giOptions={settings.giOptions}
        techniqueTypes={settings.techniqueTypes}
        difficulties={settings.difficulties}
        initial={{
          name: "",
          slug: "",
          alternateNames: "",
          summary: "",
          explanation: "",
          steps: [{ text: "" }],
          keyDetails: "",
          commonMistakes: "",
          techniqueTypes: [],
          giStatus: settings.defaultGiStatus,
          difficulty: settings.defaultDifficulty,
          status: settings.defaultTechniqueStatus,
          systemIds: [],
          primarySystemId: "",
          categoryIds: [],
          primaryCategoryId: "",
          tagNames: "",
          relations: [],
        }}
      />
    </div>
  );
}
